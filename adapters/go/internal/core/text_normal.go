// Code generated from core/ by `lake exe render`. DO NOT EDIT.

// # One way to write each character (NFKC)
//
// The same text can be written in several ways: `é` as one code point or as two, digits in full width, ligatures. Before texts are compared,
// they're brought into one form.

package core

import (
	"slices"
	"strings"

	"github.com/decorumhq/decorum/adapters/go/internal/prelude"
)

// The parts of a code point. Those of Korean syllables are computed.
func textPartsOf(c int64) []int64 {
	if 44032 <= c && c <= 55203 {
		i := max(0, c-44032)
		start := []int64{
			4352 + prelude.Div(i, 588),
			4449 + prelude.Div(prelude.Mod(i, 588), 28),
		}
		if prelude.Mod(i, 28) == 0 {
			return start
		}
		return slices.Concat(start, []int64{4519 + prelude.Mod(i, 28)})
	}
	value := textMappingGet(textDecomposed, c)
	if len(value) == 0 {
		return []int64{c}
	}
	return value
}

// Finds `B` in a list of pairs, and returns what stands behind it.
func textBehind(b int64, pairs []int64) prelude.Option[int64] {
	return prelude.Fold(
		pairs,
		func(found prelude.Pair[prelude.Option[int64], prelude.Option[int64]], x int64) prelude.Pair[prelude.Option[int64], prelude.Option[int64]] {
			if !found.Second.OK {
				result := found.First
				return prelude.Pair[prelude.Option[int64], prelude.Option[int64]]{
					First:  result,
					Second: prelude.Some[int64](x),
				}
			}
			if found.Second.OK {
				result := found.First
				second := found.Second.Value
				value := result
				if second == b {
					value = prelude.Some[int64](x)
				}
				return prelude.Pair[prelude.Option[int64], prelude.Option[int64]]{
					First:  value,
					Second: prelude.Option[int64]{},
				}
			}
			panic(prelude.Unreachable)
		},
		prelude.Pair[prelude.Option[int64], prelude.Option[int64]]{
			First:  prelude.Option[int64]{},
			Second: prelude.Option[int64]{},
		},
	).First
}

// The code point that two of them combine to.
func textCombined(a int64, b int64) prelude.Option[int64] {
	if 4352 <= a && a <= 4370 && 4449 <= b && b <= 4469 {
		return prelude.Some[int64](44032 + (max(0, a-4352)*21+max(0, b-4449))*28)
	}
	if 44032 <= a && a <= 55203 && prelude.Mod(max(0, a-44032), 28) == 0 && 4520 <= b && b <= 4546 {
		return prelude.Some[int64](a + max(0, b-4519))
	}
	return textBehind(b, textMappingGet(textPaired, a))
}

// A mark, such as an accent, and its place among the marks of a character.
type TextMark struct {
	Code  int64
	Order int64
}

// A text that is being normalized. The last character is still open, because more marks can follow.
type TextNormal struct {
	Done TextGrowing
	Base prelude.Option[int64]
	// In their canonical order.
	Marks []TextMark
}

// NewTextNormal returns a value with the defaults of the core for all other fields.
func NewTextNormal() TextNormal {
	return TextNormal{Done: TextGrowing{}}
}

// Combines the base with those marks for which there's a code point. A mark behind another one of the same order stays as it is.
func textNormalCombine(n TextNormal) TextNormal {
	next := n
	next.Marks = []TextMark{}
	return prelude.Fold(
		n.Marks,
		func(n2 TextNormal, mark TextMark) TextNormal {
			var value prelude.Option[int64]
			if slices.ContainsFunc(n2.Marks, func(x TextMark) bool { return x.Order == mark.Order }) {
				value = prelude.Option[int64]{}
			} else {
				value = prelude.Then(n2.Base, func(b int64) prelude.Option[int64] { return textCombined(b, mark.Code) })
			}
			if value.OK {
				b := value.Value
				next2 := n2
				next2.Base = prelude.Some[int64](b)
				return next2
			}
			next2 := n2
			next2.Marks = slices.Concat(n2.Marks, []TextMark{mark})
			return next2
		},
		next,
	)
}

// The text so far, with the open character.
func textNormalClosed(n TextNormal) TextGrowing {
	n2 := textNormalCombine(n)
	return textGrowingAdd(n2.Done, strings.Join(
		prelude.Map(
			slices.Concat(n2.Base.List(), prelude.Map(n2.Marks, func(m TextMark) int64 { return m.Code })),
			func(c int64) string { return prelude.CharOf(c) },
		),
		"",
	))
}

// Real characters have a few marks at most. Behind 30 of them, the next one starts again, because putting thousands in order would
// take minutes. Unicode has the same limit for texts that are read bit by bit (UAX 15).
var textMostMarks int64 = 30

func textNormalAdd(n TextNormal, c int64) TextNormal {
	order := prelude.First(textMappingGet(textOrder, c)).Or(0)
	if order == 0 {
		last := textNormalCombine(n)
		value := prelude.Option[int64]{}
		if len(last.Marks) == 0 {
			value = prelude.Then(last.Base, func(b int64) prelude.Option[int64] { return textCombined(b, c) })
		}
		if value.OK {
			b := value.Value
			next := last
			next.Base = prelude.Some[int64](b)
			return next
		}
		return TextNormal{Done: textNormalClosed(n), Base: prelude.Some[int64](c)}
	}
	if textMostMarks <= int64(len(n.Marks)) {
		return TextNormal{
			Done:  textNormalClosed(n),
			Marks: []TextMark{{Code: c, Order: order}},
		}
	}
	before := prelude.TakeWhile(n.Marks, func(x TextMark) bool { return x.Order <= order })
	next := n
	next.Marks = slices.Concat(
		before,
		[]TextMark{{Code: c, Order: order}},
		prelude.Drop(n.Marks, int64(len(before))),
	)
	return next
}

// The text in the form NFKC of Unicode 17.
func TextNormalOf(text string) string {
	all := TextCodes(text)
	if slices.ContainsFunc(all, func(c int64) bool {
		return 160 <= c && textDigitAt(textWordRows, textWordClass(c)+2) == 1
	}) {
		return textGrowingText(textNormalClosed(prelude.Fold(prelude.FlatMap(all, textPartsOf), textNormalAdd, TextNormal{Done: TextGrowing{}})))
	}
	return text
}
