import Decorum

/-!
# One function for each basic operation

They're printed for every language like the core itself, next to its tests. `lake exe operations` calls each of them with all
combinations of unusual arguments, and every language has to give the same results. A function that's added here is
tested everywhere without another line.

The second half is about how the code is written rather than about one operation: patterns, names, and variables that get their
value later.
-/

namespace Decorum.Operations

/-! ## Truth values and equality -/

def not (a : Bool) : Bool := !a
def and (a b : Bool) : Bool := a && b
def or (a b : Bool) : Bool := a || b

def eq (a b : Nat) : Bool := a == b
def eqInt (a b : Int) : Bool := a == b
def eqText (a b : String) : Bool := a == b
def eqEnum (a b : Trust) : Bool := a == b
def eqOption (a b : Option String) : Bool := a == b
def eqList (a b : List String) : Bool := a == b
def eqPair (a b : String × Option Nat) : Bool := a == b
def eqUnion (a b : Test) : Bool := a == b
def eqStructure (a b : Need) : Bool := a == b
def ne (a b : Nat) : Bool := a != b
def neText (a b : String) : Bool := a != b
def neOption (a b : Option Need) : Bool := a != b
def neList (a b : List (Option Int)) : Bool := a != b

/-! ## Numbers -/

def lt (a b : Nat) : Bool := a < b
def ltInt (a b : Int) : Bool := a < b
def le (a b : Nat) : Bool := a ≤ b
def leInt (a b : Int) : Bool := a ≤ b
def add (a b : Nat) : Nat := a + b
def addInt (a b : Int) : Int := a + b
def mul (a b : Nat) : Nat := a * b
def mulInt (a b : Int) : Int := a * b
def min (a b : Nat) : Nat := Min.min a b
def minInt (a b : Int) : Int := Min.min a b
def max (a b : Nat) : Nat := Max.max a b
def maxInt (a b : Int) : Int := Max.max a b
def sub (a b : Nat) : Nat := a - b
def div (a b : Nat) : Nat := a / b
def mod (a b : Nat) : Nat := a % b
def intSub (a b : Int) : Int := a - b
def intNeg (a : Int) : Int := -a
def natToInt (a b : Nat) : Int := (a : Int) - (b : Int)
def largest : Nat := 9007199254740991

/-! ## Texts -/

def strAppend (a b : String) : String := a ++ "-" ++ b
def strIsEmpty (a : String) : Bool := a.isEmpty
def strJoin (parts : List String) (mark : String) : String := mark.intercalate parts
def strSplit (text mark : String) : List String := text.splitOn mark
def strContains (text part : String) : Bool := Text.has text part
def strLower (text : String) : String := text.toLower
def strTrim (text : String) : String := Text.trim text
def strChars (text : String) : List String := Text.chars text
def strCode (text : String) : Nat := Text.code text
def strOfCode (n : Nat) : String := Text.ofCode n
/-- The numbers of all characters that a text can start with, there and back. -/
def strCodes (text : String) : String := String.join ((Text.chars text).map fun c => Text.ofCode (Text.code c))
def strLength (text : String) : Nat := Text.length text
/-- What's in front of a place and behind it. For most texts, the last number is too large. -/
def strParts (text : String) : List (String × String) :=
  [0, 1, 2, 3, 4, 5, 9007199254740991].map fun n => (Text.take n text, Text.drop n text)
def strPieces (text marks : String) : List String := Text.pieces text marks
def strTokens (json : String) : List String := Text.tokens json
def strQuote (text : String) : String := Text.quote text
/-- Only for ASCII, like the operation itself. -/
def strByte (table : String) (i : Nat) : Nat := if (Text.chars table).all fun c => Text.code c < 128 then Text.byte table i else 0
def strSorted (texts : List String) : List String := Text.sorted texts
def strOfNat (n : Nat) : String := toString n
def strOfInt (n : Int) : String := toString n
/-- The characters that some language would treat in a special way. -/
def strange : String := "\"'\\/\n\r\t$&${x}#{x}{x}%s`<&>?? é日本😀\u2028\u0085"

/-! ## Lists -/

def listAppend (a b : List Nat) : List Nat := a ++ b
/-- With single items and more than two lists. -/
def listAppends (a b : List Nat) (n : Nat) : List Nat := n :: a ++ [n, n] ++ b ++ []
def listIsEmpty (l : List Nat) : Bool := l.isEmpty
def listLength (l : List String) : Nat := l.length
def listMap (l : List String) : List Nat := l.map fun s => s.length
def listFilter (l : List Nat) (n : Nat) : List Nat := l.filter fun x => x < n
def listFilterMap (l : List (Option Nat)) : List Nat := l.filterMap fun x => x
def listFlatMap (l : List (List Nat)) : List Nat := l.flatMap fun x => x ++ [0]
def listAny (l : List Nat) (n : Nat) : Bool := l.any fun x => n < x
def listAll (l : List Nat) (n : Nat) : Bool := l.all fun x => n < x
def listFind (l : List Nat) (n : Nat) : Option Nat := l.find? fun x => n < x
def listFindSome (l : List (Option Nat)) (n : Nat) : Option Nat := l.findSome? fun x => x.bind fun y => if n < y then some y else none
def listTakeWhile (l : List Nat) (n : Nat) : List Nat := l.takeWhile fun x => x < n
def listContains (l : List Nat) (n : Nat) : Bool := l.contains n
def listContainsText (l : List String) (text : String) : Bool := l.contains text
def listContainsStructure (l : List Need) (need : Need) : Bool := l.contains need
def listContainsOption (l : List (Option Nat)) (n : Option Nat) : Bool := l.contains n
/-- The order matters in this one. -/
def listFoldl (l : List String) : String := l.foldl (fun all s => "(" ++ all ++ s ++ ")") ""
def listReverse (l : List Nat) : List Nat := l.reverse
def listHead (l : List Nat) : Option Nat := l.head?
def listLast (l : List Nat) : Option Nat := l.getLast?
def listTake (l : List Nat) (n : Nat) : List Nat := l.take n
def listDrop (l : List Nat) (n : Nat) : List Nat := l.drop n
def listZip (a : List Nat) (b : List String) : List (Nat × String) := a.zip b
/-- In some languages, a part of a list is a place in the whole one. -/
def eqPart (l : List Nat) (n : Nat) : Bool := l.take n == l

/-! ## Options and pairs -/

def optIsSome (a : Option Nat) : Bool := a.isSome
def optIsNone (a : Option String) : Bool := a.isNone
def optGetD (a : Option Nat) (n : Nat) : Nat := a.getD n
def optMap (a : Option Nat) : Option Bool := a.map fun n => n == 0
def optBind (a : Option Nat) : Option String := a.bind fun n => if n == 0 then none else some (toString n)
def optOr (a b : Option Nat) : Option Nat := a.or b
def optToList (a : Option String) : List String := a.toList
def fst (a : String × Nat) : String := a.1
def snd (a : String × Nat) : Nat := a.2

/-! ## Patterns -/

/-- A type that contains itself. `none`, `Tree` and `list` are names that some languages use for something else. -/
inductive Tree
  | none
  | Tree (left right : Tree)
  | list (items : List Tree)
  | named (type : String) (self : Option Tree)
deriving Repr, Inhabited, BEq

def weight (deep : Nat) (t : Tree) : Nat :=
  match deep, t with
  | 0, _ => 0
  | _, .none => 1
  | deep + 1, .Tree left right => weight deep left + weight deep right
  | deep + 1, .list items => items.foldl (fun n t => n + weight deep t) 1
  | deep + 1, .named _ self => (self.map fun t => weight deep t).getD 2

def sameTree (a b : Tree) : Bool := a == b

/-- A structure that contains itself, with a function as an argument of another one. -/
structure Branch where
  text : String := "leaf"
  twigs : List Branch := []
  best : Option Branch := none
deriving Repr, Inhabited, BEq

def visit (deep : Nat) (f : String → Bool) (b : Branch) : List String :=
  match deep with
  | 0 => []
  | deep + 1 => (if f b.text then [b.text] else []) ++ b.twigs.flatMap (visit deep f) ++ (b.best.map (visit deep f)).getD []

def visits (b : Branch) (text : String) : List String := visit 5 (fun t => t != text) b

def sameBranch (a b : Branch) : Bool := a == b

/-- Values that are JSON themselves, for example the answer of a function. -/
structure Answered where
  data : Json
  more : List Json := [.obj [("a", .num "1")]]
  last : Option Json := none
deriving Repr, Inhabited

def dataOf (a : Answered) : List String := (a.data :: a.more ++ a.last.toList).map fun json => json.text

/-- The first pattern that fits decides, also inside of lists and options. -/
def places (l : List (Option Nat)) : String :=
  match l with
  | [] => "empty"
  | [none] => "one none"
  | none :: some 0 :: _ => "none and zero"
  | some (n + 1) :: rest => toString n ++ " before " ++ toString rest.length
  | none :: rest => "none before " ++ toString rest.length
  | some 0 :: _ => "zero"

def both (a : Option Test) (b : Trust × List String) : String :=
  match a, b with
  | some (.is data), (.heard, [text]) => data ++ text
  | some (.atMost limit), (_, _ :: _) => toString limit
  | none, (.verified, _) => "none"
  | some .holds, (trust, texts) => if trust == .assumed then "assumed" else String.join texts
  | _, (_, texts) => toString texts.length

/-- `chosen` and `size` are assigned in branches, and have the type of a union and of an option. -/
def later (a : Option Test) (n : Nat) : Option Test × Nat :=
  let chosen := match a with
    | some (.atMost limit) => if limit < 0 then some (Test.is (toString limit)) else some .known
    | some t => some t
    | none => if n == 0 then none else some (.atLeast (n : Int))
  let size := match chosen with
    | some (.is data) => data.length
    | some (.isNot _) => n
    | some _ => 1
    | none => 0
  (chosen, size)

/-- Changes some fields and keeps the others, inside of an expression. -/
def updates (needs : List Need) (fact : String) : List Need :=
  needs.map fun n => if n.fact == fact then { n with trust := .verified, test := .is fact } else { n with fact := fact }

/-- Matches inside of an argument, of a condition and of a function. -/
def nested (l : List (Option Nat)) (text : String) : List String :=
  if (match l with | some n :: _ => n == 0 | _ => text.isEmpty) && l.length < 5 then
    l.map fun x => match x with
      | some n => let double := n + n
                  if double == 0 then text else toString (n % 10) ++ text
      | none => "none"
  else [text ++ (match l with | [] => "empty" | _ :: rest => toString rest.length)]

/-- Names that are words of some language, or that its library uses. -/
def words (type : String) (self : Nat) (end_ : Option Nat) (list : List Nat) : String :=
  let string := type ++ toString self
  let range := end_.getD self % 100
  let len := list.length
  let func := fun (it : Nat) => it % 100 + range
  let match_ := (list.map func).foldl (fun default case => default + case) len
  string ++ toString match_

/-! ## Loops

A function that only calls itself as the last thing it does becomes a loop, which doesn't need more of the stack with each round. In most
languages, there are too many rounds here for anything else. `Loops` has the functions themselves, because nobody calls them with
9007199254740991 rounds. -/

def rounds (n : Nat) : Nat := n % 100000

namespace Loops

/-- Each new value needs the old one of the other. -/
def turns : Nat → Nat → Nat → List Nat
  | 0, a, b => [a, b]
  | n + 1, a, b => turns n b ((a + b) % 1000)

def swaps : Nat → Need → Need → List Need
  | 0, a, b => [a, b]
  | n + 1, a, b => swaps n b a

/-- The call is the last half of a condition. -/
def rising : List Nat → Nat → Bool
  | [], _ => true
  | x :: rest, least => least ≤ x && rising rest (x + 1)

def reaches : Nat → Nat → Bool
  | 0, _ => false
  | n + 1, x => n == x || reaches n x

/-- Functions inside the loop use what changes, and `need` stays the same, but ends up in the result. -/
def collect (need : Need) : Nat → List Nat → List Need → List Need
  | 0, l, found => if l.isEmpty then [need] else found
  | n + 1, l, found =>
    let next := if l.any fun x => x == n then l.map fun x => x + n % 3 + l.length else (n % 5) :: l.take 3
    collect need n next (if found.length < l.length then found ++ [need] else found.filter fun x => x != need || l.contains 4)

/-- The new value is a part of the old one. -/
def down : Nat → Tree → Tree
  | n + 1, .Tree left _ => down n left
  | n + 1, .named _ (some t) => down n t
  | n + 1, .list (t :: _) => if n % 2 == 0 then down n t else t
  | _, t => t

/-- A text of `2 ^ n` copies. -/
def copies : Nat → String → String
  | 0, text => text
  | n + 1, text => copies n (text ++ text)

/-- The sum of the characters at every place of an ASCII text. -/
def sum (table : String) : Nat → Nat → Nat
  | 0, total => total
  | n + 1, total => sum table n ((total + Text.byte table n) % 1000003)

/-- A list of what's left to do, with a function that stays the same. -/
def search (f : String → Bool) : Nat → List Branch → List String → List String
  | 0, _, found => found
  | _, [], found => found
  | n + 1, b :: rest, found => search f n (b.twigs ++ rest) (if f b.text then found ++ [b.text] else found)

/-- The texts, and everything that they lead to, one level after the other. `seen` is new in each round, and a function uses it. -/
def below (links : List Branch) : Nat → List String → List String → List String
  | 0, seen, _ => seen
  | n + 1, seen, texts =>
    if texts.isEmpty then seen else
    let seen := seen ++ texts
    let next := texts.flatMap fun text => (links.filter fun b => b.text == text).flatMap fun b => b.twigs.map fun b => b.text
    below links n seen (next.filter fun text => !seen.contains text)

end Loops

def fibonacci (n : Nat) : List Nat := Loops.turns (rounds n) 0 1
def swap (n : Nat) (a b : Need) : List Need := Loops.swaps (rounds n) a b
def isRising (l : List Nat) (n : Nat) : Bool := Loops.rising l n
def countsTo (n x : Nat) : Bool := Loops.reaches (rounds n) (rounds x)
def collected (need : Need) (n : Nat) (l : List Nat) : List Need := Loops.collect need (n % 1000) l []
def leftmost (n : Nat) (t : Tree) : Tree := Loops.down n t
def texts (b : Branch) (text : String) : List String := Loops.search (fun t => t != text) 100 [b] []
/-- About a million code points. An operation that looks at a text from its start for each of them would need hours here. -/
def strLong (emoji : Bool) : List Nat :=
  let text := Loops.copies 17 (if emoji then "a😀\\\",[" else "ab\n\"c\\\",")
  let half := Text.length text / 2
  let ascii := Loops.copies 17 "ab{\\\"}, "
  [Text.length text, Text.length (Text.take half text), Text.code (Text.drop (half + 1) text), (Text.pieces text ",[").length,
    (Text.tokens text).length, (Text.tokens ("\"" ++ Loops.copies 19 "\\\\")).length, Text.length (Text.quote text),
    (Text.sorted (Text.pieces text ",[")).length, Loops.sum ascii (Text.length ascii) 0]
def leadsTo (text other : String) : List String :=
  let links : List Branch := [{ text, twigs := [{ text := "one" }, { text := "two" }] }, { text := "one", twigs := [{ text := other }] },
    { text := other, twigs := [{ text := "two" }, { text }, { text := "three" }] }, { text := "three", twigs := [{ text := "one" }, { text := "end" }] }]
  Loops.below links 1000 [] [text]

end Decorum.Operations
