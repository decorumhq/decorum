import Decorum.Text.Normal

/-!
# The characters of a text, and how much of it was heard

A character is what people count as one, such as `é`, 한, a family emoji or a flag, even if it has several code points. The rules are those of
Unicode (UAX 29).
-/

namespace Decorum
namespace Text

/-! ## The roles in the table -/

def carriageReturn := 1
def lineFeed := 2
def joiner := 5
/-- Half of a flag. -/
def regional := 6
def prefixed := 7
def leading := 9
def vowel := 10
def trailing := 11
def syllable := 12
def fullSyllable := 13
def picture := 14
/-- Indian consonants, and the signs that link them. -/
def consonant := 15
def linker := 16

/-- The role of a code point. Korean syllables are computed. -/
def characterClass (c : Nat) : Nat :=
  if 0xAC00 ≤ c && c ≤ 0xD7A3 then (if (c - 0xAC00) % 28 == 0 then syllable else fullSyllable) else digitAt breakRows (breakClass c)

def isControl (k : Nat) : Bool := 1 ≤ k && k ≤ 3
/-- Marks: 4 and 17 differ in whether they may stand between Indian consonants. -/
def isMark (k : Nat) : Bool := k == 4 || k == 17 || k == linker

/-- A text that is being divided into characters. -/
structure Characters where
  done : Growing := {}
  /-- The last character, which can go on. -/
  current : Growing := {}
  last : Nat := 0
  /-- Whether the last character is half a flag. -/
  half : Bool := false
  /-- 1 behind an emoji, 2 if a joiner follows it. -/
  emoji : Nat := 0
  /-- 1 behind an Indian consonant, 2 if a linker follows it. -/
  linked : Nat := 0

/-- Whether a code point with this role belongs to the last character. -/
def Characters.holds (s : Characters) (k : Nat) : Bool :=
  if s.last == carriageReturn then k == lineFeed
  else if isControl s.last || isControl k then false
  else isMark k || k == joiner || k == 8 || s.last == prefixed
    || (s.last == leading && (k == leading || k == vowel || k == syllable || k == fullSyllable))
    || ((s.last == syllable || s.last == vowel) && (k == vowel || k == trailing))
    || ((s.last == fullSyllable || s.last == trailing) && k == trailing)
    || (s.linked == 2 && k == consonant) || (s.emoji == 2 && k == picture) || (s.half && k == regional)

def Characters.add (s : Characters) (c : Nat) : Characters :=
  let k := characterClass c
  let same := !s.current.isEmpty && s.holds k
  { done := if same || s.current.isEmpty then s.done else s.done.add s.current.text
    current := (if same then s.current else {}).add (ofCode c)
    last := k
    half := k == regional && !(same && s.half)
    emoji := if k == picture || (s.emoji == 1 && isMark k) then 1 else if s.emoji == 1 && k == joiner then 2 else 0
    linked := if k == consonant then 1 else if 0 < s.linked && k == linker then 2 else if k == 4 || k == joiner then s.linked else 0 }

/-- The characters of a text, as people count them. -/
def characters (text : String) : List String :=
  let s := (codes text).foldl Characters.add {}
  if s.current.isEmpty then [] else (s.done.add s.current.text).pieces

/-! ## What was heard -/

/-- What is heard of a character. It's empty for spaces, emoji and flags. -/
def sound (character : String) : String :=
  let first := code character
  let k := characterClass first
  if isBlank first || k == picture || k == regional then "" else
  -- The last one is the frame around the digit of a keycap emoji.
  "".intercalate (((codes (normal character)).filter fun c => !isInvisible c && c != 0x20E3).map fun c => ofCode c)

/-- The start of `text` that `heard` covers, exactly as it's written in `text`. The two are compared character by character. Spaces and
emoji can differ, but at any other difference the comparison stops. So an output that says "twelve hundred" for "1200" still has
to report "1200". -/
def upTo (text heard : String) : String :=
  let written := (characters text).map fun c => (c, sound c)
  let loud := (written.map fun c => c.2).filter fun s => !s.isEmpty
  let sounds := ((characters heard).map sound).filter fun s => !s.isEmpty
  let same := ((loud.zip sounds).takeWhile fun (a, b) => a == b).length
  if same == loud.length then text else
  -- `left` sounds were heard from here on. A character without a sound only counts if one of them follows.
  let (_, size, _) := written.foldl (fun (left, size, silent) (c, sound) =>
    if sound.isEmpty then (left, size, silent + length c)
    else if 0 < left then (left - 1, size + silent + length c, 0) else (left, size, silent)) (same, 0, 0)
  take size text

end Text
end Decorum
