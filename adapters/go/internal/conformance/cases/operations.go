// Code generated from core/ by `lake exe render`. DO NOT EDIT.

// # One function for each basic operation
//
// They're printed for every language like the core itself, next to its tests. `lake exe operations` calls each of them with all
// combinations of unusual arguments, and every language has to give the same results. A function that's added here is
// tested everywhere without another line.
//
// The second half is about how the code is written rather than about one operation: patterns, names, and variables that get their
// value later.

package cases

import (
	"slices"
	"strconv"
	"strings"

	. "github.com/decorumhq/decorum/adapters/go/internal/core"
	"github.com/decorumhq/decorum/adapters/go/internal/place"
	"github.com/decorumhq/decorum/adapters/go/internal/prelude"
)

func OperationsNot(a bool) bool {
	return !a
}

func OperationsAnd(a bool, b bool) bool {
	return a && b
}

func OperationsOr(a bool, b bool) bool {
	return a || b
}

func OperationsEq(a int64, b int64) bool {
	return a == b
}

func OperationsEqInt(a int64, b int64) bool {
	return a == b
}

func OperationsEqText(a string, b string) bool {
	return a == b
}

func OperationsEqEnum(a Trust, b Trust) bool {
	return a == b
}

func OperationsEqOption(a prelude.Option[string], b prelude.Option[string]) bool {
	return a == b
}

func OperationsEqList(a []string, b []string) bool {
	return slices.Equal(a, b)
}

func OperationsEqPair(
	a prelude.Pair[string, prelude.Option[int64]],
	b prelude.Pair[string, prelude.Option[int64]],
) bool {
	return a == b
}

func OperationsEqUnion(a Test, b Test) bool {
	return a == b
}

func OperationsEqStructure(a Need, b Need) bool {
	return a == b
}

func OperationsNe(a int64, b int64) bool {
	return a != b
}

func OperationsNeText(a string, b string) bool {
	return a != b
}

func OperationsNeOption(a prelude.Option[Need], b prelude.Option[Need]) bool {
	return a != b
}

func OperationsNeList(a []prelude.Option[int64], b []prelude.Option[int64]) bool {
	return !slices.Equal(a, b)
}

func OperationsLt(a int64, b int64) bool {
	return a < b
}

func OperationsLtInt(a int64, b int64) bool {
	return a < b
}

func OperationsLe(a int64, b int64) bool {
	return a <= b
}

func OperationsLeInt(a int64, b int64) bool {
	return a <= b
}

func OperationsAdd(a int64, b int64) int64 {
	return a + b
}

func OperationsAddInt(a int64, b int64) int64 {
	return a + b
}

func OperationsMul(a int64, b int64) int64 {
	return a * b
}

func OperationsMulInt(a int64, b int64) int64 {
	return a * b
}

func OperationsMin(a int64, b int64) int64 {
	return min(a, b)
}

func OperationsMinInt(a int64, b int64) int64 {
	return min(a, b)
}

func OperationsMax(a int64, b int64) int64 {
	return max(a, b)
}

func OperationsMaxInt(a int64, b int64) int64 {
	return max(a, b)
}

func OperationsSub(a int64, b int64) int64 {
	return max(0, a-b)
}

func OperationsDiv(a int64, b int64) int64 {
	return prelude.Div(a, b)
}

func OperationsMod(a int64, b int64) int64 {
	return prelude.Mod(a, b)
}

func OperationsIntSub(a int64, b int64) int64 {
	return a - b
}

func OperationsIntNeg(a int64) int64 {
	return -a
}

func OperationsNatToInt(a int64, b int64) int64 {
	return a - b
}

var OperationsLargest int64 = 9007199254740991

func OperationsStrAppend(a string, b string) string {
	return a + "-" + b
}

func OperationsStrIsEmpty(a string) bool {
	return a == ""
}

func OperationsStrJoin(parts []string, mark string) string {
	return strings.Join(parts, mark)
}

func OperationsStrSplit(text string, mark string) []string {
	return prelude.Split(text, mark)
}

func OperationsStrContains(text string, part string) bool {
	return prelude.Has(text, part)
}

func OperationsStrLower(text string) string {
	return prelude.Lower(text)
}

func OperationsStrTrim(text string) string {
	return strings.Trim(text, " \t\n\r")
}

func OperationsStrChars(text string) []string {
	return prelude.Chars(text)
}

func OperationsStrCode(text string) int64 {
	return prelude.CodeOf(text)
}

func OperationsStrOfCode(n int64) string {
	return prelude.CharOf(n)
}

// The numbers of all characters that a text can start with, there and back.
func OperationsStrCodes(text string) string {
	return strings.Join(
		prelude.Map(prelude.Chars(text), func(c string) string { return prelude.CharOf(prelude.CodeOf(c)) }),
		"",
	)
}

func OperationsStrLength(text string) int64 {
	return prelude.Length(text)
}

// What's in front of a place and behind it. For most texts, the last number is too large.
func OperationsStrParts(text string) []prelude.Pair[string, string] {
	return prelude.Map(
		[]int64{
			0,
			1,
			2,
			3,
			4,
			5,
			9007199254740991,
		},
		func(n int64) prelude.Pair[string, string] {
			return prelude.Pair[string, string]{
				First:  prelude.TakeText(n, text),
				Second: prelude.DropText(n, text),
			}
		},
	)
}

func OperationsStrPieces(text string, marks string) []string {
	return prelude.Pieces(text, marks)
}

func OperationsStrTokens(json string) []string {
	return prelude.Tokens(json)
}

func OperationsStrQuote(text string) string {
	return prelude.Quote(text)
}

// Only for ASCII, like the operation itself.
func OperationsStrByte(table string, i int64) int64 {
	if prelude.All(prelude.Chars(table), func(c string) bool { return prelude.CodeOf(c) < 128 }) {
		return prelude.ByteAt(table, i)
	}
	return 0
}

func OperationsStrSorted(texts []string) []string {
	return slices.Sorted(slices.Values(texts))
}

func OperationsStrOfNat(n int64) string {
	return strconv.FormatInt(n, 10)
}

func OperationsStrOfInt(n int64) string {
	return strconv.FormatInt(n, 10)
}

// The characters that some language would treat in a special way.
var OperationsStrange string = "\"'\\/\n\r\t$&${x}#{x}{x}%s`<&>?? é日本😀 "

func OperationsListAppend(a []int64, b []int64) []int64 {
	return slices.Concat(a, b)
}

// With single items and more than two lists.
func OperationsListAppends(a []int64, b []int64, n int64) []int64 {
	return slices.Concat([]int64{n}, a, []int64{n, n}, b)
}

func OperationsListIsEmpty(l []int64) bool {
	return len(l) == 0
}

func OperationsListLength(l []string) int64 {
	return int64(len(l))
}

func OperationsListMap(l []string) []int64 {
	return prelude.Map(l, func(s string) int64 { return prelude.Length(s) })
}

func OperationsListFilter(l []int64, n int64) []int64 {
	return prelude.Filter(l, func(x int64) bool { return x < n })
}

func OperationsListFilterMap(l []prelude.Option[int64]) []int64 {
	return prelude.FilterMap(l, func(x prelude.Option[int64]) prelude.Option[int64] { return x })
}

func OperationsListFlatMap(l [][]int64) []int64 {
	return prelude.FlatMap(l, func(x []int64) []int64 { return slices.Concat(x, []int64{0}) })
}

func OperationsListAny(l []int64, n int64) bool {
	return slices.ContainsFunc(l, func(x int64) bool { return n < x })
}

func OperationsListAll(l []int64, n int64) bool {
	return prelude.All(l, func(x int64) bool { return n < x })
}

func OperationsListFind(l []int64, n int64) prelude.Option[int64] {
	return prelude.Find(l, func(x int64) bool { return n < x })
}

func OperationsListFindSome(l []prelude.Option[int64], n int64) prelude.Option[int64] {
	return prelude.FindSome(l, func(x prelude.Option[int64]) prelude.Option[int64] {
		return prelude.Then(x, func(y int64) prelude.Option[int64] {
			if n < y {
				return prelude.Some[int64](y)
			}
			return prelude.Option[int64]{}
		})
	})
}

func OperationsListTakeWhile(l []int64, n int64) []int64 {
	return prelude.TakeWhile(l, func(x int64) bool { return x < n })
}

func OperationsListContains(l []int64, n int64) bool {
	return slices.Contains(l, n)
}

func OperationsListContainsText(l []string, text string) bool {
	return slices.Contains(l, text)
}

func OperationsListContainsStructure(l []Need, need Need) bool {
	return slices.Contains(l, need)
}

func OperationsListContainsOption(l []prelude.Option[int64], n prelude.Option[int64]) bool {
	return slices.Contains(l, n)
}

// The order matters in this one.
func OperationsListFoldl(l []string) string {
	return prelude.Fold(l, func(all string, s string) string { return "(" + all + s + ")" }, "")
}

func OperationsListReverse(l []int64) []int64 {
	return prelude.Reverse(l)
}

func OperationsListHead(l []int64) prelude.Option[int64] {
	return prelude.First(l)
}

func OperationsListLast(l []int64) prelude.Option[int64] {
	return prelude.Last(l)
}

func OperationsListTake(l []int64, n int64) []int64 {
	return prelude.Take(l, n)
}

func OperationsListDrop(l []int64, n int64) []int64 {
	return prelude.Drop(l, n)
}

func OperationsListZip(a []int64, b []string) []prelude.Pair[int64, string] {
	return prelude.Zip(a, b)
}

// In some languages, a part of a list is a place in the whole one.
func OperationsEqPart(l []int64, n int64) bool {
	return slices.Equal(prelude.Take(l, n), l)
}

func OperationsOptIsSome(a prelude.Option[int64]) bool {
	return a.OK
}

func OperationsOptIsNone(a prelude.Option[string]) bool {
	return !a.OK
}

func OperationsOptGetD(a prelude.Option[int64], n int64) int64 {
	return a.Or(n)
}

func OperationsOptMap(a prelude.Option[int64]) prelude.Option[bool] {
	return prelude.MapOption(a, func(n int64) bool { return n == 0 })
}

func OperationsOptBind(a prelude.Option[int64]) prelude.Option[string] {
	return prelude.Then(a, func(n int64) prelude.Option[string] {
		if n == 0 {
			return prelude.Option[string]{}
		}
		return prelude.Some(strconv.FormatInt(n, 10))
	})
}

func OperationsOptOr(a prelude.Option[int64], b prelude.Option[int64]) prelude.Option[int64] {
	return a.OrElse(b)
}

func OperationsOptToList(a prelude.Option[string]) []string {
	return a.List()
}

func OperationsFst(a prelude.Pair[string, int64]) string {
	return a.First
}

func OperationsSnd(a prelude.Pair[string, int64]) int64 {
	return a.Second
}

// A type that contains itself. `none`, `OperationsTreeTree` and `OperationsTreeList` are names that some languages use for something else.
type OperationsTree interface {
	isOperationsTree()
	Equal(OperationsTree) bool
}

type OperationsTreeNone struct{}

type OperationsTreeTree struct {
	Left  OperationsTree
	Right OperationsTree
}

type OperationsTreeList struct {
	Items []OperationsTree
}

type OperationsTreeNamed struct {
	Type string
	Self prelude.Option[OperationsTree]
}

func (OperationsTreeNone) isOperationsTree()  {}
func (OperationsTreeTree) isOperationsTree()  {}
func (OperationsTreeList) isOperationsTree()  {}
func (OperationsTreeNamed) isOperationsTree() {}

func (a OperationsTreeNone) Equal(b OperationsTree) bool {
	return prelude.Is[OperationsTreeNone](b)
}

func (a OperationsTreeTree) Equal(b OperationsTree) bool {
	other, ok := b.(OperationsTreeTree)
	return ok &&
		a.Left.Equal(other.Left) &&
		a.Right.Equal(other.Right)
}

func (a OperationsTreeList) Equal(b OperationsTree) bool {
	other, ok := b.(OperationsTreeList)
	return ok &&
		slices.EqualFunc(a.Items, other.Items, OperationsTree.Equal)
}

func (a OperationsTreeNamed) Equal(b OperationsTree) bool {
	other, ok := b.(OperationsTreeNamed)
	return ok &&
		a.Type == other.Type &&
		prelude.EqualOptions(a.Self, other.Self, OperationsTree.Equal)
}

func OperationsWeight(deep int64, t OperationsTree) int64 {
	if deep == 0 {
		return 0
	}
	if prelude.Is[OperationsTreeNone](t) {
		return 1
	}
	if deep > 0 && prelude.Is[OperationsTreeTree](t) {
		deep2 := deep - 1
		left := t.(OperationsTreeTree).Left
		right := t.(OperationsTreeTree).Right
		return OperationsWeight(deep2, left) + OperationsWeight(deep2, right)
	}
	if deep > 0 && prelude.Is[OperationsTreeList](t) {
		deep2 := deep - 1
		items := t.(OperationsTreeList).Items
		return prelude.Fold(
			items,
			func(n int64, t2 OperationsTree) int64 { return n + OperationsWeight(deep2, t2) },
			1,
		)
	}
	if deep > 0 && prelude.Is[OperationsTreeNamed](t) {
		deep2 := deep - 1
		self := t.(OperationsTreeNamed).Self
		return prelude.MapOption(self, func(t2 OperationsTree) int64 { return OperationsWeight(deep2, t2) }).Or(2)
	}
	panic(prelude.Unreachable)
}

func OperationsSameTree(a OperationsTree, b OperationsTree) bool {
	return a.Equal(b)
}

// A structure that contains itself, with a function as an argument of another one.
type OperationsBranch struct {
	Text  string
	Twigs []*OperationsBranch
	Best  prelude.Option[*OperationsBranch]
}

// NewOperationsBranch returns a value with the defaults of the core for all other fields.
func NewOperationsBranch() *OperationsBranch {
	return &OperationsBranch{Text: "leaf"}
}

func (a *OperationsBranch) Equal(b *OperationsBranch) bool {
	return a.Text == b.Text &&
		slices.EqualFunc(a.Twigs, b.Twigs, (*OperationsBranch).Equal) &&
		prelude.EqualOptions(a.Best, b.Best, (*OperationsBranch).Equal)
}

func OperationsVisit(deep int64, f func(string) bool, b *OperationsBranch) []string {
	if deep == 0 {
		return []string{}
	}
	deep2 := deep - 1
	value := []string{}
	if f(b.Text) {
		value = []string{b.Text}
	}
	return slices.Concat(
		value,
		prelude.FlatMap(b.Twigs, func(b2 *OperationsBranch) []string { return OperationsVisit(deep2, f, b2) }),
		prelude.MapOption(b.Best, func(b2 *OperationsBranch) []string { return OperationsVisit(deep2, f, b2) }).Or([]string{}),
	)
}

func OperationsVisits(b *OperationsBranch, text string) []string {
	return OperationsVisit(5, func(t string) bool { return t != text }, b)
}

func OperationsSameBranch(a *OperationsBranch, b *OperationsBranch) bool {
	return a.Equal(b)
}

// Values that are JSON themselves, for example the answer of a function.
type OperationsAnswered struct {
	Data JSON
	More []JSON
	Last prelude.Option[JSON]
}

// NewOperationsAnswered returns a value with the defaults of the core for all other fields.
func NewOperationsAnswered(data JSON) OperationsAnswered {
	return OperationsAnswered{
		Data: data,
		More: []JSON{
			JSONObj{
				Fields: []prelude.Pair[string, JSON]{
					{First: "a", Second: JSONNum{Text: "1"}},
				},
			},
		},
	}
}

func OperationsDataOf(a OperationsAnswered) []string {
	return prelude.Map(
		slices.Concat([]JSON{a.Data}, a.More, a.Last.List()),
		func(json JSON) string { return JSONText(json) },
	)
}

// The first pattern that fits decides, also inside of lists and options.
func OperationsPlaces(l []prelude.Option[int64]) string {
	if len(l) == 0 {
		return "empty"
	}
	if !(len(l) == 0) && !l[0].OK && len(l[1:]) == 0 {
		return "one none"
	}
	if !(len(l) == 0) && !l[0].OK && !(len(l[1:]) == 0) && l[1:][0].OK && l[1:][0].Value == 0 {
		return "none and zero"
	}
	if !(len(l) == 0) && l[0].OK && l[0].Value > 0 {
		n := l[0].Value - 1
		rest := l[1:]
		return strconv.FormatInt(n, 10) + " before " + strconv.FormatInt(int64(len(rest)), 10)
	}
	if !(len(l) == 0) && !l[0].OK {
		rest := l[1:]
		return "none before " + strconv.FormatInt(int64(len(rest)), 10)
	}
	if !(len(l) == 0) && l[0].OK && l[0].Value == 0 {
		return "zero"
	}
	panic(prelude.Unreachable)
}

func OperationsBoth(a prelude.Option[Test], b prelude.Pair[Trust, []string]) string {
	if a.OK && prelude.Is[TestIs](a.Value) && b.First == TrustHeard && !(len(b.Second) == 0) &&
		len(b.Second[1:]) == 0 {
		data := a.Value.(TestIs).Data
		text := b.Second[0]
		return data + text
	}
	if a.OK && prelude.Is[TestAtMost](a.Value) && !(len(b.Second) == 0) {
		limit := a.Value.(TestAtMost).Limit
		return strconv.FormatInt(limit, 10)
	}
	if !a.OK && b.First == TrustVerified {
		return "none"
	}
	if a.OK && prelude.Is[TestHolds](a.Value) {
		trust := b.First
		texts := b.Second
		if trust == TrustAssumed {
			return "assumed"
		}
		return strings.Join(texts, "")
	}
	texts := b.Second
	return strconv.FormatInt(int64(len(texts)), 10)
}

// `Chosen` and `Size` are assigned in branches, and have the type of a union and of an option.
func OperationsLater(a prelude.Option[Test], n int64) prelude.Pair[prelude.Option[Test], int64] {
	var chosen prelude.Option[Test]
	if a.OK && prelude.Is[TestAtMost](a.Value) {
		limit := a.Value.(TestAtMost).Limit
		if limit < 0 {
			chosen = prelude.Some[Test](TestIs{Data: strconv.FormatInt(limit, 10)})
		} else {
			chosen = prelude.Some[Test](TestKnown{})
		}
	} else if a.OK {
		t := a.Value
		chosen = prelude.Some[Test](t)
	} else if !a.OK {
		if n == 0 {
			chosen = prelude.Option[Test]{}
		} else {
			chosen = prelude.Some[Test](TestAtLeast{Limit: n})
		}
	} else {
		panic(prelude.Unreachable)
	}
	var size int64
	if chosen.OK && prelude.Is[TestIs](chosen.Value) {
		data := chosen.Value.(TestIs).Data
		size = prelude.Length(data)
	} else if chosen.OK && prelude.Is[TestIsNot](chosen.Value) {
		size = n
	} else if chosen.OK {
		size = 1
	} else if !chosen.OK {
		size = 0
	} else {
		panic(prelude.Unreachable)
	}
	return prelude.Pair[prelude.Option[Test], int64]{First: chosen, Second: size}
}

// Changes some fields and keeps the others, inside of an expression.
func OperationsUpdates(needs []Need, fact string) []Need {
	return prelude.Map(needs, func(n Need) Need {
		if n.Fact == fact {
			next := n
			next.Trust = TrustVerified
			next.Test = TestIs{Data: fact}
			return next
		}
		next := n
		next.Fact = fact
		return next
	})
}

// Matches inside of an argument, of a condition and of a function.
func OperationsNested(l []prelude.Option[int64], text string) []string {
	var value bool
	if !(len(l) == 0) && l[0].OK {
		n := l[0].Value
		value = n == 0
	} else {
		value = text == ""
	}
	if value && int64(len(l)) < 5 {
		return prelude.Map(l, func(x2 prelude.Option[int64]) string {
			if x2.OK {
				n := x2.Value
				double := n + n
				if double == 0 {
					return text
				}
				return strconv.FormatInt(prelude.Mod(n, 10), 10) + text
			}
			return "none"
		})
	}
	var value2 string
	if len(l) == 0 {
		value2 = "empty"
	} else {
		rest := l[1:]
		value2 = strconv.FormatInt(int64(len(rest)), 10)
	}
	return []string{text + value2}
}

// Names that are words of some language, or that its library uses.
func OperationsWords(type_ string, self int64, end prelude.Option[int64], list []int64) string {
	string_ := type_ + strconv.FormatInt(self, 10)
	range_ := prelude.Mod(end.Or(self), 100)
	len_ := int64(len(list))
	func_ := func(it_ int64) int64 { return prelude.Mod(it_, 100) + range_ }
	match := prelude.Fold(
		prelude.Map(list, func_),
		func(default_ int64, case_ int64) int64 { return default_ + case_ },
		len_,
	)
	return string_ + strconv.FormatInt(match, 10)
}

func OperationsRounds(n int64) int64 {
	return prelude.Mod(n, 100000)
}

// Each new value needs the old one of the other.
func operationsLoopsTurns(n int64, a int64, b int64) []int64 {
	for {
		if n == 0 {
			return []int64{a, b}
		}
		n2 := n - 1
		n, a, b = n2, b, prelude.Mod(a+b, 1000)
	}
}

func operationsLoopsSwaps(n int64, a Need, b Need) []Need {
	for {
		if n == 0 {
			return []Need{a, b}
		}
		n2 := n - 1
		n, a, b = n2, b, a
	}
}

// The call is the last half of a condition.
func operationsLoopsRising(ns []int64, least int64) bool {
	for {
		if len(ns) == 0 {
			return true
		}
		x2 := ns[0]
		rest := ns[1:]
		if least <= x2 {
			ns, least = rest, x2+1
			continue
		}
		return false
	}
}

func operationsLoopsReaches(n int64, x2 int64) bool {
	for {
		if n == 0 {
			return false
		}
		n2 := n - 1
		if n2 == x2 {
			return true
		}
		n = n2
	}
}

// Functions inside the loop use what changes, and `Need` stays the same, but ends up in the result.
func operationsLoopsCollect(need Need, n int64, l []int64, found []Need) []Need {
	for {
		if n == 0 {
			if len(l) == 0 {
				return []Need{need}
			}
			return found
		}
		n2 := n - 1
		var next []int64
		if slices.ContainsFunc(l, func(x int64) bool { return x == n2 }) {
			next = prelude.Map(l, func(x int64) int64 { return x + prelude.Mod(n2, 3) + int64(len(l)) })
		} else {
			next = slices.Concat([]int64{prelude.Mod(n2, 5)}, prelude.Take(l, 3))
		}
		var needs []Need
		if int64(len(found)) < int64(len(l)) {
			needs = slices.Concat(found, []Need{need})
		} else {
			needs = prelude.Filter(found, func(x Need) bool { return x != need || slices.Contains(l, 4) })
		}
		n, l, found = n2, next, needs
	}
}

// The new value is a part of the old one.
func operationsLoopsDown(n int64, t OperationsTree) OperationsTree {
	for {
		if n > 0 && prelude.Is[OperationsTreeTree](t) {
			n2 := n - 1
			left := t.(OperationsTreeTree).Left
			n, t = n2, left
			continue
		}
		if n > 0 && prelude.Is[OperationsTreeNamed](t) && t.(OperationsTreeNamed).Self.OK {
			n2 := n - 1
			t2 := t.(OperationsTreeNamed).Self.Value
			n, t = n2, t2
			continue
		}
		if n > 0 && prelude.Is[OperationsTreeList](t) && !(len(t.(OperationsTreeList).Items) == 0) {
			n2 := n - 1
			t2 := t.(OperationsTreeList).Items[0]
			if prelude.Mod(n2, 2) == 0 {
				n, t = n2, t2
				continue
			}
			return t2
		}
		return t
	}
}

// A text of `2 ^ n` copies.
func operationsLoopsCopies(n int64, text string) string {
	for {
		if n == 0 {
			return text
		}
		n2 := n - 1
		n, text = n2, text+text
	}
}

// The sum of the characters at every place of an ASCII text.
func operationsLoopsSum(table string, n int64, total int64) int64 {
	for {
		if n == 0 {
			return total
		}
		n2 := n - 1
		n, total = n2, prelude.Mod(total+prelude.ByteAt(table, n2), 1000003)
	}
}

// A list of what's left to do, with a function that stays the same.
func operationsLoopsSearch(f func(string) bool, n int64, branchs []*OperationsBranch, found []string) []string {
	for {
		if n == 0 {
			return found
		}
		if len(branchs) == 0 {
			return found
		}
		if n > 0 && !(len(branchs) == 0) {
			n2 := n - 1
			b := branchs[0]
			rest := branchs[1:]
			texts := found
			if f(b.Text) {
				texts = slices.Concat(found, []string{b.Text})
			}
			n, branchs, found = n2, slices.Concat(b.Twigs, rest), texts
			continue
		}
		panic(prelude.Unreachable)
	}
}

// The texts, and everything that they lead to, one level after the other. `Seen` is new in each round, and a function uses it.
func operationsLoopsBelow(links []*OperationsBranch, n int64, seen []string, texts []string) []string {
	for {
		if n == 0 {
			return seen
		}
		n2 := n - 1
		if len(texts) == 0 {
			return seen
		}
		seen2 := slices.Concat(seen, texts)
		next := prelude.FlatMap(texts, func(text string) []string {
			return prelude.FlatMap(prelude.Filter(links, func(b *OperationsBranch) bool {
				return b.Text ==
					text
			}), func(b *OperationsBranch) []string {
				return prelude.Map(b.Twigs, func(b2 *OperationsBranch) string { return b2.Text })
			})
		})
		n, seen, texts = n2, seen2, prelude.Filter(next, func(text string) bool { return !slices.Contains(seen2, text) })
	}
}

func OperationsFibonacci(n int64) []int64 {
	return operationsLoopsTurns(OperationsRounds(n), 0, 1)
}

func OperationsSwap(n int64, a Need, b Need) []Need {
	return operationsLoopsSwaps(OperationsRounds(n), a, b)
}

func OperationsIsRising(l []int64, n int64) bool {
	return operationsLoopsRising(l, n)
}

func OperationsCountsTo(n int64, x int64) bool {
	return operationsLoopsReaches(OperationsRounds(n), OperationsRounds(x))
}

func OperationsCollected(need Need, n int64, l []int64) []Need {
	return operationsLoopsCollect(need, prelude.Mod(n, 1000), l, []Need{})
}

func OperationsLeftmost(n int64, t OperationsTree) OperationsTree {
	return operationsLoopsDown(n, t)
}

func OperationsTexts(b *OperationsBranch, text string) []string {
	return operationsLoopsSearch(func(t string) bool {
		return t !=
			text
	}, 100, []*OperationsBranch{b}, []string{})
}

// About a million code points. An operation that looks at a text from its start for each of them would need hours here.
func OperationsStrLong(emoji bool) []int64 {
	text := "ab\n\"c\\\","
	if emoji {
		text = "a😀\\\",["
	}
	text2 := operationsLoopsCopies(17, text)
	half := prelude.Div(prelude.Length(text2), 2)
	ascii := operationsLoopsCopies(17, "ab{\\\"}, ")
	return []int64{
		prelude.Length(text2),
		prelude.Length(prelude.TakeText(half, text2)),
		prelude.CodeOf(prelude.DropText(half+1, text2)),
		int64(len(prelude.Pieces(text2, ",["))),
		int64(len(prelude.Tokens(text2))),
		int64(len(prelude.Tokens("\"" + operationsLoopsCopies(19, "\\\\")))),
		prelude.Length(prelude.Quote(text2)),
		int64(len(slices.Sorted(slices.Values(prelude.Pieces(text2, ",["))))),
		operationsLoopsSum(ascii, prelude.Length(ascii), 0),
	}
}

func OperationsLeadsTo(text string, other string) []string {
	links := []*OperationsBranch{
		{
			Text: text,
			Twigs: []*OperationsBranch{
				{Text: "one"},
				{Text: "two"},
			},
		},
		{
			Text:  "one",
			Twigs: []*OperationsBranch{{Text: other}},
		},
		{
			Text: other,
			Twigs: []*OperationsBranch{
				{Text: "two"},
				{Text: text},
				{Text: "three"},
			},
		},
		{
			Text: "three",
			Twigs: []*OperationsBranch{
				{Text: "one"},
				{Text: "end"},
			},
		},
	}
	return operationsLoopsBelow(links, 1000, []string{}, []string{text})
}

func DecodeOperationsTree(at place.Place) OperationsTree {
	switch at.Kind("none", "Tree", "list", "named") {
	case "none":
		at.Only("kind")
		return OperationsTreeNone{}
	case "Tree":
		at.Only("kind", "left", "right")
		return OperationsTreeTree{
			Left:  place.Field(at, "left", DecodeOperationsTree),
			Right: place.Field(at, "right", DecodeOperationsTree),
		}
	case "list":
		at.Only("kind", "items")
		return OperationsTreeList{
			Items: place.Field(at, "items", place.List(DecodeOperationsTree)),
		}
	case "named":
		at.Only("kind", "type", "self")
		return OperationsTreeNamed{
			Type: place.Field(at, "type", place.Text),
			Self: place.Field(at, "self", place.Option(DecodeOperationsTree)),
		}
	}
	return nil
}

func EncodeOperationsTree(to *place.Writer, x OperationsTree) {
	to.Open()
	switch x := x.(type) {
	case OperationsTreeNone:
		place.WriteText(to.Name("kind"), "none")
	case OperationsTreeTree:
		place.WriteText(to.Name("kind"), "Tree")
		EncodeOperationsTree(to.Name("left"), x.Left)
		EncodeOperationsTree(to.Name("right"), x.Right)
	case OperationsTreeList:
		place.WriteText(to.Name("kind"), "list")
		place.WriteList(EncodeOperationsTree)(to.Name("items"), x.Items)
	case OperationsTreeNamed:
		place.WriteText(to.Name("kind"), "named")
		place.WriteText(to.Name("type"), x.Type)
		place.WriteOption(EncodeOperationsTree)(to.Name("self"), x.Self)
	}
	to.Close()
}

func DecodeOperationsBranch(at place.Place) *OperationsBranch {
	at.Only("text", "twigs", "best")
	other := NewOperationsBranch()
	return &OperationsBranch{
		Text:  place.FieldOr(at, "text", place.Text, other.Text),
		Twigs: place.FieldOr(at, "twigs", place.List(DecodeOperationsBranch), other.Twigs),
		Best:  place.FieldOr(at, "best", place.Option(DecodeOperationsBranch), other.Best),
	}
}

func EncodeOperationsBranch(to *place.Writer, x *OperationsBranch) {
	to.Open()
	place.WriteText(to.Name("text"), x.Text)
	place.WriteList(EncodeOperationsBranch)(to.Name("twigs"), x.Twigs)
	place.WriteOption(EncodeOperationsBranch)(to.Name("best"), x.Best)
	to.Close()
}

func DecodeOperationsAnswered(at place.Place) OperationsAnswered {
	at.Only("data", "more", "last")
	other := NewOperationsAnswered(nil)
	return OperationsAnswered{
		Data: place.Field(at, "data", DecodeJSON),
		More: place.FieldOr(at, "more", place.List(DecodeJSON), other.More),
		Last: place.FieldOr(at, "last", place.Option(DecodeJSON), other.Last),
	}
}

func EncodeOperationsAnswered(to *place.Writer, x OperationsAnswered) {
	to.Open()
	EncodeJSON(to.Name("data"), x.Data)
	place.WriteList(EncodeJSON)(to.Name("more"), x.More)
	place.WriteOption(EncodeJSON)(to.Name("last"), x.Last)
	to.Close()
}
