// Code generated from core/ by `lake exe render`. DO NOT EDIT.

// # Numbers as text
//
// Values of the application can have decimals, but every language writes and rounds its floating point numbers differently. So here a number is
// the text of its digits. It's always written the way JavaScript writes numbers, but no digit is lost.

package core

import (
	"slices"
	"strconv"

	"github.com/decorumhq/decorum/adapters/go/internal/prelude"
)

// The number that these digits stand for.
func DigitsOf(text string) int64 {
	return prelude.Fold(TextCodes(text), func(n int64, c int64) int64 { return n*10 + max(0, c-48) }, 0)
}

// Whether a code point is one of the digits from 0 to 9.
func isDigit(c int64) bool {
	return 48 <= c && c <= 57
}

// Whether a text has only the digits from 0 to 9, and at least one.
func onlyDigits(text string) bool {
	return !(text == "") && prelude.All(TextCodes(text), isDigit)
}

// The largest whole number that all languages can hold exactly: 2^53 - 1.
var largest int64 = 9007199254740991

// `±0.digits × 10^(up - down)`.
type Numeral struct {
	Negative bool
	// Without zeros at either end. It's empty for zero.
	Digits string
	Up     int64
	Down   int64
}

// NewNumeral returns a value with the defaults of the core for all other fields.
func NewNumeral() Numeral {
	return Numeral{}
}

// How many zeros a text starts with.
func zerosBefore(digits []string) int64 {
	return int64(len(prelude.TakeWhile(digits, func(c string) bool { return c == "0" })))
}

// The number `whole.part × 10^(up - down)`.
func numeralOf(negative bool, whole string, part string, up int64, down int64) Numeral {
	all := whole + part
	digits := prelude.Chars(all)
	front := zerosBefore(digits)
	if front == int64(len(digits)) {
		return Numeral{}
	}
	back := zerosBefore(prelude.Reverse(digits))
	return Numeral{
		Negative: negative,
		Digits:   prelude.TakeText(max(0, max(0, int64(len(digits))-front)-back), prelude.DropText(front, all)),
		Up:       max(0, up+prelude.Length(whole)-min(front, up+prelude.Length(whole))),
		Down:     down + max(0, front-(up+prelude.Length(whole))),
	}
}

// At most 22 zeros.
func zeros(count int64) string {
	return prelude.TakeText(count, "0000000000000000000000")
}

// The number as JavaScript writes it: `1250.5`, `0.000001`, `1e+21`.
func numeralText(n Numeral) string {
	count := prelude.Length(n.Digits)
	var value string
	if count == 1 {
		value = ""
	} else {
		value = "." + prelude.DropText(1, n.Digits)
	}
	first := prelude.TakeText(1, n.Digits) + value
	var size string
	if count == 0 {
		size = "0"
	} else if n.Down < n.Up {
		whole := max(0, n.Up-n.Down)
		if 21 < whole {
			size = first + "e+" + strconv.FormatInt(max(0, whole-1), 10)
		} else if count <= whole {
			size = n.Digits + zeros(max(0, whole-count))
		} else {
			size = prelude.TakeText(whole, n.Digits) + "." + prelude.DropText(whole, n.Digits)
		}
	} else {
		gap := max(0, n.Down-n.Up)
		if 5 < gap {
			size = first + "e-" + strconv.FormatInt(gap+1, 10)
		} else {
			size = "0." + zeros(gap) + n.Digits
		}
	}
	if n.Negative {
		return "-" + size
	}
	return size
}

// The number after an `e`. Zeros before it don't count. Everything above 99999999 is the same, because no text has enough digits to make up
// for it.
func powerOf(digits string) prelude.Option[int64] {
	if !onlyDigits(digits) {
		return prelude.Option[int64]{}
	}
	rest := prelude.DropText(zerosBefore(prelude.Chars(digits)), digits)
	var value int64 = 99999999
	if prelude.Length(rest) <= 8 {
		value = DigitsOf(rest)
	}
	return prelude.Some[int64](value)
}

// What's left of a number from its `e` on, as up and down.
func powerIn(parts []string) prelude.Option[prelude.Pair[int64, int64]] {
	if len(parts) == 0 {
		return prelude.Some(prelude.Pair[int64, int64]{First: 0, Second: 0})
	}
	if !(len(parts) == 0) && !(len(parts[1:]) == 0) && len(parts[1:][1:]) == 0 {
		digits := parts[1:][0]
		return prelude.MapOption(
			powerOf(digits),
			func(n int64) prelude.Pair[int64, int64] { return prelude.Pair[int64, int64]{First: n, Second: 0} },
		)
	}
	if !(len(parts) == 0) && !(len(parts[1:]) == 0) && parts[1:][0] == "+" && !(len(parts[1:][1:]) == 0) &&
		len(parts[1:][1:][1:]) == 0 {
		digits := parts[1:][1:][0]
		return prelude.MapOption(
			powerOf(digits),
			func(n int64) prelude.Pair[int64, int64] { return prelude.Pair[int64, int64]{First: n, Second: 0} },
		)
	}
	if !(len(parts) == 0) && !(len(parts[1:]) == 0) && parts[1:][0] == "-" && !(len(parts[1:][1:]) == 0) &&
		len(parts[1:][1:][1:]) == 0 {
		digits := parts[1:][1:][0]
		return prelude.MapOption(
			powerOf(digits),
			func(n int64) prelude.Pair[int64, int64] { return prelude.Pair[int64, int64]{First: 0, Second: n} },
		)
	}
	return prelude.Option[prelude.Pair[int64, int64]]{}
}

// Whether other languages can read the number, and not as infinite or as zero. The largest number they have starts with 0.17976931348623157 ×
// 10^309, and the smallest one is about 0.5 × 10^-323. Some programs write these two for "no limit".
func numeralIsCommon(n Numeral) bool {
	ordered := func(a string, b string) bool {
		return prelude.First(slices.Sorted(slices.Values([]string{a, b}))) == prelude.Some(a)
	}
	return n.Up < n.Down+309 && n.Down < n.Up+323 ||
		n.Up == n.Down+309 && ordered(n.Digits, "17976931348623157") ||
		n.Down == n.Up+323 && ordered("3", n.Digits)
}

// Reads a number as JSON allows it. Returns `none` for one that isn't common.
func numeralRead(text string) prelude.Option[Numeral] {
	parts := prelude.Pieces(text, "-+.eE")
	negative := prelude.First(parts) == prelude.Some("-")
	parts2 := parts
	if negative {
		parts2 = prelude.Drop(parts, 1)
	}
	if len(parts2) == 0 {
		return prelude.Option[Numeral]{}
	}
	whole := parts2[0]
	rest := parts2[1:]
	if !onlyDigits(whole) || prelude.TakeText(1, whole) == "0" && prelude.Length(whole) != 1 {
		return prelude.Option[Numeral]{}
	}
	part := "0"
	if prelude.First(rest) == prelude.Some(".") {
		part = prelude.First(prelude.Drop(rest, 1)).Or("")
	}
	rest2 := rest
	if prelude.First(rest) == prelude.Some(".") {
		rest2 = prelude.Drop(rest, 2)
	}
	if !onlyDigits(part) ||
		!prelude.MapOption(prelude.First(rest2), func(e string) bool { return e == "e" || e == "E" }).Or(true) {
		return prelude.Option[Numeral]{}
	}
	read := prelude.MapOption(powerIn(rest2), func(x prelude.Pair[int64, int64]) Numeral {
		up := x.First
		down := x.Second
		return numeralOf(negative, whole, part, up, down)
	})
	if read.OK && numeralIsCommon(read.Value) {
		return read
	}
	return prelude.Option[Numeral]{}
}

// In ten-thousandths, rounded, or `none` if it's too large to be compared exactly. Half is rounded up, also below zero.
func numeralFixed(n Numeral) prelude.Option[int64] {
	if n.Digits == "" {
		return prelude.Some[int64](0)
	}
	if n.Up+4 < n.Down {
		return prelude.Some[int64](0)
	}
	keep := max(0, n.Up+4-n.Down)
	if 16 < keep {
		return prelude.Option[int64]{}
	}
	kept := DigitsOf(prelude.TakeText(keep, n.Digits) + zeros(max(0, keep-prelude.Length(n.Digits))))
	rest := prelude.DropText(keep, n.Digits)
	next := DigitsOf(prelude.TakeText(1, rest))
	var up bool
	if n.Negative && rest == "5" {
		up = false
	} else {
		up = 5 <= next
	}
	size := kept
	if up {
		size = kept + 1
	}
	if largest < size {
		return prelude.Option[int64]{}
	}
	var value int64
	if n.Negative {
		value = -size
	} else {
		value = size
	}
	return prelude.Some[int64](value)
}
