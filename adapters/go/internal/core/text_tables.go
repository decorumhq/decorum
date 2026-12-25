// Code generated from core/ by `lake exe render`. DO NOT EDIT.

// # Looking things up in the Unicode tables
//
// `Tables/make.ts` writes the tables from the files of Unicode 17. They're texts of ASCII characters, so that every language can include them
// as they are, without reading them first. Each character is a digit to the base of 91: `#` is 0, and there's no backslash.

package core

import (
	_ "embed"
	"slices"
	"strings"

	"github.com/decorumhq/decorum/adapters/go/internal/prelude"
)

// The digit at a place of a table.
func textDigitAt(table string, i int64) int64 {
	b := prelude.ByteAt(table, i)
	if b < 92 {
		return max(0, b-35)
	}
	return max(0, b-36)
}

// A number with two digits.
func textShortAt(table string, i int64) int64 {
	return textDigitAt(table, i)*91 + textDigitAt(table, i+1)
}

// A number with three digits.
func textNumberAt(table string, i int64) int64 {
	return textShortAt(table, i)*91 + textDigitAt(table, i+2)
}

// The code points of a text.
func TextCodes(text string) []int64 {
	return prelude.Map(prelude.Chars(text), func(c string) int64 { return prelude.CodeOf(c) })
}

// A class for each code point. `Blocks` has the number of a block for every 64 code points, and `Kinds` has the blocks.
func textClassAt(blocks string, kinds string, code int64) int64 {
	var place_ int64
	if code < 262144 {
		place_ = code
	} else if 917504 <= code && code < 921600 {
		place_ = max(0, code-655360)
	} else {
		place_ = 888
	}
	return textDigitAt(kinds, textShortAt(blocks, prelude.Div(place_, 64)*2)*64+prelude.Mod(place_, 64))
}

//go:embed tables/text_word_blocks.txt
var TextWordBlocks string

//go:embed tables/text_word_kinds.txt
var TextWordKinds string

// Four digits for each class: its role in a word, whether it's hidden, whether normalization can change it, and what it spells.
var textWordRows string = "#####%##-###,###*###+###&##%)###$##$(####%$###$#$#$$.$####$%$#$#$###.#$#*#$#)#$#.###%##$&######%5##$5#$$$$#$$##%#$##+#$#(%$#$#$%/##$1##%/##%/#$%/#$$$$$$1##$6##$2##$4##$3##$0##$%#$$(#$#&#$%.#$$"

//go:embed tables/text_break_blocks.txt
var TextBreakBlocks string

//go:embed tables/text_break_kinds.txt
var TextBreakKinds string

// Two digits for each class: its role in a character and in a sentence.
var textBreakRows string = "&#&(%%$$#(#/#0###.#-#,#*#)&&1#&'#+''*,*'+'2+3'*+++#',+-+.+4'('1/1)1*)#'#"

func textWordClass(code int64) int64 {
	return textClassAt(TextWordBlocks, TextWordKinds, code) * 4
}

func textBreakClass(code int64) int64 {
	return textClassAt(TextBreakBlocks, TextBreakKinds, code) * 2
}

// Whether it's a space, a tab or a line break. These are the ones that JavaScript takes for spaces.
func textIsBlank(code int64) bool {
	if code < 128 {
		return code == 32 || 9 <= code && code <= 13
	}
	return code == 65279 || code != 133 && textDigitAt(textWordRows, textWordClass(code)+1) == 2
}

// Whether it's invisible, like a joiner or a mark for the direction of a text.
func textIsInvisible(code int64) bool {
	return textDigitAt(textWordRows, textWordClass(code)+1) == 1
}

func textIsLetter(code int64) bool {
	return textDigitAt(textWordRows, textWordClass(code)+3) == 1
}

// Whether it's a letter or a digit in any script.
func textIsSpelled(code int64) bool {
	return textDigitAt(textWordRows, textWordClass(code)+3) != 0
}

// What code points are mapped to. Each entry has 9 digits: the first code point, how many follow it, a rule, and a number. The
// rules are in `Tables/pack.ts`.
type TextMapping struct {
	Entries string
	Parts   string
	// How many entries there are.
	Size int64
}

func textMapping(entries string, parts string) TextMapping {
	return TextMapping{
		Entries: entries,
		Parts:   parts,
		Size:    prelude.Div(prelude.Length(entries), 9),
	}
}

//go:embed tables/text_decomposed_table.txt
var TextDecomposedTable string

//go:embed tables/text_decomposed_parts.txt
var TextDecomposedParts string

//go:embed tables/text_paired_table.txt
var TextPairedTable string

//go:embed tables/text_paired_parts.txt
var TextPairedParts string

//go:embed tables/text_small_table.txt
var TextSmallTable string

var textSmallParts string = "#$1#+R#)U#'?#)W#)X#'C#(9#)Z#)]#'I#)b#)e#)k#)j#'P#)q#)t#*&#'`#*.#'h#*8#'q#'~#'~#(%#(%#'L#'w$Du#)=#'Q$Dv#'7#*/#*2#.,#.5#}0#}1#|K#|L#}3#}P#}Q#|Q#|R#}a#}b#|U#|V#}f#|S#|T#|W#|X#}t#$3#%R#)m#v{#*##)R#)s#)Q#)S#)h#)^#)c#)n#)l#*D#*-#*C(=|(3J#*(#w0"

//go:embed tables/text_order_table.txt
var TextOrderTable string

var textDecomposed = textMapping(TextDecomposedTable, TextDecomposedParts)

var textPaired = textMapping(TextPairedTable, TextPairedParts)

var textSmall = textMapping(TextSmallTable, textSmallParts)

var textOrder = textMapping(TextOrderTable, "")

// The place of the entry that may have this code point: the last one that doesn't start behind it. The search halves the part between `Low`
// and `High` each time, so 12 steps are enough for 4,096 entries.
func textMappingSearch(m TextMapping, code int64, n int64, low int64, high int64) int64 {
	for {
		if n == 0 {
			return low * 9
		}
		steps := n - 1
		if high <= low+1 {
			return low * 9
		}
		mid := prelude.Div(low+high, 2)
		if textNumberAt(m.Entries, mid*9) <= code {
			n, low = steps, mid
			continue
		}
		n, high = steps, mid
	}
}

// `Count` code points from the parts.
func textMappingListed(m TextMapping, n int64, place_ int64) []int64 {
	if n == 0 {
		return []int64{}
	}
	count := n - 1
	return slices.Concat([]int64{textNumberAt(m.Parts, place_)}, textMappingListed(m, count, place_+3))
}

// What a code point is mapped to, or nothing.
func textMappingGet(m TextMapping, code int64) []int64 {
	entry := textMappingSearch(m, code, 12, 0, m.Size)
	first := textNumberAt(m.Entries, entry)
	offset := max(0, code-first)
	if code < first || textShortAt(m.Entries, entry+3) < offset {
		return []int64{}
	}
	rule := textDigitAt(m.Entries, entry+5)
	value := textNumberAt(m.Entries, entry+6)
	if rule == 0 {
		return []int64{value}
	}
	if rule == 1 {
		return []int64{value + offset}
	}
	if rule == 2 {
		if prelude.Mod(offset, 2) == 0 {
			return []int64{value + offset}
		}
		return []int64{}
	}
	return textMappingListed(m, max(0, rule-2), value+offset*max(0, rule-2)*3)
}

// A code point as a small letter, which can be more than one code point.
func textSmallOf(code int64) []int64 {
	if code < 128 {
		value := code
		if 65 <= code && code <= 90 {
			value = code + 32
		}
		return []int64{value}
	}
	value := textMappingGet(textSmall, code)
	if len(value) == 0 {
		return []int64{code}
	}
	return value
}

// A code point as a text in small letters.
func textSmallText(code int64) string {
	return strings.Join(prelude.Map(textSmallOf(code), func(c int64) string { return prelude.CharOf(c) }), "")
}

// A text in small letters. The Greek ς at the end of a word becomes σ, so that a word is the same wherever it stands.
func TextLower(text string) string {
	return strings.Join(prelude.Map(TextCodes(text), textSmallText), "")
}

// Without spaces and line breaks of any kind at both ends.
func TextStrip(text string) string {
	all := TextCodes(text)
	front := int64(len(prelude.TakeWhile(all, textIsBlank)))
	if front == int64(len(all)) {
		return ""
	}
	return prelude.TakeText(
		max(
			0,
			max(0, int64(len(all))-front)-int64(len(prelude.TakeWhile(prelude.Reverse(all), textIsBlank))),
		),
		prelude.DropText(front, text),
	)
}

// The text on one line and without extra spaces, for lines that are said aloud.
func TextOneLine(text string) string {
	spaced := strings.Join(
		prelude.Map(prelude.Chars(text), func(c string) string {
			if textIsBlank(prelude.CodeOf(c)) {
				return " "
			}
			return c
		}),
		"",
	)
	return strings.Join(
		prelude.Filter(prelude.Split(spaced, " "), func(word string) bool { return !(word == "") }),
		" ",
	)
}
