// Code generated from core/ by `lake exe render`. DO NOT EDIT.

// # Texts that grow piece by piece
//
// In most languages, `text ++ piece` copies the whole text. Done for every character of a long text, that takes minutes. So the
// pieces are collected in blocks of 64, and those in blocks again, and only the last ones are copied.

package core

import (
	"slices"
	"strings"

	"github.com/decorumhq/decorum/adapters/go/internal/prelude"
)

// Pieces of a text in the order in which they were added.
type TextGrowing struct {
	// Full blocks of blocks.
	Full   [][][]string
	Blocks [][]string
	Recent []string
}

// NewTextGrowing returns a value with the defaults of the core for all other fields.
func NewTextGrowing() TextGrowing {
	return TextGrowing{}
}

// Adds a piece at the end.
func textGrowingAdd(g TextGrowing, piece string) TextGrowing {
	if int64(len(g.Recent)) < 64 {
		next := g
		next.Recent = slices.Concat(g.Recent, []string{piece})
		return next
	}
	if int64(len(g.Blocks)) < 64 {
		next := g
		next.Blocks = slices.Concat(g.Blocks, [][]string{g.Recent})
		next.Recent = []string{piece}
		return next
	}
	return TextGrowing{
		Full:   slices.Concat(g.Full, [][][]string{g.Blocks}),
		Blocks: [][]string{g.Recent},
		Recent: []string{piece},
	}
}

// All pieces in their order.
func textGrowingPieces(g TextGrowing) []string {
	return slices.Concat(
		prelude.FlatMap(
			slices.Concat(prelude.FlatMap(g.Full, func(blocks [][]string) [][]string { return blocks }), g.Blocks),
			func(block []string) []string { return block },
		),
		g.Recent,
	)
}

// All pieces as one text.
func textGrowingText(g TextGrowing) string {
	return strings.Join(textGrowingPieces(g), "")
}

// Whether there are no pieces. The last one is always in `Recent`.
func textGrowingIsEmpty(g TextGrowing) bool {
	return len(g.Recent) == 0
}
