import Decorum

/-!
# Answers calls of the functions about texts, JSON and values

`answer` takes a call as JSON, such as `["plain", "Hello!"]`, and returns the result as JSON. It's printed for every language next to its tests,
so each of them has to give the same answers.
-/

namespace Decorum.Texts

def texts (items : List String) : Json := .list (items.map .str)
def maybe (json : Option Json) : Json := json.getD .null
def text (json : Option Json) : String := (json.bind Json.asText).getD ""

def kindIn (json : Json) : Kind := (Kind.ofJson json).getD (.custom "not a kind")

def readJson : Read → Json
  | .value data text => .obj [("value", match Json.read data with | .value value => value | .wrong why => .str why), ("text", .str text)]
  | .problem why => .obj [("problem", .str why)]
  | .unfit => .null
  | .outside => .str "outside"

def slot : Text.Slot → Json
  | .words text => .str text
  | .value name => .list [.str name]

/-- The sentences after each piece of a stream, and what is left at the end. -/
def stream (pieces : List String) : Json :=
  let all := pieces.foldl (fun (all : Text.Stream × Json.Frame) piece =>
    let next := Text.Stream.push all.1 piece
    (next.1, all.2.add (texts next.2))) ({}, { isList := true })
  .list ((all.2.add (texts all.1.finish)).fields.map fun field => field.2)

/-- What reading a JSON text with `n` characters gives, for the largest numbers that are allowed. Such a text is too long for a recording. -/
def long (n : Nat) : Json :=
  let more := (Text.chars "1234567").foldl (fun all _ => String.join [all, all, all, all, all, all, all, all, all, all]) "é"
  match Json.read (Text.quote (Text.take (n - 2) more)) with
  | .value json => Json.ofInt (Text.length (text (some json)))
  | .wrong why => .str why

/-- A number that changes with each character. -/
def sum (text : String) : Nat := (Text.codes text).foldl (fun n c => (n * 31 + c) % 1000003) 0

/-- `lake exe render` refuses to go on if one is missing. A wrong character in a table only matters for a few texts, and no other test
would get to all of them. -/
def tables : List String :=
  [Text.wordBlocks, Text.wordKinds, Text.breakBlocks, Text.breakKinds, Text.decomposedTable, Text.decomposedParts, Text.pairedTable, Text.pairedParts,
   Text.smallTable, Text.orderTable, Locale.localeTable, Locale.weekdayTable, Locale.monthTable, Locale.patternTable, Locale.aliasTable,
   Locale.nameTable, Locale.placeTable]

def call (f : String) (args : List Json) : Json :=
  let arg (i : Nat) : Json := ((args.drop i).head?).getD .null
  let str (i : Nat) : String := text (args.drop i).head?
  match f with
  | "normal" => .str (Text.normal (str 0))
  | "plain" => .str (Text.plain (str 0))
  | "lower" => .str (Text.lower (str 0))
  | "strip" => .str (Text.strip (str 0))
  | "oneLine" => .str (Text.oneLine (str 0))
  | "spacedOnce" => .str (Text.spacedOnce (str 0))
  | "reading" => .str (if ["yes", "no"].contains (Text.oneWord (str 0)) then Text.oneWord (str 0) else "other")
  | "found" => .bool (Text.has (" " ++ Text.plain (str 0) ++ " ") (" " ++ Text.plain (str 1) ++ " "))
  | "characters" => texts (Text.characters (str 0))
  | "upTo" => .str (Text.upTo (str 0) (str 1))
  | "stream" => stream ((arg 0).items.filterMap Json.asText)
  | "slots" => .list ((Text.slots (str 0)).map slot)
  | "isName" => .bool (Text.isName (str 0))
  | "either" => .str (Text.either ((arg 0).items.filterMap Json.asText))
  | "read" => match Json.read (str 0) with
    | .value json => .list [.str json.text, .str json.sorted]
    | .wrong why => .str why
  | "long" => long (digitsOf (arg 0).text)
  | "tables" => .list (tables.map fun table => Json.ofInt (sum table))
  | "same" => .bool ((arg 0).same (arg 1))
  | "fits" => .bool ((arg 0).fits (some (arg 1)))
  | "fixed" => maybe ((arg 0).fixed.map Json.ofInt)
  | "types" => .list [.bool (arg 0).isList, .bool (arg 0).isObject, maybe ((arg 0).asBool.map .bool), maybe ((arg 0).asInt.map Json.ofInt)]
  | "fields" =>
    let json := match Json.read (str 0) with | .value json => json | .wrong _ => .null
    .list [texts (json.fields.map fun field => field.1), maybe (json.get (str 1)), maybe (json.twice.map .str)]
  | "number" => .str (Json.number (str 0))
  | "phrase" => maybe ((Phrase.ofJson (arg 0)).map fun phrase => .list [phrase.json, .str (phrase.textIn (str 1))])
  | "hint" => .str (kindIn (arg 0)).hint
  | "kind" => (kindIn (arg 0)).json
  | "form" => .str (kindIn (arg 0)).form
  | "accepts" => .bool ((kindIn (arg 0)).accepts (arg 1))
  | "locale" => maybe ((kindIn (arg 0)).locale.map .str)
  | "fault" => maybe ((kindIn (arg 0)).fault.map .str)
  | "value" => readJson ((kindIn (arg 0)).read (str 1) (str 2) (str 3))
  | "answer" => readJson (Read.ofAnswer (arg 0))
  | "languageName" => .str (languageName (str 0))
  | "among" => maybe ((among ((arg 0).items.filterMap Json.asText) (str 1)).map .str)
  | "tag" => maybe ((Locale.usual (str 0)).map .str)
  | "isKnown" => .bool (Locale.isKnown (str 0))
  | "parts" =>
    let l := Locale.of (str 0)
    maybe ((Moment.read (str 1)).map fun m => .list [.str (l.dayText m.day), .str (l.timeText (m.minute.getD 0)), .str m.day.short])
  | "moments" =>
    -- One locale and many days, because looking up a locale takes longer than writing a date.
    let l := Locale.of (str 0)
    texts ((arg 1).items.map fun moment => ((Moment.read (text (some moment))).map l.momentText).getD "")
  | "moment" => .str (((Moment.read (str 0)).map Moment.text).getD (Moment.fault (str 0)))
  | "at" => .str (Moment.at_ (digitsOf (arg 0).text) ((arg 1).asInt.getD 0)).text
  | "coming" => maybe ((Day.read (str 0)).map fun day => .str (comingDays day))
  | _ => .str ("there's no function " ++ f)

/-- Calls a function with a text of many lines: a start, and any two of the characters in the last argument, one for each rule. The answer would
be too long for a recording, so this is a number that depends on all of it. -/
def neighbours (args : List Json) : String :=
  let str (i : Nat) : String := text (args.drop i).head?
  let roles := Text.chars (str 2)
  let lines := Json.str ("\n".intercalate (roles.flatMap fun a => roles.map fun b => str 1 ++ a ++ b))
  toString (sum (call (str 0) [if str 0 == "stream" then .list [lines] else lines]).text)

/-- Answers a line. -/
def answer (line : String) : String :=
  match Json.read line with
  | .value (.list (.str f :: args)) => if f == "neighbours" then neighbours args else (call f args).text
  | .value _ => "a line has to be a list that starts with the name of a function"
  | .wrong why => why

end Decorum.Texts
