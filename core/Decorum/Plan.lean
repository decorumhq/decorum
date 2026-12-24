import Decorum.State

/-!
# Working backwards

`todo` starts from a fact that is wanted and finds the steps that have to happen first. There is no other
planner: asking for a phone number, looking up a customer, reading out a legal notice and getting a yes are
all handled as the next thing that is missing.
-/

namespace Decorum

/-- A step that has to happen next. -/
inductive Todo
  /-- The model has to get this from the user or work it out. -/
  | ask (fact : String)
  /-- This is left out, so continue without it. -/
  | skip (fact : String)
  /-- Only the application can supply this, perhaps after the user has done something. -/
  | outside (fact : String)
  /-- Everything this lookup or act needs is known, so it can start. -/
  | start (fact : String)
  /-- This line can be said now. -/
  | tell (fact : String)
  /-- This is already running or being said. -/
  | busy (fact : String)
  /-- This didn't work with the current values, but it may work with others. -/
  | fix (fact : String) (reason : String)
  /-- This can't be done, at least for now. The model says why and doesn't ask for anything else that it
  needs. -/
  | stuck (fact : String) (reason : String)
deriving Repr, DecidableEq

def Todo.isStuck : Todo → Bool
  | .stuck _ _ => true
  | _ => false

/-- Whether the engine can do this without the user. -/
def Todo.isReady : Todo → Bool
  | .start _ => true
  | .skip _ => true
  | _ => false

/-- Whether this is something that didn't work with the current values. -/
def Todo.isFix : Todo → Bool
  | .fix _ _ => true
  | _ => false

/-- Whether this can only continue if a known value changes or if the application supplies something. -/
def Todo.isDetour : Todo → Bool
  | .fix _ _ => true
  | .outside _ => true
  | _ => false

/-- The fact that the model has to ask for, if this is a step for the model. -/
def Todo.asks : Todo → Option String
  | .ask fact => some fact
  | .outside fact => some fact
  | .fix fact _ => some fact
  | _ => none

/-- The fact that is missing, if the engine can't get it by itself. -/
def Todo.lacks : Todo → Option String
  | .ask fact => some fact
  | .outside fact => some fact
  | .fix fact _ => some fact
  | .stuck fact _ => some fact
  | _ => none

/-- Whether the fact is known or, for reference text, may be used. -/
def Fact.holds (f : Fact) (s : State) : Bool :=
  match f.how with
  | .know _ => f.ready s.known
  | _ => (look s.known f.name).isSome

/-- Removes values that can change without the user wanting something else. A change in one of those is no
reason to do something again, or to ask for it again. -/
def lasting (a : Agent) (roots : List Input) : List Input :=
  roots.filter fun i => !((a.find i.fact).map fun f => f.drifts).getD false

/-- Whether this "no" still applies to the current values. A lookup can have another result as soon as any of
its inputs has changed. But an act isn't tried again because a lookup or the application now says something
else. -/
def Failure.stands (x : Failure) (a : Agent) (w : Work) (known : List Known) : Bool :=
  !x.broke && !x.again
    && current (if w.act then lasting a x.roots else x.inputs) known

/-- The step for a fact that is known but doesn't meet the need. `text` is its value in the language that the
user speaks. -/
def Fact.unfit (f : Fact) (v : Value) (text : String) : Todo :=
  if f.open then .fix f.name (if f.secret then "that will not do" else "it cannot be " ++ text)
  else .stuck f.name (if f.secret then "it is not what it has to be"
    else if !f.watched then "it is " ++ text
    else if v.data == "false" then "nothing that they have said shows it"
    else "they have said so, and it has to wait as long as that is so")

/-- Whether the user has said no to this question. If only a lookup or the application says something else
now, it's still the same question. -/
def refusedLine (a : Agent) (f : Fact) (s : State) : Bool :=
  s.declined.any fun q => q.fact == f.name && current (lasting a q.roots) s.known

/-- Whether the user has already been asked this three times. -/
def wornLine (a : Agent) (f : Fact) (s : State) : Bool :=
  3 ≤ (s.asked.filter fun q => q.fact == f.name && current (lasting a q.roots) s.known).length

/-- What still has to happen until the user has heard a line and, if it's a question, has said yes to it. -/
def todoLine (a : Agent) (f : Fact) (s : State) : List Todo :=
  if s.talk.any (fun t => t.line == some f.name && t.hearing == .saying) then [.busy f.name]
  else if (s.question.map fun q => q.fact == f.name && !q.outdated a s.known).getD false then [.busy f.name]
  else if f.confirms && refusedLine a f s then [.stuck f.name "they said no"]
  else if f.confirms && wornLine a f s then
    [.stuck f.name "we asked three times and got no clear answer"]
  else [.tell f.name]

/-- Whether this is running. A lookup that was started with values that have changed since doesn't count. -/
def running (f : Fact) (s : State) : Bool :=
  s.runs.any fun r =>
    r.fact == f.name && !r.aside && !r.late && (f.acts || current r.inputs s.known)

/-- The number of attempts that count against the limit. If the agent sets `tries`, a "no" counts too, and so
does a run that hasn't returned yet, because several at once could otherwise get around the limit. Without
`tries`, only errors and timeouts count, and those of a what-if only count against other what-ifs
(`aside`). -/
def attempts (f : Fact) (w : Work) (aside : Bool) (s : State) : Nat :=
  let failed := s.failures.filter fun x => x.fact == f.name && !x.free
  if w.tries.isSome then
    failed.length + (s.runs.filter fun r => r.fact == f.name && !r.late).length
  else (failed.filter fun x => x.broke && (aside || !x.aside)).length

def Work.limitOfTries (w : Work) : Nat := w.tries.getD 3

/-- Why a lookup or an act can't start because of earlier failures. Empty if it can. -/
def blocked (a : Agent) (f : Fact) (w : Work) (s : State) : List Todo :=
  let failed := s.failures.filter fun x => x.fact == f.name
  let counted := failed.filter fun x => !x.free
  if w.act && failed.any (fun x => x.broke) then
    [.stuck f.name ("something went wrong while it was being done, and nobody can tell whether it was done or not. "
      ++ (if w.unsure.isEmpty then "Say exactly that. " else "They have been told. ") ++ "It must not be done again")]
  else if w.limitOfTries ≤ attempts f w false s then
    if counted.length < w.limitOfTries then [.busy f.name]
    else [.stuck f.name (((counted.getLast?).map fun x => x.reason ++ ", and").getD "it did not work out, and"
      ++ " it cannot be tried again in this conversation")]
  else
    match failed.find? fun x => x.stands a w s.known with
    | some x => [.fix f.name x.reason]
    | none => []

/-- Why there's nothing to plan for a lookup or an act: it's running, or it can't be done. Empty if there is
something to plan. -/
def settledWork (a : Agent) (f : Fact) (s : State) : List Todo :=
  match f.how with
  | .run w => if running f s then [.busy f.name] else blocked a f w s
  | _ => []

/-- Whether nothing more will come from the user, because they've left or are about to, and everything they
said has been noted. -/
def silenced (s : State) : Bool :=
  (s.gone.isSome || s.leaving) && !s.unread && s.thought.isNone && s.refused.isEmpty && s.hints.isEmpty

/-- Whether the engine continues without this fact. It has to be optional. Then it's skipped if the model
never asks for it, if the user has left it out, if nothing more will come from the user, or if they've been
asked for it twice. -/
def skipped (f : Fact) (s : State) : Bool :=
  f.blank.isSome
    && (f.unasked || f.guessed || s.waived.contains f.name || silenced s
      || (!s.unread && !s.sought.contains f.name && 2 ≤ (s.begged.filter fun x => x == f.name).length))

/-- The last step for `f`, once everything it needs is known. -/
def finalStep (a : Agent) (f : Fact) (s : State) : List Todo :=
  if skipped f s then [.skip f.name] else
  match f.how with
  | .ask => [.ask f.name]
  | .infer => [.ask f.name]
  | .pick _ => [.ask f.name]
  | .run _ => [.start f.name]
  | .say _ => todoLine a f s
  | .confirm _ _ => todoLine a f s
  | .know _ => []
  | .given => [.outside f.name]
  | .watch => [.stuck f.name "nothing that they have said shows it"]

/-- The steps of the first way that is open. If there is none, these are the steps of the first way that isn't
stuck, or else of the first one. This way, the user isn't asked to change what they've said while another way
works. -/
def bestWay (name : String) (ways : List (List Todo)) : List Todo :=
  match ways.find? fun way => !way.any fun t => t.isStuck || t.isDetour with
  | some way => way
  | none =>
    match ways.find? fun way => !way.any Todo.isStuck with
    | some way => way
    | none => ways.head?.getD [.stuck name "it can never be done"]

/-- Whether exactly one way in the needs of `f` has to do with `fact`. The question that asks for a yes isn't
counted, because it depends on everything. -/
def Fact.telling (f : Fact) (a : Agent) (fact : String) : Bool :=
  ((f.allNeeds.flatMap fun group => group).filter fun way =>
    a.covers fact way && !way.any fun n => a.isConfirm n.fact).length == 1

/-- The ways of a group, starting with the one that the user last said something for or was asked about. Only
facts that belong to a single way are used to decide this. -/
def sorted (a : Agent) (f : Fact) (s : State) (group : List Way) : List Way :=
  if group.length < 2 then group else
  match s.leaning.find? fun fact => group.any (a.covers fact) && f.telling a fact with
  | none => group
  | some fact => group.filter (a.covers fact) ++ group.filter fun way => !a.covers fact way

/-- What has to happen before `name` is known. Empty if nothing has to. `fuel` limits the depth. The number of
facts is always enough, because `needs` has no cycles. -/
def todo (a : Agent) (s : State) : Nat → String → List Todo
  | 0, name => [.stuck name "its needs go round in circles"]
  | fuel + 1, name =>
    match a.find name with
    | none => [.stuck name "there is no such fact"]
    | some f =>
      if f.holds s then [] else
      let stop := settledWork a f s
      if !stop.isEmpty then stop else
      let first := f.allNeeds.flatMap fun group =>
        if group.any fun way => way.all fun n => n.holds s.known then [] else
        bestWay name ((sorted a f s group).map fun way => way.flatMap fun n =>
          if n.holds s.known then [] else
          match look s.known n.fact, a.find n.fact with
          | some k, some g => [g.unfit k.value (k.value.textIn (a.spoken s.known))]
          | _, _ => todo a s fuel n.fact)
      if !first.isEmpty then first else finalStep a f s

/-- The steps from `todo`, each of them once. -/
def plan (a : Agent) (s : State) (name : String) : List Todo :=
  (todo a s a.depth name).foldl (fun all t => if all.any fun x => x == t then all else all ++ [t]) []

/-- Everything that is missing for the user's requests, except for a yes. Only the user can give that,
whatever the application supplies. -/
def lacking (a : Agent) (s : State) : List String :=
  (s.wants.flatMap fun w => (plan a s w).filterMap Todo.lacks).filter fun x => !a.isConfirm x

/-- The facts that were missing before the application supplied something and are no longer missing. -/
def arrived (a : Agent) (s : State) : List String :=
  let left := lacking a s
  s.lacked.filter fun x => !left.contains x

/-- The steps for the current request. This is the latest one that isn't stuck. -/
def focus (a : Agent) (s : State) : List Todo :=
  ((s.wants.map fun w => plan a s w).find? fun way => !way.any Todo.isStuck).getD []

/-- The facts that the model should get from the user. -/
def missing (a : Agent) (s : State) : List String :=
  (focus a s).filterMap Todo.asks

/-- Whether one of the user's requests is waiting for this. -/
def awaited (a : Agent) (s : State) (fact : String) : Bool :=
  s.wants.any fun w => (plan a s w).any fun x => x == .busy fact

/-- The questions that keep this request from going ahead, because the user has said no or was asked three
times without a clear answer. This doesn't wait until everything else is known, because some of it may be out
of date by now. -/
def refused (a : Agent) (s : State) (want : String) : List String :=
  let own := (((a.find want).map fun f => f.needed).getD []).filterMap a.find
  ((own.filter fun f => f.confirms).flatMap fun f => todoLine a f s) ++ plan a s want |>.filterMap fun t =>
    match t with
    | .stuck fact _ => if a.isConfirm fact then some fact else none
    | _ => none

end Decorum
