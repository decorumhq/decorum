import Decorum.Text.Growing
import Decorum.Text.Tables

/-!
# The sentences of a text

What the model writes is said sentence by sentence, while the rest is still being written. The rules are those of Unicode (UAX 29).
-/

namespace Decorum
namespace Text

/-! ## The roles in the table -/

def attachedMark := 4
def spaceBetween := 5
def smallLetter := 6
def capital := 7
def otherLetter := 8
def number := 9
/-- A point, which can also belong to an abbreviation. -/
def point := 10
/-- A comma and the like. -/
def goingOn := 11
/-- A question mark and the like. -/
def ending := 12
/-- Quotes and brackets that close. -/
def closing := 13

def isLineBreak (k : Nat) : Bool := 1 ≤ k && k ≤ 3
def isEnd (k : Nat) : Bool := k == point || k == ending

/-- Where in a sentence we are. -/
inductive Place
  | inside
  /-- Behind a mark that can end it, behind the quotes after the mark, and behind the spaces after those. -/
  | mark
  | closing
  | space
  /-- Behind a point and something that isn't a letter. If a small letter comes next, the sentence goes on. -/
  | unsure
deriving Repr, DecidableEq, Inhabited

/-- A text that is being divided into sentences. -/
structure Sentences where
  done : Growing := {}
  /-- The last sentence, which can go on. -/
  current : Growing := {}
  empty : Bool := true
  /-- What belongs to the next sentence, unless a small letter comes. -/
  tail : Growing := {}
  place : Place := .inside
  /-- Whether the last mark was a point. -/
  abbreviated : Bool := false
  before : Nat := 0
  last : Nat := 0

/-- Adds a character to the last sentence. -/
def Sentences.put (s : Sentences) (k : Nat) (c : String) : Sentences :=
  { s with
    current := (if s.tail.isEmpty then s.current else s.current.add s.tail.text).add c, empty := false, tail := {}, before := s.last, last := k
    abbreviated := if isEnd k then k == point else s.abbreviated
    place := if isEnd k then .mark
      else if s.place == .inside || s.place == .unsure then .inside
      else if k == closing then .closing
      else if k == spaceBetween then .space else .inside }

/-- Ends the last sentence. -/
def Sentences.cut (s : Sentences) : Sentences :=
  { s with
    done := if s.empty then s.done else s.done.add s.current.text
    current := s.tail
    empty := s.tail.isEmpty, tail := {}, place := .inside }

/-- Whether the sentence goes on behind a mark, the quotes after it, or spaces. -/
def Sentences.continues (s : Sentences) (k : Nat) : Bool :=
  (s.place == .mark && s.abbreviated && (k == number || (k == capital && (s.before == capital || s.before == smallLetter))))
    || k == goingOn || isEnd k || k == spaceBetween || isLineBreak k
    || (s.place != .space && k == closing) || (s.abbreviated && k == smallLetter)

def Sentences.add (s : Sentences) (code : Nat) : Sentences :=
  let k := digitAt breakRows (breakClass code + 1)
  let c := ofCode code
  if s.last == 1 && k == 2 then { s with current := s.current.add c, last := k } else
  let s := if isLineBreak s.last then { s.cut with last := 0, before := 0 } else s
  if k == attachedMark && !s.empty then
    if s.tail.isEmpty then { s with current := s.current.add c } else { s with tail := s.tail.add c }
  else match s.place with
  | .inside => s.put k c
  | .unsure =>
    if k == smallLetter then s.put k c
    else if k == otherLetter || k == capital || isLineBreak k || isEnd k then s.cut.put k c
    else { s with tail := s.tail.add c, before := s.last, last := k }
  | _ =>
    if s.continues k then s.put k c
    else if s.abbreviated && k != otherLetter && k != capital then { s with tail := Growing.add {} c, place := .unsure, before := s.last, last := k }
    else s.cut.put k c

/-- Splits a stream of text into sentences, so that each one can be said as soon as it's complete. -/
structure Stream where
  /-- Empty lines before the sentence that is still open. -/
  blank : Growing := {}
  current : Sentences := {}

/-- Adds empty lines to the sentence that follows them. -/
def whole (blank : Growing) (sentences : List String) : Growing × Growing :=
  sentences.foldl (fun (blank, out) sentence =>
    if (strip sentence).isEmpty then (blank.add sentence, out) else ({}, out.add (blank.add sentence).text)) (blank, {})

/-- Adds text, and returns the sentences that are certain to be complete now. -/
def Stream.push (s : Stream) (text : String) : Stream × List String :=
  let current := (codes text).foldl Sentences.add s.current
  let current := if current.tail.isEmpty then current else current.cut
  let (blank, out) := whole s.blank current.done.pieces
  ({ blank, current := { current with done := {} } }, out.pieces)

/-- What is left at the end of the stream. -/
def Stream.finish (s : Stream) : List String :=
  let rest := s.blank.text ++ s.current.current.text
  if (strip rest).isEmpty then [] else [rest]

/-- The sentences of a whole text. -/
def sentences (text : String) : List String :=
  let (rest, out) := Stream.push {} text
  out ++ rest.finish

end Text
end Decorum
