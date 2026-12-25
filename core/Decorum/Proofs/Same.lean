import Decorum.Proofs.Json

/-!
# The order of the fields makes no difference

`Json.sorted` is the same text for two values exactly if one becomes the other by moving fields around in their objects.
-/

namespace Decorum
namespace Json
open Text

open scoped List

/-- One value becomes the other by moving fields around in their objects, at any depth. -/
inductive Alike : Json → Json → Prop
  | refl (a : Json) : Alike a a
  | trans {a b c : Json} : Alike a b → Alike b c → Alike a c
  | moved {a b : List (String × Json)} : a ~ b → Alike (obj a) (obj b)
  | field {a b : Json} (before : List (String × Json)) (name : String) (after : List (String × Json)) :
      Alike a b → Alike (obj (before ++ (name, a) :: after)) (obj (before ++ (name, b) :: after))
  | item {a b : Json} (before after : List Json) : Alike a b → Alike (list (before ++ a :: after)) (list (before ++ b :: after))

theorem Alike.symm {a b : Json} (h : Alike a b) : Alike b a := by
  induction h with
  | refl a => exact .refl a
  | trans _ _ x y => exact .trans y x
  | moved perm => exact .moved perm.symm
  | field before name after _ ih => exact .field before name after ih
  | item before after _ ih => exact .item before after ih

/-! ## Sorting -/

/-- Sorted, the same texts are always the same list. -/
theorem sorted_perm {a b : List String} (h : a ~ b) : Text.sorted a = Text.sorted b := by
  have order (texts : List String) : (Text.sorted texts).Pairwise fun x y => x ≤ y := by
    have := List.pairwise_mergeSort (le := fun a b : String => decide (a ≤ b))
      (by intro a b c x y; simp only [decide_eq_true_eq] at *; exact Std.le_trans x y)
      (by intro a b; simp only [Bool.or_eq_true, decide_eq_true_eq]; exact Std.le_total) texts
    exact this.imp fun h => by simpa using h
  refine List.Perm.eq_of_pairwise (le := fun x y => x ≤ y) (fun a b _ _ x y => Std.le_antisymm x y) (order a) (order b) ?_
  exact ((List.mergeSort_perm a _).trans h).trans (List.mergeSort_perm b _).symm

/-- Every order of the written fields is an order of the fields. -/
theorem perm_of_map {α β : Type} {f : α → β} {xs : List α} {ys : List β} (h : xs.map f ~ ys) : ∃ zs, xs ~ zs ∧ zs.map f = ys := by
  generalize same : xs.map f = l at h
  induction h generalizing xs with
  | nil => exact ⟨xs, .refl _, same⟩
  | @cons y l l' _ ih =>
    cases xs with
    | nil => simp at same
    | cons x xs =>
      simp only [List.map_cons, List.cons.injEq] at same
      obtain ⟨zs, perm, rfl⟩ := ih same.2
      exact ⟨x :: zs, .cons x perm, by simp [same.1]⟩
  | swap y z l =>
    match xs, same with
    | a :: b :: xs, same =>
      simp only [List.map_cons, List.cons.injEq] at same
      exact ⟨b :: a :: xs, .swap b a xs, by simp [same]⟩
  | trans _ _ ih₁ ih₂ =>
    obtain ⟨zs, perm, same⟩ := ih₁ same
    obtain ⟨zs', perm', same'⟩ := ih₂ same
    exact ⟨zs', perm.trans perm', same'⟩

theorem sorted_list (items : List Json) : (list items).sorted = "[" ++ ",".intercalate (items.map fun item => item.sorted) ++ "]" := by
  rw [Json.sorted]

theorem sorted_obj (fields : List (String × Json)) : (obj fields).sorted
    = "{" ++ ",".intercalate (Text.sorted (fields.map fun field => Text.quote field.1 ++ ":" ++ field.2.sorted)) ++ "}" := by
  rw [Json.sorted]

theorem alike_sorted {a b : Json} (h : Alike a b) : a.sorted = b.sorted := by
  induction h with
  | refl a => rfl
  | trans _ _ x y => exact x.trans y
  | moved perm => rw [sorted_obj, sorted_obj, sorted_perm (perm.map _)]
  | field before name after _ ih => rw [sorted_obj, sorted_obj]; simp only [List.map_append, List.map_cons, ih]
  | item before after _ ih => rw [sorted_list, sorted_list]; simp only [List.map_append, List.map_cons, ih]

/-! ## The other direction -/

/-- `b` is `a` with sorted fields. -/
def Sorts (a b : Json) : Prop := Alike a b ∧ b.text = a.sorted ∧ ∀ room, Proper room a → Proper room b

theorem items_sort {items : List Json} (all : ∀ item ∈ items, ∃ b, Sorts item b) (before : List Json) :
    ∃ others, Alike (list (before ++ items)) (list (before ++ others)) ∧ (others.map fun item => item.text) = (items.map fun item => item.sorted) ∧
      ∀ room, (∀ item ∈ items, Proper room item) → ∀ item ∈ others, Proper room item := by
  induction items generalizing before with
  | nil => exact ⟨[], .refl _, rfl, fun _ h => h⟩
  | cons a rest ih =>
    obtain ⟨b, alike, text, proper⟩ := all a (by simp)
    obtain ⟨others, alike', texts, propers⟩ := ih (fun item mem => all item (by simp [mem])) (before ++ [b])
    refine ⟨b :: others, (Alike.item before rest alike).trans (by simpa using alike'), by simp [text, texts], ?_⟩
    intro room h item mem
    rcases List.mem_cons.mp mem with rfl | mem
    · exact proper room (h a (by simp))
    · exact propers room (fun item mem => h item (by simp [mem])) item mem

theorem fields_sort {fields : List (String × Json)} (all : ∀ field ∈ fields, ∃ b, Sorts field.2 b) (before : List (String × Json)) :
    ∃ others, Alike (obj (before ++ fields)) (obj (before ++ others)) ∧
      (others.map fun field => Text.quote field.1 ++ ":" ++ field.2.text) = (fields.map fun field => Text.quote field.1 ++ ":" ++ field.2.sorted) ∧
      ∀ room, (∀ field ∈ fields, Proper room field.2) → ∀ field ∈ others, Proper room field.2 := by
  induction fields generalizing before with
  | nil => exact ⟨[], .refl _, rfl, fun _ h => h⟩
  | cons a rest ih =>
    obtain ⟨name, a⟩ := a
    obtain ⟨b, alike, text, proper⟩ := all (name, a) (by simp)
    obtain ⟨others, alike', texts, propers⟩ := ih (fun field mem => all field (by simp [mem])) (before ++ [(name, b)])
    refine ⟨(name, b) :: others, (Alike.field before name rest alike).trans (by simpa using alike'), by simp [text, texts], ?_⟩
    intro room h field mem
    rcases List.mem_cons.mp mem with rfl | mem
    · exact proper room (h (name, a) (by simp))
    · exact propers room (fun field mem => h field (by simp [mem])) field mem

theorem sorts (a : Json) : ∃ b, Sorts a b := by
  match a with
  | null | bool _ | num _ | str _ => exact ⟨_, .refl _, by rw [Json.sorted]; all_goals nofun, fun _ h => h⟩
  | list items =>
    obtain ⟨others, alike, texts, proper⟩ := items_sort (fun item _ => sorts item) []
    refine ⟨list others, alike, by rw [sorted_list, Json.text, texts], fun room h => ?_⟩
    cases h with
    | list all => exact .list (proper _ all)
  | obj fields =>
    obtain ⟨others, alike, texts, proper⟩ := fields_sort (fun field _ => sorts field.2) []
    obtain ⟨moved, perm, order⟩ := perm_of_map (List.mergeSort_perm (others.map fun field => Text.quote field.1 ++ ":" ++ field.2.text) _).symm
    refine ⟨obj moved, alike.trans (.moved perm), by rw [sorted_obj, Json.text, order, texts]; rfl, fun room h => ?_⟩
    cases h with
    | obj all => exact .obj fun field mem => proper _ all field (perm.mem_iff.mpr mem)
termination_by sizeOf a

/-- Two values with the same text are the same. -/
theorem text_injective {a b : Json} (p : Proper deepest a) (q : Proper deepest b) (h : a.text = b.text) : a = b := by
  have one := (value_reads p (t := {}) (r := {}) rfl rfl rfl rfl (by simp [seen, Tokens.all])).2
  have two := (value_reads q (t := {}) (r := {}) rfl rfl rfl rfl (by simp [seen, Tokens.all])).2
  rw [h, two] at one
  exact (congrArg Reader.result one).symm

/-- `same` says yes exactly if the values differ in nothing but the order of their fields. -/
theorem same_iff {a b : Json} (p : Proper deepest a) (q : Proper deepest b) : same a b = true ↔ Alike a b := by
  rw [same, beq_iff_eq]
  refine ⟨fun h => ?_, alike_sorted⟩
  obtain ⟨a', alike, text, proper⟩ := sorts a
  obtain ⟨b', alike', text', proper'⟩ := sorts b
  have := text_injective (proper _ p) (proper' _ q) (by rw [text, text', h])
  exact alike.trans (this ▸ alike'.symm)

end Json
end Decorum
