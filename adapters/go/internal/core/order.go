// Code generated from core/ by `lake exe render`. DO NOT EDIT.

// # Working things out in order
//
// Facts need each other, and what is known was made from other things that are known. If two facts both need two
// others, which both need two more, the number of paths doubles with every level. Definitions like `todo` follow
// every path, because that is the simplest way to say what they mean. Right after such a definition comes a faster
// one, with a theorem that both always give the same result. The theorem is marked with `@[csimp]`, so Lean compiles
// the faster one, and `Render.Extract` translates it.
//
// The faster ones first sort the names, so that each comes after everything it needs. Then a single loop is enough, in
// which every name is worked out once.

package core

import (
	"slices"

	"github.com/decorumhq/decorum/adapters/go/internal/prelude"
)

// A name and the names that it needs.
type Links struct {
	Name  string
	Needs []string
}

type Web = []Links

// `Names` are sorted: each comes after everything it needs. `Left` has the ones that are still missing
// something.
type Order struct {
	Names []string
	Left  Web
}

// NewOrder returns a value with the defaults of the core for all other fields.
func NewOrder() Order {
	return Order{}
}

// Goes through everything in `Left` once. The next time, it goes through the rest in the opposite direction, so
// it's fast no matter if a list starts or ends with what the others need.
func orderPass(o Order) Order {
	next := o
	next.Left = []Links{}
	return prelude.Fold(
		o.Left,
		func(o2 Order, x Links) Order {
			if prelude.All(x.Needs, func(n string) bool { return slices.Contains(o2.Names, n) }) {
				next2 := o2
				next2.Names = slices.Concat(o2.Names, []string{x.Name})
				return next2
			}
			next2 := o2
			next2.Left = slices.Concat([]Links{x}, o2.Left)
			return next2
		},
		next,
	)
}

// Sorts the names of `Web`. The ones in `Left` need themselves, directly or through others, or they need such a
// name.
func webOrder(web Web) Order {
	return prelude.Fold(
		web,
		func(o Order, x Links) Order {
			if len(o.Left) == 0 {
				return o
			}
			return orderPass(o)
		},
		Order{Left: web},
	)
}

// `Names` without the ones in `Seen` and without repeats.
func unseen(seen []string, names []string) []string {
	return prelude.Fold(
		names,
		func(all []string, x string) []string {
			if slices.Contains(seen, x) || slices.Contains(all, x) {
				return all
			}
			return slices.Concat(all, []string{x})
		},
		[]string{},
	)
}
