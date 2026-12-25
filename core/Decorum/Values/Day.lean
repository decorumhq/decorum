import Decorum.Data.Numeral

/-!
# Days and times

A day is a year, a month and a day of the month in our calendar, which is also used for the time before it was introduced. The clock and the
time zone come from the adapter: it passes the local date and time, or milliseconds with the offset of the time zone.
-/

namespace Decorum

/-- A day in the Gregorian calendar. -/
structure Day where
  year : Nat
  month : Nat
  day : Nat
deriving Repr, DecidableEq, Inhabited

/-- A number with at least `width` digits. -/
def padded (width n : Nat) : String :=
  let text := toString n
  zeros (width - Text.length text) ++ text

/-- `2027-01-14` -/
def Day.text (d : Day) : String := padded 4 d.year ++ "-" ++ padded 2 d.month ++ "-" ++ padded 2 d.day

/-- How many days come before this one, counted from March 1 of the year 0. The year starts in March here, so that February 29 is its last
day. -/
def Day.number (d : Day) : Nat :=
  let year := if d.month ≤ 2 then d.year - 1 else d.year
  let month := if d.month ≤ 2 then d.month + 9 else d.month - 3
  year * 365 + year / 4 - year / 100 + year / 400 + (month * 153 + 2) / 5 + d.day - 1

/-- The day with this number. -/
def Day.ofNumber (n : Nat) : Day :=
  -- The calendar repeats after 400 years, which are 146,097 days.
  let rest := n % 146097
  let year := (rest - rest / 1460 + rest / 36524 - rest / 146096) / 365
  let inYear := rest - (365 * year + year / 4 - year / 100)
  let fromMarch := (5 * inYear + 2) / 153
  let month := if fromMarch < 10 then fromMarch + 3 else fromMarch - 9
  { year := n / 146097 * 400 + year + (if month ≤ 2 then 1 else 0), month, day := inYear - (153 * fromMarch + 2) / 5 + 1 }

/-- The day that comes `days` later. -/
def Day.after (d : Day) (days : Nat) : Day := Day.ofNumber (d.number + days)

/-- Whether this day exists. There's no year 0. -/
def Day.exists_ (d : Day) : Bool := 0 < d.year && d.day != 0 && d.month ≤ 12 && d.month != 0 && Day.ofNumber d.number == d

/-- 0 for Sunday. -/
def Day.weekday (d : Day) : Nat := (d.number + 3) % 7

/-- The English names, starting with Sunday. -/
def weekdays : List String := ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]

/-- The English name of the weekday. -/
def Day.weekdayName (d : Day) : String := ((weekdays.drop d.weekday).head?).getD ""

/-- A day the way it's shown to the model, which can also write it like this: `Thu 2027-01-14`. -/
def Day.short (d : Day) : String := Text.take 3 d.weekdayName ++ " " ++ d.text

/-- Reads `2027-01-14`. The day may not exist. Returns `none` if it's written in another way. -/
def Day.read (written : String) : Option Day :=
  match written.splitOn "-" with
  | [year, month, day] =>
    if Text.length year == 4 && Text.length month == 2 && Text.length day == 2 && onlyDigits year && onlyDigits month && onlyDigits day
    then some { year := digitsOf year, month := digitsOf month, day := digitsOf day } else none
  | _ => none

/-- A day, and perhaps the time in minutes since midnight. -/
structure Moment where
  day : Day
  minute : Option Nat := none
deriving Repr, DecidableEq, Inhabited

/-- Reads `18:05` as minutes since midnight. -/
def minuteIn (written : String) : Option Nat :=
  match written.splitOn ":" with
  | [hour, minute] =>
    if Text.length hour == 2 && Text.length minute == 2 && onlyDigits hour && onlyDigits minute && digitsOf hour < 24 && digitsOf minute < 60
    then some (digitsOf hour * 60 + digitsOf minute) else none
  | _ => none

/-- `18:05` -/
def minuteText (minute : Nat) : String := padded 2 (minute / 60) ++ ":" ++ padded 2 (minute % 60)

/-- Reads a local date like `2026-12-22`, or a date and time like `2026-12-22T18:00`. -/
def Moment.read (written : String) : Option Moment :=
  let day (text : String) : Option Day := (Day.read text).bind fun day => if day.exists_ then some day else none
  match written.splitOn "T" with
  | [date] => (day date).map fun day => { day }
  | [date, time] => (day date).bind fun day => (minuteIn time).map fun minute => { day, minute := some minute }
  | _ => none

/-- What's wrong with a `today` that `Moment.read` refuses. -/
def Moment.fault (written : String) : String :=
  "today must be a date like \"2026-12-22\" or a date and time like \"2026-12-22T18:00\", but is \"" ++ written ++ "\""

/-- `2026-12-22T18:00`, or only the date. -/
def Moment.text (m : Moment) : String := m.day.text ++ ((m.minute.map fun minute => "T" ++ minuteText minute).getD "")

/-- The local date and time at `now`, in milliseconds since 1970. `offset` is how many minutes the local time is ahead of UTC, so it's
negative in America. -/
def Moment.at_ (now : Nat) (offset : Int) : Moment :=
  let minutes := now / 60000
  let size := digitsOf (Text.drop (if offset < 0 then 1 else 0) (toString offset))
  let there := if offset < 0 then minutes - size else minutes + size
  { day := (Day.mk 1970 1 1).after (there / 1440), minute := some (there % 1440) }

/-- What the model is told about the next two weeks if it has to note dates, because models are bad at counting days. -/
def comingDays (day : Day) : String :=
  let days := [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13].map fun n => (day.after n).short
  "today and the days after it, for your notes: " ++ ", ".intercalate days ++ ". Aloud, say them as people do."

end Decorum
