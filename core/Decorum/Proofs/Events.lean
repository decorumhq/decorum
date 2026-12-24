import Decorum.Proofs.Steps

/-!
# A step is a series of changes, continued

What the model writes, what comes in from outside, and time.
-/

namespace Decorum

variable {a : Agent} {now : Time} {e : Event}

/-! ## The model's words and notes -/

theorem forget_changes (facts : List String) (s : State) :
    Changes a e 0 s { s with known := forget s.known facts } :=
  .one (.forget s _)

theorem want_changes (shown : List String) (new sure : Bool) (w : String) (s : State) :
    Changes a e 0 s (want a shown new sure w s) := by
  unfold want
  split
  · exact refuse_changes _ s
  · rename_i f _
    split
    · exact .refl s
    · split
      · unfold urge
        split
        · split
          · refine .one (.runs s _ s.failures ?_ (fun x h => .inl ⟨x, h, rfl, rfl⟩) ?_
              (fun x h broke => .inl ⟨x, h, rfl, broke⟩))
            · intro x h
              obtain ⟨y, hy, rfl⟩ := List.mem_map.mp h
              refine ⟨y, hy, ?_⟩
              split <;> exact ⟨rfl, rfl, rfl⟩
            · intro x h ha hl _
              refine .inl ⟨_, List.mem_map.mpr ⟨x, h, rfl⟩, ?_⟩
              split <;> exact ⟨rfl, rfl, ha, hl⟩
          · exact refuse_changes _ s
        · exact .then_ (.same {}) (retry_changes _ _)
      · split
        · exact .refl s
        · split
          · exact .refl s
          · split
            · exact doubt_changes w s
            · split
              · exact refuse_changes _ s
              · split
                · exact refuse_changes _ s
                · exact .then_ (.then_ (forget_changes [w] s) (.same {})) (retry_changes _ _)

theorem want_same (shown : List String) (new sure : Bool) (w : String) (s : State) :
    (want a shown new sure w s).thought = s.thought := by
  unfold want
  split
  · rfl
  · split
    · rfl
    · split
      · unfold urge retry refuse
        dsimp only
        repeat' split
        all_goals rfl
      · repeat' split
        all_goals rfl

theorem wish_changes (t : Thought) (new : Bool) (w : String) (s : State) :
    Changes a e 0 s (wish a t new w s) := by
  unfold wish
  split
  · exact want_changes t.wants _ _ w s
  · split
    · exact .refl s
    · split
      · exact .same {}
      · exact refuse_changes _ s

theorem wish_same (t : Thought) (new : Bool) (w : String) (s : State) :
    (wish a t new w s).thought = s.thought := by
  unfold wish
  split
  · exact want_same t.wants _ _ w s
  · split
    · rfl
    · split <;> rfl

theorem hold_same (new : Bool) (back : List Input) (s : State) : Same s (hold new back s) := by
  unfold hold
  repeat' split
  all_goals exact {}

theorem seek_same (asked : List String) (s : State) : Same s (seek a asked s) := by
  unfold seek
  split
  all_goals exact {}

theorem dispute_same (without : List Omission) (asked : List String) (s : State) :
    Same s (dispute a without asked s) := by
  unfold dispute
  exact {}

theorem part_same (notes : Notes) (new asked : Bool) (s : State) : Same s (part a notes new asked s) := by
  unfold part refuse
  repeat' split
  all_goals exact {}

/-- Marking runs as `past` changes nothing else about them. -/
theorem passOn_changes (wants : List String) (s : State) :
    Changes a e 0 s (passOn wants s) ∧ (passOn wants s).thought = s.thought := by
  unfold passOn
  split
  · exact ⟨.refl s, rfl⟩
  · refine ⟨.one (.runs s _ s.failures ?_ (fun x h => .inl ⟨x, h, rfl, rfl⟩) ?_
      (fun x h broke => .inl ⟨x, h, rfl, broke⟩)), rfl⟩
    · intro x h
      obtain ⟨y, hy, rfl⟩ := List.mem_map.mp h
      refine ⟨y, hy, ?_⟩
      split <;> exact ⟨rfl, rfl, rfl⟩
    · intro x h ha hl _
      refine .inl ⟨_, List.mem_map.mpr ⟨x, h, rfl⟩, ?_⟩
      split <;> exact ⟨rfl, rfl, ha, hl⟩

theorem waiveOne_changes (x : Omission) (s : State) :
    Changes a e 0 s (waiveOne s x) ∧ (waiveOne s x).thought = s.thought := by
  unfold waiveOne
  dsimp only
  split
  · exact ⟨.then_ (.one (.retire s _)) (.same {}), rfl⟩
  · exact ⟨.same {}, rfl⟩

theorem waive_changes (without : List Omission) (s : State) :
    Changes a e 0 s (waive a without s) ∧ (waive a without s).thought = s.thought :=
  foldl_changes waiveOne _ (t := s.thought)
    (fun x _ v same => ⟨(waiveOne_changes x v).1, (waiveOne_changes (a := a) (e := e) x v).2.trans same⟩) s rfl

theorem takeNotes_changes (seen : Thought) (notes : Notes) (s : State) {t : Thought}
    (thought : s.thought = some t) (handed : t.notes = some notes) :
    Changes a e 0 s (takeNotes a now seen notes s) := by
  have sub : ∀ n ∈ (if s.gone.isSome = true then notes.last else notes).all, n ∈ notes.all := by
    intro n hn
    split at hn
    · exact List.mem_append.mpr (.inl (by simpa [Notes.last, Notes.all] using hn))
    · exact hn
  unfold takeNotes
  dsimp only
  generalize (if s.gone.isSome = true then notes.last else notes) = kept at sub ⊢
  generalize (if seen.muted = true then [] else kept.asked) = asked
  generalize start : (if s.agreed.isNone = true then _ else honour a now _) = u
  have first : Changes a e 0 s u ∧ u.thought = some t := by
    subst start
    split
    · exact ⟨.same {}, thought⟩
    · exact ⟨.then_ (.same {}) (honour_changes _), (honour_same _).trans thought⟩
  clear start
  have waived := waive_changes (a := a) (e := e) kept.without u
  have first := And.intro (Changes.then_ first.1 waived.1) (waived.2.trans first.2)
  generalize waive a kept.without u = u at first ⊢
  have facts := takeAll_changes (a := a) (now := now) (e := e) kept.facts asked u
    fun n hn => ⟨t, notes, first.2, handed, sub n (List.mem_append.mpr (.inl hn))⟩
  have wants := fun all : List String => foldl_changes (a := a) (e := e) (fun v w => wish a seen s.unread w v) all
    (t := some t) (fun w _ v same => ⟨wish_changes seen _ w v, (wish_same seen _ w v).trans same⟩)
    _ (facts.2.trans first.2)
  have passed := fun all : List String => passOn_changes (a := a) (e := e) kept.want
    (all.foldl (fun v w => wish a seen s.unread w v) (takeAll a now kept.facts asked u))
  have supposed := fun all => foldl_changes (a := a) (e := e) (suppose a now) kept.suppose
    (t := some t) (fun x hx v same => ⟨suppose_changes x v fun n hn => ⟨t, notes, same, handed,
        sub n (List.mem_append.mpr (.inr (List.mem_flatMap.mpr ⟨x, hx, hn⟩)))⟩,
      (suppose_same x v).trans same⟩) _ ((passed all).2.trans (wants all).2)
  have taken := fun all new back => Changes.then_ first.1 (.then_ facts.1 (.then_ (wants all).1
    (.then_ (passed all).1 (.then_ (supposed all).1 (.same (hold_same new back _))))))
  generalize inner : dispute a kept.without asked _ = w
  have noted : Changes a e 0 s w := by
    subst inner
    exact .then_ (taken _ _ _) (.then_ (.same (seek_same asked _)) (.same (dispute_same kept.without asked _)))
  clear inner
  generalize made : part a kept s.unread seen.parting _ = v
  have parted : Changes a e 0 s v := by
    subst made
    exact .then_ noted (.then_ (.same {}) (.same (part_same kept _ _ _)))
  clear made
  split
  · exact .then_ parted (handOff_changes _ _)
  · repeat' split
    all_goals first | exact .then_ parted (.same {}) | exact parted

theorem endThought_changes (t : Thought) (s : State) : Changes a e 0 s (endThought t s) := by
  unfold endThought
  refine .then_ (.one (.unthink s)) ?_
  generalize List.map _ s.asides = asides
  dsimp only
  generalize s.admitted ++ _ = admitted
  split
  · exact .then_ (.one (.signal _ (.close t.id) rfl)) (.same {})
  · exact .same {}

theorem wrapUp_changes (t : Thought) (s : State) : Changes a e 0 s (wrapUp a t s) := by
  unfold wrapUp
  dsimp only
  refine .then_ (endThought_changes t s) ?_
  repeat' split
  all_goals exact .same {}

/-- Everything that `grant` can do with a yes. -/
theorem grant_cases (trust : Trust) (q : Question) (s : State) :
    Same { s with question := none } (grant a now trust q s) ∨
    ∃ k : Known, k.fact = q.fact ∧ k.inputs = q.inputs ∧ k.trust = trust ∧ k.firm = false ∧
      Same { s with question := none, known := learn s.known k } (grant a now trust q s) := by
  unfold grant
  dsimp only
  split
  · exact .inl {}
  · rename_i f found
    split
    · exact .inr ⟨_, (Agent.find_mem found).2, rfl, rfl, rfl, {}⟩
    · exact .inl {}

theorem judge_changes (t : Thought) (q : Question) (s : State) (thought : s.thought = some t)
    (question : t.question = some q) (sure : t.guess = none) :
    Changes a e 0 s
      { judge a now q (t.reading.getD .other) s with
        thought := some { t with question := none } } := by
  have calm : ∀ u : State, Same { s with question := none } u → Changes a e 0 s
      { u with thought := some { t with question := none } } := by
    intro u h
    refine .then_ (.one (.unask s)) ?_
    refine .then_ (.one (.mind _ t { t with question := .none } thought rfl (.inr rfl) rfl
      (.inl rfl) (.inl ⟨rfl, rfl⟩))) ?_
    exact .same ⟨h.known, h.runs, h.failures, h.talk, h.question, rfl, h.person, h.gone, h.lookouts, h.nextId, h.out⟩
  unfold judge
  split
  · rename_i yes
    have yes : t.reading = some .yes := by
      cases r : t.reading with
      | none => simp [r] at yes
      | some r' => simpa [r] using yes
    rcases grant_cases (a := a) (now := now) .heard q s with h | ⟨k, fact, inputs, trust, soft, h⟩
    · exact calm _ h
    · refine .then_ (.one (.agreed s t q k thought question yes sure fact inputs trust soft)) ?_
      exact .same ⟨h.known, h.runs, h.failures, h.talk, h.question, rfl, h.person, h.gone, h.lookouts, h.nextId, h.out⟩
  · exact calm _ {}
  · exact calm _ {}

theorem judge_lookouts (q : Question) (reading : Reading) (s : State) :
    (judge a now q reading s).lookouts = s.lookouts := by
  unfold judge
  split
  · rcases grant_cases (a := a) (now := now) .heard q s with h | ⟨_, _, _, _, _, h⟩ <;> exact h.lookouts
  · rfl
  · rfl

/-- Muting a model call doesn't turn it into another call. -/
theorem mute_changes (mute : Thought → Bool) (s : State) :
    Changes a e 0 s
      { s with thought := s.thought.map fun r => { r with muted := r.muted || mute r } } := by
  cases thought : s.thought with
  | none => exact .same { thought := by simp [thought] }
  | some r =>
    exact .one (.mind s r { r with muted := r.muted || mute r } thought rfl (.inl rfl) rfl (.inl rfl)
      (.inl ⟨rfl, rfl⟩))

theorem untold_changes (turns : List Nat) (s : State) : Changes a e 0 s (untold turns s) := by
  unfold untold
  dsimp only
  generalize List.map _ s.asides = asides
  generalize List.filter _ s.admitted = admitted
  refine .then_ (t := { s with asides := asides, admitted := admitted }) (.same {}) ?_
  cases thought : s.thought with
  | none => exact .same {}
  | some r => exact .one (.mind _ r _ rfl rfl (.inl rfl) rfl (.inl rfl) (.inl ⟨rfl, rfl⟩))

theorem withdraw_changes (s : State) : Changes a e 0 s (withdraw s) := by
  refine .then_ ?_ (untold_changes _ _)
  refine .then_ (.one (.talk s (s.talk.filter fun t => t.hearing != .saying)
    (fun t h _ => .inr (List.mem_filter.mp h).1) fun t h _ => .inl (List.mem_filter.mp h).1)) ?_
  refine .then_ (mute_changes (fun r =>
    (s.talk.filter fun t => t.hearing == .saying).any fun t => t.isOf r.id) _) ?_
  exact .then_ (.one (.signal _ .hush rfl)) (.same {})

theorem alert_changes (s : State) : Changes a e 0 s (alert s) := by
  unfold alert
  dsimp only
  refine .then_ (dropThought_changes s) ?_
  split
  · exact .then_ (withdraw_changes _) (.then_ (.one (.unask _)) (.same {}))
  · exact .then_ (.one (.unask _)) (.same {})

theorem proceed_changes (s : State) : Changes a e 0 s (proceed a now s) := by
  unfold proceed
  split
  · exact .refl s
  rename_i t thought
  split
  · exact alert_changes s
  split
  · exact .refl s
  rename_i free
  have sure : t.guess = none := by
    simp only [Thought.held, Bool.or_eq_true, not_or, Bool.not_eq_true, Option.isSome_eq_false_iff,
      Option.isNone_iff_eq_none] at free
    exact free.1.1
  dsimp only
  generalize (t.muted || t.reading == some .yes) = muted
  -- First the reading of the reply, and then the rest of the model call.
  have judged : Changes a e 0 s
      { (t.question.map fun q => judge a now q (t.reading.getD .other) s).getD s with
        thought := some { t with question := none } } := by
    cases question : t.question with
    | none => exact .one (.mind s t { t with question := none } thought rfl (.inr rfl) rfl
        (.inl rfl) (.inl ⟨rfl, rfl⟩))
    | some q => exact judge_changes t q s thought question sure
  refine .then_ judged ?_
  have calm : watching ((t.question.map fun q => judge a now q (t.reading.getD .other) s).getD s)
      = false := by
    have none_ : watching s = false := by
      simp only [Bool.or_eq_true, not_or, Bool.not_eq_true] at free; exact free.2
    cases t.question with
    | none => exact none_
    | some q => simpa [watching, judge_lookouts] using none_
  generalize (t.question.map fun q => judge a now q (t.reading.getD .other) s).getD s = v at calm ⊢
  refine .then_ (.one (.mind _ { t with question := none }
    { t with question := none, words := "", muted := muted } rfl rfl
    (.inr rfl) rfl (.inl rfl) (.inl ⟨rfl, rfl⟩))) ?_
  dsimp only
  have voiced : ∀ w : State, watching w = false → Changes a e 0 w (if muted = true then w else voice t.id t.words w)
      ∧ (if muted = true then w else voice t.id t.words w).thought = w.thought := by
    intro w heeded
    split
    · exact ⟨.refl w, rfl⟩
    · exact ⟨voice_changes t.id t.words w heeded, voice_same t.id t.words w⟩
  refine .then_ (voiced { v with thought := some { t with question := none, words := "", muted := muted } }
    calm).1 ?_
  let next : Thought := { t with question := none, words := "", muted := muted }
  have thinking := (voiced { v with thought := some next } calm).2
  dsimp only at thinking
  generalize (if muted = true then _ else _ : State) = w at thinking ⊢
  -- Then its note, which is removed after that.
  have noted : Changes a e 0 w
      ((t.notes.map fun notes => takeNotes a now next notes w).getD w) := by
    cases handed : t.notes with
    | none => exact .refl w
    | some notes => exact takeNotes_changes next notes w thinking handed
  refine .then_ noted ?_
  generalize ((t.notes.map fun notes => takeNotes a now next notes w).getD w) = u
  have cleared : Changes a e 0 u
      { u with thought := u.thought.map fun t => { t with notes := none } } := by
    cases thought : u.thought with
    | none => exact .same { thought := by simp [thought] }
    | some x =>
      exact .one (.mind u x { x with notes := none } thought rfl (.inl rfl) rfl (.inr (.inl rfl))
        (.inl ⟨rfl, rfl⟩))
  refine .then_ cleared ?_
  split
  · exact wrapUp_changes _ _
  · exact .refl _

theorem onSpoke_changes (call : Nat) (text : String) (s : State) :
    Changes a e 0 s (onSpoke call text s) := by
  unfold onSpoke
  split
  · exact .refl s
  rename_i t thought
  split
  · exact .refl s
  split
  · exact .one (.mind s t { t with words := t.words ++ text } thought rfl (.inl rfl) rfl
      (.inl rfl) (.inl ⟨rfl, rfl⟩))
  · rename_i free
    exact voice_changes t.id text s (by
      simp only [Bool.or_eq_true, not_or, Bool.not_eq_true] at free; exact free.2)

/-- The most yeses that an event can contain. -/
def Event.yeses (e : Event) : Nat := if e.isYes then 1 else 0

theorem onRead_changes (call : Nat) (reading : Reading) (s : State) (first : s.out = []) :
    ∃ n, n ≤ (Event.read call reading).yeses ∧
      Changes a (.read call reading) n s (onRead a now call reading s) := by
  unfold onRead
  split
  · exact ⟨0, Nat.zero_le _, .refl s⟩
  rename_i t thought
  split
  · exact ⟨0, Nat.zero_le _, .refl s⟩
  · rename_i other
    simp only [Bool.or_eq_true, not_or, bne_iff_ne, ne_eq, Decidable.not_not,
      Option.not_isSome_iff_eq_none] at other
    obtain ⟨⟨same, _⟩, unread⟩ := other
    subst same
    exact ⟨_, Nat.le_refl _, .then_ (.one (.read s t reading thought first rfl unread))
      (proceed_changes _)⟩

theorem onNoted_changes (call : Nat) (notes : Notes) (s : State) :
    Changes a (.noted call notes) 0 s (onNoted a now call notes s) := by
  unfold onNoted
  split
  · exact .refl s
  rename_i t thought
  split
  · exact .refl s
  · rename_i other
    simp only [Bool.or_eq_true, not_or, bne_iff_ne, ne_eq, Decidable.not_not] at other
    exact .then_ (.one (.mind s t { t with noted := true, notes := some notes, asked := notes.asked }
      thought rfl (.inl rfl) rfl (.inr (.inr ⟨notes, rfl, by rw [other.1]⟩)) (.inl ⟨rfl, rfl⟩)))
      (proceed_changes _)

theorem onThought_changes (call : Nat) (s : State) :
    Changes a e 0 s (onThought a now call s) := by
  unfold onThought
  split
  · exact .refl s
  rename_i t thought
  split
  · exact .refl s
  · exact .then_ (.one (.mind s t { t with finished := true } thought rfl (.inl rfl) rfl
      (.inl rfl) (.inl ⟨rfl, rfl⟩)))
      (proceed_changes _)

/-- The question whose reply is read is the one that is open. -/
theorem answered_open {s : State} {q : Question} (h : answered a s = some q) :
    s.question = some q ∧ a.wantsButton q.fact = false ∧ q.replied s = true := by
  unfold answered at h
  cases found : s.question with
  | none => simp [found] at h
  | some p =>
    simp only [found, Option.bind_some] at h
    split at h
    · cases h
      rename_i open_
      simp only [Bool.and_eq_true, Bool.not_eq_true'] at open_
      exact ⟨rfl, open_.2, open_.1.1⟩
    · cases h

/-- The model may be called with a different state `w` than the one that the engine continues with. The open
question has to be the same, and the only words of the user that are in `w` alone have to be the guess. -/
theorem think_from {v w t : State} (guess : Option String) (draft : String)
    (known : w.known = v.known) (runs : w.runs = v.runs) (failures : w.failures = v.failures)
    (person : w.person = v.person) (gone : w.gone = v.gone) (lookouts : w.lookouts = v.lookouts) (out : w.out = v.out) (more : v.nextId ≤ w.nextId)
    (question : ∀ q, w.question = some q → v.question = some q)
    (talk : ∀ u ∈ w.talk, u ∈ v.talk ∨ (guess.isSome = true ∧ u.text = draft))
    (same : Same { think a now guess draft w with talk := v.talk, question := v.question } t) :
    Changes a e 0 v t := by
  refine .then_ ?_ (.same same)
  unfold think
  dsimp only
  refine .then_ (.one (.number _ (w.nextId + 1) (Nat.le_succ_of_le more))) (.then_ (.one (.think _
    { id := w.nextId, since := now, guess := guess, draft := draft, question := answered a w
      muted := mends a (shelve a w), mending := mends a (shelve a w)
      shown := missing a (shelve a w), wants := (shelve a w).wants, due := w.due
      parting := w.refused.contains tooEarly, vital := untaken a w
      asides := (w.asides.filter fun x => !x.told w).map fun x => x.text
      failed := untoldFailures a (shelve a w) } (brief a (shelve a w))
    ((answered a w).map fun q => q.exchange a w) rfl rfl ?_ (Nat.lt_succ_self _))) ?_)
  · intro q h
    dsimp only at h
    obtain ⟨here, spoken, replied⟩ := answered_open h
    refine ⟨spoken, question q here, (w.talk.filter fun t => t.answers q.turn).map fun t => t.text,
      ?_, by rw [h]; rfl, ?_⟩
    · obtain ⟨u, hu, yes⟩ := List.any_eq_true.mp replied
      exact List.ne_nil_of_mem (List.mem_map.mpr ⟨u, List.mem_filter.mpr ⟨hu, yes⟩, rfl⟩)
    · intro part hp
      obtain ⟨u, hu, rfl⟩ := List.mem_map.mp hp
      obtain ⟨hu, yes⟩ := List.mem_filter.mp hu
      rcases talk u hu with hu | guessed
      · exact .inl ⟨u, hu, yes, rfl⟩
      · exact .inr guessed
  · refine .same ?_
    exact { known := known, runs := runs, failures := failures, person := person, gone := gone, lookouts := lookouts
            out := by rw [out] }

theorem think_changes (guess : Option String) (draft : String) (s : State) :
    Changes a e 0 s (think a now guess draft s) :=
  think_from (w := s) guess draft rfl rfl rfl rfl rfl rfl rfl (Nat.le_refl _)
    (fun _ h => h) (fun _ h => .inl h) {}

/-! ## Taking events in -/

theorem hear_changes (text plain : String) (seen : Option Nat) (s : State)
    (real : plain.isEmpty = false → s.out = [] ∧ e = .said text plain seen) :
    Changes a e 0 s (hear text plain seen s) := by
  unfold hear
  refine .then_ (.one (.number s (s.nextId + 1) (Nat.le_succ _))) ?_
  refine .then_ (.one (.talk _ (s.talk ++
    [{ id := s.nextId, who := .person, text := text, plain := plain, seen := seen }]) ?_ ?_)) ?_
  · intro t ht saying
    rcases List.mem_append.mp ht with ht | ht
    · exact .inr ht
    · rw [List.mem_singleton.mp ht] at saying
      cases saying
  · intro t ht _
    rcases List.mem_append.mp ht with ht | ht
    · exact .inl ht
    · rw [List.mem_singleton.mp ht]
      exact .inr (.inr ⟨rfl, Nat.lt_succ_self _, real⟩)
  · cases question : s.question with
    | none => exact .same { question := by simp }
    | some q =>
      rw [← question]
      cases still : decide (q.turn ≤ seen.getD q.turn) && isLast q.turn s with
      | true => exact .same { question := by simpa [question] using still }
      | false => exact .then_ (.one (.unask _)) (.same { question := by simpa [question] using still })

theorem fresh_changes (s : State) (ends : e.ends = true) :
    Changes a e 0 s (fresh a now s) := by
  unfold fresh
  exact .then_ (.one (.forget s fun k => !a.isConfirm k.fact))
    (.then_ (.one (.person _ false (by simp) fun _ => ends)) (.same {}))

theorem resume_changes (t : Option Turn) (s : State) : Changes a e 0 s (resume a now t s) := by
  unfold resume
  dsimp only
  generalize start : (if (t.map fun t => t.own).getD false = true then _ else s) = u
  have first : Changes a e 0 s u := by
    subst start
    split
    · exact .same {}
    · exact .refl s
  refine .then_ first ?_
  split
  · cases (t.map fun t => t.own).getD false && audible u with
    | true => exact .then_ (withdraw_changes u) (.same {})
    | false => exact .same {}
  · split
    · exact .same {}
    · exact .refl u

/-! ## What the agent watches for -/

theorem dropGuesses_changes (s : State) : Changes a e 0 s (dropGuesses s) := by
  unfold dropGuesses
  have go : ∀ (ids : List Lookout) (v : State), Changes a e 0 v
      { v with out := v.out ++ ids.map fun w => .forget w.id } := by
    intro ids
    induction ids with
    | nil => intro v; simp; exact .refl v
    | cons w rest ih =>
      intro v
      have := Changes.then_ (.one (.signal v (.forget w.id) rfl)) (ih _)
      simpa using this
  refine .then_ (go (s.lookouts.filter fun w => w.guess.isSome) s) (.one (.look _ _ (fun w hw found hf =>
    .inl ⟨w, (List.mem_filter.mp hw).1, rfl, hf⟩) fun w hw soon => ?_))
  cases guess : w.guess with
  | none => exact .inl ⟨w, List.mem_filter.mpr ⟨hw, by simp [guess]⟩, rfl, soon⟩
  | some _ =>
    exact .inr (.inl (List.mem_append.mpr (.inr (List.mem_map.mpr
      ⟨w, List.mem_filter.mpr ⟨hw, by simp [guess]⟩, rfl⟩))))

theorem lookOut_changes (guess : Option String) (heard s : State) :
    Changes a e 0 s (lookOut a now guess heard s) := by
  unfold lookOut
  split
  · exact .refl s
  · exact .then_ (.one (.number s (s.nextId + 1) (Nat.le_succ _))) (.one (.lookOut _ _ _ rfl rfl))

theorem watched_how {f : Fact} (h : f.watched = true) : f.how = .watch := by
  unfold Fact.watched at h
  split at h <;> simp_all

theorem calm_changes (s : State) : Changes a e 0 s (calm a now s) := by
  refine (foldl_changes (t := s.thought) _ _ (fun f mem v same => ?_) s rfl).1
  split
  · exact ⟨.refl v, same⟩
  · rename_i new
    simp only [Bool.or_eq_true, not_or, Bool.not_eq_true', Bool.not_eq_true] at new
    exact ⟨.one (.learn v _ (.unseen f mem rfl (watched_how (by simpa using new.1)) rfl rfl rfl)), same⟩

theorem sign_changes (n : Note) (s : State) (w : Lookout) (mem : w ∈ s.lookouts) (found : List Note)
    (reported : w.found = some found) (here : n ∈ found) :
    Changes a e 0 s (sign a now s n) ∧ (sign a now s n).lookouts = s.lookouts := by
  unfold sign
  split
  · exact ⟨.refl s, rfl⟩
  rename_i f find
  split
  · exact ⟨.refl s, rfl⟩
  rename_i new
  have name := (Agent.find_mem find).2
  have how : f.how = .watch := by
    simp only [Bool.or_eq_true, not_or, Bool.not_eq_true', Bool.not_eq_true] at new
    exact watched_how (by simpa using new.1)
  exact ⟨.one (.learn s _ (.sensed f (by rw [name]; exact find) how w mem found reported n here
    ⟨name.symm, rfl, .inl rfl⟩ rfl rfl)), rfl⟩

theorem allClear_changes (s : State) : Changes a e 0 s (allClear s) := by
  unfold allClear
  dsimp only
  generalize (s.thought.map _).getD false = heard
  cases heard with
  | true => exact .same {}
  | false => exact .then_ (dropThought_changes s) (.same {})

theorem heed_changes (s : State) : Changes a e 0 s (heed a now s) := by
  unfold heed
  split
  · exact .refl s
  rename_i w first
  have mem := List.mem_of_find?_eq_some first
  dsimp only
  cases reported : w.found with
  | none => have := List.find?_some first; simp [reported] at this
  | some found =>
    have go : ∀ (notes : List Note) (v : State), (∀ n ∈ notes, n ∈ found) → w ∈ v.lookouts →
        Changes a e 0 v (notes.foldl (sign a now) v) ∧ w ∈ (notes.foldl (sign a now) v).lookouts := by
      intro notes
      induction notes with
      | nil => exact fun v _ here => ⟨.refl v, here⟩
      | cons n rest ih =>
        intro v all here
        have one := sign_changes (a := a) (e := e) (now := now) n v w here found reported (all n (by simp))
        have rest := ih _ (fun x hx => all x (by simp [hx])) (by rw [one.2]; exact here)
        exact ⟨.then_ one.1 rest.1, rest.2⟩
    dsimp only [Option.getD_some]
    obtain ⟨learned, still⟩ := go found s (fun _ h => h) mem
    refine .then_ learned ?_
    have done : ∀ v : State, w ∈ v.lookouts → Changes a e 0 v
        { v with lookouts := v.lookouts.filter fun x => x.id != w.id } := by
      refine fun v here => .one (.look _ _ (fun x hx f hf => .inl ⟨x, (List.mem_filter.mp hx).1, rfl, hf⟩)
        fun x hx soon => ?_)
      by_cases same : x.id = w.id
      · exact .inr (.inr (.inr (.inl ⟨w, here, same.symm, by simp [reported]⟩)))
      · exact .inl ⟨x, List.mem_filter.mpr ⟨hx, by simpa using same⟩, rfl, soon⟩
    split
    · exact done _ still
    · split
      · exact .then_ (done _ still) (alert_changes _)
      · split
        · exact .then_ (done _ still) (allClear_changes _)
        · exact done _ still

theorem onSensed_changes (id : Nat) (found : List Note) (s : State) :
    Changes a (.sensed id found) 0 s (onSensed a now id found s) := by
  unfold onSensed
  refine .then_ (.one (.look s _ ?_ ?_)) (.then_ (heed_changes _) (proceed_changes _))
  rotate_left
  · intro w hw soon
    refine .inl ⟨_, List.mem_map.mpr ⟨w, hw, rfl⟩, ?_, ?_⟩ <;> split <;> simp_all
  intro w hw f hf
  obtain ⟨x, hx, rfl⟩ := List.mem_map.mp hw
  split at hf
  · rename_i same
    simp only [Bool.and_eq_true, beq_iff_eq] at same
    dsimp only at hf
    cases hf
    right; simp [same]
  · refine .inl ⟨x, hx, ?_, hf⟩
    split <;> rfl

theorem onNoise_changes (s : State) (ends : e.ends = true) :
    Changes a e 0 s (onNoise a now s) := by
  unfold onNoise
  dsimp only
  refine .then_ (t := if (s.thought.map fun t => t.guess.isSome).getD false = true
    then dropThought s else s) ?_ (.then_ (dropGuesses_changes _) ?_)
  · split
    · exact dropThought_changes s
    · exact .refl s
  · exact .then_ (.one (.person _ false (by simp) fun _ => ends)) (resume_changes _ _)

theorem onSaid_changes (text plain : String) (seen : Option Nat) (s : State) (first : s.out = []) :
    Changes a (.said text plain seen) 0 s (onSaid a now text plain seen s) := by
  unfold onSaid
  dsimp only
  split
  · exact onNoise_changes s rfl
  rename_i real
  have real : plain.isEmpty = false := by simpa using real
  have next : Changes a (.said text plain seen) 0 s (hear text plain seen (fresh a now s)) :=
    .then_ (fresh_changes s rfl) (hear_changes text plain seen _ fun _ => ⟨first, rfl⟩)
  refine .then_ next ?_
  have same : (hear text plain seen (fresh a now s)).thought = s.thought := rfl
  generalize hear text plain seen (fresh a now s) = v at same ⊢
  -- The user's words are already being checked, or a check starts now.
  have looked : ∃ u, u = (if v.lookouts.any fun w => w.guess == some plain then
        { v with lookouts := v.lookouts.map fun w =>
            if w.guess == some plain then { w with guess := none } else w }
      else lookOut a now none v (dropGuesses v)) ∧ Changes a (.said text plain seen) 0 v u
        ∧ u.thought = v.thought := by
    refine ⟨_, rfl, ?_, ?_⟩
    · split
      · refine .one (.look _ _ (fun w hw found hf => ?_) fun w hw soon => ?_)
        · obtain ⟨x, hx, rfl⟩ := List.mem_map.mp hw
          refine .inl ⟨x, hx, ?_, ?_⟩ <;> split at hf <;> simp_all
        · refine .inl ⟨_, List.mem_map.mpr ⟨w, hw, rfl⟩, ?_, ?_⟩ <;> split <;> simp_all
      · exact .then_ (dropGuesses_changes v) (lookOut_changes _ _ _)
    · split
      · rfl
      · unfold lookOut dropGuesses; split <;> rfl
  obtain ⟨u, is, looked, still⟩ := looked
  rw [← is]
  refine .then_ looked (.then_ ?_ (.then_ (heed_changes _) (proceed_changes _)))
  split
  · rename_i t thought
    split
    · rename_i fits
      refine .one (.mind _ t { t with guess := none } ?_ rfl (.inl rfl) rfl (.inl rfl)
        (.inr ⟨rfl, fun asked => ⟨plain, seen, real, ?_⟩⟩))
      · rw [still, same]; exact thought
      · simp only [Thought.fits, Bool.and_eq_true, Bool.or_eq_true, beq_iff_eq] at fits
        rcases fits.1.2 with none_ | same
        · dsimp only at asked
          rw [Option.isNone_iff_eq_none] at none_
          simp [none_] at asked
        · rw [same]
    · exact .then_ (abandon_changes _) (.same {})
  · exact .same {}

/-- Preparing an answer to a guess. The question is treated as if the user had finished, but it stays open as
it is. -/
theorem guess_changes (text plain : String) (s : State) :
    Changes a e 0 s
      { think a now (some plain) text (hear text plain none s) with
        talk := s.talk, question := s.question, unread := s.unread, latest := s.latest
        hints := s.hints } := by
  refine think_from (now := now) (w := hear text plain none s) (some plain) text rfl rfl rfl rfl rfl rfl rfl
    (Nat.le_succ _) ?_ ?_ {}
  · intro q here
    unfold hear at here
    cases question : s.question with
    | none => simp [question] at here
    | some p =>
      simp only [question, Option.bind_some] at here
      split at here
      · cases here; rfl
      · cases here
  · intro u hu
    rcases List.mem_append.mp hu with hu | hu
    · exact .inl hu
    · rw [List.mem_singleton.mp hu]; exact .inr ⟨rfl, rfl⟩

theorem onMaybe_changes (text plain : String) (s : State) (first : s.out = []) :
    Changes a e 0 s (onMaybe a now text plain s) := by
  unfold onMaybe
  dsimp only
  refine .then_ (.one (.person s true (by simp [first]) (by simp))) ?_
  split
  · exact .refl _
  · exact .then_ (dropThought_changes _) (.then_ (dropGuesses_changes _)
      (.then_ (lookOut_changes _ _ _) (guess_changes text plain _)))

/-- If no question is open, cancelling the model call doesn't open one. -/
theorem abandon_closed (known : List Known) (s : State) :
    Changes a e 0 { s with question := none, known := known }
      { abandon s with question := none, known := known } := by
  unfold abandon
  split
  · exact .refl _
  · exact .then_ (.one (.unthink _)) (.then_ (.one (.signal _ (.forget _) rfl)) (.same {}))

/-- Pressing a button takes in at most one yes. -/
theorem onPressed_changes (yes : Bool) (turn : Nat) (s : State) :
    ∃ n, n ≤ (Event.pressed yes turn).yeses ∧
      Changes a (.pressed yes turn) n s (onPressed a now yes turn s) := by
  unfold onPressed
  cases question : s.question with
  | none => exact ⟨0, Nat.zero_le _, .refl s⟩
  | some q =>
    dsimp only [Option.bind_some]
    by_cases this_ : q.turn = turn
    · subst this_
      simp only [beq_self_eq_true, ↓reduceIte]
      generalize (if yes = true then "[yes]" else "[no]") = words
      have begun : Changes a (.pressed yes q.turn) 0 s (fresh a now s) := fresh_changes s rfl
      have here : (fresh a now s).question = some q := question
      generalize fresh a now s = w at begun here
      have ready : Changes a (.pressed yes q.turn) 0 s (abandon (hear words "" none w)) :=
        .then_ begun (.then_ (hear_changes _ _ _ _ (by simp)) (abandon_changes _))
      generalize (s.unread && q.replied s) = written
      cases yes with
      | false => exact ⟨0, Nat.zero_le _, .then_ ready (.then_ (.one (.unask _)) (.same {}))⟩
      | true =>
        cases written with
        | true => exact ⟨0, Nat.zero_le _, .then_ ready (.same {})⟩
        | false =>
        rcases grant_cases (a := a) (now := now) .verified q (abandon (hear words "" none w)) with
          h | ⟨k, fact, inputs, trust, soft, h⟩
        · refine ⟨0, Nat.zero_le _, .then_ ready (.then_ (.one (.unask _)) (.same ?_))⟩
          exact ⟨h.known, h.runs, h.failures, h.talk, h.question, h.thought, h.person, h.gone, h.lookouts, h.nextId, h.out⟩
        · -- The yes comes first, while the question is still open.
          refine ⟨1, Nat.le_refl _, .first begun (.then_
            (.one (.pressed w q k here rfl fact inputs trust soft))
            (.then_ (hear_changes words "" none _ (by simp))
              (.then_ (abandon_closed (learn w.known k) (hear words "" none w)) (.same ?_))))⟩
          have known : (abandon (hear words "" none w)).known = w.known := by
            unfold abandon; split <;> rfl
          rw [known] at h
          exact ⟨h.known, h.runs, h.failures, h.talk, h.question, h.thought, h.person, h.gone, h.lookouts, h.nextId, h.out⟩
    · simp only [beq_iff_eq, this_, ↓reduceIte]
      exact ⟨0, Nat.zero_le _, .refl s⟩

/-- The user has heard something that the agent said. The order of the changes matters: what follows from it
comes first, while the turn still counts as being on its way. -/
theorem reached_changes (t : Turn) (text : String) (all : Bool) (s : State) (ts receipts : List Turn)
    (unanswered : Bool) (missed : Nat) (asides : List Aside) (first : s.out = []) (mem : t ∈ s.talk) (saying : t.hearing = .saying)
    (event : (e = .heard t.id ∧ text = t.text ∧ all = true)
      ∨ (e = .cut t.id text ∧ Text.has text t.core = true ∧ all = false))
    (old : ∀ x ∈ ts, x.hearing = .saying → x.line = none ∨ x ∈ s.talk)
    (theirs : ∀ x ∈ ts, x.who = .person → Heard e s x) :
    Changes a e 0 s (reached a now { t with text := text } all
      { s with talk := ts, receipts := receipts, unanswered := unanswered, missed := missed
               asides := asides }) := by
  have moved : Changes a e 0 s
      { s with talk := ts, receipts := receipts, unanswered := unanswered, missed := missed
               asides := asides } :=
    .then_ (.one (.talk s ts old theirs)) (.same {})
  unfold reached
  dsimp only
  cases line : t.line with
  | none => exact moved
  | some name =>
    dsimp only [Option.bind_some]
    cases found : a.find name with
    | none => exact moved
    | some f =>
      obtain ⟨_, same⟩ := Agent.find_mem found
      subst same
      dsimp only
      split
      · rename_i words button how
        unfold ask
        dsimp only
        split
        · exact .then_ moved (.same {})
        · have put : Changes a e 0 s { s with
              question := some
                { turn := t.id, text := text, fact := f.name, inputs := t.inputs, roots := t.roots } } := by
            refine .one (.put s t _ f words button mem saying first ?_ line found how rfl rfl)
            rcases event with ⟨h, rfl, _⟩ | ⟨h, core, _⟩
            · exact .inl ⟨h, rfl⟩
            · exact .inr ⟨h, core⟩
          split
          · refine .then_ put (.then_ (.one (.talk _ ts old theirs)) ?_)
            unfold abandon
            dsimp only
            split
            · exact .same {}
            · exact .then_ (.one (.unthink _)) (.then_ (.one (.signal _ (.forget _) rfl)) (.same {}))
          · exact .then_ put (.then_ (.one (.talk _ ts old theirs)) (.same {}))
      · rename_i words how
        split
        · rename_i good
          rcases event with ⟨h, _, _⟩ | ⟨_, _, no⟩
          · exact .then_ (.one (.learn s _ (.told t mem saying line first h f words found how rfl rfl rfl)))
              (.then_ (.one (.talk _ ts old theirs)) (.same {}))
          · simp [no] at good
        · exact moved
      · exact moved

theorem saying_find {s : State} {id : Nat} {t : Turn}
    (h : s.talk.find? (fun t => t.id == id && t.hearing == .saying) = some t) :
    t ∈ s.talk ∧ t.id = id ∧ t.hearing = .saying := by
  have := List.find?_some h
  simp only [Bool.and_eq_true, beq_iff_eq] at this
  exact ⟨List.mem_of_find?_eq_some h, this⟩

theorem onHeard_changes (id : Nat) (s : State) (first : s.out = []) :
    Changes a (.heard id) 0 s (onHeard a now id s) := by
  unfold onHeard
  split
  · exact .refl s
  · rename_i t found
    obtain ⟨mem, same, saying⟩ := saying_find found
    subst same
    refine reached_changes t t.text true s _ s.receipts s.unanswered 0 s.asides first mem saying
      (.inl ⟨rfl, rfl, rfl⟩) ?_ ?_
    · intro x hx still
      obtain ⟨y, hy, rfl⟩ := List.mem_map.mp hx
      split at still
      · cases still
      · rename_i other
        rw [ite_eq_right other]
        exact .inr hy
    · intro x hx who
      obtain ⟨y, hy, rfl⟩ := List.mem_map.mp hx
      split at who
      · rename_i own
        simp only [Bool.and_eq_true, beq_iff_eq] at own
        exact .inr (.inl ⟨y, hy, who, own.1⟩)
      · rename_i other
        rw [ite_eq_right other]
        exact .inl hy

theorem unasked_same (t : Turn) (text : String) (s : State) : Same s (unasked t text s) := by
  unfold unasked; split <;> exact {}

theorem onCut_changes (id : Nat) (text : String) (s : State) (first : s.out = []) :
    Changes a (.cut id text) 0 s (onCut a now id text s) := by
  unfold onCut
  split
  · exact .refl s
  · rename_i t found
    obtain ⟨mem, same, saying⟩ := saying_find found
    subst same
    dsimp only
    generalize (if (t.receipt && !Text.has text t.core) = true then _ else s.receipts) = receipts
    have old : ∀ x ∈ (if text.isEmpty = true then
          s.talk.filter fun x => !(x.id == t.id && x.hearing == .saying)
        else s.talk.map fun x =>
          if (x.id == t.id && x.hearing == .saying) = true then
            { x with hearing := .cut, text := text } else x),
        x.hearing = .saying → x.line = none ∨ x ∈ s.talk := by
      intro x hx still
      split at hx
      · exact .inr (List.mem_filter.mp hx).1
      · obtain ⟨y, hy, rfl⟩ := List.mem_map.mp hx
        split at still
        · cases still
        · rename_i other
          rw [ite_eq_right other]
          exact .inr hy
    have theirs : ∀ x ∈ (if text.isEmpty = true then
          s.talk.filter fun x => !(x.id == t.id && x.hearing == .saying)
        else s.talk.map fun x =>
          if (x.id == t.id && x.hearing == .saying) = true then
            { x with hearing := .cut, text := text } else x),
        x.who = .person → Heard (.cut t.id text) s x := by
      intro x hx who
      split at hx
      · exact .inl (List.mem_filter.mp hx).1
      · obtain ⟨y, hy, rfl⟩ := List.mem_map.mp hx
        split at who
        · rename_i own
          simp only [Bool.and_eq_true, beq_iff_eq] at own
          exact .inr (.inl ⟨y, hy, who, own.2⟩)
        · rename_i other
          rw [ite_eq_right other]
          exact .inl hy
    generalize (if text.isEmpty = true then _ else _ : List Turn) = ts at old theirs
    have got : Changes a (.cut t.id text) 0 s
        (if Text.has text t.core = true then
          reached a now { t with text := text } false
            { s with talk := ts, receipts := receipts, unanswered := s.unanswered || text.isEmpty }
        else { s with talk := ts, receipts := receipts, unanswered := s.unanswered || text.isEmpty }) := by
      split
      · rename_i through
        exact reached_changes t text false s ts receipts _ s.missed s.asides first mem saying
          (.inr ⟨rfl, through, rfl⟩) old theirs
      · exact .then_ (.one (.talk s ts old theirs)) (.same {})
    generalize (if Text.has text t.core = true then _ else _ : State) = v at got ⊢
    refine .then_ got ?_
    refine .then_ (untold_changes [t.id] v) ?_
    generalize untold [t.id] v = v
    refine .then_ (.same (unasked_same t text v)) ?_
    generalize unasked t text v = v
    split
    · split
      · exact .same {}
      · exact .refl v
    · generalize (v.thought.map fun r => t.isOf r.id).getD false = broke
      -- The rest of this answer won't be said.
      have mute : Changes a (.cut t.id text) 0 v
          { v with
            missed := v.missed + 1
            thought := v.thought.map fun r => if broke = true then { r with muted := true } else r } := by
        refine .then_ (t := { v with missed := v.missed + 1 }) (.same {}) ?_
        cases thought : v.thought with
        | none => exact .same {}
        | some r =>
          exact .one (.mind _ r (if broke = true then { r with muted := true } else r) rfl
            (by split <;> rfl) (.inl (by split <;> rfl)) (by split <;> rfl)
            (.inl (by split <;> rfl)) (.inl ⟨by split <;> rfl, by split <;> rfl⟩))
      split
      · exact mute
      · split
        · split
          · exact .then_ mute (.then_ (dropThought_changes _) (.same {}))
          · exact mute
        · exact .then_ mute (resume_changes _ _)

/-- When application code returns, its run ends. -/
theorem ran_changes (r : Run) (outcome : Outcome) (s : State) (runs : List Run) (first : s.out = [])
    (mem : r ∈ s.runs) (old : ∀ x ∈ runs, x ∈ s.runs)
    (kept : ∀ x ∈ s.runs, x.id ≠ r.id → x.aside = false → a.isAct x.fact = true → x ∈ runs) :
    Changes a (.ran r.id outcome) 0 s
      { s with
        runs := runs
        failures := (s.failures.filter fun x => x.id != r.id) ++
          r.failures outcome } := by
  refine .one (.runs s runs _ (fun x hx => ⟨x, old x hx, rfl, rfl, rfl⟩) ?_ ?_ ?_)
  · intro x hx
    rcases List.mem_append.mp hx with hx | hx
    · exact .inl ⟨x, (List.mem_filter.mp hx).1, rfl, rfl⟩
    · right
      unfold Run.failures at hx
      split at hx
      · cases hx
      all_goals
        rw [List.mem_singleton.mp hx]
        exact ⟨r, mem, rfl, rfl⟩
  · intro x hx real late act
    by_cases same : x.id = r.id
    · cases outcome with
      | ok v => exact .inr (.inr ⟨first, _, by rw [same], rfl⟩)
      | no _ _ _ _ => exact .inr (.inr ⟨first, _, by rw [same], rfl⟩)
      | broke v => exact .inr (.inl ⟨r.failed v true, by simp [Run.failures], same.symm, rfl⟩)
    · exact .inl ⟨x, kept x hx same real act, rfl, rfl, real, late⟩
  · intro x hx broke
    by_cases same : x.id = r.id
    · cases outcome with
      | ok v => exact .inr ⟨first, _, by rw [same], rfl⟩
      | no _ _ _ _ => exact .inr ⟨first, _, by rw [same], rfl⟩
      | broke v => exact .inl ⟨r.failed v true, by simp [Run.failures], same.symm, rfl⟩
    · exact .inl ⟨x, List.mem_append.mpr (.inl (List.mem_filter.mpr ⟨hx, by simpa using same⟩)),
        rfl, broke⟩

theorem finish_changes (f : Fact) (w : Work) (r : Run) (value : Value) (s v : State)
    (first : s.out = []) (mem : r ∈ s.runs) (real : r.aside = false)
    (found : a.find r.fact = some f) (work : f.work = some w) (acts : f.acts = true)
    (known : v.known = s.known) (runs : v.runs = s.runs.filter fun x => x.id != r.id)
    (rest : Same { s with
        runs := s.runs.filter fun x => x.id != r.id
        failures := (s.failures.filter fun x => x.id != r.id) ++ [] } v) :
    Changes a (.ran r.id (.ok value)) 0 s (finish a now f w r value v) := by
  have name := (Agent.find_mem found).2
  unfold finish
  dsimp only
  generalize (w.outdates a) = old
  generalize (undisturbed _ v.known) = same
  generalize (List.filter _ (lasting a r.roots)) = theirs
  generalize (List.map (fun g => g.name) (a.facts.filter _)) = chosen
  generalize (List.filter (fun x => !((a.find x).map fun g => g.supplied).getD false) old) = stale
  have learned : Changes a (.ran r.id (.ok value)) 0 s
      { s with
        known :=
          if same = true then
            learn v.known { fact := f.name, value := value, trust := .verified,
                            inputs := theirs, since := now, firm := true }
          else v.known } := by
    rw [known]
    split
    · exact .one (.learn s _ (.found r mem name first rfl real f (by rw [name]; exact found)
        (by simp [work]) rfl acts.symm (by simp [acts])))
    · exact .refl s
  refine .then_ learned (.then_ (.one (.retire _ (stale ++ chosen))) (.then_
    (ran_changes r (.ok value) _
      (v.runs.filter fun x => x.aside || a.isAct x.fact || !old.contains x.fact) first mem ?_ ?_) ?_))
  · intro x hx
    rw [runs] at hx
    exact (List.mem_filter.mp (List.mem_filter.mp hx).1).1
  · intro x hx other _ act
    rw [runs]
    exact List.mem_filter.mpr ⟨List.mem_filter.mpr ⟨hx, by simpa using other⟩, by simp [act]⟩
  · generalize (same && r.again) = twice
    cases twice <;> exact .same ⟨rfl, rfl, rest.failures, rest.talk, rest.question, rest.thought, rest.person, rest.gone,
      rest.lookouts, rest.nextId, rest.out⟩

/-- A "no" never stops an act that is still running. -/
theorem turnDown_changes (r : Run) (reason tell : String) (stale : List String) (s : State) :
    Changes a e 0 s (turnDown a r reason tell stale s) := by
  unfold turnDown
  dsimp only
  generalize stale.filter _ = old
  refine .then_ (t := if tell.isEmpty && !old.isEmpty then setAside a r reason s else s)
    (by split <;> exact .same {}) ?_
  generalize (if tell.isEmpty && !old.isEmpty then setAside a r reason s else s) = s
  refine .then_ (.one (.retire s old)) (.then_ (.one (.runs _
    (s.runs.filter fun x => x.aside || a.isAct x.fact || !old.contains x.fact) s.failures
    (fun x hx => ⟨x, (List.mem_filter.mp hx).1, rfl, rfl, rfl⟩) (fun x hx => .inl ⟨x, hx, rfl, rfl⟩)
    (fun x hx real late act => .inl ⟨x, List.mem_filter.mpr ⟨hx, by simp [act]⟩, rfl, rfl, real, late⟩)
    fun x hx broke => .inl ⟨x, hx, rfl, broke⟩)) (.same {}))

theorem onRan_changes (id : Nat) (outcome : Outcome) (s : State) (first : s.out = []) :
    Changes a (.ran id outcome) 0 s (onRan a now id outcome s) := by
  unfold onRan
  split
  · exact .refl s
  rename_i r found
  have mem := List.mem_of_find?_eq_some found
  have same : r.id = id := by simpa using List.find?_some found
  subst same
  dsimp only
  have over : Changes a (.ran r.id outcome) 0 s
      { s with
        runs := s.runs.filter fun x => x.id != r.id
        failures := (s.failures.filter fun x => x.id != r.id) ++
          r.failures outcome } :=
    ran_changes r outcome s _ first mem (fun x hx => (List.mem_filter.mp hx).1)
      fun x hx other _ _ => List.mem_filter.mpr ⟨hx, by simpa using other⟩
  split
  · rename_i f value how
    split
    · exact .then_ over (.same {})
    · rename_i real
      have real : r.aside = false := by simpa using real
      split
      · exact .then_ over (.same {})
      · rename_i w work
        have kind : f.acts = w.act := by
          unfold Fact.work at work
          unfold Fact.acts
          split at work
          · cases work; simp_all
          · cases work
        split
        · rename_i act
          exact finish_changes f w r value s _ first mem real how work (kind.trans act) rfl rfl {}
        · rename_i plain
          unfold Decorum.found
          dsimp only
          generalize ((s.known.find? _).map _).getD s.nextId = turn
          split
          · have name := (Agent.find_mem how).2
            refine .then_ (.one (.learn s
              { fact := f.name, value := value, trust := .verified, inputs := r.inputs, since := now, turn := turn }
              (.found r mem name first rfl real f (by rw [name]; exact how) (by simp [work]) rfl
                (by rw [kind]; simpa using plain) fun _ => rfl))) ?_
            exact .then_ (ran_changes r (.ok value) _ (s.runs.filter fun x => x.id != r.id) first mem
              (fun x hx => (List.mem_filter.mp hx).1)
              fun x hx other _ _ => List.mem_filter.mpr ⟨hx, by simpa using other⟩) (.same {})
          · exact .then_ over (.same {})
  · split
    · exact .then_ over (.same {})
    · exact .then_ over (.then_ (.same {}) (turnDown_changes _ _ _ _ _))
  · repeat' split
    all_goals exact .then_ over (.same {})

theorem apologize_changes (s : State) : Changes a e 0 s (apologize a s) :=
  .then_ (speak_changes (a.speaking s.known).fallback _) (.same {})

theorem excuse_changes (final : Bool) (s : State) : Changes a e 0 s (excuse a final s) := by
  unfold excuse
  dsimp only
  refine .then_ (t := { s with unread := s.unread && s.agreed.isNone }) (.same {}) ?_
  split
  · exact .same {}
  split
  · exact .refl _
  split
  · exact .same {}
  split
  · exact .refl _
  refine .then_ (.then_ (apologize_changes _) (.same (t := { apologize a _ with news := false }) {})) ?_
  split
  · exact handOff_changes _ _
  · exact .refl _

theorem onLost_changes (call : Nat) (declined : Bool) (s : State) :
    Changes a e 0 s (onLost a now call declined s) := by
  unfold onLost
  split
  · exact .refl s
  split
  · exact .refl s
  dsimp only
  split
  · exact .then_ (dropThought_changes s) (.same {})
  refine .then_ (dropThought_changes s) ?_
  generalize dropThought s = v
  generalize (if declined = true then _ else _ + 1 : Nat) = lost
  generalize (if (!_) = true then _ else _ : List Nat) = hidden
  split
  · exact .same {}
  · split
    · exact .same {}
    · exact .then_ (.same {}) (excuse_changes _ _)

/-- The user has left. This happens at the beginning of a step. -/
theorem depart_changes (limit : Time) (s : State) (first : s.out = []) :
    Changes a e 0 s (depart limit s) := by
  unfold depart
  dsimp only
  refine .then_ (.one (.left s limit first)) ?_
  split
  · exact .then_ (withdraw_changes _) (.same {})
  · exact .same {}

theorem wane_changes (s : State) : Changes a e 0 s (wane now s) := by
  unfold wane
  split
  · exact .refl s
  · split
    · exact .then_ (abandon_changes s) (.same {})
    · refine .then_ (t := { s with refused := s.refused.filter fun why => why != tooEarly }) (.same {}) ?_
      dsimp only
      split
      · exact .refl _
      · exact abandon_changes _

theorem onMoved_same (f : Fact) (same : Bool) (s next : State) : Same next (onMoved a f same s next) := by
  unfold onMoved
  repeat' split
  all_goals exact {}

theorem onTold_changes (fact : String) (value : Option Value) (s : State) :
    Changes a (.told fact value) 0 s (onTold a now fact value s) := by
  unfold onTold
  split
  · exact .refl s
  rename_i f found
  have name := (Agent.find_mem found).2
  subst name
  split
  · rename_i v how
    exact .then_ (.one (.learn s
      { fact := f.name, value := v, trust := .verified, since := now, turn := _ }
      (.given f found how rfl rfl rfl))) (.same (onMoved_same f _ s _))
  · exact .then_ (forget_changes _ s) (.same (onMoved_same f _ s _))
  · exact .refl s

theorem absorb_changes (e : Event) (s : State) (first : s.out = []) :
    ∃ n, n ≤ e.yeses ∧ Changes a e n s (absorb a now e s) := by
  have quiet : ∀ {t}, Changes a e 0 s t → ∃ n, n ≤ e.yeses ∧ Changes a e n s t :=
    fun h => ⟨0, Nat.zero_le _, h⟩
  unfold absorb
  split
  · exact quiet (.then_ (calm_changes s) (speak_changes _ _))
  · dsimp only
    refine quiet (.then_ (t := if s.gone.isSome = true then s
      else { dropGuesses (dropThought s) with person := true, owed := none, quiet := none }) ?_ ?_)
    · split
      · exact .refl s
      refine .then_ (dropThought_changes s) (.then_ (dropGuesses_changes _)
        (.then_ (.one (.person _ true ?_ (by simp))) (.same {})))
      intro _ id text h
      unfold dropGuesses dropThought abandon at h
      rw [reopen_same] at h
      dsimp only at h
      split at h <;> split at h <;> simp [first] at h
    · generalize (if s.gone.isSome = true then s else _ : State) = v
      split
      · exact .one (.signal v .hush rfl)
      · exact .refl v
  · split
    · exact quiet (.refl s)
    · exact quiet (onMaybe_changes _ _ s first)
  · exact quiet (onSaid_changes _ _ _ s first)
  · exact onPressed_changes _ _ s
  · exact quiet (onHeard_changes _ s first)
  · exact quiet (onCut_changes _ _ s first)
  · exact quiet (onSpoke_changes _ _ s)
  · exact onRead_changes _ _ s first
  · exact quiet (onNoted_changes _ _ s)
  · exact quiet (onSensed_changes _ _ s)
  · exact quiet (onThought_changes _ s)
  · exact quiet (onLost_changes _ _ s)
  · exact quiet (onRan_changes _ _ s first)
  · exact quiet (onTold_changes _ _ s)
  · exact quiet (.then_ (abandon_changes s) (.then_ (speak_changes _ _)
      (.then_ (.one (.signal _ .leave rfl)) (.same {}))))
  · repeat' split
    all_goals first | exact quiet (depart_changes _ s first) | exact quiet (.refl s)
  · dsimp only
    have still : Changes a .resumed 0 s { s with gone := s.gone.map fun _ => now + lastWords } := by
      cases gone : s.gone with
      | none => exact .same { gone := gone.symm }
      | some limit => exact .one (.left s _ first)
    refine quiet (.then_ still (.then_ (dropThought_changes _) ?_))
    generalize dropThought _ = v
    refine .then_ (.one (.runs v (v.runs.map fun r => { r with since := now }) v.failures
      (fun x hx => ?_) (fun x hx => .inl ⟨x, hx, rfl, rfl⟩) (fun x hx real late _ => .inl
        ⟨_, List.mem_map.mpr ⟨x, hx, rfl⟩, rfl, rfl, real, late⟩)
      fun x hx broke => .inl ⟨x, hx, rfl, broke⟩)) (.then_ (.one (.look _
        (v.lookouts.map fun w => { w with since := now }) (fun w hw found hf => ?_)
        fun w hw soon => .inl ⟨_, List.mem_map.mpr ⟨w, hw, rfl⟩, rfl, soon⟩)) (.same {}))
    · obtain ⟨y, hy, rfl⟩ := List.mem_map.mp hx
      exact ⟨y, hy, rfl, rfl, rfl⟩
    · obtain ⟨x, hx, rfl⟩ := List.mem_map.mp hw
      exact .inl ⟨x, hx, rfl, hf⟩
  · exact quiet (.refl s)

/-! ## Time -/

theorem overdue_changes (s : State) : Changes a e 0 s (overdue a now s) := by
  unfold overdue
  dsimp only
  have late : Changes a e 0 s
      (if (s.runs.filter fun r => !r.late && decide (r.due a ≤ now)).isEmpty = true then s
      else
        { s with
          runs := s.runs.map fun r => if r.due a ≤ now then { r with late := true } else r
          failures := s.failures ++ (s.runs.filter fun r => !r.late && decide (r.due a ≤ now)).map
            fun r => r.failed "it took too long" true
          receipts := s.receipts
            ++ (s.runs.filter fun r => !r.late && decide (r.due a ≤ now)).flatMap (unsure a s.known)
          news := s.news
            || (s.runs.filter fun r => !r.late && decide (r.due a ≤ now)).any (matters a s)
          unanswered := s.unanswered
            || (s.runs.filter fun r => !r.late && decide (r.due a ≤ now)).any (expected a s)
          urged := s.urged
            && !(s.runs.filter fun r => !r.late && decide (r.due a ≤ now)).any (expected a s) }) := by
    split
    · exact .refl s
    · refine .then_ (.one (.runs s _ _ ?_ ?_ ?_ ?_)) (.same {})
      · intro x hx
        obtain ⟨y, hy, rfl⟩ := List.mem_map.mp hx
        refine ⟨y, hy, ?_⟩
        split <;> exact ⟨rfl, rfl, rfl⟩
      · intro x hx
        rcases List.mem_append.mp hx with hx | hx
        · exact .inl ⟨x, hx, rfl, rfl⟩
        · obtain ⟨y, hy, rfl⟩ := List.mem_map.mp hx
          exact .inr ⟨y, (List.mem_filter.mp hy).1, rfl, rfl⟩
      · intro x hx real still _
        by_cases due : x.due a ≤ now
        · refine .inr (.inl ⟨x.failed "it took too long" true, ?_, rfl, rfl⟩)
          exact List.mem_append.mpr (.inr (List.mem_map.mpr
            ⟨x, List.mem_filter.mpr ⟨hx, by simp [still, due]⟩, rfl⟩))
        · exact .inl ⟨x, List.mem_map.mpr ⟨x, hx, by simp [due]⟩, rfl, rfl, real, still⟩
      · exact fun x hx broke => .inl ⟨x, List.mem_append.mpr (.inl hx), rfl, broke⟩
  have lost : ∀ v : State, Changes a e 0 v
      (match v.thought with
      | some t => if t.since + a.pace.limit ≤ now then onLost a now t.id false v else v
      | none => v) := by
    intro v
    split
    · split
      · exact onLost_changes _ _ v
      · exact .refl v
    · exact .refl v
  have told : ∀ (runs : List Run) (v : State), Changes a e 0 v
      (runs.foldl (fun s r => setAside a r "it took too long" s) v) := by
    intro runs
    induction runs with
    | nil => exact fun v => .refl v
    | cons r rest ih => exact fun v => .then_ (.same {}) (ih _)
  have quit : ∀ v : State, Changes a e 0 v
      (if (v.lookouts.filter fun w => !w.late && decide (w.since + a.pace.watch ≤ now)).isEmpty = true
      then v
      else proceed a now
        { v with
          out := v.out ++ (v.lookouts.filter fun w =>
            !w.late && decide (w.since + a.pace.watch ≤ now)).map fun w => .missed w.id
          lookouts := v.lookouts.map fun w =>
            if w.since + a.pace.watch ≤ now then { w with late := true } else w }) := by
    intro v
    split
    · exact .refl v
    have go : ∀ (ids : List Lookout) (v : State), Changes a e 0 v
        { v with out := v.out ++ ids.map fun w => .missed w.id } := by
      intro ids
      induction ids with
      | nil => intro v; simp; exact .refl v
      | cons w rest ih =>
        intro v
        have := Changes.then_ (.one (.signal v (.missed w.id) rfl)) (ih _)
        simpa using this
    refine .then_ (go (v.lookouts.filter fun w => !w.late && decide (w.since + a.pace.watch ≤ now)) v)
      (.then_ (.one (.look _ _ (fun w hw found hf => ?_) fun w hw soon => ?_)) (proceed_changes _))
    · obtain ⟨x, hx, rfl⟩ := List.mem_map.mp hw
      refine .inl ⟨x, hx, by split <;> rfl, ?_⟩
      split at hf <;> exact hf
    · by_cases due : w.since + a.pace.watch ≤ now
      · exact .inr (.inr (.inl (List.mem_append.mpr (.inr (List.mem_map.mpr
          ⟨w, List.mem_filter.mpr ⟨hw, by simp [soon, due]⟩, rfl⟩)))))
      · exact .inl ⟨w, List.mem_map.mpr ⟨w, hw, by simp [due]⟩, rfl, soon⟩
  exact .then_ late (.then_ (told _ _) (.then_ (quit _) (lost _)))

theorem filler_changes (s : State) : Changes a e 0 s (filler a s) := by
  unfold filler
  dsimp only
  refine .then_ (t := { s with owed := none }) (.same {}) ?_
  split
  · exact .then_ (tellWait_changes _ _) (.same {})
  · exact .then_ (speak_changes _ _) (.same {})

theorem idle_changes (s : State) : Changes a e 0 s (idle a now s) := by
  unfold idle
  split
  · exact .then_ (apologize_changes s) (.same {})
  · split
    · exact .then_ (.one (.signal s .leave rfl)) (.same {})
    · split
      · exact .refl s
      · split
        · exact .same {}
        · split
          · unfold nudge
            exact .then_ (.same {}) (think_changes _ _ _)
          · exact .refl s

theorem watch_changes (s : State) : Changes a e 0 s (watch a now s) := by
  unfold watch
  split
  · exact .refl s
  · split
    · split
      · exact .same {}
      · split
        · exact filler_changes s
        · exact .refl s
    · exact .then_ (.same {}) (idle_changes _)

theorem attend_changes (s : State) : Changes a e 0 s (attend a now s) := by
  unfold attend
  dsimp only
  have zero : ∀ s : State, Changes a e 0 s (if balked a s = true then { s with unanswered := true } else s) := by
    intro s; split
    · exact .same {}
    · exact .refl s
  have one : ∀ s : State, Changes a e 0 s
      (if forgotten a s = true then { s with news := true, urged := true } else s) := by
    intro s; split
    · exact .same {}
    · exact .refl s
  have two : ∀ s : State, Changes a e 0 s (if curious a s = true then think a now none "" s else s) := by
    intro s; split
    · exact think_changes _ _ s
    · exact .refl s
  exact .then_ (.then_ (.then_ (zero s) (one _)) (two _)) (watch_changes _)

theorem windUp_changes (s : State) : Changes a e 0 s (windUp a now s) := by
  unfold windUp
  dsimp only
  refine .then_ (t := { s with owed := none }) (.same {}) ?_
  split
  · exact .refl _
  split
  · exact .then_ (.same {}) (think_changes _ _ _)
  · split
    · exact .refl _
    · exact .same {}

theorem rest_changes (s : State) : Changes a e 0 s (rest a now s) := by
  unfold rest
  dsimp only
  refine .then_ (t := if s.gone.isSome = true then windUp a now s else attend a now s) ?_ ?_
  · split
    · exact windUp_changes s
    · exact attend_changes s
  · generalize (if s.gone.isSome = true then windUp a now s else attend a now s) = s
    split
    · exact .refl s
    · cases alarm a now s with
      | none => exact .refl s
      | some t => exact .one (.signal s (.wake t) rfl)

theorem giveUp_changes (s : State) : Changes a e 0 s (giveUp a s) := by
  unfold giveUp
  split
  · exact .refl s
  · exact .same {}

/-! ## The whole step -/

/-- **Every step is a series of these changes**, and it takes in no more yeses than there are in the event. -/
theorem step_changes (a : Agent) (now : Time) (e : Event) (s : State) :
    ∃ n, n ≤ e.yeses ∧ Changes a e n { s with out := [] } (step a now e s) := by
  unfold step
  dsimp only
  split
  · split
    · exact ⟨0, Nat.zero_le _, onRan_changes _ _ _ rfl⟩
    · exact ⟨0, Nat.zero_le _, .refl _⟩
  · have old : Changes a e 0 { s with out := [] } (expire a now { s with out := [] }) :=
      .one (.forget _ _)
    obtain ⟨n, few, took⟩ := absorb_changes (a := a) (now := now) e
      (expire a now { s with out := [] }) rfl
    refine ⟨n, few, ?_⟩
    have := Changes.then_ (.then_ (.first old took) (overdue_changes (now := now) _)) (wane_changes (now := now) _)
    split
    · exact this
    · exact .then_ this (.then_ (giveUp_changes _) (.then_ (drive_changes _ _) (rest_changes _)))

end Decorum
