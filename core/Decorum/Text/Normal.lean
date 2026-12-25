import Decorum.Text.Growing
import Decorum.Text.Tables

/-!
# One way to write each character (NFKC)

The same text can be written in several ways: `é` as one code point or as two, digits in full width, ligatures. Before texts are compared,
they're brought into one form.
-/

namespace Decorum
namespace Text

/-- The parts of a code point. Those of Korean syllables are computed. -/
def partsOf (c : Nat) : List Nat :=
  if 0xAC00 ≤ c && c ≤ 0xD7A3 then
    let i := c - 0xAC00
    let start := [0x1100 + i / 588, 0x1161 + i % 588 / 28]
    if i % 28 == 0 then start else start ++ [0x11A7 + i % 28]
  else
    match decomposed.get c with
    | [] => [c]
    | parts => parts

/-- Finds `b` in a list of pairs, and returns what stands behind it. -/
def behind (b : Nat) (pairs : List Nat) : Option Nat :=
  (pairs.foldl (fun (found : Option Nat × Option Nat) x =>
    match found with
    | (result, none) => (result, some x)
    | (result, some second) => (if second == b then some x else result, none)) (none, none)).1

/-- The code point that two of them combine to. -/
def combined (a b : Nat) : Option Nat :=
  if 0x1100 ≤ a && a ≤ 0x1112 && 0x1161 ≤ b && b ≤ 0x1175 then some (0xAC00 + ((a - 0x1100) * 21 + (b - 0x1161)) * 28)
  else if 0xAC00 ≤ a && a ≤ 0xD7A3 && (a - 0xAC00) % 28 == 0 && 0x11A8 ≤ b && b ≤ 0x11C2 then some (a + (b - 0x11A7))
  else behind b (paired.get a)

/-- A mark, such as an accent, and its place among the marks of a character. -/
structure Mark where
  code : Nat
  order : Nat

/-- A text that is being normalized. The last character is still open, because more marks can follow. -/
structure Normal where
  done : Growing := {}
  base : Option Nat := none
  /-- In their canonical order. -/
  marks : List Mark := []

/-- Combines the base with those marks for which there's a code point. A mark behind another one of the same order stays as it is. -/
def Normal.combine (n : Normal) : Normal :=
  n.marks.foldl (fun n mark =>
    match if n.marks.any fun x => x.order == mark.order then none else n.base.bind fun b => combined b mark.code with
    | some b => { n with base := some b }
    | none => { n with marks := n.marks ++ [mark] }) { n with marks := [] }

/-- The text so far, with the open character. -/
def Normal.closed (n : Normal) : Growing :=
  let n := n.combine
  n.done.add ("".intercalate ((n.base.toList ++ n.marks.map fun m => m.code).map fun c => ofCode c))

/-- Real characters have a few marks at most. Behind 30 of them, the next one starts again, because putting thousands in order would
take minutes. Unicode has the same limit for texts that are read bit by bit (UAX 15). -/
def mostMarks := 30

def Normal.add (n : Normal) (c : Nat) : Normal :=
  let order := (order.get c).head?.getD 0
  if order == 0 then
    let last := n.combine
    match if last.marks.isEmpty then last.base.bind fun b => combined b c else none with
    | some b => { last with base := some b }
    | none => { done := n.closed, base := some c }
  else if mostMarks ≤ n.marks.length then { done := n.closed, marks := [{ code := c, order }] }
  else
    let before := n.marks.takeWhile fun x => x.order ≤ order
    { n with marks := before ++ [{ code := c, order }] ++ n.marks.drop before.length }

/-- The text in the form NFKC of Unicode 17. -/
def normal (text : String) : String :=
  let all := codes text
  if all.any fun c => 160 ≤ c && digitAt wordRows (wordClass c + 2) == 1 then
    ((all.flatMap partsOf).foldl Normal.add {}).closed.text
  else text

end Text
end Decorum
