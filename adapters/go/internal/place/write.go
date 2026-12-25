package place

import (
	"strconv"

	"github.com/decorumhq/decorum/adapters/go/internal/prelude"
)

// Writer builds a JSON text.
type Writer struct {
	text []byte
	// Whether something has to be separated from what comes next.
	comma bool
}

// Write writes a value with one of the generated functions.
func Write[T any](value T, write func(*Writer, T)) []byte {
	to := &Writer{}
	write(to, value)
	return to.text
}

func (to *Writer) raw(text string) {
	if to.comma {
		to.text = append(to.text, ',')
	}
	to.text = append(to.text, text...)
	to.comma = true
}

func (to *Writer) open(mark string)  { to.raw(mark); to.comma = false }
func (to *Writer) close(mark string) { to.comma = false; to.raw(mark) }

// Open starts an object, and Close ends it.
func (to *Writer) Open()  { to.open("{") }
func (to *Writer) Close() { to.close("}") }

// Name writes the name of a field. Its value comes next.
func (to *Writer) Name(name string) *Writer {
	WriteText(to, name)
	to.text = append(to.text, ':')
	to.comma = false
	return to
}

func (to *Writer) Null() { to.raw("null") }

// Number writes a number that's already a text.
func (to *Writer) Number(text string) { to.raw(text) }

func WriteInt(to *Writer, n int64)      { to.raw(strconv.FormatInt(n, 10)) }
func WriteFlag(to *Writer, flag bool)   { to.raw(strconv.FormatBool(flag)) }
func WriteText(to *Writer, text string) { to.raw(quote(text)) }

// quote escapes what JSON doesn't allow in a text, and nothing else.
func quote(text string) string {
	const hex = "0123456789abcdef"
	out := make([]byte, 0, len(text)+2)
	out = append(out, '"')
	for i := range len(text) {
		switch c := text[i]; {
		case c == '"' || c == '\\':
			out = append(out, '\\', c)
		case c == '\n':
			out = append(out, '\\', 'n')
		case c < ' ':
			out = append(out, '\\', 'u', '0', '0', hex[c>>4], hex[c&15])
		default:
			out = append(out, c)
		}
	}
	return string(append(out, '"'))
}

func WriteList[T any](write func(*Writer, T)) func(*Writer, []T) {
	return func(to *Writer, list []T) {
		to.open("[")
		for _, item := range list {
			write(to, item)
		}
		to.close("]")
	}
}

func WriteOption[T any](write func(*Writer, T)) func(*Writer, prelude.Option[T]) {
	return func(to *Writer, o prelude.Option[T]) {
		if o.OK {
			write(to, o.Value)
		} else {
			to.Null()
		}
	}
}

func WritePair[A, B any](first func(*Writer, A), second func(*Writer, B)) func(*Writer, prelude.Pair[A, B]) {
	return func(to *Writer, pair prelude.Pair[A, B]) {
		to.open("[")
		first(to, pair.First)
		second(to, pair.Second)
		to.close("]")
	}
}

// Again reads a value and writes it again.
func Again[T any](read func(Place) T, write func(*Writer, T)) func(Place, *Writer) {
	return func(at Place, to *Writer) {
		if value := read(at); *at.err == nil {
			write(to, value)
		}
	}
}
