// Code generated from core/ by `lake exe render`. DO NOT EDIT.

// # Kinds: how the model writes a value
//
// Each kind has a hint for the model, checks what the model has written, and gives the text that is said for it.

package core

import (
	"slices"
	"strconv"
	"strings"

	"github.com/decorumhq/decorum/adapters/go/internal/prelude"
)

// The kind of value that a question accepts.
type Kind interface {
	isKind()
}

// Any text. This is the default.
type KindText struct{}

// A number, such as `1250.5`.
type KindNumber struct{}

// A whole number.
type KindInteger struct{}

type KindYesNo struct{}

// A yes or no with its own words for both, such as "it is faulty" and "it is not faulty".
type KindYesNoAs struct {
	Yes Phrase
	No  Phrase
}

// A code with this many digits. The value is a text, because it can start with a zero. It's said digit by digit.
type KindDigits struct {
	Count int64
}

// A calendar day, like `2027-01-14`. With a locale, it's always said the way it's done there.
type KindDate struct {
	Locale prelude.Option[string]
}

// A time of day in 24 hours, like `18:30`.
type KindTime struct {
	Locale prelude.Option[string]
}

// A phone number with its country code. `Home` is the country code of most users, like `+1`, for numbers without one.
type KindPhone struct {
	Home prelude.Option[string]
}

type KindEmail struct{}

// One of a few fixed values.
type KindOneOf struct {
	Values []string
}

// A kind whose code runs in the application.
type KindCustom struct {
	Hint string
}

func (KindText) isKind()    {}
func (KindNumber) isKind()  {}
func (KindInteger) isKind() {}
func (KindYesNo) isKind()   {}
func (KindYesNoAs) isKind() {}
func (KindDigits) isKind()  {}
func (KindDate) isKind()    {}
func (KindTime) isKind()    {}
func (KindPhone) isKind()   {}
func (KindEmail) isKind()   {}
func (KindOneOf) isKind()   {}
func (KindCustom) isKind()  {}

// What became of something that the model wrote.
type Read interface {
	isRead()
}

// `Data` is the value as JSON text, and `Text` is said for it.
type ReadValue struct {
	Data string
	Text string
}

// What's wrong, for the model.
type ReadProblem struct {
	Why string
}

// It doesn't fit, and the model is told the hint again.
type ReadUnfit struct{}

// The code of the application has to read it. See `ReadOfAnswer`.
type ReadOutside struct{}

func (ReadValue) isRead()   {}
func (ReadProblem) isRead() {}
func (ReadUnfit) isRead()   {}
func (ReadOutside) isRead() {}

func quotedValue(value string, text string) Read {
	return ReadValue{Data: prelude.Quote(value), Text: text}
}

// `Text` as often as `times` says.
func repeated(text string, n int64) string {
	if n == 0 {
		return ""
	}
	times := n - 1
	return text + repeated(text, times)
}

// Tells the model how to write the value.
func KindHint(kind Kind) string {
	if prelude.Is[KindText](kind) {
		return ""
	}
	if prelude.Is[KindNumber](kind) {
		return "a number in digits"
	}
	if prelude.Is[KindInteger](kind) {
		return "a whole number in digits"
	}
	if prelude.Is[KindYesNo](kind) {
		return "true or false"
	}
	if prelude.Is[KindYesNoAs](kind) {
		return "true or false"
	}
	if prelude.Is[KindDigits](kind) {
		count := kind.(KindDigits).Count
		return strconv.FormatInt(count, 10) + " digits, like " +
			prelude.TakeText(count, repeated("1234567890", prelude.Div(count, 10)+1))
	}
	if prelude.Is[KindDate](kind) {
		return "a day as YYYY-MM-DD"
	}
	if prelude.Is[KindTime](kind) {
		return "a time as HH:MM in 24 hours"
	}
	if prelude.Is[KindPhone](kind) && !kind.(KindPhone).Home.OK {
		return "a phone number with its country code, like +13125550100. If the country is clear, do not ask them for the code"
	}
	if prelude.Is[KindPhone](kind) && kind.(KindPhone).Home.OK {
		home := kind.(KindPhone).Home.Value
		return "a phone number in digits, only those that they have given. Without a country code it is one of " +
			home +
			", so do not ask them for that one"
	}
	if prelude.Is[KindEmail](kind) {
		return "an email address"
	}
	if prelude.Is[KindOneOf](kind) {
		values := kind.(KindOneOf).Values
		return "one of: " + strings.Join(values, ", ")
	}
	if prelude.Is[KindCustom](kind) {
		hint := kind.(KindCustom).Hint
		return hint
	}
	panic(prelude.Unreachable)
}

// The parts of a number that is written like `-1,250.50`, or `none`.
func numberParts(written string) prelude.Option[prelude.Pair[bool, prelude.Pair[[]string, string]]] {
	negative := prelude.TakeText(1, written) == "-"
	value := written
	if negative {
		value = prelude.DropText(1, written)
	}
	parts := prelude.Split(value, ".")
	if !(len(parts) == 0) && len(parts[1:]) == 0 {
		whole := parts[0]
		return prelude.Some(prelude.Pair[bool, prelude.Pair[[]string, string]]{
			First:  negative,
			Second: prelude.Pair[[]string, string]{First: prelude.Split(whole, ","), Second: "0"},
		})
	}
	if !(len(parts) == 0) && !(len(parts[1:]) == 0) && len(parts[1:][1:]) == 0 {
		whole := parts[0]
		part := parts[1:][0]
		return prelude.Some(prelude.Pair[bool, prelude.Pair[[]string, string]]{
			First:  negative,
			Second: prelude.Pair[[]string, string]{First: prelude.Split(whole, ","), Second: part},
		})
	}
	return prelude.Option[prelude.Pair[bool, prelude.Pair[[]string, string]]]{}
}

// Whether the commas are only between thousands.
func inThousands(groups []string) bool {
	if !(len(groups) == 0) {
		first := groups[0]
		rest := groups[1:]
		return len(rest) == 0 ||
			prelude.Length(first) <= 3 &&
				prelude.All(rest, func(group string) bool { return prelude.Length(group) == 3 })
	}
	return false
}

// Reads a number. `1,250.50` is fine, but `1,5` is refused, because the comma could mean two things.
func readNumber(written string) Read {
	value := numberParts(written)
	if !value.OK {
		return ReadUnfit{}
	}
	if value.OK {
		negative := value.Value.First
		groups := value.Value.Second.First
		part := value.Value.Second.Second
		if !prelude.All(groups, func(group string) bool { return onlyDigits(group) }) || !onlyDigits(part) {
			return ReadUnfit{}
		}
		if !inThousands(groups) {
			if int64(len(groups)) == 2 && !prelude.Has(written, ".") {
				return ReadProblem{
					Why: "the comma could mean two things, so write a point before decimals and nothing between thousands",
				}
			}
			return ReadUnfit{}
		}
		n := numeralOf(negative, strings.Join(groups, ""), part, 0, 0)
		if 15 < max(prelude.Length(n.Digits), n.Up) {
			return ReadProblem{Why: "it has more than 15 digits, which is too many for a number"}
		}
		return ReadValue{Data: numeralText(n), Text: numeralText(n)}
	}
	panic(prelude.Unreachable)
}

// Reads a whole number.
func readInteger(written string) Read {
	value := readNumber(written)
	switch it := value.(type) {
	case ReadValue:
		data := it.Data
		text := it.Text
		if prelude.Has(data, ".") || prelude.Has(data, "e") {
			return ReadProblem{Why: "it has to be a whole number, without decimals"}
		}
		return ReadValue{Data: data, Text: text}
	default:
		return value
	}
}

// Without the spaces and those characters that are only there to make it easier to read.
func withoutMarks(written string, marks string) string {
	return strings.Join(
		prelude.Filter(prelude.Chars(written), func(c string) bool {
			return !(prelude.Has(marks, c) || textIsBlank(prelude.CodeOf(c)))
		}),
		"",
	)
}

// Reads exactly `Count` digits, such as those of a PIN.
func readDigits(count int64, written string) Read {
	value := withoutMarks(written, "-")
	if !onlyDigits(value) {
		return ReadUnfit{}
	}
	if prelude.Length(value) != count {
		return ReadProblem{
			Why: "it has " + strconv.FormatInt(prelude.Length(value), 10) + " digits, not " +
				strconv.FormatInt(count, 10),
		}
	}
	return quotedValue(value, strings.Join(prelude.Chars(value), " "))
}

// Reads `true` or `false`. `Yes` and `No` are what's said for them.
func readYesNo(yes string, no string, written string) Read {
	word := prelude.Lower(written)
	if word == "true" {
		return ReadValue{Data: "true", Text: yes}
	}
	if word == "false" {
		return ReadValue{Data: "false", Text: no}
	}
	return ReadUnfit{}
}

// Reads one of `Values`. Capital and small letters are the same here.
func readOneOf(values []string, written string) Read {
	found := prelude.Find(
		values,
		func(value string) bool { return TextLower(TextStrip(value)) == TextLower(written) },
	)
	if found.OK {
		value := found.Value
		return quotedValue(value, value)
	}
	return ReadUnfit{}
}

// Reads `2027-01-14`, `Thu 2027-01-14` or `Thursday, 2027-01-14`.
func readDate(l Locale, written string) Read {
	size := prelude.Length(written)
	name := prelude.TakeText(max(0, size-10), written)
	value := prelude.DropText(max(0, size-10), written)
	named := prelude.Lower(name)
	letters := strings.Join(
		prelude.TakeWhile(
			prelude.Chars(named),
			func(c string) bool { return localeIsAsciiLetter(prelude.CodeOf(c)) },
		),
		"",
	)
	value2 := DayRead(value)
	if !value2.OK {
		return ReadUnfit{}
	}
	day := value2.Value
	if !(name == "" ||
		3 <= prelude.Length(letters) &&
			slices.Contains(
				[]string{
					" ",
					". ",
					", ",
					"., ",
				},
				prelude.DropText(prelude.Length(letters), named),
			)) {
		return ReadUnfit{}
	}
	if !dayExists(day) {
		return ReadProblem{Why: "there is no " + value + " in the calendar"}
	}
	right := dayWeekdayName(day)
	var value3 prelude.Option[string]
	if name == "" {
		value3 = prelude.Some(right)
	} else {
		value3 = prelude.Find(weekdays, func(w string) bool {
			return prelude.TakeText(prelude.Length(letters), prelude.Lower(w)) == letters
		})
	}
	if !value3.OK {
		return ReadUnfit{}
	}
	weekday := value3.Value
	if weekday == right {
		return quotedValue(value, LocaleDayText(l, day))
	}
	return ReadProblem{Why: value + " is a " + right + ", not a " + weekday}
}

// Reads a time of day such as `19:00` or `7:30`.
func readTime(l Locale, written string) Read {
	value := written
	if prelude.TakeText(1, prelude.DropText(1, written)) == ":" {
		value = "0" + written
	}
	value2 := minuteIn(value)
	if !value2.OK {
		return ReadUnfit{}
	}
	minute := value2.Value
	return quotedValue(value, strings.Join(
		prelude.Map(prelude.Chars(LocaleTimeText(l, minute)), func(c string) string {
			if textIsBlank(prelude.CodeOf(c)) {
				return " "
			}
			return c
		}),
		"",
	))
}

// The digits without the first one that is only dialed within the country. In Italy, it's a part of the number.
func withoutTrunk(home string, digits string) string {
	first := prelude.TakeText(1, digits)
	if home == "+1" {
		if first == "1" && prelude.Length(digits) == 11 {
			return prelude.DropText(1, digits)
		}
		return digits
	}
	if home != "+39" && first == "0" {
		return prelude.DropText(1, digits)
	}
	return digits
}

// `Home` is a country code like `+1`, or empty. `Quote` has the words of the user that the number was taken from.
func readPhone(home string, written string, quote string) Read {
	bare := withoutMarks(written, "().-")
	given := bare
	if prelude.TakeText(2, bare) == "00" {
		given = "+" + prelude.DropText(2, bare)
	}
	var value string
	if home == "" || !onlyDigits(given) {
		value = given
	} else {
		value = home + withoutTrunk(home, given)
	}
	size := prelude.Length(value)
	said := withoutTrunk(home, strings.Join(
		prelude.Filter(prelude.Chars(quote), func(c string) bool { return isDigit(prelude.CodeOf(c)) }),
		"",
	))
	ends := prelude.Length(said) <= size && prelude.DropText(max(0, size-prelude.Length(said)), value) == said
	var added int64 = 0
	if 7 <= prelude.Length(said) && ends {
		added = max(0, max(0, size-1)-prelude.Length(said))
	}
	isNumber := prelude.TakeText(1, value) == "+" && onlyDigits(prelude.DropText(1, value))
	var value2 int64
	if home == "" {
		value2 = 3
	} else {
		value2 = max(0, prelude.Length(home)-1)
	}
	if value2 < added {
		return ReadProblem{
			Why: "they have only said " + said +
				", so ask them for the rest, like the area code. Add no digit that they have not said",
		}
	}
	if !isNumber {
		return ReadUnfit{}
	}
	if prelude.TakeText(2, value) == "+1" && size != 12 {
		value3 := ""
		if size == 9 {
			value3 = ". The area code is missing, so ask them for it"
		}
		return ReadProblem{
			Why: "it has " + strconv.FormatInt(max(0, size-2), 10) + " digits, not 10" + value3,
		}
	}
	if size < 9 || 16 < size {
		return ReadProblem{
			Why: "it has " + strconv.FormatInt(max(0, size-1), 10) +
				" digits, and with its country code a phone number has 8 to 15",
		}
	}
	if prelude.TakeText(2, value) == "+0" {
		return ReadUnfit{}
	}
	national := prelude.DropText(2, value)
	text := value
	if prelude.TakeText(2, value) == "+1" {
		text = prelude.TakeText(3, national) + "-" + prelude.TakeText(3, prelude.DropText(3, national)) + "-" +
			prelude.DropText(6, national)
	}
	return quotedValue(value, text)
}

// One `@` with something in front, and at least two parts with points between them behind it.
func readEmail(written string) Read {
	value := prelude.Split(written, "@")
	if !(len(value) == 0) && !(len(value[1:]) == 0) && len(value[1:][1:]) == 0 {
		name := value[0]
		host := value[1:][0]
		parts := prelude.Split(host, ".")
		if prelude.Length(written) <= 254 && !(name == "") &&
			!slices.ContainsFunc(TextCodes(written), func(c int64) bool { return textIsBlank(c) }) &&
			1 < int64(len(parts)) &&
			prelude.All(parts, func(part string) bool { return !(part == "") }) {
			return quotedValue(written, written)
		}
		return ReadUnfit{}
	}
	return ReadUnfit{}
}

// Turns what the model wrote into a value and the text for it. `Language` is the one that the user speaks, or empty if the agent has none. `Quote` has the user's
// words that the model took the value from, as `TextPlain` gives them.
func KindRead(kind Kind, language string, written string, quote string) Read {
	value := TextStrip(written)
	locale := func(own prelude.Option[string]) Locale {
		value2 := language
		if language == "" {
			value2 = "en-US"
		}
		return LocaleOf(own.Or(value2))
	}
	switch it := kind.(type) {
	case KindText:
		if value == "" {
			return ReadUnfit{}
		}
		return quotedValue(value, value)
	case KindNumber:
		return readNumber(value)
	case KindInteger:
		return readInteger(value)
	case KindYesNo:
		return readYesNo("yes", "no", value)
	case KindYesNoAs:
		yes := it.Yes
		no := it.No
		return readYesNo(PhraseTextIn(yes, language), PhraseTextIn(no, language), value)
	case KindDigits:
		count := it.Count
		return readDigits(count, value)
	case KindDate:
		own := it.Locale
		return readDate(locale(own), value)
	case KindTime:
		own := it.Locale
		return readTime(locale(own), value)
	case KindPhone:
		home := it.Home
		return readPhone(home.Or(""), value, quote)
	case KindEmail:
		return readEmail(value)
	case KindOneOf:
		values := it.Values
		return readOneOf(values, value)
	case KindCustom:
		return ReadOutside{}
	default:
		panic(prelude.Unreachable)
	}
}

// What the code of a custom kind has answered: `{ "value": …, "text": "…" }`, `{ "problem": "…" }`, or `null` if it doesn't fit. Anything else counts as `null`.
func ReadOfAnswer(answer JSON) Read {
	value := JSONGet(answer, "problem")
	value2 := JSONGet(answer, "value")
	value3 := prelude.Then(JSONGet(answer, "text"), JSONAsText)
	if value.OK && prelude.Is[JSONStr](value.Value) {
		why := value.Value.(JSONStr).Text
		return ReadProblem{Why: why}
	}
	if value2.OK && value3.OK {
		found := value2.Value
		text := value3.Value
		return ReadValue{Data: JSONText(found), Text: text}
	}
	return ReadUnfit{}
}

// What the value of a kind looks like, in a message to the author of an agent.
func KindForm(kind Kind) string {
	switch it := kind.(type) {
	case KindText:
		return "text"
	case KindNumber:
		return "a number"
	case KindInteger:
		return "a whole number"
	case KindYesNo, KindYesNoAs:
		return "true or false"
	case KindDate:
		return "a day like 2026-12-26"
	case KindTime:
		return "a time like 18:30"
	case KindPhone:
		return "a phone number like +13125550100"
	case KindEmail:
		return "an email address"
	case KindOneOf:
		values := it.Values
		return TextEither(prelude.Map(values, func(value string) string { return prelude.Quote(value) }))
	default:
		return KindHint(kind)
	}
}

// Whether a fact of this kind can have exactly this value. The values of custom kinds aren't checked.
func KindAccepts(kind Kind, value JSON) bool {
	if prelude.Is[KindCustom](kind) {
		return true
	}
	if prelude.Is[KindYesNo](kind) && prelude.Is[JSONBool](value) {
		return true
	}
	if prelude.Is[KindYesNoAs](kind) && prelude.Is[JSONBool](value) {
		return true
	}
	if prelude.Is[KindNumber](kind) && prelude.Is[JSONNum](value) {
		return true
	}
	if prelude.Is[KindInteger](kind) && prelude.Is[JSONNum](value) {
		return JSONAsInt(value).OK
	}
	if prelude.Is[KindYesNo](kind) {
		return false
	}
	if prelude.Is[KindYesNoAs](kind) {
		return false
	}
	if prelude.Is[KindNumber](kind) {
		return false
	}
	if prelude.Is[KindInteger](kind) {
		return false
	}
	if prelude.Is[KindOneOf](kind) && prelude.Is[JSONStr](value) {
		values := kind.(KindOneOf).Values
		written := value.(JSONStr).Text
		return slices.Contains(values, written)
	}
	if prelude.Is[JSONStr](value) {
		written := value.(JSONStr).Text
		value2 := KindRead(kind, "", written, "")
		switch it := value2.(type) {
		case ReadValue:
			data := it.Data
			return data == JSONText(value)
		default:
			return false
		}
	}
	return false
}

// The locale of a date or a time that is always said the same way.
func KindLocale(kind Kind) prelude.Option[string] {
	switch it := kind.(type) {
	case KindDate:
		locale := it.Locale
		return locale
	case KindTime:
		locale := it.Locale
		return locale
	default:
		return prelude.Option[string]{}
	}
}

// What's wrong with a kind, or `none`.
func KindFault(kind Kind) prelude.Option[string] {
	if prelude.Is[KindPhone](kind) && kind.(KindPhone).Home.OK {
		home := kind.(KindPhone).Home.Value
		digits := prelude.DropText(1, home)
		if prelude.TakeText(1, home) == "+" && onlyDigits(digits) && prelude.Length(digits) <= 3 &&
			prelude.TakeText(1, digits) != "0" {
			return prelude.Option[string]{}
		}
		return prelude.Some("a country code looks like \"+1\" or \"+44\", but this one is \"" + home + "\"")
	}
	return prelude.Then(KindLocale(kind), func(locale string) prelude.Option[string] {
		if LocaleIsKnown(locale) {
			return prelude.Option[string]{}
		}
		return prelude.Some("there's no locale " + prelude.Quote(locale) + ". Write it like de-DE")
	})
}

// Reads a kind the way it's written in an agent: `"date"`, `{ "digits": 6 }`, `{ "oneOf": ["garden", "bar"] }`.
func KindOfJSON(json JSON) prelude.Option[Kind] {
	if prelude.Is[JSONStr](json) && json.(JSONStr).Text == "text" {
		return prelude.Some[Kind](KindText{})
	}
	if prelude.Is[JSONStr](json) && json.(JSONStr).Text == "number" {
		return prelude.Some[Kind](KindNumber{})
	}
	if prelude.Is[JSONStr](json) && json.(JSONStr).Text == "integer" {
		return prelude.Some[Kind](KindInteger{})
	}
	if prelude.Is[JSONStr](json) && json.(JSONStr).Text == "yesNo" {
		return prelude.Some[Kind](KindYesNo{})
	}
	if prelude.Is[JSONStr](json) && json.(JSONStr).Text == "date" {
		return prelude.Some[Kind](KindDate{})
	}
	if prelude.Is[JSONStr](json) && json.(JSONStr).Text == "time" {
		return prelude.Some[Kind](KindTime{})
	}
	if prelude.Is[JSONStr](json) && json.(JSONStr).Text == "phone" {
		return prelude.Some[Kind](KindPhone{})
	}
	if prelude.Is[JSONStr](json) && json.(JSONStr).Text == "email" {
		return prelude.Some[Kind](KindEmail{})
	}
	if prelude.Is[JSONObj](json) && !(len(json.(JSONObj).Fields) == 0) &&
		json.(JSONObj).Fields[0].First == "digits" &&
		prelude.Is[JSONNum](json.(JSONObj).Fields[0].Second) &&
		len(json.(JSONObj).Fields[1:]) == 0 {
		count := json.(JSONObj).Fields[0].Second.(JSONNum).Text
		if onlyDigits(count) && prelude.Length(count) <= 3 && count != "0" {
			return prelude.Some[Kind](KindDigits{Count: DigitsOf(count)})
		}
		return prelude.Option[Kind]{}
	}
	if prelude.Is[JSONObj](json) && !(len(json.(JSONObj).Fields) == 0) &&
		json.(JSONObj).Fields[0].First == "date" &&
		prelude.Is[JSONStr](json.(JSONObj).Fields[0].Second) &&
		len(json.(JSONObj).Fields[1:]) == 0 {
		locale := json.(JSONObj).Fields[0].Second.(JSONStr).Text
		return prelude.Some[Kind](KindDate{Locale: prelude.Some(locale)})
	}
	if prelude.Is[JSONObj](json) && !(len(json.(JSONObj).Fields) == 0) &&
		json.(JSONObj).Fields[0].First == "time" &&
		prelude.Is[JSONStr](json.(JSONObj).Fields[0].Second) &&
		len(json.(JSONObj).Fields[1:]) == 0 {
		locale := json.(JSONObj).Fields[0].Second.(JSONStr).Text
		return prelude.Some[Kind](KindTime{Locale: prelude.Some(locale)})
	}
	if prelude.Is[JSONObj](json) && !(len(json.(JSONObj).Fields) == 0) &&
		json.(JSONObj).Fields[0].First == "phone" &&
		prelude.Is[JSONStr](json.(JSONObj).Fields[0].Second) &&
		len(json.(JSONObj).Fields[1:]) == 0 {
		home := json.(JSONObj).Fields[0].Second.(JSONStr).Text
		return prelude.Some[Kind](KindPhone{Home: prelude.Some(home)})
	}
	if prelude.Is[JSONObj](json) && !(len(json.(JSONObj).Fields) == 0) &&
		json.(JSONObj).Fields[0].First == "yesNo" &&
		prelude.Is[JSONList](json.(JSONObj).Fields[0].Second) &&
		!(len(json.(JSONObj).Fields[0].Second.(JSONList).Items) == 0) &&
		!(len(json.(JSONObj).Fields[0].Second.(JSONList).Items[1:]) == 0) &&
		len(json.(JSONObj).Fields[0].Second.(JSONList).Items[1:][1:]) == 0 &&
		len(json.(JSONObj).Fields[1:]) == 0 {
		yes := json.(JSONObj).Fields[0].Second.(JSONList).Items[0]
		no := json.(JSONObj).Fields[0].Second.(JSONList).Items[1:][0]
		return prelude.Then(PhraseOfJSON(yes), func(yes2 Phrase) prelude.Option[Kind] {
			return prelude.MapOption(PhraseOfJSON(no), func(no2 Phrase) Kind { return KindYesNoAs{Yes: yes2, No: no2} })
		})
	}
	if prelude.Is[JSONObj](json) && !(len(json.(JSONObj).Fields) == 0) &&
		json.(JSONObj).Fields[0].First == "oneOf" &&
		prelude.Is[JSONList](json.(JSONObj).Fields[0].Second) &&
		len(json.(JSONObj).Fields[1:]) == 0 {
		values := json.(JSONObj).Fields[0].Second.(JSONList).Items
		texts := prelude.FilterMap(values, JSONAsText)
		if int64(len(texts)) == int64(len(values)) {
			return prelude.Some[Kind](KindOneOf{Values: texts})
		}
		return prelude.Option[Kind]{}
	}
	if prelude.Is[JSONObj](json) && !(len(json.(JSONObj).Fields) == 0) &&
		json.(JSONObj).Fields[0].First == "custom" &&
		prelude.Is[JSONStr](json.(JSONObj).Fields[0].Second) &&
		len(json.(JSONObj).Fields[1:]) == 0 {
		hint := json.(JSONObj).Fields[0].Second.(JSONStr).Text
		return prelude.Some[Kind](KindCustom{Hint: hint})
	}
	return prelude.Option[Kind]{}
}

// The same, the other way round.
func KindJSON(kind Kind) JSON {
	switch it := kind.(type) {
	case KindText:
		return JSONStr{Text: "text"}
	case KindNumber:
		return JSONStr{Text: "number"}
	case KindInteger:
		return JSONStr{Text: "integer"}
	case KindYesNo:
		return JSONStr{Text: "yesNo"}
	case KindYesNoAs:
		yes := it.Yes
		no := it.No
		return JSONObj{
			Fields: []prelude.Pair[string, JSON]{
				{
					First:  "yesNo",
					Second: JSONList{Items: []JSON{PhraseJSON(yes), PhraseJSON(no)}},
				},
			},
		}
	case KindDigits:
		count := it.Count
		return JSONObj{
			Fields: []prelude.Pair[string, JSON]{
				{
					First:  "digits",
					Second: JSONNum{Text: strconv.FormatInt(count, 10)},
				},
			},
		}
	case KindDate:
		locale := it.Locale
		return kindJsonWith("date", locale)
	case KindTime:
		locale := it.Locale
		return kindJsonWith("time", locale)
	case KindPhone:
		home := it.Home
		return kindJsonWith("phone", home)
	case KindEmail:
		return JSONStr{Text: "email"}
	case KindOneOf:
		values := it.Values
		return JSONObj{
			Fields: []prelude.Pair[string, JSON]{
				{
					First: "oneOf",
					Second: JSONList{
						Items: prelude.Map(values, func(value string) JSON { return JSONStr{Text: value} }),
					},
				},
			},
		}
	case KindCustom:
		hint := it.Hint
		return JSONObj{
			Fields: []prelude.Pair[string, JSON]{
				{First: "custom", Second: JSONStr{Text: hint}},
			},
		}
	default:
		panic(prelude.Unreachable)
	}
}

func kindJsonWith(name string, more prelude.Option[string]) JSON {
	return prelude.MapOption(more, func(x string) JSON {
		return JSONObj{
			Fields: []prelude.Pair[string, JSON]{
				{First: name, Second: JSONStr{Text: x}},
			},
		}
	}).Or(JSONStr{Text: name})
}
