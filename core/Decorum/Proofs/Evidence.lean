import Decorum.Check
import Decorum.Proofs.Events

/-!
# Evidence

What counts as evidence for a value or for a yes, and the invariant that the log has evidence for everything
in the notebook. `Guarantees.lean` states what follows from it.
-/

namespace Decorum

open scoped List

/-- The agent has passed the check. The SDK refuses to build one that hasn't. -/
def Checked (a : Agent) : Prop := a.allProblems = []

/-- In the language `tongue`, `line` is the question that asks for a yes to this fact. -/
def Agent.Asks (a : Agent) (tongue : Option String) (name : String) (line : Line) : Prop :=
  ∃ v, (tongue, v) ∈ a.versions ∧ ∃ f button, v.find name = some f ∧ f.how = .confirm line button

/-- In the language `tongue`, `line` is what the user is told for this fact. -/
def Agent.Tells (a : Agent) (tongue : Option String) (name : String) (line : Line) : Prop :=
  ∃ v, (tongue, v) ∈ a.versions ∧ ∃ f, v.find name = some f ∧ f.how = .say line

/-- `words` are the line of `fact` in the language `tongue`, with these values filled in, also in that
language. `heard` is the event that reports that the user heard them when they were said in turn `turn`,
either all of them or at least up to the last value. `text` is what the user heard. -/
def Asked (a : Agent) (tongue : Option String) (fact : String) (inputs : List Input) (turn : Nat)
    (words text : String) (heard : Event) : Prop :=
  ∃ line, a.Asks tongue fact line ∧ words = fill tongue line inputs
    ∧ ((heard = .heard turn ∧ text = words)
      ∨ (heard = .cut turn text ∧ Text.has text (fill tongue (gist line) inputs) = true))

/-- The agent asked for exactly this, the user heard it, and then they pressed the button of that question. -/
def Pressed (a : Agent) (log : List Entry) (fact : String) (inputs : List Input) : Prop :=
  ∃ tongue turn words text heard, Asked a tongue fact inputs turn words text heard
    ∧ [.did (.say turn words), .took heard, .took (.pressed true turn)] <+ log

/-- The user said `part` after the agent had begun to say `words` in turn `turn`. -/
def Replied (log : List Entry) (turn : Nat) (words part : String) : Prop :=
  ∃ plain seen, plain.isEmpty = false
    ∧ [.did (.say turn words), .took (.said part plain seen)] <+ log

/-- Everything that a model was given to read: the question as the user heard it, a reply, and what they had
left out. -/
def asRead (id : Nat) (prompt : Prompt) (text : String) (parts without : List String) : Entry :=
  .did (.think id prompt (some { question := text, reply := " ".intercalate parts, without := without }))

/-- The agent asked for exactly this, the user heard it, and a model read their reply as a yes. That model was
only shown the question as the user heard it, their reply, and what they had left out before. The reply
consists of what the user really said after the agent had begun to ask. A question that needs a button is
never read this way. -/
def ReadAsYes (a : Agent) (log : List Entry) (fact : String) (inputs : List Input) : Prop :=
  a.wantsButton fact = false ∧ ∃ tongue turn words text heard id prompt parts without,
    Asked a tongue fact inputs turn words text heard
      ∧ [.did (.say turn words), .took heard, asRead id prompt text parts without, .took (.read id .yes)] <+ log
      ∧ (parts ≠ [] ∧ ∀ part ∈ parts, Replied log turn words part)
      ∧ ∀ about ∈ leftOut a inputs, about ∈ without

/-- The user said yes to exactly this. -/
def Agreed (a : Agent) (log : List Entry) (fact : String) (inputs : List Input) : Prop :=
  Pressed a log fact inputs ∨ ReadAsYes a log fact inputs

/-- A model wrote this note, and it gives exactly this value. -/
def Noted (a : Agent) (log : List Entry) (fact : String) (value : Value) (n : Note) : Prop :=
  ∃ call notes, .took (.noted call notes) ∈ log ∧ n ∈ notes.all ∧ Means a fact value n

/-- A model noted this value for `fact`, with a quote that is in what the user had said by then. Whether those
words mean this value is up to the model. -/
def Quoted (a : Agent) (log : List Entry) (fact : String) (value : Value) : Prop :=
  ∃ n parts, Noted a log fact value n ∧ n.quote.isEmpty = false
    ∧ Text.has (" " ++ " ".intercalate parts ++ " ") (" " ++ n.quote ++ " ") = true
    ∧ ∀ part ∈ parts, ∃ text seen, .took (.said text part seen) ∈ log

/-- The agent allows the user to leave this out, and this is the value it then has. -/
def LeftOut (a : Agent) (fact : String) (value : Value) : Prop := a.Leaves fact value

/-- The ways in which a value can become verified. A model is never one of them. -/
inductive Vouched (a : Agent) (log : List Entry) (fact : String) (value : Value) : Prop
  /-- The application supplied it. -/
  | given (told : .took (.told fact (some value)) ∈ log)
  /-- Application code was started for it and returned this value. -/
  | found (id : Nat) (inputs : List Input)
      (ran : [.did (.run id fact inputs), .took (.ran id (.ok value))] <+ log)
  /-- The agent said its line, and the user heard all of it. -/
  | told (tongue : Option String) (line : Line) (id : Nat) (inputs : List Input) (tells : a.Tells tongue fact line)
      (heard : [.did (.say id (fill tongue line inputs)), .took (.heard id)] <+ log)
  /-- The user pressed the button for it. A yes that a model has read isn't enough. -/
  | pressed (inputs : List Input) (yes : Pressed a log fact inputs)

/-- Where a value comes from, and what it was made from. -/
inductive Source (a : Agent) (log : List Entry) (fact : String) (value : Value) (inputs : List Input) :
    Prop
  /-- The application supplied it. -/
  | given (f : Fact) (find : a.find fact = some f) (how : f.how = .given)
      (told : .took (.told fact (some value)) ∈ log)
  /-- It was looked up with exactly these values. -/
  | found (id : Nat) (ran : [.did (.run id fact inputs), .took (.ran id (.ok value))] <+ log)
  /-- It's a finished act. -/
  | done (act : a.isAct fact = true)
  /-- A model noted it when its needs were met. -/
  | noted (f : Fact) (find : a.find fact = some f) (met : f.metBy inputs = true) (n : Note)
      (noted : Noted a log fact value n)
  /-- The agent said its line with exactly these values in it, and the user heard all of it. -/
  | told (tongue : Option String) (line : Line) (id : Nat)
      (heard : [.did (.say id (fill tongue line inputs)), .took (.heard id)] <+ log)
  /-- The user said yes to a question with exactly these values in it. -/
  | agreed (yes : Agreed a log fact inputs)
  /-- The user left it out when its needs were met. -/
  | skipped (f : Fact) (find : a.find fact = some f) (met : f.metBy inputs = true)
      (blank : a.Leaves fact value)
  /-- It's a `watch` fact, and nothing has been found yet. -/
  | unseen (f : Fact) (find : a.find fact = some f) (how : f.how = .watch) (calm : value = .unseen)
  /-- It's a `watch` fact, and a check has found it. -/
  | sensed (f : Fact) (find : a.find fact = some f) (how : f.how = .watch) (id : Nat)
      (found : List Note) (took : .took (.sensed id found) ∈ log) (n : Note) (here : n ∈ found)
      (means : Means a fact value n)

/-- Only the application can supply `fact`. -/
def Agent.Supplies (a : Agent) (fact : String) : Prop := ∃ f, a.find fact = some f ∧ f.how = .given

/-- The last value that the application gave for `fact`, unless it has taken it back. -/
def lastTold (fact : String) (log : List Entry) : Option Value :=
  log.foldl (fun sofar x =>
    match x with
    | .took (.told name value) => if name == fact then value else sofar
    | _ => sofar) none

/-- **As far as the log can tell, this value still counts.** If the application supplies it, it's the last
value that the application gave. If not, everything that it was made from still has the same value and still
counts, all the way down. Only a finished act stays done. -/
inductive Current (a : Agent) (log : List Entry) : String → Value → Prop
  | intro {fact : String} {value : Value} (inputs : List Input)
      (source : Source a log fact value inputs)
      (last : a.Supplies fact → lastTold fact log = some value) (now : Input → Value)
      (same : a.isAct fact = false → ∀ i ∈ inputs, (now i).data = i.value.data)
      (still : a.isAct fact = false → ∀ i ∈ inputs, Current a log i.fact (now i)) :
      Current a log fact value

/-- An entry in the notebook has the evidence it needs. -/
structure Backed (a : Agent) (log : List Entry) (k : Known) : Prop where
  sure : k.trust = .verified → Vouched a log k.fact k.value
  yes : a.isConfirm k.fact = true → k.firm = false ∧ Agreed a log k.fact k.inputs
  said : k.trust = .heard → a.isConfirm k.fact = true ∨ Quoted a log k.fact k.value ∨ LeftOut a k.fact k.value
  pick : ∀ f list, a.find k.fact = some f → f.how = .pick list →
    ∃ v, Vouched a log list v ∧ ∃ item ∈ v.items, k.value = item.value
  closed : ∀ f, a.find k.fact = some f → f.open = false → f.confirms = false → f.watched = false →
    k.trust = .verified
  source : Source a log k.fact k.value k.inputs
  firm : k.firm = true → a.isAct k.fact = true

/-! ## Evidence stays when the log grows -/

section
variable {a : Agent} {log more : List Entry}

theorem Pressed.mono {fact : String} {inputs : List Input} (h : Pressed a log fact inputs)
    (sub : log <+ more) : Pressed a more fact inputs := by
  obtain ⟨tongue, turn, words, text, heard, put, h⟩ := h
  exact ⟨tongue, turn, words, text, heard, put, h.trans sub⟩

theorem Replied.mono {turn : Nat} {words part : String} (h : Replied log turn words part)
    (sub : log <+ more) : Replied more turn words part := by
  obtain ⟨plain, seen, real, h⟩ := h
  exact ⟨plain, seen, real, h.trans sub⟩

theorem Agreed.mono {fact : String} {inputs : List Input} (h : Agreed a log fact inputs)
    (sub : log <+ more) : Agreed a more fact inputs := by
  rcases h with h | ⟨spoken, tongue, turn, words, text, heard, id, prompt, parts, without, put, h, ⟨some_, said⟩, named⟩
  · exact .inl (h.mono sub)
  · exact .inr ⟨spoken, tongue, turn, words, text, heard, id, prompt, parts, without, put, h.trans sub,
      ⟨some_, fun part hp => (said part hp).mono sub⟩, named⟩

theorem Noted.mono {fact : String} {value : Value} {n : Note} (h : Noted a log fact value n)
    (sub : log <+ more) : Noted a more fact value n := by
  obtain ⟨call, notes, noted, mem, means⟩ := h
  exact ⟨call, notes, sub.subset noted, mem, means⟩

theorem Quoted.mono {fact : String} {value : Value} (h : Quoted a log fact value)
    (sub : log <+ more) : Quoted a more fact value := by
  obtain ⟨n, parts, noted, some_, has, said⟩ := h
  refine ⟨n, parts, noted.mono sub, some_, has, fun part hp => ?_⟩
  obtain ⟨text, seen, said⟩ := said part hp
  exact ⟨text, seen, sub.subset said⟩

theorem Source.mono {fact : String} {value : Value} {inputs : List Input}
    (h : Source a log fact value inputs) (sub : log <+ more) : Source a more fact value inputs := by
  cases h with
  | given f find how h => exact .given f find how (sub.subset h)
  | found id h => exact .found id (h.trans sub)
  | done act => exact .done act
  | noted f find met n h => exact .noted f find met n (h.mono sub)
  | told tongue line id h => exact .told tongue line id (h.trans sub)
  | agreed yes => exact .agreed (yes.mono sub)
  | skipped f find met blank => exact .skipped f find met blank
  | unseen f find how calm => exact .unseen f find how calm
  | sensed f find how id found took n here means =>
    exact .sensed f find how id found (sub.subset took) n here means

theorem Vouched.mono {fact : String} {value : Value} (h : Vouched a log fact value)
    (sub : log <+ more) : Vouched a more fact value := by
  cases h with
  | given h => exact .given (sub.subset h)
  | found id inputs h => exact .found id inputs (h.trans sub)
  | told tongue line id inputs tells h => exact .told tongue line id inputs tells (h.trans sub)
  | pressed inputs h => exact .pressed inputs (h.mono sub)

theorem Backed.mono {k : Known} (h : Backed a log k) (sub : log <+ more) : Backed a more k where
  sure v := (h.sure v).mono sub
  yes c := ⟨(h.yes c).1, (h.yes c).2.mono sub⟩
  said t := (h.said t).imp id fun q => q.imp (fun q => q.mono sub) id
  pick f list find how := by
    obtain ⟨v, backed, item⟩ := h.pick f list find how
    exact ⟨v, backed.mono sub, item⟩
  closed := h.closed
  source := h.source.mono sub
  firm := h.firm

/-- If the last entry of `l` isn't the last one of the log, all of `l` is in the part before that. -/
theorem sublist_before {l : List Entry} {x y : Entry} (other : y ≠ x) (h : l ++ [y] <+ log ++ [x]) :
    l ++ [y] <+ log := by
  obtain ⟨l₁, l₂, eq, h₁, h₂⟩ := List.sublist_append_iff.mp h
  rcases List.eq_nil_or_concat l₂ with rfl | ⟨front, last, rfl⟩
  · simpa [eq] using h₁
  · rw [List.concat_eq_append, ← List.append_assoc] at eq
    obtain ⟨_, same⟩ := List.append_inj' eq rfl
    have same := List.singleton_inj.mp same
    subst same
    have := h₂.subset (a := y) (by simp)
    simp [other] at this

end

/-- Everything that the engine finds in the notebook still counts, as long as the log has evidence for each
entry and the notebook has the application's last word. -/
theorem look_current {a : Agent} {log : List Entry} {known : List Known}
    (source : ∀ k ∈ known, Source a log k.fact k.value k.inputs)
    (firm : ∀ k ∈ known, k.firm = true → a.isAct k.fact = true)
    (last : ∀ k ∈ known, a.Supplies k.fact → lastTold k.fact log = some k.value)
    {fact : String} {k : Known} (h : look known fact = some k) : Current a log k.fact k.value := by
  have go : ∀ (fuel : Nat) (fact : String) (k : Known), alive fuel known fact = some k →
      Current a log k.fact k.value := by
    intro fuel
    induction fuel with
    | zero => intro _ _ h; simp [alive] at h
    | succ fuel ih =>
      intro fact k h
      unfold alive at h
      split at h
      · cases h
      rename_i x found
      split at h
      · rename_i all
        cases h
        simp only [Bool.and_eq_true, Bool.not_eq_true'] at all
        have mem := List.mem_of_find?_eq_some found
        have below : a.isAct k.fact = false → ∀ i ∈ k.inputs, ∃ x, alive fuel known i.fact = some x
            ∧ x.value.data = i.value.data := by
          intro look_ i hi
          have := List.all_eq_true.mp all.2 i hi
          split at this
          · rename_i x here
            exact ⟨x, here, by simpa using this⟩
          · rw [firm k mem this] at look_; cases look_
        refine .intro k.inputs (source k mem) (last k mem)
          (fun i => ((alive fuel known i.fact).getD k).value) (fun act i hi => ?_) fun act i hi => ?_
        · obtain ⟨x, here, same⟩ := below act i hi
          rw [here]; exact same
        · obtain ⟨x, here, _⟩ := below act i hi
          have name : x.fact = i.fact := by simpa using List.find?_some (alive_find here)
          rw [here, ← name]; exact ih _ _ here
      · cases h
  exact go _ _ _ h

/-! ## Agents that passed the check -/

section
variable {a : Agent}

theorem twice_unique : ∀ {facts : List Fact}, twice (facts.map fun f => f.name) = [] →
    ∀ f ∈ facts, facts.find? (fun g => g.name == f.name) = some f := by
  intro facts none f hf
  have few : ((facts.map fun f => f.name).filter fun m => m == f.name).length ≤ 1 := by
    have := List.filter_eq_nil_iff.mp none f.name (List.mem_map.mpr ⟨f, hf, rfl⟩)
    simpa using this
  rw [List.filter_map, List.length_map] at few
  have mem : f ∈ facts.filter fun g => g.name == f.name := List.mem_filter.mpr ⟨hf, by simp⟩
  have only : facts.filter (fun g => g.name == f.name) = [f] := by
    match h : facts.filter (fun g => g.name == f.name) with
    | [] => rw [h] at mem; cases mem
    | [g] => rw [h] at mem; rw [h, List.mem_singleton.mp mem]
    | g :: g' :: rest =>
      have : (facts.filter (fun g => g.name == f.name)).length ≤ 1 := few
      rw [h] at this
      simp at this
  rw [← List.head?_filter, only]
  rfl

/-- The agent has no problems in any of its languages. -/
theorem Checked.version (ok : Checked a) {tongue : Option String} {v : Agent} (h : (tongue, v) ∈ a.versions) :
    v.problems = [] := by
  unfold Checked Agent.allProblems at ok
  simp only [List.append_eq_nil_iff, List.flatMap_eq_nil_iff] at ok
  rcases List.mem_cons.mp h with h | h
  · cases h; exact ok.1.1
  · obtain ⟨t, ht, same⟩ := List.mem_map.mp h
    cases same
    have := ok.2 t ht
    unfold tongueProblems at this
    simp [ok.1.1] at this
    exact List.eq_nil_iff_forall_not_mem.mpr this.2

theorem Checked.own (ok : Checked a) : a.problems = [] := ok.version (List.mem_cons.mpr (.inl rfl))

/-- In another language, only the lines of a fact are different. -/
theorem find_version {tongue : Option String} {v : Agent} (h : (tongue, v) ∈ a.versions) {name : String}
    {g : Fact} (found : v.find name = some g) :
    ∃ f, a.find name = some f ∧ (g = f ∨ ∃ w, g = f.reworded w) := by
  rcases List.mem_cons.mp h with h | h
  · cases h; exact ⟨g, found, .inl rfl⟩
  · obtain ⟨t, _, same⟩ := List.mem_map.mp h
    cases same
    unfold Agent.find Agent.inTongue at found
    dsimp only at found
    rw [List.find?_map] at found
    obtain ⟨f, here, rfl⟩ := Option.map_eq_some_iff.mp found
    have same : ((fun f : Fact => f.name == name) ∘ fun f =>
        ((t.lines.find? fun w => w.fact == f.name).map fun w => f.reworded w).getD f)
        = fun f => f.name == name := by
      funext f
      dsimp only [Function.comp]
      cases t.lines.find? fun w => w.fact == f.name <;> rfl
    rw [same] at here
    refine ⟨f, here, ?_⟩
    cases t.lines.find? fun w => w.fact == f.name with
    | none => exact .inl rfl
    | some w => exact .inr ⟨w, rfl⟩

theorem version_find {tongue : Option String} {v : Agent} (h : (tongue, v) ∈ a.versions) {name : String}
    {f : Fact} (found : a.find name = some f) :
    ∃ g, v.find name = some g ∧ (g = f ∨ ∃ w, g = f.reworded w) := by
  rcases List.mem_cons.mp h with h | h
  · cases h; exact ⟨f, found, .inl rfl⟩
  · obtain ⟨t, _, same⟩ := List.mem_map.mp h
    cases same
    unfold Agent.find Agent.inTongue
    dsimp only
    rw [List.find?_map]
    have same : ((fun f : Fact => f.name == name) ∘ fun f =>
        ((t.lines.find? fun w => w.fact == f.name).map fun w => f.reworded w).getD f)
        = fun f => f.name == name := by
      funext f
      dsimp only [Function.comp]
      cases t.lines.find? fun w => w.fact == f.name <;> rfl
    rw [same]
    unfold Agent.find at found
    rw [found]
    refine ⟨_, rfl, ?_⟩
    dsimp only
    cases t.lines.find? fun w => w.fact == f.name with
    | none => exact .inl rfl
    | some w => exact .inr ⟨w, rfl⟩

theorem reworded_same (f : Fact) (w : Wording) : (f.reworded w).name = f.name
    ∧ (f.reworded w).needs = f.needs ∧ (f.reworded w).allNeeds = f.allNeeds
    ∧ (f.reworded w).secret = f.secret ∧ (f.reworded w).open = f.open
    ∧ (f.reworded w).confirms = f.confirms := by
  obtain ⟨name, about, how, needs, lasts, secret, chosen⟩ := f
  cases how <;> simp [Fact.reworded, How.reworded, Fact.allNeeds, Fact.open, Fact.confirms]

/-- A fact that can be left out is something that the user is asked for or that the model works out, and never
a `pick`. -/
theorem Agent.Leaves.kind {name : String} {value : Value} {f : Fact} (h : a.Leaves name value)
    (find : a.find name = some f) : f.open = true ∧ ∀ list, f.how ≠ .pick list := by
  obtain ⟨g, found, blank⟩ := h
  rw [find] at found; cases found
  obtain ⟨v, blank, _⟩ := Option.map_eq_some_iff.mp blank
  refine ⟨?_, fun list how => by simp [Fact.blank, how] at blank⟩
  unfold Fact.blank at blank
  unfold Fact.open
  split at blank <;> simp_all

/-- A question is also a question in every other language. -/
theorem Agent.Says.asks {tongue : Option String} {name : String} {line words : Line} {button : Bool} {f : Fact}
    (h : a.Says tongue name line) (find : a.find name = some f) (how : f.how = .confirm words button) :
    a.Asks tongue name line := by
  obtain ⟨v, hv, g, found, spoken⟩ := h
  obtain ⟨f', find', same⟩ := find_version hv found
  rw [find] at find'; cases find'
  refine ⟨v, hv, g, button, found, ?_⟩
  rcases same with rfl | ⟨w, rfl⟩
  · simp [Fact.spoken, how] at spoken; rw [how, spoken]
  · simp only [Fact.spoken, Fact.reworded, How.reworded, how, Option.some.injEq] at spoken ⊢
    rw [spoken]

theorem Agent.Says.tells {tongue : Option String} {name : String} {line words : Line} {f : Fact}
    (h : a.Says tongue name line) (find : a.find name = some f) (how : f.how = .say words) :
    a.Tells tongue name line := by
  obtain ⟨v, hv, g, found, spoken⟩ := h
  obtain ⟨f', find', same⟩ := find_version hv found
  rw [find] at find'; cases find'
  refine ⟨v, hv, g, found, ?_⟩
  rcases same with rfl | ⟨w, rfl⟩
  · simp [Fact.spoken, how] at spoken; rw [how, spoken]
  · simp only [Fact.spoken, Fact.reworded, How.reworded, how, Option.some.injEq] at spoken ⊢
    rw [spoken]

theorem Agent.Asks.confirm {tongue : Option String} {name : String} {line : Line} (h : a.Asks tongue name line) :
    ∃ f words button, a.find name = some f ∧ f.how = .confirm words button := by
  obtain ⟨v, hv, g, button, found, how⟩ := h
  obtain ⟨f, find, same⟩ := find_version hv found
  rcases same with rfl | ⟨w, rfl⟩
  · exact ⟨_, _, _, find, how⟩
  · cases h : f.how <;> simp [Fact.reworded, How.reworded, h] at how
    exact ⟨f, _, _, find, h⟩

theorem Checked.unique (ok : Checked a) {f : Fact} (h : f ∈ a.facts) : a.find f.name = some f := by
  have ok := ok.own
  unfold Agent.problems at ok
  simp only [List.append_eq_nil_iff, List.map_eq_nil_iff] at ok
  exact twice_unique ok.1.1.1.1.1.1 f h

/-- The list that a `pick` chooses from exists and comes from the application. -/
theorem Checked.supplied (ok : Checked a) {f : Fact} {list : String} (h : f ∈ a.facts)
    (how : f.how = .pick list) :
    ∃ g, a.find list = some g ∧ g.open = false ∧ g.confirms = false ∧ g.watched = false := by
  have ok := ok.own
  unfold Agent.problems at ok
  simp only [List.append_eq_nil_iff, List.flatMap_eq_nil_iff] at ok
  have needs := ok.1.1.1.2 f h
  have shape := ok.1.1.2 f h
  cases found : a.find list with
  | none =>
    unfold needProblems at needs
    have := List.flatMap_eq_nil_iff.mp needs [[{ fact := list }]] (by simp [Fact.allNeeds, how])
    simp [found] at this
  | some g =>
    refine ⟨g, rfl, ?_⟩
    unfold howProblems at shape
    simp only [how, found, List.append_eq_nil_iff] at shape
    have shape := shape.2
    unfold Fact.open Fact.confirms Fact.watched
    split at shape <;> simp_all

/-- Everything that a yes covers and that came from the user or the model is named in the question, unless
it's secret. -/
theorem named_in (ok : a.problems = []) {f g : Fact} {line : Line} {button : Bool} (h : f ∈ a.facts)
    (how : f.how = .confirm line button) {fact : String} (needed : fact ∈ f.needed)
    (find : a.find fact = some g) (opens : g.open = true) (plain : g.secret = false) :
    fact ∈ Line.facts line := by
  unfold Agent.problems at ok
  simp only [List.append_eq_nil_iff, List.flatMap_eq_nil_iff] at ok
  have := ok.1.1.2 f h
  unfold howProblems at this
  simp only [how, List.append_eq_nil_iff] at this
  have := List.filterMap_eq_nil_iff.mp this.2 fact needed
  simpa [find, opens, plain] using this

end

/-! ## Everything in the notebook has evidence in the log -/

/-- What application code received when it was started. -/
structure Handed (a : Agent) (before : List Entry) (fact : String) (inputs : List Input) : Prop where
  /-- The values it received meet every need. -/
  met : ∃ f, a.find fact = some f ∧ f.metBy inputs = true
  /-- Values that count as verified really are. -/
  sure : ∀ i ∈ inputs, i.trust = .verified → Vouched a before i.fact i.value
  /-- A value that counts as heard is a yes, or was noted with words that the user really said, or is the
  blank value for something that they may leave out. -/
  said : ∀ i ∈ inputs, i.trust = .heard →
    a.isConfirm i.fact = true ∨ Quoted a before i.fact i.value ∨ LeftOut a i.fact i.value
  /-- If there is a yes among the values, it covered all the others, with the same values. -/
  yes : a.isAct fact = true → ∀ yes ∈ inputs, a.isConfirm yes.fact = true →
    ∃ covered, Agreed a before yes.fact covered
      ∧ ∀ i ∈ inputs, i.fact = yes.fact
        ∨ ∃ x ∈ covered, x.fact = i.fact ∧ x.value.data = i.value.data
  /-- A picked value is one of the items that the application supplied. -/
  pick : ∀ i ∈ inputs, ∀ f list, a.find i.fact = some f → f.how = .pick list →
    ∃ v, Vouched a before list v ∧ ∃ item ∈ v.items, i.value = item.value
  /-- Every earlier start of the same act has been answered with "done" or "no". -/
  clear : a.isAct fact = true → ∀ id inputs, .did (.run id fact inputs) ∈ before →
    ∃ o, o.unclear = false ∧ [.did (.run id fact inputs), .took (.ran id o)] <+ before

def Justified (a : Agent) (before : List Entry) : Entry → Prop
  | .did (.run _ fact inputs) => Handed a before fact inputs
  | _ => True

/-- Everything that may be an answer to turn `turn` was really said, after the agent had begun to say `words`
in that turn. -/
def Answers (log : List Entry) (talk : List Turn) (turn : Nat) (words : String) : Prop :=
  ∀ u ∈ talk, u.answers turn = true → Replied log turn words u.text

/-- If a line of `name` is on its way, it's exactly that line with its values filled in, all in one
language. -/
def Spoken (a : Agent) (log : List Entry) (talk : List Turn) (t : Turn) (name : String) : Prop :=
  ∃ tongue line, a.Says tongue name line ∧ t.core = fill tongue (gist line) t.inputs
    ∧ t.text = fill tongue line t.inputs ∧ .did (.say t.id t.text) ∈ log ∧ Answers log talk t.id t.text

/-- An open question has been asked and heard. -/
def Open (a : Agent) (log : List Entry) (talk : List Turn) (q : Question) : Prop :=
  ∃ tongue words heard, Asked a tongue q.fact q.inputs q.turn words q.text heard
    ∧ [.did (.say q.turn words), .took heard] <+ log ∧ Answers log talk q.turn words

/-- What is being read is the question, the user's reply, and what they've left out. The last part of the
reply may still be a guess. -/
def BeingRead (a : Agent) (log : List Entry) (talk : List Turn) (t : Thought) (q : Question) : Prop :=
  a.wantsButton q.fact = false
    ∧ ∃ tongue words heard prompt parts, Asked a tongue q.fact q.inputs q.turn words q.text heard
      ∧ Answers log talk q.turn words
      ∧ [.did (.say q.turn words), .took heard, asRead t.id prompt q.text parts (q.leaves a)] <+ log
      ∧ (t.reading = some .yes → [.did (.say q.turn words), .took heard,
          asRead t.id prompt q.text parts (q.leaves a), .took (.read t.id .yes)] <+ log)
      ∧ parts ≠ []
      ∧ ∀ part ∈ parts, Replied log q.turn words part ∨ (t.guess.isSome = true ∧ part = t.draft)

structure Holds (a : Agent) (log : List Entry) (s : State) : Prop where
  talk : ∀ t ∈ s.talk, t.hearing = .saying → ∀ name, t.line = some name → Spoken a log s.talk t name
  theirs : ∀ t ∈ s.talk, t.who = .person → t.hearing = .heard ∧ t.id < s.nextId
    ∧ (t.plain.isEmpty = false → ∃ text seen, .took (.said text t.plain seen) ∈ log)
  question : ∀ q, s.question = some q → Open a log s.talk q
  thought : ∀ t q, s.thought = some t → t.question = some q → BeingRead a log s.talk t q
  notes : ∀ t notes, s.thought = some t → t.notes = some notes → .took (.noted t.id notes) ∈ log
  lookouts : ∀ w ∈ s.lookouts, ∀ found, w.found = some found → .took (.sensed w.id found) ∈ log
  known : ∀ k ∈ s.known, Backed a log k
  runs : ∀ r ∈ s.runs, .did (.run r.id r.fact r.inputs) ∈ log
  failures : ∀ x ∈ s.failures, ∃ inputs, .did (.run x.id x.fact inputs) ∈ log
  fresh : ∀ id fact inputs, .did (.run id fact inputs) ∈ log → id < s.nextId
  single : ∀ id fact fact' inputs inputs', .did (.run id fact inputs) ∈ log →
    .did (.run id fact' inputs') ∈ log → fact = fact'
  started : ∀ id fact inputs, .did (.run id fact inputs) ∈ log → a.isAct fact = true →
    (∃ o, o.unclear = false ∧ [.did (.run id fact inputs), .took (.ran id o)] <+ log)
      ∨ (∃ r ∈ s.runs, r.id = id ∧ r.fact = fact ∧ r.aside = false ∧ r.late = false)
      ∨ (∃ x ∈ s.failures, x.id = id ∧ x.fact = fact ∧ x.broke = true)
  past : Past (Justified a) log

section
variable {a : Agent} {log more : List Entry} {talk : List Turn}

theorem Answers.mono {turn : Nat} {words : String} (h : Answers log talk turn words)
    (sub : log <+ more) : Answers more talk turn words :=
  fun u hu yes => (h u hu yes).mono sub

theorem Spoken.mono {t : Turn} {name : String} (h : Spoken a log talk t name) (sub : log <+ more) :
    Spoken a more talk t name := by
  obtain ⟨tongue, line, says, core, text, said, after⟩ := h
  exact ⟨tongue, line, says, core, text, sub.subset said, after.mono sub⟩

theorem Open.mono {q : Question} (h : Open a log talk q) (sub : log <+ more) : Open a more talk q := by
  obtain ⟨tongue, words, heard, put, h, after⟩ := h
  exact ⟨tongue, words, heard, put, h.trans sub, after.mono sub⟩

theorem BeingRead.mono {t : Thought} {q : Question} (h : BeingRead a log talk t q)
    (sub : log <+ more) : BeingRead a more talk t q := by
  obtain ⟨spoken, tongue, words, heard, prompt, parts, put, after, thinks, yes, some_, said⟩ := h
  exact ⟨spoken, tongue, words, heard, prompt, parts, put, after.mono sub, thinks.trans sub,
    fun r => (yes r).trans sub,
    some_, fun part hp => (said part hp).imp (fun r => r.mono sub) id⟩

end

/-- The log in the middle of a step. -/
def during (before : List Entry) (e : Event) (s : State) : List Entry :=
  before ++ .took e :: s.out.map .did

section
variable {a : Agent}

theorem during_did (before : List Entry) (e : Event) (s : State) (x : Effect) :
    before ++ .took e :: (s.out ++ [x]).map .did = during before e s ++ [.did x] := by
  simp [during]

theorem during_first {before : List Entry} {e : Event} {s : State} (first : s.out = []) :
    during before e s = before ++ [.took e] := by simp [during, first]

/-- Adding an entry is fine if it doesn't start application code. -/
theorem Holds.did {log : List Entry} {s : State} (h : Holds a log s) (x : Entry)
    (other : ∀ id fact inputs, x ≠ .did (.run id fact inputs)) : Holds a (log ++ [x]) s := by
  have sub : log <+ log ++ [x] := List.sublist_append_left _ _
  have ran : ∀ {id fact inputs}, .did (.run id fact inputs) ∈ log ++ [x] →
      .did (.run id fact inputs) ∈ log := by
    intro id fact inputs hx
    rcases List.mem_append.mp hx with hx | hx
    · exact hx
    · exact absurd (List.mem_singleton.mp hx).symm (other _ _ _)
  constructor
  case talk =>
    exact fun t ht saying name line => (h.talk t ht saying name line).mono sub
  case theirs =>
    intro t ht who
    obtain ⟨heard, id, said⟩ := h.theirs t ht who
    refine ⟨heard, id, fun real => ?_⟩
    obtain ⟨text, seen, said⟩ := said real
    exact ⟨text, seen, sub.subset said⟩
  case question =>
    exact fun q hq => (h.question q hq).mono sub
  case thought => exact fun t q ht hq => (h.thought t q ht hq).mono sub
  case notes => exact fun t notes ht hn => sub.subset (h.notes t notes ht hn)
  case lookouts => exact fun w hw found hf => sub.subset (h.lookouts w hw found hf)
  case known => exact fun k hk => (h.known k hk).mono sub
  case runs => exact fun r hr => sub.subset (h.runs r hr)
  case failures =>
    intro x hx
    obtain ⟨inputs, h⟩ := h.failures x hx
    exact ⟨inputs, sub.subset h⟩
  case fresh => exact fun id fact inputs hx => h.fresh id fact inputs (ran hx)
  case single =>
    exact fun id fact fact' inputs inputs' hx hy => h.single id fact fact' _ _ (ran hx) (ran hy)
  case started =>
    intro id fact inputs hx act
    rcases h.started id fact inputs (ran hx) act with ⟨o, clear, h⟩ | h | h
    · exact .inl ⟨o, clear, h.trans sub⟩
    · exact .inr (.inl h)
    · exact .inr (.inr h)
  case past =>
    refine h.past.snoc ?_
    unfold Justified
    split
    · exact absurd rfl (other _ _ _)
    · trivial

theorem Asked.heard {tongue : Option String} {fact : String} {inputs : List Input} {turn : Nat}
    {words text : String} {heard : Event} (h : Asked a tongue fact inputs turn words text heard) :
    heard = .heard turn ∨ heard = .cut turn text := by
  obtain ⟨line, _, _, how⟩ := h
  rcases how with ⟨h, _⟩ | ⟨h, _⟩
  · exact .inl h
  · exact .inr h

end

end Decorum
