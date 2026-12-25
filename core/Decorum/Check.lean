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

/-- Whether following the needs of `names` leads to something in `path`, or doesn't end within `fuel` levels. This
goes through all names of a level at once. -/
def Agent.returns (a : Agent) (path : List String) : Nat → List String → Bool
  | 0, names => !names.isEmpty
  | fuel + 1, names =>
    if names.isEmpty then false else
    (names.any fun n => path.contains n) || a.returns path fuel (unseen [] (names.flatMap fun n => a.neededBy n))

def circularFast (a : Agent) (fuel : Nat) (path : List String) (name : String) : Bool :=
  a.returns path fuel [name]

theorem Agent.returns_any (a : Agent) (path : List String) : ∀ (fuel : Nat) (names : List String),
    a.returns path fuel names = names.any fun n => a.returns path fuel [n]
  | 0, names => by cases names <;> simp [Agent.returns]
  | fuel + 1, names => by
    rw [Bool.eq_iff_iff]
    cases names with
    | nil => simp [Agent.returns]
    | cons x names =>
      simp only [Agent.returns, List.isEmpty_cons, Bool.false_eq_true, ite_false, List.any_eq_true, Bool.or_eq_true]
      constructor
      · rintro (⟨n, hn, h⟩ | h)
        · exact ⟨n, hn, .inl ⟨n, by simp, h⟩⟩
        · rw [Agent.returns_any, List.any_eq_true] at h
          obtain ⟨m, hm, h⟩ := h
          obtain ⟨n, hn, hm⟩ := List.mem_flatMap.mp (mem_unseen.mp hm).1
          refine ⟨n, hn, .inr ?_⟩
          rw [Agent.returns_any, List.any_eq_true]
          exact ⟨m, mem_unseen.mpr (by simpa using hm), h⟩
      · rintro ⟨n, hn, ⟨m, hm, h⟩ | h⟩
        · exact .inl ⟨n, hn, by simpa [List.mem_singleton.mp hm] using h⟩
        · right
          rw [Agent.returns_any, List.any_eq_true] at h ⊢
          obtain ⟨m, hm, h⟩ := h
          exact ⟨m, mem_unseen.mpr ⟨List.mem_flatMap.mpr ⟨n, hn, by simpa [mem_unseen] using hm⟩, by simp⟩, h⟩

theorem Agent.returns_succ {a : Agent} {path : List String} {fuel : Nat} {name : String} :
    a.returns path (fuel + 1) [name] = true ↔ name ∈ path ∨ ∃ n ∈ a.neededBy name, a.returns path fuel [n] = true := by
  rw [Agent.returns, a.returns_any path fuel]
  simp [mem_unseen]

/-- Needs go on forever if each of these names needs another one of them. -/
theorem Agent.returns_forever {a : Agent} {path : List String} {some : String → Prop}
    (h : ∀ x, some x → ∃ n ∈ a.neededBy x, some n) : ∀ (fuel : Nat) {name : String}, some name → a.returns path fuel [name] = true
  | 0, _, _ => rfl
  | fuel + 1, _, hx => by
    obtain ⟨n, hn, h'⟩ := h _ hx
    exact Agent.returns_succ.mpr (.inr ⟨n, hn, Agent.returns_forever h fuel h'⟩)

/-- If there's a need for something in `z :: path`, it's for something in `path` or for `z`. -/
theorem Agent.returns_cons {a : Agent} {path : List String} {z : String} : ∀ {fuel : Nat} {name : String},
    a.returns (z :: path) fuel [name] = true ↔ a.returns path fuel [name] = true ∨ a.leads fuel name z = true
  | 0, _ => by simp [Agent.returns]
  | fuel + 1, name => by
    simp only [Agent.returns_succ, Agent.leads_succ, List.mem_cons, Agent.returns_cons (fuel := fuel)]
    constructor
    · rintro ((h | h) | ⟨n, hn, h | h⟩)
      · exact .inr (.inl h)
      · exact .inl (.inl h)
      · exact .inl (.inr ⟨n, hn, h⟩)
      · exact .inr (.inr ⟨n, hn, h⟩)
    · rintro ((h | ⟨n, hn, h⟩) | (h | ⟨n, hn, h⟩))
      · exact .inl (.inr h)
      · exact .inr ⟨n, hn, .inl h⟩
      · exact .inl (.inl h)
      · exact .inr ⟨n, hn, .inr h⟩

@[csimp] theorem circular_fast : @circular = @circularFast := by
  funext a fuel path name
  unfold circularFast
  induction fuel generalizing path name with
  | zero => rfl
  | succ fuel ih =>
    have spec : circular a (fuel + 1) path name = true ↔ name ∈ path ∨ ∃ n ∈ a.neededBy name, circular a fuel (name :: path) n = true := by
      cases h : a.find name <;> simp [circular, Agent.neededBy, h]
    rw [Bool.eq_iff_iff, spec, Agent.returns_succ]
    simp only [ih, Agent.returns_cons]
    constructor
    · rintro (h | ⟨n, hn, h | h⟩)
      · exact .inl h
      · exact .inr ⟨n, hn, h⟩
      · refine .inr ⟨n, hn, Agent.returns_forever (some := fun x => ∃ fuel, a.leads fuel x name = true) ?_ fuel ⟨fuel, h⟩⟩
        rintro x ⟨fuel, h⟩
        cases fuel with
        | zero => simp [Agent.leads] at h
        | succ fuel =>
          rcases Agent.leads_succ.mp h with rfl | ⟨m, hm, h⟩
          · exact ⟨n, hn, _, ‹_›⟩
          · exact ⟨m, hm, _, h⟩
    · rintro (h | ⟨n, hn, h⟩)
      · exact .inl h
      · exact .inr ⟨n, hn, .inl h⟩

/-- The facts that need themselves, directly or through others, and the ones that need such a fact. -/
def Agent.circles (a : Agent) : List String :=
  (a.facts.map fun f => f.name).filter fun name => circular a a.depth [] name

/-- Sorting all facts once is faster than following the needs of each of them. -/
def Agent.circlesFast (a : Agent) : List String :=
  let left := a.web.order.left
  (a.facts.map fun f => f.name).filter fun name => left.any fun x => x.name == name

theorem Agent.sorted_ends {a : Agent} {names : List String} (h : a.web.InOrder names) :
    ∀ x ∈ names, ∀ fuel, names.length < fuel → a.returns [] fuel [x] = false := by
  induction h with
  | nil => simp
  | @add names z needs sorted mem ready ih =>
    intro x hx fuel enough
    simp only [List.length_append, List.length_singleton] at enough
    rcases List.mem_append.mp hx with hx | hx
    · exact ih x hx fuel (by omega)
    · obtain ⟨fuel, rfl⟩ : ∃ n, fuel = n + 2 := ⟨fuel - 2, by omega⟩
      rw [List.mem_singleton.mp hx, Bool.eq_false_iff, ne_eq, Agent.returns_succ]
      rintro (h | ⟨n, hn, h⟩)
      · simp at h
      · cases known : a.find n with
        | none => simp [Agent.returns_succ, Agent.neededBy_none known] at h
        | some f =>
          have := ih n (ready n (by rw [(Agent.mem_web mem).2]; exact List.mem_filter.mpr ⟨hn, by simp [known]⟩)) (fuel + 1) (by omega)
          simp [this] at h

@[csimp] theorem Agent.circles_fast : @Agent.circles = @Agent.circlesFast := by
  funext a
  refine List.filter_congr fun name hname => ?_
  rw [circular_fast, circularFast, Bool.eq_iff_iff]
  have sound := a.web.order_sound
  constructor
  · intro h
    obtain ⟨f, hf, rfl⟩ := List.mem_map.mp hname
    obtain ⟨needs, mem⟩ : ∃ needs, ⟨f.name, needs⟩ ∈ a.web := ⟨_, List.mem_map.mpr ⟨f, hf, rfl⟩⟩
    rcases sound.1.all _ mem with here | here | here
    · have := a.web.order_size
      rw [Agent.sorted_ends sound.1.sorted _ here _ (by simp only [Agent.web, List.length_map] at this ⊢; unfold Agent.depth; omega)] at h
      cases h
    · simp only [List.any_eq_true, beq_iff_eq]; exact ⟨_, here, rfl⟩
    · simp at here
  · intro h
    simp only [List.any_eq_true, beq_iff_eq] at h
    refine Agent.returns_forever (some := fun name => ∃ x ∈ a.web.order.left, x.name = name) ?_ _ h
    rintro _ ⟨⟨name, needs⟩, hx, rfl⟩
    obtain ⟨n, hn, missing⟩ := sound.2 _ hx
    rw [show needs = _ from (Agent.mem_web (sound.1.known _ (.inl hx))).2] at hn
    obtain ⟨hn, known⟩ := List.mem_filter.mp hn
    obtain ⟨f, known⟩ := Option.isSome_iff_exists.mp known
    obtain ⟨needs, mem⟩ := Agent.web_mem known
    rcases sound.1.all _ mem with here | here | here
    · exact absurd here missing
    · exact ⟨n, hn, _, here, rfl⟩
    · simp at here

/-- How many facts in a row can need the one before. Some functions of the engine call themselves for each of
them, and in some languages a program crashes if that goes too deep. With 100, a stack of 256 KB is more than
enough. -/
def mostInRow : Nat := 100

/-- For each fact, how many there are in the longest row that ends with it. Facts that need themselves are left
out. -/
def Agent.rows (a : Agent) : List (String × Nat) :=
  a.web.order.names.foldl (fun found name =>
    (name, 1 + (a.neededBy name).foldl (fun most n =>
      max most (((found.find? fun x => x.1 == n).map fun x => x.2).getD 0)) 0) :: found) []

/-- The check can't call itself for each fact either, so this goes through them in order. -/
def rowProblems (a : Agent) : List String :=
  let (name, row) := a.rows.foldl (fun most x => if most.2 < x.2 then x else most) ("", 0)
  if row ≤ mostInRow then []
  else [name ++ " is the last of " ++ toString row ++ " facts in a row that each need the one before. At most "
    ++ toString mostInRow ++ " in a row are possible"]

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
    ++ (if (twice names).isEmpty then (a.circles.map fun n => n ++ " needs itself") ++ rowProblems a else [])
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
