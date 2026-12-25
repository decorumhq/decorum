import Decorum.Text.Ops

/-!
# Looking things up in the Unicode tables

`Tables/make.ts` writes the tables from the files of Unicode 17. They're texts of ASCII characters, so that every language can include them
as they are, without reading them first. Each character is a digit to the base of 91: `#` is 0, and there's no backslash.
-/

namespace Decorum
namespace Text

/-- The digit at a place of a table. -/
def digitAt (table : String) (i : Nat) : Nat :=
  let b := byte table i
  if b < 92 then b - 35 else b - 36

/-- A number with two digits. -/
def shortAt (table : String) (i : Nat) : Nat := digitAt table i * 91 + digitAt table (i + 1)

/-- A number with three digits. -/
def numberAt (table : String) (i : Nat) : Nat := shortAt table i * 91 + digitAt table (i + 2)

/-- The code points of a text. -/
def codes (text : String) : List Nat := (chars text).map fun c => code c

/-! ## Classes -/

/-- A class for each code point. `blocks` has the number of a block for every 64 code points, and `kinds` has the blocks. -/
def classAt (blocks kinds : String) (code : Nat) : Nat :=
  -- All others are like U+0378, which has no meaning.
  let place := if code < 0x40000 then code else if 0xE0000 ≤ code && code < 0xE1000 then code - 0xA0000 else 0x378
  digitAt kinds (shortAt blocks (place / 64 * 2) * 64 + place % 64)

def wordBlocks : String := include_str "tables/wordBlocks.txt"
def wordKinds : String := include_str "tables/wordKinds.txt"
/-- Four digits for each class: its role in a word, whether it's hidden, whether normalization can change it, and what it spells. -/
def wordRows : String := include_str "tables/wordRows.txt"
def breakBlocks : String := include_str "tables/breakBlocks.txt"
def breakKinds : String := include_str "tables/breakKinds.txt"
/-- Two digits for each class: its role in a character and in a sentence. -/
def breakRows : String := include_str "tables/breakRows.txt"

def wordClass (code : Nat) : Nat := classAt wordBlocks wordKinds code * 4
def breakClass (code : Nat) : Nat := classAt breakBlocks breakKinds code * 2

/-- Whether it's a space, a tab or a line break. These are the ones that JavaScript takes for spaces. -/
def isBlank (code : Nat) : Bool :=
  if code < 128 then code == 32 || (9 ≤ code && code ≤ 13) else code == 0xFEFF || (code != 0x85 && digitAt wordRows (wordClass code + 1) == 2)

/-- Whether it's invisible, like a joiner or a mark for the direction of a text. -/
def isInvisible (code : Nat) : Bool := digitAt wordRows (wordClass code + 1) == 1

def isLetter (code : Nat) : Bool := digitAt wordRows (wordClass code + 3) == 1

/-- Whether it's a letter or a digit in any script. -/
def isSpelled (code : Nat) : Bool := digitAt wordRows (wordClass code + 3) != 0

/-! ## Mappings -/

/-- What code points are mapped to. Each entry has 9 digits: the first code point, how many follow it, a rule, and a number. The
rules are in `Tables/pack.ts`. -/
structure Mapping where
  entries : String
  parts : String
  /-- How many entries there are. -/
  size : Nat

def mapping (entries parts : String) : Mapping := { entries, parts, size := length entries / 9 }

def decomposedTable : String := include_str "tables/decomposed.txt"
def decomposedParts : String := include_str "tables/decomposedParts.txt"
def pairedTable : String := include_str "tables/paired.txt"
def pairedParts : String := include_str "tables/pairedParts.txt"
def smallTable : String := include_str "tables/small.txt"
def smallParts : String := include_str "tables/smallParts.txt"
def orderTable : String := include_str "tables/order.txt"

def decomposed : Mapping := mapping decomposedTable decomposedParts
def paired : Mapping := mapping pairedTable pairedParts
def small : Mapping := mapping smallTable smallParts
def order : Mapping := mapping orderTable ""

/-- The place of the entry that may have this code point: the last one that doesn't start behind it. The search halves the part between `low`
and `high` each time, so 12 steps are enough for 4,096 entries. -/
def Mapping.search (m : Mapping) (code : Nat) : Nat → Nat → Nat → Nat
  | 0, low, _ => low * 9
  | steps + 1, low, high =>
    if high ≤ low + 1 then low * 9 else
    let mid := (low + high) / 2
    if numberAt m.entries (mid * 9) ≤ code then m.search code steps mid high else m.search code steps low mid

/-- `count` code points from the parts. -/
def Mapping.listed (m : Mapping) : Nat → Nat → List Nat
  | 0, _ => []
  | count + 1, place => numberAt m.parts place :: m.listed count (place + 3)

/-- What a code point is mapped to, or nothing. -/
def Mapping.get (m : Mapping) (code : Nat) : List Nat :=
  let entry := m.search code 12 0 m.size
  let first := numberAt m.entries entry
  let offset := code - first
  if code < first || shortAt m.entries (entry + 3) < offset then [] else
  let rule := digitAt m.entries (entry + 5)
  let value := numberAt m.entries (entry + 6)
  if rule == 0 then [value]
  else if rule == 1 then [value + offset]
  else if rule == 2 then (if offset % 2 == 0 then [value + offset] else [])
  else m.listed (rule - 2) (value + offset * (rule - 2) * 3)

/-! ## Small letters -/

/-- A code point as a small letter, which can be more than one code point. -/
def smallOf (code : Nat) : List Nat :=
  if code < 128 then [if 65 ≤ code && code ≤ 90 then code + 32 else code] else
  match small.get code with
  | [] => [code]
  | codes => codes

/-- A code point as a text in small letters. -/
def smallText (code : Nat) : String := "".intercalate ((smallOf code).map fun c => ofCode c)

/-- A text in small letters. The Greek ς at the end of a word becomes σ, so that a word is the same wherever it stands. -/
def lower (text : String) : String := "".intercalate ((codes text).map smallText)

/-! ## Spaces -/

/-- Without spaces and line breaks of any kind at both ends. -/
def strip (text : String) : String :=
  let all := codes text
  let front := (all.takeWhile isBlank).length
  if front == all.length then "" else
  take (all.length - front - (all.reverse.takeWhile isBlank).length) (drop front text)

/-- The text on one line and without extra spaces, for lines that are said aloud. -/
def oneLine (text : String) : String :=
  let spaced := "".intercalate ((chars text).map fun c => if isBlank (code c) then " " else c)
  " ".intercalate ((spaced.splitOn " ").filter fun word => !word.isEmpty)

end Text
end Decorum
