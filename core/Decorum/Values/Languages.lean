import Decorum.Data.Json
import Decorum.Values.Locale

/-!
# Languages, and texts in several of them
-/

namespace Decorum

/-! ## Texts for each language -/

/-- A text, or one for each language of the agent: `{ "en": "One moment.", "es": "Un momento." }`. -/
inductive Phrase
  | same (text : String)
  | each (texts : List (String × String))
deriving Repr, DecidableEq, Inhabited

/-- The text for a language. If there is none, it's the first text. -/
def Phrase.textIn (p : Phrase) (language : String) : String :=
  match p with
  | .same text => text
  | .each texts => (((texts.find? fun t => t.1 == language).or texts.head?).map fun t => t.2).getD ""

/-- Reads a text or an object with texts. Returns `none` for anything else, and if there is no text. -/
def Phrase.ofJson (json : Json) : Option Phrase :=
  match json with
  | .str text => some (.same text)
  | .obj fields =>
    let texts := fields.filterMap fun (language, text) => text.asText.map fun text => (language, text)
    if texts.isEmpty || texts.length != fields.length then none else some (.each texts)
  | _ => none

/-- The phrase as it's written in an agent. -/
def Phrase.json (p : Phrase) : Json :=
  match p with
  | .same text => .str text
  | .each texts => .obj (texts.map fun (language, text) => (language, .str text))

/-! ## Names of languages -/

namespace Locale

/-- The English names of scripts and regions. -/
def placeTable : String := include_str "tables/places.txt"

/-- The names that belong to exactly this tag: the English one, and the one in the language itself. Both can be empty. -/
def names (tag : String) : String × String :=
  match (lineFor nameTable tag "=").map fun line => line.splitOn "=" with
  | some [english, own] => (english, own)
  | _ => ("", "")

/-- The English name with the script and the region behind it, such as `Spanish (Mexico)` for `es-MX`. -/
def placed (tag : String) : String :=
  let parts := tag.splitOn "-"
  let places := (parts.drop 1).map fun place => (lineFor placeTable place "=").getD place
  (names (parts.head?.getD "")).1 ++ (if places.isEmpty then "" else " (" ++ ", ".intercalate places ++ ")")

end Locale

/-- The English name of a language, for the model: `Spanish`, `Mexican Spanish`, `Spanish (Argentina)`. For a tag that isn't known, it's the
tag. -/
def languageName (language : String) : String :=
  match Locale.usual language with
  | none => language
  | some tag =>
    let own := (Locale.names tag).1
    if own.isEmpty then Locale.placed tag else own

/-- What people call a language, in small letters: in English, also as `Spanish (Mexico)`, and in the language itself. With `loosely`, it's the names without the region, such
as "Spanish" for `es-MX`. -/
def namesOf (language : String) (loosely : Bool) : List String :=
  let tag := (Locale.tagOf language).getD language
  let all := if loosely then (Locale.above tag).flatMap fun t => [(Locale.names t).1, (Locale.names t).2]
    else [languageName language, (Locale.names tag).2, (Locale.names language).2] ++
      ((language :: Locale.above tag).filter fun t => Text.has t "-").map Locale.placed
  (all.filter fun name => !name.isEmpty).map fun name => Text.lower name

/-- Finds the entry of `languages` for a tag like `es` or `es-MX`, or for the name of a language, in English or in the language itself.
Returns `none` if there is none. -/
def among (languages : List String) (written : String) : Option String :=
  let wanted := "-".intercalate ((Text.lower (Text.strip written)).splitOn "_")
  if wanted.isEmpty then none else
  let base (tag : String) : String := ((Text.lower tag).splitOn "-").head?.getD ""
  let isTag := Locale.onlyLetters (base wanted) 2 || Locale.onlyLetters (base wanted) 3
  -- "español (Argentina)" is Spanish. Korean has no space there, and Chinese has wide brackets.
  let bare := "(".intercalate (("(".intercalate (wanted.splitOn "（")).splitOn " (")
  let isName (name : String) : Bool := wanted == name || Text.take (Text.length name + 1) bare == "(".intercalate (name.splitOn " (") ++ "("
  ((languages.find? fun l => Text.lower l == wanted).or (if isTag then languages.find? fun l => base l == base wanted else none)).or
    ((languages.find? fun l => (namesOf l false).contains wanted).or (languages.find? fun l => (namesOf l true).any isName))

end Decorum
