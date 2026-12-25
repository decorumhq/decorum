/-!
# Working things out in order

Facts need each other, and what is known was made from other things that are known. If two facts both need two
others, which both need two more, the number of paths doubles with every level. Definitions like `todo` follow
every path, because that is the simplest way to say what they mean. Right after such a definition comes a faster
one, with a theorem that both always give the same result. The theorem is marked with `@[csimp]`, so Lean compiles
the faster one, and `Render.Extract` translates it.

The faster ones first sort the names, so that each comes after everything it needs. Then a single loop is enough, in
which every name is worked out once.
-/

namespace Decorum

/-- A name and the names that it needs. -/
structure Links where
  name : String
  needs : List String
deriving Repr, DecidableEq

abbrev Web := List Links

/-- `names` are sorted: each comes after everything it needs. `left` has the ones that are still missing
something. -/
structure Order where
  names : List String := []
  left : Web := []
deriving Repr, DecidableEq

/-- Goes through everything in `left` once. The next time, it goes through the rest in the opposite direction, so
it's fast no matter if a list starts or ends with what the others need. -/
def Order.pass (o : Order) : Order :=
  o.left.foldl (fun o x =>
    if x.needs.all fun n => o.names.contains n then { o with names := o.names ++ [x.name] }
    else { o with left := x :: o.left }) { o with left := [] }

/-- Sorts the names of `web`. The ones in `left` need themselves, directly or through others, or they need such a
name. -/
def Web.order (web : Web) : Order :=
  web.foldl (fun o _ => if o.left.isEmpty then o else o.pass) { left := web }

/-- `names` without the ones in `seen` and without repeats. -/
def unseen (seen names : List String) : List String :=
  names.foldl (fun all x => if seen.contains x || all.contains x then all else all ++ [x]) []

theorem mem_unseen {seen names : List String} {x : String} : x ∈ unseen seen names ↔ x ∈ names ∧ x ∉ seen := by
  suffices ∀ (names all : List String), x ∈ names.foldl (fun all x =>
      if seen.contains x || all.contains x then all else all ++ [x]) all ↔ x ∈ all ∨ (x ∈ names ∧ x ∉ seen) by
    simpa [unseen] using this names []
  intro names
  induction names with
  | nil => simp
  | cons y names ih =>
    intro all
    rw [List.foldl_cons, ih]
    split <;> rename_i h <;> simp only [Bool.or_eq_true, List.contains_iff_mem, not_or] at h
    · by_cases e : x = y
      · subst e; rcases h with h | h <;> simp [h]
      · simp [e]
    · by_cases e : x = y
      · subst e; simp [h.1]
      · simp [e]

/-! ## The order is right -/

/-- Each of the names comes after everything it needs. -/
inductive Web.InOrder (web : Web) : List String → Prop
  | nil : web.InOrder []
  | add {names : List String} {x : String} {needs : List String} :
      web.InOrder names → ⟨x, needs⟩ ∈ web → (∀ n ∈ needs, n ∈ names) → web.InOrder (names ++ [x])

/-- What is true while the names are sorted and `rest` hasn't been looked at in this pass. -/
structure Order.Sound (web : Web) (o : Order) (rest : Web) : Prop where
  sorted : web.InOrder o.names
  known : ∀ x, x ∈ o.left ∨ x ∈ rest → x ∈ web
  all : ∀ x ∈ web, x.name ∈ o.names ∨ x ∈ o.left ∨ x ∈ rest
  size : o.names.length + o.left.length + rest.length = web.length

/-- Everything in `left` needs something that isn't in `names`. -/
def Order.Stuck (o : Order) : Prop := ∀ x ∈ o.left, ∃ n ∈ x.needs, n ∉ o.names

private def Order.look (o : Order) (x : Links) : Order :=
  if x.needs.all fun n => o.names.contains n then { o with names := o.names ++ [x.name] } else { o with left := x :: o.left }

private theorem Order.pass_eq (o : Order) : o.pass = o.left.foldl Order.look { o with left := [] } := rfl

private theorem Order.Sound.look {web rest : Web} {o : Order} {x : Links} (h : o.Sound web (x :: rest)) :
    (o.look x).Sound web rest := by
  unfold Order.look
  split
  · rename_i ready
    refine ⟨.add h.sorted (h.known x (.inr (by simp))) (by simpa using ready), fun y hy => h.known y ?_, fun y hy => ?_, ?_⟩
    · rcases hy with hy | hy <;> simp [hy]
    · rcases h.all y hy with h | h | h
      · simp [h]
      · simp [h]
      · rcases List.mem_cons.mp h with rfl | h <;> simp [h]
    · have := h.size; simp at this ⊢; omega
  · refine ⟨h.sorted, fun y hy => h.known y ?_, fun y hy => ?_, ?_⟩
    · rcases hy with hy | hy
      · rcases List.mem_cons.mp hy with rfl | hy <;> simp [*]
      · simp [hy]
    · rcases h.all y hy with h | h | h
      · simp [h]
      · simp [h]
      · rcases List.mem_cons.mp h with rfl | h <;> simp [h]
    · have := h.size; simp at this ⊢; omega

private theorem Order.Sound.looks {web : Web} : ∀ {l : Web} {o : Order}, o.Sound web l → (l.foldl Order.look o).Sound web []
  | [], _, h => h
  | _ :: _, _, h => by rw [List.foldl_cons]; exact Order.Sound.looks h.look

theorem Order.Sound.pass {web : Web} {o : Order} (h : o.Sound web []) : o.pass.Sound web [] := by
  rw [Order.pass_eq]
  refine Order.Sound.looks (l := o.left) ⟨h.sorted, fun x hx => h.known x (by simpa using hx), fun x hx => ?_, ?_⟩
  · simpa using h.all x hx
  · have := h.size; simp at this ⊢; omega

private theorem Order.look_ready {o : Order} {x : Links} (h : ∀ n ∈ x.needs, n ∈ o.names) :
    o.look x = { o with names := o.names ++ [x.name] } := by
  unfold Order.look; simp only [List.all_eq_true, List.contains_iff_mem]; rw [ite_eq_left h]

private theorem Order.look_blocked {o : Order} {x : Links} (h : ∃ n ∈ x.needs, n ∉ o.names) :
    o.look x = { o with left := x :: o.left } := by
  unfold Order.look; simp only [List.all_eq_true, List.contains_iff_mem]
  rw [ite_eq_right]; intro all; obtain ⟨n, hn, h⟩ := h; exact h (all n hn)

private theorem Order.looks_length : ∀ (l : Web) (o : Order),
    (l.foldl Order.look o).left.length ≤ o.left.length + l.length
  | [], _ => by simp
  | x :: l, o => by
    have := Order.looks_length l (o.look x)
    have : (o.look x).left.length ≤ o.left.length + 1 := by unfold Order.look; split <;> simp
    simp only [List.foldl_cons, List.length_cons]; omega

/-- If nothing is ready, a pass changes nothing. -/
private theorem Order.looks_blocked : ∀ (l : Web) (o : Order), (∀ x ∈ l, ∃ n ∈ x.needs, n ∉ o.names) →
    l.foldl Order.look o = { o with left := l.reverse ++ o.left }
  | [], _, _ => rfl
  | x :: l, o, h => by
    rw [List.foldl_cons, Order.look_blocked (h x (by simp)), Order.looks_blocked l { o with left := x :: o.left } fun y hy => h y (by simp [hy])]
    simp

/-- If something is ready, there's less to do after a pass. -/
private theorem Order.looks_ready : ∀ (l : Web) (o : Order), (∃ x ∈ l, ∀ n ∈ x.needs, n ∈ o.names) →
    (l.foldl Order.look o).left.length < o.left.length + l.length
  | x :: l, o, h => by
    rw [List.foldl_cons]
    by_cases ready : ∀ n ∈ x.needs, n ∈ o.names
    · have := Order.looks_length l (o.look x)
      rw [Order.look_ready ready] at this ⊢
      simp only [List.length_cons] at this ⊢; omega
    · obtain ⟨y, hy, all⟩ := h
      have blocked := Order.look_blocked (by simpa using ready)
      have hy : y ∈ l := (List.mem_cons.mp hy).resolve_left fun e => ready (e ▸ all)
      have := Order.looks_ready l (o.look x) ⟨y, hy, by rw [blocked]; exact all⟩
      rw [blocked] at this ⊢
      simp only [List.length_cons] at this ⊢; omega

private theorem Order.Stuck.pass {o : Order} (stuck : o.Stuck) : o.pass.Stuck := by
  rw [Order.pass_eq, Order.looks_blocked o.left { o with left := [] } stuck]
  intro x hx; exact stuck x (by simpa using hx)

private theorem Order.pass_progress (o : Order) : o.pass.Stuck ∨ o.pass.left.length < o.left.length := by
  rw [Order.pass_eq]
  by_cases stuck : o.Stuck
  · exact .inl stuck.pass
  · have := Order.looks_ready o.left { o with left := [] } (by simpa [Order.Stuck] using stuck)
    exact .inr (by simpa using this)

private theorem Web.order_after {web : Web} : ∀ (counter : Web) (o : Order), o.Sound web [] →
    (o.Stuck ∨ o.left.length ≤ counter.length) →
    let last := counter.foldl (fun o _ => if o.left.isEmpty then o else o.pass) o
    last.Sound web [] ∧ last.Stuck
  | [], o, sound, h => ⟨sound, h.elim id fun h x hx => by simp at h; simp [h] at hx⟩
  | _ :: counter, o, sound, h => by
    rw [List.foldl_cons]
    split
    · rename_i empty
      exact Web.order_after counter o sound (.inr (by simp [List.isEmpty_iff.mp empty]))
    · refine Web.order_after counter o.pass sound.pass ?_
      rcases o.pass_progress with stuck | less
      · exact .inl stuck
      · rcases h with stuck | h
        · exact .inl (Order.Stuck.pass stuck)
        · simp only [List.length_cons] at h
          exact .inr (by omega)

theorem Web.order_sound (web : Web) : web.order.Sound web [] ∧ web.order.Stuck :=
  Web.order_after web { left := web } ⟨.nil, by simp, by simp, by simp⟩ (.inr (Nat.le_refl _))

theorem Web.InOrder.mem {web : Web} {names : List String} (h : web.InOrder names) {x : String} (hx : x ∈ names) :
    ∃ needs, ⟨x, needs⟩ ∈ web := by
  induction h with
  | nil => simp at hx
  | add _ mem _ ih =>
    rcases List.mem_append.mp hx with hx | hx
    · exact ih hx
    · rw [List.mem_singleton.mp hx]; exact ⟨_, mem⟩

/-- Working through sorted names one by one gives the same as the search that follows every path. `value fuel x` is
what the search finds for `x`, and `get found x` is what has been worked out for it. It's enough to show this for
one name (`one`), given that it's true for everything that the name needs. With `more`, the search has to have
that much fuel left at the end. -/
theorem Web.InOrder.fold {σ β : Type} {web : Web} (more : Nat) {value : Nat → String → β} {get : σ → String → β}
    {add : σ → String → σ} {start : σ} (other : ∀ found x y, y ≠ x → get (add found x) y = get found y)
    (one : ∀ names found x needs, web.InOrder names → ⟨x, needs⟩ ∈ web → (∀ n ∈ needs, n ∈ names) →
      (∀ n ∈ names, ∀ fuel, names.length + more ≤ fuel → get found n = value fuel n) →
      (∀ n, n ∉ names → get found n = get start n) →
      ∀ fuel, names.length + more ≤ fuel → get (add found x) x = value (fuel + 1) x)
    {names : List String} (h : web.InOrder names) :
    (∀ x ∈ names, ∀ fuel, names.length + more ≤ fuel → get (names.foldl add start) x = value fuel x)
      ∧ ∀ x, x ∉ names → get (names.foldl add start) x = get start x := by
  induction h with
  | nil => simp
  | @add names z needs before mem ready ih =>
    simp only [List.foldl_append, List.foldl_cons, List.foldl_nil, List.length_append, List.length_singleton]
    constructor
    · intro x hx fuel enough
      obtain ⟨fuel, rfl⟩ : ∃ n, fuel = n + 1 := ⟨fuel - 1, by omega⟩
      by_cases e : x = z
      · subst e; exact one names _ x needs before mem ready ih.1 ih.2 fuel (by omega)
      · rw [other _ _ _ e]
        exact ih.1 x ((List.mem_append.mp hx).resolve_right (by simpa using e)) _ (by omega)
    · intro x hx
      simp only [List.mem_append, List.mem_singleton, not_or] at hx
      rw [other _ _ _ hx.2]; exact ih.2 x hx.1

/-- If nothing is left, every name of the web has been sorted. -/
theorem Web.order_all {web : Web} (h : web.order.left.isEmpty = true) {x : Links} (hx : x ∈ web) :
    x.name ∈ web.order.names := by
  rcases web.order_sound.1.all x hx with h' | h' | h'
  · exact h'
  · simp [List.isEmpty_iff.mp h] at h'
  · simp at h'

theorem Web.order_size (web : Web) : web.order.names.length ≤ web.length := by
  have := web.order_sound.1.size; simp at this; omega

/-! ## Lists -/

theorem any_congr {p q : α → Bool} {l : List α} (h : ∀ x ∈ l, p x = q x) : l.any p = l.any q := by
  induction l with
  | nil => rfl
  | cons x l ih => simp only [List.any_cons, h x (by simp), ih fun y hy => h y (by simp [hy])]

theorem all_congr {p q : α → Bool} {l : List α} (h : ∀ x ∈ l, p x = q x) : l.all p = l.all q := by
  induction l with
  | nil => rfl
  | cons x l ih => simp only [List.all_cons, h x (by simp), ih fun y hy => h y (by simp [hy])]

theorem find?_congr {p q : α → Bool} {l : List α} (h : ∀ x ∈ l, p x = q x) : l.find? p = l.find? q := by
  induction l with
  | nil => rfl
  | cons x l ih => simp only [List.find?_cons, h x (by simp), ih fun y hy => h y (by simp [hy])]

/-- These two are only for proofs. The generator can't translate generic functions. -/
def addNew [BEq α] (all : List α) (x : α) : List α := if all.any fun y => y == x then all else all ++ [x]
def dedup [BEq α] (l : List α) : List α := l.foldl addNew []

theorem mem_addNew [BEq α] [LawfulBEq α] {all : List α} {x y : α} : y ∈ addNew all x ↔ y ∈ all ∨ y = x := by
  unfold addNew; split
  · rename_i h; simp only [List.any_eq_true, beq_iff_eq] at h
    obtain ⟨z, hz, rfl⟩ := h
    constructor
    · exact .inl
    · rintro (h | rfl) <;> assumption
  · simp

theorem mem_foldl_addNew [BEq α] [LawfulBEq α] {y : α} : ∀ {l all : List α}, y ∈ l.foldl addNew all ↔ y ∈ all ∨ y ∈ l
  | [], all => by simp
  | x :: l, all => by rw [List.foldl_cons, mem_foldl_addNew, mem_addNew]; simp [or_assoc]

theorem mem_dedup [BEq α] [LawfulBEq α] {l : List α} {y : α} : y ∈ dedup l ↔ y ∈ l := by simp [dedup, mem_foldl_addNew]

theorem any_dedup [BEq α] [LawfulBEq α] (l : List α) (p : α → Bool) : (dedup l).any p = l.any p := by
  rw [Bool.eq_iff_iff]; simp [List.any_eq_true, mem_dedup]

/-- Adding a list and then the same things without repeats makes no difference. -/
theorem foldl_dedup [BEq α] [LawfulBEq α] (l all : List α) : (dedup l).foldl addNew all = l.foldl addNew all := by
  suffices ∀ (l seen : List α), (l.foldl addNew seen).foldl addNew all = l.foldl addNew (seen.foldl addNew all) by
    simpa [dedup] using this l []
  intro l
  induction l with
  | nil => intro seen; rfl
  | cons x l ih =>
    intro seen
    rw [List.foldl_cons, List.foldl_cons, ih]
    congr 1
    unfold addNew
    split
    · rename_i h
      simp only [List.any_eq_true, beq_iff_eq] at h
      obtain ⟨z, hz, rfl⟩ := h
      have : z ∈ seen.foldl addNew all := mem_foldl_addNew.mpr (.inr hz)
      exact (ite_eq_left (by simp only [List.any_eq_true, beq_iff_eq]; exact ⟨z, this, rfl⟩)).symm
    · rw [List.foldl_append]; rfl

theorem dedup_flatMap [BEq α] [LawfulBEq α] {f g : β → List α} : ∀ {l : List β}, (∀ x ∈ l, dedup (f x) = dedup (g x)) →
    dedup (l.flatMap f) = dedup (l.flatMap g) := by
  intro l h
  suffices ∀ (l : List β) (all : List α), (∀ x ∈ l, dedup (f x) = dedup (g x)) →
      (l.flatMap f).foldl addNew all = (l.flatMap g).foldl addNew all from this l [] h
  intro l
  induction l with
  | nil => intros; rfl
  | cons x l ih =>
    intro all h
    rw [List.flatMap_cons, List.flatMap_cons, List.foldl_append, List.foldl_append,
      ← foldl_dedup (f x), h x (by simp), foldl_dedup, ih _ fun y hy => h y (by simp [hy])]

theorem dedup_idem [BEq α] [LawfulBEq α] (l : List α) : dedup (dedup l) = dedup l := foldl_dedup l []

theorem isEmpty_dedup [BEq α] [LawfulBEq α] (l : List α) : (dedup l).isEmpty = l.isEmpty := by
  cases l with
  | nil => rfl
  | cons x l =>
    have : x ∈ dedup (x :: l) := mem_dedup.mpr (by simp)
    cases h : dedup (x :: l) with
    | nil => simp [h] at this
    | cons => rfl

end Decorum
