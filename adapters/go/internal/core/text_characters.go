// Code generated from core/ by `lake exe render`. DO NOT EDIT.

// # The characters of a text, and how much of it was heard
//
// A character is what people count as one, such as `é`, 한, a family emoji or a flag, even if it has several code points. The rules are those of
// Unicode (UAX 29).

package core

import (
	"strings"

	"github.com/decorumhq/decorum/adapters/go/internal/prelude"
)

var textCarriageReturn int64 = 1

var textLineFeed int64 = 2

var textJoiner int64 = 5

// Half of a flag.
var textRegional int64 = 6

var textPrefixed int64 = 7

var textLeading int64 = 9

var textVowel int64 = 10

var textTrailing int64 = 11

var textSyllable int64 = 12

var textFullSyllable int64 = 13

var textPicture int64 = 14

// Indian consonants, and the signs that link them.
var textConsonant int64 = 15

var textLinker int64 = 16

// The role of a code point. Korean syllables are computed.
func textCharacterClass(c int64) int64 {
	if 44032 <= c && c <= 55203 {
		if prelude.Mod(max(0, c-44032), 28) == 0 {
			return textSyllable
		}
		return textFullSyllable
	}
	return textDigitAt(textBreakRows, textBreakClass(c))
}

func textIsControl(k int64) bool {
	return 1 <= k && k <= 3
}

// Marks: 4 and 17 differ in whether they may stand between Indian consonants.
func textIsMark(k int64) bool {
	return k == 4 || k == 17 || k == textLinker
}

// A text that is being divided into characters.
type TextCharacters struct {
	Done TextGrowing
	// The last character, which can go on.
	Current TextGrowing
	Last    int64
	// Whether the last character is half a flag.
	Half bool
	// 1 behind an emoji, 2 if a joiner follows it.
	Emoji int64
	// 1 behind an Indian consonant, 2 if a linker follows it.
	Linked int64
}

// NewTextCharacters returns a value with the defaults of the core for all other fields.
func NewTextCharacters() TextCharacters {
	return TextCharacters{Done: TextGrowing{}, Current: TextGrowing{}}
}

// Whether a code point with this role belongs to the last character.
func textCharactersHolds(s TextCharacters, k int64) bool {
	if s.Last == textCarriageReturn {
		return k == textLineFeed
	}
	if textIsControl(s.Last) || textIsControl(k) {
		return false
	}
	return textIsMark(k) || k == textJoiner || k == 8 || s.Last == textPrefixed ||
		s.Last == textLeading &&
			(k == textLeading || k == textVowel || k == textSyllable || k == textFullSyllable) ||
		(s.Last == textSyllable || s.Last == textVowel) && (k == textVowel || k == textTrailing) ||
		(s.Last == textFullSyllable || s.Last == textTrailing) && k == textTrailing ||
		s.Linked == 2 && k == textConsonant ||
		s.Emoji == 2 && k == textPicture ||
		s.Half && k == textRegional
}

func textCharactersAdd(s TextCharacters, c int64) TextCharacters {
	k := textCharacterClass(c)
	same := !textGrowingIsEmpty(s.Current) && textCharactersHolds(s, k)
	var done TextGrowing
	if same || textGrowingIsEmpty(s.Current) {
		done = s.Done
	} else {
		done = textGrowingAdd(s.Done, textGrowingText(s.Current))
	}
	var g TextGrowing
	if same {
		g = s.Current
	} else {
		g = TextGrowing{}
	}
	var emoji int64
	if k == textPicture || s.Emoji == 1 && textIsMark(k) {
		emoji = 1
	} else if s.Emoji == 1 && k == textJoiner {
		emoji = 2
	} else {
		emoji = 0
	}
	var linked int64
	if k == textConsonant {
		linked = 1
	} else if s.Linked > 0 && k == textLinker {
		linked = 2
	} else if k == 4 || k == textJoiner {
		linked = s.Linked
	} else {
		linked = 0
	}
	return TextCharacters{
		Done:    done,
		Current: textGrowingAdd(g, prelude.CharOf(c)),
		Last:    k,
		Half:    k == textRegional && !(same && s.Half),
		Emoji:   emoji,
		Linked:  linked,
	}
}

// The characters of a text, as people count them.
func TextCharactersOf(text string) []string {
	s := prelude.Fold(
		TextCodes(text),
		textCharactersAdd,
		TextCharacters{Done: TextGrowing{}, Current: TextGrowing{}},
	)
	if textGrowingIsEmpty(s.Current) {
		return []string{}
	}
	return textGrowingPieces(textGrowingAdd(s.Done, textGrowingText(s.Current)))
}

// What is heard of a character. It's empty for spaces, emoji and flags.
func textSound(character string) string {
	first := prelude.CodeOf(character)
	k := textCharacterClass(first)
	if textIsBlank(first) || k == textPicture || k == textRegional {
		return ""
	}
	return strings.Join(
		prelude.Map(
			prelude.Filter(
				TextCodes(TextNormalOf(character)),
				func(c int64) bool { return !textIsInvisible(c) && c != 8419 },
			),
			func(c int64) string { return prelude.CharOf(c) },
		),
		"",
	)
}

// The start of `Text` that `Heard` covers, exactly as it's written in `Text`. The two are compared character by character. Spaces and
// emoji can differ, but at any other difference the comparison stops. So an output that says "twelve hundred" for "1200" still has
// to report "1200".
func TextUpTo(text string, heard string) string {
	written := prelude.Map(TextCharactersOf(text), func(c string) prelude.Pair[string, string] {
		return prelude.Pair[string, string]{First: c, Second: textSound(c)}
	})
	loud := prelude.Filter(
		prelude.Map(written, func(c prelude.Pair[string, string]) string { return c.Second }),
		func(s string) bool { return !(s == "") },
	)
	sounds := prelude.Filter(
		prelude.Map(TextCharactersOf(heard), textSound),
		func(s string) bool { return !(s == "") },
	)
	same := int64(len(prelude.TakeWhile(prelude.Zip(loud, sounds), func(x prelude.Pair[string, string]) bool {
		a := x.First
		b := x.Second
		return a == b
	})))
	if same == int64(len(loud)) {
		return text
	}
	value := prelude.Fold(
		written,
		func(x prelude.Pair[int64, prelude.Pair[int64, int64]], x2 prelude.Pair[string, string]) prelude.Pair[int64, prelude.Pair[int64, int64]] {
			left := x.First
			size := x.Second.First
			silent := x.Second.Second
			c := x2.First
			sound := x2.Second
			if sound == "" {
				return prelude.Pair[int64, prelude.Pair[int64, int64]]{
					First:  left,
					Second: prelude.Pair[int64, int64]{First: size, Second: silent + prelude.Length(c)},
				}
			}
			if left > 0 {
				return prelude.Pair[int64, prelude.Pair[int64, int64]]{
					First:  max(0, left-1),
					Second: prelude.Pair[int64, int64]{First: size + silent + prelude.Length(c), Second: 0},
				}
			}
			return prelude.Pair[int64, prelude.Pair[int64, int64]]{
				First:  left,
				Second: prelude.Pair[int64, int64]{First: size, Second: silent},
			}
		},
		prelude.Pair[int64, prelude.Pair[int64, int64]]{
			First:  same,
			Second: prelude.Pair[int64, int64]{First: 0, Second: 0},
		},
	)
	size := value.Second.First
	return prelude.TakeText(size, text)
}
