// Code generated from core/ by `lake exe render`. DO NOT EDIT.

// # Days and times
//
// A day is a year, a month and a day of the month in our calendar, which is also used for the time before it was introduced. The clock and the
// time zone come from the adapter: it passes the local date and time, or milliseconds with the offset of the time zone.

package core

import (
	"strconv"
	"strings"

	"github.com/decorumhq/decorum/adapters/go/internal/prelude"
)

// A day in the Gregorian calendar.
type Day struct {
	Year  int64
	Month int64
	Day   int64
}

// A number with at least `Width` digits.
func padded(width int64, n int64) string {
	text := strconv.FormatInt(n, 10)
	return zeros(max(0, width-prelude.Length(text))) + text
}

// `2027-01-14`
func DayText(d Day) string {
	return padded(4, d.Year) + "-" + padded(2, d.Month) + "-" + padded(2, d.Day)
}

// How many days come before this one, counted from March 1 of the year 0. The year starts in March here, so that February 29 is its last
// day.
func dayNumber(d Day) int64 {
	year := d.Year
	if d.Month <= 2 {
		year = max(0, d.Year-1)
	}
	var month int64
	if d.Month <= 2 {
		month = d.Month + 9
	} else {
		month = max(0, d.Month-3)
	}
	return max(
		0,
		max(0, year*365+prelude.Div(year, 4)-prelude.Div(year, 100))+prelude.Div(year, 400)+
			prelude.Div(month*153+2, 5)+
			d.Day-
			1,
	)
}

// The day with this number.
func dayOfNumber(n int64) Day {
	rest := prelude.Mod(n, 146097)
	year := prelude.Div(
		max(
			0,
			max(0, rest-prelude.Div(rest, 1460))+prelude.Div(rest, 36524)-prelude.Div(rest, 146096),
		),
		365,
	)
	inYear := max(0, rest-max(0, 365*year+prelude.Div(year, 4)-prelude.Div(year, 100)))
	fromMarch := prelude.Div(5*inYear+2, 153)
	var month int64
	if fromMarch < 10 {
		month = fromMarch + 3
	} else {
		month = max(0, fromMarch-9)
	}
	var value int64 = 0
	if month <= 2 {
		value = 1
	}
	return Day{
		Year:  prelude.Div(n, 146097)*400 + year + value,
		Month: month,
		Day:   max(0, inYear-prelude.Div(153*fromMarch+2, 5)) + 1,
	}
}

// The day that comes `Days` later.
func dayAfter(d Day, days int64) Day {
	return dayOfNumber(dayNumber(d) + days)
}

// Whether this day exists. There's no year 0.
func dayExists(d Day) bool {
	return d.Year > 0 && d.Day != 0 && d.Month <= 12 && d.Month != 0 && dayOfNumber(dayNumber(d)) == d
}

// 0 for Sunday.
func dayWeekday(d Day) int64 {
	return prelude.Mod(dayNumber(d)+3, 7)
}

// The English names, starting with Sunday.
var weekdays = []string{
	"Sunday",
	"Monday",
	"Tuesday",
	"Wednesday",
	"Thursday",
	"Friday",
	"Saturday",
}

// The English name of the weekday.
func dayWeekdayName(d Day) string {
	return prelude.First(prelude.Drop(weekdays, dayWeekday(d))).Or("")
}

// A day the way it's shown to the model, which can also write it like this: `Thu 2027-01-14`.
func DayShort(d Day) string {
	return prelude.TakeText(3, dayWeekdayName(d)) + " " + DayText(d)
}

// Reads `2027-01-14`. The day may not exist. Returns `none` if it's written in another way.
func DayRead(written string) prelude.Option[Day] {
	value := prelude.Split(written, "-")
	if !(len(value) == 0) && !(len(value[1:]) == 0) && !(len(value[1:][1:]) == 0) &&
		len(value[1:][1:][1:]) == 0 {
		year := value[0]
		month := value[1:][0]
		day := value[1:][1:][0]
		if prelude.Length(year) == 4 && prelude.Length(month) == 2 && prelude.Length(day) == 2 &&
			onlyDigits(year) &&
			onlyDigits(month) &&
			onlyDigits(day) {
			return prelude.Some(Day{Year: DigitsOf(year), Month: DigitsOf(month), Day: DigitsOf(day)})
		}
		return prelude.Option[Day]{}
	}
	return prelude.Option[Day]{}
}

// A day, and perhaps the time in minutes since midnight.
type Moment struct {
	Day    Day
	Minute prelude.Option[int64]
}

// NewMoment returns a value with the defaults of the core for all other fields.
func NewMoment(day Day) Moment {
	return Moment{Day: day}
}

// Reads `18:05` as minutes since midnight.
func minuteIn(written string) prelude.Option[int64] {
	value := prelude.Split(written, ":")
	if !(len(value) == 0) && !(len(value[1:]) == 0) && len(value[1:][1:]) == 0 {
		hour := value[0]
		minute := value[1:][0]
		if prelude.Length(hour) == 2 && prelude.Length(minute) == 2 && onlyDigits(hour) && onlyDigits(minute) &&
			DigitsOf(hour) < 24 &&
			DigitsOf(minute) < 60 {
			return prelude.Some[int64](DigitsOf(hour)*60 + DigitsOf(minute))
		}
		return prelude.Option[int64]{}
	}
	return prelude.Option[int64]{}
}

// `18:05`
func minuteText(minute int64) string {
	return padded(2, prelude.Div(minute, 60)) + ":" + padded(2, prelude.Mod(minute, 60))
}

// Reads a local date like `2026-12-22`, or a date and time like `2026-12-22T18:00`.
func MomentRead(written string) prelude.Option[Moment] {
	day := func(text string) prelude.Option[Day] {
		return prelude.Then(DayRead(text), func(day2 Day) prelude.Option[Day] {
			if dayExists(day2) {
				return prelude.Some(day2)
			}
			return prelude.Option[Day]{}
		})
	}
	value := prelude.Split(written, "T")
	if !(len(value) == 0) && len(value[1:]) == 0 {
		date := value[0]
		return prelude.MapOption(day(date), func(day2 Day) Moment { return Moment{Day: day2} })
	}
	if !(len(value) == 0) && !(len(value[1:]) == 0) && len(value[1:][1:]) == 0 {
		date := value[0]
		time := value[1:][0]
		return prelude.Then(day(date), func(day2 Day) prelude.Option[Moment] {
			return prelude.MapOption(minuteIn(time), func(minute int64) Moment {
				return Moment{Day: day2, Minute: prelude.Some[int64](minute)}
			})
		})
	}
	return prelude.Option[Moment]{}
}

// What's wrong with a `today` that `MomentRead` refuses.
func MomentFault(written string) string {
	return "today must be a date like \"2026-12-22\" or a date and time like \"2026-12-22T18:00\", but is \"" +
		written +
		"\""
}

// `2026-12-22T18:00`, or only the date.
func MomentText(m Moment) string {
	return DayText(m.Day) +
		prelude.MapOption(m.Minute, func(minute int64) string { return "T" + minuteText(minute) }).Or("")
}

// The local date and time at `Now`, in milliseconds since 1970. `Offset` is how many minutes the local time is ahead of UTC, so it's
// negative in America.
func MomentAt(now int64, offset int64) Moment {
	minutes := prelude.Div(now, 60000)
	var value int64 = 0
	if offset < 0 {
		value = 1
	}
	size := DigitsOf(prelude.DropText(value, strconv.FormatInt(offset, 10)))
	var there int64
	if offset < 0 {
		there = max(0, minutes-size)
	} else {
		there = minutes + size
	}
	return Moment{
		Day:    dayAfter(Day{Year: 1970, Month: 1, Day: 1}, prelude.Div(there, 1440)),
		Minute: prelude.Some[int64](prelude.Mod(there, 1440)),
	}
}

// What the model is told about the next two weeks if it has to note dates, because models are bad at counting days.
func ComingDays(day Day) string {
	days := prelude.Map(
		[]int64{
			0,
			1,
			2,
			3,
			4,
			5,
			6,
			7,
			8,
			9,
			10,
			11,
			12,
			13,
		},
		func(n int64) string { return DayShort(dayAfter(day, n)) },
	)
	return "today and the days after it, for your notes: " + strings.Join(days, ", ") +
		". Aloud, say them as people do."
}
