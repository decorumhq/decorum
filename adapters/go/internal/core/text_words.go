// Code generated from core/ by `lake exe render`. DO NOT EDIT.

// # The words of a text, to find quotes in it
//
// The rules are those of Unicode (UAX 29), without dictionaries. In Chinese and Japanese, every character is a word, and in Thai, Lao, Khmer and
// Burmese every letter with its marks. A dictionary would divide the same words differently, depending on what's around them, and then some
// quotes wouldn't be found. Unicode keeps Katakana together, but then nobody could quote チーズバーガー from チーズバーガーセット.
//
// Numbers are the exception, because "fifty" isn't a quote from "two hundred and fifty": the characters of 二百五十 are one word, and so are
// those of ยี่สิบห้า.

package core

import (
	"strings"

	"github.com/decorumhq/decorum/adapters/go/internal/prelude"
)

var textALetter int64 = 1

var textHebrew int64 = 2

var textDigit int64 = 3

var textConnector int64 = 5

var textMidLetter int64 = 6

var textMidNumber int64 = 7

var textMidBoth int64 = 8

var textApostrophe int64 = 9

var textQuotes int64 = 10

// Marks and invisible characters. They belong to what comes before them.
var textAttached int64 = 11

var textHangul int64 = 13

// Chinese digits like 五, and the signs for tens like 十.
var textHanDigit int64 = 14

var textHanTen int64 = 15

// 期 as in 星期五, before the number of a weekday.
var textBeforeWeekday int64 = 16

// 点 and 号, behind the number in a time or a date.
var textAfterClock int64 = 17

// The letters of Thai, Lao, Khmer and Burmese.
var textSoutheast int64 = 18

// The signs for larger units, such as 百 and 万.
var textHanHundred int64 = 19

// Not in the table: a Chinese digit behind `textBeforeWeekday`.
var textWeekday int64 = 20

func textIsWestern(k int64) bool {
	return k == textALetter || k == textHebrew
}

func textIsHan(k int64) bool {
	return k == textHanDigit || k == textHanTen || k == textHanHundred
}

func textIsSpoken(k int64) bool {
	return 1 <= k && k <= 3 || 12 <= k
}

// Whether two neighbours are in the same word.
func textJoins(a int64, b int64) bool {
	if b == textConnector {
		return a == textDigit || a == textConnector || textIsWestern(a)
	}
	if textIsWestern(a) {
		return textIsWestern(b) || b == textDigit
	}
	if a == textDigit {
		return textIsWestern(b) || b == textDigit || b == textHanTen || b == textHanHundred
	}
	if a == textConnector {
		return textIsWestern(b) || b == textDigit
	}
	if a == textHanHundred {
		return textIsHan(b) || b == textDigit
	}
	return textIsHan(a) && textIsHan(b) || a == textHangul && b == textHangul
}

// Whether `Mid` may stand inside a word behind `A`, like the point in "3.5" and the apostrophe in "don't". It depends on what comes
// next.
func textMayHold(a int64, mid int64) bool {
	return textIsWestern(a) && (mid == textMidLetter || mid == textMidBoth || mid == textApostrophe) ||
		a == textHebrew && mid == textQuotes ||
		a == textDigit && (mid == textMidNumber || mid == textMidBoth || mid == textApostrophe) ||
		a == textWeekday && (mid == textHanTen || mid == textHanHundred)
}

// Whether the word goes on with `B` behind `Mid`.
func textResolves(a int64, mid int64, b int64) bool {
	if a == textDigit {
		return b == textDigit
	}
	if mid == textQuotes {
		return b == textHebrew
	}
	return textIsWestern(b)
}

// A text that is being divided into words.
type TextWords struct {
	// The words so far, each with a space in front.
	Done TextGrowing
	// Whether the last word can go on.
	Inside bool
	// What only belongs to a word if the right thing follows.
	Held TextGrowing
	Mid  int64
	Last int64
	// Whether there are letters whose numbers have to be found with `textJoinNumbers`.
	Southeast bool
}

// NewTextWords returns a value with the defaults of the core for all other fields.
func NewTextWords() TextWords {
	return TextWords{Done: TextGrowing{}, Held: TextGrowing{}}
}

// Starts again with a character that doesn't belong to what comes before it.
func textWordsStart(w TextWords, k int64, c string) TextWords {
	done := w.Done
	if textIsSpoken(k) {
		done = textGrowingAdd(w.Done, " "+c)
	}
	var held TextGrowing
	if k == textConnector {
		held = textGrowingAdd(TextGrowing{}, c)
	} else {
		held = TextGrowing{}
	}
	last := k
	if k == textHanDigit && w.Last == textBeforeWeekday {
		last = textWeekday
	}
	return TextWords{
		Done:      done,
		Inside:    textIsSpoken(k),
		Held:      held,
		Mid:       k,
		Last:      last,
		Southeast: w.Southeast || k == textSoutheast,
	}
}

// Adds a character while nothing is held.
func textWordsGo(w TextWords, k int64, c string) TextWords {
	if w.Inside && textJoins(w.Last, k) {
		next := w
		next.Done = textGrowingAdd(w.Done, c)
		next.Last = k
		return next
	}
	if w.Inside && textMayHold(w.Last, k) {
		next := w
		next.Held = textGrowingAdd(TextGrowing{}, c)
		next.Mid = k
		return next
	}
	return textWordsStart(w, k, c)
}

// Decides that what is held belongs to the word.
func textWordsKeep(w TextWords, last int64) TextWords {
	next := w
	next.Done = textGrowingAdd(w.Done, textGrowingText(w.Held))
	next.Held = TextGrowing{}
	next.Last = last
	return next
}

// Adds a code point.
func textWordsAdd(w TextWords, code int64) TextWords {
	k := textDigitAt(textWordRows, textWordClass(code))
	var c string
	if code == 8217 {
		c = "'"
	} else {
		c = textSmallText(code)
	}
	if k == textAttached {
		if !textGrowingIsEmpty(w.Held) {
			next := w
			next.Held = textGrowingAdd(w.Held, c)
			return next
		}
		if w.Inside {
			next := w
			next.Done = textGrowingAdd(w.Done, c)
			return next
		}
		return w
	}
	if textGrowingIsEmpty(w.Held) {
		return textWordsGo(w, k, c)
	}
	if !w.Inside {
		if textJoins(textConnector, k) {
			next := w
			next.Done = textGrowingAdd(w.Done, " "+textGrowingText(w.Held)+c)
			next.Inside = true
			next.Held = TextGrowing{}
			next.Last = k
			return next
		}
		return textWordsStart(w, k, c)
	}
	if w.Last == textWeekday {
		if textIsHan(k) {
			next := w
			next.Held = textGrowingAdd(w.Held, c)
			return next
		}
		if k == textAfterClock {
			next := w
			next.Done = textGrowingAdd(w.Done, " "+textGrowingText(w.Held))
			return textWordsStart(next, k, c)
		}
		return textWordsGo(textWordsKeep(w, w.Mid), k, c)
	}
	if textResolves(w.Last, w.Mid, k) {
		src := textWordsKeep(w, k)
		next := src
		next.Done = textGrowingAdd(textWordsKeep(w, k).Done, c)
		return next
	}
	if w.Last == textHebrew && w.Mid == textApostrophe {
		return textWordsStart(textWordsKeep(w, k), k, c)
	}
	return textWordsStart(w, k, c)
}

// The words so far, each with a space in front.
func textWordsText(w TextWords) string {
	if w.Inside && (w.Last == textHebrew && w.Mid == textApostrophe || w.Last == textWeekday) {
		return textGrowingText(textWordsKeep(w, 0).Done)
	}
	return textGrowingText(w.Done)
}

// Words for numbers, as in CLDR's rules for spelling them out, apart from the large ones in Lao, which CLDR has in Thai. In front and behind,
// they have a digit that says what they join with: 1 is for a digit, 2 for ten, a hundred and so on. Longer words come before their parts.
//
// In Burmese, the word for two also means year, and 10 years are written like 12. So it has a 3 in front and doesn't join with a ten before it, unless
// that has the ending for it, a 4.
var textNumberWords string = "1ศูนย์1 1หนึ่ง1 1สอง1 1สาม1 1สี่1 1ห้า1 1หก1 1เจ็ด1 1แปด1 1เก้า1 1เอ็ด1 1ยี่1 2สิบ2 2ร้อย2 2พัน2 2หมื่น2 2แสน2 2ล้าน2 " +
	"1ສູນ1 1ໜຶ່ງ1 1ນຶ່ງ1 1ສອງ1 1ສາມ1 1ສີ່1 1ຫ້າ1 1ຫົກ1 1ເຈັດ1 1ແປດ1 1ເກົ້າ1 1ເອັດ1 2ສິບ2 2ຊາວ2 2ຮ້ອຍ2 2ພັນ2 2ໝື່ນ2 2ແສນ2 2ລ້ານ2 " +
	"1សូន្យ1 1ប្រាំមួយ1 1ប្រាំពីរ1 1ប្រាំបី1 1ប្រាំបួន1 1មួយ1 1ពីរ1 1បី1 1បួន1 1ប្រាំ1 2ដប់2 2ម្ភៃ2 2សាមសិប2 2សែសិប2 2ហាសិប2 2ហុកសិប2 2ចិតសិប2 " +
	"2ប៉ែតសិប2 2កៅសិប2 2រយ2 2ពាន់2 2ម៉ឺន2 2សែន2 2លាន2 2កោដិ2 " +
	"1သုည1 1တစ်1 1သုံး1 1လေး1 1ငါး1 1ခြောက်1 1ခုနှစ်1 1ခုနစ်1 1ရှစ်1 1ကိုး1 3နှစ်1 2ဆယ့်4 2ဆယ်2 2ရာ့4 2ရာ2 2ထောင့်4 2ထောင်2 2သောင်း2 2သိန်း2 2သန်း2 2ကုဋေ2"

// Words with a space in front, but now each with one on both sides, so that a word can be replaced without looking at its neighbours.
func textSpaced(words string) string {
	return prelude.DropText(1, strings.Join(prelude.Split(words, " "), "  ")) + " "
}

// The signs that take the places of the digits in `textNumberWords` while a text is worked on. They're never in a word.
func textSignOf(digit string) string {
	return prelude.CharOf(max(0, prelude.CodeOf(digit)-48))
}

// How each number is divided into words, and what it's replaced with.
var textNumbers = prelude.Map(prelude.Split(textNumberWords, " "), func(entry string) prelude.Pair[string, string] {
	word := prelude.TakeText(max(0, prelude.Length(entry)-2), prelude.DropText(1, entry))
	word2 := TextNormalOf(word)
	return prelude.Pair[string, string]{
		First: textSpaced(textWordsText(prelude.Fold(TextCodes(word2), textWordsAdd, TextWords{Done: TextGrowing{}, Held: TextGrowing{}}))),
		Second: textSignOf(prelude.TakeText(1, entry)) + word2 +
			textSignOf(prelude.DropText(max(0, prelude.Length(entry)-1), entry)),
	}
})

// Makes one word out of the words of each number.
func textJoinNumbers(words string) string {
	marked := prelude.Fold(
		textNumbers,
		func(text string, x prelude.Pair[string, string]) string {
			word := x.First
			sign := x.Second
			return strings.Join(prelude.Split(text, word), sign)
		},
		textSpaced(words),
	)
	joined := prelude.Fold(
		[]string{
			"12",
			"32",
			"21",
			"22",
			"41",
			"43",
		},
		func(text string, pair string) string {
			return strings.Join(
				prelude.Split(text, textSignOf(prelude.TakeText(1, pair))+textSignOf(prelude.DropText(1, pair))),
				"",
			)
		},
		marked,
	)
	return prelude.Fold(
		[]string{
			"1",
			"2",
			"3",
			"4",
		},
		func(text string, sign string) string {
			return strings.Join(prelude.Split(text, textSignOf(sign)), " ")
		},
		joined,
	)
}

// The words of a text in small letters and without punctuation, so that quotes can be found in it. A text without words, such as "👍" or
// "?", is returned as it is, because it also says something. The result is only empty if the text was.
func TextPlain(text string) string {
	normal := TextStrip(TextNormalOf(text))
	words := prelude.Fold(TextCodes(normal), textWordsAdd, TextWords{Done: TextGrowing{}, Held: TextGrowing{}})
	var found string
	if words.Southeast {
		found = textJoinNumbers(textWordsText(words))
	} else {
		found = textWordsText(words)
	}
	found2 := strings.Join(
		prelude.Filter(prelude.Split(found, " "), func(word string) bool { return !(word == "") }),
		" ",
	)
	if found2 == "" {
		return normal
	}
	return found2
}
