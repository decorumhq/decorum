// Package place reads JSON strictly: a field that's missing, unknown, or has the wrong type is an error that says where it is.
// The generated functions of the core use this for their types. The rules are in conformance/README.steps.md.
package place

import (
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"iter"
	"math/big"
	"strings"

	"github.com/decorumhq/decorum/adapters/go/internal/prelude"
)

// Shape is the kind of a JSON value.
type Shape int

const (
	IsNull Shape = iota
	IsFlag
	IsNumber
	IsText
	IsList
	IsObject
)

// Value is a JSON value. Objects keep the order of their fields.
type Value struct {
	shape Shape
	flag  bool
	text  string // Of a text, or of a number as it was written.
	items []Value
	names []string // Of an object. Its values are in items.
}

// How many lists and objects can be inside of each other. A program in Go can't recover once the stack is used up.
const deepest = 128

// Parse reads one JSON value. Halves of surrogate pairs become U+FFFD.
func Parse(data []byte) (Value, error) {
	from := json.NewDecoder(bytes.NewReader(data))
	from.UseNumber()
	value, err := parse(from, 0)
	if err != nil {
		return Value{}, err
	}
	if _, err := from.Token(); err != io.EOF {
		return Value{}, errors.New("there's something after the JSON value")
	}
	return value, nil
}

func parse(from *json.Decoder, deep int) (Value, error) {
	if deep > deepest {
		return Value{}, errors.New("there are too many lists and objects inside of each other")
	}
	token, err := from.Token()
	if err != nil {
		return Value{}, err
	}
	switch token := token.(type) {
	case nil:
		return Value{}, nil
	case bool:
		return Value{shape: IsFlag, flag: token}, nil
	case json.Number:
		return Value{shape: IsNumber, text: token.String()}, nil
	case string:
		return Value{shape: IsText, text: token}, nil
	}
	out := Value{shape: IsList}
	if token == json.Delim('{') {
		out.shape = IsObject
	}
	for from.More() {
		if out.shape == IsObject {
			name, err := from.Token()
			if err != nil {
				return Value{}, err
			}
			out.names = append(out.names, name.(string))
		}
		item, err := parse(from, deep+1)
		if err != nil {
			return Value{}, err
		}
		out.items = append(out.items, item)
	}
	_, err = from.Token()
	return out, err
}

// Field returns a field of an object. If there are two with this name, the last one counts.
func (v Value) Field(name string) (Value, bool) {
	for i := len(v.names) - 1; i >= 0; i-- {
		if v.names[i] == name {
			return v.items[i], true
		}
	}
	return Value{}, false
}

// Place is a JSON value, and where it was. The first error is kept, and everything read after it is worthless.
type Place struct {
	value Value
	path  string
	err   *error
}

// Read reads a value with one of the generated functions. The name is what errors call the whole value.
func Read[T any](value Value, name string, read func(Place) T) (T, error) {
	var err error
	out := read(Place{value, name, &err})
	return out, err
}

func (at Place) fail(why string) {
	if *at.err == nil {
		*at.err = fmt.Errorf("%s: %s", at.path, why)
	}
}

// Shape returns the kind of the value.
func (at Place) Shape() Shape { return at.value.shape }

// Number returns a number the way it was written.
func (at Place) Number() string { return at.value.text }

// Fields goes through the fields of an object. If there are two with one name, only the last one counts.
func (at Place) Fields() iter.Seq2[string, Place] {
	return func(yield func(string, Place) bool) {
		last := map[string]int{}
		for i, name := range at.value.names {
			last[name] = i
		}
		for i, name := range at.value.names {
			if last[name] == i && !yield(name, Place{at.value.items[i], at.path + "." + name, at.err}) {
				return
			}
		}
	}
}

// Only allows no other fields than these.
func (at Place) Only(names ...string) {
	if at.value.shape != IsObject {
		at.fail("expected an object")
		return
	}
fields:
	for _, field := range at.value.names {
		for _, name := range names {
			if name == field {
				continue fields
			}
		}
		at.fail(`there is no field "` + field + `"`)
	}
}

// OneOf reads one of these texts.
func (at Place) OneOf(names ...string) string {
	if at.value.shape == IsText {
		for _, name := range names {
			if name == at.value.text {
				return name
			}
		}
	}
	at.fail(`expected "` + strings.Join(names, `" or "`) + `"`)
	return ""
}

// Kind reads the kind of a union, which is one of these.
func (at Place) Kind(names ...string) string {
	return Field(at, "kind", func(at Place) string { return at.OneOf(names...) })
}

// Field reads a field that has to be there.
func Field[T any](at Place, name string, read func(Place) T) T {
	var none T
	if at.value.shape != IsObject {
		at.fail("expected an object")
		return none
	}
	if value, ok := at.value.Field(name); ok {
		return read(Place{value, at.path + "." + name, at.err})
	}
	at.fail(`the field "` + name + `" is missing`)
	return none
}

// FieldOr reads a field that has a default.
func FieldOr[T any](at Place, name string, read func(Place) T, other T) T {
	if value, ok := at.value.Field(name); ok {
		return read(Place{value, at.path + "." + name, at.err})
	}
	return other
}

// Item reads an item of a list.
func Item[T any](at Place, i int, read func(Place) T) T {
	if at.value.shape != IsList || i >= len(at.value.items) {
		var none T
		at.fail(fmt.Sprintf("the item %d is missing", i))
		return none
	}
	return read(Place{at.value.items[i], fmt.Sprintf("%s[%d]", at.path, i), at.err})
}

const most = 1<<53 - 1

func whole(at Place, least int64) int64 {
	if at.value.shape == IsNumber {
		// "1.0" and "1e3" are whole numbers as well. A large exponent would take forever.
		text := at.value.text
		if i := strings.IndexAny(text, "eE"); i < 0 || len(text)-i < 5 {
			if n, ok := new(big.Rat).SetString(text); ok && n.IsInt() && n.Num().IsInt64() {
				if n := n.Num().Int64(); least <= n && n <= most {
					return n
				}
			}
		}
	}
	at.fail(fmt.Sprintf("expected a whole number from %d to %d", least, most))
	return 0
}

// Nat reads a whole number that isn't negative.
func Nat(at Place) int64 { return whole(at, 0) }

// Int reads a whole number.
func Int(at Place) int64 { return whole(at, -most) }

// Flag reads true or false.
func Flag(at Place) bool {
	if at.value.shape != IsFlag {
		at.fail("expected true or false")
	}
	return at.value.flag
}

// Text reads a text.
func Text(at Place) string {
	if at.value.shape != IsText {
		at.fail("expected a text")
		return ""
	}
	return at.value.text
}

// List reads a list.
func List[T any](read func(Place) T) func(Place) []T {
	return func(at Place) []T {
		if at.value.shape != IsList {
			at.fail("expected a list")
			return nil
		}
		out := make([]T, len(at.value.items))
		for i := range out {
			out[i] = Item(at, i, read)
		}
		return out
	}
}

// Option reads a value that can be null.
func Option[T any](read func(Place) T) func(Place) prelude.Option[T] {
	return func(at Place) prelude.Option[T] {
		if at.value.shape == IsNull {
			return prelude.Option[T]{}
		}
		return prelude.Some(read(at))
	}
}

// Pair reads a list with two items.
func Pair[A, B any](first func(Place) A, second func(Place) B) func(Place) prelude.Pair[A, B] {
	return func(at Place) prelude.Pair[A, B] {
		if at.value.shape != IsList || len(at.value.items) != 2 {
			at.fail("expected a list with two items")
			return prelude.Pair[A, B]{}
		}
		return prelude.Pair[A, B]{First: Item(at, 0, first), Second: Item(at, 1, second)}
	}
}
