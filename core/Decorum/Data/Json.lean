import Decorum.Data.Numeral
import Decorum.Text.Growing

/-!
# JSON

Agents, notes from the model, and values of the application are JSON. It's read and written here, so that every language gets the same
values and the same messages for mistakes.

Objects keep the order of the author. Numbers keep all their digits. A name that occurs twice in an object is kept twice, and
`Json.get` finds the last one, as in JavaScript. What can't be read is an error, and nothing is left out.
-/

namespace Decorum

/-- A JSON value. -/
inductive Json
  | null
  | bool (value : Bool)
  /-- The number as JavaScript writes it. See `Numeral`. -/
  | num (text : String)
  | str (text : String)
  | list (items : List Json)
  | obj (fields : List (String × Json))
deriving Repr, Inhabited

namespace Json

/-- The value of a field is smaller than the object, so going through an object comes to an end. -/
theorem field_smaller {fields : List (String × Json)} {field : String × Json} (h : field ∈ fields) :
    sizeOf field.2 < 1 + sizeOf fields := by
  have := List.sizeOf_lt_of_mem h
  cases field
  simp at this ⊢
  omega

macro_rules | `(tactic| decreasing_trivial) => `(tactic| (apply field_smaller; assumption))

/-! ## Writing -/

/-- The JSON text, without spaces, as `JSON.stringify` writes it. -/
def text : Json → String
  | null => "null"
  | bool value => if value then "true" else "false"
  | num text => text
  | str text => Text.quote text
  | list items => "[" ++ ",".intercalate (items.map fun item => item.text) ++ "]"
  | obj fields => "{" ++ ",".intercalate (fields.map fun field => Text.quote field.1 ++ ":" ++ field.2.text) ++ "}"

/-- A JSON text that is the same for every order of the fields, for hashes and to compare values. -/
def sorted : Json → String
  | list items => "[" ++ ",".intercalate (items.map fun item => item.sorted) ++ "]"
  | obj fields => "{" ++ ",".intercalate (Text.sorted (fields.map fun field => Text.quote field.1 ++ ":" ++ field.2.sorted)) ++ "}"
  | json => json.text

/-- Whether two values are the same. The order of the fields makes no difference. -/
def same (a b : Json) : Bool := a.sorted == b.sorted

/-! ## Looking into a value -/

/-- The fields of an object, or none for anything else. -/
def fields : Json → List (String × Json)
  | obj fields => fields
  | _ => []

/-- The field with this name. If there are several, it's the last one. -/
def get (json : Json) (name : String) : Option Json :=
  (json.fields.reverse.find? fun field => field.1 == name).map fun field => field.2

/-- The items of a list, or none for anything else. -/
def items : Json → List Json
  | list items => items
  | _ => []

/-- Whether it's a list. -/
def isList : Json → Bool
  | list _ => true
  | _ => false

/-- Whether it's an object. -/
def isObject : Json → Bool
  | obj _ => true
  | _ => false

/-- The text, or `none` for anything else. -/
def asText : Json → Option String
  | str text => some text
  | _ => none

/-- `true` or `false`, or `none` for anything else. -/
def asBool : Json → Option Bool
  | bool value => some value
  | _ => none

/-- A number in ten-thousandths, rounded, or `none` if it isn't a number or too large to be compared exactly. -/
def fixed : Json → Option Int
  | num text => (Numeral.read text).bind Numeral.fixed
  | _ => none

/-- A whole number, or `none` for anything else. -/
def asInt : Json → Option Int
  | num text =>
    let digits := if Text.take 1 text == "-" then Text.drop 1 text else text
    if onlyDigits digits && Text.length digits ≤ 16 && digitsOf digits ≤ largest then
      some (if digits == text then (digitsOf digits : Int) else -(digitsOf digits : Int))
    else none
  | _ => none

/-- A number from a JSON text the way it's kept in `num`. The adapters read some JSON by themselves, and use this for the numbers there. -/
def number (written : String) : String := ((Numeral.read written).map Numeral.text).getD written

/-- A whole number as JSON. -/
def ofInt (value : Int) : Json := num (toString value)

/-- A name that occurs twice in the same object, here or further inside. -/
def twice : Json → Option String
  | list items => (items.filterMap fun item => item.twice).head?
  | obj fields =>
    let names := Text.sorted (fields.map fun field => field.1)
    let found := names.foldl (fun (before, found) name => (some name, if before == some name then some name else found))
      ((none : Option String), (none : Option String))
    found.2.or (fields.filterMap fun field => field.2.twice).head?
  | _ => none

/-! ## Reading -/

/-- What was read, or why the text isn't JSON. -/
inductive Reading
  | value (json : Json)
  | wrong (why : String)
deriving Repr, Inhabited

/-- How deep lists and objects can be inside each other. The stack of some languages is small. -/
def deepest : Nat := 100

/-- How many code points a text can have. -/
def longest : Nat := 10000000

/-- What has to come next. -/
inductive Expects
  | value
  | valueOrEnd
  | name
  | nameOrEnd
  | colon
  | commaOrEnd
  /-- Behind the end only spaces can come. -/
  | nothing
deriving Repr, DecidableEq, Inhabited

/-- A list or an object that is still open. The items of a list have an empty name. They're collected in blocks, like the pieces of a
`Text.Growing`. -/
structure Frame where
  isList : Bool
  full : List (List (List (String × Json))) := []
  blocks : List (List (String × Json)) := []
  recent : List (String × Json) := []
  /-- The name of the field that comes next. -/
  name : String := ""

def Frame.add (f : Frame) (json : Json) : Frame :=
  if f.recent.length < 64 then { f with recent := f.recent ++ [(f.name, json)] }
  else if f.blocks.length < 64 then { f with blocks := f.blocks ++ [f.recent], recent := [(f.name, json)] }
  else { f with full := f.full ++ [f.blocks], blocks := [f.recent], recent := [(f.name, json)] }

def Frame.fields (f : Frame) : List (String × Json) :=
  ((f.full.flatMap fun blocks => blocks) ++ f.blocks).flatMap (fun block => block) ++ f.recent

/-- A JSON text that is read token by token. -/
structure Reader where
  expects : Expects := .value
  /-- The lists and objects around this place, the innermost first. -/
  frames : List Frame := []
  result : Json := null
  /-- The first mistake. -/
  wrong : String := ""

def Reader.stop (r : Reader) (why : String) : Reader := { r with wrong := why }

/-- Takes a value that is complete. -/
def Reader.take (r : Reader) (json : Json) : Reader :=
  match r.frames with
  | [] => { r with expects := .nothing, result := json }
  | frame :: outer => { r with expects := .commaOrEnd, frames := frame.add json :: outer }

/-- Whether a value can come next. -/
def Reader.wants (r : Reader) : Bool := r.expects == .value || r.expects == .valueOrEnd

/-- Opens a list or an object. -/
def Reader.enter (r : Reader) (isList : Bool) : Reader :=
  if deepest ≤ r.frames.length then r.stop ("it has more than " ++ toString deepest ++ " lists and objects inside each other")
  else { r with expects := if isList then .valueOrEnd else .nameOrEnd, frames := { isList } :: r.frames }

/-- The value that a word stands for. -/
def word (text : String) : Option Json :=
  if text == "true" then some (bool true) else if text == "false" then some (bool false) else if text == "null" then some null
  else (Numeral.read text).map fun n => num n.text

/-- A token in an error message, with its first 40 code points. -/
def shown (token : String) : String := Text.quote (Text.take 40 token)

def misplaced (token : String) : String := "there's a " ++ shown token ++ " where it can't be"

/-! ### Texts -/

/-- The number that four hexadecimal digits stand for, or `none`. -/
def hex (digits : String) : Option Nat :=
  if Text.length digits != 4 then none else
  (Text.codes digits).foldl (fun n c => n.bind fun n =>
    if isDigit c then some (n * 16 + (c - 48))
    else if 65 ≤ c && c ≤ 70 then some (n * 16 + (c - 55))
    else if 97 ≤ c && c ≤ 102 then some (n * 16 + (c - 87))
    else none) (some 0)

/-- A text with backslashes that is read piece by piece. -/
structure Spelled where
  text : Text.Growing := {}
  /-- Whether the last piece was a backslash that belongs to the next one. -/
  open_ : Bool := false
  /-- The first half of a character that is written as two, such as `\ud83d\ude00`. 0 if there's none. -/
  half : Nat := 0
  wrong : String := ""

/-- Adds what a piece stands for. Half a character on its own becomes U+FFFD. -/
def Spelled.write (s : Spelled) (piece : String) : Spelled :=
  { s with open_ := false, half := 0, text := s.text.add (if s.half == 0 then piece else "\uFFFD" ++ piece) }

/-- Reads the piece behind a backslash. Only its start belongs to the backslash. -/
def Spelled.escape (s : Spelled) (piece : String) : Spelled :=
  let simple (c : String) : Spelled := s.write (c ++ Text.drop 1 piece)
  match Text.take 1 piece with
  | "\"" => simple "\""
  | "\\" => simple "\\"
  | "/" => simple "/"
  | "n" => simple "\n"
  | "r" => simple (Text.ofCode 13)
  | "t" => simple (Text.ofCode 9)
  | "b" => simple (Text.ofCode 8)
  | "f" => simple (Text.ofCode 12)
  | "u" =>
    let rest := Text.drop 5 piece
    match hex (Text.take 4 (Text.drop 1 piece)) with
    | none => { s with wrong := "a \\u in a text needs four hexadecimal digits behind it" }
    | some n =>
      if 0xD800 ≤ n && n < 0xDC00 then
        let s := if s.half == 0 then s else s.write ""
        if rest.isEmpty then { s with open_ := false, half := n } else s.write ("\uFFFD" ++ rest)
      else if 0xDC00 ≤ n && n < 0xE000 then
        if s.half == 0 then s.write ("\uFFFD" ++ rest)
        else { s with half := 0 }.write (Text.ofCode (0x10000 + (s.half - 0xD800) * 1024 + (n - 0xDC00)) ++ rest)
      else s.write (Text.ofCode n ++ rest)
  | c => { s with wrong := "a text has a backslash before " ++ shown c ++ ", which has no meaning" }

/-- Reads the next piece. -/
def Spelled.next (s : Spelled) (piece : String) : Spelled :=
  if !s.wrong.isEmpty then s else if s.open_ then s.escape piece else if piece == "\\" then { s with open_ := true } else s.write piece

/-- What a token that starts with a quote stands for, and what's wrong with it. One of them is empty. -/
def spelled (token : String) : String × String :=
  let size := Text.length token
  let inner := Text.take (size - 2) (Text.drop 1 token)
  let open_ := "a text doesn't end, or it has a line break or another control character in it. Write that like \\n"
  if size < 2 || Text.drop (size - 1) token != "\"" then ("", open_)
  else if !Text.has inner "\\" then (inner, "")
  else
    let s := (Text.pieces inner "\\").foldl Spelled.next {}
    if !s.wrong.isEmpty then ("", s.wrong) else if s.open_ then ("", open_) else
    ((if s.half == 0 then s else s.write "").text.text, "")

/-! ### Everything else -/

/-- Takes a text that is complete, which can be the name of a field. -/
def Reader.spell (r : Reader) (text : String) : Reader :=
  if r.wants then r.take (str text) else
  match r.frames with
  | frame :: outer =>
    if r.expects == .name || r.expects == .nameOrEnd then { r with expects := .colon, frames := { frame with name := text } :: outer }
    else r.stop "there's a text where it can't be"
  | [] => r.stop "there's a text where it can't be"

/-- The end of the innermost list or object. `before` is what else could have come. -/
def Reader.leave (r : Reader) (isList : Bool) (before : Expects) (token : String) : Reader :=
  match r.frames with
  | frame :: outer =>
    if frame.isList == isList && (r.expects == before || r.expects == .commaOrEnd) then
      { r with frames := outer }.take (if isList then list (frame.fields.map fun (field : String × Json) => field.2) else obj frame.fields)
    else r.stop (misplaced token)
  | [] => r.stop (misplaced token)

/-- Takes a value that `token` stands for, if one can come here. -/
def Reader.value (r : Reader) (json : Json) (token : String) : Reader := if r.wants then r.take json else r.stop (misplaced token)

/-- Reads the next token. -/
def Reader.next (r : Reader) (token : String) : Reader :=
  if !r.wrong.isEmpty then r else
  match token with
  | ":" => if r.expects == .colon then { r with expects := .value } else r.stop (misplaced token)
  | "," =>
    if r.expects == .commaOrEnd then { r with expects := if (r.frames.head?.map fun f => f.isList).getD false then .value else .name }
    else r.stop (misplaced token)
  | "{" => if r.wants then r.enter false else r.stop (misplaced token)
  | "}" => r.leave false .nameOrEnd token
  | "[" => if r.wants then r.enter true else r.stop (misplaced token)
  | "]" => r.leave true .valueOrEnd token
  | _ =>
    if Text.take 1 token == "\"" then
      let (text, wrong) := spelled token
      if wrong.isEmpty then r.spell text else r.stop wrong
    else
    match word token with
    | some json => r.value json token
    | none =>
      let trimmed := Text.trim token
      if trimmed.isEmpty then r else
      match word trimmed with
      | some json => r.value json trimmed
      | none =>
        let first := Text.code trimmed
        r.stop (shown trimmed ++ (if isDigit first || first == 45 then " isn't written like a number in JSON, or it's too large or too small"
          else " isn't a value. Texts and names need double quotes"))

/-- Where the first mistake is, for a text that has one: `line 3, character 14`. -/
def place (text : String) : String :=
  let (_, before, bad) := (Text.tokens text).foldl (fun (r, before, last) token =>
    if r.wrong.isEmpty then (r.next token, before + Text.length last, token) else (r, before, last)) (({} : Reader), 0, "")
  -- Spaces in front of a word belong to its token.
  let spaces := ((Text.chars bad).takeWhile fun c => (Text.trim c).isEmpty).length
  let lines := (Text.take (before + spaces) text).splitOn "\n"
  "line " ++ toString lines.length ++ ", character " ++ toString (Text.length (lines.getLast?.getD "") + 1)

/-- Reads a JSON text. -/
def read (text : String) : Reading :=
  if longest < Text.length text then .wrong ("it has more than " ++ toString longest ++ " characters") else
  let r := (Text.tokens text).foldl Reader.next {}
  if !r.wrong.isEmpty then .wrong (r.wrong ++ " (" ++ place text ++ ")")
  else if r.expects == .nothing then .value r.result
  else .wrong "it ends too early"

end Json
end Decorum
