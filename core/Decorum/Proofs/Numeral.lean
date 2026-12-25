import Decorum.Proofs.Json

/-!
# Numbers that were written are read as the same number
-/

namespace Decorum
namespace Numeral
open Text Json

/-! ## The parts of a number -/

def Digits (letters : List Char) : Prop := ∀ c ∈ letters, isDigit c.toNat = true

theorem onlyDigits_ofList (letters : List Char) : onlyDigits (String.ofList letters) = true ↔ letters ≠ [] ∧ Digits letters := by
  simp [onlyDigits, codes_ofList, Digits]

theorem digit_unmarked {c : Char} (h : isDigit c.toNat = true) : c ∉ "-+.eE".toList := by
  intro bad
  simp at bad
  rcases bad with rfl | rfl | rfl | rfl | rfl <;> revert h <;> decide

/-- The pieces of a number. -/
def parts (letters : List Char) : List String := cut.closed (letters.foldr (cut "-+.eE".toList) ([], []))

theorem pieces_ofList (letters : List Char) : Text.pieces (String.ofList letters) "-+.eE" = parts letters := by
  simp [Text.pieces, parts]

theorem cut_digits {run : List Char} (digits : Digits run) (st : List Char × List String) :
    run.foldr (cut "-+.eE".toList) st = (run ++ st.1, st.2) := by
  induction run with
  | nil => rfl
  | cons c run ih =>
    have clean := digit_unmarked (digits c (by simp))
    rw [List.foldr_cons, ih fun d mem => digits d (by simp [mem])]
    unfold cut
    rw [ite_eq_right (by simpa using clean)]
    rfl

theorem parts_digits {run : List Char} (digits : Digits run) (some_ : run ≠ []) : parts run = [String.ofList run] := by
  obtain ⟨c, rest, rfl⟩ := List.exists_cons_of_ne_nil some_
  rw [parts, cut_digits digits]
  simp [cut.closed]

theorem parts_mark {m : Char} (mark : m ∈ "-+.eE".toList) (rest : List Char) : parts (m :: rest) = String.ofList [m] :: parts rest := by
  rw [parts, List.foldr_cons]
  unfold cut
  rw [ite_eq_left (by simpa using mark)]
  rfl

theorem parts_both {run : List Char} (digits : Digits run) (some_ : run ≠ []) {m : Char} (mark : m ∈ "-+.eE".toList) (rest : List Char) :
    parts (run ++ m :: rest) = String.ofList run :: String.ofList [m] :: parts rest := by
  obtain ⟨c, more, rfl⟩ := List.exists_cons_of_ne_nil some_
  have := parts_mark mark rest
  rw [parts, List.foldr_cons] at this
  rw [parts, List.foldr_append, cut_digits digits, List.foldr_cons, ← this]
  unfold cut
  rw [ite_eq_left (by simpa using mark), List.append_nil]
  rfl

/-- The powers that are needed are read as they're written. -/
theorem power_text : ∀ k ≤ 324, (onlyDigits (toString k) && powerOf (toString k) == some k) = true := by
  decide +kernel

/-- The part behind the point, with the point. -/
def pointed : Option (List Char) → List Char
  | none => []
  | some part => '.' :: part

/-- `e+21` or `e-7`. -/
def powered : Option (Bool × Nat) → List Char
  | none => []
  | some (small, k) => 'e' :: (if small then '-' else '+') :: (toString k).toList

def signed (negative : Bool) (letters : List Char) : List Char := if negative then '-' :: letters else letters

def pointedParts : Option (List Char) → List String
  | none => []
  | some part => [".", String.ofList part]

def poweredParts : Option (Bool × Nat) → List String
  | none => []
  | some (small, k) => ["e", if small then "-" else "+", toString k]

def ups : Option (Bool × Nat) → Nat × Nat
  | none => (0, 0)
  | some (small, k) => if small then (0, k) else (k, 0)

/-- What `whole.part × 10^power` is read as. -/
def meant (negative : Bool) (whole : List Char) (part : Option (List Char)) (power : Option (Bool × Nat)) : Numeral :=
  Numeral.of negative (String.ofList whole) (String.ofList (part.getD ['0'])) (ups power).1 (ups power).2

theorem common_range {n : Numeral} (h : n.isCommon = true) : n.up ≤ n.down + 309 ∧ n.down ≤ n.up + 323 := by
  unfold isCommon at h
  simp only [Bool.or_eq_true, Bool.and_eq_true, decide_eq_true_eq, beq_iff_eq] at h
  omega

/-- Only the digits and the difference between `up` and `down` count. -/
theorem common_same {a b : Numeral} (digits : a.digits = b.digits) (power : a.up + b.down = b.up + a.down) : a.isCommon = b.isCommon := by
  have below : a.up < a.down + 309 ↔ b.up < b.down + 309 := by omega
  have above : a.down < a.up + 323 ↔ b.down < b.up + 323 := by omega
  have most : a.up = a.down + 309 ↔ b.up = b.down + 309 := by omega
  have least : a.down = a.up + 323 ↔ b.down = b.up + 323 := by omega
  unfold isCommon
  simp only [digits, below, above, Bool.beq_eq_decide_eq, most, least]

theorem read_form {negative : Bool} {whole : List Char} {part : Option (List Char)} {power : Option (Bool × Nat)}
    (whole₁ : Digits whole) (whole₂ : whole ≠ []) (whole₃ : whole.head? = some '0' → whole = ['0'])
    (part₁ : ∀ p, part = some p → Digits p ∧ p ≠ []) (small : ∀ b k, power = some (b, k) → k ≤ 324)
    (common : (meant negative whole part power).isCommon = true) :
    Numeral.read (String.ofList (signed negative (whole ++ pointed part ++ powered power))) = some (meant negative whole part power) := by
  have start : parts (whole ++ pointed part ++ powered power) = String.ofList whole :: (pointedParts part ++ poweredParts power) := by
    have last (b : Bool) (k : Nat) (small : k ≤ 324) : parts (powered (some (b, k))) = ["e", if b then "-" else "+", toString k] := by
      have facts := power_text k small
      simp only [Bool.and_eq_true] at facts
      have digits := (onlyDigits_ofList (toString k).toList).mp (by rw [String.ofList_toList]; exact facts.1)
      unfold powered
      rw [parts_mark (by decide), parts_mark (by cases b <;> decide), parts_digits digits.2 digits.1, String.ofList_toList]
      cases b <;> rfl
    cases part with
    | none =>
      cases power with
      | none => simpa [pointed, powered, pointedParts, poweredParts] using parts_digits whole₁ whole₂
      | some power =>
        obtain ⟨b, k⟩ := power
        have := last b k (small b k rfl)
        unfold powered at this ⊢
        rw [parts_mark (by decide)] at this
        simp only [pointed, List.append_nil]
        rw [parts_both whole₁ whole₂ (by decide), this]
        rfl
    | some p =>
      obtain ⟨p₁, p₂⟩ := part₁ p rfl
      simp only [pointed, List.append_assoc, List.cons_append]
      rw [parts_both whole₁ whole₂ (by decide)]
      cases power with
      | none => simp [powered, pointedParts, poweredParts, parts_digits p₁ p₂]
      | some power =>
        obtain ⟨b, k⟩ := power
        have := last b k (small b k rfl)
        unfold powered at this ⊢
        rw [parts_mark (by decide)] at this
        rw [parts_both p₁ p₂ (by decide), this]
        rfl
  have all : parts (signed negative (whole ++ pointed part ++ powered power)) = (if negative then ["-"] else []) ++ parts (whole ++ pointed part ++ powered power) := by
    cases negative
    · rfl
    · exact parts_mark (by decide) _
  have unsigned : String.ofList whole ≠ "-" := by
    intro same
    rw [← String.toList_inj, String.toList_ofList] at same
    subst same
    exact absurd (whole₁ '-' (by decide)) (by decide)
  have digits : onlyDigits (String.ofList whole) = true := (onlyDigits_ofList _).mpr ⟨whole₂, whole₁⟩
  have zero : (Text.take 1 (String.ofList whole) == "0" && Text.length (String.ofList whole) != 1) = false := by
    obtain ⟨c, rest, rfl⟩ := List.exists_cons_of_ne_nil whole₂
    by_cases h : c = '0'
    · rw [whole₃ (by simp [h])]; decide
    · have other : Text.take 1 (String.ofList (c :: rest)) ≠ "0" := by
        intro same
        rw [← String.toList_inj, toList_take] at same
        simp at same
        exact h same
      rw [Bool.and_eq_false_iff]
      exact .inl (by simpa only [beq_eq_false_iff_ne] using other)
  have power₁ : powerIn (poweredParts power) = some (ups power) := by
    cases power with
    | none => rfl
    | some power =>
      obtain ⟨b, k⟩ := power
      have most := small b k rfl
      have facts := power_text k most
      simp only [Bool.and_eq_true, beq_iff_eq] at facts
      cases b <;> simp only [poweredParts, powerIn, ups, facts.2, Bool.false_eq_true, ite_true, ite_false, Option.map_some]
  have power₂ : ((poweredParts power).head? == some ".") = false := by
    rcases power with _ | ⟨_, _⟩ <;> rfl
  have power₃ : (((poweredParts power).head?.map fun e => e == "e" || e == "E").getD true) = true := by
    rcases power with _ | ⟨_, _⟩ <;> rfl
  have unsigned : (some (String.ofList whole) == some "-") = false := by simpa using unsigned
  have part₂ : onlyDigits (String.ofList (part.getD ['0'])) = true := by
    cases part with
    | none => decide
    | some p => exact (onlyDigits_ofList _).mpr ⟨(part₁ p rfl).2, (part₁ p rfl).1⟩
  unfold meant at common ⊢
  unfold Numeral.read
  rw [pieces_ofList, all, start]
  generalize String.ofList whole = w at *
  generalize poweredParts power = q at *
  generalize ups power = e at *
  cases negative <;> cases part <;>
    simp only [pointedParts, List.nil_append, List.cons_append, List.head?_cons, unsigned, digits, zero, power₁, power₂, power₃, part₂, common,
      Bool.not_true, Bool.or_false, Bool.false_eq_true, List.drop_succ_cons, List.drop_zero, Option.getD_some,
      Option.getD_none, Option.map_some, BEq.rfl, ↓reduceIte] at *
  all_goals simp_all

/-! ## Zeros at the ends -/

theorem zerosBefore_letters (letters : List Char) :
    zerosBefore (letters.map fun c => String.ofList [c]) = (letters.takeWhile fun c => c == '0').length := by
  induction letters with
  | nil => rfl
  | cons c rest ih =>
    unfold zerosBefore at ih ⊢
    by_cases h : c = '0'
    · subst h
      rw [List.map_cons, List.takeWhile_cons, List.takeWhile_cons, show (String.ofList ['0'] == "0") = true from by decide]
      simpa only [BEq.rfl, ite_true, List.length_cons, Nat.add_right_cancel_iff] using ih
    · have : (String.ofList [c] == "0") = false := by
        rw [beq_eq_false_iff_ne, ne_eq, ← String.toList_inj]; simpa using h
      rw [List.map_cons, List.takeWhile_cons, List.takeWhile_cons, this]
      simp [h]

theorem zeros_front (count : Nat) {rest : List Char} (other : rest.head? ≠ some '0') :
    ((List.replicate count '0' ++ rest).takeWhile fun c => c == '0').length = count := by
  induction count with
  | zero =>
    cases rest with
    | nil => rfl
    | cons c rest => simp at other; simp [other]
  | succ n ih => simpa [List.replicate_succ] using ih

/-- Reading a number leaves out the zeros at its ends. -/
theorem of_letters {negative : Bool} {whole part digits : List Char} {front back up down : Nat}
    (letters : whole ++ part = List.replicate front '0' ++ digits ++ List.replicate back '0')
    (some_ : digits ≠ []) (first : digits.head? ≠ some '0') (last : digits.getLast? ≠ some '0') :
    Numeral.of negative (String.ofList whole) (String.ofList part) up down
      = { negative, digits := String.ofList digits, up := up + whole.length - min front (up + whole.length),
          down := down + (front - (up + whole.length)) } := by
  have all : String.ofList whole ++ String.ofList part = String.ofList (whole ++ part) := by rw [String.ofList_append]
  have before : zerosBefore (chars (String.ofList (whole ++ part))) = front := by
    rw [chars, String.toList_ofList, zerosBefore_letters, letters, List.append_assoc]
    refine zeros_front front ?_
    obtain ⟨c, rest, rfl⟩ := List.exists_cons_of_ne_nil some_
    simpa using first
  have behind : zerosBefore (chars (String.ofList (whole ++ part))).reverse = back := by
    rw [chars, String.toList_ofList, ← List.map_reverse, zerosBefore_letters, letters]
    simp only [List.reverse_append, List.reverse_replicate, ← List.append_assoc]
    rw [List.append_assoc]
    refine zeros_front back ?_
    rw [List.head?_append, List.head?_reverse]
    cases h : digits.getLast? with
    | none => simp at h; exact absurd h some_
    | some c => simpa [h] using last
  have count : (chars (String.ofList (whole ++ part))).length = front + digits.length + back := by
    simp only [chars, String.toList_ofList, List.length_map, letters, List.length_append, List.length_replicate]
  unfold Numeral.of
  simp only [all, before, behind, count]
  have : digits.length ≠ 0 := by simpa using some_
  rw [ite_eq_right (by simp; omega)]
  have inner : Text.take (front + digits.length + back - front - back) (Text.drop front (String.ofList (whole ++ part))) = String.ofList digits := by
    rw [← String.toList_inj, toList_take, toList_drop, String.toList_ofList, String.toList_ofList, letters]
    have : front + digits.length + back - front - back = digits.length := by omega
    rw [this, List.append_assoc, List.drop_left' (by simp), List.take_left' rfl]
  simp only [inner, Text.length, String.length_ofList]

/-! ## Writing -/

/-- Only the difference between `up` and `down` counts. -/
theorem text_same {a b : Numeral} (sign : a.negative = b.negative) (digits : a.digits = b.digits) (power : a.up + b.down = b.up + a.down) :
    a.text = b.text := by
  have more : a.up - a.down = b.up - b.down := by omega
  have less : a.down - a.up = b.down - b.up := by omega
  have which : a.down < a.up ↔ b.down < b.up := by omega
  unfold Numeral.text
  simp only [sign, digits, more, less, which]

/-- A number other than zero, without zeros at the ends of its digits, that other languages can read. -/
structure Neat (n : Numeral) : Prop where
  digits : Digits n.digits.toList
  some_ : n.digits.toList ≠ []
  first : n.digits.toList.head? ≠ some '0'
  last : n.digits.toList.getLast? ≠ some '0'
  common : n.isCommon = true

theorem toList_zeros {count : Nat} (few : count ≤ 22) : (zeros count).toList = List.replicate count '0' := by
  rw [zeros, toList_take, show "0000000000000000000000".toList = List.replicate 22 '0' from by decide, List.take_replicate, Nat.min_eq_left few]

theorem digits_zeros (count : Nat) : Digits (List.replicate count '0') := by
  intro c mem
  rw [List.eq_of_mem_replicate mem]
  decide

theorem Digits.append {a b : List Char} (h : Digits a) (k : Digits b) : Digits (a ++ b) := by
  intro c mem
  rcases List.mem_append.mp mem with mem | mem
  · exact h c mem
  · exact k c mem

/-- All characters that a number can be written with. -/
def Plain (letters : List Char) : Prop := ∀ c ∈ letters, isDigit c.toNat = true ∨ c ∈ "-+.eE".toList

theorem plain_form {negative : Bool} {whole : List Char} {part : Option (List Char)} {power : Option (Bool × Nat)}
    (whole₁ : Digits whole) (part₁ : ∀ p, part = some p → Digits p ∧ p ≠ []) (small : ∀ b k, power = some (b, k) → k ≤ 324) :
    Plain (signed negative (whole ++ pointed part ++ powered power)) := by
  have inner : Plain (whole ++ pointed part ++ powered power) := by
    intro c mem
    rcases List.mem_append.mp mem with mem | mem
    · rcases List.mem_append.mp mem with mem | mem
      · exact .inl (whole₁ c mem)
      · cases part with
        | none => cases mem
        | some p =>
          rcases List.mem_cons.mp mem with rfl | mem
          · exact .inr (by decide)
          · exact .inl ((part₁ p rfl).1 c mem)
    · cases power with
      | none => cases mem
      | some power =>
        obtain ⟨b, k⟩ := power
        have facts := power_text k (small b k rfl)
        simp only [Bool.and_eq_true] at facts
        have digits := (onlyDigits_ofList (toString k).toList).mp (by rw [String.ofList_toList]; exact facts.1)
        unfold powered at mem
        rcases List.mem_cons.mp mem with rfl | mem
        · exact .inr (by decide)
        · rcases List.mem_cons.mp mem with rfl | mem
          · exact .inr (by cases b <;> decide)
          · exact .inl (digits.2 c mem)
  cases negative with
  | false => exact inner
  | true =>
    intro c mem
    rcases List.mem_cons.mp mem with rfl | mem
    · exact .inr (by decide)
    · exact inner c mem

/-- What the text of a number is read as, if the text has this form. -/
theorem read_back {n : Numeral} (neat : Neat n) {whole : List Char} {part : Option (List Char)} {power : Option (Bool × Nat)} {front back : Nat}
    (written : n.text.toList = signed n.negative (whole ++ pointed part ++ powered power))
    (whole₁ : Digits whole) (whole₂ : whole ≠ []) (whole₃ : whole.head? = some '0' → whole = ['0'])
    (part₁ : ∀ p, part = some p → Digits p ∧ p ≠ []) (small : ∀ b k, power = some (b, k) → k ≤ 324)
    (letters : whole ++ part.getD ['0'] = List.replicate front '0' ++ n.digits.toList ++ List.replicate back '0')
    (same : (ups power).1 + whole.length + n.down = n.up + (ups power).2 + front) :
    Plain n.text.toList ∧ ∃ again, Numeral.read n.text = some again ∧ again.text = n.text := by
  refine ⟨by rw [written]; exact plain_form whole₁ part₁ small, ?_⟩
  have is : meant n.negative whole part power = _ := of_letters letters neat.some_ neat.first neat.last
  have common : (meant n.negative whole part power).isCommon = true := by
    rw [is, common_same (b := n) (by simp) (by simp only; omega)]; exact neat.common
  refine ⟨meant n.negative whole part power, ?_, ?_⟩
  · rw [← String.ofList_toList (s := n.text), written]
    exact read_form whole₁ whole₂ whole₃ part₁ small common
  · rw [is]
    exact text_same rfl (by simp) (by simp only; omega)

/-- How a number with the digits `d :: ds` is written. -/
theorem text_letters {n : Numeral} {d : Char} {ds : List Char} (letters : n.digits.toList = d :: ds) :
    n.text.toList = signed n.negative (
      if n.down < n.up then
        if 21 < n.up - n.down then d :: (pointed (if ds = [] then none else some ds) ++ powered (some (false, n.up - n.down - 1)))
        else if ds.length + 1 ≤ n.up - n.down then d :: ds ++ List.replicate (n.up - n.down - (ds.length + 1)) '0'
        else (d :: ds).take (n.up - n.down) ++ '.' :: (d :: ds).drop (n.up - n.down)
      else if 5 < n.down - n.up then d :: (pointed (if ds = [] then none else some ds) ++ powered (some (true, n.down - n.up + 1)))
      else '0' :: '.' :: (List.replicate (n.down - n.up) '0' ++ d :: ds)) := by
  have count : Text.length n.digits = ds.length + 1 := by rw [Text.length, ← String.length_toList, letters]; rfl
  have start : (Text.take 1 n.digits ++ (if Text.length n.digits == 1 then "" else "." ++ Text.drop 1 n.digits)).toList
      = d :: pointed (if ds = [] then none else some ds) := by
    rw [String.toList_append, toList_take, letters, count]
    cases ds with
    | nil => rfl
    | cons e es => simp [toList_drop, letters, pointed]
  have sign (size : String) : (if n.negative then "-" ++ size else size).toList = signed n.negative size.toList := by
    cases n.negative <;> simp [signed]
  unfold Numeral.text
  simp only [sign]
  congr 1
  rw [ite_eq_right (by rw [count]; simp)]
  split
  · split
    · simp only [String.toList_append, start]; simp [powered]
    · rw [count]
      split
      · rw [String.toList_append, letters, toList_zeros (by omega)]
      · simp [toList_take, toList_drop, letters]
  · split
    · simp only [String.toList_append, start]; simp [powered]
    · simp only [String.toList_append, letters, toList_zeros (show n.down - n.up ≤ 22 by omega)]; simp

/-- A number is written so that it's read as a number that's written the same way. -/
theorem text_read {n : Numeral} (neat : Neat n) : Plain n.text.toList ∧ ∃ again, Numeral.read n.text = some again ∧ again.text = n.text := by
  obtain ⟨d, ds, letters⟩ := List.exists_cons_of_ne_nil neat.some_
  have digits := neat.digits
  have first := neat.first
  obtain ⟨common₁, common₂⟩ := common_range neat.common
  rw [letters] at digits first
  have d₁ : Digits [d] := fun c mem => digits c (by simp at mem; simp [mem])
  have ds₁ : Digits ds := fun c mem => digits c (by simp [mem])
  have d₂ : d ≠ '0' := by simpa using first
  have text := text_letters letters
  have fraction : ∀ p, (if ds = [] then none else some ds) = some p → Digits p ∧ p ≠ [] := by
    intro p same
    split at same
    · cases same
    · cases same; exact ⟨ds₁, ‹_›⟩
  have scientific : ∃ back, [d] ++ (if ds = [] then none else some ds).getD ['0'] = List.replicate 0 '0' ++ n.digits.toList ++ List.replicate back '0' := by
    rw [letters]
    split
    · exact ⟨1, by simp [*]⟩
    · exact ⟨0, by simp⟩
  obtain ⟨back, scientific⟩ := scientific
  split at text
  · split at text
    · exact read_back neat (whole := [d]) (power := some (false, n.up - n.down - 1)) (by rw [text]; simp) d₁ (by simp) (by simp)
        fraction (by intro b k same; cases same; omega) scientific (by simp [ups]; omega)
    · split at text
      · refine read_back neat (whole := d :: ds ++ List.replicate (n.up - n.down - (ds.length + 1)) '0') (part := none) (power := none) (front := 0)
          (back := n.up - n.down - (ds.length + 1) + 1) (by rw [text]; simp [pointed, powered])
          (digits.append (digits_zeros _)) (by simp) (by simp [d₂]) nofun nofun ?_ (by simp [ups]; omega)
        rw [letters, List.replicate_succ']; simp
      · refine read_back neat (whole := (d :: ds).take (n.up - n.down)) (part := some ((d :: ds).drop (n.up - n.down))) (power := none) (front := 0)
          (back := 0) (by rw [text]; simp [pointed, powered]) (fun c mem => digits c (List.mem_of_mem_take mem)) ?_ ?_ ?_ nofun
          (by rw [letters]; simp) (by simp [ups]; omega)
        · simp; omega
        · rw [List.head?_take, ite_eq_right (by omega)]; simp [d₂]
        · intro p same; cases same
          exact ⟨fun c mem => digits c (List.mem_of_mem_drop mem), by simp; omega⟩
  · split at text
    · exact read_back neat (whole := [d]) (power := some (true, n.down - n.up + 1)) (by rw [text]; simp) d₁ (by simp) (by simp)
        fraction (by intro b k same; cases same; omega) scientific (by simp [ups]; omega)
    · refine read_back neat (whole := ['0']) (part := some (List.replicate (n.down - n.up) '0' ++ d :: ds)) (power := none)
          (front := n.down - n.up + 1) (back := 0) (by rw [text]; simp [pointed, powered]) (digits_zeros 1) (by simp) (by simp) ?_ nofun
          (by rw [letters, List.replicate_succ]; simp) (by simp [ups]; omega)
      intro p same; cases same
      exact ⟨(digits_zeros _).append digits, by simp⟩

/-! ## Every number that was read -/

theorem all_zeros {letters : List Char} : (∀ c ∈ letters, c = '0') ∨
    ∃ front digits back, letters = List.replicate front '0' ++ digits ++ List.replicate back '0' ∧ digits ≠ [] ∧ digits.head? ≠ some '0' ∧
      digits.getLast? ≠ some '0' := by
  induction letters with
  | nil => exact .inl nofun
  | cons c rest ih =>
    rcases ih with zeros | ⟨front, digits, back, rfl, some_, first, last⟩
    · by_cases h : c = '0'
      · refine .inl fun d mem => ?_
        rcases List.mem_cons.mp mem with rfl | mem
        · exact h
        · exact zeros d mem
      · exact .inr ⟨0, [c], rest.length, congrArg (c :: ·) (List.eq_replicate_of_mem zeros), by simp, by simpa using h, by simpa using h⟩
    · by_cases h : c = '0'
      · exact .inr ⟨front + 1, digits, back, by simp [h, List.replicate_succ], some_, first, last⟩
      · refine .inr ⟨0, c :: (List.replicate front '0' ++ digits), back, by simp, by simp, by simpa using h, ?_⟩
        rw [← List.cons_append, List.getLast?_append]
        cases h : digits.getLast? with
        | none => simp at h; exact absurd h some_
        | some c => simpa [h] using last

theorem of_neat {negative : Bool} {whole part : String} {up down : Nat} (w : onlyDigits whole = true) (p : onlyDigits part = true)
    (common : (Numeral.of negative whole part up down).isCommon = true) :
    Neat (Numeral.of negative whole part up down) ∨ Numeral.of negative whole part up down = {} := by
  rw [← String.ofList_toList (s := whole)] at w common ⊢
  rw [← String.ofList_toList (s := part)] at p common ⊢
  have w := ((onlyDigits_ofList _).mp w).2
  have p := ((onlyDigits_ofList _).mp p).2
  generalize whole.toList = whole at *
  generalize part.toList = part at *
  rcases all_zeros (letters := whole ++ part) with zeros | ⟨front, digits, back, letters, some_, first, last⟩
  · refine .inr ?_
    unfold Numeral.of
    have : zerosBefore (chars (String.ofList whole ++ String.ofList part)) = (chars (String.ofList whole ++ String.ofList part)).length := by
      rw [← String.ofList_append, chars, String.toList_ofList, zerosBefore_letters, List.length_map, List.eq_replicate_of_mem zeros]
      simp
    simp only [this, BEq.rfl, ite_true]
  · rw [of_letters letters some_ first last] at common ⊢
    refine .inl ⟨?_, by simpa using some_, by simpa using first, by simpa using last, common⟩
    intro c mem
    rw [String.toList_ofList] at mem
    exact (w.append p) c (by rw [letters]; simp [mem])

theorem read_neat {text : String} {n : Numeral} (h : Numeral.read text = some n) : Neat n ∨ n = {} := by
  unfold Numeral.read at h
  dsimp only at h
  split at h
  · cases h
  rename_i whole rest _
  generalize (if (rest.head? == some ".") = true then (rest.drop 1).head?.getD "" else "0") = part at h
  generalize (if (rest.head? == some ".") = true then rest.drop 2 else rest) = rest at h
  split at h
  · cases h
  split at h
  · cases h
  split at h
  next w p common =>
    rw [Option.map_eq_some_iff] at h
    obtain ⟨⟨up, down⟩, power, rfl⟩ := h
    simp only [power, Option.map_some, Option.getD_some] at common
    simp only [Bool.or_eq_true, Bool.not_eq_true', not_or, Bool.not_eq_false] at w p
    exact of_neat w.1 p.1 common
  · cases h

theorem zero_text : ({} : Numeral).text = "0" := by decide

theorem read_zero : Numeral.read "0" = some {} := by decide +kernel

/-- Whatever was read as a number is written so that it's read as the same text again. -/
theorem read_again {text : String} {n : Numeral} (h : Numeral.read text = some n) :
    Plain n.text.toList ∧ ∃ again, Numeral.read n.text = some again ∧ again.text = n.text := by
  rcases read_neat h with neat | rfl
  · exact text_read neat
  · rw [zero_text]
    exact ⟨fun c mem => .inl (digits_zeros 1 c mem), _, read_zero, zero_text⟩

end Numeral

namespace Json
open Text Numeral

/-- A number that's written as JavaScript writes it. -/
theorem number_word {text : String} {n : Numeral} (plain : Plain text.toList) (read : Numeral.read text = some n) (same : n.text = text) :
    IsWord text (num text) := by
  have never {c : Char} (bad : ¬ (isDigit c.toNat = true ∨ c ∈ "-+.eE".toList)) (mem : c ∈ text.toList) : False := bad (plain c mem)
  refine ⟨?_, ?_, ?_⟩
  · rintro rfl
    rw [show Numeral.read "" = none from by decide +kernel] at read
    cases read
  · intro c mem
    refine ⟨?_, fun mark => ?_⟩
    · rintro rfl; exact never (by decide) mem
    · refine never (c := c) ?_ mem
      unfold isMark at mark
      simp at mark
      rcases mark with rfl | rfl | rfl | rfl | rfl | rfl <;> decide
  · unfold word
    rw [ite_eq_right, ite_eq_right, ite_eq_right, read, Option.map_some, same]
    · rw [beq_iff_eq]; rintro rfl; exact never (c := 'n') (by decide) (by decide)
    · rw [beq_iff_eq]; rintro rfl; exact never (c := 'f') (by decide) (by decide)
    · rw [beq_iff_eq]; rintro rfl; exact never (c := 't') (by decide) (by decide)

/-- Every word that was read stands for a value that can be read again. -/
theorem word_proper {token : String} {json : Json} (h : word token = some json) (room : Nat) : Proper room json := by
  unfold word at h
  split at h
  · cases h; exact .bool true
  split at h
  · cases h; exact .bool false
  split at h
  · cases h; exact .null
  · rw [Option.map_eq_some_iff] at h
    obtain ⟨n, read, rfl⟩ := h
    obtain ⟨plain, again, read', same⟩ := read_again read
    exact .num (number_word plain read' same)

/-! ## Everything that was read can be written and read again -/

/-- The lists and objects around a place have only values that can be read again. -/
def Sound : List Frame → Prop
  | [] => True
  | frame :: outer => outer.length + 1 ≤ deepest ∧ (∀ field ∈ frame.fields, Proper (deepest - (outer.length + 1)) field.2) ∧ Sound outer

theorem proper_more {room : Nat} {json : Json} (h : Proper room json) : ∀ {more : Nat}, room ≤ more → Proper more json := by
  induction h with
  | null => intro _ _; exact .null
  | bool value => intro _ _; exact .bool value
  | num word => intro _ _; exact .num word
  | str text => intro _ _; exact .str text
  | @list room items _ ih =>
    intro more le
    obtain ⟨more, rfl⟩ : ∃ k, more = k + 1 := ⟨more - 1, by omega⟩
    exact .list fun item mem => ih item mem (by omega)
  | @obj room fields _ ih =>
    intro more le
    obtain ⟨more, rfl⟩ : ∃ k, more = k + 1 := ⟨more - 1, by omega⟩
    exact .obj fun field mem => ih field mem (by omega)

theorem take_sound {r : Reader} {json : Json} (frames : Sound r.frames) (result : Proper deepest r.result)
    (proper : Proper (deepest - r.frames.length) json) : Sound (r.take json).frames ∧ Proper deepest (r.take json).result := by
  unfold Reader.take
  split
  next empty => rw [empty] at proper ⊢; exact ⟨trivial, proper⟩
  next frame outer same =>
    rw [same] at frames proper
    obtain ⟨depth, fields, rest⟩ := frames
    refine ⟨⟨depth, ?_, rest⟩, result⟩
    intro field mem
    rw [Frame.add_fields] at mem
    rcases List.mem_append.mp mem with mem | mem
    · exact fields field mem
    · rw [List.mem_singleton.mp mem]; exact proper

theorem next_sound {r : Reader} (token : String) (h : Sound r.frames ∧ Proper deepest r.result) :
    Sound (r.next token).frames ∧ Proper deepest (r.next token).result := by
  obtain ⟨frames, result⟩ := h
  have enter (isList : Bool) : Sound (r.enter isList).frames ∧ Proper deepest (r.enter isList).result := by
    unfold Reader.enter
    split
    · exact ⟨frames, result⟩
    · exact ⟨⟨by omega, nofun, frames⟩, result⟩
  have leave (isList : Bool) (before : Expects) : Sound (r.leave isList before token).frames ∧ Proper deepest (r.leave isList before token).result := by
    unfold Reader.leave
    split
    next frame outer same =>
      rw [same] at frames
      obtain ⟨depth, fields, rest⟩ := frames
      split
      · refine take_sound rest result ?_
        have room : deepest - outer.length = deepest - (outer.length + 1) + 1 := by omega
        dsimp only
        rw [room]
        split
        · exact .list fun item mem => by
            obtain ⟨field, inside, rfl⟩ := List.mem_map.mp mem
            exact fields field inside
        · exact .obj fields
      · exact ⟨by rw [Reader.stop, same]; exact ⟨depth, fields, rest⟩, result⟩
    · exact ⟨frames, result⟩
  have value (json : Json) (token : String) (proper : Proper (deepest - r.frames.length) json) :
      Sound (r.value json token).frames ∧ Proper deepest (r.value json token).result := by
    unfold Reader.value
    split
    · exact take_sound frames result proper
    · exact ⟨frames, result⟩
  have spell (text : String) : Sound (r.spell text).frames ∧ Proper deepest (r.spell text).result := by
    unfold Reader.spell
    split
    · exact take_sound frames result (.str text)
    · split
      next frame outer same =>
        rw [same] at frames
        split
        · exact ⟨frames, result⟩
        · exact ⟨by rw [Reader.stop, same]; exact frames, result⟩
      · exact ⟨frames, result⟩
  unfold Reader.next
  split
  · exact ⟨frames, result⟩
  split
  · split <;> exact ⟨frames, result⟩
  · split <;> exact ⟨frames, result⟩
  · split
    · exact enter false
    · exact ⟨frames, result⟩
  · exact leave false _
  · split
    · exact enter true
    · exact ⟨frames, result⟩
  · exact leave true _
  · split
    · dsimp only
      split
      · exact spell _
      · exact ⟨frames, result⟩
    · split
      next json means => exact value json token (word_proper means _)
      · dsimp only
        split
        · exact ⟨frames, result⟩
        · split
          next json means => exact value json _ (word_proper means _)
          · exact ⟨frames, result⟩

theorem read_proper {text : String} {json : Json} (h : read text = .value json) : Proper deepest json := by
  have all : ∀ (tokens : List String) (r : Reader), Sound r.frames ∧ Proper deepest r.result →
      Sound (tokens.foldl Reader.next r).frames ∧ Proper deepest (tokens.foldl Reader.next r).result := by
    intro tokens
    induction tokens with
    | nil => intro r h; exact h
    | cons token rest ih => intro r h; exact ih _ (next_sound token h)
  have := (all (Text.tokens text) {} ⟨trivial, .null⟩).2
  unfold read at h
  split at h
  · cases h
  dsimp only at h
  split at h
  · cases h
  split at h
  · cases h; exact this
  · cases h

/-- A value that was read is written so that it's read as the same value again. Only a text with more than `longest` code points is refused. -/
theorem read_twice {text : String} {json : Json} (h : read text = .value json) (short : Text.length json.text ≤ longest) :
    read json.text = .value json :=
  read_text (read_proper h) short

/-! ## Whole numbers -/

theorem digit_char {n : Nat} (h : n < 10) : isDigit n.digitChar.toNat = true ∧ (n ≠ 0 → n.digitChar ≠ '0') := by
  revert n; decide

theorem digits_natural (n : Nat) : Digits (Nat.toDigits 10 n) ∧ (n ≠ 0 → (Nat.toDigits 10 n).head? ≠ some '0') := by
  induction n using Nat.strongRecOn with
  | _ n ih =>
    rw [Nat.toDigits_eq_ite (by omega)]
    split
    next small =>
      have := digit_char small
      exact ⟨by intro c mem; rw [List.mem_singleton.mp mem]; exact this.1, fun some_ => by simpa using this.2 some_⟩
    next large =>
      obtain ⟨a, b⟩ := ih (n / 10) (by omega)
      refine ⟨a.append (by intro c mem; rw [List.mem_singleton.mp mem]; exact (digit_char (by omega)).1), fun _ => ?_⟩
      have := b (by omega)
      cases letters : Nat.toDigits 10 (n / 10) with
      | nil => exact absurd letters Nat.toDigits_ne_nil
      | cons c rest => simpa [letters] using this

theorem natural_text {negative : Bool} {n : Nat} (some_ : n ≠ 0) (most : n ≤ largest) :
    ∃ m, Plain (signed negative (Nat.toDigits 10 n)) ∧ Numeral.read (String.ofList (signed negative (Nat.toDigits 10 n))) = some m ∧
      m.text = String.ofList (signed negative (Nat.toDigits 10 n)) := by
  obtain ⟨digits_, first⟩ := digits_natural n
  have first := first some_
  have size : (Nat.toDigits 10 n).length ≤ 16 := (Nat.length_toDigits_le_iff (by omega) (by omega)).mpr (by unfold largest at most; omega)
  have some_ : Nat.toDigits 10 n ≠ [] := Nat.toDigits_ne_nil
  generalize Nat.toDigits 10 n = letters at *
  rcases all_zeros (letters := letters) with zeros | ⟨front, digits, back, same, some', first', last⟩
  · obtain ⟨c, rest, rfl⟩ := List.exists_cons_of_ne_nil some_
    exact absurd (by simp [zeros c (by simp)]) first
  obtain rfl : front = 0 := by
    cases front with
    | zero => rfl
    | succ k => rw [same] at first; simp [List.replicate_succ] at first
  have is : meant negative letters none none = _ := of_letters (part := ['0']) (back := back + 1) (front := 0) (digits := digits)
    (by rw [same, List.replicate_succ']; simp) some' first' last
  have plain := plain_form (negative := negative) (part := none) (power := none) digits_ nofun nofun
  simp only [pointed, powered, List.append_nil] at plain
  refine ⟨meant negative letters none none, plain, ?_, ?_⟩
  · have := read_form (negative := negative) (part := none) (power := none) digits_ some_ (fun h => absurd h first) nofun nofun
      (by rw [is]; simp only [isCommon, Bool.or_eq_true, Bool.and_eq_true, decide_eq_true_eq]; left; left; simp [ups]; omega)
    simpa only [pointed, powered, List.append_nil] using this
  · obtain ⟨d, ds, shape⟩ := List.exists_cons_of_ne_nil some'
    have length : letters.length = ds.length + 1 + back := by rw [same, shape]; simp; omega
    have up : (ups none).1 + letters.length - min 0 ((ups none).1 + letters.length) = letters.length := by simp [ups]
    have down : (ups none).2 + (0 - ((ups none).1 + letters.length)) = 0 := by simp [ups]
    rw [up, down] at is
    rw [← String.toList_inj, is, text_letters (d := d) (ds := ds) (by simp [shape]), String.toList_ofList]
    dsimp only
    have a : 0 < letters.length := by omega
    have b : ¬ 21 < letters.length - 0 := by omega
    have c : ds.length + 1 ≤ letters.length - 0 := by omega
    have back_ : letters.length - 0 - (ds.length + 1) = back := by omega
    rw [ite_eq_left a, ite_eq_right b, ite_eq_left c, back_]
    conv => rhs; rw [same, shape]
    rfl

/-- A whole number that all languages can hold is read as it was written. -/
theorem int_proper {value : Int} (most : value.natAbs ≤ largest) (room : Nat) : Proper room (ofInt value) := by
  unfold ofInt
  have zero : IsWord "0" (num "0") := number_word (fun c mem => .inl (digits_zeros 1 c mem)) read_zero zero_text
  cases value with
  | ofNat n =>
    have written : toString (Int.ofNat n) = String.ofList (signed false (Nat.toDigits 10 n)) := Nat.toString_eq_ofList_toDigits
    rw [written]
    by_cases none_ : n = 0
    · subst none_; exact .num zero
    · obtain ⟨m, plain, read, same⟩ := natural_text (negative := false) none_ most
      exact .num (number_word (by simpa using plain) read same)
  | negSucc n =>
    have written : toString (Int.negSucc n) = String.ofList (signed true (Nat.toDigits 10 (n + 1))) := by
      show "-" ++ toString (n + 1) = _
      rw [Nat.toString_eq_ofList_toDigits, ← String.toList_inj]; simp [signed]
    rw [written]
    obtain ⟨m, plain, read, same⟩ := natural_text (negative := true) (n := n + 1) (by omega) most
    exact .num (number_word (by simpa using plain) read same)

end Json
end Decorum
