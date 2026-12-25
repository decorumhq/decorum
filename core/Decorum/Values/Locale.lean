import Decorum.Values.Day

/-!
# How dates and times are said in each language

The names and patterns are from CLDR. `Tables/make.ts` writes them into the tables. A locale that isn't in them is refused, because
otherwise a typing mistake would make an agent say dates in another language.
-/

namespace Decorum

namespace Locale

/-- A line for each locale that differs from the one above it: the lines of its names and patterns, its digit for 0, and its calendar. -/
def localeTable : String := include_str "tables/locales.txt"
def weekdayTable : String := include_str "tables/weekdays.txt"
def monthTable : String := include_str "tables/months.txt"
def patternTable : String := include_str "tables/patterns.txt"
def aliasTable : String := include_str "tables/aliases.txt"
/-- A line like `es=Spanish=español` for each language, and for those tags that have a name of their own. It also has languages for which we don't
know how to say a date, such as Haitian Creole. -/
def nameTable : String := include_str "tables/languages.txt"

end Locale

/-- What a line of a table has behind `name` and `mark`. -/
def lineFor (table name mark : String) : Option String :=
  match ("\n" ++ table).splitOn ("\n" ++ name ++ mark) with
  | _ :: rest :: _ => (rest.splitOn "\n").head?
  | _ => none

/-- A line by its number. -/
def lineAt (table : String) (n : String) : String := (((table.splitOn "\n").drop (digitsOf n)).head?).getD ""

/-- How a locale writes dates and times. In the patterns, names in braces stand for the parts, such as `{E}, {M} {d}, {y}`. -/
structure Locale where
  weekdays : List String := []
  months : List String := []
  date : String := ""
  /-- A date `{1}` with a time `{0}`. -/
  both : String := ""
  time : String := ""
  /-- What `{a}` stands for: the two halves of the day, or each hour of it. -/
  periods : List String := []
  /-- The code point of the digit 0. The other digits follow it. -/
  zero : Nat := 48
  calendar : String := ""
deriving Repr, DecidableEq, Inhabited

namespace Locale

def isAsciiLetter (c : Nat) : Bool := (65 ≤ c && c ≤ 90) || (97 ≤ c && c ≤ 122)

def onlyLetters (text : String) (length : Nat) : Bool := Text.length text == length && (Text.codes text).all isAsciiLetter

def upper (text : String) : String :=
  "".intercalate ((Text.codes text).map fun c => Text.ofCode (if 97 ≤ c && c ≤ 122 then c - 32 else c))

def aliased (name : String) : String := (lineFor aliasTable name "=").getD name

/-- A language tag in its usual form: `EN-us` is `en-US`, and `iw` is `he`. Returns `none` for anything that has more than a language, a
script and a region, and for languages that aren't in the tables. -/
def usual (written : String) : Option String :=
  match written.splitOn "-" with
  | [] => none
  | language :: rest =>
    if !(onlyLetters language 2 || onlyLetters language 3) then none else
    let isScript (part : String) : Bool := onlyLetters part 4
    let isRegion (part : String) : Bool := onlyLetters part 2 || (Text.length part == 3 && onlyDigits part)
    let script := ((rest.head?).bind fun part => if isScript part then some (upper (Text.take 1 part) ++ (Text.drop 1 part).toLower) else none).getD ""
    let rest := if script.isEmpty then rest else rest.drop 1
    let region := ((rest.head?).bind fun part => if isRegion part then some (aliased (upper part)) else none).getD ""
    if !(if region.isEmpty then rest else rest.drop 1).isEmpty then none else
    let known := (aliased language.toLower).splitOn "-"
    let language := known.head?.getD ""
    let script := if script.isEmpty then ((known.drop 1).head?).getD "" else script
    let tag := "-".intercalate ([language, script, region].filter fun part => !part.isEmpty)
    if (lineFor nameTable language "=").isSome then some tag else none

/-- The same, under the name that it has in the tables: `zh-TW` is `zh-Hant-TW` there. -/
def tagOf (written : String) : Option String := (usual written).map fun tag => (lineFor aliasTable tag ">").getD tag

/-- A tag and the ones above it, the longest first: `zh-Hant-TW`, `zh-Hant`, `zh`. -/
def above (tag : String) : List String :=
  match tag.splitOn "-" with
  | [a, b, c] => [a ++ "-" ++ b ++ "-" ++ c, a ++ "-" ++ b, a]
  | [a, b] => [a ++ "-" ++ b, a]
  | parts => parts

/-- The locale for a language tag, such as `en`, `de-CH` or `zh-Hant-TW`, or `none` if there's no such locale. A region that has no
data of its own gets that of the language. -/
def find (tag : String) : Option Locale :=
  (tagOf tag).bind fun tag =>
    ((above tag).findSome? fun tag => lineFor localeTable tag " ").bind fun line =>
      match line.splitOn " " with
      | [days, months, date, both, time, periods, zero, calendar] =>
        some {
          weekdays := (lineAt weekdayTable days).splitOn "|", months := (lineAt monthTable months).splitOn "|"
          date := lineAt patternTable date, both := lineAt patternTable both, time := lineAt patternTable time
          periods := (lineAt patternTable periods).splitOn "|", zero := digitsOf zero, calendar }
      | _ => none

/-- Whether there is such a locale, so that dates and times can be said in it. -/
def isKnown (tag : String) : Bool := (find tag).isSome

/-- The locale for a tag that has been checked. For others, it's American English. -/
def of (tag : String) : Locale := (find tag).getD ((find "en-US").getD {})

/-! ## Calendars -/

/-- The number of the first day of a year in the calendar of Iran and Afghanistan, as in `Day.number`. The leap years repeat after 33 years. -/
def persianYear (year : Nat) : Nat := 227200 + 365 * (year - 1) + (8 * year + 21) / 33

/-- The year, the month and the day in the calendar of the locale. -/
def inCalendar (l : Locale) (d : Day) : Day :=
  if l.calendar == "buddhist" then { d with year := d.year + 543 }
  -- The Persian calendar starts in the year 622.
  else if l.calendar != "persian" || d.year < 623 then d
  else
    let number := d.number
    let guess := d.year - 621
    let year := if persianYear guess ≤ number then guess else guess - 1
    let n := number - persianYear year
    -- The first six months have 31 days.
    if n < 186 then { year, month := n / 31 + 1, day := n % 31 + 1 } else { year, month := (n - 186) / 30 + 7, day := (n - 186) % 30 + 1 }

/-! ## Texts -/

/-- A number in the digits of the locale. -/
def number (l : Locale) (text : String) : String := "".intercalate ((Text.codes text).map fun c => Text.ofCode (c - 48 + l.zero))

def fill (pattern : String) (values : List (String × String)) : String :=
  values.foldl (fun text (name, value) => value.intercalate (text.splitOn ("{" ++ name ++ "}"))) pattern

def nth (texts : List String) (n : Nat) : String := ((texts.drop n).head?).getD ""

/-- A day in words: `Thursday, January 14, 2027`. -/
def dayText (l : Locale) (d : Day) : String :=
  let there := l.inCalendar d
  fill l.date [("E", nth l.weekdays d.weekday), ("M", nth l.months (there.month - 1)), ("y", l.number (toString there.year)),
    ("d", l.number (toString there.day)), ("dd", l.number (padded 2 there.day))]

/-- A time of day: `6:05 PM`. `minute` counts from midnight. -/
def timeText (l : Locale) (minute : Nat) : String :=
  let hour := minute / 60
  let short := if hour % 12 == 0 then 12 else hour % 12
  let minute := minute % 60
  fill l.time [("a", nth l.periods (if l.periods.length == 24 then hour else hour / 12)), ("h", l.number (toString short)),
    ("hh", l.number (padded 2 short)), ("H", l.number (toString hour)), ("HH", l.number (padded 2 hour)), ("m", l.number (toString minute)),
    ("mm", l.number (padded 2 minute))]

/-- A day, with the time if there is one: `Thursday, January 14, 2027 at 6:05 PM`. -/
def momentText (l : Locale) (m : Moment) : String :=
  match m.minute with
  | none => l.dayText m.day
  | some minute => fill l.both [("1", l.dayText m.day), ("0", l.timeText minute)]

end Locale
end Decorum
