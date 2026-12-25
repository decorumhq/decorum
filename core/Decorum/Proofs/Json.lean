import Decorum.Data.Json
import Decorum.Proofs.Words

/-!
# JSON that was written is read as the same value
-/

namespace Decorum

namespace Text

/-! ## Texts as lists of characters -/

theorem toList_join (texts : List String) : ("".intercalate texts).toList = texts.flatMap String.toList := by
  induction texts with
  | nil => rfl
  | cons x rest ih =>
    cases rest with
    | nil => simp only [String.intercalate_singleton, List.flatMap_cons, List.flatMap_nil, List.append_nil]
    | cons y rest => rw [String.intercalate_cons_cons]; simp only [String.toList_append, ih, List.flatMap_cons, String.toList_empty, List.append_nil]

theorem join_append (a b : List String) : "".intercalate (a ++ b) = "".intercalate a ++ "".intercalate b := by
  rw [← String.toList_inj]
  simp only [String.toList_append, toList_join, List.flatMap_append]

theorem Growing.add_text (g : Growing) (piece : String) : (g.add piece).text = g.text ++ piece := by
  unfold Growing.add Growing.text Growing.pieces
  repeat' split
  all_goals simp only [List.flatMap_append, List.flatMap_cons, List.flatMap_nil, List.append_nil, List.append_assoc, join_append,
    String.intercalate_singleton, String.append_assoc]

theorem splitOnAux_longer (s part : String) (b i j : String.Pos.Raw) (r : List String) :
    r.length < (s.splitOnAux part b i j r).length := by
  fun_induction String.splitOnAux s part b i j r
  case case1 => simp +zetaDelta
  case case2 ih => simp only [List.length_cons] at ih; omega
  all_goals assumption

/-- `has` finds every character that's there. -/
theorem has_char {hay : String} {c : Char} (h : c ∈ hay.toList) : has hay (String.ofList [c]) = true := by
  have one : (String.ofList [c]).toList = [] ++ c :: [] := by simp
  have go : ∀ (rest front : List Char) (b : String.Pos.Raw), hay.toList = front ++ rest → c ∈ rest →
      1 < (hay.splitOnAux (String.ofList [c]) b ⟨size front⟩ 0 []).length := by
    intro rest
    induction rest with
    | nil => intro _ _ _ h; cases h
    | cons d rest ih =>
      intro front b hs mem
      unfold String.splitOnAux
      have more : ¬ String.Pos.Raw.atEnd hay ⟨size front⟩ = true := by
        rw [at_end, hs]
        have := d.utf8Size_pos
        simp [size]; omega
      rw [ite_eq_right more, get_after hs, show (0 : String.Pos.Raw) = ⟨size []⟩ from rfl, get_after one]
      by_cases same : d = c
      · subst same
        rw [ite_eq_left (by simp)]
        dsimp only
        rw [next_after one, ite_eq_left (by rw [at_end]; simp)]
        exact Nat.lt_of_le_of_lt (by simp) (splitOnAux_longer _ _ _ _ _ _)
      · rw [ite_eq_right (by simpa using same)]
        have : String.Pos.Raw.unoffsetBy ⟨size front⟩ ⟨size []⟩ = ⟨size front⟩ := by simp [String.Pos.Raw.unoffsetBy, size]
        rw [this, next_after hs]
        exact ih (front ++ [d]) b (by simp [hs]) (by simpa [Ne.symm same] using mem)
  unfold has String.splitOn
  rw [ite_eq_right (by simp)]
  simp only [Bool.and_eq_true, Bool.not_eq_true', decide_eq_true_eq]
  exact ⟨by simp, go _ [] 0 rfl h⟩

theorem toList_take (n : Nat) (text : String) : (take n text).toList = text.toList.take n := by simp [take]
theorem toList_drop (n : Nat) (text : String) : (drop n text).toList = text.toList.drop n := by simp [drop]

theorem codes_ofList (letters : List Char) : codes (String.ofList letters) = letters.map Char.toNat := by
  simp [codes, chars, code, Function.comp_def]

end Text

/-! ## A text with quotes and backslashes -/

namespace Json
open Text

theorem hex_ofList (letters : List Char) : hex (String.ofList letters) = if letters.length = 4 then
    (letters.map Char.toNat).foldl (fun n c => n.bind fun n =>
      if isDigit c then some (n * 16 + (c - 48))
      else if 65 ≤ c && c ≤ 70 then some (n * 16 + (c - 55))
      else if 97 ≤ c && c ≤ 102 then some (n * 16 + (c - 87))
      else none) (some 0) else none := by
  unfold hex
  rw [codes_ofList]
  by_cases h : letters.length = 4 <;> simp [h, Text.length, String.length_ofList]

/-- The four digits behind `\u` stand for the control character. -/
theorem hex_control (n : Nat) (h : n < 32) : hex (String.ofList ['0', '0', Nat.digitChar (n / 16), Nat.digitChar (n % 16)]) = some n := by
  rw [hex_ofList]
  revert n
  decide

namespace Spelled

/-- Nothing is open, and there was no mistake. -/
def Fine (s : Spelled) : Prop := s.open_ = false ∧ s.half = 0 ∧ s.wrong = ""

theorem write_text {s : Spelled} (h : s.half = 0) (piece : String) : (s.write piece).text.text = s.text.text ++ piece := by
  simp [write, h, Growing.add_text]

theorem write_fine {s : Spelled} (h : s.wrong = "") (piece : String) : (s.write piece).Fine := ⟨rfl, rfl, h⟩

/-- A backslash and the next piece stand for `c` and the rest of the piece. -/
def Means (code : List Char) (c : Char) : Prop :=
  ∀ (s : Spelled) (run : List Char), s.Fine →
    (s.next "\\").next (String.ofList (code ++ run)) = { s with open_ := true }.write (String.ofList (c :: run))

theorem opened {s : Spelled} (h : s.Fine) : s.next "\\" = { s with open_ := true } := by
  obtain ⟨a, b, c⟩ := h
  simp [next, a, c]

theorem behind {s : Spelled} (h : s.Fine) (piece : String) : (s.next "\\").next piece = { s with open_ := true }.escape piece := by
  rw [opened h]
  simp [next, h.2.2]

theorem first_of (x : Char) (run : List Char) : Text.take 1 (String.ofList (x :: run)) = String.ofList [x] := by
  rw [← String.toList_inj]; simp [toList_take]

theorem rest_of (x : Char) (run : List Char) : Text.drop 1 (String.ofList (x :: run)) = String.ofList run := by
  rw [← String.toList_inj]; simp [toList_drop]

theorem joined (c : Char) (run : List Char) : String.ofList [c] ++ String.ofList run = String.ofList (c :: run) := by
  rw [← String.toList_inj]; simp

theorem means_quote : Means ['"'] '"' := fun s run h => by
  rw [behind h]; simp only [escape, List.singleton_append, first_of, rest_of]; exact congrArg _ (joined '"' run)
theorem means_backslash : Means ['\\'] '\\' := fun s run h => by
  rw [behind h]; simp only [escape, List.singleton_append, first_of, rest_of]; exact congrArg _ (joined '\\' run)
theorem means_line : Means ['n'] '\n' := fun s run h => by
  rw [behind h]; simp only [escape, List.singleton_append, first_of, rest_of]; exact congrArg _ (joined '\n' run)
theorem means_return : Means ['r'] '\r' := fun s run h => by
  rw [behind h]; simp only [escape, List.singleton_append, first_of, rest_of]; exact congrArg _ (joined '\r' run)
theorem means_tab : Means ['t'] '\t' := fun s run h => by
  rw [behind h]; simp only [escape, List.singleton_append, first_of, rest_of]; exact congrArg _ (joined '\t' run)
theorem means_back : Means ['b'] (Char.ofNat 8) := fun s run h => by
  rw [behind h]; simp only [escape, List.singleton_append, first_of, rest_of]; exact congrArg _ (joined (Char.ofNat 8) run)
theorem means_feed : Means ['f'] (Char.ofNat 12) := fun s run h => by
  rw [behind h]; simp only [escape, List.singleton_append, first_of, rest_of]; exact congrArg _ (joined (Char.ofNat 12) run)

theorem means_control (c : Char) (small : c.toNat < 32) :
    Means ['u', '0', '0', Nat.digitChar (c.toNat / 16), Nat.digitChar (c.toNat % 16)] c := fun s run h => by
  rw [behind h]
  have digits : Text.take 4 (Text.drop 1 (String.ofList (['u', '0', '0', Nat.digitChar (c.toNat / 16), Nat.digitChar (c.toNat % 16)] ++ run)))
      = String.ofList ['0', '0', Nat.digitChar (c.toNat / 16), Nat.digitChar (c.toNat % 16)] := by
    rw [← String.toList_inj]; simp [toList_take, toList_drop]
  have rest : Text.drop 5 (String.ofList (['u', '0', '0', Nat.digitChar (c.toNat / 16), Nat.digitChar (c.toNat % 16)] ++ run))
      = String.ofList run := by
    rw [← String.toList_inj]; simp [toList_drop]
  have start : Text.take 1 (String.ofList (['u', '0', '0', Nat.digitChar (c.toNat / 16), Nat.digitChar (c.toNat % 16)] ++ run)) = "u" := by
    rw [← String.toList_inj]; simp [toList_take]
  simp only [escape, start, digits, rest, hex_control _ small]
  rw [ite_eq_right (by simp; omega), ite_eq_right (by simp; omega)]
  have : ofCode c.toNat = String.ofList [c] := by simp [ofCode, Char.ofNat_toNat]
  rw [this, joined]

/-- Each character is written as itself, or as a backslash and something that stands for it. -/
theorem escaped_means (c : Char) : (escaped c = [c] ∧ c ≠ '\\')
    ∨ ∃ first more, escaped c = '\\' :: first :: more ∧ Means (first :: more) c ∧ '\\' ∉ more ∧ (first = '\\' → more = []) := by
  unfold escaped
  split
  next h => subst h; exact .inr ⟨_, _, rfl, means_quote, by simp, by simp⟩
  split
  next h => subst h; exact .inr ⟨_, _, rfl, means_backslash, by simp, by simp⟩
  split
  next h => subst h; exact .inr ⟨_, _, rfl, means_line, by simp, by simp⟩
  split
  next h => subst h; exact .inr ⟨_, _, rfl, means_return, by simp, by simp⟩
  split
  next h => subst h; exact .inr ⟨_, _, rfl, means_tab, by simp, by simp⟩
  split
  next h =>
    have : c = Char.ofNat 8 := by rw [← h, Char.ofNat_toNat]
    subst this; exact .inr ⟨_, _, rfl, means_back, by simp, by simp⟩
  split
  next h =>
    have : c = Char.ofNat 12 := by rw [← h, Char.ofNat_toNat]
    subst this; exact .inr ⟨_, _, rfl, means_feed, by simp, by simp⟩
  split
  next h =>
    refine .inr ⟨_, _, rfl, means_control c h, ?_, by simp⟩
    generalize c.toNat = n at h
    revert n
    decide
  next h _ _ _ _ _ _ => exact .inl ⟨rfl, h⟩

/-- Reads the part before a backslash, if there is one. -/
theorem read_closed {run : List Char} {out : List String} (clean : '\\' ∉ run) {s : Spelled} (h : s.Fine) :
    ∃ s' : Spelled, s'.Fine ∧ s'.text.text = s.text.text ++ String.ofList run ∧ (cut.closed (run, out)).foldl next s = out.foldl next s' := by
  cases run with
  | nil => exact ⟨s, h, by simp, rfl⟩
  | cons x run =>
    refine ⟨s.write (String.ofList (x :: run)), write_fine h.2.2 _, write_text h.2.1 _, ?_⟩
    have : ¬ (String.ofList (x :: run) == "\\") = true := by
      rw [beq_iff_eq, ← String.toList_inj]
      rintro same
      simp only [String.toList_ofList] at same
      rw [same] at clean
      simp at clean
    simp only [cut.closed, List.foldl_cons]
    congr 1
    simp only [next, h.1, h.2.2]
    rw [ite_eq_right (by simp), ite_eq_right (by simp), ite_eq_right this]

theorem cut_clean {more : List Char} (clean : '\\' ∉ more) (st : List Char × List String) :
    more.foldr (cut ['\\']) st = (more ++ st.1, st.2) := by
  induction more with
  | nil => rfl
  | cons x more ih =>
    simp only [List.mem_cons, not_or] at clean
    simp [ih clean.2, cut, Ne.symm clean.1]

/-- Cutting an escaped text at its backslashes and reading the pieces gives the text. `st.1` is the part before the first backslash. -/
theorem read_pieces (letters : List Char) :
    let st := (letters.flatMap escaped).foldr (cut ['\\']) ([], [])
    '\\' ∉ st.1 ∧ ∃ rest, letters = st.1 ++ rest ∧ ∀ s : Spelled, s.Fine →
      (st.2.foldl next s).Fine ∧ (st.2.foldl next s).text.text = s.text.text ++ String.ofList rest := by
  induction letters with
  | nil => exact ⟨by simp, [], by simp, fun s h => ⟨h, by simp⟩⟩
  | cons c letters ih =>
    simp only [List.flatMap_cons, List.foldr_append]
    generalize (letters.flatMap escaped).foldr (cut ['\\']) ([], []) = st at ih ⊢
    obtain ⟨run, out⟩ := st
    obtain ⟨clean, rest, rfl, ih⟩ := ih
    simp only at clean ih ⊢
    rcases escaped_means c with ⟨same, other⟩ | ⟨first, more, code, means, clean', only⟩
    · rw [same]
      refine ⟨?_, rest, ?_, ?_⟩
      · simp [cut, other, clean, Ne.symm other]
      · simp [cut, other]
      · simpa [cut, other] using ih
    · rw [code]
      refine ⟨by simp [cut], c :: (run ++ rest), by simp [cut], fun s h => ?_⟩
      by_cases both : first = '\\'
      · obtain rfl := only both
        subst both
        obtain ⟨s', fine, text, same⟩ := read_closed (out := out) clean (write_fine (s := { s with open_ := true }) h.2.2 (String.ofList (c :: [])))
        have := means s [] h
        simp only [cut.closed] at same
        simp only [List.foldr_cons, List.foldr_nil, cut, List.contains_cons, BEq.rfl, Bool.true_or, ite_true, cut.closed, List.foldl_cons]
        rw [show String.ofList ['\\'] = "\\" from rfl, show (s.next "\\").next "\\" = _ from this, same]
        refine ⟨(ih s' fine).1, ?_⟩
        rw [(ih s' fine).2, text, write_text (s := { s with open_ := true }) h.2.1, ← String.toList_inj]
        simp
      · have clean'' : '\\' ∉ first :: more := by simp [Ne.symm both, clean']
        rw [List.foldr_cons, cut_clean clean'']
        simp only [cut, List.contains_cons, BEq.rfl, Bool.true_or, ite_true, cut.closed, List.foldl_cons, List.cons_append]
        rw [show String.ofList ['\\'] = "\\" from rfl, ← List.cons_append, means s run h]
        have fine := write_fine (s := { s with open_ := true }) h.2.2 (String.ofList (c :: run))
        refine ⟨(ih _ fine).1, ?_⟩
        rw [(ih _ fine).2, write_text (s := { s with open_ := true }) h.2.1, ← String.toList_inj]
        simp

end Spelled

/-! ## Texts -/

theorem quote_letters (text : String) : (Text.quote text).toList = '"' :: (text.toList.flatMap escaped ++ ['"']) := by simp [Text.quote]

/-- What a text is written as is read as the same text. -/
theorem spelled_quote (text : String) : spelled (Text.quote text) = (text, "") := by
  have size : Text.length (Text.quote text) = (text.toList.flatMap escaped).length + 2 := by
    rw [Text.length, ← String.length_toList, quote_letters]; simp
  have inner : Text.take (Text.length (Text.quote text) - 2) (Text.drop 1 (Text.quote text)) = String.ofList (text.toList.flatMap escaped) := by
    rw [← String.toList_inj, toList_take, toList_drop, quote_letters, size]; simp
  have last : Text.drop (Text.length (Text.quote text) - 1) (Text.quote text) = "\"" := by
    rw [← String.toList_inj, toList_drop, quote_letters, size]; simp
  unfold spelled
  simp only [inner, last]
  rw [ite_eq_right (by rw [size]; simp)]
  obtain ⟨clean, rest, whole, read⟩ := Spelled.read_pieces text.toList
  generalize st_ : (text.toList.flatMap escaped).foldr (cut ['\\']) ([], []) = st at clean whole read
  by_cases simple : '\\' ∈ text.toList.flatMap escaped
  · have some_ : Text.has (String.ofList (text.toList.flatMap escaped)) "\\" = true := has_char (by rwa [String.toList_ofList])
    rw [ite_eq_right (by simp only [some_, Bool.not_true, Bool.false_eq_true, not_false_eq_true])]
    have start : ({} : Spelled).Fine := ⟨rfl, rfl, rfl⟩
    obtain ⟨s', fine', text', same⟩ := Spelled.read_closed (out := st.2) clean start
    have pieces_ : (Text.pieces (String.ofList (text.toList.flatMap escaped)) "\\").foldl Spelled.next {} = st.2.foldl Spelled.next s' := by
      rw [← same, ← st_]; simp [Text.pieces]
    obtain ⟨⟨a, b, c⟩, e⟩ := read s' fine'
    simp only [pieces_, a, b, c]
    rw [ite_eq_right (by simp), ite_eq_right (by simp), ite_eq_left (by simp), e, text']
    rw [Prod.mk.injEq, ← String.toList_inj]
    refine ⟨?_, rfl⟩
    rw [whole]; simp [Growing.text, Growing.pieces]
  · have none_ : Text.has (String.ofList (text.toList.flatMap escaped)) "\\" = false := by
      cases found : Text.has (String.ofList (text.toList.flatMap escaped)) "\\" with
      | false => rfl
      | true =>
        obtain ⟨before, after, eq⟩ := has_within found
        rw [← String.toList_inj] at eq
        exact absurd (by rw [show text.toList.flatMap escaped = _ from by simpa using eq]; simp) simple
    rw [ite_eq_left (by simp [none_]), Prod.mk.injEq, ← String.toList_inj]
    refine ⟨?_, rfl⟩
    rw [String.toList_ofList]
    generalize text.toList = letters at simple
    induction letters with
    | nil => rfl
    | cons c letters ih =>
      simp only [List.flatMap_cons, List.mem_append, not_or] at simple
      rcases Spelled.escaped_means c with ⟨same, _⟩ | ⟨first, more, code, _⟩
      · rw [List.flatMap_cons, same, ih simple.2]; rfl
      · rw [code] at simple; simp at simple

/-! ## Tokens -/

/-- The characters that end a word. -/
def isMark (c : Char) : Prop := c ∈ "{}[]:,".toList

instance : DecidablePred isMark := fun c => inferInstanceAs (Decidable (c ∈ "{}[]:,".toList))

theorem plain_add {t : Tokens} (h : t.place = 0) {c : Char} (quote : c ≠ '"') (mark : ¬ isMark c) : t.add c = { t with run := c :: t.run } := by
  unfold Tokens.add isMark at *
  rw [ite_eq_left h, ite_eq_right quote, ite_eq_right (by simpa using mark)]

theorem plain_fold {t : Tokens} (h : t.place = 0) {letters : List Char} (plain : ∀ c ∈ letters, c ≠ '"' ∧ ¬ isMark c) :
    letters.foldl Tokens.add t = { t with run := letters.reverse ++ t.run } := by
  induction letters generalizing t with
  | nil => rfl
  | cons c letters ih =>
    rw [List.foldl_cons, plain_add h (plain c (by simp)).1 (plain c (by simp)).2, ih (t := { t with run := c :: t.run }) h fun d mem => plain d (by simp [mem])]
    simp

theorem mark_add {t : Tokens} (h : t.place = 0) {c : Char} (mark : isMark c) :
    t.add c = { done := String.ofList [c] :: t.all, run := [], place := 0 } := by
  unfold Tokens.add isMark at *
  rw [ite_eq_left h, ite_eq_right (by rintro rfl; revert mark; decide), ite_eq_left (by simpa using mark)]
  rfl

/-- How an escaped character looks inside of a text. -/
theorem escaped_shape (c : Char) : (escaped c = [c] ∧ c ≠ '\\' ∧ c ≠ '"' ∧ ¬ c.toNat < 32)
    ∨ ∃ first more, escaped c = '\\' :: first :: more ∧ ¬ first.toNat < 32 ∧ ∀ d ∈ more, d ≠ '\\' ∧ d ≠ '"' ∧ ¬ d.toNat < 32 := by
  unfold escaped
  iterate 7
    split
    · exact .inr ⟨_, _, rfl, by decide, by simp⟩
  split
  next h =>
    refine .inr ⟨_, _, rfl, by decide, ?_⟩
    generalize c.toNat = n at h
    revert n
    decide
  next a b _ _ _ _ _ d => exact .inl ⟨rfl, b, a, d⟩

theorem inside_add {t : Tokens} (h : t.place = 1) {c : Char} (a : c ≠ '\\') (b : c ≠ '"') (d : ¬ c.toNat < 32) :
    t.add c = { t with run := c :: t.run } := by
  unfold Tokens.add
  rw [ite_eq_right (by omega), ite_eq_right d, ite_eq_right (by omega), ite_eq_right a, ite_eq_right b]

theorem inside_fold {t : Tokens} (h : t.place = 1) {letters : List Char} (plain : ∀ d ∈ letters, d ≠ '\\' ∧ d ≠ '"' ∧ ¬ d.toNat < 32) :
    letters.foldl Tokens.add t = { t with run := letters.reverse ++ t.run } := by
  induction letters generalizing t with
  | nil => rfl
  | cons c letters ih =>
    obtain ⟨a, b, d⟩ := plain c (by simp)
    rw [List.foldl_cons, inside_add h a b d, ih (t := { t with run := c :: t.run }) h fun d mem => plain d (by simp [mem])]
    simp

theorem escaped_fold {t : Tokens} (h : t.place = 1) (letters : List Char) :
    (letters.flatMap escaped).foldl Tokens.add t = { t with run := (letters.flatMap escaped).reverse ++ t.run } := by
  induction letters generalizing t with
  | nil => rfl
  | cons c letters ih =>
    rw [List.flatMap_cons, List.foldl_append]
    have one : (escaped c).foldl Tokens.add t = { t with run := (escaped c).reverse ++ t.run } := by
      rcases escaped_shape c with ⟨same, a, b, d⟩ | ⟨first, more, code, big, plain⟩
      · rw [same]; exact inside_add h a b d
      · rw [code, List.foldl_cons, List.foldl_cons]
        have open_ : t.add '\\' = { t with run := '\\' :: t.run, place := 2 } := by
          unfold Tokens.add
          rw [ite_eq_right (by omega), ite_eq_right (by decide), ite_eq_right (by omega), ite_eq_left rfl]
        have next_ : ({ t with run := '\\' :: t.run, place := 2 } : Tokens).add first = { t with run := first :: '\\' :: t.run } := by
          unfold Tokens.add
          rw [ite_eq_right (by simp), ite_eq_right big, ite_eq_left rfl]
          simp [h]
        rw [open_, next_, inside_fold (t := { t with run := first :: '\\' :: t.run }) h plain]
        simp
    rw [one, ih (by exact h)]
    simp

/-- A text is one token. -/
theorem quote_fold {t : Tokens} (h : t.place = 0) (text : String) :
    (Text.quote text).toList.foldl Tokens.add t = { done := Text.quote text :: t.all, run := [], place := 0 } := by
  have first : t.add '"' = { done := t.all, run := ['"'], place := 1 } := by
    unfold Tokens.add; rw [ite_eq_left h, ite_eq_left rfl]
  rw [quote_letters, List.foldl_cons, first, List.foldl_append, escaped_fold rfl, List.foldl_cons, List.foldl_nil]
  unfold Tokens.add
  rw [ite_eq_right (by simp), ite_eq_right (by decide), ite_eq_right (by simp), ite_eq_right (by decide), ite_eq_left rfl]
  have : String.ofList ('"' :: ((text.toList.flatMap escaped).reverse ++ ['"'])).reverse = Text.quote text := by
    rw [← String.toList_inj, quote_letters]; simp
  simp only [this]

/-! ## Values -/

/-- The reader after the tokens so far. -/
def seen (t : Tokens) (r : Reader) : Reader := t.all.reverse.foldl Reader.next r

theorem seen_cons (token : String) (t : Tokens) (r : Reader) :
    seen { done := token :: t.all, run := [], place := 0 } r = (seen t r).next token := by
  simp [seen, Tokens.all]

theorem seen_mark {t : Tokens} (h : t.place = 0) {c : Char} (mark : isMark c) (r : Reader) :
    (t.add c).place = 0 ∧ (t.add c).run = [] ∧ seen (t.add c) r = (seen t r).next (String.ofList [c]) := by
  rw [mark_add h mark]; exact ⟨rfl, rfl, seen_cons _ t r⟩

/-- A word such as `true` or `1.5` that stands for `json`. -/
def IsWord (token : String) (json : Json) : Prop :=
  token ≠ "" ∧ (∀ c ∈ token.toList, c ≠ '"' ∧ ¬ isMark c) ∧ word token = some json

theorem next_word {token : String} {json : Json} (h : IsWord token json) {r : Reader} (fine : r.wrong = "") (wants : r.wants = true) :
    r.next token = r.take json := by
  obtain ⟨some_, plain, means⟩ := h
  have other (c : Char) (bad : c = '"' ∨ isMark c) : token ≠ String.ofList [c] := by
    rintro rfl
    have := plain c (by simp)
    rcases bad with rfl | bad
    · exact this.1 rfl
    · exact this.2 bad
  have start : ¬ (Text.take 1 token == "\"") = true := by
    rw [beq_iff_eq, ← String.toList_inj, toList_take]
    cases letters : token.toList with
    | nil => simp
    | cons c rest =>
      have := (plain c (by simp [letters])).1
      simpa using this
  unfold Reader.next
  rw [ite_eq_right (by simp [fine])]
  split
  · exact absurd rfl (other ':' (.inr (by decide)))
  · exact absurd rfl (other ',' (.inr (by decide)))
  · exact absurd rfl (other '{' (.inr (by decide)))
  · exact absurd rfl (other '}' (.inr (by decide)))
  · exact absurd rfl (other '[' (.inr (by decide)))
  · exact absurd rfl (other ']' (.inr (by decide)))
  · rw [ite_eq_right start, means]
    simp [Reader.value, wants]

theorem next_text {text : String} {r : Reader} (fine : r.wrong = "") : r.next (Text.quote text) = r.spell text := by
  have letters := quote_letters text
  have other (c : Char) : Text.quote text ≠ String.ofList [c] := by
    intro same
    rw [same] at letters
    simp at letters
  have start : (Text.take 1 (Text.quote text) == "\"") = true := by
    rw [beq_iff_eq, ← String.toList_inj, toList_take, letters]; rfl
  unfold Reader.next
  rw [ite_eq_right (by simp [fine])]
  split
  · exact absurd ‹_› (other ':')
  · exact absurd ‹_› (other ',')
  · exact absurd ‹_› (other '{')
  · exact absurd ‹_› (other '}')
  · exact absurd ‹_› (other '[')
  · exact absurd ‹_› (other ']')
  · rw [ite_eq_left start, spelled_quote]
    simp

/-! ## Lists and objects -/

theorem Frame.add_fields (f : Frame) (json : Json) : (f.add json).fields = f.fields ++ [(f.name, json)] := by
  unfold Frame.add Frame.fields
  repeat' split
  all_goals simp

theorem Frame.add_name (f : Frame) (json : Json) : (f.add json).name = f.name ∧ (f.add json).isList = f.isList := by
  unfold Frame.add
  repeat' split
  all_goals exact ⟨rfl, rfl⟩

/-- What the reader looks for before an item of a list, or before a field of an object. -/
def Ready (isList : Bool) (expects : Expects) : Prop :=
  if isList then expects = .value ∨ expects = .valueOrEnd else expects = .name ∨ expects = .nameOrEnd

/-- `written` is read as `field` in a list or an object, if there's room for `room` more levels inside. -/
def Part (room : Nat) (isList : Bool) (written : String) (field : String × Json) : Prop :=
  ∀ (t : Tokens) (r : Reader) (expects : Expects) (frame : Frame) (outer : List Frame) (result : Json),
    t.place = 0 → t.run = [] → Ready isList expects → frame.isList = isList → (isList = true → frame.name = "") →
    outer.length + 1 + room ≤ deepest → seen t r = { expects, frames := frame :: outer, result, wrong := "" } →
    (written.toList.foldl Tokens.add t).place = 0 ∧ ∃ after : Frame, after.isList = isList ∧ (isList = true → after.name = "") ∧
      after.fields = frame.fields ++ [field] ∧
      seen (written.toList.foldl Tokens.add t) r = { expects := .commaOrEnd, frames := after :: outer, result, wrong := "" }

/-- The same for all items or fields, with commas between them. -/
theorem parts_read {room : Nat} {isList : Bool} {α : Type} {write : α → String} {field : α → String × Json} :
    ∀ {xs : List α}, xs ≠ [] → (∀ x ∈ xs, Part room isList (write x) (field x)) →
    ∀ (t : Tokens) (r : Reader) (expects : Expects) (frame : Frame) (outer : List Frame) (result : Json),
    t.place = 0 → t.run = [] → Ready isList expects → frame.isList = isList → (isList = true → frame.name = "") →
    outer.length + 1 + room ≤ deepest → seen t r = { expects, frames := frame :: outer, result, wrong := "" } →
    ((",".intercalate (xs.map write)).toList.foldl Tokens.add t).place = 0 ∧ ∃ after : Frame, after.isList = isList ∧
      after.fields = frame.fields ++ xs.map field ∧
      seen ((",".intercalate (xs.map write)).toList.foldl Tokens.add t) r
        = { expects := .commaOrEnd, frames := after :: outer, result, wrong := "" } := by
  intro xs
  induction xs with
  | nil => intro h; exact absurd rfl h
  | cons x rest ih =>
    intro _ all t r expects frame outer result place run ready kind name depth now
    obtain ⟨place', after, kind', name', fields', now'⟩ :=
      all x (by simp) t r expects frame outer result place run ready kind name depth now
    cases rest with
    | nil => exact ⟨by simpa using place', after, kind', by simpa using fields', by simpa using now'⟩
    | cons y rest =>
      simp only [List.map_cons, String.intercalate_cons_cons, String.toList_append, List.foldl_append] at ih ⊢
      obtain ⟨place'', run'', now''⟩ := seen_mark place' (c := ',') (by decide) r
      have now'' : seen (Tokens.add ((write x).toList.foldl Tokens.add t) ',') r
          = { expects := if isList then .value else .name, frames := after :: outer, result, wrong := "" } := by
        rw [now'', now']
        simp [Reader.next, kind']
      have := ih (by simp) (fun z mem => all z (by simp only [List.mem_cons] at mem ⊢; exact .inr mem)) _ r _ after outer result place'' run''
        (by cases isList <;> simp [Ready]) kind' name' depth now''
      obtain ⟨a, last, b, c, d⟩ := this
      exact ⟨a, last, b, by rw [c, fields']; simp, d⟩

/-- Values that can be read again: numbers are written as JavaScript writes them, and there are at most `room` levels. -/
inductive Proper : Nat → Json → Prop
  | null {room : Nat} : Proper room null
  | bool {room : Nat} (value : Bool) : Proper room (bool value)
  | num {room : Nat} {text : String} : IsWord text (num text) → Proper room (num text)
  | str {room : Nat} (text : String) : Proper room (str text)
  | list {room : Nat} {items : List Json} : (∀ item ∈ items, Proper room item) → Proper (room + 1) (list items)
  | obj {room : Nat} {fields : List (String × Json)} : (∀ field ∈ fields, Proper room field.2) → Proper (room + 1) (obj fields)

theorem word_null : IsWord "null" null := ⟨by decide, by decide, rfl⟩

theorem word_bool (value : Bool) : IsWord (if value then "true" else "false") (bool value) := by
  cases value <;> exact ⟨by decide, by decide, rfl⟩

theorem word_reads {token : String} {json : Json} (h : IsWord token json) {t : Tokens} {r : Reader} (place : t.place = 0) (run : t.run = [])
    (fine : (seen t r).wrong = "") (wants : (seen t r).wants = true) :
    (token.toList.foldl Tokens.add t).place = 0 ∧ seen (token.toList.foldl Tokens.add t) r = (seen t r).take json := by
  rw [plain_fold place h.2.1]
  refine ⟨place, ?_⟩
  rw [← next_word h fine wants]
  have some_ : token.toList ≠ [] := by simpa using h.1
  obtain ⟨c, rest, letters⟩ := List.exists_cons_of_ne_nil some_
  have : ({ t with run := token.toList.reverse ++ t.run } : Tokens).all = token :: t.all := by
    simp only [Tokens.all, run, List.append_nil, List.isEmpty_reverse, List.reverse_reverse, String.ofList_toList]
    simp [letters]
  simp [seen, this]

/-- Reading a value from any place where one can come. -/
theorem value_reads {room : Nat} {json : Json} (h : Proper room json) : ∀ {t : Tokens} {r : Reader}, t.place = 0 → t.run = [] →
    (seen t r).wrong = "" → (seen t r).wants = true → (seen t r).frames.length + room ≤ deepest →
    (json.text.toList.foldl Tokens.add t).place = 0 ∧ seen (json.text.toList.foldl Tokens.add t) r = (seen t r).take json := by
  induction h with
  | null => intro t r place run fine wants _; rw [Json.text]; exact word_reads word_null place run fine wants
  | bool value => intro t r place run fine wants _; rw [Json.text]; exact word_reads (word_bool value) place run fine wants
  | num word => intro t r place run fine wants _; rw [Json.text]; exact word_reads word place run fine wants
  | str text =>
    intro t r place run fine wants _
    rw [Json.text, quote_fold place, seen_cons, next_text fine]
    exact ⟨rfl, by simp [Reader.spell, wants]⟩
  | @list room items _ ih =>
    intro t r place run fine wants depth
    have written : (list items).text = "[" ++ ",".intercalate (items.map fun item => item.text) ++ "]" := by rw [Json.text]
    rw [written]
    simp only [String.toList_append, List.foldl_append]
    obtain ⟨place₁, run₁, now₁⟩ := seen_mark place (c := '[') (by decide) r
    have now₁ : seen (Tokens.add t '[') r
        = { expects := .valueOrEnd, frames := { isList := true } :: (seen t r).frames, result := (seen t r).result, wrong := "" } := by
      rw [now₁]
      have : ¬ deepest ≤ (seen t r).frames.length := by omega
      simp [Reader.next, fine, wants, Reader.enter, this]
    have inside : ((",".intercalate (items.map fun item => item.text)).toList.foldl Tokens.add (Tokens.add t '[')).place = 0 ∧
        ∃ after : Frame, ∃ expects, after.isList = true ∧ (after.fields.map fun field => field.2) = items ∧
          (expects = .valueOrEnd ∨ expects = .commaOrEnd) ∧
          seen ((",".intercalate (items.map fun item => item.text)).toList.foldl Tokens.add (Tokens.add t '[')) r
            = { expects, frames := after :: (seen t r).frames, result := (seen t r).result, wrong := "" } := by
      by_cases none_ : items = []
      · subst none_
        exact ⟨by simpa using place₁, { isList := true }, _, rfl, by simp [Frame.fields], .inl rfl, by simpa using now₁⟩
      · obtain ⟨a, after, b, c, d⟩ := parts_read (field := fun item => ("", item)) none_ (fun item mem => by
          intro t r expects frame outer result place run ready kind name depth now
          have := ih item mem place run (by rw [now]) (by rw [now]; rcases ready with rfl | rfl <;> rfl) (by rw [now]; exact depth)
          rw [now] at this
          refine ⟨this.1, frame.add item, by rw [(frame.add_name item).2, kind], fun h => by rw [(frame.add_name item).1, name h], ?_, this.2⟩
          rw [frame.add_fields, name rfl]) (Tokens.add t '[') r _ _ _ _ place₁ run₁ (show Ready true .valueOrEnd from .inr rfl) rfl (fun _ => rfl) (by omega) now₁
        exact ⟨a, after, _, b, by rw [c]; simp [Frame.fields, Function.comp_def], .inr rfl, d⟩
    obtain ⟨place₂, after, expects, kind, same, ready, now₂⟩ := inside
    obtain ⟨place₃, run₃, now₃⟩ := seen_mark place₂ (c := ']') (by decide) r
    refine ⟨place₃, ?_⟩
    refine Eq.trans now₃ ?_
    rw [now₂]
    have : (expects == .valueOrEnd || expects == .commaOrEnd) = true := by rcases ready with rfl | rfl <;> rfl
    simp only [Reader.next, Reader.leave, kind, this, same]
    unfold Reader.take
    cases (seen t r).frames <;> simp [fine]
  | @obj room fields _ ih =>
    intro t r place run fine wants depth
    have written : (obj fields).text = "{" ++ ",".intercalate (fields.map fun field => Text.quote field.1 ++ ":" ++ field.2.text) ++ "}" := by
      rw [Json.text]
    rw [written]
    simp only [String.toList_append, List.foldl_append]
    obtain ⟨place₁, run₁, now₁⟩ := seen_mark place (c := '{') (by decide) r
    have now₁ : seen (Tokens.add t '{') r
        = { expects := .nameOrEnd, frames := { isList := false } :: (seen t r).frames, result := (seen t r).result, wrong := "" } := by
      rw [now₁]
      have : ¬ deepest ≤ (seen t r).frames.length := by omega
      simp [Reader.next, fine, wants, Reader.enter, this]
    have inside : ((",".intercalate (fields.map fun field => Text.quote field.1 ++ ":" ++ field.2.text)).toList.foldl Tokens.add
          (Tokens.add t '{')).place = 0 ∧
        ∃ after : Frame, ∃ expects, after.isList = false ∧ after.fields = fields ∧ (expects = .nameOrEnd ∨ expects = .commaOrEnd) ∧
          seen ((",".intercalate (fields.map fun field => Text.quote field.1 ++ ":" ++ field.2.text)).toList.foldl Tokens.add (Tokens.add t '{')) r
            = { expects, frames := after :: (seen t r).frames, result := (seen t r).result, wrong := "" } := by
      by_cases none_ : fields = []
      · subst none_
        exact ⟨by simpa using place₁, { isList := false }, _, rfl, by simp [Frame.fields], .inl rfl, by simpa using now₁⟩
      · obtain ⟨a, after, b, c, d⟩ := parts_read (write := fun field => Text.quote field.1 ++ ":" ++ field.2.text) (field := fun field => field) none_ (fun field mem => by
          intro t r expects frame outer result place run ready kind name depth now
          simp only [String.toList_append, List.foldl_append]
          rw [quote_fold place]
          have named : seen { done := Text.quote field.1 :: t.all, run := [], place := 0 } r
              = { expects := .colon, frames := { frame with name := field.1 } :: outer, result, wrong := "" } := by
            rw [seen_cons, next_text (by rw [now]), now]
            rcases ready with rfl | rfl <;> rfl
          obtain ⟨place₂, run₂, now₂⟩ := seen_mark (t := { done := Text.quote field.1 :: t.all, run := [], place := 0 }) rfl (c := ':') (by decide) r
          rw [named] at now₂
          have now₂ : seen (Tokens.add { done := Text.quote field.1 :: t.all, run := [], place := 0 } ':') r
              = { expects := .value, frames := { frame with name := field.1 } :: outer, result, wrong := "" } := now₂
          have := ih field mem place₂ run₂ (by rw [now₂]) (by rw [now₂]; rfl) (by rw [now₂]; exact depth)
          rw [now₂] at this
          refine ⟨this.1, ({ frame with name := field.1 } : Frame).add field.2, by rw [(Frame.add_name _ _).2]; exact kind, nofun, ?_, this.2⟩
          rw [Frame.add_fields]; rfl) (Tokens.add t '{') r _ _ _ _ place₁ run₁ (show Ready false .nameOrEnd from .inr rfl) rfl nofun (by omega) now₁
        exact ⟨a, after, _, b, by rw [c]; simp [Frame.fields], .inr rfl, d⟩
    obtain ⟨place₂, after, expects, kind, same, ready, now₂⟩ := inside
    obtain ⟨place₃, run₃, now₃⟩ := seen_mark place₂ (c := '}') (by decide) r
    refine ⟨place₃, ?_⟩
    refine Eq.trans now₃ ?_
    rw [now₂]
    have : (expects == .nameOrEnd || expects == .commaOrEnd) = true := by rcases ready with rfl | rfl <;> rfl
    simp only [Reader.next, Reader.leave, kind, this, same]
    unfold Reader.take
    cases (seen t r).frames <;> simp [fine]

/-- What was written is read as the same value: the same fields in the same order, and every digit. -/
theorem read_text {json : Json} (proper : Proper deepest json) (short : Text.length json.text ≤ longest) : read json.text = .value json := by
  obtain ⟨_, now⟩ := value_reads proper (t := {}) (r := {}) rfl rfl rfl rfl (by simp [seen, Tokens.all])
  have now : (Text.tokens json.text).foldl Reader.next {} = { expects := .nothing, result := json } := now
  unfold read
  rw [ite_eq_right (by omega), now]
  rfl

end Json
end Decorum
