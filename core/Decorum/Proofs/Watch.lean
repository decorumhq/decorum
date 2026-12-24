import Decorum.Proofs.Guarantees

/-!
# Watching

A separate model call reads what the user says and looks for the agent's `watch` facts. The answer is held back
until that check is done, has taken too long, or turns out to be about words that the user hasn't said. Only the
result of such a check can say that a `watch` fact applies.
-/

namespace Decorum
variable {a : Agent}

/-- The check `id` no longer holds anything back: its result came in, it took too long, or it was for words
that the user didn't say after all. -/
def Through (log : List Entry) (id : Nat) : Prop :=
  (∃ found, .took (.sensed id found) ∈ log) ∨ .did (.missed id) ∈ log ∨ .did (.forget id) ∈ log

/-- The words of the main model are only said when no check that was started holds them back any more. -/
def HeldBack (before : List Entry) : Entry → Prop
  | .did (.say call _) => (∃ prompt x, .did (.think call prompt x) ∈ before) →
      ∀ id x, .did (.watch id x) ∈ before → Through before id
  | _ => True

theorem Through.mono {log more : List Entry} {id : Nat} (h : Through log id) (sub : log ⊆ more) :
    Through more id := by
  rcases h with ⟨found, h⟩ | h | h
  · exact .inl ⟨found, sub h⟩
  · exact .inr (.inl (sub h))
  · exact .inr (.inr (sub h))

structure Watchful (log : List Entry) (s : State) : Prop where
  calls : ∀ call prompt x, .did (.think call prompt x) ∈ log → call < s.nextId
  pending : ∀ id x, .did (.watch id x) ∈ log →
    (∃ w ∈ s.lookouts, w.id = id ∧ w.late = false) ∨ Through log id
  reported : ∀ w ∈ s.lookouts, ∀ found, w.found = some found → .took (.sensed w.id found) ∈ log
  past : Past HeldBack log

/-- Adding an entry is fine if it neither calls the model nor starts a check. -/
theorem Watchful.more {log : List Entry} {s : State} (h : Watchful log s) (x : Entry)
    (think : ∀ call prompt y, x ≠ .did (.think call prompt y)) (watch : ∀ id y, x ≠ .did (.watch id y))
    (held : HeldBack log x) : Watchful (log ++ [x]) s := by
  have sub : log ⊆ log ++ [x] := List.subset_append_left _ _
  constructor
  case calls =>
    intro call prompt y hy
    rcases List.mem_append.mp hy with hy | hy
    · exact h.calls call prompt y hy
    · exact absurd (List.mem_singleton.mp hy).symm (think _ _ _)
  case pending =>
    intro id y hy
    rcases List.mem_append.mp hy with hy | hy
    · exact (h.pending id y hy).imp_right fun t => t.mono sub
    · exact absurd (List.mem_singleton.mp hy).symm (watch _ _)
  case reported => exact fun w hw found hf => sub (h.reported w hw found hf)
  case past => exact h.past.snoc held

theorem Watchful.same {log : List Entry} {s t : State} (h : Watchful log s) (ids : s.nextId ≤ t.nextId)
    (lookouts : t.lookouts = s.lookouts) : Watchful log t where
  calls call prompt x hx := Nat.lt_of_lt_of_le (h.calls call prompt x hx) ids
  pending := by rw [lookouts]; exact h.pending
  reported := by rw [lookouts]; exact h.reported
  past := h.past

theorem change_watchful {e : Event} {n : Nat} {before : List Entry} {s t : State}
    (h : Watchful (during before e s) s) (c : Change a e n s t) : Watchful (during before e t) t := by
  have out : ∀ x ∈ s.out, .did x ∈ during before e s := by
    intro x hx; unfold during; simp [hx]
  have more : ∀ {x : Effect} {t : State}, t.out = s.out ++ [x] →
      during before e t = during before e s ++ [.did x] := by
    intro x t same; unfold during; rw [same]; exact during_did _ _ _ _
  have quiet : ∀ {t : State}, t.out = s.out → during before e t = during before e s := by
    intro t same; unfold during; rw [same]
  cases c with
  | other same => rw [quiet same.out]; exact h.same (Nat.le_of_eq same.nextId.symm) same.lookouts
  | signal _ x minor =>
    rw [more rfl]
    exact (h.more (.did x) (by rintro _ _ _ ⟨⟩; cases minor) (by rintro _ _ ⟨⟩; cases minor)
      (by unfold HeldBack; split <;> simp_all [Effect.minor])).same (Nat.le_refl _) rfl
  | handoff _ reason near =>
    rw [more rfl]
    exact (h.more (.did (.handoff reason)) (by simp) (by simp) trivial).same (Nat.le_refl _) rfl
  | number _ n up => exact h.same up rfl
  | say _ x silent ours id exact_ =>
    -- The id of an exact line is never the id of a model call.
    rw [more rfl]
    refine (h.more (.did (.say x.id x.text)) (by simp) (by simp) ?_).same (Nat.le_refl _) rfl
    rintro ⟨prompt, y, asked⟩
    have := h.calls _ _ _ asked
    omega
  | voice _ id text silent heeded =>
    rw [more rfl]
    refine (h.more (.did (.say id text)) (by simp) (by simp) ?_).same (Nat.le_refl _) rfl
    intro _ w y hy
    refine (h.pending w y hy).resolve_left ?_
    rintro ⟨l, hl, _, soon⟩
    have := List.any_eq_false.mp heeded l hl
    simp [soon] at this
  | launch _ f r known read find id name new met own real acts looks =>
    rw [more rfl]
    exact (h.more (.did (.run r.id f.name r.inputs)) (by simp) (by simp) trivial).same (Nat.le_succ _) rfl
  | think _ x prompt y unread blank question fresh =>
    rw [more rfl]
    have sub : during before e s ⊆ during before e s ++ [.did (.think x.id prompt y)] :=
      List.subset_append_left _ _
    exact {
      calls := by
        intro call p z hz
        rcases List.mem_append.mp hz with hz | hz
        · exact h.calls call p z hz
        · cases List.mem_singleton.mp hz; exact fresh
      pending := by
        intro id z hz
        rcases List.mem_append.mp hz with hz | hz
        · exact (h.pending id z hz).imp_right fun t => t.mono sub
        · cases List.mem_singleton.mp hz
      reported := fun w hw found hf => sub (h.reported w hw found hf)
      past := h.past.snoc trivial }
  | lookOut _ w x blank soon =>
    rw [more rfl]
    have sub : during before e s ⊆ during before e s ++ [.did (.watch w.id x)] :=
      List.subset_append_left _ _
    exact {
      calls := by
        intro call p z hz
        rcases List.mem_append.mp hz with hz | hz
        · exact h.calls call p z hz
        · cases List.mem_singleton.mp hz
      pending := by
        intro id z hz
        rcases List.mem_append.mp hz with hz | hz
        · rcases h.pending id z hz with ⟨l, hl, same, still⟩ | through
          · exact .inl ⟨l, List.mem_append.mpr (.inl hl), same, still⟩
          · exact .inr (through.mono sub)
        · cases List.mem_singleton.mp hz
          exact .inl ⟨w, by simp, rfl, soon⟩
      reported := by
        intro l hl found hf
        rcases List.mem_append.mp hl with hl | hl
        · exact sub (h.reported l hl found hf)
        · rw [List.mem_singleton.mp hl, blank] at hf; cases hf
      past := h.past.snoc trivial }
  | look _ ws reported kept =>
    have now_ : .took e ∈ during before e s := by simp [during]
    exact {
      calls := h.calls, past := h.past
      pending := by
        intro id z hz
        rcases h.pending id z hz with ⟨l, hl, rfl, still⟩ | through
        · rcases kept l hl still with ⟨x, hx, same, soon⟩ | gone | gone | ⟨x, hx, same, some_⟩ | ⟨found, event⟩
          · exact .inl ⟨x, hx, same, soon⟩
          · exact .inr (.inr (.inr (out _ gone)))
          · exact .inr (.inr (.inl (out _ gone)))
          · obtain ⟨found, hf⟩ := Option.isSome_iff_exists.mp some_
            exact .inr (.inl ⟨found, by rw [← same]; exact h.reported x hx found hf⟩)
          · exact .inr (.inl ⟨found, by rw [← event]; exact now_⟩)
        · exact .inr through
      reported := by
        intro w hw found hf
        rcases reported w hw found hf with ⟨x, hx, id, same⟩ | event
        · rw [← id]; exact h.reported x hx found same
        · rw [← event]; exact now_ }
  | _ => exact h.same (Nat.le_refl _) rfl

/-- **An answer waits until the user's words have been checked.** The words of the main model are only said
when the result of every check that was started up to then has come in, unless the check took longer than
`pace.watch` or was for words that the user turned out not to have said. This is true for any events in any
order. -/
theorem held_back {events : List (Time × Event)} {before : List Entry} {call : Nat} {text : String}
    (said : before ++ [.did (.say call text)] <+: (play a events).2)
    {prompt : Prompt} {x : Option Exchange} (own : .did (.think call prompt x) ∈ before)
    {id : Nat} {y : Exchange} (watched : .did (.watch id y) ∈ before) : Through before id := by
  have := (play_induction (a := a) (I := Watchful) (J := fun log e _ s => Watchful (during log e s) s)
    ⟨by simp, by simp, by simp, .nil⟩
    (by
      intro log e s h
      rw [during_first rfl]
      exact (h.more (.took e) (by simp) (by simp) trivial).same (Nat.le_refl _) rfl)
    (fun _ _ _ _ _ _ h c => change_watchful h c) (fun _ _ _ _ _ h => h) events).past _ _ said
  exact this ⟨prompt, x, own⟩ id y watched

/-- **The answer is dropped when a check finds something.** When something in `always` can now be done, the
answer that was being prepared is gone, nothing that was on its way is still going to be said, and no open
question is in the way of what comes first. -/
theorem dropped (s : State) (quiet : s.person = false) :
    (alert s).thought = none ∧ (alert s).question = none ∧ audible (alert s) = false := by
  refine ⟨?_, rfl, ?_⟩
  · unfold alert withdraw untold dropThought abandon
    rw [reopen_same]
    dsimp only
    repeat' split
    all_goals simp_all
  · unfold alert
    dsimp only
    split
    · unfold withdraw untold audible
      simp
    · rename_i h
      have : (dropThought s).person = false := by
        unfold dropThought abandon
        rw [reopen_same]
        dsimp only
        repeat' split
        all_goals simp_all
      simpa [this, audible] using h

end Decorum
