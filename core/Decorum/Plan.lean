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

/-- `Fact.holds`, if `live` has everything that is known now. -/
def Fact.holdsIn (f : Fact) (live : List Known) : Bool :=
  match f.how with
  | .know _ => f.allNeeds.all fun group => group.any fun way => way.all fun n => n.holdsIn live
  | _ => live.any fun k => k.fact == f.name

/-- The facts that `todo` looks at next after `name`, and perhaps some more. -/
def Agent.openNeeds (a : Agent) (live : List Known) (name : String) : List String :=
  match a.find name with
  | none => []
  | some f =>
    if f.holdsIn live then [] else
    f.needed.filter fun n => !(live.any fun k => k.fact == n) || (a.find n).isNone

/-- Everything that has to be worked out for `names`. `web` has what was found on the levels above. -/
def Agent.openWeb (a : Agent) (live : List Known) : Nat → Web → List String → Web
  | 0, web, _ => web
  | fuel + 1, web, names =>
    if names.isEmpty then web else
    let level : Web := names.map fun name => { name := name, needs := a.openNeeds live name }
    let web := level ++ web
    a.openWeb live fuel web (unseen (web.map fun x => x.name) (level.flatMap fun x => x.needs))

/-- `Agent.covers`, if `reach` says which facts each name leads to. -/
def coversBy (reach : List (String × List String)) (fact : String) (way : Way) : Bool :=
  way.any fun n => lists reach n.fact fact

/-- `sorted`, if `reach` says which of the facts in `leaning` each name leads to. -/
def sortedBy (a : Agent) (f : Fact) (s : State) (reach : List (String × List String)) (group : List Way) : List Way :=
  if group.length < 2 then group else
  let ways := (f.allNeeds.flatMap fun group => group).filter fun way => !way.any fun n => a.isConfirm n.fact
  match s.leaning.find? fun fact => group.any (coversBy reach fact) && (ways.filter (coversBy reach fact)).length == 1 with
  | none => group
  | some fact => group.filter (coversBy reach fact) ++ group.filter fun way => !coversBy reach fact way

/-- The steps that were found for `name`. -/
def stepsIn (found : List (String × List Todo)) (name : String) : List Todo :=
  ((found.find? fun x => x.1 == name).map fun x => x.2).getD []

/-- `todo` for a single name, if `found` has the steps for everything it needs. -/
def stepsFor (a : Agent) (s : State) (live : List Known) (reach : List (String × List String))
    (found : List (String × List Todo)) (name : String) : List Todo :=
  match a.find name with
  | none => [.stuck name "there is no such fact"]
  | some f =>
    if f.holdsIn live then [] else
    let stop := settledWork a f s
    if !stop.isEmpty then stop else
    let first := f.allNeeds.flatMap fun group =>
      if group.any fun way => way.all fun n => n.holdsIn live then [] else
      bestWay name ((sortedBy a f s reach group).map fun way => way.flatMap fun n =>
        if n.holdsIn live then [] else
        match live.find? fun k => k.fact == n.fact, a.find n.fact with
        | some k, some g => [g.unfit k.value (k.value.textIn (a.spoken s.known))]
        | _, _ => stepsIn found n.fact)
    if !first.isEmpty then first else finalStep a f s

/-- Each step once. -/
def distinctSteps (steps : List Todo) : List Todo :=
  steps.foldl (fun all t => if all.any fun x => x == t then all else all ++ [t]) []

/-- The steps for each of `names`, given the ones that were found before. -/
def stepsForAll (a : Agent) (s : State) (live : List Known) (reach : List (String × List String)) (names : List String)
    (found : List (String × List Todo)) : List (String × List Todo) :=
  names.map fun name => (name, distinctSteps (stepsFor a s live reach found name))

/-- Which of the facts in `leaning` everything leads to, if there's more than one way to any of `names`. Otherwise
nobody asks. -/
def reachFor (a : Agent) (s : State) (names : List String) : List (String × List String) :=
  if s.leaning.isEmpty then [] else
  if names.any fun name => (((a.find name).map fun f => f.needs).getD []).any fun group => 1 < group.length
  then a.reach s.leaning else []

/-- If needs go round in circles, there is no order, and the steps are worked out again for every level. -/
def planFast (a : Agent) (s : State) (name : String) : List Todo :=
  let live := counting s.known
  let order := (a.openWeb live a.depth [] [name]).order
  if order.left.isEmpty && order.names.length ≤ a.depth then
    let reach := reachFor a s order.names
    stepsIn (order.names.foldl (fun found x => (x, distinctSteps (stepsFor a s live reach found x)) :: found) []) name
  else
    let names := unseen [] (name :: a.facts.flatMap fun f => f.name :: f.needed)
    let reach := reachFor a s names
    let start := names.map fun x => (x, [Todo.stuck x "its needs go round in circles"])
    stepsIn (stepsForAll a s live reach names (a.facts.foldl (fun found _ => stepsForAll a s live reach names found) start)) name

/-- The body of `todo`, with `rest` for the facts below. -/
def todoWith (a : Agent) (s : State) (rest : String → List Todo) (name : String) : List Todo :=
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
        | _, _ => rest n.fact)
    if !first.isEmpty then first else finalStep a f s

theorem todo_succ (a : Agent) (s : State) (fuel : Nat) (name : String) :
    todo a s (fuel + 1) name = todoWith a s (todo a s fuel) name := by
  conv => lhs; unfold todo
  rfl

theorem bestWay_dedup (name : String) (f g : Way → List Todo) (ways : List Way) (h : ∀ w ∈ ways, dedup (f w) = dedup (g w)) :
    dedup (bestWay name (ways.map f)) = dedup (bestWay name (ways.map g)) := by
  have same : ∀ p : Todo → Bool, ∀ w ∈ ways, (f w).any p = (g w).any p := by
    intro p w hw; rw [← any_dedup (f w), h w hw, any_dedup]
  have find : ∀ (p : Todo → Bool) (l : List Way), (∀ w ∈ l, dedup (f w) = dedup (g w)) →
      ((l.map f).find? fun w => !w.any p).map dedup = ((l.map g).find? fun w => !w.any p).map dedup := by
    intro p l hl
    induction l with
    | nil => rfl
    | cons w l ih =>
      have e : (f w).any p = (g w).any p := by rw [← any_dedup (f w), hl w (by simp), any_dedup]
      simp only [List.map_cons, List.find?_cons, e]
      cases (g w).any p
      · simp [hl w (by simp)]
      · simpa using ih fun x hx => hl x (by simp [hx])
  have one := find (fun t => t.isStuck || t.isDetour) ways h
  have two := find Todo.isStuck ways h
  unfold bestWay
  revert one two
  generalize ((ways.map f).find? fun way => !way.any fun t => t.isStuck || t.isDetour) = f1
  generalize ((ways.map g).find? fun way => !way.any fun t => t.isStuck || t.isDetour) = g1
  generalize ((ways.map f).find? fun way => !way.any Todo.isStuck) = f2
  generalize ((ways.map g).find? fun way => !way.any Todo.isStuck) = g2
  intro one two
  cases f1 <;> cases g1 <;> simp at one
  · cases f2 <;> cases g2 <;> simp at two
    · cases ways with
      | nil => rfl
      | cons w ws => simpa using h w (by simp)
    · exact two
  · exact one

theorem todoWith_dedup (a : Agent) (s : State) (name : String) (f g : String → List Todo)
    (h : ∀ fact, a.find name = some fact → fact.holds s = false → ∀ m ∈ fact.needed,
      ((look s.known m).isSome && (a.find m).isSome) = false → dedup (f m) = dedup (g m)) :
    dedup (todoWith a s f name) = dedup (todoWith a s g name) := by
  unfold todoWith
  cases find : a.find name with
  | none => rfl
  | some fact =>
    simp only
    split
    · rfl
    rename_i open_
    have h := h fact find (by simpa using open_)
    split
    · rfl
    have first : ∀ group ∈ fact.allNeeds,
        dedup (if group.any fun way => way.all fun n => n.holds s.known then [] else
          bestWay name ((sorted a fact s group).map fun way => way.flatMap fun n =>
            if n.holds s.known then [] else
            match look s.known n.fact, a.find n.fact with
            | some k, some g => [g.unfit k.value (k.value.textIn (a.spoken s.known))]
            | _, _ => f n.fact)) =
        dedup (if group.any fun way => way.all fun n => n.holds s.known then [] else
          bestWay name ((sorted a fact s group).map fun way => way.flatMap fun n =>
            if n.holds s.known then [] else
            match look s.known n.fact, a.find n.fact with
            | some k, some g => [g.unfit k.value (k.value.textIn (a.spoken s.known))]
            | _, _ => g n.fact)) := by
      intro group hg
      split
      · rfl
      apply bestWay_dedup
      intro way hw
      apply dedup_flatMap
      intro n hn
      split
      · rfl
      split
      · rfl
      · rename_i no
        refine h _ ?_ ?_; rotate_left
        · cases one : look s.known n.fact <;> cases two : a.find n.fact <;> simp
          exact no _ _ one two
        have hw : way ∈ group := by
          unfold sorted at hw
          split at hw
          · exact hw
          split at hw
          · exact hw
          · simp only [List.mem_append, List.mem_filter] at hw
            rcases hw with hw | hw <;> exact hw.1
        exact List.mem_flatMap.mpr ⟨group, hg, List.mem_flatMap.mpr ⟨way, hw, List.mem_map.mpr ⟨n, hn, rfl⟩⟩⟩
    have all := dedup_flatMap first
    have empty := congrArg List.isEmpty all
    rw [isEmpty_dedup, isEmpty_dedup] at empty
    simp only [empty]
    split
    · exact all
    · rfl

theorem find_map (names : List String) (f : String → List Todo) {name : String} (h : name ∈ names) :
    (((names.map fun n => (n, f n)).find? fun x => x.1 == name).map fun x => x.2).getD [] = f name := by
  induction names with
  | nil => simp at h
  | cons n names ih =>
    simp only [List.map_cons, List.find?_cons]
    by_cases e : n = name
    · simp [e]
    · have : (n == name) = false := by simp [e]
      simp only [this]
      exact ih (by simpa [Ne.symm e] using h)

theorem distinctSteps_eq (l : List Todo) : distinctSteps l = dedup l := rfl

theorem live_any (known : List Known) (fact : String) : ((counting known).any fun k => k.fact == fact) = (look known fact).isSome := by
  rw [← counting_find, Bool.eq_iff_iff, List.find?_isSome]; simp

theorem Fact.holdsIn_eq (f : Fact) (s : State) : f.holdsIn (counting s.known) = f.holds s := by
  unfold Fact.holdsIn Fact.holds Fact.ready
  simp only [Need.holdsIn_eq, live_any]

theorem coversBy_eq {a : Agent} {facts : List String} {fact : String} (h : fact ∈ facts) (way : Way) :
    coversBy (a.reach facts) fact way = a.covers fact way := by
  unfold coversBy Agent.covers; simp only [Agent.reach_eq h]

theorem sortedBy_eq {a : Agent} {f : Fact} {s : State} {names : List String} (find : a.find f.name = some f) (mem : f.name ∈ names)
    {group : List Way} (hg : group ∈ f.allNeeds) : sortedBy a f s (reachFor a s names) group = sorted a f s group := by
  unfold sortedBy sorted
  split
  · rfl
  rename_i many
  unfold reachFor
  split
  · rename_i none_leaning; simp [List.isEmpty_iff.mp none_leaning]
  have branches : (names.any fun name => (((a.find name).map fun f => f.needs).getD []).any fun group => 1 < group.length) = true := by
    simp only [List.any_eq_true, decide_eq_true_eq]
    refine ⟨f.name, mem, group, ?_, by omega⟩
    simp only [find, Option.map_some, Option.getD_some]
    unfold Fact.allNeeds at hg
    split at hg
    · rcases List.mem_cons.mp hg with rfl | hg
      · simp at many
      · exact hg
    · exact hg
  rw [ite_eq_left branches]
  have same : ∀ fact ∈ s.leaning, coversBy (a.reach s.leaning) fact = a.covers fact := fun fact h => funext (coversBy_eq h)
  have search : (s.leaning.find? fun fact => group.any (coversBy (a.reach s.leaning) fact)
      && (((f.allNeeds.flatMap fun group => group).filter fun way => !way.any fun n => a.isConfirm n.fact).filter
        (coversBy (a.reach s.leaning) fact)).length == 1)
      = s.leaning.find? fun fact => group.any (a.covers fact) && f.telling a fact := by
    refine find?_congr fun fact h => ?_
    rw [same fact h, List.filter_filter]; rfl
  simp only [search]
  split
  · rfl
  · rename_i fact found
    rw [same fact (List.mem_of_find?_eq_some found)]

theorem stepsFor_eq {a : Agent} {s : State} {names : List String} {name : String} (mem : name ∈ names)
    (found : List (String × List Todo)) :
    stepsFor a s (counting s.known) (reachFor a s names) found name = todoWith a s (stepsIn found) name := by
  unfold stepsFor todoWith
  cases find : a.find name with
  | none => rfl
  | some f =>
    have e : f.name = name := (Agent.find_some find).2
    simp only [Fact.holdsIn_eq, Need.holdsIn_eq, counting_find]
    have : (f.allNeeds.flatMap fun group =>
        if group.any fun way => way.all fun n => n.holds s.known then [] else
        bestWay name ((sortedBy a f s (reachFor a s names) group).map fun way => way.flatMap fun n =>
          if n.holds s.known then [] else
          match look s.known n.fact, a.find n.fact with
          | some k, some g => [g.unfit k.value (k.value.textIn (a.spoken s.known))]
          | _, _ => stepsIn found n.fact)) = f.allNeeds.flatMap fun group =>
        if group.any fun way => way.all fun n => n.holds s.known then [] else
        bestWay name ((sorted a f s group).map fun way => way.flatMap fun n =>
          if n.holds s.known then [] else
          match look s.known n.fact, a.find n.fact with
          | some k, some g => [g.unfit k.value (k.value.textIn (a.spoken s.known))]
          | _, _ => stepsIn found n.fact) := by
      rw [List.flatMap_def, List.flatMap_def, List.map_congr_left fun group hg => by
        rw [sortedBy_eq (e ▸ find) (e ▸ mem) hg]]
    rw [this]

/-- What `openWeb` finds is right. It may not be complete if it stops because of the depth, but then something that is
needed is missing, and the names can't be sorted. -/
theorem Agent.openWeb_mem {a : Agent} {live : List Known} : ∀ {fuel : Nat} {web : Web} {names : List String},
    (∀ x ∈ web, x.needs = a.openNeeds live x.name) → ∀ x ∈ a.openWeb live fuel web names, x.needs = a.openNeeds live x.name
  | 0, _, _, h => h
  | fuel + 1, web, names, h => by
    unfold Agent.openWeb
    split
    · exact h
    · refine Agent.openWeb_mem fun x hx => ?_
      rcases List.mem_append.mp hx with hx | hx
      · obtain ⟨name, _, rfl⟩ := List.mem_map.mp hx; rfl
      · exact h x hx

theorem Agent.openWeb_more {a : Agent} {live : List Known} {x : Links} : ∀ {fuel : Nat} {web : Web} {names : List String},
    x ∈ web → x ∈ a.openWeb live fuel web names
  | 0, _, _, h => h
  | fuel + 1, web, names, h => by
    unfold Agent.openWeb
    split
    · exact h
    · exact Agent.openWeb_more (List.mem_append.mpr (.inr h))

theorem stepsIn_cons (found : List (String × List Todo)) (x name : String) (steps : List Todo) :
    stepsIn ((x, steps) :: found) name = if x = name then steps else stepsIn found name := by
  unfold stepsIn; rw [List.find?_cons]; split <;> simp_all

theorem stepsForAll_eq {a : Agent} {s : State} {names : List String}
    (closed : ∀ name ∈ names, ∀ f, a.find name = some f → ∀ m ∈ f.needed, m ∈ names) {fuel : Nat} {found : List (String × List Todo)}
    (h : ∀ name ∈ names, stepsIn found name = dedup (todo a s fuel name)) : ∀ name ∈ names,
    stepsIn (stepsForAll a s (counting s.known) (reachFor a s names) names found) name = dedup (todo a s (fuel + 1) name) := by
  intro name hn
  unfold stepsForAll
  rw [stepsIn, find_map names (fun name => distinctSteps (stepsFor a s (counting s.known) (reachFor a s names) found name)) hn,
    distinctSteps_eq, stepsFor_eq hn, todo_succ]
  refine todoWith_dedup a s name _ _ fun f find _ m hm _ => ?_
  rw [h m (closed name hn f find m hm), dedup_idem]

theorem rounds_eq {a : Agent} {s : State} {names : List String}
    (closed : ∀ name ∈ names, ∀ f, a.find name = some f → ∀ m ∈ f.needed, m ∈ names) :
    ∀ (counter : List Fact) (fuel : Nat) (found : List (String × List Todo)),
    (∀ name ∈ names, stepsIn found name = dedup (todo a s fuel name)) → ∀ name ∈ names,
    stepsIn (counter.foldl (fun found _ => stepsForAll a s (counting s.known) (reachFor a s names) names found) found) name
      = dedup (todo a s (fuel + counter.length) name)
  | [], _, _, h => h
  | _ :: counter, fuel, found, h => by
    intro name hn
    rw [List.foldl_cons, rounds_eq closed counter (fuel + 1) _ (stepsForAll_eq closed h) name hn, List.length_cons,
      Nat.add_right_comm, Nat.add_assoc]

@[csimp] theorem plan_fast : @plan = @planFast := by
  funext a s name
  have spec : plan a s name = dedup (todo a s a.depth name) := rfl
  rw [spec]
  unfold planFast
  dsimp only
  split
  · rename_i h
    simp only [Bool.and_eq_true, decide_eq_true_eq] at h
    obtain ⟨none_left, enough⟩ := h
    generalize hweb : a.openWeb (counting s.known) a.depth [] [name] = web at *
    have right : ∀ x ∈ web, x.needs = a.openNeeds (counting s.known) x.name := hweb ▸ Agent.openWeb_mem (by simp)
    have here : name ∈ web.order.names := by
      refine Web.order_all none_left (x := ⟨name, a.openNeeds (counting s.known) name⟩) ?_
      rw [← hweb]; unfold Agent.depth Agent.openWeb
      exact Agent.openWeb_more (by simp)
    generalize hall : reachFor a s web.order.names = reach
    have all := Web.InOrder.fold 0 (value := fun fuel x => dedup (todo a s fuel x)) (get := stepsIn)
      (add := fun found x => (x, distinctSteps (stepsFor a s (counting s.known) reach found x)) :: found) (start := [])
      (fun found x y ne => by rw [stepsIn_cons, ite_eq_right (Ne.symm ne)])
      (fun names found x needs sorted mem ready below other fuel enough => by
        have hx : x ∈ web.order.names := Web.order_all none_left mem
        rw [stepsIn_cons, ite_eq_left rfl, distinctSteps_eq, ← hall, stepsFor_eq hx, todo_succ]
        refine todoWith_dedup a s x _ _ fun f find unknown m hm free => ?_
        rw [below m (ready m ?_) fuel enough, dedup_idem]
        rw [show needs = a.openNeeds (counting s.known) x from right _ mem]
        simp only [Agent.openNeeds, find, Fact.holdsIn_eq, unknown, live_any]
        refine List.mem_filter.mpr ⟨hm, ?_⟩
        revert free
        cases (look s.known m).isSome <;> cases (a.find m) <;> simp)
      web.order_sound.1.sorted
    exact (all.1 name here _ enough).symm
  · have closed : ∀ x ∈ unseen [] (name :: a.facts.flatMap fun f => f.name :: f.needed), ∀ f, a.find x = some f →
        ∀ m ∈ f.needed, m ∈ unseen [] (name :: a.facts.flatMap fun f => f.name :: f.needed) := by
      intro x _ f find m hm
      refine mem_unseen.mpr ⟨List.mem_cons_of_mem _ (List.mem_flatMap.mpr ⟨f, (Agent.find_some find).1, ?_⟩), by simp⟩
      exact List.mem_cons_of_mem _ hm
    have here : name ∈ unseen [] (name :: a.facts.flatMap fun f => f.name :: f.needed) := mem_unseen.mpr (by simp)
    generalize unseen [] (name :: a.facts.flatMap fun f => f.name :: f.needed) = names at *
    refine Eq.trans ?_ (stepsForAll_eq closed (rounds_eq (s := s) closed a.facts 0
      (names.map fun x => (x, [Todo.stuck x "its needs go round in circles"])) fun x hx => ?_) name here).symm
    · simp [Agent.depth]
    · rw [stepsIn, find_map names (fun x => [Todo.stuck x "its needs go round in circles"]) hx]; rfl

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

/-- This makes no plans for the requests after that one. -/
def focusFast (a : Agent) (s : State) : List Todo :=
  (s.wants.findSome? fun w =>
    let way := plan a s w
    if way.any Todo.isStuck then none else some way).getD []

@[csimp] theorem focus_fast : @focus = @focusFast := by
  funext a s
  unfold focus focusFast
  congr 1
  induction s.wants with
  | nil => rfl
  | cons w wants ih =>
    simp only [List.map_cons, List.find?_cons, List.findSome?_cons, ih]
    cases (plan a s w).any Todo.isStuck <;> rfl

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
