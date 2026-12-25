// Code generated from core/ by `lake exe render`. DO NOT EDIT.

// # Taking texts apart
//
// Lines with values in them, names, lists for a reader, and the one-word answers of a model.

package core

import (
	"slices"
	"strings"

	"github.com/decorumhq/decorum/adapters/go/internal/prelude"
)

// A part of a line such as `Move {visit}?`.
type TextSlot interface {
	isTextSlot()
}

type TextSlotWords struct {
	Text string
}

type TextSlotValue struct {
	Name string
}

func (TextSlotWords) isTextSlot() {}
func (TextSlotValue) isTextSlot() {}

// A line that is being divided.
type TextSlots struct {
	// What ends with the name of a value, without the brace behind it.
	Done TextGrowing
	// What comes after that.
	Tail TextGrowing
	// Whether `Tail` has an open brace.
	IsOpen bool
}

// NewTextSlots returns a value with the defaults of the core for all other fields.
func NewTextSlots() TextSlots {
	return TextSlots{Done: TextGrowing{}, Tail: TextGrowing{}}
}

func textSlotsAdd(s TextSlots, piece string) TextSlots {
	if s.IsOpen && piece == "}" {
		return TextSlots{
			Done: textGrowingAdd(s.Done, textGrowingText(s.Tail)),
			Tail: TextGrowing{},
		}
	}
	next := s
	next.Tail = textGrowingAdd(s.Tail, piece)
	next.IsOpen = s.IsOpen || piece == "{"
	return next
}

func textWordsIn(text string) []TextSlot {
	if text == "" {
		return []TextSlot{}
	}
	return []TextSlot{TextSlotWords{Text: text}}
}

// Splits a line like `Move {visit}?` into words and the names of values. Braces that don't belong to a pair are words.
func TextSlotsOf(line string) []TextSlot {
	s := prelude.Fold(
		prelude.Pieces(line, "{}"),
		textSlotsAdd,
		TextSlots{Done: TextGrowing{}, Tail: TextGrowing{}},
	)
	return slices.Concat(
		prelude.FlatMap(textGrowingPieces(s.Done), func(part string) []TextSlot {
			name := prelude.Last(prelude.Split(part, "{")).Or("")
			return slices.Concat(
				textWordsIn(prelude.TakeText(max(0, max(0, prelude.Length(part)-prelude.Length(name))-1), part)),
				[]TextSlot{TextSlotValue{Name: TextStrip(name)}},
			)
		}),
		textWordsIn(textGrowingText(s.Tail)),
	)
}

// Whether a text can be the name of a fact: letters, digits and `_`, without a digit at the start.
func TextIsName(text string) bool {
	all := TextCodes(text)
	return prelude.MapOption(prelude.First(all), func(c int64) bool {
		return c == 95 ||
			textIsLetter(c)
	}).Or(false) &&
		prelude.All(all, func(c int64) bool { return c == 95 || textIsSpelled(c) })
}

// A list for people to choose from: `"a"`, `"a" or "b"`, `"a", "b", or "c"`.
func TextEither(texts []string) string {
	value := prelude.Reverse(texts)
	if len(value) == 0 {
		return ""
	}
	if !(len(value) == 0) && len(value[1:]) == 0 {
		one := value[0]
		return one
	}
	if !(len(value) == 0) && !(len(value[1:]) == 0) && len(value[1:][1:]) == 0 {
		b := value[0]
		a := value[1:][0]
		return a + " or " + b
	}
	if !(len(value) == 0) {
		last := value[0]
		before := value[1:]
		return strings.Join(prelude.Reverse(before), ", ") + ", or " + last
	}
	panic(prelude.Unreachable)
}

// A text the way evals compare it: on one line, without extra spaces, and in small letters.
func textLoose(text string) string {
	return TextLower(TextOneLine(text))
}

// The text with every run of spaces and line breaks as one space, also at both ends.
func TextSpacedOnce(text string) string {
	all := TextCodes(text)
	side := func(c prelude.Option[int64]) string {
		if c.OK && textIsBlank(c.Value) {
			return " "
		}
		return ""
	}
	inner := TextOneLine(text)
	if inner == "" {
		return side(prelude.First(all))
	}
	return side(prelude.First(all)) + inner + side(prelude.Last(all))
}

// What a model has written behind its thoughts, if it starts with them.
func textWithoutThoughts(text string) string {
	value := prelude.Split(text, "<think>")
	if !(len(value) == 0) && !(len(value[1:]) == 0) {
		before := value[0]
		rest := prelude.DropText(prelude.Length(before)+7, text)
		value2 := prelude.Split(rest, "</think>")
		if !(len(value2) == 0) && !(len(value2[1:]) == 0) {
			thoughts := value2[0]
			if TextStrip(before) == "" {
				return prelude.DropText(prelude.Length(thoughts)+8, rest)
			}
			return text
		}
		return text
	}
	return text
}

// The letters from a to z in an answer that should be one word, such as "yes" for `**Yes.**`.
func TextOneWord(text string) string {
	return strings.Join(
		prelude.Filter(
			prelude.Chars(TextLower(TextStrip(textWithoutThoughts(text)))),
			func(c string) bool { return 97 <= prelude.CodeOf(c) && prelude.CodeOf(c) <= 122 },
		),
		"",
	)
}
