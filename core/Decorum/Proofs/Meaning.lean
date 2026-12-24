import Decorum.Proofs.Words
import Decorum.Proofs.Secrets
import Decorum.Proofs.Watch

/-!
# What the words in the guarantees mean

The guarantees use functions of the engine, such as `Test.passes`. If one of those did the wrong thing, the
engine and the guarantee would be wrong together. So each of them is tied here to what is in the configuration
and in the log.
-/

namespace Decorum
variable {a : Agent} {now : Time}

/-! ## Needs -/

theorem covers_iff (got need : Trust) : got.covers need = true
    ↔ need = .assumed ∨ got = .verified ∨ (need = .heard ∧ got = .heard) := by
  cases got <;> cases need <;> simp [Trust.covers]

theorem passes_iff (t : Test) (v : Value) : t.passes v = true ↔ match t with
    | .holds => v.data ≠ "false"
    | .known => True
    | .is data => v.data = data
    | .isNot data => v.data ≠ data
    | .atMost limit => ∃ n, v.number = some n ∧ n ≤ limit
    | .atLeast limit => ∃ n, v.number = some n ∧ limit ≤ n := by
  cases t <;> cases h : v.number <;> simp [Test.passes, h]

/-- Everything in the configuration is needed, and a `pick` also needs its list. -/
theorem needs_all (f : Fact) : (∀ group ∈ f.needs, group ∈ f.allNeeds)
    ∧ ∀ list, f.how = .pick list → [[{ fact := list }]] ∈ f.allNeeds := by
  constructor
  · intro group h; unfold Fact.allNeeds; split <;> simp [h]
  · intro list how; simp [Fact.allNeeds, how]

/-- Only something `optional` can be left out, and application code then gets `null`. -/
theorem left_out {fact : String} {value : Value} (h : LeftOut a fact value) :
    ∃ f, a.find fact = some f ∧ f.optional.isSome = true ∧ value.data = "null" := by
  obtain ⟨f, find, leaves⟩ := h
  obtain ⟨v, blank, same⟩ := Option.map_eq_some_iff.mp leaves
  rw [← same]
  refine ⟨f, find, ?_⟩
  unfold Fact.blank at blank
  split at blank
  all_goals first
    | cases blank
    | (obtain ⟨text, some_, rfl⟩ := Option.map_eq_some_iff.mp blank
       exact ⟨by simp [some_], rfl⟩)

/-! ## Acts, questions and transfers -/

theorem isAct_iff (fact : String) :
    a.isAct fact = true ↔ ∃ f w, a.find fact = some f ∧ f.how = .run w ∧ w.act = true := by
  cases find : a.find fact with
  | none => simp [Agent.isAct, find]
  | some f => cases how : f.how <;> simp [Agent.isAct, Fact.acts, find, how]

theorem isAway_iff (fact : String) :
    a.isAway fact = true ↔ ∃ f w, a.find fact = some f ∧ f.how = .run w ∧ w.away = true := by
  cases find : a.find fact with
  | none => simp [Agent.isAway, find]
  | some f => cases how : f.how <;> simp [Agent.isAway, Fact.away, find, how]

theorem isConfirm_iff (fact : String) :
    a.isConfirm fact = true ↔ ∃ f line button, a.find fact = some f ∧ f.how = .confirm line button := by
  cases find : a.find fact with
  | none => simp [Agent.isConfirm, find]
  | some f =>
    cases how : f.how <;> simp [Agent.isConfirm, Fact.confirms, find, how]
    rename_i line button; exact ⟨line, by cases button <;> simp⟩

theorem wantsButton_iff (fact : String) :
    a.wantsButton fact = true ↔ ∃ f line, a.find fact = some f ∧ f.how = .confirm line true := by
  cases find : a.find fact with
  | none => simp [Agent.wantsButton, find]
  | some f => cases how : f.how <;> simp [Agent.wantsButton, Fact.button, find, how]

/-! ## Values and lines -/

/-- A picked value is what the application gave for that item. -/
theorem item_value (i : Item) :
    i.value.data = i.data ∧ i.value.text = i.text ∧ i.value.number = i.number ∧ i.value.also = i.also :=
  ⟨rfl, rfl, rfl, rfl⟩

theorem textIn_is (v : Value) : v.textIn none = v.text
    ∧ ∀ l r, v.also.find? (fun r => r.language == l) = some r → v.textIn (some l) = r.text :=
  ⟨rfl, fun l r h => by simp [Value.textIn, Rendering.pick, h]⟩

/-- All words of a line are said, just as they're written. -/
theorem fill_words {tongue : Option String} {line : Line} {inputs : List Input} {text : String}
    (h : .words text ∈ line) : Within text (fill tongue line inputs) := by
  obtain ⟨before, after, rfl⟩ := List.append_of_mem h
  have joined : fill tongue (before ++ .words text :: after) inputs
      = String.join ((before ++ .words text :: after).map fun p => p.fill tongue inputs) := by
    simp [fill, String.join, List.foldl_map]
  rw [joined, List.map_append, List.map_cons, String.join_append, String.join_cons]
  exact ((Within.refl _).left _).right _

/-- In another language, a line is the one from that language, if there is one. -/
theorem reworded_spoken (f : Fact) (w : Wording) :
    (f.reworded w).spoken = f.spoken.map fun line => if w.line.isEmpty then line else w.line := by
  cases how : f.how <;> simp [Fact.spoken, Fact.reworded, How.reworded, Line.or, how]

/-- What the user has to hear is the beginning of the line. -/
theorem gist_start (line : Line) : gist line <+: line := by
  have go : ∀ (rest : Line) (split : Split), split.kept <+: split.seen →
      (rest.foldl (fun (s : Split) piece =>
        let seen := s.seen ++ [piece]
        match piece with
        | .words _ => { s with seen := seen }
        | .value _ => { seen := seen, kept := seen }) split).kept <+: split.seen ++ rest := by
    intro rest
    induction rest with
    | nil => intro split h; simpa using h
    | cons p rest ih =>
      intro split h
      rw [List.foldl_cons]
      cases p with
      | words text => simpa using ih { split with seen := split.seen ++ [.words text] } (h.trans (List.prefix_append _ _))
      | value facts => simpa using ih { seen := split.seen ++ [.value facts], kept := split.seen ++ [.value facts] } (List.prefix_refl _)
  unfold gist
  dsimp only
  split
  · exact List.prefix_refl _
  · exact go line {} (List.prefix_refl _)

/-- A quote is in the user's own words, in the order in which they said them. -/
theorem quoted_in_order {talk : List Turn} {first : Nat} {quote : String} (h : quoted talk first quote = true) :
    Within (" " ++ quote ++ " ") (" " ++ " ".intercalate ((talk.filter fun t =>
      t.who == .person && first ≤ t.id && !t.plain.isEmpty).map fun t => t.plain) ++ " ") := by
  unfold quoted at h
  exact Text.has_within (Bool.and_eq_true_iff.mp h).2

/-- What is said counts as being on its way, so `stops_talking` applies to it. -/
theorem voice_plays {id : Nat} {text : String} {s : State} (silent : s.hushed = false) (some_ : text.isEmpty = false) :
    ∃ t ∈ (voice id text s).talk, t.id = id ∧ t.hearing = .saying := by
  simp [voice, silent, some_]

theorem utter_plays {t : Turn} {s : State} (silent : s.hushed = false) (some_ : t.text.isEmpty = false) :
    ∃ x ∈ (utter t s).talk, x.text = t.text ∧ x.hearing = .saying := by
  simp [utter, silent, some_]

/-! ## Secrets -/

/-- **The model that reads a yes isn't told secrets either**, not even that one was left out. -/
theorem exchange_kept (d : Disguise a) (q : Question) (s : State) :
    (q.wear d).exchange a (s.wear d) = q.exchange a s := by
  have out : ∀ inputs : List Input, leftOut a (inputs.map (Input.wear d)) = leftOut a inputs := by
    intro inputs
    unfold leftOut
    rw [List.filterMap_filter, List.filterMap_filter, List.filterMap_map]
    refine filterMap_same fun i _ => ?_
    cases secret : a.isSecret i.fact with
    | false => simp [Input.wear, d.plain _ _ secret]
    | true =>
      unfold Agent.isSecret at secret
      cases find : a.find i.fact <;> simp_all [Input.wear]
  unfold Question.exchange Question.leaves
  simp only [Question.wear, out, State.wear, List.filter_map, List.map_map]
  rfl

/-- The model that reads a yes is told what the user has left out, unless it's secret or was guessed. -/
theorem leftOut_has {inputs : List Input} {i : Input} (mem : i ∈ inputs) (blank : i.value.data = "null") {f : Fact}
    (find : a.find i.fact = some f) (plain : f.secret = false) (said : ¬f.how = .infer) :
    f.about ∈ leftOut a inputs := by
  refine List.mem_filterMap.mpr ⟨i, List.mem_filter.mpr ⟨mem, by simp [Value.isNothing, blank]⟩, ?_⟩
  cases how : f.how <;> simp_all [Fact.guessed]

/-- It's told nothing else about what was left out. -/
theorem leftOut_only {inputs : List Input} {about : String} (h : about ∈ leftOut a inputs) :
    ∃ i ∈ inputs, i.value.data = "null"
      ∧ ∃ f, a.find i.fact = some f ∧ f.about = about ∧ f.secret = false ∧ ¬f.how = .infer := by
  obtain ⟨i, mem, h⟩ := List.mem_filterMap.mp h
  obtain ⟨mem, blank⟩ := List.mem_filter.mp mem
  refine ⟨i, mem, by simpa [Value.isNothing] using blank, ?_⟩
  cases find : a.find i.fact with
  | none => simp [find] at h
  | some f => cases how : f.how <;> simp_all [Fact.guessed]

theorem leaves_all {q : Question} {about : String} (h : about ∈ leftOut a q.inputs ∨ about ∈ leftOut a q.roots) :
    about ∈ q.leaves a := by
  by_cases named : about ∈ leftOut a q.inputs
  · exact List.mem_append.mpr (.inl named)
  · exact List.mem_append.mpr (.inr (List.mem_filter.mpr ⟨h.resolve_left named, by simpa using named⟩))

/-- **A secret lookup can't be used for a what-if.** -/
theorem suppose_secret {x : Suppose} {f : Fact} (find : a.find x.fact = some f) (secret : f.secret = true)
    (s : State) : (suppose a now s x).runs = s.runs := by
  have kept : (skipAll a now f.name s).runs = s.runs := by
    unfold skipAll
    generalize plan a s f.name = steps
    induction steps generalizing s with
    | nil => rfl
    | cons t rest ih =>
      rw [List.foldl_cons, ih]
      split
      · cases a.find _ with
        | none => rfl
        | some g => simp only [Option.map_some, Option.getD_some]; unfold skip; repeat' split
                    all_goals rfl
      · rfl
  unfold suppose refuse
  rw [find]
  dsimp only
  split
  · rfl
  · simp [secret, kept]

/-! ## Watching -/

/-- As long as nothing has been found, a `watch` fact is `false`. -/
theorem unseen_false : Value.unseen.data = "false" := rfl

/-- **Everything the user says is checked**, if the agent watches for something: a check starts when they have
finished, unless one was already started on a guess that turned out to be right. It's given their words. -/
theorem said_watched {text plain : String} {seen : Option Nat} {s : State} (real : plain.isEmpty = false)
    (on : s.over = false) {f : Fact} (mem : f ∈ a.facts) (how : f.how = .watch) :
    (∃ w ∈ s.lookouts, w.guess = some plain)
      ∨ ∃ id x, .watch id x ∈ (step a now (.said text plain seen) s).out
        ∧ (s.latest ≤ s.nextId → Within text x.reply) := by
  by_cases guessed : ∃ w ∈ s.lookouts, w.guess = some plain
  · exact .inl guessed
  right
  have watches : a.facts.any Fact.watched = true :=
    List.any_eq_true.mpr ⟨f, mem, by simp [Fact.watched, how]⟩
  have fresh_ : ((hear text plain seen (fresh a now (expire a now { s with out := [] }))).lookouts.any
      fun w => w.guess == some plain) = false := by
    simpa [hear, fresh, expire] using guessed
  have := step_after (a := a) (now := now) (e := .said text plain seen) (s := s) (by simp [on])
  suffices ∃ id x, .watch id x ∈ (absorb a now (.said text plain seen) (expire a now { s with out := [] })).out
      ∧ (s.latest ≤ s.nextId → Within text x.reply) by
    obtain ⟨id, x, h, own⟩ := this
    exact ⟨id, x, changes_out (by assumption) h, own⟩
  have heard : s.latest ≤ s.nextId → text ∈ ((hear text plain seen (fresh a now (expire a now { s with out := [] }))).talk.filter fun t =>
      t.who == .person && (hear text plain seen (fresh a now (expire a now { s with out := [] }))).latest ≤ t.id
        && !t.plain.isEmpty).map fun t => t.text := by
    intro order
    refine List.mem_map.mpr ⟨_, List.mem_filter.mpr ⟨List.mem_append.mpr (.inr (List.mem_singleton.mpr rfl)), ?_⟩, rfl⟩
    simp only [hear, fresh, expire, real]
    cases unread : s.unread <;> simp [order]
  unfold absorb onSaid
  simp only [real, fresh_, Bool.false_eq_true, ↓reduceIte]
  generalize hear text plain seen _ = v at heard ⊢
  have looked : ∃ id x, .watch id x ∈ (lookOut a now none v (dropGuesses v)).out
      ∧ (s.latest ≤ s.nextId → Within text x.reply) := by
    unfold lookOut; simp only [watches, Bool.not_true, Bool.false_eq_true, ↓reduceIte]
    exact ⟨_, _, List.mem_append.mpr (.inr (List.mem_singleton.mpr rfl)), fun order => intercalate_says (heard order)⟩
  generalize lookOut a now none v _ = v at looked ⊢
  obtain ⟨id, x, h, own⟩ := looked
  refine ⟨id, x, changes_out (a := a) (e := .tick) (.then_ (heed_changes _) (proceed_changes _)) ?_, own⟩
  split
  · split
    · exact h
    · unfold abandon; split
      · exact h
      · exact List.mem_append.mpr (.inl h)
  · exact h

theorem onLost_lookouts (call : Nat) (declined : Bool) (s : State) :
    (onLost a now call declined s).lookouts = s.lookouts := by
  have dropped_ : ∀ s : State, (dropThought s).lookouts = s.lookouts := by
    intro s; unfold dropThought abandon; rw [reopen_same]; dsimp only; repeat' split
    all_goals rfl
  have excused : ∀ final (s : State), (excuse a final s).lookouts = s.lookouts := by
    have quiet : ∀ s : State, (apologize a s).lookouts = s.lookouts := by
      intro s; unfold apologize utter; dsimp only; split <;> rfl
    have handed : ∀ reason (s : State), (handOff reason s).lookouts = s.lookouts := by
      intro reason s; unfold handOff abandon; dsimp only; repeat' split
      all_goals rfl
    intro final s; unfold excuse; dsimp only; repeat' split
    all_goals first | rfl | exact (handed _ _).trans (quiet _) | exact quiet _
  unfold onLost
  split
  · rfl
  · dsimp only
    repeat' split
    all_goals first | rfl | exact dropped_ s | exact (excused _ _).trans (dropped_ s)

/-- **A check isn't given up before `pace.watch` is over.** -/
theorem in_time {s : State} (soon : ∀ w ∈ s.lookouts, w.late = true ∨ now < w.since + a.pace.watch) :
    (overdue a now s).lookouts = s.lookouts := by
  have told : ∀ (runs : List Run) (v : State),
      (runs.foldl (fun s r => setAside a r "it took too long" s) v).lookouts = v.lookouts := by
    intro runs
    induction runs with
    | nil => exact fun _ => rfl
    | cons r rest ih => exact fun v => (ih _).trans rfl
  have none_ : (s.lookouts.filter fun w => !w.late && decide (w.since + a.pace.watch ≤ now)) = [] := by
    refine List.filter_eq_nil_iff.mpr fun w hw => ?_
    rcases soon w hw with late | soon
    · simp [late]
    · simp [Nat.not_le.mpr soon]
  unfold overdue
  dsimp only
  generalize late : (if (s.runs.filter _).isEmpty = true then s else _ : State) = v
  have same : v.lookouts = s.lookouts := by rw [← late]; split <;> rfl
  rw [ite_eq_left (by rw [told, same, none_]; rfl)]
  repeat' split
  · rw [onLost_lookouts, told, same]
  · rw [told, same]
  · rw [told, same]

/-- **What a check finds comes first.** If something in `always` can start or be said because of it, the
engine does what `dropped` is about. -/
theorem noticed {s : State} {w : Lookout} {notes : List Note}
    (first : s.lookouts.find? (fun w => w.guess.isNone && w.found.isSome) = some w) (found : w.found = some notes)
    {n : Note} (mem : n ∈ notes) (shows : n.value.data ≠ "false")
    {after : State} (is : after = { notes.foldl (sign a now) s with
      lookouts := (notes.foldl (sign a now) s).lookouts.filter fun x => x.id != w.id })
    (still : after.gone = none)
    (new : (look s.known n.fact).map (fun k => k.value.data) ≠ (look after.known n.fact).map fun k => k.value.data)
    {name : String} (always : name ∈ a.always) (because : a.leads a.depth name n.fact = true)
    (ready : ∃ fact, .start fact ∈ plan a after name ∨ .tell fact ∈ plan a after name) :
    heed a now s = alert after := by
  have called : calls a after n.fact = true := by
    refine List.any_eq_true.mpr ⟨name, always, ?_⟩
    obtain ⟨fact, h | h⟩ := ready <;> simp only [because, Bool.true_and] <;>
      exact List.any_eq_true.mpr ⟨_, h, rfl⟩
  subst is
  dsimp only at still
  unfold heed
  rw [first]
  simp only [found, Option.getD_some]
  rw [ite_eq_right (by simp [still]), ite_eq_left]
  exact List.any_eq_true.mpr ⟨n, List.mem_filter.mpr ⟨mem, bne_iff_ne.mpr new⟩, by simp [shows, called]⟩

/-- What a check finds while the user is still talking comes first once they've finished: before the first word
of the answer, the engine does what `dropped` is about. -/
theorem noticed_later {s : State} {t : Thought} (thinks : s.thought = some t) (heeded : watching s = false)
    (unsaid : ∀ x ∈ s.talk, x.isOf t.id = false) (there : s.person = false) (stays : s.gone = none)
    {f : Fact} (mem : f ∈ a.facts) (how : f.how = .watch)
    {k : Known} (known : look s.known f.name = some k) (shows : k.value.data ≠ "false")
    {name : String} (always : name ∈ a.always) (because : a.leads a.depth name f.name = true)
    {fact : String} (ready : .start fact ∈ plan a (alert s) name ∧ ((Todo.start fact).move a (alert s)).isSome = true
      ∨ .tell fact ∈ plan a (alert s) name ∧ ((Todo.tell fact).move a (alert s)).isSome = true) :
    proceed a now s = alert s := by
  have called : summoned a s = true := by
    unfold summoned
    simp only [there, stays, Bool.not_false, Option.isNone_none, Bool.true_and]
    refine List.any_eq_true.mpr ⟨f, mem, ?_⟩
    simp only [Fact.watched, how, known, Option.map_some, Option.getD_some, Bool.true_and, Bool.and_eq_true]
    refine ⟨bne_iff_ne.mpr shows, List.any_eq_true.mpr ⟨name, always, ?_⟩⟩
    simp only [because, Bool.true_and]
    rcases ready with ⟨h, m⟩ | ⟨h, m⟩ <;> exact List.any_eq_true.mpr ⟨_, h, m⟩
  have fresh_ : (s.talk.any fun x => x.isOf t.id) = false := by simpa using unsaid
  unfold proceed
  simp only [thinks, heeded, fresh_, called, Bool.not_false, Bool.and_self, ↓reduceIte]

/-! ## Out of date -/

theorem look_retired {known : List Known} {facts : List String} {fact : String} (h : fact ∈ facts) :
    look (retire known facts) fact = none := by
  unfold look alive
  split
  · rfl
  · rename_i k found
    have name : k.fact = fact := by simpa using List.find?_some found
    obtain ⟨x, _, rfl⟩ := List.mem_map.mp (List.mem_of_find?_eq_some found)
    have name : x.fact = fact := by split at name <;> exact name
    simp [name, h]

/-- **What a "no" lists as `stale` no longer counts**, whoever it came from, except for values that the
application supplies. -/
theorem stale_gone {r : Run} {reason tell : String} {stale : List String} {s : State} {fact : String}
    (h : fact ∈ stale) (other : ¬a.Supplies fact) :
    look (turnDown a r reason tell stale s).known fact = none := by
  unfold turnDown
  refine look_retired (List.mem_filter.mpr ⟨h, ?_⟩)
  cases find : a.find fact with
  | none => rfl
  | some f =>
    have : f.how ≠ .given := fun how => other ⟨f, find, how⟩
    cases how : f.how <;> simp_all [Fact.supplied]

/-- A value never counts for longer than it `lasts`. -/
theorem expired {s : State} {k : Known} (h : k ∈ (expire a now s).known) {f : Fact} {d : Time}
    (find : a.find k.fact = some f) (lasts : f.lasts = some d) : now ≤ k.since + d := by
  simpa [find, lasts] using (List.mem_filter.mp h).2

end Decorum
