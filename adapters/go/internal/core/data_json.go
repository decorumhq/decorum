// Code generated from core/ by `lake exe render`. DO NOT EDIT.

// # JSON
//
// Agents, notes from the model, and values of the application are JSON. It's read and written here, so that every language gets the same
// values and the same messages for mistakes.
//
// Objects keep the order of the author. Numbers keep all their digits. A name that occurs twice in an object is kept twice, and
// `Json.get` finds the last one, as in JavaScript. What can't be read is an error, and nothing is left out.

package core

import (
	"slices"
	"strconv"
	"strings"

	"github.com/decorumhq/decorum/adapters/go/internal/prelude"
)

// A JSON value.
type JSON interface {
	isJSON()
}

type JSONNull struct{}

type JSONBool struct {
	Value bool
}

// The number as JavaScript writes it. See `Numeral`.
type JSONNum struct {
	Text string
}

type JSONStr struct {
	Text string
}

type JSONList struct {
	Items []JSON
}

type JSONObj struct {
	Fields []prelude.Pair[string, JSON]
}

func (JSONNull) isJSON() {}
func (JSONBool) isJSON() {}
func (JSONNum) isJSON()  {}
func (JSONStr) isJSON()  {}
func (JSONList) isJSON() {}
func (JSONObj) isJSON()  {}

// The JSON text, without spaces, as `JSON.stringify` writes it.
func JSONText(json JSON) string {
	switch it := json.(type) {
	case JSONNull:
		return "null"
	case JSONBool:
		value := it.Value
		if value {
			return "true"
		}
		return "false"
	case JSONNum:
		text := it.Text
		return text
	case JSONStr:
		text := it.Text
		return prelude.Quote(text)
	case JSONList:
		items := it.Items
		return "[" + strings.Join(prelude.Map(items, func(item JSON) string { return JSONText(item) }), ",") + "]"
	case JSONObj:
		fields := it.Fields
		return "{" +
			strings.Join(
				prelude.Map(fields, func(field prelude.Pair[string, JSON]) string {
					return prelude.Quote(field.First) + ":" + JSONText(field.Second)
				}),
				",",
			) +
			"}"
	default:
		panic(prelude.Unreachable)
	}
}

// A JSON text that is the same for every order of the fields, for hashes and to compare values.
func JSONSorted(json JSON) string {
	switch it := json.(type) {
	case JSONList:
		items := it.Items
		return "[" + strings.Join(prelude.Map(items, func(item JSON) string { return JSONSorted(item) }), ",") +
			"]"
	case JSONObj:
		fields := it.Fields
		return "{" +
			strings.Join(
				slices.Sorted(slices.Values(prelude.Map(fields, func(field prelude.Pair[string, JSON]) string {
					return prelude.Quote(field.First) + ":" + JSONSorted(field.Second)
				}))),
				",",
			) +
			"}"
	default:
		return JSONText(json)
	}
}

// Whether two values are the same. The order of the fields makes no difference.
func JSONSame(a JSON, b JSON) bool {
	return JSONSorted(a) == JSONSorted(b)
}

// The fields of an object, or none for anything else.
func JSONFields(json JSON) []prelude.Pair[string, JSON] {
	switch it := json.(type) {
	case JSONObj:
		fields := it.Fields
		return fields
	default:
		return []prelude.Pair[string, JSON]{}
	}
}

// The field with this name. If there are several, it's the last one.
func JSONGet(json JSON, name string) prelude.Option[JSON] {
	return prelude.MapOption(
		prelude.Find(
			prelude.Reverse(JSONFields(json)),
			func(field prelude.Pair[string, JSON]) bool { return field.First == name },
		),
		func(field prelude.Pair[string, JSON]) JSON { return field.Second },
	)
}

// The items of a list, or none for anything else.
func JSONItems(json JSON) []JSON {
	switch it := json.(type) {
	case JSONList:
		items := it.Items
		return items
	default:
		return []JSON{}
	}
}

// Whether it's a list.
func JSONIsList(json JSON) bool {
	return prelude.Is[JSONList](json)
}

// Whether it's an object.
func JSONIsObject(json JSON) bool {
	return prelude.Is[JSONObj](json)
}

// The text, or `none` for anything else.
func JSONAsText(json JSON) prelude.Option[string] {
	switch it := json.(type) {
	case JSONStr:
		text := it.Text
		return prelude.Some(text)
	default:
		return prelude.Option[string]{}
	}
}

// `true` or `false`, or `none` for anything else.
func JSONAsBool(json JSON) prelude.Option[bool] {
	switch it := json.(type) {
	case JSONBool:
		value := it.Value
		return prelude.Some(value)
	default:
		return prelude.Option[bool]{}
	}
}

// A number in ten-thousandths, rounded, or `none` if it isn't a number or too large to be compared exactly.
func JSONFixed(json JSON) prelude.Option[int64] {
	switch it := json.(type) {
	case JSONNum:
		text := it.Text
		return prelude.Then(numeralRead(text), numeralFixed)
	default:
		return prelude.Option[int64]{}
	}
}

// A whole number, or `none` for anything else.
func JSONAsInt(json JSON) prelude.Option[int64] {
	switch it := json.(type) {
	case JSONNum:
		text := it.Text
		digits := text
		if prelude.TakeText(1, text) == "-" {
			digits = prelude.DropText(1, text)
		}
		if onlyDigits(digits) && prelude.Length(digits) <= 16 && DigitsOf(digits) <= largest {
			var value int64
			if digits == text {
				value = DigitsOf(digits)
			} else {
				value = -DigitsOf(digits)
			}
			return prelude.Some[int64](value)
		}
		return prelude.Option[int64]{}
	default:
		return prelude.Option[int64]{}
	}
}

// A number from a JSON text the way it's kept in `JSONNum`. The adapters read some JSON by themselves, and use this for the numbers there.
func JSONNumber(written string) string {
	return prelude.MapOption(numeralRead(written), numeralText).Or(written)
}

// A whole number as JSON.
func JSONOfInt(value int64) JSON {
	return JSONNum{Text: strconv.FormatInt(value, 10)}
}

// A name that occurs twice in the same object, here or further inside.
func JSONTwice(json JSON) prelude.Option[string] {
	switch it := json.(type) {
	case JSONList:
		items := it.Items
		return prelude.First(prelude.FilterMap(items, func(item JSON) prelude.Option[string] { return JSONTwice(item) }))
	case JSONObj:
		fields := it.Fields
		names := slices.Sorted(slices.Values(prelude.Map(fields, func(field prelude.Pair[string, JSON]) string { return field.First })))
		found := prelude.Fold(
			names,
			func(x prelude.Pair[prelude.Option[string], prelude.Option[string]], name string) prelude.Pair[prelude.Option[string], prelude.Option[string]] {
				before := x.First
				found2 := x.Second
				value := found2
				if before == prelude.Some(name) {
					value = prelude.Some(name)
				}
				return prelude.Pair[prelude.Option[string], prelude.Option[string]]{
					First:  prelude.Some(name),
					Second: value,
				}
			},
			prelude.Pair[prelude.Option[string], prelude.Option[string]]{
				First:  prelude.Option[string]{},
				Second: prelude.Option[string]{},
			},
		)
		return found.Second.OrElse(prelude.First(prelude.FilterMap(
			fields,
			func(field prelude.Pair[string, JSON]) prelude.Option[string] { return JSONTwice(field.Second) },
		)))
	default:
		return prelude.Option[string]{}
	}
}

// What was read, or why the text isn't JSON.
type JSONReading interface {
	isJSONReading()
}

type JSONReadingValue struct {
	JSON JSON
}

type JSONReadingWrong struct {
	Why string
}

func (JSONReadingValue) isJSONReading() {}
func (JSONReadingWrong) isJSONReading() {}

// How deep lists and objects can be inside each other. The stack of some languages is small.
var jsonDeepest int64 = 100

// How many code points a text can have.
var jsonLongest int64 = 10000000

// What has to come next.
type JSONExpects string

const (
	JSONExpectsValue      JSONExpects = "value"
	JSONExpectsValueOrEnd JSONExpects = "valueOrEnd"
	JSONExpectsName       JSONExpects = "name"
	JSONExpectsNameOrEnd  JSONExpects = "nameOrEnd"
	JSONExpectsColon      JSONExpects = "colon"
	JSONExpectsCommaOrEnd JSONExpects = "commaOrEnd"
	// Behind the end only spaces can come.
	JSONExpectsNothing JSONExpects = "nothing"
)

// A list or an object that is still open. The items of a list have an empty name. They're collected in blocks, like the pieces of a
// `TextGrowing`.
type JSONFrame struct {
	IsList bool
	Full   [][][]prelude.Pair[string, JSON]
	Blocks [][]prelude.Pair[string, JSON]
	Recent []prelude.Pair[string, JSON]
	// The name of the field that comes next.
	Name string
}

// NewJSONFrame returns a value with the defaults of the core for all other fields.
func NewJSONFrame(isList bool) JSONFrame {
	return JSONFrame{IsList: isList}
}

func JSONFrameAdd(f JSONFrame, json JSON) JSONFrame {
	if int64(len(f.Recent)) < 64 {
		next := f
		next.Recent = slices.Concat(f.Recent, []prelude.Pair[string, JSON]{
			{First: f.Name, Second: json},
		})
		return next
	}
	if int64(len(f.Blocks)) < 64 {
		next := f
		next.Blocks = slices.Concat(f.Blocks, [][]prelude.Pair[string, JSON]{f.Recent})
		next.Recent = []prelude.Pair[string, JSON]{
			{First: f.Name, Second: json},
		}
		return next
	}
	next := f
	next.Full = slices.Concat(f.Full, [][][]prelude.Pair[string, JSON]{f.Blocks})
	next.Blocks = [][]prelude.Pair[string, JSON]{f.Recent}
	next.Recent = []prelude.Pair[string, JSON]{
		{First: f.Name, Second: json},
	}
	return next
}

func JSONFrameFields(f JSONFrame) []prelude.Pair[string, JSON] {
	return slices.Concat(
		prelude.FlatMap(
			slices.Concat(
				prelude.FlatMap(
					f.Full,
					func(blocks [][]prelude.Pair[string, JSON]) [][]prelude.Pair[string, JSON] { return blocks },
				),
				f.Blocks,
			),
			func(block []prelude.Pair[string, JSON]) []prelude.Pair[string, JSON] { return block },
		),
		f.Recent,
	)
}

// A JSON text that is read token by token.
type JSONReader struct {
	Expects JSONExpects
	// The lists and objects around this place, the innermost first.
	Frames []JSONFrame
	Result JSON
	// The first mistake.
	Wrong string
}

// NewJSONReader returns a value with the defaults of the core for all other fields.
func NewJSONReader() JSONReader {
	return JSONReader{Expects: JSONExpectsValue, Result: JSONNull{}}
}

func jsonReaderStop(r JSONReader, why string) JSONReader {
	next := r
	next.Wrong = why
	return next
}

// Takes a value that is complete.
func jsonReaderTake(r JSONReader, json JSON) JSONReader {
	if len(r.Frames) == 0 {
		next := r
		next.Expects = JSONExpectsNothing
		next.Result = json
		return next
	}
	frame := r.Frames[0]
	outer := r.Frames[1:]
	next := r
	next.Expects = JSONExpectsCommaOrEnd
	next.Frames = slices.Concat([]JSONFrame{JSONFrameAdd(frame, json)}, outer)
	return next
}

// Whether a value can come next.
func jsonReaderWants(r JSONReader) bool {
	return r.Expects == JSONExpectsValue || r.Expects == JSONExpectsValueOrEnd
}

// Opens a list or an object.
func jsonReaderEnter(r JSONReader, isList bool) JSONReader {
	if jsonDeepest <= int64(len(r.Frames)) {
		return jsonReaderStop(
			r,
			"it has more than "+strconv.FormatInt(jsonDeepest, 10)+" lists and objects inside each other",
		)
	}
	expects := JSONExpectsNameOrEnd
	if isList {
		expects = JSONExpectsValueOrEnd
	}
	next := r
	next.Expects = expects
	next.Frames = slices.Concat([]JSONFrame{{IsList: isList}}, r.Frames)
	return next
}

// The value that a word stands for.
func jsonWord(text string) prelude.Option[JSON] {
	if text == "true" {
		return prelude.Some[JSON](JSONBool{Value: true})
	}
	if text == "false" {
		return prelude.Some[JSON](JSONBool{})
	}
	if text == "null" {
		return prelude.Some[JSON](JSONNull{})
	}
	return prelude.MapOption(numeralRead(text), func(n Numeral) JSON { return JSONNum{Text: numeralText(n)} })
}

// A token in an error message, with its first 40 code points.
func jsonShown(token string) string {
	return prelude.Quote(prelude.TakeText(40, token))
}

func jsonMisplaced(token string) string {
	return "there's a " + jsonShown(token) + " where it can't be"
}

// The number that four hexadecimal digits stand for, or `none`.
func jsonHex(digits string) prelude.Option[int64] {
	if prelude.Length(digits) != 4 {
		return prelude.Option[int64]{}
	}
	return prelude.Fold(
		TextCodes(digits),
		func(n prelude.Option[int64], c int64) prelude.Option[int64] {
			return prelude.Then(n, func(n2 int64) prelude.Option[int64] {
				if isDigit(c) {
					return prelude.Some[int64](n2*16 + max(0, c-48))
				}
				if 65 <= c && c <= 70 {
					return prelude.Some[int64](n2*16 + max(0, c-55))
				}
				if 97 <= c && c <= 102 {
					return prelude.Some[int64](n2*16 + max(0, c-87))
				}
				return prelude.Option[int64]{}
			})
		},
		prelude.Some[int64](0),
	)
}

// A text with backslashes that is read piece by piece.
type JSONSpelled struct {
	Text TextGrowing
	// Whether the last piece was a backslash that belongs to the next one.
	Open bool
	// The first half of a character that is written as two, such as `\ud83d\ude00`. 0 if there's none.
	Half  int64
	Wrong string
}

// NewJSONSpelled returns a value with the defaults of the core for all other fields.
func NewJSONSpelled() JSONSpelled {
	return JSONSpelled{Text: TextGrowing{}}
}

// Adds what a piece stands for. Half a character on its own becomes U+FFFD.
func jsonSpelledWrite(s JSONSpelled, piece string) JSONSpelled {
	var piece2 string
	if s.Half == 0 {
		piece2 = piece
	} else {
		piece2 = "�" + piece
	}
	next := s
	next.Text = textGrowingAdd(s.Text, piece2)
	next.Open = false
	next.Half = 0
	return next
}

// Reads the piece behind a backslash. Only its start belongs to the backslash.
func jsonSpelledEscape(s JSONSpelled, piece string) JSONSpelled {
	simple := func(c string) JSONSpelled { return jsonSpelledWrite(s, c+prelude.DropText(1, piece)) }
	value := prelude.TakeText(1, piece)
	if value == "\"" {
		return simple("\"")
	}
	if value == "\\" {
		return simple("\\")
	}
	if value == "/" {
		return simple("/")
	}
	if value == "n" {
		return simple("\n")
	}
	if value == "r" {
		return simple(prelude.CharOf(13))
	}
	if value == "t" {
		return simple(prelude.CharOf(9))
	}
	if value == "b" {
		return simple(prelude.CharOf(8))
	}
	if value == "f" {
		return simple(prelude.CharOf(12))
	}
	if value == "u" {
		rest := prelude.DropText(5, piece)
		value2 := jsonHex(prelude.TakeText(4, prelude.DropText(1, piece)))
		if !value2.OK {
			next := s
			next.Wrong = "a \\u in a text needs four hexadecimal digits behind it"
			return next
		}
		n := value2.Value
		if 55296 <= n && n < 56320 {
			var s2 JSONSpelled
			if s.Half == 0 {
				s2 = s
			} else {
				s2 = jsonSpelledWrite(s, "")
			}
			if rest == "" {
				next := s2
				next.Open = false
				next.Half = n
				return next
			}
			return jsonSpelledWrite(s2, "�"+rest)
		}
		if 56320 <= n && n < 57344 {
			if s.Half == 0 {
				return jsonSpelledWrite(s, "�"+rest)
			}
			next := s
			next.Half = 0
			return jsonSpelledWrite(next, prelude.CharOf(65536+max(0, s.Half-55296)*1024+
				max(0, n-56320))+
				rest)
		}
		return jsonSpelledWrite(s, prelude.CharOf(n)+rest)
	}
	next := s
	next.Wrong = "a text has a backslash before " + jsonShown(value) + ", which has no meaning"
	return next
}

// Reads the next piece.
func jsonSpelledNext(s JSONSpelled, piece string) JSONSpelled {
	if !(s.Wrong == "") {
		return s
	}
	if s.Open {
		return jsonSpelledEscape(s, piece)
	}
	if piece == "\\" {
		next := s
		next.Open = true
		return next
	}
	return jsonSpelledWrite(s, piece)
}

// What a token that starts with a quote stands for, and what's wrong with it. One of them is empty.
func jsonSpelled(token string) prelude.Pair[string, string] {
	size := prelude.Length(token)
	inner := prelude.TakeText(max(0, size-2), prelude.DropText(1, token))
	open := "a text doesn't end, or it has a line break or another control character in it. Write that like \\n"
	if size < 2 || prelude.DropText(max(0, size-1), token) != "\"" {
		return prelude.Pair[string, string]{First: "", Second: open}
	}
	if !prelude.Has(inner, "\\") {
		return prelude.Pair[string, string]{First: inner, Second: ""}
	}
	s := prelude.Fold(prelude.Pieces(inner, "\\"), jsonSpelledNext, JSONSpelled{Text: TextGrowing{}})
	if !(s.Wrong == "") {
		return prelude.Pair[string, string]{First: "", Second: s.Wrong}
	}
	if s.Open {
		return prelude.Pair[string, string]{First: "", Second: open}
	}
	var value JSONSpelled
	if s.Half == 0 {
		value = s
	} else {
		value = jsonSpelledWrite(s, "")
	}
	return prelude.Pair[string, string]{First: textGrowingText(value.Text), Second: ""}
}

// Takes a text that is complete, which can be the name of a field.
func jsonReaderSpell(r JSONReader, text string) JSONReader {
	if jsonReaderWants(r) {
		return jsonReaderTake(r, JSONStr{Text: text})
	}
	if !(len(r.Frames) == 0) {
		frame := r.Frames[0]
		outer := r.Frames[1:]
		if r.Expects == JSONExpectsName || r.Expects == JSONExpectsNameOrEnd {
			next := frame
			next.Name = text
			next2 := r
			next2.Expects = JSONExpectsColon
			next2.Frames = slices.Concat([]JSONFrame{next}, outer)
			return next2
		}
		return jsonReaderStop(r, "there's a text where it can't be")
	}
	return jsonReaderStop(r, "there's a text where it can't be")
}

// The end of the innermost list or object. `Before` is what else could have come.
func jsonReaderLeave(r JSONReader, isList bool, before JSONExpects, token string) JSONReader {
	if !(len(r.Frames) == 0) {
		frame := r.Frames[0]
		outer := r.Frames[1:]
		if frame.IsList == isList && (r.Expects == before || r.Expects == JSONExpectsCommaOrEnd) {
			next := r
			next.Frames = outer
			var json JSON
			if isList {
				json = JSONList{
					Items: prelude.Map(
						JSONFrameFields(frame),
						func(field prelude.Pair[string, JSON]) JSON { return field.Second },
					),
				}
			} else {
				json = JSONObj{Fields: JSONFrameFields(frame)}
			}
			return jsonReaderTake(next, json)
		}
		return jsonReaderStop(r, jsonMisplaced(token))
	}
	return jsonReaderStop(r, jsonMisplaced(token))
}

// Takes a value that `Token` stands for, if one can come here.
func jsonReaderValue(r JSONReader, json JSON, token string) JSONReader {
	if jsonReaderWants(r) {
		return jsonReaderTake(r, json)
	}
	return jsonReaderStop(r, jsonMisplaced(token))
}

// Reads the next token.
func jsonReaderNext(r JSONReader, token string) JSONReader {
	if !(r.Wrong == "") {
		return r
	}
	if token == ":" {
		if r.Expects == JSONExpectsColon {
			next := r
			next.Expects = JSONExpectsValue
			return next
		}
		return jsonReaderStop(r, jsonMisplaced(token))
	}
	if token == "," {
		if r.Expects == JSONExpectsCommaOrEnd {
			expects := JSONExpectsName
			if prelude.MapOption(prelude.First(r.Frames), func(f JSONFrame) bool { return f.IsList }).Or(false) {
				expects = JSONExpectsValue
			}
			next := r
			next.Expects = expects
			return next
		}
		return jsonReaderStop(r, jsonMisplaced(token))
	}
	if token == "{" {
		if jsonReaderWants(r) {
			return jsonReaderEnter(r, false)
		}
		return jsonReaderStop(r, jsonMisplaced(token))
	}
	if token == "}" {
		return jsonReaderLeave(r, false, JSONExpectsNameOrEnd, token)
	}
	if token == "[" {
		if jsonReaderWants(r) {
			return jsonReaderEnter(r, true)
		}
		return jsonReaderStop(r, jsonMisplaced(token))
	}
	if token == "]" {
		return jsonReaderLeave(r, true, JSONExpectsValueOrEnd, token)
	}
	if prelude.TakeText(1, token) == "\"" {
		value := jsonSpelled(token)
		text := value.First
		wrong := value.Second
		if wrong == "" {
			return jsonReaderSpell(r, text)
		}
		return jsonReaderStop(r, wrong)
	}
	value := jsonWord(token)
	if value.OK {
		json := value.Value
		return jsonReaderValue(r, json, token)
	}
	trimmed := strings.Trim(token, " \t\n\r")
	if trimmed == "" {
		return r
	}
	value2 := jsonWord(trimmed)
	if value2.OK {
		json := value2.Value
		return jsonReaderValue(r, json, trimmed)
	}
	first := prelude.CodeOf(trimmed)
	value3 := " isn't a value. Texts and names need double quotes"
	if isDigit(first) || first == 45 {
		value3 = " isn't written like a number in JSON, or it's too large or too small"
	}
	return jsonReaderStop(r, jsonShown(trimmed)+value3)
}

// Where the first mistake is, for a text that has one: `line 3, character 14`.
func jsonPlace(text string) string {
	value := prelude.Fold(
		prelude.Tokens(text),
		func(x prelude.Pair[JSONReader, prelude.Pair[int64, string]], token string) prelude.Pair[JSONReader, prelude.Pair[int64, string]] {
			r := x.First
			before := x.Second.First
			last := x.Second.Second
			if r.Wrong == "" {
				return prelude.Pair[JSONReader, prelude.Pair[int64, string]]{
					First: jsonReaderNext(r, token),
					Second: prelude.Pair[int64, string]{
						First:  before + prelude.Length(last),
						Second: token,
					},
				}
			}
			return prelude.Pair[JSONReader, prelude.Pair[int64, string]]{
				First:  r,
				Second: prelude.Pair[int64, string]{First: before, Second: last},
			}
		},
		prelude.Pair[JSONReader, prelude.Pair[int64, string]]{
			First:  JSONReader{Expects: JSONExpectsValue, Result: JSONNull{}},
			Second: prelude.Pair[int64, string]{First: 0, Second: ""},
		},
	)
	before := value.Second.First
	bad := value.Second.Second
	spaces := int64(len(prelude.TakeWhile(prelude.Chars(bad), func(c string) bool {
		return strings.Trim(c, " \t\n\r") ==
			""
	})))
	lines := prelude.Split(prelude.TakeText(before+spaces, text), "\n")
	return "line " + strconv.FormatInt(int64(len(lines)), 10) + ", character " +
		strconv.FormatInt(prelude.Length(prelude.Last(lines).Or(""))+1, 10)
}

// Reads a JSON text.
func JSONRead(text string) JSONReading {
	if jsonLongest < prelude.Length(text) {
		return JSONReadingWrong{
			Why: "it has more than " + strconv.FormatInt(jsonLongest, 10) + " characters",
		}
	}
	r := prelude.Fold(
		prelude.Tokens(text),
		jsonReaderNext,
		JSONReader{Expects: JSONExpectsValue, Result: JSONNull{}},
	)
	if !(r.Wrong == "") {
		return JSONReadingWrong{Why: r.Wrong + " (" + jsonPlace(text) + ")"}
	}
	if r.Expects == JSONExpectsNothing {
		return JSONReadingValue{JSON: r.Result}
	}
	return JSONReadingWrong{Why: "it ends too early"}
}
