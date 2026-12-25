// Code generated from core/ by `lake exe render`. DO NOT EDIT.

// # Answers calls of the functions about texts, JSON and values
//
// `answer` takes a call as JSON, such as `["plain", "Hello!"]`, and returns the result as JSON. It's printed for every language next to its tests,
// so each of them has to give the same answers.

package cases

import (
	"slices"
	"strconv"
	"strings"

	. "github.com/decorumhq/decorum/adapters/go/internal/core"
	"github.com/decorumhq/decorum/adapters/go/internal/prelude"
)

func textsTexts(items []string) JSON {
	return JSONList{
		Items: prelude.Map(items, func(text string) JSON { return JSONStr{Text: text} }),
	}
}

func textsMaybe(json prelude.Option[JSON]) JSON {
	return json.Or(JSONNull{})
}

func textsText(json prelude.Option[JSON]) string {
	return prelude.Then(json, JSONAsText).Or("")
}

func textsKindIn(json JSON) Kind {
	return KindOfJSON(json).Or(KindCustom{Hint: "not a kind"})
}

func textsReadJson(read Read) JSON {
	switch it := read.(type) {
	case ReadValue:
		data := it.Data
		text := it.Text
		value := JSONRead(data)
		var value2 JSON
		switch it := value.(type) {
		case JSONReadingValue:
			value3 := it.JSON
			value2 = value3
		case JSONReadingWrong:
			why := it.Why
			value2 = JSONStr{Text: why}
		default:
			panic(prelude.Unreachable)
		}
		return JSONObj{
			Fields: []prelude.Pair[string, JSON]{
				{First: "value", Second: value2},
				{First: "text", Second: JSONStr{Text: text}},
			},
		}
	case ReadProblem:
		why := it.Why
		return JSONObj{
			Fields: []prelude.Pair[string, JSON]{
				{First: "problem", Second: JSONStr{Text: why}},
			},
		}
	case ReadUnfit:
		return JSONNull{}
	case ReadOutside:
		return JSONStr{Text: "outside"}
	default:
		panic(prelude.Unreachable)
	}
}

func textsSlot(slot TextSlot) JSON {
	switch it := slot.(type) {
	case TextSlotWords:
		text := it.Text
		return JSONStr{Text: text}
	case TextSlotValue:
		name := it.Name
		return JSONList{Items: []JSON{JSONStr{Text: name}}}
	default:
		panic(prelude.Unreachable)
	}
}

// The sentences after each piece of a stream, and what is left at the end.
func textsStream(pieces []string) JSON {
	all := prelude.Fold(
		pieces,
		func(all2 prelude.Pair[TextStream, JSONFrame], piece string) prelude.Pair[TextStream, JSONFrame] {
			next := TextStreamPush(all2.First, piece)
			return prelude.Pair[TextStream, JSONFrame]{
				First:  next.First,
				Second: JSONFrameAdd(all2.Second, textsTexts(next.Second)),
			}
		},
		prelude.Pair[TextStream, JSONFrame]{
			First: TextStream{
				Blank: TextGrowing{},
				Current: TextSentences{
					Done:    TextGrowing{},
					Current: TextGrowing{},
					Empty:   true,
					Tail:    TextGrowing{},
					Place:   TextPlaceInside,
				},
			},
			Second: JSONFrame{IsList: true},
		},
	)
	return JSONList{
		Items: prelude.Map(
			JSONFrameFields(JSONFrameAdd(all.Second, textsTexts(TextStreamFinish(all.First)))),
			func(field prelude.Pair[string, JSON]) JSON { return field.Second },
		),
	}
}

// What reading a JSON text with `N` characters gives, for the largest numbers that are allowed. Such a text is too long for a recording.
func textsLong(n int64) JSON {
	more := prelude.Fold(
		prelude.Chars("1234567"),
		func(all string, x string) string {
			return strings.Join(
				[]string{
					all,
					all,
					all,
					all,
					all,
					all,
					all,
					all,
					all,
					all,
				},
				"",
			)
		},
		"é",
	)
	value := JSONRead(prelude.Quote(prelude.TakeText(max(0, n-2), more)))
	switch it := value.(type) {
	case JSONReadingValue:
		json := it.JSON
		return JSONOfInt(prelude.Length(textsText(prelude.Some[JSON](json))))
	case JSONReadingWrong:
		why := it.Why
		return JSONStr{Text: why}
	default:
		panic(prelude.Unreachable)
	}
}

// A number that changes with each character.
func textsSum(text string) int64 {
	return prelude.Fold(
		TextCodes(text),
		func(n int64, c int64) int64 { return prelude.Mod(n*31+c, 1000003) },
		0,
	)
}

// `lake exe render` refuses to go on if one is missing. A wrong character in a table only matters for a few texts, and no other test
// would get to all of them.
var textsTables = []string{
	TextWordBlocks,
	TextWordKinds,
	TextBreakBlocks,
	TextBreakKinds,
	TextDecomposedTable,
	TextDecomposedParts,
	TextPairedTable,
	TextPairedParts,
	TextSmallTable,
	TextOrderTable,
	LocaleLocaleTable,
	LocaleWeekdayTable,
	LocaleMonthTable,
	LocalePatternTable,
	LocaleAliasTable,
	LocaleNameTable,
	LocalePlaceTable,
}

func textsCall(f string, args []JSON) JSON {
	arg := func(i int64) JSON { return prelude.First(prelude.Drop(args, i)).Or(JSONNull{}) }
	str := func(i int64) string { return textsText(prelude.First(prelude.Drop(args, i))) }
	if f == "normal" {
		return JSONStr{Text: TextNormalOf(str(0))}
	}
	if f == "plain" {
		return JSONStr{Text: TextPlain(str(0))}
	}
	if f == "lower" {
		return JSONStr{Text: TextLower(str(0))}
	}
	if f == "strip" {
		return JSONStr{Text: TextStrip(str(0))}
	}
	if f == "oneLine" {
		return JSONStr{Text: TextOneLine(str(0))}
	}
	if f == "spacedOnce" {
		return JSONStr{Text: TextSpacedOnce(str(0))}
	}
	if f == "reading" {
		text := "other"
		if slices.Contains([]string{"yes", "no"}, TextOneWord(str(0))) {
			text = TextOneWord(str(0))
		}
		return JSONStr{Text: text}
	}
	if f == "found" {
		return JSONBool{
			Value: prelude.Has(" "+TextPlain(str(0))+" ", " "+TextPlain(str(1))+" "),
		}
	}
	if f == "characters" {
		return textsTexts(TextCharactersOf(str(0)))
	}
	if f == "upTo" {
		return JSONStr{Text: TextUpTo(str(0), str(1))}
	}
	if f == "stream" {
		return textsStream(prelude.FilterMap(JSONItems(arg(0)), JSONAsText))
	}
	if f == "slots" {
		return JSONList{Items: prelude.Map(TextSlotsOf(str(0)), textsSlot)}
	}
	if f == "isName" {
		return JSONBool{Value: TextIsName(str(0))}
	}
	if f == "either" {
		return JSONStr{Text: TextEither(prelude.FilterMap(JSONItems(arg(0)), JSONAsText))}
	}
	if f == "read" {
		value := JSONRead(str(0))
		switch it := value.(type) {
		case JSONReadingValue:
			json := it.JSON
			return JSONList{
				Items: []JSON{JSONStr{Text: JSONText(json)}, JSONStr{Text: JSONSorted(json)}},
			}
		case JSONReadingWrong:
			why := it.Why
			return JSONStr{Text: why}
		default:
			panic(prelude.Unreachable)
		}
	}
	if f == "long" {
		return textsLong(DigitsOf(JSONText(arg(0))))
	}
	if f == "tables" {
		return JSONList{
			Items: prelude.Map(textsTables, func(table string) JSON { return JSONOfInt(textsSum(table)) }),
		}
	}
	if f == "same" {
		return JSONBool{Value: JSONSame(arg(0), arg(1))}
	}
	if f == "fits" {
		return JSONBool{Value: JSONFits(arg(0), prelude.Some[JSON](arg(1)))}
	}
	if f == "fixed" {
		return textsMaybe(prelude.MapOption(JSONFixed(arg(0)), JSONOfInt))
	}
	if f == "types" {
		return JSONList{
			Items: []JSON{
				JSONBool{Value: JSONIsList(arg(0))},
				JSONBool{Value: JSONIsObject(arg(0))},
				textsMaybe(prelude.MapOption(JSONAsBool(arg(0)), func(value bool) JSON { return JSONBool{Value: value} })),
				textsMaybe(prelude.MapOption(JSONAsInt(arg(0)), JSONOfInt)),
			},
		}
	}
	if f == "fields" {
		value := JSONRead(str(0))
		var json JSON
		switch it := value.(type) {
		case JSONReadingValue:
			json2 := it.JSON
			json = json2
		case JSONReadingWrong:
			json = JSONNull{}
		default:
			panic(prelude.Unreachable)
		}
		return JSONList{
			Items: []JSON{
				textsTexts(prelude.Map(JSONFields(json), func(field prelude.Pair[string, JSON]) string { return field.First })),
				textsMaybe(JSONGet(json, str(1))),
				textsMaybe(prelude.MapOption(JSONTwice(json), func(text string) JSON { return JSONStr{Text: text} })),
			},
		}
	}
	if f == "number" {
		return JSONStr{Text: JSONNumber(str(0))}
	}
	if f == "phrase" {
		return textsMaybe(prelude.MapOption(PhraseOfJSON(arg(0)), func(phrase Phrase) JSON {
			return JSONList{
				Items: []JSON{PhraseJSON(phrase), JSONStr{Text: PhraseTextIn(phrase, str(1))}},
			}
		}))
	}
	if f == "hint" {
		return JSONStr{Text: KindHint(textsKindIn(arg(0)))}
	}
	if f == "kind" {
		return KindJSON(textsKindIn(arg(0)))
	}
	if f == "form" {
		return JSONStr{Text: KindForm(textsKindIn(arg(0)))}
	}
	if f == "accepts" {
		return JSONBool{Value: KindAccepts(textsKindIn(arg(0)), arg(1))}
	}
	if f == "locale" {
		return textsMaybe(prelude.MapOption(KindLocale(textsKindIn(arg(0))), func(text string) JSON { return JSONStr{Text: text} }))
	}
	if f == "fault" {
		return textsMaybe(prelude.MapOption(KindFault(textsKindIn(arg(0))), func(text string) JSON { return JSONStr{Text: text} }))
	}
	if f == "value" {
		return textsReadJson(KindRead(textsKindIn(arg(0)), str(1), str(2), str(3)))
	}
	if f == "answer" {
		return textsReadJson(ReadOfAnswer(arg(0)))
	}
	if f == "languageName" {
		return JSONStr{Text: LanguageName(str(0))}
	}
	if f == "among" {
		return textsMaybe(prelude.MapOption(
			Among(prelude.FilterMap(JSONItems(arg(0)), JSONAsText), str(1)),
			func(text string) JSON { return JSONStr{Text: text} },
		))
	}
	if f == "tag" {
		return textsMaybe(prelude.MapOption(LocaleUsual(str(0)), func(text string) JSON { return JSONStr{Text: text} }))
	}
	if f == "isKnown" {
		return JSONBool{Value: LocaleIsKnown(str(0))}
	}
	if f == "parts" {
		l := LocaleOf(str(0))
		return textsMaybe(prelude.MapOption(MomentRead(str(1)), func(m Moment) JSON {
			return JSONList{
				Items: []JSON{
					JSONStr{Text: LocaleDayText(l, m.Day)},
					JSONStr{Text: LocaleTimeText(l, m.Minute.Or(0))},
					JSONStr{Text: DayShort(m.Day)},
				},
			}
		}))
	}
	if f == "moments" {
		l := LocaleOf(str(0))
		return textsTexts(prelude.Map(JSONItems(arg(1)), func(moment JSON) string {
			return prelude.MapOption(
				MomentRead(textsText(prelude.Some[JSON](moment))),
				func(m Moment) string { return LocaleMomentText(l, m) },
			).Or("")
		}))
	}
	if f == "moment" {
		return JSONStr{
			Text: prelude.MapOption(MomentRead(str(0)), MomentText).Or(MomentFault(str(0))),
		}
	}
	if f == "at" {
		return JSONStr{
			Text: MomentText(MomentAt(DigitsOf(JSONText(arg(0))), JSONAsInt(arg(1)).Or(0))),
		}
	}
	if f == "coming" {
		return textsMaybe(prelude.MapOption(DayRead(str(0)), func(day Day) JSON { return JSONStr{Text: ComingDays(day)} }))
	}
	return JSONStr{Text: "there's no function " + f}
}

// Calls a function with a text of many lines: a start, and any two of the characters in the last argument, one for each rule. The answer would
// be too long for a recording, so this is a number that depends on all of it.
func textsNeighbours(args []JSON) string {
	str := func(i int64) string { return textsText(prelude.First(prelude.Drop(args, i))) }
	roles := prelude.Chars(str(2))
	var lines JSON = JSONStr{
		Text: strings.Join(
			prelude.FlatMap(roles, func(a string) []string {
				return prelude.Map(roles, func(b string) string { return str(1) + a + b })
			}),
			"\n",
		),
	}
	value := lines
	if str(0) == "stream" {
		value = JSONList{Items: []JSON{lines}}
	}
	return strconv.FormatInt(textsSum(JSONText(textsCall(str(0), []JSON{value}))), 10)
}

// Answers a line.
func TextsAnswer(line string) string {
	value := JSONRead(line)
	if prelude.Is[JSONReadingValue](value) && prelude.Is[JSONList](value.(JSONReadingValue).JSON) &&
		!(len(value.(JSONReadingValue).JSON.(JSONList).Items) == 0) &&
		prelude.Is[JSONStr](value.(JSONReadingValue).JSON.(JSONList).Items[0]) {
		f := value.(JSONReadingValue).JSON.(JSONList).Items[0].(JSONStr).Text
		args := value.(JSONReadingValue).JSON.(JSONList).Items[1:]
		if f == "neighbours" {
			return textsNeighbours(args)
		}
		return JSONText(textsCall(f, args))
	}
	if prelude.Is[JSONReadingValue](value) {
		return "a line has to be a list that starts with the name of a function"
	}
	if prelude.Is[JSONReadingWrong](value) {
		why := value.(JSONReadingWrong).Why
		return why
	}
	panic(prelude.Unreachable)
}
