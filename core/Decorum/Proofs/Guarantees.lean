import Decorum.Proofs.Invariant

/-!
# The guarantees

Each theorem is about a whole conversation: any agent that has passed the check, and any events, in any order
and at any time. A model that is wrong, slow or manipulated and a user who lies are covered too, because what
they do is only another event. `docs/guarantees.md` explains what the proofs don't cover.
-/

namespace Decorum

open scoped List

variable {a : Agent}

/-- To prove something about every conversation, prove it for every change. `J` can count the yeses that have
come in so far. -/
theorem play_induction {I : List Entry → State → Prop} {J : List Entry → Event → Nat → State → Prop}
    (start : I [] {})
    (enter : ∀ log e s, I log s → J log e 0 { s with out := [] })
    (change : ∀ log e m n s t, J log e m s → Change a e n s t → J log e (m + n) t)
    (leave : ∀ log e n s, n ≤ e.yeses → J log e n s → I (during log e s) s)
    (events : List (Time × Event)) : I (play a events).2 (play a events).1 := by
  have changes : ∀ log e n s t, J log e 0 s → Changes a e n s t → J log e n t := by
    intro log e n s t h cs
    induction cs with
    | refl => exact h
    | tail _ c ih => exact change _ _ _ _ _ _ (ih h) c
  have : ∀ (events : List (Time × Event)) (sofar : State × List Entry), I sofar.2 sofar.1 →
      I (events.foldl (playOne a) sofar).2 (events.foldl (playOne a) sofar).1 := by
    intro events
    induction events with
    | nil => exact fun _ h => h
    | cons x rest ih =>
      intro sofar h
      refine ih _ ?_
      obtain ⟨n, few, cs⟩ := step_changes a x.1 x.2 sofar.1
      exact leave _ _ n _ few (changes _ _ _ _ _ (enter _ _ _ h) cs)
  exact this events ({}, []) start

theorem holds (ok : Checked a) (events : List (Time × Event)) :
    Holds a (play a events).2 (play a events).1 := by
  refine play_induction (I := Holds a) (J := fun log e _ s => Holds a (during log e s) s)
    ?_ ?_ ?_ (fun _ _ _ _ _ h => h) events
  · exact {
      talk := by simp, theirs := by simp, question := by simp, thought := by simp, notes := by simp, lookouts := by simp
      known := by simp, runs := by simp
      failures := by simp, fresh := by simp, single := by simp, started := by simp
      past := .nil }
  · intro log e s h
    rw [during_first rfl]
    exact (h.did (.took e) (by simp)).outs []
  · exact fun _ _ _ _ _ _ h c => change_holds ok h c

/-- Application code was started for `fact` with `inputs`, and `before` is everything that had happened until
then. -/
def Started (a : Agent) (events : List (Time × Event)) (before : List Entry) (fact : String)
    (inputs : List Input) : Prop :=
  ∃ id, before ++ [.did (.run id fact inputs)] <+: (play a events).2

theorem handed (ok : Checked a) {events : List (Time × Event)} {before : List Entry} {fact : String}
    {inputs : List Input} (h : Started a events before fact inputs) : Handed a before fact inputs := by
  obtain ⟨id, h⟩ := h
  exact (holds ok events).past _ _ h

/-! ## 1. The gate -/

/-- **Application code only runs when everything it needs is met**, by exactly the values that it receives:
they're trusted enough and pass their tests. Every value that counts as verified came from the application or
from a button that the user pressed, or is a line that they heard. Every value that counts as heard is a yes,
or was noted with words that the user had really said, or is the blank value for something that the agent lets
them leave out. -/
theorem gate (ok : Checked a) {events : List (Time × Event)} {before : List Entry} {fact : String}
    {inputs : List Input} (h : Started a events before fact inputs) :
    (∃ f, a.find fact = some f ∧ ∀ group ∈ f.allNeeds, ∃ way ∈ group, ∀ n ∈ way, ∃ i ∈ inputs,
        i.fact = n.fact ∧ i.trust.covers n.trust = true ∧ n.test.passes i.value = true)
      ∧ (∀ i ∈ inputs, i.trust = .verified → Vouched a before i.fact i.value)
      ∧ ∀ i ∈ inputs, i.trust = .heard →
          a.isConfirm i.fact = true ∨ Quoted a before i.fact i.value ∨ LeftOut a i.fact i.value := by
  have h := handed ok h
  obtain ⟨f, find, met⟩ := h.met
  refine ⟨⟨f, find, fun group hg => ?_⟩, h.sure, h.said⟩
  obtain ⟨way, hw, met⟩ := List.any_eq_true.mp (List.all_eq_true.mp met group hg)
  refine ⟨way, hw, fun n hn => ?_⟩
  obtain ⟨i, hi, good⟩ := List.any_eq_true.mp (List.all_eq_true.mp met n hn)
  simp only [Bool.and_eq_true, beq_iff_eq] at good
  exact ⟨i, hi, good.1.1, good.1.2, good.2⟩

/-! ## 2. Consent -/

/-- **An act that needs a yes has one, for exactly what it does.** The question was said and heard, the user
agreed to it, and the yes covers every value that the act receives, unchanged. `consent_named` in `Words.lean`
proves that the question named the values that came from the user or the model. -/
theorem consent (ok : Checked a) {events : List (Time × Event)} {before : List Entry} {fact : String}
    {inputs : List Input} (h : Started a events before fact inputs) (act : a.isAct fact = true)
    {f : Fact} (find : a.find fact = some f) {n : Need} (needs : [[n]] ∈ f.allNeeds)
    (confirm : a.isConfirm n.fact = true) :
    ∃ covered, Agreed a before n.fact covered
      ∧ ∀ i ∈ inputs, i.fact = n.fact
        ∨ ∃ x ∈ covered, x.fact = i.fact ∧ x.value.data = i.value.data := by
  obtain ⟨⟨g, find', met⟩, _⟩ := gate ok h
  rw [find] at find'; cases find'
  obtain ⟨way, hw, met⟩ := met [[n]] needs
  rw [List.mem_singleton.mp hw] at met
  obtain ⟨yes, hy, name, _⟩ := met n (by simp)
  rw [← name] at confirm ⊢
  exact (handed ok h).yes act yes hy confirm

/-- If a question needs a button, nothing else counts as a yes, however a model reads the user's words. -/
theorem button {log : List Entry} {fact : String} {inputs : List Input}
    (h : Agreed a log fact inputs) (wants : a.wantsButton fact = true) :
    Pressed a log fact inputs := by
  rcases h with h | ⟨spoken, _⟩
  · exact h
  · rw [wants] at spoken; cases spoken

/-! ## 3. One yes, one act -/

/-- Whether this entry starts an act with a yes. -/
def Entry.onYes (a : Agent) : Entry → Bool
  | .did (.run _ fact inputs) => a.isAct fact && inputs.any fun i => a.isConfirm i.fact
  | _ => false

/-- Whether this entry may be a yes. -/
def Entry.isYes : Entry → Bool
  | .took e => e.isYes
  | _ => false

/-- The number of yeses that have been read but not acted on yet, which is 0 or 1. -/
def waiting (s : State) : Nat :=
  match s.thought with
  | some t => if t.question.isSome && t.reading == some .yes then 1 else 0
  | none => 0

/-- The number of yeses that haven't been used yet. -/
def unused (a : Agent) (s : State) : Nat :=
  (s.known.countP fun k => a.isConfirm k.fact) + waiting s

theorem countP_filter_le {α : Type} (p q : α → Bool) (l : List α) :
    (l.filter q).countP p ≤ l.countP p := (List.filter_sublist (p := q)).countP_le

theorem countP_filter_lt {α : Type} {p q : α → Bool} {x : α} : ∀ {l : List α}, x ∈ l → p x = true →
    q x = false → (l.filter q).countP p + 1 ≤ l.countP p := by
  intro l
  induction l with
  | nil => exact fun h => nomatch h
  | cons y rest ih =>
    intro mem hp hq
    rcases List.mem_cons.mp mem with rfl | mem
    · simp only [List.filter_cons, hq, Bool.false_eq_true, ↓reduceIte, List.countP_cons, hp]
      exact Nat.add_le_add_right (countP_filter_le _ _ _) 1
    · have := ih mem hp hq
      simp only [List.filter_cons, List.countP_cons]
      split
      · simp only [List.countP_cons]; omega
      · omega

theorem learn_count {known : List Known} {k : Known} {p : Known → Bool} :
    (learn known k).countP p ≤ known.countP p + (if p k then 1 else 0) := by
  unfold learn
  rw [List.countP_cons]
  exact Nat.add_le_add_right (countP_filter_le _ _ _) _

/-- Nothing that the engine learns in one of the ways in `Origin` is a yes. -/
theorem origin_plain (ok : Checked a) {e : Event} {s : State} {k : Known} (h : Origin a e s k) :
    a.isConfirm k.fact = false := by
  cases h with
  | noted f mem name opens =>
    rw [name, isConfirm_of (ok.unique mem)]
    unfold Fact.open at opens
    unfold Fact.confirms
    split at opens <;> simp_all
  | found r mem name first event real f how work =>
    rw [isConfirm_of how]
    unfold Fact.work at work
    unfold Fact.confirms
    split at work <;> simp_all
  | told t mem saying line first event f words found how => simp [isConfirm_of found, Fact.confirms, how]
  | given f found how => simp [isConfirm_of found, Fact.confirms, how]
  | skipped f mem name blank =>
    have opens := (blank.kind (ok.unique mem)).1
    rw [name, isConfirm_of (ok.unique mem)]
    unfold Fact.open at opens
    unfold Fact.confirms
    split at opens <;> simp_all
  | unseen f mem name how =>
    rw [name, isConfirm_of (ok.unique mem)]
    simp [Fact.confirms, how]
  | sensed f find how => simp [isConfirm_of find, Fact.confirms, how]

/-- **There are never more acts than yeses.** At no point have more acts been started with a yes than the user
has given yeses. -/
theorem once (ok : Checked a) (events : List (Time × Event)) :
    (play a events).2.countP (Entry.onYes a) ≤ (play a events).2.countP Entry.isYes := by
  have budget := play_induction (a := a)
    (I := fun log s => log.countP (Entry.onYes a) + unused a s ≤ log.countP Entry.isYes)
    (J := fun log e n s =>
      (during log e s).countP (Entry.onYes a) + unused a s ≤ log.countP Entry.isYes + n)
    (by simp [unused, waiting])
    (by
      intro log e s h
      simpa [during, List.countP_append, List.countP_cons, Entry.onYes, unused, waiting] using h)
    ?_
    (by
      intro log e n s few h
      refine Nat.le_trans h ?_
      have : (during log e s).countP Entry.isYes = log.countP Entry.isYes + e.yeses := by
        have quiet : ∀ out : List Effect, (out.map Entry.did).countP Entry.isYes = 0 := by
          intro out; simp [List.countP_eq_zero, Entry.isYes]
        simp [during, List.countP_append, List.countP_cons, quiet, Entry.isYes, Event.yeses]
        rfl
      omega)
    events
  · omega
  intro log e m n s t h c
  -- For most changes it's enough that no act was started with a yes and that at most `n` unused yeses were
  -- added.
  have easy : ∀ {t : State}, (during log e t).countP (Entry.onYes a)
        ≤ (during log e s).countP (Entry.onYes a) → unused a t ≤ unused a s + n →
      (during log e t).countP (Entry.onYes a) + unused a t ≤ log.countP Entry.isYes + (m + n) := by
    intro t _ _; omega
  have did : ∀ x : Effect, (Entry.did x).onYes a = false → ∀ t : State, t.out = s.out ++ [x] →
      (during log e t).countP (Entry.onYes a) ≤ (during log e s).countP (Entry.onYes a) := by
    intro x no t out
    unfold during
    rw [out, during_did, List.countP_append]
    simp [no, during]
  cases c with
  | other same =>
    refine easy (by unfold during; rw [same.out]; exact Nat.le_refl _) ?_
    unfold unused waiting; rw [same.known, same.thought]; exact Nat.le_refl _
  | signal _ x minor =>
    exact easy (did x (by cases x <;> simp_all [Effect.minor, Entry.onYes]) _ rfl) (Nat.le_refl _)
  | handoff => exact easy (did _ rfl _ rfl) (Nat.le_refl _)
  | left => exact easy (Nat.le_refl _) (Nat.le_refl _)
  | number => exact easy (Nat.le_refl _) (Nat.le_refl _)
  | person => exact easy (Nat.le_refl _) (Nat.le_refl _)
  | say => exact easy (did _ rfl _ rfl) (Nat.le_refl _)
  | voice => exact easy (did _ rfl _ rfl) (Nat.le_refl _)
  | talk => exact easy (Nat.le_refl _) (Nat.le_refl _)
  | launch _ f r known read find id name new met own real acts looks =>
    have more : ∀ t : State, t.out = s.out ++ [.run r.id f.name r.inputs] →
        (during log e t).countP (Entry.onYes a) = (during log e s).countP (Entry.onYes a)
          + if (f.acts && r.inputs.any fun i => a.isConfirm i.fact) = true then 1 else 0 := by
      intro t out
      have one : during log e t = during log e s ++ [.did (.run r.id f.name r.inputs)] := by
        unfold during; rw [out]; exact during_did _ _ _ _
      rw [one, List.countP_append]
      simp [Entry.onYes, isAct_of find]
    rw [more _ rfl]
    have kept : (known.countP fun k => a.isConfirm k.fact)
        + (if (f.acts && r.inputs.any fun i => a.isConfirm i.fact) = true then 1 else 0)
        ≤ s.known.countP fun k => a.isConfirm k.fact := by
      cases act : f.acts with
      | false => simp [looks act]
      | true =>
        obtain ⟨_, handed, rfl, _⟩ := acts act
        split
        · rename_i some_
          obtain ⟨i, hi, confirm⟩ := List.any_eq_true.mp (by simpa using some_)
          rw [handed] at hi
          obtain ⟨k, hk, _, fact, _⟩ := mem_gather (agreed_sub hi)
          refine countP_filter_lt hk (by rw [fact]; exact confirm) ?_
          rw [← handed] at hi
          simp only [fact, Bool.not_eq_eq_eq_not, Bool.not_false, List.contains_iff_mem]
          exact List.mem_map.mpr ⟨i, List.mem_filter.mpr ⟨hi, confirm⟩, rfl⟩
        · exact countP_filter_le _ _ _
    unfold unused waiting at h ⊢
    dsimp only
    omega
  | runs => exact easy (Nat.le_refl _) (Nat.le_refl _)
  | learn _ k origin =>
    refine easy (Nat.le_refl _) ?_
    have := learn_count (known := s.known) (k := k) (p := fun k => a.isConfirm k.fact)
    simp only [origin_plain ok origin, Bool.false_eq_true, ↓reduceIte, Nat.add_zero] at this
    exact Nat.add_le_add_right this _
  | forget _ keep =>
    exact easy (Nat.le_refl _) (Nat.add_le_add_right (countP_filter_le _ _ _) _)
  | think _ x prompt exchange unread =>
    refine easy (did _ rfl _ rfl) ?_
    simp [unused, waiting, unread]
  | unthink => exact easy (Nat.le_refl _) (by simp [unused, waiting])
  | reopen => exact easy (Nat.le_refl _) (Nat.le_refl _)
  | retire _ facts =>
    refine easy (Nat.le_refl _) (Nat.add_le_add_right (Nat.le_of_eq ?_) _)
    unfold retire
    dsimp only
    rw [List.countP_map]
    congr 1; funext k
    dsimp only [Function.comp]
    split <;> rfl
  | mind _ x y thought id question reading guess =>
    refine easy (Nat.le_refl _) ?_
    unfold unused waiting
    rcases question with same | none
    · simp [thought, same, reading]
    · simp [none]
  | read _ x reading thought first event unread =>
    subst event
    refine easy (Nat.le_refl _) ?_
    cases reading <;> simp [unused, waiting, Event.isYes, thought, unread]
    split <;> simp
  | put => exact easy (Nat.le_refl _) (Nat.le_refl _)
  | unask => exact easy (Nat.le_refl _) (Nat.le_refl _)
  | look => exact easy (Nat.le_refl _) (Nat.le_refl _)
  | lookOut => exact easy (did _ rfl _ rfl) (Nat.le_refl _)
  | pressed _ q k question event fact inputs trust soft =>
    refine easy (Nat.le_refl _) ?_
    have := learn_count (known := s.known) (k := k) (p := fun k => a.isConfirm k.fact)
    have : (if a.isConfirm k.fact = true then 1 else 0) ≤ 1 := by split <;> simp
    unfold unused waiting
    dsimp only
    omega
  | agreed _ x q k thought question yes sure fact inputs trust soft =>
    refine easy (Nat.le_refl _) ?_
    have := learn_count (known := s.known) (k := k) (p := fun k => a.isConfirm k.fact)
    have : (if a.isConfirm k.fact = true then 1 else 0) ≤ 1 := by split <;> simp
    simp only [unused, waiting, thought, question, yes]
    simp
    omega

/-! ## 4. Nothing is done twice by accident -/

/-- **An act that may have happened is never started again.** Before it's started once more, every earlier
start of it has been answered with "done" or "no". An error or a timeout isn't an answer. -/
theorem no_repeat (ok : Checked a) {events : List (Time × Event)} {before : List Entry}
    {fact : String} {inputs : List Input} (h : Started a events before fact inputs)
    (act : a.isAct fact = true) {id : Nat} {earlier : List Input}
    (mem : .did (.run id fact earlier) ∈ before) :
    ∃ o, o.unclear = false
      ∧ [.did (.run id fact earlier), .took (.ran id o)] <+ before :=
  (handed ok h).clear act id earlier mem

/-! ## 5. Picked values come from the list -/

/-- **A picked value is one of the items that the application supplied.** So a model can't make up an
appointment or a product, and have something done with it. This is also true for what-ifs. -/
theorem picked (ok : Checked a) {events : List (Time × Event)} {before : List Entry} {fact : String}
    {inputs : List Input} (h : Started a events before fact inputs) {i : Input} (hi : i ∈ inputs)
    {f : Fact} {list : String} (find : a.find i.fact = some f) (how : f.how = .pick list) :
    ∃ v, Vouched a before list v ∧ ∃ item ∈ v.items, i.value = item.value :=
  (handed ok h).pick i hi f list find how

/-! ## After the end -/

theorem finish_over (now : Time) (f : Fact) (w : Work) (r : Run) (value : Value) (s : State) :
    (finish a now f w r value s).over = s.over ∧ (finish a now f w r value s).out = s.out := by
  unfold finish; dsimp only; split <;> exact ⟨rfl, rfl⟩

theorem turnDown_over (r : Run) (reason tell : String) (stale : List String) (s : State) :
    (turnDown a r reason tell stale s).over = s.over
      ∧ (turnDown a r reason tell stale s).out = s.out := by
  unfold turnDown; dsimp only; split <;> exact ⟨rfl, rfl⟩

theorem found_over (now : Time) (f : Fact) (r : Run) (value : Value) (was s : State) :
    (found a now f r value was s).over = s.over ∧ (found a now f r value was s).out = s.out := by
  unfold found; dsimp only; split <;> exact ⟨rfl, rfl⟩

theorem onRan_over (now : Time) (id : Nat) (outcome : Outcome) (s : State) :
    (onRan a now id outcome s).over = s.over ∧ (onRan a now id outcome s).out = s.out := by
  unfold onRan
  dsimp only
  repeat' split
  all_goals first
    | exact ⟨rfl, rfl⟩ | exact finish_over .. | exact turnDown_over .. | exact found_over ..

/-- After the end of the conversation there are no more effects. -/
theorem step_over {now : Time} {e : Event} {s : State} (over : s.over = true) :
    (step a now e s).over = true ∧ (step a now e s).out = [] := by
  unfold step
  dsimp only
  rw [ite_eq_left over]
  split
  · rw [(onRan_over ..).1, (onRan_over ..).2]; exact ⟨over, rfl⟩
  · exact ⟨over, rfl⟩

/-! ## 6. Nothing outdated is used -/

/-- The values that application code receives still count. -/
def UpToDate (a : Agent) (before : List Entry) : Entry → Prop
  | .did (.run _ _ inputs) => ∀ i ∈ inputs, Current a before i.fact i.value
  | _ => True

/-- The notebook has the last value that the application gave for each of its facts. -/
def Heeds (a : Agent) (log : List Entry) (s : State) : Prop :=
  ∀ k ∈ s.known, a.Supplies k.fact → lastTold k.fact log = some k.value

theorem lastTold_snoc (fact : String) (log : List Entry) (x : Entry) :
    lastTold fact (log ++ [x]) = match x with
      | .took (.told name value) => if name == fact then value else lastTold fact log
      | _ => lastTold fact log := by
  unfold lastTold
  rw [List.foldl_append]
  rfl

/-- Effects don't change what the application has said. -/
theorem lastTold_during (fact : String) (log : List Entry) (e : Event) (s : State) :
    lastTold fact (during log e s) = lastTold fact (log ++ [.took e]) := by
  have quiet : ∀ (out : List Effect) (l : List Entry),
      lastTold fact (l ++ out.map .did) = lastTold fact l := by
    intro out
    induction out with
    | nil => simp
    | cons x rest ih =>
      intro l
      rw [List.map_cons, ← List.singleton_append, ← List.append_assoc, ih, lastTold_snoc]
  unfold during
  rw [← List.singleton_append, ← List.append_assoc]
  exact quiet _ _

/-- The invariant in the middle of a step, after the event has been taken in. -/
structure Mid (a : Agent) (log : List Entry) (e : Event) (s : State) : Prop where
  holds : Holds a (during log e s) s
  heeds : Heeds a (log ++ [.took e]) s
  past : Past (UpToDate a) (during log e s)

theorem change_mid (ok : Checked a) {e : Event} {log : List Entry} {n : Nat} {s t : State}
    (c : Change a e n s t) (h : Mid a log e s) : Mid a log e t := by
  have other : ∀ x : Effect, (∀ id name inputs, x ≠ .run id name inputs) → ∀ t : State,
      t.out = s.out ++ [x] → Past (UpToDate a) (during log e t) := by
    intro x plain t out
    unfold during
    rw [out, during_did]
    refine h.past.snoc ?_
    cases x with
    | run id name inputs => exact absurd rfl (plain id name inputs)
    | _ => trivial
  have learned : ∀ k : Known, (a.Supplies k.fact → lastTold k.fact (log ++ [.took e]) = some k.value) →
      Heeds a (log ++ [.took e]) { s with known := learn s.known k } := by
    intro k good x hx
    rcases learn_mem hx with rfl | hx
    · exact good
    · exact h.heeds x hx.1
  have yes : ∀ {tongue : Option String} {q : Question} {k : Known} {turn : Nat} {words text : String} {heard : Event},
      Asked a tongue q.fact q.inputs turn words text heard → k.fact = q.fact → ¬a.Supplies k.fact := by
    rintro tongue q k turn words text heard ⟨_, asks, _⟩ same ⟨f, find', given⟩
    obtain ⟨g, line, button, find, how⟩ := asks.confirm
    rw [same, find] at find'; cases find'
    rw [how] at given; cases given
  refine ⟨change_holds ok h.holds c, ?_, ?_⟩
  · cases c with
    | other same => unfold Heeds; rw [same.known]; exact h.heeds
    | launch _ g r known read find id name new met own real acts looks =>
      intro k hk
      cases act : g.acts with
      | true =>
        obtain ⟨_, _, rfl, _⟩ := acts act
        exact h.heeds k (forget_mem hk).1
      | false => rw [looks act] at hk; exact h.heeds k hk
    | learn _ k origin =>
      refine learned k fun ⟨f, find, given⟩ => ?_
      cases origin with
      | noted g mem name opens =>
        have : a.find k.fact = some g := by rw [name]; exact ok.unique mem
        rw [find] at this; cases this
        simp [Fact.open, given] at opens
      | found r mem name first event real g how work =>
        rw [find] at how; cases how
        simp [Fact.work, given] at work
      | told t mem saying line first event g words found how =>
        rw [find] at found; cases found
        rw [given] at how; cases how
      | given g found how event => rw [event, lastTold_snoc]; simp
      | skipped g mem name blank =>
        have opens := (blank.kind (ok.unique mem)).1
        have : a.find k.fact = some g := by rw [name]; exact ok.unique mem
        rw [find] at this; cases this
        simp [Fact.open, given] at opens
      | unseen g mem name how =>
        have : a.find k.fact = some g := by rw [name]; exact ok.unique mem
        rw [find] at this; cases this
        rw [given] at how; cases how
      | sensed g find' how =>
        rw [find] at find'; cases find'
        rw [given] at how; cases how
    | forget _ keep => exact fun k hk => h.heeds k (List.mem_filter.mp hk).1
    | retire _ facts =>
      intro k hk supplied
      obtain ⟨x, hx, fact, value, _⟩ := retire_mem hk
      rw [← fact] at supplied ⊢
      rw [← value]; exact h.heeds x hx supplied
    | pressed _ q k question event fact inputs trust soft =>
      obtain ⟨tongue, words, heard, put, _⟩ := h.holds.question q question
      exact learned k fun supplied => absurd supplied (yes put fact)
    | agreed _ x q k thought question yes_ sure fact inputs trust soft =>
      obtain ⟨_, tongue, words, heard, prompt, parts, put, _⟩ := h.holds.thought x q thought question
      exact learned k fun supplied => absurd supplied (yes put fact)
    | _ => exact h.heeds
  · cases c with
    | other same => unfold during; rw [same.out]; exact h.past
    | signal _ x minor => exact other x (by rintro _ _ _ rfl; cases minor) _ rfl
    | handoff => exact other _ (by simp) _ rfl
    | say => exact other _ (by simp) _ rfl
    | voice => exact other _ (by simp) _ rfl
    | think => exact other _ (by simp) _ rfl
    | lookOut => exact other _ (by simp) _ rfl
    | launch _ g r known read find id name new met own real acts looks =>
      unfold during
      dsimp only
      rw [during_did]
      refine h.past.snoc fun i hi => ?_
      obtain ⟨k, here, value, _⟩ := real i hi
      rw [← (look_mem here).2, ← value]
      refine look_current (fun x hx => ?_) (fun x hx firm => ?_) (fun x hx supplied => ?_) here
      · rcases own x hx with ⟨y, hy, fact, value, _, inputs, _⟩ | supposed
        · rw [← fact, ← value, ← inputs]; exact (h.holds.known y hy).source
        · exact supposed_source ok h.holds supposed
      · rcases own x hx with ⟨y, hy, fact, _, _, inputs, soft⟩ | supposed
        · rw [← fact]; exact (h.holds.known y hy).firm (soft.trans firm)
        · rw [supposed.soft] at firm; cases firm
      · rw [lastTold_during]
        rcases own x hx with ⟨y, hy, fact, value, _⟩ | supposed
        · rw [← fact, ← value]; exact h.heeds y hy (fact ▸ supplied)
        · obtain ⟨f, find, given⟩ := supplied
          obtain ⟨g', mem, name, opens, _⟩ := supposed.offered
          have : a.find x.fact = some g' := by rw [name]; exact ok.unique mem
          rw [find] at this; cases this
          simp [Fact.open, given] at opens
    | _ => exact h.past

theorem changes_mid (ok : Checked a) {e : Event} {log : List Entry} {n : Nat} {s t : State}
    (cs : Changes a e n s t) (h : Mid a log e s) : Mid a log e t := by
  induction cs with
  | refl => exact h
  | tail _ c ih => exact change_mid ok c (ih h)

theorem changes_hold (ok : Checked a) {e : Event} {log : List Entry} {n : Nat} {s t : State}
    (cs : Changes a e n s t) (h : Holds a (during log e s) s) : Holds a (during log e t) t := by
  induction cs with
  | refl => exact h
  | tail _ c ih => exact change_holds ok (ih h) c

theorem enter_holds {log : List Entry} {s : State} (h : Holds a log s) (e : Event) :
    Holds a (during log e { s with out := [] }) { s with out := [] } := by
  rw [during_first rfl]
  exact (h.did (.took e) (by simp)).outs []

/-- Everything that a step does after the event has been taken in. -/
theorem step_after {now : Time} {e : Event} {s : State} (over : s.over ≠ true) :
    Changes a e 0 (absorb a now e (expire a now { s with out := [] })) (step a now e s) := by
  unfold step
  dsimp only
  rw [ite_eq_right over]
  split
  · exact .then_ (overdue_changes _) (wane_changes _)
  · exact .then_ (overdue_changes _) (.then_ (wane_changes _) (.then_ (giveUp_changes _)
      (.then_ (drive_changes _ _) (rest_changes _))))

/-- The invariant between two steps. After the end of the conversation, application code receives nothing
more. -/
structure Between (a : Agent) (log : List Entry) (s : State) : Prop where
  holds : Holds a log s
  heeds : s.over = true ∨ Heeds a log s
  past : Past (UpToDate a) log

/-- A value from the application is stored exactly as it is, whatever else follows from it. -/
theorem onTold_known {now : Time} {fact : String} {f : Fact} (find : a.find fact = some f)
    (how : f.how = .given) (v : Value) (s : State) :
    (∃ turn, (onTold a now fact (some v) s).known
        = learn s.known { fact := f.name, value := v, trust := .verified, since := now, turn := turn })
      ∧ (onTold a now fact (some v) s).out = s.out := by
  unfold onTold
  rw [find]
  dsimp only
  rw [how]
  dsimp only
  exact ⟨⟨_, (onMoved_same f _ s _).known⟩, (onMoved_same f _ s _).out⟩

theorem step_between (ok : Checked a) {now : Time} {e : Event} {log : List Entry} {s : State}
    (h : Between a log s) : Between a (during log e (step a now e s)) (step a now e s) := by
  have held : Holds a (during log e (step a now e s)) (step a now e s) := by
    obtain ⟨_, _, cs⟩ := step_changes a now e s
    exact changes_hold ok cs (enter_holds h.holds e)
  have past : Past (UpToDate a) (log ++ [.took e]) := h.past.snoc trivial
  by_cases over : s.over = true
  · obtain ⟨still, out⟩ := step_over (a := a) (now := now) (e := e) over
    exact ⟨held, .inl still, by rw [during_first out]; exact past⟩
  suffices mid : Mid a log e (step a now e s) by
    refine ⟨held, .inr fun k hk supplied => ?_, mid.past⟩
    rw [lastTold_during]; exact mid.heeds k hk supplied
  have heeds := h.heeds.resolve_left over
  let u := absorb a now e (expire a now { s with out := [] })
  -- What comes after the event has been taken in.
  have later : ∃ n, Changes a e n u (step a now e s) := ⟨0, step_after over⟩
  obtain ⟨_, took⟩ := absorb_changes (a := a) (now := now) e (expire a now { s with out := [] }) rfl
  have ready : Holds a (during log e (expire a now { s with out := [] }))
      (expire a now { s with out := [] }) := changes_hold ok (.one (.forget _ _)) (enter_holds h.holds e)
  obtain ⟨n, later⟩ := later
  by_cases news : ∃ fact value, e = .told fact value ∧ a.Supplies fact
  · -- The old value is gone right away.
    obtain ⟨fact, value, rfl, f, find, how⟩ := news
    have name := (Agent.find_mem find).2
    refine changes_mid ok later ⟨changes_hold ok took.2 ready, ?_, ?_⟩
    · intro k hk supplied
      rw [lastTold_snoc]
      dsimp only
      have old : ∀ x ∈ (expire a now { s with out := [] }).known, x.fact = k.fact → x.value = k.value →
          lastTold k.fact log = some k.value := by
        intro x hx fact value
        rw [← fact, ← value]
        exact heeds x (List.mem_filter.mp hx).1 (by rw [fact]; exact supplied)
      dsimp only [u] at hk
      unfold absorb at hk
      dsimp only at hk
      cases value with
      | some v =>
        obtain ⟨turn, told⟩ := (onTold_known find how v (expire a now { s with out := [] })).1
        rw [told] at hk
        rcases learn_mem hk with rfl | hk
        · simp [name]
        · rw [ite_eq_right (by simpa [name] using Ne.symm hk.2)]
          exact old k hk.1 rfl rfl
      | none =>
        unfold onTold at hk
        rw [find] at hk
        dsimp only at hk
        rw [how] at hk
        dsimp only at hk
        rw [(onMoved_same f _ _ _).known] at hk
        have other := (forget_mem hk).2
        rw [ite_eq_right (by rw [name] at other; simpa using Ne.symm (by simpa using other))]
        exact old k (forget_mem hk).1 rfl rfl
    · have out : u.out = [] := by
        dsimp only [u]
        unfold absorb
        dsimp only
        cases value with
        | some v => rw [(onTold_known find how v _).2]; rfl
        | none => unfold onTold; rw [find]; dsimp only; rw [how]; exact (onMoved_same f _ _ _).out
      rw [during_first out]; exact past
  · refine changes_mid ok (.trans took.2 later) ⟨ready, fun k hk supplied => ?_, ?_⟩
    · rw [lastTold_snoc]
      have old := heeds k (List.mem_filter.mp hk).1 supplied
      split
      · rename_i name value event
        cases event
        rw [ite_eq_right]
        · exact old
        · intro same
          refine news ⟨name, value, rfl, ?_⟩
          rw [eq_of_beq same]; exact supplied
      · exact old
    · rw [during_first rfl]; exact past

theorem between (ok : Checked a) (events : List (Time × Event)) :
    Between a (play a events).2 (play a events).1 := by
  have go : ∀ (events : List (Time × Event)) (sofar : State × List Entry),
      Between a sofar.2 sofar.1 →
      Between a (events.foldl (playOne a) sofar).2 (events.foldl (playOne a) sofar).1 := by
    intro events
    induction events with
    | nil => exact fun _ h => h
    | cons x rest ih => exact fun sofar h => ih _ (step_between ok h)
  exact go events ({}, []) ⟨holds ok [], .inr (by simp [Heeds]), .nil⟩

/-- **Nothing outdated is used.** Everything that application code receives still counts at that moment. The
application hasn't said otherwise about it, or about anything it was made from. What was looked up or noted
for other values isn't used for these. -/
theorem up_to_date (ok : Checked a) {events : List (Time × Event)} {before : List Entry}
    {fact : String} {inputs : List Input} (h : Started a events before fact inputs) :
    ∀ i ∈ inputs, Current a before i.fact i.value := by
  obtain ⟨id, h⟩ := h
  exact (between ok events).past _ _ h

/-- **The application has the last word.** For a fact that the application supplies, application code receives
exactly the last value that the application gave, or nothing at all once it has taken that back. Nothing that
the user or the model says can bring back what was there before. -/
theorem last_word (ok : Checked a) {events : List (Time × Event)} {before : List Entry}
    {fact : String} {inputs : List Input} (h : Started a events before fact inputs) {i : Input}
    (hi : i ∈ inputs) (supplied : a.Supplies i.fact) : lastTold i.fact before = some i.value := by
  cases up_to_date ok h i hi with
  | intro inputs source last now same still => exact last supplied

/-! ## 7. The agent never talks over the user -/

/-- If `H` is true now and no event that is `ok` can change that, `Q` is true of every effect from now on. -/
theorem play_since {H : State → Prop} {Q : Effect → Prop} {ok : Event → Prop}
    (keep : ∀ now e s, ok e → H s → H (step a now e s) ∧ ∀ x ∈ (step a now e s).out, Q x) :
    ∀ (later : List (Time × Event)) (sofar : State × List Entry), H sofar.1 → (∀ x ∈ later, ok x.2) →
      ∃ since, (later.foldl (playOne a) sofar).2 = sofar.2 ++ since ∧ ∀ x, .did x ∈ since → Q x := by
  intro later
  induction later with
  | nil => exact fun sofar _ _ => ⟨[], by simp⟩
  | cons x rest ih =>
    intro sofar h more
    obtain ⟨still, good⟩ := keep x.1 x.2 sofar.1 (more x (by simp)) h
    obtain ⟨since, same, rest_⟩ := ih (playOne a sofar x) still fun y hy => more y (by simp [hy])
    refine ⟨.took x.2 :: (step a x.1 x.2 sofar.1).out.map .did ++ since, ?_, ?_⟩
    · rw [List.foldl_cons, same]; simp [playOne]
    · intro y mem
      rcases List.mem_append.mp mem with mem | mem
      · exact good y (by simpa using mem)
      · exact rest_ y mem

/-- The same from the event `e` on, if `H` is true after it. -/
theorem play_from {H : State → Prop} {Q : Effect → Prop} {ok : Event → Prop} {now : Time} {e : Event}
    (start : ∀ s, H (step a now e s) ∧ ∀ x ∈ (step a now e s).out, Q x)
    (keep : ∀ now e s, ok e → H s → H (step a now e s) ∧ ∀ x ∈ (step a now e s).out, Q x)
    (events later : List (Time × Event)) (more : ∀ x ∈ later, ok x.2) :
    ∃ since, (play a (events ++ (now, e) :: later)).2 = (play a events).2 ++ since
      ∧ ∀ x, .did x ∈ since → Q x := by
  unfold play
  rw [List.foldl_append, List.foldl_cons]
  generalize events.foldl (playOne a) ({}, []) = sofar
  obtain ⟨still, good⟩ := start sofar.1
  obtain ⟨since, same, rest_⟩ := play_since keep later (playOne a sofar (now, e)) still more
  refine ⟨.took e :: (step a now e sofar.1).out.map .did ++ since, ?_, ?_⟩
  · rw [same]; simp [playOne]
  · intro y mem
    rcases List.mem_append.mp mem with mem | mem
    · exact good y (by simpa using mem)
    · exact rest_ y mem

def Effect.mute (x : Effect) : Prop := ∀ id text, x ≠ .say id text

def Silent (out : List Effect) : Prop := ∀ x ∈ out, x.mute

theorem silent_snoc {out : List Effect} {x : Effect} (h : Silent out) (mute : x.mute) :
    Silent (out ++ [x]) := by
  intro y hy
  rcases List.mem_append.mp hy with hy | hy
  · exact h y hy
  · rw [List.mem_singleton.mp hy]; exact mute

/-- Once the user is talking or has left, no change says anything. Only an event that ends their turn ends
this. -/
theorem change_silent {e : Event} {n : Nat} {s t : State} (c : Change a e n s t)
    (h : s.hushed = true → Silent s.out) :
    (t.hushed = true → Silent t.out) ∧ (e.ends = false → s.hushed = true → t.hushed = true) := by
  have quiet : ∀ x : Effect, x.mute → s.hushed = true → Silent (s.out ++ [x]) :=
    fun x mute p => silent_snoc (h p) mute
  cases c with
  | other same =>
    have : t.hushed = s.hushed := by unfold State.hushed; rw [same.person, same.gone]
    rw [this, same.out]; exact ⟨h, fun _ p => p⟩
  | signal _ x minor => exact ⟨quiet x (by rintro _ _ rfl; cases minor), fun _ p => p⟩
  | handoff => exact ⟨quiet _ (by simp [Effect.mute]), fun _ p => p⟩
  | left _ limit first => exact ⟨fun _ => by simp [Silent, first], fun _ _ => by simp [State.hushed]⟩
  | person _ b first last =>
    cases b with
    | true => exact ⟨fun _ x hx id text same => first rfl id text (same ▸ hx), fun _ _ => rfl⟩
    | false =>
      exact ⟨fun p => h (by simp [State.hushed] at p ⊢; simp [p]), fun more _ => absurd (last rfl) (by simp [more])⟩
  | say _ x silent ours id =>
    exact ⟨fun p => (by rw [show s.hushed = true from p] at silent; cases silent), fun _ p => p⟩
  | voice _ id text silent =>
    exact ⟨fun p => (by rw [show s.hushed = true from p] at silent; cases silent), fun _ p => p⟩
  | launch => exact ⟨quiet _ (by simp [Effect.mute]), fun _ p => p⟩
  | think => exact ⟨quiet _ (by simp [Effect.mute]), fun _ p => p⟩
  | lookOut => exact ⟨quiet _ (by simp [Effect.mute]), fun _ p => p⟩
  | _ => exact ⟨h, fun _ p => p⟩

theorem changes_silent {e : Event} {n : Nat} {s t : State} (cs : Changes a e n s t)
    (h : s.hushed = true → Silent s.out) :
    (t.hushed = true → Silent t.out) ∧ (e.ends = false → s.hushed = true → t.hushed = true) := by
  induction cs with
  | refl => exact ⟨h, fun _ p => p⟩
  | tail _ c ih =>
    have := change_silent c (ih h).1
    exact ⟨this.1, fun more p => this.2 more ((ih h).2 more p)⟩

/-- The user is talking or has left, or the conversation is over. -/
def Hush (s : State) : Prop := s.hushed = true ∨ s.over = true

theorem over_quiet {now : Time} {e : Event} {s : State} (over : s.over = true) (Q : Effect → Prop) :
    (step a now e s).over = true ∧ ∀ x ∈ (step a now e s).out, Q x := by
  obtain ⟨still, out⟩ := step_over (a := a) (now := now) (e := e) over
  exact ⟨still, by simp [out]⟩

theorem step_hush {now : Time} {e : Event} {s : State} (more : e.ends = false) (h : Hush s) :
    Hush (step a now e s) ∧ Silent (step a now e s).out := by
  by_cases over : s.over = true
  · exact ⟨.inr (over_quiet over Effect.mute).1, (over_quiet over Effect.mute).2⟩
  · have hushed := h.resolve_right over
    obtain ⟨n, _, cs⟩ := step_changes a now e s
    have := changes_silent cs (by simp [Silent])
    have hushed := this.2 more hushed
    exact ⟨.inl hushed, this.1 hushed⟩

theorem step_speaking {now : Time} {s : State} :
    Hush (step a now .speaking s) ∧ Silent (step a now .speaking s).out := by
  by_cases over : s.over = true
  · exact ⟨.inr (over_quiet over Effect.mute).1, (over_quiet over Effect.mute).2⟩
  · have start : (absorb a now .speaking (expire a now { s with out := [] })).hushed = true := by
      unfold absorb State.hushed
      dsimp only
      repeat' split
      all_goals simp_all
    obtain ⟨_, _, took⟩ := absorb_changes (a := a) (now := now) .speaking
      (expire a now { s with out := [] }) rfl
    have := changes_silent (step_after (a := a) (now := now) (e := .speaking) over)
      (changes_silent took (by simp [Silent, expire])).1
    have hushed := this.2 rfl start
    exact ⟨.inl hushed, this.1 hushed⟩

/-- **The agent never talks over the user.** From the moment the user starts to speak until they've finished
or pressed a button, nothing is said, not even a filler, whatever else happens in the meantime. -/
theorem never_talks_over (events later : List (Time × Event)) (now : Time)
    (more : ∀ x ∈ later, x.2.ends = false) :
    ∃ since, (play a (events ++ (now, .speaking) :: later)).2 = (play a events).2 ++ since
      ∧ ∀ id text, .did (.say id text) ∉ since := by
  obtain ⟨since, same, mute⟩ := play_from (H := Hush) (Q := Effect.mute) (ok := fun e => e.ends = false)
    (fun _ => step_speaking) (fun _ _ _ => step_hush) events later more
  exact ⟨since, same, fun id text mem => mute _ mem id text rfl⟩

/-! ## 8. After the user has left -/

/-- Once the user has left, no change needs them to be there, and they don't come back. -/
theorem change_unseen {e : Event} {n : Nat} {s t : State} (c : Change a e n s t)
    (h : s.gone.isSome = true → ∀ x ∈ s.out, x.unseen a = true) :
    (t.gone.isSome = true → ∀ x ∈ t.out, x.unseen a = true) ∧ (s.gone.isSome = true → t.gone.isSome = true) := by
  have more : ∀ x : Effect, x.unseen a = true → s.gone.isSome = true →
      ∀ y ∈ s.out ++ [x], y.unseen a = true := by
    intro x unseen p y hy
    rcases List.mem_append.mp hy with hy | hy
    · exact h p y hy
    · rw [List.mem_singleton.mp hy]; exact unseen
  have near : s.hushed = false → s.gone.isSome = true → False := by
    intro silent p; simp [State.hushed, p] at silent
  cases c with
  | other same => rw [same.gone, same.out]; exact ⟨h, fun p => p⟩
  | signal _ x minor => exact ⟨more x (by cases x <;> simp_all [Effect.minor, Effect.unseen]), fun p => p⟩
  | handoff _ reason there => exact ⟨fun p => (by rw [show s.gone.isSome = true from p] at there; cases there), fun p => p⟩
  | left _ limit first => exact ⟨fun _ => by simp [first], fun _ => rfl⟩
  | say _ x silent => exact ⟨fun p => (near silent p).elim, fun p => p⟩
  | voice _ id text silent => exact ⟨fun p => (near silent p).elim, fun p => p⟩
  | launch _ f r known read find id name new met own real acts looks stays =>
    refine ⟨fun p => more _ ?_ p, fun p => p⟩
    simp [Effect.unseen, Agent.isAway, find, stays p]
  | think => exact ⟨more _ rfl, fun p => p⟩
  | lookOut => exact ⟨more _ rfl, fun p => p⟩
  | _ => exact ⟨h, fun p => p⟩

theorem changes_unseen {e : Event} {n : Nat} {s t : State} (cs : Changes a e n s t)
    (h : s.gone.isSome = true → ∀ x ∈ s.out, x.unseen a = true) :
    (t.gone.isSome = true → ∀ x ∈ t.out, x.unseen a = true) ∧ (s.gone.isSome = true → t.gone.isSome = true) := by
  induction cs with
  | refl => exact ⟨h, fun p => p⟩
  | tail _ c ih =>
    have := change_unseen c (ih h).1
    exact ⟨this.1, fun p => this.2 ((ih h).2 p)⟩

/-- The user has left, or the conversation is over. -/
def Alone (s : State) : Prop := s.gone.isSome = true ∨ s.over = true

theorem step_alone {now : Time} {e : Event} {s : State} (h : Alone s) :
    Alone (step a now e s) ∧ ∀ x ∈ (step a now e s).out, x.unseen a = true := by
  by_cases over : s.over = true
  · have := over_quiet (a := a) (now := now) (e := e) over fun x => x.unseen a = true
    exact ⟨.inr this.1, this.2⟩
  · obtain ⟨n, _, cs⟩ := step_changes a now e s
    have := changes_unseen cs (by simp)
    have gone := this.2 (h.resolve_right over)
    exact ⟨.inl gone, this.1 gone⟩

theorem step_gone {now : Time} {atOnce : Bool} {s : State} :
    Alone (step a now (.gone atOnce) s) ∧ ∀ x ∈ (step a now (.gone atOnce) s).out, x.unseen a = true := by
  by_cases over : s.over = true
  · have := over_quiet (a := a) (now := now) (e := .gone atOnce) over fun x => x.unseen a = true
    exact ⟨.inr this.1, this.2⟩
  · have start : (absorb a now (.gone atOnce) (expire a now { s with out := [] })).gone.isSome = true := by
      have left : ∀ limit v, (depart limit v).gone.isSome = true := by
        intro limit v; unfold depart; dsimp only; split <;> rfl
      unfold absorb
      dsimp only
      repeat' split
      · exact left _ _
      · exact left _ _
      · rename_i there; exact Option.isSome_iff_ne_none.mpr (by simpa using there)
    obtain ⟨_, _, took⟩ := absorb_changes (a := a) (now := now) (.gone atOnce)
      (expire a now { s with out := [] }) rfl
    have := changes_unseen (step_after (a := a) (now := now) (e := .gone atOnce) over)
      (changes_unseen took (by simp [expire])).1
    have gone := this.2 start
    exact ⟨.inl gone, this.1 gone⟩

/-- **Once the user has left, nothing more is said.** The engine may still work on what they said before. But
from the moment they leave, no words are said, the conversation isn't handed over, and no act that would take
the user somewhere else is started, whatever else happens. -/
theorem nobody_there (events later : List (Time × Event)) (now : Time) (atOnce : Bool) :
    ∃ since, (play a (events ++ (now, .gone atOnce) :: later)).2 = (play a events).2 ++ since
      ∧ (∀ id text, .did (.say id text) ∉ since) ∧ (∀ reason, .did (.handoff reason) ∉ since)
      ∧ ∀ id fact inputs, .did (.run id fact inputs) ∈ since → a.isAway fact = false := by
  obtain ⟨since, same, unseen⟩ := play_from (H := Alone) (Q := fun x => x.unseen a = true) (ok := fun _ => True)
    (fun _ => step_gone) (fun _ _ _ _ => step_alone) events later (fun _ _ => trivial)
  refine ⟨since, same, fun id text mem => ?_, fun reason mem => ?_, fun id fact inputs mem => ?_⟩
  · simpa [Effect.unseen] using unseen _ mem
  · simpa [Effect.unseen] using unseen _ mem
  · simpa [Effect.unseen] using unseen _ mem

end Decorum
