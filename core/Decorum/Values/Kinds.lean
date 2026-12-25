import Decorum.Text.Lines
import Decorum.Values.Languages

/-!
# Kinds: how the model writes a value

Each kind has a hint for the model, checks what the model has written, and gives the text that is said for it.
-/

namespace Decorum

/-- The kind of value that a question accepts. -/
inductive Kind
  /-- Any text. This is the default. -/
  | text
  /-- A number, such as `1250.5`. -/
  | number
  /-- A whole number. -/
  | integer
  | yesNo
  /-- A yes or no with its own words for both, such as "it is faulty" and "it is not faulty". -/
  | yesNoAs (yes no : Phrase)
  /-- A code with this many digits. The value is a text, because it can start with a zero. It's said digit by digit. -/
  | digits (count : Nat)
  /-- A calendar day, like `2027-01-14`. With a locale, it's always said the way it's done there. -/
  | date (locale : Option String)
  /-- A time of day in 24 hours, like `18:30`. -/
  | time (locale : Option String)
  /-- A phone number with its country code. `home` is the country code of most users, like `+1`, for numbers without one. -/
  | phone (home : Option String)
  | email
  /-- One of a few fixed values. -/
  | oneOf (values : List String)
  /-- A kind whose code runs in the application. -/
  | custom (hint : String)
deriving Repr, DecidableEq, Inhabited

/-- What became of something that the model wrote. -/
inductive Read
  /-- `data` is the value as JSON text, and `text` is said for it. -/
  | value (data text : String)
  /-- What's wrong, for the model. -/
  | problem (why : String)
  /-- It doesn't fit, and the model is told the hint again. -/
  | unfit
  /-- The code of the application has to read it. See `Read.ofAnswer`. -/
  | outside
deriving Repr, DecidableEq, Inhabited

def quotedValue (value text : String) : Read := .value (Text.quote value) text

/-! ## Hints -/

/-- `text` as often as `times` says. -/
def repeated (text : String) : Nat → String
  | 0 => ""
  | times + 1 => text ++ repeated text times

/-- Tells the model how to write the value. -/
def Kind.hint : Kind → String
  | .text => ""
  | .number => "a number in digits"
  | .integer => "a whole number in digits"
  | .yesNo | .yesNoAs _ _ => "true or false"
  | .digits count => toString count ++ " digits, like " ++ Text.take count (repeated "1234567890" (count / 10 + 1))
  -- This has no example date, because models copy it. It also doesn't mention the weekday, because then models ask users for the weekday they were
  -- born on.
  | .date _ => "a day as YYYY-MM-DD"
  | .time _ => "a time as HH:MM in 24 hours"
  | .phone none =>
    "a phone number with its country code, like +13125550100. If the country is clear, do not ask them for the code"
  | .phone (some home) =>
    "a phone number in digits, only those that they have given. Without a country code it is one of " ++ home ++ ", so do not ask them for that one"
  | .email => "an email address"
  | .oneOf values => "one of: " ++ ", ".intercalate values
  | .custom hint => hint

/-! ## Numbers -/

/-- The parts of a number that is written like `-1,250.50`, or `none`. -/
def numberParts (written : String) : Option (Bool × List String × String) :=
  let negative := Text.take 1 written == "-"
  let parts := (if negative then Text.drop 1 written else written).splitOn "."
  match parts with
  | [whole] => some (negative, whole.splitOn ",", "0")
  | [whole, part] => some (negative, whole.splitOn ",", part)
  | _ => none

/-- Whether the commas are only between thousands. -/
def inThousands (groups : List String) : Bool :=
  match groups with
  | first :: rest => rest.isEmpty || (Text.length first ≤ 3 && rest.all fun group => Text.length group == 3)
  | [] => false

/-- Reads a number. `1,250.50` is fine, but `1,5` is refused, because the comma could mean two things. -/
def readNumber (written : String) : Read :=
  match numberParts written with
  | none => .unfit
  | some (negative, groups, part) =>
    if !(groups.all fun group => onlyDigits group) || !onlyDigits part then .unfit
    else if !inThousands groups then
      if groups.length == 2 && !Text.has written "." then
        .problem "the comma could mean two things, so write a point before decimals and nothing between thousands"
      else .unfit
    else
      let n := Numeral.of negative ("".intercalate groups) part 0 0
      -- With more digits, some languages would silently change the last ones.
      if 15 < max (Text.length n.digits) n.up then .problem "it has more than 15 digits, which is too many for a number"
      else .value n.text n.text

/-- Reads a whole number. -/
def readInteger (written : String) : Read :=
  match readNumber written with
  | .value data text => if Text.has data "." || Text.has data "e" then .problem "it has to be a whole number, without decimals" else .value data text
  | other => other

/-! ## Codes, and one of several -/

/-- Without the spaces and those characters that are only there to make it easier to read. -/
def withoutMarks (written marks : String) : String :=
  "".intercalate ((Text.chars written).filter fun c => !(Text.has marks c || Text.isBlank (Text.code c)))

/-- Reads exactly `count` digits, such as those of a PIN. -/
def readDigits (count : Nat) (written : String) : Read :=
  let value := withoutMarks written "-"
  if !onlyDigits value then .unfit
  -- Models are bad at counting digits.
  else if Text.length value != count then .problem ("it has " ++ toString (Text.length value) ++ " digits, not " ++ toString count)
  else quotedValue value (" ".intercalate (Text.chars value))

/-- Reads `true` or `false`. `yes` and `no` are what's said for them. -/
def readYesNo (yes no written : String) : Read :=
  let word := written.toLower
  if word == "true" then .value "true" yes else if word == "false" then .value "false" no else .unfit

/-- Reads one of `values`. Capital and small letters are the same here. -/
def readOneOf (values : List String) (written : String) : Read :=
  match values.find? fun value => Text.lower (Text.strip value) == Text.lower written with
  | some value => quotedValue value value
  | none => .unfit

/-! ## Dates and times -/

/-- Reads `2027-01-14`, `Thu 2027-01-14` or `Thursday, 2027-01-14`. -/
def readDate (l : Locale) (written : String) : Read :=
  let size := Text.length written
  let name := Text.take (size - 10) written
  let value := Text.drop (size - 10) written
  let named := name.toLower
  let letters := "".intercalate ((Text.chars named).takeWhile fun c => Locale.isAsciiLetter (Text.code c))
  match Day.read value with
  | none => .unfit
  | some day =>
    if !(name.isEmpty || (3 ≤ Text.length letters && [" ", ". ", ", ", "., "].contains (Text.drop (Text.length letters) named))) then .unfit
    else if !day.exists_ then .problem ("there is no " ++ value ++ " in the calendar")
    else
      let right := day.weekdayName
      match if name.isEmpty then some right else weekdays.find? fun w => Text.take (Text.length letters) w.toLower == letters with
      | none => .unfit
      | some weekday =>
        -- If the weekday doesn't match the date, either the model or the user got it wrong.
        if weekday == right then quotedValue value (l.dayText day) else .problem (value ++ " is a " ++ right ++ ", not a " ++ weekday)

/-- Reads a time of day such as `19:00` or `7:30`. -/
def readTime (l : Locale) (written : String) : Read :=
  let value := if Text.take 1 (Text.drop 1 written) == ":" then "0" ++ written else written
  match minuteIn value with
  | none => .unfit
  -- Some locales have special spaces in the time.
  | some minute => quotedValue value ("".intercalate ((Text.chars (l.timeText minute)).map fun c => if Text.isBlank (Text.code c) then " " else c))

/-! ## Phone numbers and email addresses -/

/-- The digits without the first one that is only dialed within the country. In Italy, it's a part of the number. -/
def withoutTrunk (home digits : String) : String :=
  let first := Text.take 1 digits
  if home == "+1" then (if first == "1" && Text.length digits == 11 then Text.drop 1 digits else digits)
  else if home != "+39" && first == "0" then Text.drop 1 digits else digits

/-- `home` is a country code like `+1`, or empty. `quote` has the words of the user that the number was taken from. -/
def readPhone (home written quote : String) : Read :=
  let bare := withoutMarks written "().-"
  let given := if Text.take 2 bare == "00" then "+" ++ Text.drop 2 bare else bare
  let value := if home.isEmpty || !onlyDigits given then given else home ++ withoutTrunk home given
  let size := Text.length value
  -- When a model is told that a number is too short, it tends to add an area code that the user hasn't said.
  let said := withoutTrunk home ("".intercalate ((Text.chars quote).filter fun c => isDigit (Text.code c)))
  let ends := Text.length said ≤ size && Text.drop (size - Text.length said) value == said
  let added := if 7 ≤ Text.length said && ends then size - 1 - Text.length said else 0
  let isNumber := Text.take 1 value == "+" && onlyDigits (Text.drop 1 value)
  if (if home.isEmpty then 3 else Text.length home - 1) < added then
    .problem ("they have only said " ++ said ++ ", so ask them for the rest, like the area code. Add no digit that they have not said")
  else if !isNumber then .unfit
  else if Text.take 2 value == "+1" && size != 12 then
    .problem ("it has " ++ toString (size - 2) ++ " digits, not 10" ++ (if size == 9 then ". The area code is missing, so ask them for it" else ""))
  else if size < 9 || 16 < size then
    .problem ("it has " ++ toString (size - 1) ++ " digits, and with its country code a phone number has 8 to 15")
  else if Text.take 2 value == "+0" then .unfit
  else
    let national := Text.drop 2 value
    quotedValue value (if Text.take 2 value == "+1"
      then Text.take 3 national ++ "-" ++ Text.take 3 (Text.drop 3 national) ++ "-" ++ Text.drop 6 national else value)

/-- One `@` with something in front, and at least two parts with points between them behind it. -/
def readEmail (written : String) : Read :=
  match written.splitOn "@" with
  | [name, host] =>
    let parts := host.splitOn "."
    if Text.length written ≤ 254 && !name.isEmpty && !((Text.codes written).any fun c => Text.isBlank c) && 1 < parts.length
      && (parts.all fun part => !part.isEmpty) then quotedValue written written else .unfit
  | _ => .unfit

/-! ## All of them -/

/-- Turns what the model wrote into a value and the text for it. `language` is the one that the user speaks, or empty if the agent has none. `quote` has the user's
words that the model took the value from, as `Text.plain` gives them. -/
def Kind.read (kind : Kind) (language written quote : String) : Read :=
  let value := Text.strip written
  let locale (own : Option String) : Locale := .of (own.getD (if language.isEmpty then "en-US" else language))
  match kind with
  | .text => if value.isEmpty then .unfit else quotedValue value value
  | .number => readNumber value
  | .integer => readInteger value
  | .yesNo => readYesNo "yes" "no" value
  | .yesNoAs yes no => readYesNo (yes.textIn language) (no.textIn language) value
  | .digits count => readDigits count value
  | .date own => readDate (locale own) value
  | .time own => readTime (locale own) value
  | .phone home => readPhone (home.getD "") value quote
  | .email => readEmail value
  | .oneOf values => readOneOf values value
  | .custom _ => .outside

/-- What the code of a custom kind has answered: `{ "value": …, "text": "…" }`, `{ "problem": "…" }`, or `null` if it doesn't fit. Anything else counts as `null`. -/
def Read.ofAnswer (answer : Json) : Read :=
  match answer.get "problem", answer.get "value", (answer.get "text").bind Json.asText with
  | some (.str why), _, _ => .problem why
  | _, some found, some text => .value found.text text
  | _, _, _ => .unfit

/-- What the value of a kind looks like, in a message to the author of an agent. -/
def Kind.form : Kind → String
  | .text => "text"
  | .number => "a number"
  | .integer => "a whole number"
  | .yesNo | .yesNoAs _ _ => "true or false"
  | .date _ => "a day like 2026-12-26"
  | .time _ => "a time like 18:30"
  | .phone _ => "a phone number like +13125550100"
  | .email => "an email address"
  | .oneOf values => Text.either (values.map fun value => Text.quote value)
  | kind => kind.hint

/-- Whether a fact of this kind can have exactly this value. The values of custom kinds aren't checked. -/
def Kind.accepts (kind : Kind) (value : Json) : Bool :=
  match kind, value with
  | .custom _, _ => true
  | .yesNo, .bool _ | .yesNoAs _ _, .bool _ | .number, .num _ => true
  | .integer, .num _ => value.asInt.isSome
  | .yesNo, _ | .yesNoAs _ _, _ | .number, _ | .integer, _ => false
  | .oneOf values, .str written => values.contains written
  | kind, .str written =>
    match kind.read "" written "" with
    | .value data _ => data == value.text
    | _ => false
  | _, _ => false

/-- The locale of a date or a time that is always said the same way. -/
def Kind.locale : Kind → Option String
  | .date locale => locale
  | .time locale => locale
  | _ => none

/-- What's wrong with a kind, or `none`. -/
def Kind.fault : Kind → Option String
  | .phone (some home) =>
    let digits := Text.drop 1 home
    if Text.take 1 home == "+" && onlyDigits digits && Text.length digits ≤ 3 && Text.take 1 digits != "0" then none
    else some ("a country code looks like \"+1\" or \"+44\", but this one is \"" ++ home ++ "\"")
  | kind => kind.locale.bind fun locale =>
    if Locale.isKnown locale then none else some ("there's no locale " ++ Text.quote locale ++ ". Write it like de-DE")

/-! ## Kinds as JSON -/

/-- Reads a kind the way it's written in an agent: `"date"`, `{ "digits": 6 }`, `{ "oneOf": ["garden", "bar"] }`. -/
def Kind.ofJson (json : Json) : Option Kind :=
  match json with
  | .str "text" => some .text
  | .str "number" => some .number
  | .str "integer" => some .integer
  | .str "yesNo" => some .yesNo
  | .str "date" => some (.date none)
  | .str "time" => some (.time none)
  | .str "phone" => some (.phone none)
  | .str "email" => some .email
  | .obj [("digits", .num count)] => if onlyDigits count && Text.length count ≤ 3 && count != "0" then some (.digits (digitsOf count)) else none
  | .obj [("date", .str locale)] => some (.date (some locale))
  | .obj [("time", .str locale)] => some (.time (some locale))
  | .obj [("phone", .str home)] => some (.phone (some home))
  | .obj [("yesNo", .list [yes, no])] => (Phrase.ofJson yes).bind fun yes => (Phrase.ofJson no).map fun no => .yesNoAs yes no
  | .obj [("oneOf", .list values)] =>
    let texts := values.filterMap Json.asText
    if texts.length == values.length then some (.oneOf texts) else none
  | .obj [("custom", .str hint)] => some (.custom hint)
  | _ => none

/-- The same, the other way round. -/
def Kind.json : Kind → Json
  | .text => .str "text"
  | .number => .str "number"
  | .integer => .str "integer"
  | .yesNo => .str "yesNo"
  | .yesNoAs yes no => .obj [("yesNo", .list [yes.json, no.json])]
  | .digits count => .obj [("digits", .num (toString count))]
  | .date locale => with_ "date" locale
  | .time locale => with_ "time" locale
  | .phone home => with_ "phone" home
  | .email => .str "email"
  | .oneOf values => .obj [("oneOf", .list (values.map fun value => .str value))]
  | .custom hint => .obj [("custom", .str hint)]
where
  with_ (name : String) (more : Option String) : Json := (more.map fun x => Json.obj [(name, .str x)]).getD (.str name)

end Decorum
