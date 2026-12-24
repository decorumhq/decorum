import Decorum.Step

/-!
# Checking a configuration

An agent is data, so mistakes in it can be found before anyone talks to it. `problems` lists all of them, in
words for the developer. An agent with problems isn't started.
-/

namespace Decorum

/-- Whether following the needs of `name` leads into a cycle. `path` has the facts that were visited on the
way to it. -/
def circular (a : Agent) : Nat → List String → String → Bool
  | 0, _, _ => true
  | fuel + 1, path, name =>
    path.contains name
      || ((a.find name).map fun f => f.needed.any fun fact =>
            circular a fuel (name :: path) fact).getD false

/-- The highest trust level that this fact can ever have. -/
def Fact.best (f : Fact) : Trust :=
  match f.how with
  | .infer => .assumed
  | .watch => .assumed
  | .ask => .heard
  | .pick _ => .heard
  | _ => .verified

def needProblems (a : Agent) (f : Fact) : List String :=
  f.allNeeds.flatMap fun group =>
    if group.isEmpty then [f.name ++ " has an either without alternatives"]
    else if group.any fun way => way.isEmpty then [f.name ++ " has an either with an empty alternative"]
    else group.flatMap fun way => way.filterMap fun n =>
      match a.find n.fact with
      | none => some (f.name ++ " needs " ++ n.fact ++ ", which doesn't exist")
      | some g =>
        match g.how with
        | .know _ => some (f.name ++ " needs " ++ n.fact ++ ", but reference text can't be in needs")
        | _ =>
          if g.best.covers n.trust then none
          else some (f.name ++ " needs " ++ n.fact ++ " to have a higher trust level than it can ever have")

/-- A hint for a line that should mention `fact` but can't rely on it, because it's only in some of the
alternatives of an `either`. -/
def eitherHint (a : Agent) (f : Fact) (fact : String) : String :=
  let groups := f.allNeeds.filter fun group => 1 < group.length && group.any fun way => way.any fun n => n.fact == fact
  if groups.isEmpty then ""
  else if groups.any fun group => group.any fun way => way.any fun n => a.isSecret n.fact then
    ". The either that it's in contains a secret, so its name can't be used in a line. Put the either behind a lookup that isn't secret, and use that lookup instead"
  else ". It's in an either, so use the name of the either instead"

/-- Checks a line. It may only use values that are certain to be known when it's said, and no secrets. -/
def lineProblems (a : Agent) (f : Fact) (what : String) (line : Line) (more : List String) :
    List String :=
  line.flatMap fun p =>
    match p with
    | .words _ => []
    | .value facts =>
      let sure := facts.any (more.contains ·)
        || f.allNeeds.any fun group =>
            !group.isEmpty && group.all fun way => way.any fun n => facts.contains n.fact
      let label := "{" ++ " or ".intercalate facts ++ "}"
      let why := if facts.any (f.needed.contains ·) then
          ", which isn't always known" ++ facts.foldl (fun hint x => if hint.isEmpty then eitherHint a f x else hint) ""
        else ", which isn't in its needs"
      (if sure then [] else ["the " ++ what ++ " of " ++ f.name ++ " uses " ++ label ++ why])
      ++ facts.filterMap fun fact =>
          match a.find fact with
          | some g =>
            if g.secret then
              some ("the " ++ what ++ " of " ++ f.name ++ " says {" ++ fact ++ "}, which is secret")
            else if g.optional == some "" then
              some ("the " ++ what ++ " of " ++ f.name ++ " says {" ++ fact ++ "}, which the user can leave out. Set the text to say in that case: optional: \"no " ++ fact ++ "\"")
            else none
          | none =>
            if sure then
              some ("the " ++ what ++ " of " ++ f.name ++ " says {" ++ fact ++ "}, which doesn't exist")
            else none

/-- All lines that the engine may say for this fact. -/
def Fact.lines (f : Fact) : List Line :=
  match f.how with
  | .run w => [w.wait, w.done, w.unsure]
  | .say line => [line]
  | .confirm line _ => [line]
  | _ => []

/-- Checks that a question mentions what the yes covers: every value that the user said or picked, or that the
model worked out, unless it's secret. -/
def consentProblems (a : Agent) (f : Fact) (line : Line) : List String :=
  f.needed.filterMap fun fact =>
    match a.find fact with
    | none => none
    | some g =>
      if !g.open || g.secret || (Line.facts line).contains fact then none
      else some (f.name ++ " asks for a yes without mentioning {" ++ fact ++ "}"
        ++ eitherHint a f fact)

/-- Checks that the yes covers everything that the act uses. -/
def coverProblems (a : Agent) (f : Fact) : List String :=
  (f.needed.filterMap a.find).flatMap fun c =>
    if !c.confirms then []
    else f.needed.filterMap fun fact =>
      if fact == c.name || c.needed.contains fact then none
      else some (f.name ++ " needs " ++ fact ++ ", but " ++ c.name ++ " doesn't, so a yes wouldn't cover it")

def workProblems (a : Agent) (f : Fact) (w : Work) : List String :=
  lineProblems a f "wait line" w.wait []
    ++ lineProblems a f "done line" w.done [f.name]
    ++ lineProblems a f "unsure line" w.unsure []
    ++ (if w.tries == some 0 then ["tries of " ++ f.name ++ " must be at least 1"] else [])
    ++ (if w.limit == some 0 then ["limit of " ++ f.name ++ " must be more than 0"] else [])
    ++ (if w.act || (w.done.isEmpty && w.unsure.isEmpty) then []
        else [f.name ++ " is a lookup, so it can't have a done or unsure line"])
    ++ coverProblems a f
    ++ (w.changes.getD []).filterMap fun x =>
        if (a.find x).isSome then none
        else some (f.name ++ " changes " ++ x ++ ", which doesn't exist")

def emptyLine (f : Fact) (line : Line) : List String :=
  if line.isEmpty then ["the line of " ++ f.name ++ " is empty"] else []

def howProblems (a : Agent) (f : Fact) : List String :=
  match f.how with
  | .run w => workProblems a f w
  | .say line => lineProblems a f "line" line [] ++ emptyLine f line
  | .confirm line _ =>
    lineProblems a f "confirm line" line [] ++ emptyLine f line ++ consentProblems a f line
  | .pick list =>
    match a.find list with
    | none => []
    | some g =>
      -- The model could find out what is on a secret list by trying to pick from it.
      (if g.secret then [f.name ++ " picks from " ++ list ++ ", which is secret"] else [])
      ++ match g.how with
        | .run _ => []
        | .given => []
        | _ => [f.name ++ " picks from " ++ list ++ ", which isn't a lookup or a given"]
  | .given =>
    if f.needs.isEmpty then []
    else [f.name ++ " is a given, so it can't have needs"]
  | .watch =>
    if f.needs.isEmpty then []
    else [f.name ++ " is a watch, so it can't have needs"]
  | _ => []

def optionProblems (f : Fact) : List String :=
  (if f.optional.isSome && f.blank.isNone then
    [f.name ++ " can't be optional. Only an ask or an infer can"] else [])
  ++ if f.unasked && f.optional.isNone then
    [f.name ++ " is unasked, so it also has to be optional"] else []

def twice (names : List String) : List String :=
  names.filter fun n => 1 < (names.filter fun m => m == n).length

def Agent.problems (a : Agent) : List String :=
  let names := a.facts.map fun f => f.name
  (twice names).map (fun n => n ++ " is defined more than once")
    ++ (a.can ++ a.always).filterMap (fun n =>
        if names.contains n then none else some (n ++ " doesn't exist"))
    ++ (if (twice names).isEmpty then a.facts.filterMap (fun f =>
          if circular a a.depth [] f.name then some (f.name ++ " needs itself") else none) else [])
    ++ a.facts.flatMap (needProblems a)
    ++ a.facts.flatMap (howProblems a)
    ++ a.facts.flatMap optionProblems
    ++ (if a.pace.limit == 0 then ["pace.limit must be more than 0"] else [])

/-- The problems in one of the agent's other languages that it doesn't have in its first language. -/
def tongueProblems (a : Agent) (t : Tongue) : List String :=
  (t.lines.filterMap fun w =>
      if (a.find w.fact).isSome then none else some (w.fact ++ " doesn't exist"))
    ++ ((a.inTongue t).problems.filter fun p => !a.problems.contains p)

def languageProblems (a : Agent) : List String :=
  match a.language with
  | none => if a.tongues.isEmpty then [] else ["the agent has several languages, but no fact says which one the user speaks"]
  | some l =>
    match a.find l with
    | none => [l ++ " doesn't exist"]
    | some f => if f.secret then [l ++ " says which language the user speaks, so it can't be secret"] else []

/-- All problems of the agent, in all of its languages. -/
def Agent.allProblems (a : Agent) : List String :=
  a.problems ++ languageProblems a
    ++ a.tongues.flatMap fun t => (tongueProblems a t).map fun p => t.language ++ ": " ++ p

end Decorum
