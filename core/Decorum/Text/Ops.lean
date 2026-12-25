/-!
# Basic operations on texts

Each language brings its own version of these functions, so nobody reads the definitions below in the generated code. They say what
the result has to be. `Render.Ops` lists them together with the operations from Lean's own library.
-/

namespace Decorum
namespace Text

/-- Whether `hay` contains `needle`. An empty `needle` is never found. -/
def has (hay needle : String) : Bool :=
  !needle.isEmpty && (hay.splitOn needle).length > 1

/-- Without spaces, tabs, line feeds and carriage returns at both ends. -/
def trim (text : String) : String := text.trimAscii.toString

/-- The code points of a text, each as a text of its own. -/
def chars (text : String) : List String := text.toList.map fun c => String.ofList [c]

/-- The number of the first code point, or 0 for an empty text. -/
def code (text : String) : Nat := (text.toList.head?.map fun c => c.toNat).getD 0

/-- The code point with this number as a text. If there's no such code point, U+0000. -/
def ofCode (n : Nat) : String := String.ofList [Char.ofNat n]

/-- How many code points a text has. -/
def length (text : String) : Nat := text.length

/-- The first `n` code points, or the whole text if it's shorter. -/
def take (n : Nat) (text : String) : String := String.ofList (text.toList.take n)

/-- What comes after the first `n` code points. -/
def drop (n : Nat) (text : String) : String := String.ofList (text.toList.drop n)

/-- One step of `pieces`, from the end: the piece that is still open, and the ones behind it. -/
def cut (marks : List Char) (c : Char) (behind : List Char × List String) : List Char × List String :=
  if marks.contains c then ([], String.ofList [c] :: closed behind) else (c :: behind.1, behind.2)
where
  closed : List Char × List String → List String
    | ([], out) => out
    | (run, out) => String.ofList run :: out

/-- Cuts a text before and after each code point that is one of `marks`: `pieces "a,b" ","` is `["a", ",", "b"]`. Joined, the pieces are
the text again. None of them is empty. -/
def pieces (text marks : String) : List String :=
  cut.closed (text.toList.foldr (cut marks.toList) ([], []))

/-- A JSON text that is being cut into tokens. -/
structure Tokens where
  /-- The tokens so far, the last one first. -/
  done : List String := []
  /-- The open token, backwards. -/
  run : List Char := []
  /-- 0 outside of texts, 1 inside, and 2 inside and behind a backslash. -/
  place : Nat := 0

def Tokens.all (t : Tokens) : List String := if t.run.isEmpty then t.done else String.ofList t.run.reverse :: t.done

def Tokens.add (t : Tokens) (c : Char) : Tokens :=
  if t.place = 0 then
    if c = '"' then { done := t.all, run := [c], place := 1 }
    else if "{}[]:,".toList.contains c then { done := c.toString :: t.all, run := [], place := 0 }
    else { t with run := c :: t.run }
  else if c.toNat < 32 then { done := t.all, run := [c], place := 0 }
  else if t.place = 2 then { t with run := c :: t.run, place := 1 }
  else if c = '\\' then { t with run := c :: t.run, place := 2 }
  else if c = '"' then { done := String.ofList (c :: t.run).reverse :: t.done, run := [], place := 0 }
  else { t with run := c :: t.run }

/-- Cuts a JSON text into its tokens: each text with its quotes, each of the marks `{}[]:,`, and whatever is between them. A text without an end
goes up to the next control character. Joined, the tokens are the whole text again, also if it isn't JSON. As a regular expression, a token is
`"(?:[^"\\\x00-\x1f]+|\\[^\x00-\x1f])*["\\]?|[{}\[\]:,]|[^"{}\[\]:,]+`. -/
def tokens (json : String) : List String := (json.toList.foldl Tokens.add {}).all.reverse

/-- A code point the way it's written in a JSON text. -/
def escaped (c : Char) : List Char :=
  if c = '"' then ['\\', '"'] else if c = '\\' then ['\\', '\\'] else if c = '\n' then ['\\', 'n'] else if c = '\r' then ['\\', 'r']
  else if c = '\t' then ['\\', 't'] else if c.toNat = 8 then ['\\', 'b'] else if c.toNat = 12 then ['\\', 'f']
  else if c.toNat < 32 then ['\\', 'u', '0', '0', Nat.digitChar (c.toNat / 16), Nat.digitChar (c.toNat % 16)]
  else [c]

/-- The text as a JSON string with its quotes, as `JSON.stringify` writes it. -/
def quote (text : String) : String := String.ofList ('"' :: text.toList.flatMap escaped ++ ['"'])

/-- The number of the character at this place, counted from 0, or 0 behind the end. It's only for the tables, which are ASCII, so that every
language can look something up without reading the text from its start. -/
def byte (table : String) (i : Nat) : Nat :=
  if h : i < table.utf8ByteSize then (table.getUTF8Byte ⟨i⟩ h).toNat else 0

/-- The texts in the order of their code points, the smallest first. -/
def sorted (texts : List String) : List String := texts.mergeSort fun a b => decide (a ≤ b)

end Text
end Decorum
