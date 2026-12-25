// Package prelude has the types and operations of the core that Go doesn't have. They're written by hand and not proved.
// `lake exe operations` checks them against the results from Lean, with unusual arguments.
package prelude

import (
	"fmt"
	"strings"
	"unicode/utf8"
)

// Unreachable is the message of a panic in a branch that Lean has proved can't be reached.
const Unreachable = "decorum: unreachable branch reached; a value did not match its type"

// Option is a value, or none if OK is false.
type Option[T any] struct {
	Value T
	OK    bool
}

// Some returns an option with a value.
func Some[T any](value T) Option[T] { return Option[T]{value, true} }

// Or returns the value, or another one if there's none.
func (o Option[T]) Or(other T) T {
	if o.OK {
		return o.Value
	}
	return other
}

// OrElse returns the first of two options that has a value.
func (o Option[T]) OrElse(other Option[T]) Option[T] {
	if o.OK {
		return o
	}
	return other
}

// List returns a list with the value, or an empty one.
func (o Option[T]) List() []T {
	if o.OK {
		return []T{o.Value}
	}
	return nil
}

// Pair is two values.
type Pair[A, B any] struct {
	First  A
	Second B
}

// Is reports whether a union has the constructor C.
func Is[C any](value any) bool {
	_, ok := value.(C)
	return ok
}

// Copy returns a pointer to a copy.
func Copy[T any](value *T) *T {
	next := *value
	return &next
}

// Div divides natural numbers. It rounds down, and dividing by zero gives zero.
func Div(a, b int64) int64 {
	if b == 0 {
		return 0
	}
	return a / b
}

// Mod is the remainder of Div. With zero as the divisor, it's the number itself.
func Mod(a, b int64) int64 {
	if b == 0 {
		return a
	}
	return a % b
}

// Has reports whether part occurs in text. An empty part never does.
func Has(text, part string) bool { return part != "" && strings.Contains(text, part) }

// Split splits a text at every mark. With an empty mark, the text isn't split.
func Split(text, mark string) []string {
	if mark == "" {
		return []string{text}
	}
	return strings.Split(text, mark)
}

// Lower only changes the letters from A to Z.
func Lower(text string) string {
	return strings.Map(func(r rune) rune {
		if 'A' <= r && r <= 'Z' {
			return r + 'a' - 'A'
		}
		return r
	}, text)
}

// Chars returns each code point as a text of its own.
func Chars(text string) []string {
	out := make([]string, 0, len(text))
	for len(text) > 0 {
		_, size := utf8.DecodeRuneInString(text)
		out = append(out, text[:size])
		text = text[size:]
	}
	return out
}

// CodeOf returns the number of the first code point, or 0 for an empty text.
func CodeOf(text string) int64 {
	for _, r := range text {
		return int64(r)
	}
	return 0
}

// CharOf returns the code point with this number. If there's none, as for halves of surrogate pairs, it's U+0000.
func CharOf(code int64) string {
	if code > utf8.MaxRune || !utf8.ValidRune(rune(code)) {
		return "\x00"
	}
	return string(rune(code))
}

// Length returns how many code points a text has.
func Length(text string) int64 { return int64(utf8.RuneCountInString(text)) }

// place returns where the code point number n starts, or the length of the text if it has fewer.
func place(n int64, text string) int {
	for i := range text {
		if n == 0 {
			return i
		}
		n--
	}
	return len(text)
}

// TakeText returns the first n code points.
func TakeText(n int64, text string) string { return text[:place(n, text)] }

// DropText returns what comes after the first n code points.
func DropText(n int64, text string) string { return text[place(n, text):] }

// Pieces cuts a text before and after each code point that is in marks.
func Pieces(text, marks string) []string {
	var out []string
	for text != "" {
		at := strings.IndexAny(text, marks)
		if at < 0 {
			return append(out, text)
		}
		if at > 0 {
			out = append(out, text[:at])
		}
		_, size := utf8.DecodeRuneInString(text[at:])
		out = append(out, text[at:at+size])
		text = text[at+size:]
	}
	return out
}

// Tokens cuts a JSON text into texts with their quotes, the marks {}[]:, and whatever is between them.
func Tokens(json string) []string {
	isMark := func(c byte) bool { return strings.IndexByte("{}[]:,", c) >= 0 }
	var out []string
	for at := 0; json != ""; json, at = json[at:], 0 {
		first := json[0]
		at++
		if first == '"' {
			// It ends behind the next quote, or in front of a control character.
			for at < len(json) && json[at] != '"' && json[at] >= 32 {
				if json[at] == '\\' && at+1 < len(json) && json[at+1] >= 32 {
					at++
				}
				at++
			}
			if at < len(json) && json[at] == '"' {
				at++
			}
		} else if !isMark(first) {
			for at < len(json) && json[at] != '"' && !isMark(json[at]) {
				at++
			}
		}
		out = append(out, json[:at])
	}
	return out
}

// Quote returns the text as a JSON string with its quotes. The package encoding/json escapes more than that.
func Quote(text string) string {
	var out strings.Builder
	out.Grow(len(text) + 2)
	out.WriteByte('"')
	from := 0
	for i := range len(text) {
		c := text[i]
		if c >= 32 && c != '"' && c != '\\' {
			continue
		}
		out.WriteString(text[from:i])
		from = i + 1
		if short := strings.IndexByte("\"\\\n\r\t\b\f", c); short >= 0 {
			out.WriteByte('\\')
			out.WriteByte("\"\\nrtbf"[short])
		} else {
			fmt.Fprintf(&out, "\\u%04x", c)
		}
	}
	out.WriteString(text[from:])
	out.WriteByte('"')
	return out.String()
}

// ByteAt returns the number of the character at a place of an ASCII text, or 0 behind the end.
func ByteAt(table string, i int64) int64 {
	if i >= int64(len(table)) {
		return 0
	}
	return int64(table[i])
}

func Map[A, B any](list []A, f func(A) B) []B {
	out := make([]B, len(list))
	for i, item := range list {
		out[i] = f(item)
	}
	return out
}

func Filter[A any](list []A, f func(A) bool) []A {
	var out []A
	for _, item := range list {
		if f(item) {
			out = append(out, item)
		}
	}
	return out
}

// FilterMap keeps the results that have a value.
func FilterMap[A, B any](list []A, f func(A) Option[B]) []B {
	var out []B
	for _, item := range list {
		if b := f(item); b.OK {
			out = append(out, b.Value)
		}
	}
	return out
}

// Zip has the items at the same places of two lists, up to the end of the shorter one.
func Zip[A, B any](a []A, b []B) []Pair[A, B] {
	var out []Pair[A, B]
	for i := range min(len(a), len(b)) {
		out = append(out, Pair[A, B]{First: a[i], Second: b[i]})
	}
	return out
}

func FlatMap[A, B any](list []A, f func(A) []B) []B {
	var out []B
	for _, item := range list {
		out = append(out, f(item)...)
	}
	return out
}

func All[A any](list []A, f func(A) bool) bool {
	for _, item := range list {
		if !f(item) {
			return false
		}
	}
	return true
}

func Find[A any](list []A, f func(A) bool) Option[A] {
	for _, item := range list {
		if f(item) {
			return Some(item)
		}
	}
	return Option[A]{}
}

// FindSome returns the first result that has a value.
func FindSome[A, B any](list []A, f func(A) Option[B]) Option[B] {
	for _, item := range list {
		if b := f(item); b.OK {
			return b
		}
	}
	return Option[B]{}
}

// TakeWhile returns the items before the first one that doesn't pass.
func TakeWhile[A any](list []A, f func(A) bool) []A {
	for i, item := range list {
		if !f(item) {
			return list[:i:i]
		}
	}
	return list
}

func Fold[A, B any](list []A, f func(B, A) B, start B) B {
	for _, item := range list {
		start = f(start, item)
	}
	return start
}

func Reverse[A any](list []A) []A {
	out := make([]A, len(list))
	for i, item := range list {
		out[len(list)-1-i] = item
	}
	return out
}

func First[A any](list []A) Option[A] {
	if len(list) == 0 {
		return Option[A]{}
	}
	return Some(list[0])
}

func Last[A any](list []A) Option[A] {
	if len(list) == 0 {
		return Option[A]{}
	}
	return Some(list[len(list)-1])
}

func Take[A any](list []A, n int64) []A {
	n = min(n, int64(len(list)))
	return list[:n:n]
}
func Drop[A any](list []A, n int64) []A { return list[min(n, int64(len(list))):] }

func MapOption[A, B any](o Option[A], f func(A) B) Option[B] {
	if o.OK {
		return Some(f(o.Value))
	}
	return Option[B]{}
}

// Then applies a function that returns an option itself.
func Then[A, B any](o Option[A], f func(A) Option[B]) Option[B] {
	if o.OK {
		return f(o.Value)
	}
	return Option[B]{}
}

func EqualOptions[A any](a, b Option[A], equal func(A, A) bool) bool {
	return a.OK == b.OK && (!a.OK || equal(a.Value, b.Value))
}

func EqualPairs[A, B any](a, b Pair[A, B], first func(A, A) bool, second func(B, B) bool) bool {
	return first(a.First, b.First) && second(a.Second, b.Second)
}
