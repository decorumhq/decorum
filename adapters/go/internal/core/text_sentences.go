// Code generated from core/ by `lake exe render`. DO NOT EDIT.

// # The sentences of a text
//
// What the model writes is said sentence by sentence, while the rest is still being written. The rules are those of Unicode (UAX 29).

package core

import (
	"github.com/decorumhq/decorum/adapters/go/internal/prelude"
)

var textAttachedMark int64 = 4

var textSpaceBetween int64 = 5

var textSmallLetter int64 = 6

var textCapital int64 = 7

var textOtherLetter int64 = 8

var textNumber int64 = 9

// A point, which can also belong to an abbreviation.
var textPoint int64 = 10

// A comma and the like.
var textGoingOn int64 = 11

// A question mark and the like.
var textEnding int64 = 12

// Quotes and brackets that close.
var textClosing int64 = 13

func textIsLineBreak(k int64) bool {
	return 1 <= k && k <= 3
}

func textIsEnd(k int64) bool {
	return k == textPoint || k == textEnding
}

// Where in a sentence we are.
type TextPlace string

const (
	TextPlaceInside TextPlace = "inside"
	// Behind a mark that can end it, behind the quotes after the mark, and behind the spaces after those.
	TextPlaceMark    TextPlace = "mark"
	TextPlaceClosing TextPlace = "closing"
	TextPlaceSpace   TextPlace = "space"
	// Behind a point and something that isn't a letter. If a small letter comes next, the sentence goes on.
	TextPlaceUnsure TextPlace = "unsure"
)

// A text that is being divided into sentences.
type TextSentences struct {
	Done TextGrowing
	// The last sentence, which can go on.
	Current TextGrowing
	Empty   bool
	// What belongs to the next sentence, unless a small letter comes.
	Tail  TextGrowing
	Place TextPlace
	// Whether the last mark was a point.
	Abbreviated bool
	Before      int64
	Last        int64
}

// NewTextSentences returns a value with the defaults of the core for all other fields.
func NewTextSentences() TextSentences {
	return TextSentences{
		Done:    TextGrowing{},
		Current: TextGrowing{},
		Empty:   true,
		Tail:    TextGrowing{},
		Place:   TextPlaceInside,
	}
}

// Adds a character to the last sentence.
func textSentencesPut(s TextSentences, k int64, c string) TextSentences {
	var g TextGrowing
	if textGrowingIsEmpty(s.Tail) {
		g = s.Current
	} else {
		g = textGrowingAdd(s.Current, textGrowingText(s.Tail))
	}
	var place_ TextPlace
	if textIsEnd(k) {
		place_ = TextPlaceMark
	} else if s.Place == TextPlaceInside || s.Place == TextPlaceUnsure {
		place_ = TextPlaceInside
	} else if k == textClosing {
		place_ = TextPlaceClosing
	} else if k == textSpaceBetween {
		place_ = TextPlaceSpace
	} else {
		place_ = TextPlaceInside
	}
	abbreviated := s.Abbreviated
	if textIsEnd(k) {
		abbreviated = k == textPoint
	}
	next := s
	next.Current = textGrowingAdd(g, c)
	next.Empty = false
	next.Tail = TextGrowing{}
	next.Place = place_
	next.Abbreviated = abbreviated
	next.Before = s.Last
	next.Last = k
	return next
}

// Ends the last sentence.
func textSentencesCut(s TextSentences) TextSentences {
	var done TextGrowing
	if s.Empty {
		done = s.Done
	} else {
		done = textGrowingAdd(s.Done, textGrowingText(s.Current))
	}
	next := s
	next.Done = done
	next.Current = s.Tail
	next.Empty = textGrowingIsEmpty(s.Tail)
	next.Tail = TextGrowing{}
	next.Place = TextPlaceInside
	return next
}

// Whether the sentence goes on behind a mark, the quotes after it, or spaces.
func textSentencesContinues(s TextSentences, k int64) bool {
	return s.Place == TextPlaceMark && s.Abbreviated &&
		(k == textNumber || k == textCapital && (s.Before == textCapital || s.Before == textSmallLetter)) ||
		k == textGoingOn ||
		textIsEnd(k) ||
		k == textSpaceBetween ||
		textIsLineBreak(k) ||
		s.Place != TextPlaceSpace && k == textClosing ||
		s.Abbreviated && k == textSmallLetter
}

func textSentencesAdd(s TextSentences, code int64) TextSentences {
	k := textDigitAt(textBreakRows, textBreakClass(code)+1)
	c := prelude.CharOf(code)
	if s.Last == 1 && k == 2 {
		next := s
		next.Current = textGrowingAdd(s.Current, c)
		next.Last = k
		return next
	}
	s2 := s
	if textIsLineBreak(s.Last) {
		src := textSentencesCut(s)
		next := src
		next.Before = 0
		next.Last = 0
		s2 = next
	}
	if k == textAttachedMark && !s2.Empty {
		if textGrowingIsEmpty(s2.Tail) {
			next := s2
			next.Current = textGrowingAdd(s2.Current, c)
			return next
		}
		next := s2
		next.Tail = textGrowingAdd(s2.Tail, c)
		return next
	}
	switch s2.Place {
	case TextPlaceInside:
		return textSentencesPut(s2, k, c)
	case TextPlaceUnsure:
		if k == textSmallLetter {
			return textSentencesPut(s2, k, c)
		}
		if k == textOtherLetter || k == textCapital || textIsLineBreak(k) || textIsEnd(k) {
			return textSentencesPut(textSentencesCut(s2), k, c)
		}
		next := s2
		next.Tail = textGrowingAdd(s2.Tail, c)
		next.Before = s2.Last
		next.Last = k
		return next
	default:
		if textSentencesContinues(s2, k) {
			return textSentencesPut(s2, k, c)
		}
		if s2.Abbreviated && k != textOtherLetter && k != textCapital {
			next := s2
			next.Tail = textGrowingAdd(TextGrowing{}, c)
			next.Place = TextPlaceUnsure
			next.Before = s2.Last
			next.Last = k
			return next
		}
		return textSentencesPut(textSentencesCut(s2), k, c)
	}
}

// Splits a stream of text into sentences, so that each one can be said as soon as it's complete.
type TextStream struct {
	// Empty lines before the sentence that is still open.
	Blank   TextGrowing
	Current TextSentences
}

// NewTextStream returns a value with the defaults of the core for all other fields.
func NewTextStream() TextStream {
	return TextStream{
		Blank: TextGrowing{},
		Current: TextSentences{
			Done:    TextGrowing{},
			Current: TextGrowing{},
			Empty:   true,
			Tail:    TextGrowing{},
			Place:   TextPlaceInside,
		},
	}
}

// Adds empty lines to the sentence that follows them.
func textWhole(blank TextGrowing, sentences []string) prelude.Pair[TextGrowing, TextGrowing] {
	return prelude.Fold(
		sentences,
		func(x prelude.Pair[TextGrowing, TextGrowing], sentence string) prelude.Pair[TextGrowing, TextGrowing] {
			blank2 := x.First
			out := x.Second
			if TextStrip(sentence) == "" {
				return prelude.Pair[TextGrowing, TextGrowing]{
					First:  textGrowingAdd(blank2, sentence),
					Second: out,
				}
			}
			return prelude.Pair[TextGrowing, TextGrowing]{
				First:  TextGrowing{},
				Second: textGrowingAdd(out, textGrowingText(textGrowingAdd(blank2, sentence))),
			}
		},
		prelude.Pair[TextGrowing, TextGrowing]{First: blank, Second: TextGrowing{}},
	)
}

// Adds text, and returns the sentences that are certain to be complete now.
func TextStreamPush(s TextStream, text string) prelude.Pair[TextStream, []string] {
	current := prelude.Fold(TextCodes(text), textSentencesAdd, s.Current)
	var current2 TextSentences
	if textGrowingIsEmpty(current.Tail) {
		current2 = current
	} else {
		current2 = textSentencesCut(current)
	}
	value := textWhole(s.Blank, textGrowingPieces(current2.Done))
	blank := value.First
	out := value.Second
	next := current2
	next.Done = TextGrowing{}
	return prelude.Pair[TextStream, []string]{
		First:  TextStream{Blank: blank, Current: next},
		Second: textGrowingPieces(out),
	}
}

// What is left at the end of the stream.
func TextStreamFinish(s TextStream) []string {
	rest := textGrowingText(s.Blank) + textGrowingText(s.Current.Current)
	if TextStrip(rest) == "" {
		return []string{}
	}
	return []string{rest}
}
