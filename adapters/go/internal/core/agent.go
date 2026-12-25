// Code generated from core/ by `lake exe render`. DO NOT EDIT.

// # What an agent is
//
// An agent is a list of facts. Each fact says how the engine gets its value and what it `Needs` first. There is
// nothing else to configure about the flow of a conversation: the engine starts from what the user wants and
// works backwards through the needs to find the next step, the way `make` works backwards from a target.

package core

import (
	"slices"

	"github.com/decorumhq/decorum/adapters/go/internal/prelude"
)

// A time or a duration in milliseconds. The core has no clock: the host passes the current time with every
// event.
type Time = int64

// The text of a value in one of the agent's other languages.
type Rendering struct {
	// The `Data` of the language, as in `Tongue`.
	Language string
	Text     string
}

// The text for the language `Tongue`. `none` stands for the agent's first language. If there is no text for
// `Tongue`, this returns the one in the first language.
func renderingPick(tongue prelude.Option[string], text string, also []Rendering) string {
	return prelude.MapOption(
		prelude.Then(tongue, func(l string) prelude.Option[Rendering] {
			return prelude.Find(also, func(r Rendering) bool { return r.Language == l })
		}),
		func(r Rendering) string { return r.Text },
	).Or(text)
}

// An item of a list that the user can choose from. All items of a list have different texts.
type Item struct {
	// The value that application code receives, as JSON text. The core only compares it for equality and never
	// parses it.
	Data string
	// The text that is said to the user and shown to the model.
	Text string
	// The number in ten-thousandths, if the value is one. This makes `atMost` and `atLeast` exact.
	Number prelude.Option[int64]
	// The text in the agent's other languages, where it differs.
	Also []Rendering
}

// NewItem returns a value with the defaults of the core for all other fields.
func NewItem(data string, text string) Item {
	return Item{Data: data, Text: text}
}

func (a Item) Equal(b Item) bool {
	return a.Data == b.Data &&
		a.Text == b.Text &&
		a.Number == b.Number &&
		slices.Equal(a.Also, b.Also)
}

type Value struct {
	// The value that application code receives, as JSON text. The core only compares it for equality and never
	// parses it.
	Data string
	// The text that is said to the user and shown to the model.
	Text string
	// The number in ten-thousandths, if the value is one. This makes `atMost` and `atLeast` exact.
	Number prelude.Option[int64]
	// The items to choose from, if the value is a list for a `pick`.
	Items []Item
	// A remark for the model, such as "there are more on other days". The engine never says it.
	Note string
	// The text in the agent's other languages, where it differs.
	Also []Rendering
}

// NewValue returns a value with the defaults of the core for all other fields.
func NewValue(data string, text string) Value {
	return Value{Data: data, Text: text}
}

func (a Value) Equal(b Value) bool {
	return a.Data == b.Data &&
		a.Text == b.Text &&
		a.Number == b.Number &&
		slices.EqualFunc(a.Items, b.Items, Item.Equal) &&
		a.Note == b.Note &&
		slices.Equal(a.Also, b.Also)
}

func ItemTextIn(i Item, tongue prelude.Option[string]) string {
	return renderingPick(tongue, i.Text, i.Also)
}

func ValueTextIn(v Value, tongue prelude.Option[string]) string {
	return renderingPick(tongue, v.Text, v.Also)
}

// Whether `Text` is the text of this value in any of the languages.
func valueReads(v Value, text string) bool {
	return v.Text == text || slices.ContainsFunc(v.Also, func(r Rendering) bool { return r.Text == text })
}

// The value of a fact that the user has left out. Application code gets `null`, and lines contain `Text`.
func ValueNothing(text string) Value {
	return Value{Data: "null", Text: text}
}

func ValueIsNothing(v Value) bool {
	return v.Data == "null"
}

// The value of a `watch` fact as long as nothing has been found.
var valueUnseen = Value{Data: "false", Text: "no"}

func itemValue(i Item) Value {
	return Value{
		Data:   i.Data,
		Text:   i.Text,
		Number: i.Number,
		Also:   i.Also,
	}
}

// How far a value can be trusted. Nothing the model does can make a value `TrustVerified`.
type Trust string

const (
	// The model concluded it.
	TrustAssumed Trust = "assumed"
	// The user said it, and the quote was found in their words. A yes in words also counts as `TrustHeard`, and so
	// does an answer that the user leaves out.
	TrustHeard Trust = "heard"
	// It came from application code or from a button, or the user has heard the line.
	TrustVerified Trust = "verified"
)

func TrustCovers(got Trust, need Trust) bool {
	if got == TrustVerified {
		return true
	}
	if got == TrustHeard && need == TrustVerified {
		return false
	}
	if got == TrustHeard {
		return true
	}
	if got == TrustAssumed && need == TrustAssumed {
		return true
	}
	if got == TrustAssumed {
		return false
	}
	panic(prelude.Unreachable)
}

type Test interface {
	isTest()
}

// The fact is known and isn't `false`, so a check that returns `false` doesn't meet the need.
type TestHolds struct{}

// The fact is known, even if it's `false`.
type TestKnown struct{}

type TestIs struct {
	Data string
}

type TestIsNot struct {
	Data string
}

type TestAtMost struct {
	Limit int64
}

type TestAtLeast struct {
	Limit int64
}

func (TestHolds) isTest()   {}
func (TestKnown) isTest()   {}
func (TestIs) isTest()      {}
func (TestIsNot) isTest()   {}
func (TestAtMost) isTest()  {}
func (TestAtLeast) isTest() {}

func TestPasses(t Test, v Value) bool {
	switch it := t.(type) {
	case TestHolds:
		return v.Data != "false"
	case TestKnown:
		return true
	case TestIs:
		data := it.Data
		return v.Data == data
	case TestIsNot:
		data := it.Data
		return v.Data != data
	case TestAtMost:
		limit := it.Limit
		return v.Number.OK && v.Number.Value <= limit
	case TestAtLeast:
		limit := it.Limit
		return v.Number.OK && limit <= v.Number.Value
	default:
		panic(prelude.Unreachable)
	}
}

type Need struct {
	Fact  string
	Trust Trust
	Test  Test
}

// NewNeed returns a value with the defaults of the core for all other fields.
func NewNeed(fact string) Need {
	return Need{Fact: fact, Trust: TrustHeard, Test: TestHolds{}}
}

// One way to meet a group of needs: all needs in the list have to be met.
type Way = []Need

type Piece interface {
	isPiece()
}

type PieceWords struct {
	Text string
}

// The texts of these facts, filled in when the line is said. There is more than one fact only if the
// placeholder stands for an `either`. In that case the facts that aren't known are skipped.
type PieceValue struct {
	Facts []string
}

func (PieceWords) isPiece() {}
func (PieceValue) isPiece() {}

// A text that the engine says itself, word for word.
type Line = []Piece

// A lookup or an act: how the application code for it is run, and what is said about it.
type Work struct {
	// Whether this is an act, which changes something, or a lookup, which only finds something out.
	Act bool
	// Said when the user has to wait for it.
	Wait Line
	// Said when it's done. Only acts have this line.
	Done Line
	// Said when it failed with an error or a timeout, so it's unclear whether it was done. Only acts have this
	// line.
	Unsure Line
	// After this many failed attempts it isn't started again in this conversation. If this is `none`, only
	// errors and timeouts count, and the limit is three.
	Tries prelude.Option[int64]
	// The facts that are out of date once this is done. If this is `none`, these are all lookups that aren't
	// secret.
	Changes prelude.Option[[]string]
	// How long it may take before the engine continues without it. If this is `none`, `Pace.Limit` applies.
	Limit prelude.Option[Time]
	// The user leaves the conversation when this runs, for example because a call is transferred.
	Away bool
	// Whether the model may ask for this lookup with other values than the user's, to answer a what-if.
	WhatIf bool
}

// NewWork returns a value with the defaults of the core for all other fields.
func NewWork() Work {
	return Work{WhatIf: true}
}

type How interface {
	isHow()
}

// The user says it, and the model can quote the words.
type HowAsk struct{}

// The model works it out, for example a search query.
type HowInfer struct{}

// The user picks one of the items in the value of the fact `List`.
type HowPick struct {
	List string
}

// Application code looks it up or does it.
type HowRun struct {
	Work Work
}

// The agent says `Line`. The fact is known once the user has heard all of it.
type HowSay struct {
	Line Line
}

// The agent asks `Line`, and the fact is known once the user has said yes. A yes is used up by the act it
// starts, and it no longer counts once the user says something else. With `Button`, a yes in words is not
// enough.
type HowConfirm struct {
	Line   Line
	Button bool
}

// Reference text. The model only sees it while the needs are met.
type HowKnow struct {
	Text string
}

// The application supplies it, for example the signed-in customer.
type HowGiven struct{}

// A separate model call looks for it in everything the user says, while the main model prepares the
// answer.
type HowWatch struct{}

func (HowAsk) isHow()     {}
func (HowInfer) isHow()   {}
func (HowPick) isHow()    {}
func (HowRun) isHow()     {}
func (HowSay) isHow()     {}
func (HowConfirm) isHow() {}
func (HowKnow) isHow()    {}
func (HowGiven) isHow()   {}
func (HowWatch) isHow()   {}

type Fact struct {
	Name string
	// A short description of the fact, for the model.
	About string
	How   How
	// Every group has to be met. A group is met when all needs in at least one of its ways are met.
	Needs [][]Way
	// How long the value counts after it was learned. If this is `none`, it doesn't expire.
	Lasts prelude.Option[Time]
	// Never show the value to the model and never say it. The model is only told that the fact is known.
	Secret bool
	// For a `Given` fact: the user chooses the value in the application, like the bike they have open. A new
	// value then means that they want something else, so an act that was done for the old value doesn't count as
	// done for the new one.
	Chosen bool
	// Set if the user can leave this out. Lines then contain this text in its place, and application code gets
	// `null`.
	Optional prelude.Option[string]
	// The model doesn't ask for this fact and only notes it if the user mentions it.
	Unasked bool
	// The user needs some time for this, for example to find a code in an email. While it's missing, the
	// engine waits four times as long before it checks in.
	Slow bool
}

// NewFact returns a value with the defaults of the core for all other fields.
func NewFact(name string, about string, how How) Fact {
	return Fact{Name: name, About: about, How: how}
}

// Time limits in milliseconds. The defaults are meant for a phone call. For a chat, where a pause means
// nothing, the host sets a longer `First` and sets `Quiet` to 0.
type Pace struct {
	// The longest silence before the first word of a reply.
	First Time
	// The longest silence after that, while the user is still waiting. It gets longer with each filler.
	Again Time
	// How long application code or the model may take before the engine continues without it.
	Limit Time
	// How long the user can be silent before the agent checks in. With 0 it never does.
	Quiet Time
	// How many times the agent checks in before it says goodbye. The model finds the words.
	Nudges int64
	// How long a reply waits for the check of the `Watch` facts.
	Watch Time
}

// NewPace returns a value with the defaults of the core for all other fields.
func NewPace() Pace {
	return Pace{
		First:  800,
		Again:  6000,
		Limit:  15000,
		Quiet:  9000,
		Nudges: 2,
		Watch:  1500,
	}
}

// The lines of one fact in another language. A line that is empty here is said in the first language.
type Wording struct {
	Fact string
	// The line of a `say` or a `confirm`.
	Line   Line
	Wait   Line
	Done   Line
	Unsure Line
	// The text to use when the user leaves the fact out, as in `Fact.Optional`.
	Blank prelude.Option[string]
}

// NewWording returns a value with the defaults of the core for all other fields.
func NewWording(fact string) Wording {
	return Wording{Fact: fact}
}

// Everything the engine says itself, in another language.
type Tongue struct {
	// The `Data` that the fact `Agent.Language` has when the user speaks this language.
	Language string
	Opening  string
	Fillers  []string
	Fallback string
	Lines    []Wording
}

// NewTongue returns a value with the defaults of the core for all other fields.
func NewTongue(language string) Tongue {
	return Tongue{Language: language}
}

type Agent struct {
	// Who the agent is, in the second person: "You are the AI receptionist at …".
	Role string
	// The first thing the agent says.
	Opening string
	Facts   []Fact
	// The facts that the user can ask for.
	Can []string
	// Facts that the engine takes care of without being asked, such as a legal notice, or a lookup that should
	// run as soon as it can.
	Always []string
	// Instructions for the model. It follows them most of the time. If something has to be enforced, make it a
	// need.
	Guidance []string
	// Whether the host can hand the conversation over to a person.
	Human bool
	// Leave the built-in instructions on how to talk out of the prompt.
	Bare bool
	Pace Pace
	// Said when the silence gets too long and the model hasn't said anything yet. They take turns. They should
	// be true no matter what comes next, like "One moment."
	Fillers []string
	// Said when there is no answer from the model, like "Sorry, could you say that again?"
	Fallback string
	// The fact that says which language the user speaks.
	Language prelude.Option[string]
	// The agent's other languages. Everything above is written in the first one.
	Tongues []Tongue
}

// NewAgent returns a value with the defaults of the core for all other fields.
func NewAgent(role string, facts []Fact) Agent {
	return Agent{
		Role:  role,
		Facts: facts,
		Pace: Pace{
			First:  800,
			Again:  6000,
			Limit:  15000,
			Quiet:  9000,
			Nudges: 2,
			Watch:  1500,
		},
	}
}

func lineOr(line Line, other Line) Line {
	if len(line) == 0 {
		return other
	}
	return line
}

func howReworded(how How, w Wording) How {
	switch it := how.(type) {
	case HowRun:
		work := it.Work
		next := work
		next.Wait = lineOr(w.Wait, work.Wait)
		next.Done = lineOr(w.Done, work.Done)
		next.Unsure = lineOr(w.Unsure, work.Unsure)
		return HowRun{Work: next}
	case HowSay:
		line := it.Line
		return HowSay{Line: lineOr(w.Line, line)}
	case HowConfirm:
		line := it.Line
		button := it.Button
		return HowConfirm{Line: lineOr(w.Line, line), Button: button}
	default:
		return how
	}
}

func factReworded(f Fact, w Wording) Fact {
	next := f
	next.How = howReworded(f.How, w)
	next.Optional = prelude.MapOption(f.Optional, func(text string) string { return w.Blank.Or(text) })
	return next
}

// The same agent with its lines in another language. Everything else stays the same.
func agentInTongue(a Agent, t Tongue) Agent {
	opening := t.Opening
	if t.Opening == "" {
		opening = a.Opening
	}
	fillers := t.Fillers
	if len(t.Fillers) == 0 {
		fillers = a.Fillers
	}
	fallback := t.Fallback
	if t.Fallback == "" {
		fallback = a.Fallback
	}
	next := a
	next.Opening = opening
	next.Facts = prelude.Map(a.Facts, func(f Fact) Fact {
		return prelude.MapOption(
			prelude.Find(t.Lines, func(w Wording) bool { return w.Fact == f.Name }),
			func(w Wording) Fact { return factReworded(f, w) },
		).Or(f)
	})
	next.Fillers = fillers
	next.Fallback = fallback
	return next
}

func AgentFind(a Agent, name string) prelude.Option[Fact] {
	return prelude.Find(a.Facts, func(f Fact) bool { return f.Name == name })
}

// Everything the fact needs, including the list that a `pick` chooses from.
func FactAllNeeds(f Fact) [][]Way {
	switch it := f.How.(type) {
	case HowPick:
		list := it.List
		return slices.Concat([][]Way{{[]Need{{Fact: list, Trust: TrustHeard, Test: TestHolds{}}}}}, f.Needs)
	default:
		return f.Needs
	}
}

// The names of all facts in its needs, including those in alternatives that aren't used.
func FactNeeded(f Fact) []string {
	return prelude.FlatMap(FactAllNeeds(f), func(group []Way) []string {
		return prelude.FlatMap(group, func(way Way) []string {
			return prelude.Map(way, func(n Need) string { return n.Fact })
		})
	})
}

// The list that a `pick` chooses from.
func factList(f Fact) prelude.Option[string] {
	switch it := f.How.(type) {
	case HowPick:
		list := it.List
		return prelude.Some(list)
	default:
		return prelude.Option[string]{}
	}
}

func factPicksFrom(f Fact, fact string) bool {
	switch it := f.How.(type) {
	case HowPick:
		list := it.List
		return list == fact
	default:
		return false
	}
}

// The settings of a lookup or an act, or `none` for any other kind of fact.
func FactWork(f Fact) prelude.Option[Work] {
	switch it := f.How.(type) {
	case HowRun:
		work := it.Work
		return prelude.Some(work)
	default:
		return prelude.Option[Work]{}
	}
}

// Whether this is an act.
func FactActs(f Fact) bool {
	switch it := f.How.(type) {
	case HowRun:
		work := it.Work
		return work.Act
	default:
		return false
	}
}

func FactAway(f Fact) bool {
	switch it := f.How.(type) {
	case HowRun:
		w := it.Work
		return w.Away
	default:
		return false
	}
}

// Whether this is a question that needs a yes.
func FactConfirms(f Fact) bool {
	return prelude.Is[HowConfirm](f.How)
}

// Whether this is a question that only a button can answer.
func FactButton(f Fact) bool {
	switch it := f.How.(type) {
	case HowConfirm:
		button := it.Button
		return button
	default:
		return false
	}
}

// Whether the user or the model can give another value for this.
func FactOpen(f Fact) bool {
	return prelude.Is[HowAsk](f.How) || prelude.Is[HowInfer](f.How) || prelude.Is[HowPick](f.How)
}

// The value that is stored when the user leaves this out, or `none` if they can't. A `pick` can't be left
// out. If the user should be able to skip it, put an item like "no preference" on the list.
func factBlank(f Fact) prelude.Option[Value] {
	switch f.How.(type) {
	case HowAsk, HowInfer:
		return prelude.MapOption(f.Optional, ValueNothing)
	default:
		return prelude.Option[Value]{}
	}
}

// `factBlank` with its text in every language.
func agentBlank(a Agent, f Fact) prelude.Option[Value] {
	return prelude.MapOption(factBlank(f), func(v Value) Value {
		next := v
		next.Also = prelude.FilterMap(a.Tongues, func(t Tongue) prelude.Option[Rendering] {
			return prelude.MapOption(
				prelude.Then(
					prelude.Find(t.Lines, func(w Wording) bool { return w.Fact == f.Name }),
					func(w Wording) prelude.Option[string] { return w.Blank },
				),
				func(text string) Rendering { return Rendering{Language: t.Language, Text: text} },
			)
		})
		return next
	})
}

// Whether the model works this out. Its result can be different each time, even if the user hasn't changed
// their mind.
func factGuessed(f Fact) bool {
	return prelude.Is[HowInfer](f.How)
}

// Whether only the application can supply this.
func factSupplied(f Fact) bool {
	return prelude.Is[HowGiven](f.How)
}

// Whether this is a `watch` fact.
func FactWatched(f Fact) bool {
	return prelude.Is[HowWatch](f.How)
}

// Whether this can change without the user wanting something else, like a balance after a payment.
func factDrifts(f Fact) bool {
	return factSupplied(f) && !f.Chosen
}

func AgentIsAct(a Agent, fact string) bool {
	f := AgentFind(a, fact)
	return f.OK && FactActs(f.Value)
}

func AgentIsAway(a Agent, fact string) bool {
	f := AgentFind(a, fact)
	return f.OK && FactAway(f.Value)
}

func AgentIsConfirm(a Agent, fact string) bool {
	f := AgentFind(a, fact)
	return f.OK && FactConfirms(f.Value)
}

func agentIsOpen(a Agent, fact string) bool {
	f := AgentFind(a, fact)
	return f.OK && FactOpen(f.Value)
}

// Whether the user picks this from a list.
func factIsPick(f Fact) bool {
	return prelude.Is[HowPick](f.How)
}

func agentIsPick(a Agent, fact string) bool {
	f := AgentFind(a, fact)
	return f.OK && factIsPick(f.Value)
}

// The facts the user can change that the list for this `Pick` depends on. If one of them changes, there will
// be other choices.
func agentSways(a Agent, pick string) []string {
	list := prelude.Then(
		prelude.Then(AgentFind(a, pick), factList),
		func(name string) prelude.Option[Fact] { return AgentFind(a, name) },
	)
	return prelude.Fold(
		prelude.MapOption(list, FactNeeded).Or([]string{}),
		func(all []string, fact string) []string {
			if agentIsOpen(a, fact) && !slices.Contains(all, fact) {
				return slices.Concat(all, []string{fact})
			}
			return all
		},
		[]string{},
	)
}

func AgentWantsButton(a Agent, fact string) bool {
	f := AgentFind(a, fact)
	return f.OK && FactButton(f.Value)
}

// Whether `Name` is `Fact`, or needs it directly or through other facts. `Fuel` limits the depth.
func agentLeads(a Agent, fuel int64, name string, fact string) bool {
	return slices.Contains(agentBelow(a, fuel, []string{}, []string{name}), fact)
}

// The names of the facts that this one needs directly.
func agentNeededBy(a Agent, name string) []string {
	return prelude.MapOption(AgentFind(a, name), func(f Fact) []string { return FactNeeded(f) }).Or([]string{})
}

// `Names` and everything that they need, down to `fuel` levels. `Seen` has the levels above.
func agentBelow(a Agent, n int64, seen []string, names []string) []string {
	for {
		if n == 0 {
			return seen
		}
		fuel := n - 1
		if len(names) == 0 {
			return seen
		}
		seen2 := slices.Concat(seen, names)
		n, seen, names = fuel, seen2, unseen(seen2, prelude.FlatMap(names, func(n2 string) []string { return agentNeededBy(a, n2) }))
	}
}

// A depth that is enough to reach every fact, because `Needs` has no cycles.
func agentDepth(a Agent) int64 {
	return int64(len(a.Facts)) + 1
}

// What each fact needs. Needs that don't exist are left out.
func agentWeb(a Agent) []Links {
	return prelude.Map(a.Facts, func(f Fact) Links {
		return Links{
			Name:  f.Name,
			Needs: prelude.Filter(agentNeededBy(a, f.Name), func(n string) bool { return AgentFind(a, n).OK }),
		}
	})
}

// Whether `Name` is `Fact`, or `Fact` is in the list that `Found` has for `Name`.
func lists(found []prelude.Pair[string, []string], name string, fact string) bool {
	return name == fact ||
		slices.Contains(
			prelude.MapOption(
				prelude.Find(found, func(x prelude.Pair[string, []string]) bool { return x.First == name }),
				func(x prelude.Pair[string, []string]) []string { return x.Second },
			).Or([]string{}),
			fact,
		)
}

// Finds out for every name which of `Facts` it leads to. That's faster than calling `agentLeads` for each of them.
func agentReach(a Agent, facts []string) []prelude.Pair[string, []string] {
	order := webOrder(agentWeb(a))
	if len(order.Left) == 0 {
		return prelude.Fold(
			order.Names,
			func(found []prelude.Pair[string, []string], name string) []prelude.Pair[string, []string] {
				needs := agentNeededBy(a, name)
				return slices.Concat(
					[]prelude.Pair[string, []string]{
						{
							First: name,
							Second: prelude.Filter(facts, func(fact string) bool {
								return slices.ContainsFunc(needs, func(n string) bool { return lists(found, n, fact) })
							}),
						},
					},
					found,
				)
			},
			[]prelude.Pair[string, []string]{},
		)
	}
	return prelude.Map(a.Facts, func(f Fact) prelude.Pair[string, []string] {
		return prelude.Pair[string, []string]{
			First:  f.Name,
			Second: prelude.Filter(facts, func(fact string) bool { return agentLeads(a, agentDepth(a), f.Name, fact) }),
		}
	})
}

// Everything in `Always` that depends on a `watch` fact.
func agentAlerts(a Agent) []string {
	return prelude.Filter(a.Always, func(w string) bool {
		return slices.ContainsFunc(a.Facts, func(f Fact) bool {
			return FactWatched(f) && agentLeads(a, agentDepth(a), w, f.Name)
		})
	})
}

// The names of all lookups that aren't secret. These are out of date after an act, unless it lists its own
// `Changes`.
func agentVisible(a Agent) []string {
	return prelude.Map(
		prelude.Filter(a.Facts, func(f Fact) bool { return FactWork(f).OK && !FactActs(f) && !f.Secret }),
		func(f Fact) string { return f.Name },
	)
}

// The facts that are out of date once this is done.
func workOutdates(w Work, a Agent) []string {
	return w.Changes.Or(agentVisible(a))
}

// Whether this matters to the user: they can ask for it, it's in `Always` and isn't an act, or it's
// reference text that needs something.
func factShows(f Fact, a Agent) bool {
	switch f.How.(type) {
	case HowKnow:
		return !(len(f.Needs) == 0)
	default:
		return slices.Contains(a.Can, f.Name) || slices.Contains(a.Always, f.Name) && !FactActs(f)
	}
}

// Whether `Fact` is only used by acts in `Always`, which run in the background.
func agentQuiet(a Agent, fact string) bool {
	return slices.ContainsFunc(a.Always, func(w string) bool {
		return AgentIsAct(a, w) && agentLeads(a, agentDepth(a), w, fact)
	}) &&
		!slices.ContainsFunc(a.Facts, func(f Fact) bool {
			return factShows(f, a) && agentLeads(a, agentDepth(a), f.Name, fact)
		})
}

// Whether the fact is secret. An unknown fact counts as secret, to be safe.
func AgentIsSecret(a Agent, fact string) bool {
	f := AgentFind(a, fact)
	return !f.OK || f.Value.Secret
}
