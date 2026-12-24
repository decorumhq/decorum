import Decorum.Proofs.Evidence

/-!
# The model can't give away what it was never told

These theorems are about how texts are made, at any moment of any conversation. The prompt is made from what
the engine remembers, and it's the same whatever the secret values in there are.

The engine also remembers texts. It makes some of them itself: the results of what-ifs, the lines that it
says, and what the model is told about mistakes in its note. The first two don't depend on secret values, and
the third is made from the note and the configuration alone (`mistakes_kept` in `Words.lean`). What the user
says, and the reason that application code gives, are passed on as they are.

The prompt is also the same, letter for letter, if every reference text whose needs aren't met is replaced by
an empty one.
-/

namespace Decorum

/-! ## Secret values -/

/-- Other values in place of the secret ones. They only have to agree in what the engine looks at: which of
them are equal, and which of the conditions in the configuration they meet. -/
structure Disguise (a : Agent) where
  swap : String → Value → Value
  plain : ∀ fact v, a.isSecret fact = false → swap fact v = v
  same : ∀ fact v w, (swap fact v).data = (swap fact w).data ↔ v.data = w.data
  limits : ∀ f ∈ a.facts, ∀ group ∈ f.allNeeds, ∀ way ∈ group, ∀ n ∈ way, ∀ v,
    n.test.passes (swap n.fact v) = n.test.passes v

variable {a : Agent}

def Input.wear (d : Disguise a) (i : Input) : Input := { i with value := d.swap i.fact i.value }

def Known.wear (d : Disguise a) (k : Known) : Known :=
  { k with value := d.swap k.fact k.value, inputs := k.inputs.map (Input.wear d) }

def Run.wear (d : Disguise a) (r : Run) : Run :=
  { r with inputs := r.inputs.map (Input.wear d), roots := r.roots.map (Input.wear d) }

def Failure.wear (d : Disguise a) (x : Failure) : Failure :=
  { x with inputs := x.inputs.map (Input.wear d), roots := x.roots.map (Input.wear d) }

def Deed.wear (d : Disguise a) (x : Deed) : Deed :=
  { x with value := d.swap x.fact x.value, inputs := x.inputs.map (Input.wear d) }

def Question.wear (d : Disguise a) (q : Question) : Question :=
  { q with inputs := q.inputs.map (Input.wear d), roots := q.roots.map (Input.wear d) }

def Turn.wear (d : Disguise a) (t : Turn) : Turn :=
  { t with inputs := t.inputs.map (Input.wear d), roots := t.roots.map (Input.wear d) }

def Aside.wear (d : Disguise a) (x : Aside) : Aside :=
  { x with inputs := x.inputs.map (Input.wear d) }

def Note.wear (d : Disguise a) (n : Note) : Note := { n with value := d.swap n.fact n.value }

def Notes.wear (d : Disguise a) (n : Notes) : Notes :=
  { n with
    facts := n.facts.map (Note.wear d)
    suppose := n.suppose.map fun x => { x with given := x.given.map (Note.wear d) } }

def Thought.wear (d : Disguise a) (t : Thought) : Thought :=
  { t with question := t.question.map (Question.wear d), notes := t.notes.map (Notes.wear d) }

/-- Everything that the engine remembers, with other secrets wherever there is a value. The texts stay as they
are. -/
def State.wear (d : Disguise a) (s : State) : State :=
  { s with
    known := s.known.map (Known.wear d)
    runs := s.runs.map (Run.wear d)
    failures := s.failures.map (Failure.wear d)
    deeds := s.deeds.map (Deed.wear d)
    asides := s.asides.map (Aside.wear d)
    talk := s.talk.map (Turn.wear d)
    receipts := s.receipts.map (Turn.wear d)
    thought := s.thought.map (Thought.wear d)
    question := s.question.map (Question.wear d)
    asked := s.asked.map (Question.wear d)
    declined := s.declined.map (Question.wear d)
    recheck := s.recheck.map (Input.wear d) }

section
variable (d : Disguise a)

theorem swap_same (fact : String) (v w : Value) :
    ((d.swap fact v).data == (d.swap fact w).data) = (v.data == w.data) := by
  rw [Bool.eq_iff_iff]; simp [d.same]

theorem any_same {α : Type} {p q : α → Bool} : ∀ {l : List α}, (∀ x ∈ l, p x = q x) →
    l.any p = l.any q
  | [], _ => rfl
  | x :: rest, h => by
    rw [List.any_cons, List.any_cons, h x (by simp), any_same fun y hy => h y (by simp [hy])]

theorem all_same {α : Type} {p q : α → Bool} : ∀ {l : List α}, (∀ x ∈ l, p x = q x) →
    l.all p = l.all q
  | [], _ => rfl
  | x :: rest, h => by
    rw [List.all_cons, List.all_cons, h x (by simp), all_same fun y hy => h y (by simp [hy])]

theorem filterMap_same {α β : Type} {g h : α → Option β} : ∀ {l : List α}, (∀ x ∈ l, g x = h x) →
    l.filterMap g = l.filterMap h
  | [], _ => rfl
  | x :: rest, same => by
    rw [List.filterMap_cons, List.filterMap_cons, same x (by simp),
      filterMap_same fun y hy => same y (by simp [hy])]

theorem look_name {known : List Known} {fact : String} {k : Known} (h : look known fact = some k) :
    k.fact = fact := (look_mem h).2

theorem alive_wear (known : List Known) : ∀ (fuel : Nat) (fact : String),
    alive fuel (known.map (Known.wear d)) fact = (alive fuel known fact).map (Known.wear d) := by
  intro fuel
  induction fuel with
  | zero => intro fact; rfl
  | succ fuel ih =>
    intro fact
    unfold alive
    rw [List.find?_map]
    have : ((fun k : Known => k.fact == fact) ∘ Known.wear d) = fun k => k.fact == fact := rfl
    rw [this]
    cases known.find? fun k => k.fact == fact with
    | none => rfl
    | some k =>
      have go : ∀ b c : Bool, b = c → (if b = true then some (k.wear d) else none)
          = (if c = true then some k else none).map (Known.wear d) := by
        rintro b _ rfl; split <;> rfl
      refine go _ _ ?_
      change (!k.spent && (k.inputs.map (Input.wear d)).all fun i =>
        match alive fuel (known.map (Known.wear d)) i.fact with
        | some x => x.value.data == i.value.data
        | none => k.firm) = _
      rw [List.all_map]
      congr 1
      refine all_same fun i _ => ?_
      dsimp only [Function.comp, Input.wear]
      rw [ih]
      cases below : alive fuel known i.fact with
      | none => rfl
      | some x =>
        have name : x.fact = i.fact := by simpa using List.find?_some (alive_find below)
        dsimp only [Option.map_some, Known.wear]
        rw [name, swap_same]

theorem look_wear (known : List Known) (fact : String) :
    look (known.map (Known.wear d)) fact = (look known fact).map (Known.wear d) := by
  unfold look; rw [List.length_map]; exact alive_wear d known _ fact

/-- Some fact of the agent has this need. -/
def Agent.needs (a : Agent) (n : Need) : Prop :=
  ∃ f ∈ a.facts, ∃ group ∈ f.allNeeds, ∃ way ∈ group, n ∈ way

theorem holds_wear (known : List Known) {n : Need} (needed : a.needs n) :
    n.holds (known.map (Known.wear d)) = n.holds known := by
  obtain ⟨f, hf, group, hg, way, hw, hn⟩ := needed
  unfold Need.holds
  rw [look_wear]
  cases looked : look known n.fact with
  | none => rfl
  | some k =>
    dsimp only [Option.map_some, Known.wear]
    rw [look_name looked, d.limits f hf group hg way hw n hn]

theorem ready_wear (known : List Known) {f : Fact} (mem : f ∈ a.facts) :
    f.ready (known.map (Known.wear d)) = f.ready known :=
  all_same fun group hg => any_same fun way hw => all_same fun _ hn =>
    holds_wear d known ⟨f, mem, group, hg, way, hw, hn⟩

theorem current_wear (known : List Known) (inputs : List Input) :
    current (inputs.map (Input.wear d)) (known.map (Known.wear d)) = current inputs known := by
  unfold current
  rw [List.all_map]
  refine all_same fun i _ => ?_
  dsimp only [Function.comp, Input.wear]
  rw [look_wear]
  cases looked : look known i.fact with
  | none => rfl
  | some k =>
    dsimp only [Option.map_some, Known.wear]
    rw [look_name looked, swap_same]

theorem undisturbed_wear (known : List Known) (inputs : List Input) :
    undisturbed (inputs.map (Input.wear d)) (known.map (Known.wear d)) = undisturbed inputs known := by
  unfold undisturbed
  rw [List.all_map]
  refine all_same fun i _ => ?_
  dsimp only [Function.comp, Input.wear]
  rw [look_wear]
  cases looked : look known i.fact with
  | none => rfl
  | some k =>
    dsimp only [Option.map_some, Known.wear]
    rw [look_name looked, swap_same]

theorem outdated_wear (known : List Known) (q : Question) :
    (q.wear d).outdated a (known.map (Known.wear d)) = q.outdated a known := by
  unfold Question.outdated Question.wear
  dsimp only
  rw [List.filter_map]
  exact congrArg _ (undisturbed_wear d known _)

theorem factHolds_wear (s : State) {f : Fact} (mem : f ∈ a.facts) : f.holds (s.wear d) = f.holds s := by
  unfold Fact.holds State.wear
  dsimp only
  rw [look_wear, ready_wear d _ mem]
  split <;> simp

theorem lasting_wear (inputs : List Input) :
    lasting a (inputs.map (Input.wear d)) = (lasting a inputs).map (Input.wear d) := by
  unfold lasting; rw [List.filter_map]; rfl

theorem refusedLine_wear (s : State) (f : Fact) : refusedLine a f (s.wear d) = refusedLine a f s := by
  unfold refusedLine State.wear
  dsimp only
  rw [List.any_map]
  refine any_same fun q _ => ?_
  dsimp only [Function.comp, Question.wear]
  rw [lasting_wear, current_wear]

theorem wornLine_wear (s : State) (f : Fact) : wornLine a f (s.wear d) = wornLine a f s := by
  unfold wornLine State.wear
  dsimp only
  rw [List.filter_map, List.length_map]
  have : ((fun q : Question => q.fact == f.name
      && current (lasting a q.roots) (s.known.map (Known.wear d))) ∘ Question.wear d)
        = fun q => q.fact == f.name && current (lasting a q.roots) s.known := by
    funext q; dsimp only [Function.comp, Question.wear]; rw [lasting_wear, current_wear]
  rw [this]

theorem lapsed_wear (known : List Known) (f : Fact) :
    f.lapsed (known.map (Known.wear d)) = f.lapsed known := by
  unfold Fact.lapsed
  rw [List.find?_map, show ((fun k : Known => k.fact == f.name) ∘ Known.wear d)
    = fun k => k.fact == f.name from rfl]
  cases known.find? fun k => k.fact == f.name with
  | none => rfl
  | some k =>
    simp only [Option.map_some, Known.wear]
    rw [List.filter_map]
    exact congrArg not (current_wear d _ _)

theorem recalls_wear (s : State) (name : String) : recalls a (s.wear d) name = recalls a s name := by
  unfold recalls State.wear
  dsimp only
  simp only [lapsed_wear, List.any_map, Function.comp_def, Deed.wear, Known.wear]

/-- A condition that doesn't look at the values in a turn gives the same result for both states. -/
theorem talk_wear (s : State) (p : Turn → Bool) (blind : ∀ t : Turn, p (t.wear d) = p t) :
    (s.wear d).talk.any p = s.talk.any p := by
  unfold State.wear; dsimp only; rw [List.any_map]; exact any_same fun t _ => blind t

theorem told_wear (s : State) (x : Aside) : (x.wear d).told (s.wear d) = x.told s := by
  unfold Aside.told Aside.telling Aside.wear
  dsimp only
  cases x.turn with
  | none => rfl
  | some id => simp only [Option.map_some]; rw [talk_wear d s _ fun _ => rfl]

theorem knows_wear (s : State) (fact reason : String) (telling : Bool) :
    (s.wear d).knows fact reason telling = s.knows fact reason telling := by
  unfold State.knows
  rw [show (s.wear d).failures = s.failures.map (Failure.wear d) from rfl, ← List.map_reverse, List.find?_map,
    show ((fun x : Failure => x.fact == fact && x.reason == reason) ∘ Failure.wear d)
      = fun x => x.fact == fact && x.reason == reason from rfl]
  cases s.failures.reverse.find? fun x => x.fact == fact && x.reason == reason with
  | none => rfl
  | some x =>
    simp only [Option.map_some]
    exact any_same fun y _ => congrArg (fun b => y.run == x.id && (telling || !b)) (talk_wear d s _ fun _ => rfl)

theorem worded_wear (s : State) (fact reason : String) : (s.wear d).worded fact reason = s.worded fact reason := by
  unfold State.worded
  rw [show (s.wear d).failures = s.failures.map (Failure.wear d) from rfl, ← List.map_reverse, List.find?_map,
    show ((fun x : Failure => x.fact == fact && x.reason == reason) ∘ Failure.wear d)
      = fun x => x.fact == fact && x.reason == reason from rfl, Option.map_map]
  rfl

theorem turnedDown_wear (s : State) (fact : String) :
    (s.wear d).turnedDown fact = (s.turnedDown fact).map (Failure.wear d) := by
  unfold State.turnedDown
  rw [show (s.wear d).known = s.known.map (Known.wear d) from rfl,
    show (s.wear d).failures = s.failures.map (Failure.wear d) from rfl, List.find?_map, ← List.map_reverse,
    show ((fun k : Known => k.fact == fact) ∘ Known.wear d) = fun k => k.fact == fact from rfl]
  cases s.known.find? fun k => k.fact == fact with
  | none => rfl
  | some k =>
    simp only [Option.map_some]
    show (if !k.spent then none else _) = Option.map _ (if !k.spent then none else _)
    split
    · rfl
    · rw [List.find?_map]; rfl

theorem turnedDownLine_wear (s : State) (fact : String) : turnedDownLine (s.wear d) fact = turnedDownLine s fact := by
  unfold turnedDownLine
  rw [turnedDown_wear]
  cases s.turnedDown fact <;> rfl

theorem todoLine_wear (s : State) (f : Fact) : todoLine a f (s.wear d) = todoLine a f s := by
  unfold todoLine
  rw [refusedLine_wear, wornLine_wear, talk_wear d s _ fun _ => rfl]
  have : ((s.wear d).question.map fun q => q.fact == f.name && !q.outdated a (s.wear d).known)
      = s.question.map fun q => q.fact == f.name && !q.outdated a s.known := by
    unfold State.wear
    dsimp only
    rw [Option.map_map]
    refine congrArg (Option.map · s.question) (funext fun q => ?_)
    dsimp only [Function.comp]
    rw [outdated_wear]
    rfl
  rw [this]

theorem running_wear (s : State) (f : Fact) : running f (s.wear d) = running f s := by
  unfold running State.wear
  dsimp only
  rw [List.any_map]
  refine any_same fun r _ => ?_
  dsimp only [Function.comp, Run.wear]
  rw [current_wear]

theorem stands_wear (x : Failure) (w : Work) (known : List Known) :
    (x.wear d).stands a w (known.map (Known.wear d)) = x.stands a w known := by
  unfold Failure.stands Failure.wear
  dsimp only
  split
  · rw [lasting_wear, current_wear]
  · rw [current_wear]

theorem blocked_wear (s : State) (f : Fact) (w : Work) :
    blocked a f w (s.wear d) = blocked a f w s := by
  have failed : ((s.wear d).failures.filter fun x => x.fact == f.name)
      = (s.failures.filter fun x => x.fact == f.name).map (Failure.wear d) := by
    unfold State.wear; dsimp only; rw [List.filter_map]; rfl
  have tried : attempts f w false (s.wear d) = attempts f w false s := by
    unfold attempts
    dsimp only
    have tries : ((s.wear d).failures.filter fun x => x.fact == f.name && !x.free)
        = (s.failures.filter fun x => x.fact == f.name && !x.free).map (Failure.wear d) := by
      unfold State.wear; dsimp only; rw [List.filter_map]; rfl
    rw [tries, List.length_map, List.filter_map, List.length_map]
    have : ((s.wear d).runs.filter fun r => r.fact == f.name && !r.late)
        = (s.runs.filter fun r => r.fact == f.name && !r.late).map (Run.wear d) := by
      unfold State.wear; dsimp only; rw [List.filter_map]; rfl
    rw [this, List.length_map]
    rfl
  unfold blocked
  dsimp only
  rw [tried, failed]
  generalize (s.failures.filter fun x => x.fact == f.name) = l
  have counted : ((l.map (Failure.wear d)).filter fun x => !x.free)
      = (l.filter fun x => !x.free).map (Failure.wear d) := by rw [List.filter_map]; rfl
  rw [counted, List.any_map, List.length_map, List.getLast?_map, Option.map_map, List.find?_map]
  have : ((fun x : Failure => x.stands a w (s.wear d).known) ∘ Failure.wear d)
      = fun x => x.stands a w s.known := funext fun x => stands_wear d x w s.known
  rw [this]
  cases l.find? fun x => x.stands a w s.known <;> rfl

theorem settledWork_wear (s : State) (f : Fact) :
    settledWork a f (s.wear d) = settledWork a f s := by
  unfold settledWork
  simp only [running_wear, blocked_wear]

theorem finalStep_wear (s : State) (f : Fact) : finalStep a f (s.wear d) = finalStep a f s := by
  unfold finalStep
  have silenced : silenced (s.wear d) = silenced s := by
    unfold silenced State.wear
    dsimp only
    rw [Option.isNone_map]
  rw [show skipped f (s.wear d) = skipped f s by unfold skipped; rw [silenced]; rfl]
  simp only [todoLine_wear]

theorem isSecret_of {fact : String} {f : Fact} (find : a.find fact = some f) :
    a.isSecret fact = f.secret := by simp [Agent.isSecret, find]

theorem unfit_wear {tongue : Option String} {k : Known} {fact : String} {g : Fact} (name : k.fact = fact)
    (find : a.find fact = some g) :
    g.unfit (k.wear d).value ((k.wear d).value.textIn tongue) = g.unfit k.value (k.value.textIn tongue) := by
  unfold Fact.unfit Known.wear
  cases secret : g.secret with
  | true => simp
  | false =>
    dsimp only
    rw [name, d.plain fact k.value (by rw [isSecret_of find, secret])]

/-- Sorting the ways adds none. -/
theorem mem_sorted {f : Fact} {s : State} {group : List Way} {way : Way}
    (h : way ∈ sorted a f s group) : way ∈ group := by
  unfold sorted at h
  split at h
  · exact h
  split at h
  · exact h
  · rcases List.mem_append.mp h with h | h <;> exact (List.mem_filter.mp h).1

/-- The language that the user speaks can't be secret, so it's the same in both states. -/
theorem spoken_wear (ok : Checked a) (s : State) : a.spoken (s.wear d).known = a.spoken s.known := by
  unfold Checked Agent.allProblems at ok
  simp only [List.append_eq_nil_iff] at ok
  have ok := ok.1.2
  unfold languageProblems at ok
  unfold Agent.spoken Agent.tongue
  cases tongue : a.language with
  | none => rfl
  | some l =>
    simp only [tongue] at ok
    have plain : a.isSecret l = false := by
      unfold Agent.isSecret
      cases find : a.find l with
      | none => simp [find] at ok
      | some f =>
        simp only [find] at ok
        split at ok
        · cases ok
        · rename_i plain; simpa using plain
    simp only [Option.bind_some]
    rw [show (s.wear d).known = s.known.map (Known.wear d) from rfl, look_wear]
    cases looked : look s.known l with
    | none => rfl
    | some k =>
      simp only [Option.map_some, Option.bind_some, Known.wear]
      rw [look_name looked, d.plain l k.value plain]

theorem todo_wear (ok : Checked a) (s : State) : ∀ (fuel : Nat) (name : String),
    todo a (s.wear d) fuel name = todo a s fuel name := by
  intro fuel
  induction fuel with
  | zero => intro name; rfl
  | succ fuel ih =>
    intro name
    unfold todo
    cases find : a.find name with
    | none => rfl
    | some f =>
      have mem := (Agent.find_mem find).1
      dsimp only
      rw [factHolds_wear d s mem, settledWork_wear, finalStep_wear]
      have go : ∀ x y : List Todo, x = y →
          (if f.holds s = true then []
            else if (!(settledWork a f s).isEmpty) = true then settledWork a f s
            else if (!x.isEmpty) = true then x else finalStep a f s)
          = (if f.holds s = true then []
            else if (!(settledWork a f s).isEmpty) = true then settledWork a f s
            else if (!y.isEmpty) = true then y else finalStep a f s) := by
        rintro x _ rfl; rfl
      refine go _ _ ?_
      rw [List.flatMap_def, List.flatMap_def]
      congr 1
      refine List.map_congr_left fun group hg => ?_
      have holds : ∀ way ∈ group, ∀ n ∈ way, n.holds (s.wear d).known = n.holds s.known :=
        fun way hw n hn => holds_wear d s.known ⟨f, mem, group, hg, way, hw, hn⟩
      rw [any_same fun way hw => all_same fun n hn => holds way hw n hn]
      split
      · rfl
      · congr 1
        rw [show sorted a f (s.wear d) group = sorted a f s group from rfl]
        refine List.map_congr_left fun way hw => ?_
        rw [List.flatMap_def, List.flatMap_def]
        congr 1
        refine List.map_congr_left fun n hn => ?_
        rw [holds way (mem_sorted hw) n hn]
        split
        · rfl
        · rw [show (s.wear d).known = s.known.map (Known.wear d) from rfl, look_wear, ih]
          cases looked : look s.known n.fact with
          | none => rfl
          | some k =>
            cases find : a.find n.fact with
            | none => rfl
            | some g =>
              have spoken : a.spoken (s.known.map (Known.wear d)) = a.spoken s.known := spoken_wear d ok s
              simp only [Option.map_some, spoken, unfit_wear d (look_name looked) find]

theorem plan_wear (ok : Checked a) (s : State) (name : String) : plan a (s.wear d) name = plan a s name := by
  unfold plan; rw [todo_wear d ok]

theorem missing_wear (ok : Checked a) (s : State) : missing a (s.wear d) = missing a s := by
  unfold missing focus
  simp only [plan_wear d ok]
  rfl

theorem knownLines_wear (ok : Checked a) (s : State) : knownLines a (s.wear d) = knownLines a s := by
  unfold knownLines
  rw [spoken_wear d ok]
  rw [show (s.wear d).known = s.known.map (Known.wear d) from rfl, ← List.map_reverse,
    List.filterMap_map]
  refine filterMap_same fun k _ => ?_
  dsimp only [Function.comp]
  rw [show (k.wear d).fact = k.fact from rfl, look_wear]
  cases find : a.find k.fact with
  | none => rfl
  | some f =>
    dsimp only
    have void : f.void (k.wear d).value = f.void k.value := by
      unfold Fact.void Known.wear
      cases secret : f.secret with
      | true => rfl
      | false => dsimp only; rw [d.plain k.fact k.value (by rw [isSecret_of find, secret])]
    rw [void]
    split
    · cases looked : look s.known k.fact with
      | none => rfl
      | some x =>
        simp only [Option.map_some]
        congr 1
        unfold Known.brief Known.wear
        cases secret : f.secret with
        | true => rfl
        | false =>
          dsimp only
          rw [look_name looked, d.plain k.fact x.value (by rw [isSecret_of find, secret])]
    · rfl

theorem deeds_wear (tongue : Option String) (s : State) :
    (s.wear d).deeds.map (deedLine a tongue) = s.deeds.map (deedLine a tongue) := by
  unfold State.wear
  dsimp only
  rw [List.map_map]
  refine List.map_congr_left fun x _ => ?_
  dsimp only [Function.comp]
  unfold deedLine Deed.wear
  cases secret : a.isSecret x.fact with
  | true => simp
  | false => simp [d.plain x.fact x.value secret]

theorem learned_wear (s : State) : learned a (s.wear d) = learned a s := by
  have last : (((s.wear d).talk.reverse.find? fun t => t.own).map fun t => t.id)
      = (s.talk.reverse.find? fun t => t.own).map fun t => t.id := by
    rw [show (s.wear d).talk = s.talk.map (Turn.wear d) from rfl, ← List.map_reverse, List.find?_map,
      Option.map_map]
    rfl
  have seen : ∀ fact, (look (s.wear d).known fact).map (fun k => k.turn) = (look s.known fact).map fun k => k.turn := by
    intro fact
    rw [show (s.wear d).known = s.known.map (Known.wear d) from rfl, look_wear, Option.map_map]
    rfl
  have since : ∀ (known : List Known) (fact : String) (n : Nat), (look known fact).map (fun k => decide (n < k.turn))
      = ((look known fact).map fun k => k.turn).map fun t => decide (n < t) := by
    intro known fact n; rw [Option.map_map]; rfl
  unfold learned
  simp only [since, seen, last]
  rfl

theorem theirTurn_wear (ok : Checked a) (s : State) : theirTurn a (s.wear d) = theirTurn a s := by
  have back : ((s.wear d).recheck.any fun i => current [i] (s.wear d).known)
      = s.recheck.any fun i => current [i] s.known := by
    rw [show (s.wear d).recheck = s.recheck.map (Input.wear d) from rfl, List.any_map]
    exact any_same fun i _ => current_wear d s.known [i]
  unfold theirTurn
  rw [back]
  simp only [missing_wear d ok, plan_wear d ok, knows_wear]
  rfl

theorem mends_wear (ok : Checked a) (s : State) : mends a (s.wear d) = mends a s := by
  unfold mends
  rw [theirTurn_wear d ok, learned_wear]
  rfl

/-- **Secrets stay secret.** What the model is shown is the same whatever the secret values are, everywhere in
what the engine remembers. The model can only tell which conditions they meet, and whether they're the same as
before. -/
theorem secrets_kept (ok : Checked a) (s : State) : brief a (s.wear d) = brief a s := by
  have situations : situation a (s.wear d) = situation a s := by
    have opened : openLines a (s.wear d) = openLines a s := by
      refine filterMap_same fun f mem => ?_
      rw [show (s.wear d).known = s.known.map (Known.wear d) from rfl, ready_wear d _ mem]
    have wants : wantLines a (s.wear d) = wantLines a s := by
      unfold wantLines Todo.describe; simp only [plan_wear d ok, recalls_wear, knows_wear, worded_wear, turnedDownLine_wear]; rfl
    have shelved : shelvedLines a (s.wear d) = shelvedLines a s := by
      unfold shelvedLines; simp only [refusedLine_wear, wornLine_wear]
    have closing : closingLines a (s.wear d) = closingLines a s := by
      unfold closingLines focus
      have same : (s.wear d).question.isNone = s.question.isNone := by
        rw [show (s.wear d).question = s.question.map (Question.wear d) from rfl, Option.isNone_map]
      simp only [missing_wear d ok, plan_wear d ok, mends_wear d ok, same]; rfl
    have question : questionLines a (s.wear d) = questionLines a s := by
      unfold questionLines
      rw [show (s.wear d).question = s.question.map (Question.wear d) from rfl]
      cases s.question with
      | none => rfl
      | some q =>
        simp only [Option.map_some]
        have : (q.wear d).replied (s.wear d) = q.replied s := talk_wear d s _ fun _ => rfl
        rw [this]
        simp only [wornLine_wear]
        rfl
    have recheck : recheckLines (s.wear d) = recheckLines s := by
      unfold recheckLines State.wear
      dsimp only
      rw [List.isEmpty_map, List.map_map]
      rfl
    have balked : balkedLines a (s.wear d) = balkedLines a s := by
      unfold balkedLines Decorum.balked; simp only [plan_wear d ok]; rfl
    have turns : turnLines a (s.wear d) = turnLines a s := by
      have spoken : spoke (s.wear d) = spoke s := by
        unfold spoke State.wear
        dsimp only
        rw [← List.map_reverse, List.takeWhile_map, List.any_map]
        rfl
      unfold turnLines
      rw [learned_wear, spoken, theirTurn_wear d ok, mends_wear d ok]
      unfold State.wear
      dsimp only
      rw [List.getLast?_map, ← List.map_reverse, List.takeWhile_map, List.any_map]
      cases s.talk.getLast? <;> rfl
    have asides : (((s.wear d).asides.filter fun x => !x.told (s.wear d)).map fun x => x.text)
        = (s.asides.filter fun x => !x.told s).map fun x => x.text := by
      have : ((fun x : Aside => !x.told (s.wear d)) ∘ Aside.wear d) = fun x => !x.told s := by
        funext x; dsimp only [Function.comp]; rw [told_wear]
      rw [show (s.wear d).asides = s.asides.map (Aside.wear d) from rfl, List.filter_map, this,
        List.map_map]
      rfl
    have heading : correction (s.wear d) = correction s := by
      unfold correction
      rw [show (s.wear d).deeds.isEmpty = s.deeds.isEmpty from by unfold State.wear; dsimp only; rw [List.isEmpty_map]]
    unfold situation nowLines
    rw [heading, knownLines_wear d ok, opened, spoken_wear d ok, deeds_wear, wants, balked, shelved, closing, question, recheck, turns, asides]
    rfl
  unfold brief
  rw [situations]
  congr 1
  rw [show (s.wear d).talk = s.talk.map (Turn.wear d) from rfl, List.map_map]
  rfl

/-- **What-ifs don't give secrets away either.** The text of a result is the same whatever secret values it
was looked up with, in every language. (A secret lookup can't be used for a what-if at all.) -/
theorem asides_kept (tongue : Option String) (r : Run) (result : String) :
    asideLine a tongue (r.wear d) result = asideLine a tongue r result := by
  have same : ((r.wear d).inputs.filter fun i => !a.isSecret i.fact && !a.isConfirm i.fact)
      = r.inputs.filter fun i => !a.isSecret i.fact && !a.isConfirm i.fact := by
    unfold Run.wear
    dsimp only
    rw [List.filter_map]
    refine (List.map_congr_left fun i hi => ?_).trans (List.map_id _)
    have plain := (List.mem_filter.mp hi).2
    dsimp only [Function.comp, Input.wear] at plain
    simp only [Bool.and_eq_true, Bool.not_eq_eq_eq_not, Bool.not_true] at plain
    have plain := plain.1
    unfold Input.wear
    rw [d.plain i.fact i.value plain]
    rfl
  unfold asideLine
  rw [same]
  rfl

/-- A line that names no secret is the same whatever the secrets are. -/
theorem fill_kept (tongue : Option String) {line : Line} (plain : ∀ p ∈ line, ∀ facts, p = .value facts →
    ∀ fact ∈ facts, a.isSecret fact = false) (inputs : List Input) :
    fill tongue line (inputs.map (Input.wear d)) = fill tongue line inputs := by
  have piece : ∀ p ∈ line, p.fill tongue (inputs.map (Input.wear d)) = p.fill tongue inputs := by
    intro p hp
    cases p with
    | words text => rfl
    | value facts =>
      have same : facts.filterMap (fun fact =>
            ((inputs.map (Input.wear d)).find? fun i => i.fact == fact).map fun i => i.value.textIn tongue)
          = facts.filterMap fun fact =>
            (inputs.find? fun i => i.fact == fact).map fun i => i.value.textIn tongue := by
        refine filterMap_same fun fact hf => ?_
        rw [List.find?_map]
        have : ((fun i : Input => i.fact == fact) ∘ Input.wear d) = fun i => i.fact == fact := rfl
        rw [this]
        cases found : inputs.find? fun i => i.fact == fact with
        | none => rfl
        | some i =>
          have name : i.fact = fact := by simpa using List.find?_some found
          simp only [Option.map_some, Input.wear, name, d.plain fact i.value (plain _ hp facts rfl fact hf)]
      unfold Piece.fill
      dsimp only
      rw [same]
  unfold fill
  generalize "" = sofar
  induction line generalizing sofar with
  | nil => rfl
  | cons p rest ih =>
    simp only [List.foldl_cons]
    rw [piece p (by simp)]
    exact ih (fun q hq => plain q (by simp [hq])) (fun q hq => piece q (by simp [hq])) _

theorem gist_mem {line : Line} : ∀ p ∈ gist line, p ∈ line := by
  have go : ∀ (rest : Line) (split : Split), (∀ p ∈ split.seen, p ∈ line) → (∀ p ∈ split.kept, p ∈ line) →
      (∀ p ∈ rest, p ∈ line) → ∀ p ∈ (rest.foldl (fun (s : Split) piece =>
        let seen := s.seen ++ [piece]
        match piece with
        | .words _ => { s with seen := seen }
        | .value _ => { seen := seen, kept := seen }) split).kept, p ∈ line := by
    intro rest
    induction rest with
    | nil => exact fun _ _ kept _ => kept
    | cons x rest ih =>
      intro split seen kept all
      have more : ∀ p ∈ split.seen ++ [x], p ∈ line := by
        intro p hp
        rcases List.mem_append.mp hp with hp | hp
        · exact seen p hp
        · rw [List.mem_singleton.mp hp]; exact all x (by simp)
      rw [List.foldl_cons]
      refine ih _ ?_ ?_ fun p hp => all p (by simp [hp])
      · cases x <;> exact more
      · cases x
        · exact kept
        · exact more
  unfold gist
  dsimp only
  split
  · exact fun _ h => h
  · exact go line {} (by simp) (by simp) fun _ h => h

/-- A fact that is secret is secret in every language. -/
theorem isSecret_version {tongue : Option String} {v : Agent} (speaks : (tongue, v) ∈ a.versions)
    (fact : String) : v.isSecret fact = a.isSecret fact := by
  unfold Agent.isSecret
  cases found : v.find fact with
  | some g =>
    obtain ⟨f, find, same⟩ := find_version speaks found
    rw [find]
    rcases same with rfl | ⟨w, rfl⟩ <;> rfl
  | none =>
    cases find : a.find fact with
    | none => rfl
    | some f =>
      obtain ⟨g, here, _⟩ := version_find speaks find
      rw [found] at here; cases here

/-- **The lines that the engine says don't give secrets away, in any of its languages.** If the agent has
passed the check, every line is the same whatever the secret values are, with its other values in the language
of the line. The same goes for the part of the line that the user has to hear. -/
theorem lines_kept (ok : Checked a) {tongue : Option String} {v : Agent} (speaks : (tongue, v) ∈ a.versions)
    {f : Fact} (mem : f ∈ v.facts) {line : Line} (its : line ∈ f.lines) (inputs : List Input) :
    fill tongue line (inputs.map (Input.wear d)) = fill tongue line inputs
      ∧ fill tongue (gist line) (inputs.map (Input.wear d)) = fill tongue (gist line) inputs := by
  have ok := ok.version speaks
  unfold Agent.problems at ok
  simp only [List.append_eq_nil_iff, List.flatMap_eq_nil_iff] at ok
  have shape := ok.1.1.2 f mem
  have plain : ∃ what more, lineProblems v f what line more = [] := by
    unfold howProblems workProblems at shape
    unfold Fact.lines at its
    split at its <;> rename_i how
    · simp only [how, List.append_eq_nil_iff] at shape
      rcases List.mem_cons.mp its with rfl | its
      · exact ⟨_, _, shape.1.1.1.1.1.1.1⟩
      rcases List.mem_cons.mp its with rfl | its
      · exact ⟨_, _, shape.1.1.1.1.1.1.2⟩
      · rw [List.mem_singleton.mp its]; exact ⟨_, _, shape.1.1.1.1.1.2⟩
    · simp only [how, List.append_eq_nil_iff] at shape
      rw [List.mem_singleton.mp its]; exact ⟨_, _, shape.1⟩
    · simp only [how, List.append_eq_nil_iff] at shape
      rw [List.mem_singleton.mp its]; exact ⟨_, _, shape.1.1⟩
    · cases its
  obtain ⟨what, more, plain⟩ := plain
  have plain : ∀ p ∈ line, ∀ facts, p = .value facts → ∀ fact ∈ facts, a.isSecret fact = false := by
    rintro p hp facts rfl fact hf
    have := List.flatMap_eq_nil_iff.mp plain _ hp
    simp only [List.append_eq_nil_iff] at this
    obtain ⟨sure, each⟩ := this
    have each := List.filterMap_eq_nil_iff.mp each fact hf
    rw [← isSecret_version speaks]
    unfold Agent.isSecret
    split at each
    · rename_i g find
      simp only [find, Option.map_some, Option.getD_some]
      split at each
      · cases each
      · rename_i open_; simpa using open_
    · split at sure
      · rename_i there; rw [ite_eq_left there] at each; cases each
      · cases sure
  exact ⟨fill_kept d tongue plain inputs, fill_kept d tongue (fun p hp => plain p (gist_mem p hp)) inputs⟩

/-! ## Texts that are still locked -/

/-- Removes the text of `f` if its needs aren't met. -/
def Fact.lock (known : List Known) (f : Fact) : Fact :=
  match f.how with
  | .know _ => if !f.needs.isEmpty && !f.ready known then { f with how := .know "" } else f
  | _ => f

def Agent.lock (a : Agent) (known : List Known) : Agent :=
  { a with facts := a.facts.map (Fact.lock known) }

variable {known : List Known}

/-- Either nothing is removed, or it's a text whose needs aren't met. -/
theorem lock_cases (f : Fact) : f.lock known = f
    ∨ f.lock known = { f with how := .know "" } ∧ (∃ text, f.how = .know text)
      ∧ f.needs.isEmpty = false ∧ f.ready known = false := by
  unfold Fact.lock
  split
  · rename_i text how
    split
    · rename_i shut
      simp only [Bool.and_eq_true, Bool.not_eq_eq_eq_not, Bool.not_true] at shut
      exact .inr ⟨rfl, ⟨text, how⟩, shut⟩
    · exact .inl rfl
  · exact .inl rfl

/-- A function that doesn't look at the text of a fact gives the same result for both. -/
theorem lock_same {β : Sort _} (g : Fact → β)
    (blind : ∀ f text, f.how = .know text → g { f with how := .know "" } = g f) (f : Fact) :
    g (f.lock known) = g f := by
  rcases lock_cases (known := known) f with same | ⟨same, ⟨text, how⟩, _⟩
  · rw [same]
  · rw [same]; exact blind f text how

theorem lock_name (f : Fact) : (f.lock known).name = f.name := lock_same Fact.name (by simp) f
theorem lock_about (f : Fact) : (f.lock known).about = f.about := lock_same Fact.about (by simp) f
theorem lock_secret (f : Fact) : (f.lock known).secret = f.secret := lock_same Fact.secret (by simp) f
theorem lock_allNeeds (f : Fact) : (f.lock known).allNeeds = f.allNeeds :=
  lock_same Fact.allNeeds (by intro f _ how; simp [Fact.allNeeds, how]) f
theorem lock_confirms (f : Fact) : (f.lock known).confirms = f.confirms :=
  lock_same Fact.confirms (by intro f _ how; simp [Fact.confirms, how]) f
theorem lock_button (f : Fact) : (f.lock known).button = f.button :=
  lock_same Fact.button (by intro f _ how; simp [Fact.button, how]) f
theorem lock_acts (f : Fact) : (f.lock known).acts = f.acts :=
  lock_same Fact.acts (by intro f _ how; simp [Fact.acts, how]) f
theorem lock_watched (f : Fact) : (f.lock known).watched = f.watched :=
  lock_same Fact.watched (by intro f _ how; simp [Fact.watched, how]) f
theorem lock_away (f : Fact) : (f.lock known).away = f.away :=
  lock_same Fact.away (by intro f _ how; simp [Fact.away, how]) f
theorem lock_guessed (f : Fact) : (f.lock known).guessed = f.guessed :=
  lock_same Fact.guessed (by intro f _ how; simp [Fact.guessed, how]) f
theorem lock_blank (f : Fact) : (f.lock known).blank = f.blank :=
  lock_same Fact.blank (by intro f _ how; simp [Fact.blank, how]) f
theorem lock_unasked (f : Fact) : (f.lock known).unasked = f.unasked :=
  lock_same Fact.unasked (by simp) f
theorem lock_void (v : Value) (f : Fact) : (f.lock known).void v = f.void v := by
  unfold Fact.void; rw [lock_secret, lock_watched]
theorem lock_listed (f : Fact) : (f.lock known).listed = f.listed :=
  lock_same Fact.listed (by intro f _ how; simp [Fact.listed, Fact.acts, how]) f

theorem find_lock (name : String) :
    (a.lock known).find name = (a.find name).map (Fact.lock known) := by
  unfold Agent.find Agent.lock
  rw [List.find?_map]
  congr
  funext f; simp [lock_name]

/-- The same for a fact that is looked up by name. -/
theorem asked_lock {β : Type} (g : Fact → β) (same : ∀ f, g (f.lock known) = g f) (name : String) :
    ((a.lock known).find name).map g = (a.find name).map g := by
  rw [find_lock, Option.map_map, show g ∘ Fact.lock known = g from funext same]

theorem isConfirm_lock (name : String) : (a.lock known).isConfirm name = a.isConfirm name := by
  unfold Agent.isConfirm; rw [asked_lock _ lock_confirms]

theorem lock_open (f : Fact) : (f.lock known).open = f.open :=
  lock_same Fact.open (by intro f _ how; simp [Fact.open, how]) f

theorem isOpen_lock (name : String) : (a.lock known).isOpen name = a.isOpen name := by
  unfold Agent.isOpen; rw [asked_lock _ lock_open]

theorem isPick_lock (name : String) : (a.lock known).isPick name = a.isPick name := by
  unfold Agent.isPick
  rw [asked_lock _ fun f => lock_same Fact.isPick (by intro f _ how; simp [Fact.isPick, how]) f]

theorem wantsButton_lock (name : String) : (a.lock known).wantsButton name = a.wantsButton name := by
  unfold Agent.wantsButton; rw [asked_lock _ lock_button]

theorem isSecret_lock (name : String) : (a.lock known).isSecret name = a.isSecret name := by
  unfold Agent.isSecret; rw [asked_lock _ lock_secret]

theorem aboutOf_lock (name : String) : (a.lock known).aboutOf name = a.aboutOf name := by
  unfold Agent.aboutOf; rw [asked_lock _ fun f => by rw [lock_name, lock_about]]

theorem sways_lock (pick : String) : (a.lock known).sways pick = a.sways pick := by
  have list : ((a.lock known).find pick).bind Fact.list = (a.find pick).bind Fact.list := by
    rw [find_lock]
    cases a.find pick with
    | none => rfl
    | some f => exact lock_same Fact.list (by intro f _ how; simp [Fact.list, how]) f
  have needed : ∀ from_ : Option String, (from_.bind (a.lock known).find).map Fact.needed = (from_.bind a.find).map Fact.needed := by
    intro from_
    cases from_ with
    | none => rfl
    | some name => exact asked_lock _ (fun f => by unfold Fact.needed; rw [lock_allNeeds]) name
  unfold Agent.sways
  simp only [list, needed, isOpen_lock]

theorem holds_lock (s : State) (f : Fact) : (f.lock known).holds s = f.holds s :=
  lock_same (fun f => f.holds s) (by
    intro f _ how
    simp [Fact.holds, how, Fact.ready, Fact.allNeeds]) f

theorem unfit_lock (v : Value) (text : String) (f : Fact) : (f.lock known).unfit v text = f.unfit v text :=
  lock_same (fun f => f.unfit v text) (by intro f _ how; simp [Fact.unfit, Fact.open, Fact.watched, how]) f

theorem lasting_lock (inputs : List Input) : lasting (a.lock known) inputs = lasting a inputs := by
  unfold lasting
  have drifts : ∀ f : Fact, (f.lock known).drifts = f.drifts :=
    lock_same Fact.drifts (by intro f _ how; simp [Fact.drifts, Fact.supplied, how])
  simp only [asked_lock _ drifts]

theorem refusedLine_lock (s : State) (f : Fact) :
    refusedLine (a.lock known) (f.lock known) s = refusedLine a f s := by
  unfold refusedLine; simp only [lasting_lock, lock_name]

theorem wornLine_lock (s : State) (f : Fact) :
    wornLine (a.lock known) (f.lock known) s = wornLine a f s := by
  unfold wornLine; simp only [lasting_lock, lock_name]

theorem outdated_lock (q : Question) (now : List Known) :
    q.outdated (a.lock known) now = q.outdated a now := by
  unfold Question.outdated
  rw [asked_lock _ (lock_same Fact.named (by intro f _ how; simp [Fact.named, how]))]

theorem finalStep_lock (s : State) (f : Fact) :
    finalStep (a.lock known) (f.lock known) s = finalStep a f s := by
  rw [lock_same (fun f => finalStep (a.lock known) f s)
    (by intro f _ how; simp [finalStep, skipped, Fact.blank, Fact.guessed, how]) f]
  unfold finalStep todoLine refusedLine wornLine
  simp only [lasting_lock, outdated_lock]

theorem settledWork_lock (s : State) (f : Fact) :
    settledWork (a.lock known) (f.lock known) s = settledWork a f s := by
  rw [lock_same (fun f => settledWork (a.lock known) f s)
    (by intro f _ how; simp [settledWork, how]) f]
  unfold settledWork blocked Failure.stands
  simp only [lasting_lock]

theorem leads_lock : ∀ (fuel : Nat) (name fact : String),
    (a.lock known).leads fuel name fact = a.leads fuel name fact := by
  intro fuel
  induction fuel with
  | zero => intro name fact; rfl
  | succ fuel ih =>
    intro name fact
    unfold Agent.leads
    rw [asked_lock _ fun f => by unfold Fact.needed; rw [lock_allNeeds]]
    simp only [ih]

theorem requires_lock : ∀ (fuel : Nat) (name fact : String),
    (a.lock known).requires fuel name fact = a.requires fuel name fact := by
  intro fuel
  induction fuel with
  | zero => intro name fact; rfl
  | succ fuel ih =>
    intro name fact
    unfold Agent.requires
    rw [asked_lock _ fun f => by rw [lock_allNeeds]]
    simp only [ih]

theorem depth_lock : (a.lock known).depth = a.depth := by simp [Agent.depth, Agent.lock]

theorem covers_lock (fact : String) (way : Way) : (a.lock known).covers fact way = a.covers fact way := by
  unfold Agent.covers; simp only [depth_lock, leads_lock]

theorem recalls_lock (s : State) (name : String) : recalls (a.lock known) s name = recalls a s name := by
  unfold recalls
  rw [asked_lock _ fun f => lock_same (fun f => f.lasts.isNone && !f.lapsed s.known)
    (by intro f _ how; simp [Fact.lapsed, Fact.picksFrom, how]) f]
  simp only [depth_lock, leads_lock]

theorem sorted_lock (s : State) (f : Fact) (group : List Way) :
    sorted (a.lock known) (f.lock known) s group = sorted a f s group := by
  unfold sorted Fact.telling
  simp only [lock_allNeeds, covers_lock, isConfirm_lock, funext (covers_lock (a := a) (known := known) _)]

theorem spoken_lock (now : List Known) : (a.lock known).spoken now = a.spoken now := rfl

theorem todo_lock (s : State) : ∀ (fuel : Nat) (name : String),
    todo (a.lock known) s fuel name = todo a s fuel name := by
  intro fuel
  induction fuel with
  | zero => intro name; rfl
  | succ fuel ih =>
    intro name
    unfold todo
    rw [find_lock]
    cases a.find name with
    | none => rfl
    | some f =>
      simp only [Option.map_some, holds_lock, settledWork_lock, finalStep_lock, lock_allNeeds,
        find_lock, sorted_lock, ih]
      have go : ∀ x y : List Todo, x = y →
          (if f.holds s = true then []
            else if (!(settledWork a f s).isEmpty) = true then settledWork a f s
            else if (!x.isEmpty) = true then x else finalStep a f s)
          = (if f.holds s = true then []
            else if (!(settledWork a f s).isEmpty) = true then settledWork a f s
            else if (!y.isEmpty) = true then y else finalStep a f s) := by
        rintro x _ rfl; rfl
      refine go _ _ ?_
      congr 1; funext group
      split
      · rfl
      · congr 1
        refine List.map_congr_left fun way _ => ?_
        rw [List.flatMap_def, List.flatMap_def]
        congr 1
        refine List.map_congr_left fun n _ => ?_
        split
        · rfl
        · cases look s.known n.fact with
          | none => rfl
          | some k =>
            cases a.find n.fact with
            | none => rfl
            | some g => simp only [Option.map_some, unfit_lock, spoken_lock]

theorem plan_lock (s : State) (name : String) : plan (a.lock known) s name = plan a s name := by
  unfold plan
  rw [depth_lock, todo_lock]

theorem missing_lock (s : State) : missing (a.lock known) s = missing a s := by
  unfold missing focus
  simp only [plan_lock]

theorem facts_lock {β : Type} (g : Fact → Option β) (same : ∀ f, g (f.lock known) = g f) :
    (a.lock known).facts.filterMap g = a.facts.filterMap g := by
  unfold Agent.lock
  rw [List.filterMap_map, show g ∘ Fact.lock known = g from funext same]

theorem takes_lock (name : String) : (a.lock known).takes name = a.takes name := by
  unfold Agent.takes
  simp only [depth_lock, leads_lock]
  exact facts_lock _ fun f => by rw [lock_name, lock_open]

theorem system_lock : (a.lock known).system = a.system := by
  have common : (a.lock known).common = a.common := by
    refine facts_lock _ fun f => ?_
    rcases lock_cases (known := known) f with same | ⟨same, ⟨text, how⟩, needs, _⟩
    · rw [same]
    · rw [same]; simp [how, needs]
  have menu : (a.lock known).menu = a.menu := by
    unfold Agent.menu
    refine congrArg (fun g => a.can.filterMap g) (funext fun name => ?_)
    simp only [takes_lock, requires_lock, depth_lock]
    exact asked_lock (fun f => _ ++ f.about ++ _) (fun f => by rw [lock_about]) name
  have notable : (a.lock known).notable = a.notable :=
    facts_lock _ fun f => by
      rcases lock_cases (known := known) f with same | ⟨same, ⟨text, how⟩, _⟩
      · rw [same]
      · rw [same]; simp [how]
  have lookups : (a.lock known).lookups = a.lookups :=
    facts_lock _ fun f => by
      rcases lock_cases (known := known) f with same | ⟨same, ⟨text, how⟩, _⟩
      · rw [same]
      · rw [same]; simp [how]
  have infers : (a.lock known).facts.any Fact.guessed = a.facts.any Fact.guessed := by
    unfold Agent.lock
    rw [List.any_map, show Fact.guessed ∘ Fact.lock known = Fact.guessed from funext lock_guessed]
  have optional : ((a.lock known).facts.any fun f => f.blank.isSome && !f.guessed && !f.unasked)
      = a.facts.any fun f => f.blank.isSome && !f.guessed && !f.unasked := by
    unfold Agent.lock
    rw [List.any_map]
    congr 1; funext f
    simp only [Function.comp, lock_blank, lock_guessed, lock_unasked]
  have noting : (a.lock known).noting = a.noting := by
    have language : (((a.lock known).language.bind (a.lock known).find).map fun f =>
          ["\"language\": " ++ f.about ++ ". Only if it is no longer the one under Known."])
        = (a.language.bind a.find).map fun f =>
          ["\"language\": " ++ f.about ++ ". Only if it is no longer the one under Known."] := by
      rw [show (a.lock known).language = a.language from rfl]
      cases a.language with
      | none => rfl
      | some l =>
        simp only [Option.bind_some]
        rw [find_lock]
        cases a.find l with
        | none => rfl
        | some f => simp only [Option.map_some, lock_about]
    unfold Agent.noting; rw [notable, lookups, infers, optional, language]; rfl
  have confirms : (a.lock known).facts.any Fact.confirms = a.facts.any Fact.confirms := by
    unfold Agent.lock
    rw [List.any_map, show Fact.confirms ∘ Fact.lock known = Fact.confirms from funext lock_confirms]
  have workings : workings (a.lock known) = workings a := by
    have away : (a.lock known).facts.any Fact.away = a.facts.any Fact.away := by
      unfold Agent.lock
      rw [List.any_map, show Fact.away ∘ Fact.lock known = Fact.away from funext lock_away]
    unfold Decorum.workings; rw [away]; rfl
  have writing : (a.lock known).writing = a.writing := by
    unfold Agent.writing; rw [notable, confirms]; rfl
  unfold Agent.system
  rw [common, menu, notable, lookups, noting, writing, workings]
  rfl

/-- **Locked texts stay locked.** What the model is shown is the same whatever is written in the reference
texts whose needs aren't met. -/
theorem locks_hold (s : State) : brief (a.lock s.known) s = brief a s := by
  have situations : situation (a.lock s.known) s = situation a s := by
    have known_ : knownLines (a.lock s.known) s = knownLines a s := by
      unfold knownLines
      congr; funext k
      rw [find_lock]
      cases a.find k.fact with
      | none => rfl
      | some f =>
        simp only [Option.map_some, lock_listed, lock_void]
        congr 2
        funext k
        unfold Known.brief
        rw [lock_secret, lock_name, spoken_lock]
    have open_ : openLines (a.lock s.known) s = openLines a s := by
      refine facts_lock _ fun f => ?_
      rcases lock_cases (known := s.known) f with same | ⟨same, ⟨text, how⟩, needs, shut⟩
      · rw [same]
      · have : Fact.ready { f with how := .know "" } s.known = false := by
          rw [← shut]; simp [Fact.ready, Fact.allNeeds, how]
        rw [same]; simp [how, this, shut]
    have deeds : deedLine (a.lock s.known) = deedLine a := by
      funext tongue d; unfold deedLine; rw [isSecret_lock, aboutOf_lock]
    have blank : ∀ fact, ((a.lock s.known).find fact).bind Fact.blank = (a.find fact).bind Fact.blank := by
      intro fact
      rw [find_lock]
      cases a.find fact with
      | none => rfl
      | some f => exact lock_blank f
    have wants : wantLines (a.lock s.known) s = wantLines a s := by
      unfold wantLines Todo.describe
      simp only [blank, plan_lock, aboutOf_lock, isConfirm_lock, isOpen_lock, isPick_lock, sways_lock, recalls_lock]
    have balked : balkedLines (a.lock s.known) s = balkedLines a s := by
      unfold balkedLines Decorum.balked; simp only [plan_lock, leads_lock, depth_lock]
    have new : learned (a.lock s.known) s = learned a s := by
      have brought : ∀ f : Fact, f.brought (a.lock s.known) s = f.brought a s := by
        intro f; unfold Fact.brought; simp only [leads_lock, depth_lock]
      unfold learned
      simp only [brought]
      refine facts_lock _ fun f => ?_
      rcases lock_cases (known := s.known) f with same | ⟨same, ⟨text, how⟩, _⟩
      · rw [same]
      · rw [same]; simp [Fact.brought, how]
    have theirs : theirTurn (a.lock s.known) s = theirTurn a s := by
      unfold theirTurn; simp only [missing_lock, plan_lock]
    have mending : mends (a.lock s.known) s = mends a s := by unfold mends; rw [theirs, new]
    have turns : turnLines (a.lock s.known) s = turnLines a s := by
      unfold turnLines; rw [new, theirs, mending]
    have shelved : shelvedLines (a.lock s.known) s = shelvedLines a s := by
      unfold shelvedLines
      rw [show (a.lock s.known).facts = a.facts.map (Fact.lock s.known) from rfl, List.filterMap_map]
      congr 1; funext f
      simp only [Function.comp, lock_confirms, lock_about, refusedLine_lock, wornLine_lock]
    have closing : closingLines (a.lock s.known) s = closingLines a s := by
      unfold closingLines focus
      rw [mending]
      rw [missing_lock]
      have : ∀ w : Option String,
          ((w.bind fun w => (a.lock s.known).find w).map fun f => f.needed)
            = (w.bind fun w => a.find w).map fun f => f.needed := by
        intro w
        cases w with
        | none => rfl
        | some w => exact asked_lock _ (fun f => by unfold Fact.needed; rw [lock_allNeeds]) w
      simp only [plan_lock, this, funext isConfirm_lock]
    have question : questionLines (a.lock s.known) s = questionLines a s := by
      unfold questionLines
      have worn : ∀ q : Question,
          ((a.lock s.known).find q.fact).map (fun f => wornLine (a.lock s.known) f s)
            = (a.find q.fact).map fun f => wornLine a f s := by
        intro q
        rw [find_lock, Option.map_map]
        exact congrArg (fun g => (a.find q.fact).map g) (funext fun f => wornLine_lock s f)
      simp only [wantsButton_lock, worn]
    have offered : offeredLines (a.lock s.known) s = offeredLines a s := by
      unfold offeredLines; simp only [aboutOf_lock]
    unfold situation nowLines
    rw [known_, open_, deeds, spoken_lock, wants, offered, balked, shelved, closing, question, turns]
  unfold brief
  rw [situations, system_lock]

end

end Decorum
