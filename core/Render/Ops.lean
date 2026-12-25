import Lean

/-!
# Types and basic operations

Everything that a generated core does comes down to the operations in `Op`. Each language maps them to its own operators and
library, and writes the few that it doesn't have by hand, in a file called the prelude.

What each operation means is the Lean function next to it. `core/Conformance/Operations.lean` has one small function per
operation. They're printed for every language like the core itself, and called with unusual arguments. `lake exe render`
refuses to go on if an operation has no such function.

Keep this list short. Every entry is work in eight languages, and one more place where they can differ.
-/

namespace Render
open Lean (Name)

/-- Types that every mainstream language can express. -/
inductive Ty
  | bool
  /-- A whole number that isn't negative. Numbers stay within ±(2^53-1), the ones that all languages can hold exactly. -/
  | nat
  | int
  /-- A sequence of Unicode code points. There are no halves of surrogate pairs in it. -/
  | str
  | unit
  | list (item : Ty)
  | opt (item : Ty)
  | pair (fst snd : Ty)
  | fn (args : List Ty) (result : Ty)
  | named (name : Name)
deriving Repr, BEq, Inhabited

inductive Op
  -- Truth values. The second argument of `and` and `or` is only looked at if it matters, but that can't change a result.
  | not | and | or
  /-- Whether two values have the same structure. The type is that of the two. -/
  | eq (ty : Ty) | ne (ty : Ty)
  /-- `<` and `≤` on numbers. -/
  | lt | le
  | add | mul
  /-- `max` and `min` of two numbers. -/
  | min | max
  /-- `a - b` on `Nat`: 0 if `b` is larger. -/
  | sub
  /-- Division on `Nat`, rounded down. Division by 0 gives 0. -/
  | div
  /-- The rest of that division. `a % 0` is `a`. -/
  | mod
  /-- `a - b` and `-a` on `Int`. -/
  | intSub | intNeg
  /-- The same number as an `Int`. -/
  | natToInt
  | strAppend | strIsEmpty
  /-- The texts in a list, with a text between them. -/
  | strJoin
  /-- `splitOn`: the parts between the places where the second text occurs, looking from the left. If it's empty, the whole text. -/
  | strSplit
  /-- `Text.has`: whether the second text occurs in the first. An empty text never does. -/
  | strContains
  /-- `toLower`: only changes the letters from A to Z. -/
  | strLower
  /-- `Text.trim`: without spaces, tabs, line feeds and carriage returns at both ends. No other character counts as a space. -/
  | strTrim
  /-- `Text.chars`: each code point as a text of its own. -/
  | strChars
  /-- `Text.code`: the number of the first code point, or 0 for an empty text. -/
  | strCode
  /-- `Text.ofCode`: the code point with this number as a text. U+0000 if there's none, as for halves of surrogate pairs. -/
  | strOfCode
  /-- `Text.length`: how many code points a text has. -/
  | strLength
  /-- `Text.take` and `Text.drop`: the first code points, and what comes after them. The number is the first argument, and it may be larger than the
  length. -/
  | strTake | strDrop
  /-- `Text.pieces`: a text, cut before and after each code point that is in the second text. No piece is empty. -/
  | strPieces
  /-- `Text.tokens`: a JSON text, cut into texts with their quotes, marks, and whatever is between them. Its comment has the exact rule. -/
  | strTokens
  /-- `Text.quote`: the text as a JSON string with its quotes. Only `"`, the backslash and the code points below 32 are escaped. -/
  | strQuote
  /-- `Text.byte`: the character of an ASCII text at a place, counted from 0, or 0 behind the end. This is the only operation on a text that must not
  look at everything in front of the place. The others need time for each code point, and not more. -/
  | strByte
  /-- `Text.sorted`: the texts in the order of their code points. UTF-8 has the same order, and UTF-16 doesn't. -/
  | strSorted
  /-- A number in decimal, with a `-` in front of negative ones. -/
  | strOfNat | strOfInt
  | listAppend | listIsEmpty | listLength | listMap | listFilter
  /-- Applies a function that returns an option, and keeps the values that aren't `none`. -/
  | listFilterMap
  | listFlatMap | listAny | listAll
  /-- The first item that passes, or `none`. -/
  | listFind
  /-- The first result that isn't `none`. -/
  | listFindSome
  /-- The items before the first one that doesn't pass. -/
  | listTakeWhile
  /-- Whether an item is equal to a value. The type is that of the items. -/
  | listContains (ty : Ty)
  /-- `foldl`, from the left. The arguments are the list, the function and the start value. -/
  | listFoldl
  | listReverse
  /-- The first and the last item, or `none`. -/
  | listHead | listLast
  /-- The first items, and all but the first items. The number may be larger than the length. -/
  | listTake | listDrop
  /-- The items at the same places of two lists as pairs, up to the end of the shorter one. -/
  | listZip
  | optIsSome | optIsNone
  /-- The value, or another one if there's none. -/
  | optGetD
  | optMap
  /-- Applies a function that returns an option itself. -/
  | optBind
  /-- The first of two options that isn't `none`. -/
  | optOr
  /-- A list with the value, or an empty one. -/
  | optToList
  | fst | snd
  -- The last four never come from Lean. Taking a pattern apart makes them, behind a test that shows they're allowed: the value of an
  -- option, the first item and the rest of a list, and the number before.
  | optGet | listFirst | listRest | natPred
deriving Repr, BEq, Inhabited

/-- `listContains`, without its type. -/
def Op.name (o : Op) : String :=
  let first := ((toString (repr o)).splitOn " ").headD ""
  (((first.splitOn ".").getLastD "").replace "(" "").replace ")" ""

/-- Operations that only come from patterns, so no function in Lean can have them on its own. -/
def Op.inside : List String := ["optGet", "listFirst", "listRest", "natPred"]

end Render
