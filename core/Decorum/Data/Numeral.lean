import Decorum.Text.Tables

/-!
# Numbers as text

Values of the application can have decimals, but every language writes and rounds its floating point numbers differently. So here a number is
the text of its digits. It's always written the way JavaScript writes numbers, but no digit is lost.
-/

namespace Decorum

/-- The number that these digits stand for. -/
def digitsOf (text : String) : Nat := (Text.codes text).foldl (fun n c => n * 10 + (c - 48)) 0

/-- Whether a code point is one of the digits from 0 to 9. -/
def isDigit (c : Nat) : Bool := 48 ≤ c && c ≤ 57

/-- Whether a text has only the digits from 0 to 9, and at least one. -/
def onlyDigits (text : String) : Bool := !text.isEmpty && (Text.codes text).all isDigit

/-- The largest whole number that all languages can hold exactly: 2^53 - 1. -/
def largest : Nat := 9007199254740991

/-- `±0.digits × 10^(up - down)`. -/
structure Numeral where
  negative : Bool := false
  /-- Without zeros at either end. It's empty for zero. -/
  digits : String := ""
  up : Nat := 0
  down : Nat := 0
deriving Repr, DecidableEq, Inhabited

/-- How many zeros a text starts with. -/
def zerosBefore (digits : List String) : Nat := (digits.takeWhile fun c => c == "0").length

/-- The number `whole.part × 10^(up - down)`. -/
def Numeral.of (negative : Bool) (whole part : String) (up down : Nat) : Numeral :=
  let all := whole ++ part
  let digits := Text.chars all
  let front := zerosBefore digits
  if front == digits.length then {} else
  let back := zerosBefore digits.reverse
  { negative, digits := Text.take (digits.length - front - back) (Text.drop front all)
    up := up + Text.length whole - min front (up + Text.length whole)
    down := down + (front - (up + Text.length whole)) }

/-- At most 22 zeros. -/
def zeros (count : Nat) : String := Text.take count "0000000000000000000000"

/-- The number as JavaScript writes it: `1250.5`, `0.000001`, `1e+21`. -/
def Numeral.text (n : Numeral) : String :=
  let count := Text.length n.digits
  let first := Text.take 1 n.digits ++ (if count == 1 then "" else "." ++ Text.drop 1 n.digits)
  let size :=
    if count == 0 then "0"
    else if n.down < n.up then
      let whole := n.up - n.down
      if 21 < whole then first ++ "e+" ++ toString (whole - 1)
      else if count ≤ whole then n.digits ++ zeros (whole - count)
      else Text.take whole n.digits ++ "." ++ Text.drop whole n.digits
    else
      let gap := n.down - n.up
      if 5 < gap then first ++ "e-" ++ toString (gap + 1) else "0." ++ zeros gap ++ n.digits
  if n.negative then "-" ++ size else size

/-- The number after an `e`. Zeros before it don't count. Everything above 99999999 is the same, because no text has enough digits to make up
for it. -/
def powerOf (digits : String) : Option Nat :=
  if !onlyDigits digits then none else
  let rest := Text.drop (zerosBefore (Text.chars digits)) digits
  some (if Text.length rest ≤ 8 then digitsOf rest else 99999999)

/-- What's left of a number from its `e` on, as up and down. -/
def powerIn (parts : List String) : Option (Nat × Nat) :=
  match parts with
  | [] => some (0, 0)
  | [_, digits] => (powerOf digits).map fun n => (n, 0)
  | [_, "+", digits] => (powerOf digits).map fun n => (n, 0)
  | [_, "-", digits] => (powerOf digits).map fun n => (0, n)
  | _ => none

/-- Whether other languages can read the number, and not as infinite or as zero. The largest number they have starts with 0.17976931348623157 ×
10^309, and the smallest one is about 0.5 × 10^-323. Some programs write these two for "no limit". -/
def Numeral.isCommon (n : Numeral) : Bool :=
  let ordered (a b : String) : Bool := (Text.sorted [a, b]).head? == some a
  (n.up < n.down + 309 && n.down < n.up + 323) || (n.up == n.down + 309 && ordered n.digits "17976931348623157")
    || (n.down == n.up + 323 && ordered "3" n.digits)

/-- Reads a number as JSON allows it. Returns `none` for one that isn't common. -/
def Numeral.read (text : String) : Option Numeral :=
  let parts := Text.pieces text "-+.eE"
  let negative := parts.head? == some "-"
  let parts := if negative then parts.drop 1 else parts
  match parts with
  | [] => none
  | whole :: rest =>
    if !onlyDigits whole || (Text.take 1 whole == "0" && Text.length whole != 1) then none else
    let part := if rest.head? == some "." then (rest.drop 1).head?.getD "" else "0"
    let rest := if rest.head? == some "." then rest.drop 2 else rest
    if !onlyDigits part || !((rest.head?.map fun e => e == "e" || e == "E").getD true) then none else
    let read := (powerIn rest).map fun (up, down) => Numeral.of negative whole part up down
    if (read.map fun n => n.isCommon).getD false then read else none

/-- In ten-thousandths, rounded, or `none` if it's too large to be compared exactly. Half is rounded up, also below zero. -/
def Numeral.fixed (n : Numeral) : Option Int :=
  if n.digits.isEmpty then some 0
  else if n.up + 4 < n.down then some 0
  else
    let keep := n.up + 4 - n.down
    if 16 < keep then none else
    let kept := digitsOf (Text.take keep n.digits ++ zeros (keep - Text.length n.digits))
    let rest := Text.drop keep n.digits
    let next := digitsOf (Text.take 1 rest)
    let up := if n.negative && rest == "5" then false else 5 ≤ next
    let size := if up then kept + 1 else kept
    if largest < size then none else some (if n.negative then -(size : Int) else (size : Int))

end Decorum
