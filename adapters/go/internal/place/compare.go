package place

import (
	"fmt"
	"strconv"
)

// Text returns the text of a value, if it is one.
func (v Value) Text() string {
	if v.shape != IsText {
		return ""
	}
	return v.text
}

// String returns the value as JSON.
func (v Value) String() string { return string(Write(v, writeValue)) }

func writeValue(to *Writer, v Value) {
	switch v.shape {
	case IsNull:
		to.Null()
	case IsFlag:
		WriteFlag(to, v.flag)
	case IsNumber:
		to.Number(v.text)
	case IsText:
		WriteText(to, v.text)
	case IsList:
		WriteList(writeValue)(to, v.items)
	case IsObject:
		to.Open()
		for i, name := range v.names {
			writeValue(to.Name(name), v.items[i])
		}
		to.Close()
	}
}

// Bytes returns the text so far.
func (to *Writer) Bytes() []byte { return to.text }

// Difference returns the first place where two values differ, and what is there. The order of fields doesn't matter.
func Difference(a, b Value, path string) (at string, first, second Value, differ bool) {
	if a.shape != b.shape || a.flag != b.flag || len(a.items) != len(b.items) || !sameText(a, b) {
		return path, a, b, true
	}
	for i, item := range a.items {
		if a.shape == IsList {
			if at, x, y, differ := Difference(item, b.items[i], fmt.Sprintf("%s[%d]", path, i)); differ {
				return at, x, y, true
			}
			continue
		}
		other, ok := b.Field(a.names[i])
		if !ok {
			return path, a, b, true
		}
		if at, x, y, differ := Difference(item, other, path+"."+a.names[i]); differ {
			return at, x, y, true
		}
	}
	return "", Value{}, Value{}, false
}

func sameText(a, b Value) bool {
	if a.text == b.text || a.shape != IsNumber {
		return a.text == b.text
	}
	x, err := strconv.ParseFloat(a.text, 64)
	y, other := strconv.ParseFloat(b.text, 64)
	return err == nil && other == nil && x == y
}
