// Code generated from core/ by `lake exe render`. DO NOT EDIT.

// # How dates and times are said in each language
//
// The names and patterns are from CLDR. `Tables/make.ts` writes them into the tables. A locale that isn't in them is refused, because
// otherwise a typing mistake would make an agent say dates in another language.

package core

import (
	_ "embed"
	"strconv"
	"strings"

	"github.com/decorumhq/decorum/adapters/go/internal/prelude"
)

// A line for each locale that differs from the one above it: the lines of its names and patterns, its digit for 0, and its calendar.
//
//go:embed tables/locale_locale_table.txt
var LocaleLocaleTable string

//go:embed tables/locale_weekday_table.txt
var LocaleWeekdayTable string

//go:embed tables/locale_month_table.txt
var LocaleMonthTable string

//go:embed tables/locale_pattern_table.txt
var LocalePatternTable string

//go:embed tables/locale_alias_table.txt
var LocaleAliasTable string

// A line like `es=Spanish=español` for each language, and for those tags that have a name of their own. It also has languages for which we don't
// know how to say a date, such as Haitian Creole.
//
//go:embed tables/locale_name_table.txt
var LocaleNameTable string

// What a line of a table has behind `Name` and `Mark`.
func lineFor(table string, name string, mark string) prelude.Option[string] {
	value := prelude.Split("\n"+table, "\n"+name+mark)
	if !(len(value) == 0) && !(len(value[1:]) == 0) {
		rest := value[1:][0]
		return prelude.First(prelude.Split(rest, "\n"))
	}
	return prelude.Option[string]{}
}

// A line by its number.
func lineAt(table string, n string) string {
	return prelude.First(prelude.Drop(prelude.Split(table, "\n"), DigitsOf(n))).Or("")
}

// How a locale writes dates and times. In the patterns, names in braces stand for the parts, such as `{E}, {M} {d}, {y}`.
type Locale struct {
	Weekdays []string
	Months   []string
	Date     string
	// A date `{1}` with a time `{0}`.
	Both string
	Time string
	// What `{a}` stands for: the two halves of the day, or each hour of it.
	Periods []string
	// The code point of the digit 0. The other digits follow it.
	Zero     int64
	Calendar string
}

// NewLocale returns a value with the defaults of the core for all other fields.
func NewLocale() Locale {
	return Locale{Zero: 48}
}

func localeIsAsciiLetter(c int64) bool {
	return 65 <= c && c <= 90 || 97 <= c && c <= 122
}

func localeOnlyLetters(text string, length int64) bool {
	return prelude.Length(text) == length && prelude.All(TextCodes(text), localeIsAsciiLetter)
}

func localeUpper(text string) string {
	return strings.Join(
		prelude.Map(TextCodes(text), func(c int64) string {
			value := c
			if 97 <= c && c <= 122 {
				value = max(0, c-32)
			}
			return prelude.CharOf(value)
		}),
		"",
	)
}

func localeAliased(name string) string {
	return lineFor(LocaleAliasTable, name, "=").Or(name)
}

// A language tag in its usual form: `EN-us` is `en-US`, and `iw` is `he`. Returns `none` for anything that has more than a language, a
// script and a region, and for languages that aren't in the tables.
func LocaleUsual(written string) prelude.Option[string] {
	value := prelude.Split(written, "-")
	if len(value) == 0 {
		return prelude.Option[string]{}
	}
	language := value[0]
	rest := value[1:]
	if !(localeOnlyLetters(language, 2) || localeOnlyLetters(language, 3)) {
		return prelude.Option[string]{}
	}
	isScript := func(part string) bool { return localeOnlyLetters(part, 4) }
	isRegion := func(part string) bool {
		return localeOnlyLetters(part, 2) || prelude.Length(part) == 3 && onlyDigits(part)
	}
	script := prelude.Then(prelude.First(rest), func(part string) prelude.Option[string] {
		if isScript(part) {
			return prelude.Some(localeUpper(prelude.TakeText(1, part)) + prelude.Lower(prelude.DropText(1, part)))
		}
		return prelude.Option[string]{}
	}).Or("")
	var rest2 []string
	if script == "" {
		rest2 = rest
	} else {
		rest2 = prelude.Drop(rest, 1)
	}
	region := prelude.Then(prelude.First(rest2), func(part string) prelude.Option[string] {
		if isRegion(part) {
			return prelude.Some(localeAliased(localeUpper(part)))
		}
		return prelude.Option[string]{}
	}).Or("")
	var value2 []string
	if region == "" {
		value2 = rest2
	} else {
		value2 = prelude.Drop(rest2, 1)
	}
	if !(len(value2) == 0) {
		return prelude.Option[string]{}
	}
	known := prelude.Split(localeAliased(prelude.Lower(language)), "-")
	language2 := prelude.First(known).Or("")
	script2 := script
	if script == "" {
		script2 = prelude.First(prelude.Drop(known, 1)).Or("")
	}
	tag := strings.Join(
		prelude.Filter([]string{language2, script2, region}, func(part string) bool { return !(part == "") }),
		"-",
	)
	if lineFor(LocaleNameTable, language2, "=").OK {
		return prelude.Some(tag)
	}
	return prelude.Option[string]{}
}

// The same, under the name that it has in the tables: `zh-TW` is `zh-Hant-TW` there.
func localeTagOf(written string) prelude.Option[string] {
	return prelude.MapOption(
		LocaleUsual(written),
		func(tag string) string { return lineFor(LocaleAliasTable, tag, ">").Or(tag) },
	)
}

// A tag and the ones above it, the longest first: `zh-Hant-TW`, `zh-Hant`, `zh`.
func localeAbove(tag string) []string {
	value := prelude.Split(tag, "-")
	if !(len(value) == 0) && !(len(value[1:]) == 0) && !(len(value[1:][1:]) == 0) &&
		len(value[1:][1:][1:]) == 0 {
		a := value[0]
		b := value[1:][0]
		c := value[1:][1:][0]
		return []string{a + "-" + b + "-" + c, a + "-" + b, a}
	}
	if !(len(value) == 0) && !(len(value[1:]) == 0) && len(value[1:][1:]) == 0 {
		a := value[0]
		b := value[1:][0]
		return []string{a + "-" + b, a}
	}
	return value
}

// The locale for a language tag, such as `en`, `de-CH` or `zh-Hant-TW`, or `none` if there's no such locale. A region that has no
// data of its own gets that of the language.
func localeFind(tag string) prelude.Option[Locale] {
	return prelude.Then(localeTagOf(tag), func(tag2 string) prelude.Option[Locale] {
		return prelude.Then(
			prelude.FindSome(
				localeAbove(tag2),
				func(tag3 string) prelude.Option[string] { return lineFor(LocaleLocaleTable, tag3, " ") },
			),
			func(line string) prelude.Option[Locale] {
				value := prelude.Split(line, " ")
				if !(len(value) == 0) && !(len(value[1:]) == 0) && !(len(value[1:][1:]) == 0) &&
					!(len(value[1:][1:][1:]) == 0) &&
					!(len(value[1:][1:][1:][1:]) == 0) &&
					!(len(value[1:][1:][1:][1:][1:]) == 0) &&
					!(len(value[1:][1:][1:][1:][1:][1:]) == 0) &&
					!(len(value[1:][1:][1:][1:][1:][1:][1:]) == 0) &&
					len(value[1:][1:][1:][1:][1:][1:][1:][1:]) == 0 {
					days := value[0]
					months := value[1:][0]
					date := value[1:][1:][0]
					both := value[1:][1:][1:][0]
					time := value[1:][1:][1:][1:][0]
					periods := value[1:][1:][1:][1:][1:][0]
					zero := value[1:][1:][1:][1:][1:][1:][0]
					calendar := value[1:][1:][1:][1:][1:][1:][1:][0]
					return prelude.Some(Locale{
						Weekdays: prelude.Split(lineAt(LocaleWeekdayTable, days), "|"),
						Months:   prelude.Split(lineAt(LocaleMonthTable, months), "|"),
						Date:     lineAt(LocalePatternTable, date),
						Both:     lineAt(LocalePatternTable, both),
						Time:     lineAt(LocalePatternTable, time),
						Periods:  prelude.Split(lineAt(LocalePatternTable, periods), "|"),
						Zero:     DigitsOf(zero),
						Calendar: calendar,
					})
				}
				return prelude.Option[Locale]{}
			},
		)
	})
}

// Whether there is such a locale, so that dates and times can be said in it.
func LocaleIsKnown(tag string) bool {
	return localeFind(tag).OK
}

// The locale for a tag that has been checked. For others, it's American English.
func LocaleOf(tag string) Locale {
	return localeFind(tag).Or(localeFind("en-US").Or(Locale{Zero: 48}))
}

// The number of the first day of a year in the calendar of Iran and Afghanistan, as in `dayNumber`. The leap years repeat after 33 years.
func localePersianYear(year int64) int64 {
	return 227200 + 365*max(0, year-1) + prelude.Div(8*year+21, 33)
}

// The year, the month and the day in the calendar of the locale.
func localeInCalendar(l Locale, d Day) Day {
	if l.Calendar == "buddhist" {
		next := d
		next.Year = d.Year + 543
		return next
	}
	if l.Calendar != "persian" || d.Year < 623 {
		return d
	}
	number := dayNumber(d)
	guess := max(0, d.Year-621)
	var year int64
	if localePersianYear(guess) <= number {
		year = guess
	} else {
		year = max(0, guess-1)
	}
	n := max(0, number-localePersianYear(year))
	if n < 186 {
		return Day{Year: year, Month: prelude.Div(n, 31) + 1, Day: prelude.Mod(n, 31) + 1}
	}
	return Day{
		Year:  year,
		Month: prelude.Div(max(0, n-186), 30) + 7,
		Day:   prelude.Mod(max(0, n-186), 30) + 1,
	}
}

// A number in the digits of the locale.
func localeNumber(l Locale, text string) string {
	return strings.Join(
		prelude.Map(TextCodes(text), func(c int64) string { return prelude.CharOf(max(0, c-48) + l.Zero) }),
		"",
	)
}

func localeFill(pattern string, values []prelude.Pair[string, string]) string {
	return prelude.Fold(
		values,
		func(text string, x prelude.Pair[string, string]) string {
			name := x.First
			value := x.Second
			return strings.Join(prelude.Split(text, "{"+name+"}"), value)
		},
		pattern,
	)
}

func localeNth(texts []string, n int64) string {
	return prelude.First(prelude.Drop(texts, n)).Or("")
}

// A day in words: `Thursday, January 14, 2027`.
func LocaleDayText(l Locale, d Day) string {
	there := localeInCalendar(l, d)
	return localeFill(l.Date, []prelude.Pair[string, string]{
		{
			First:  "E",
			Second: localeNth(l.Weekdays, dayWeekday(d)),
		},
		{
			First:  "M",
			Second: localeNth(l.Months, max(0, there.Month-1)),
		},
		{
			First:  "y",
			Second: localeNumber(l, strconv.FormatInt(there.Year, 10)),
		},
		{
			First:  "d",
			Second: localeNumber(l, strconv.FormatInt(there.Day, 10)),
		},
		{
			First:  "dd",
			Second: localeNumber(l, padded(2, there.Day)),
		},
	})
}

// A time of day: `6:05 PM`. `Minute` counts from midnight.
func LocaleTimeText(l Locale, minute int64) string {
	hour := prelude.Div(minute, 60)
	var short int64
	if prelude.Mod(hour, 12) == 0 {
		short = 12
	} else {
		short = prelude.Mod(hour, 12)
	}
	minute2 := prelude.Mod(minute, 60)
	var n int64
	if int64(len(l.Periods)) == 24 {
		n = hour
	} else {
		n = prelude.Div(hour, 12)
	}
	return localeFill(l.Time, []prelude.Pair[string, string]{
		{First: "a", Second: localeNth(l.Periods, n)},
		{
			First:  "h",
			Second: localeNumber(l, strconv.FormatInt(short, 10)),
		},
		{
			First:  "hh",
			Second: localeNumber(l, padded(2, short)),
		},
		{
			First:  "H",
			Second: localeNumber(l, strconv.FormatInt(hour, 10)),
		},
		{
			First:  "HH",
			Second: localeNumber(l, padded(2, hour)),
		},
		{
			First:  "m",
			Second: localeNumber(l, strconv.FormatInt(minute2, 10)),
		},
		{
			First:  "mm",
			Second: localeNumber(l, padded(2, minute2)),
		},
	})
}

// A day, with the time if there is one: `Thursday, January 14, 2027 at 6:05 PM`.
func LocaleMomentText(l Locale, m Moment) string {
	if !m.Minute.OK {
		return LocaleDayText(l, m.Day)
	}
	minute := m.Minute.Value
	return localeFill(l.Both, []prelude.Pair[string, string]{
		{First: "1", Second: LocaleDayText(l, m.Day)},
		{First: "0", Second: LocaleTimeText(l, minute)},
	})
}
