import Decorum.Text.Growing
import Decorum.Text.Tables

/-!
# Taking texts apart

Lines with values in them, names, lists for a reader, and the one-word answers of a model.
-/

namespace Decorum
namespace Text

/-- A part of a line such as `Move {visit}?`. -/
inductive Slot
  | words (text : String)
  | value (name : String)
deriving Repr, DecidableEq, Inhabited

/-- A line that is being divided. -/
structure Slots where
  /-- What ends with the name of a value, without the brace behind it. -/
  done : Growing := {}
  /-- What comes after that. -/
  tail : Growing := {}
  /-- Whether `tail` has an open brace. -/
  isOpen : Bool := false

def Slots.add (s : Slots) (piece : String) : Slots :=
  if s.isOpen && piece == "}" then { done := s.done.add s.tail.text }
  else { s with tail := s.tail.add piece, isOpen := s.isOpen || piece == "{" }

def wordsIn (text : String) : List Slot := if text.isEmpty then [] else [.words text]

/-- Splits a line like `Move {visit}?` into words and the names of values. Braces that don't belong to a pair are words. -/
def slots (line : String) : List Slot :=
  let s := (pieces line "{}").foldl Slots.add {}
  (s.done.pieces.flatMap fun part =>
    let name := (part.splitOn "{").getLast?.getD ""
    wordsIn (take (length part - length name - 1) part) ++ [.value (strip name)]) ++ wordsIn s.tail.text

/-- Whether a text can be the name of a fact: letters, digits and `_`, without a digit at the start. -/
def isName (text : String) : Bool :=
  let all := codes text
  (all.head?.map fun c => c == 95 || isLetter c).getD false && all.all fun c => c == 95 || isSpelled c

/-- A list for people to choose from: `"a"`, `"a" or "b"`, `"a", "b", or "c"`. -/
def either (texts : List String) : String :=
  match texts.reverse with
  | [] => ""
  | [one] => one
  | [b, a] => a ++ " or " ++ b
  | last :: before => ", ".intercalate before.reverse ++ ", or " ++ last

/-- A text the way evals compare it: on one line, without extra spaces, and in small letters. -/
def loose (text : String) : String := lower (oneLine text)

/-- The text with every run of spaces and line breaks as one space, also at both ends. -/
def spacedOnce (text : String) : String :=
  let all := codes text
  let side (c : Option Nat) : String := if (c.map fun c => isBlank c).getD false then " " else ""
  let inner := oneLine text
  if inner.isEmpty then side all.head? else side all.head? ++ inner ++ side all.getLast?

/-- What a model has written behind its thoughts, if it starts with them. -/
def withoutThoughts (text : String) : String :=
  match text.splitOn "<think>" with
  | before :: _ :: _ =>
    let rest := drop (length before + 7) text
    match rest.splitOn "</think>" with
    | thoughts :: _ :: _ => if (strip before).isEmpty then drop (length thoughts + 8) rest else text
    | _ => text
  | _ => text

/-- The letters from a to z in an answer that should be one word, such as "yes" for `**Yes.**`. -/
def oneWord (text : String) : String :=
  "".intercalate ((chars (lower (strip (withoutThoughts text)))).filter fun c => 97 ≤ code c && code c ≤ 122)

end Text
end Decorum
