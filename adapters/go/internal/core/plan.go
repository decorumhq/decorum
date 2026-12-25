// Code generated from core/ by `lake exe render`. DO NOT EDIT.

// # Working backwards
//
// `todo` starts from a fact that is wanted and finds the steps that have to happen first. There is no other
// planner: asking for a phone number, looking up a customer, reading out a legal notice and getting a yes are
// all handled as the next thing that is missing.

package core

import (
	"slices"

	"github.com/decorumhq/decorum/adapters/go/internal/prelude"
)

// A step that has to happen next.
type Todo interface {
	isTodo()
}

// The model has to get this from the user or work it out.
type TodoAsk struct {
	Fact string
}

// This is left out, so continue without it.
type TodoSkip struct {
	Fact string
}

// Only the application can supply this, perhaps after the user has done something.
type TodoOutside struct {
	Fact string
}

// Everything this lookup or act needs is known, so it can start.
type TodoStart struct {
	Fact string
}

// This line can be said now.
type TodoTell struct {
	Fact string
}

// This is already running or being said.
type TodoBusy struct {
	Fact string
}

// This didn't work with the current values, but it may work with others.
type TodoFix struct {
	Fact   string
	Reason string
}

// This can't be done, at least for now. The model says why and doesn't ask for anything else that it
// needs.
type TodoStuck struct {
	Fact   string
	Reason string
}

func (TodoAsk) isTodo()     {}
func (TodoSkip) isTodo()    {}
func (TodoOutside) isTodo() {}
func (TodoStart) isTodo()   {}
func (TodoTell) isTodo()    {}
func (TodoBusy) isTodo()    {}
func (TodoFix) isTodo()     {}
func (TodoStuck) isTodo()   {}

func todoIsStuck(todo2 Todo) bool {
	return prelude.Is[TodoStuck](todo2)
}

// Whether the engine can do this without the user.
func todoIsReady(todo2 Todo) bool {
	return prelude.Is[TodoStart](todo2) || prelude.Is[TodoSkip](todo2)
}

// Whether this is something that didn't work with the current values.
func todoIsFix(todo2 Todo) bool {
	return prelude.Is[TodoFix](todo2)
}

// Whether this can only continue if a known value changes or if the application supplies something.
func todoIsDetour(todo2 Todo) bool {
	return prelude.Is[TodoFix](todo2) || prelude.Is[TodoOutside](todo2)
}

// The fact that the model has to ask for, if this is a step for the model.
func todoAsks(todo2 Todo) prelude.Option[string] {
	switch it := todo2.(type) {
	case TodoAsk:
		fact := it.Fact
		return prelude.Some(fact)
	case TodoOutside:
		fact := it.Fact
		return prelude.Some(fact)
	case TodoFix:
		fact := it.Fact
		return prelude.Some(fact)
	default:
		return prelude.Option[string]{}
	}
}

// The fact that is missing, if the engine can't get it by itself.
func todoLacks(todo2 Todo) prelude.Option[string] {
	switch it := todo2.(type) {
	case TodoAsk:
		fact := it.Fact
		return prelude.Some(fact)
	case TodoOutside:
		fact := it.Fact
		return prelude.Some(fact)
	case TodoFix:
		fact := it.Fact
		return prelude.Some(fact)
	case TodoStuck:
		fact := it.Fact
		return prelude.Some(fact)
	default:
		return prelude.Option[string]{}
	}
}

// Whether the fact is known or, for reference text, may be used.
func factHolds(f Fact, s State) bool {
	switch f.How.(type) {
	case HowKnow:
		return FactReady(f, s.Known)
	default:
		return Look(s.Known, f.Name).OK
	}
}

// Removes values that can change without the user wanting something else. A change in one of those is no
// reason to do something again, or to ask for it again.
func lasting(a Agent, roots []Input) []Input {
	return prelude.Filter(roots, func(i Input) bool {
		return !prelude.MapOption(AgentFind(a, i.Fact), func(f Fact) bool { return factDrifts(f) }).Or(false)
	})
}

// Whether this "no" still applies to the current values. A lookup can have another result as soon as any of
// its inputs has changed. But an act isn't tried again because a lookup or the application now says something
// else.
func failureStands(x Failure, a Agent, w Work, known []Known) bool {
	holds := false
	if !x.Broke && !x.Again {
		inputs := x.Inputs
		if w.Act {
			inputs = lasting(a, x.Roots)
		}
		holds = Current(inputs, known)
	}
	return holds
}

// The step for a fact that is known but doesn't meet the need. `Text` is its value in the language that the
// user speaks.
func factUnfit(f Fact, v Value, text string) Todo {
	if FactOpen(f) {
		var reason string
		if f.Secret {
			reason = "that will not do"
		} else {
			reason = "it cannot be " + text
		}
		return TodoFix{Fact: f.Name, Reason: reason}
	}
	var reason string
	if f.Secret {
		reason = "it is not what it has to be"
	} else if !FactWatched(f) {
		reason = "it is " + text
	} else if v.Data == "false" {
		reason = "nothing that they have said shows it"
	} else {
		reason = "they have said so, and it has to wait as long as that is so"
	}
	return TodoStuck{Fact: f.Name, Reason: reason}
}

// Whether the user has said no to this question. If only a lookup or the application says something else
// now, it's still the same question.
func refusedLine(a Agent, f Fact, s State) bool {
	return slices.ContainsFunc(s.Declined, func(q Question) bool {
		return q.Fact == f.Name && Current(lasting(a, q.Roots), s.Known)
	})
}

// Whether the user has already been asked this three times.
func wornLine(a Agent, f Fact, s State) bool {
	return 3 <=
		int64(len(prelude.Filter(s.Asked, func(q Question) bool {
			return q.Fact == f.Name && Current(lasting(a, q.Roots), s.Known)
		})))
}

// What still has to happen until the user has heard a line and, if it's a question, has said yes to it.
func todoLine(a Agent, f Fact, s State) []Todo {
	if slices.ContainsFunc(s.Talk, func(t Turn) bool {
		return t.Line == prelude.Some(f.Name) && t.Hearing == HearingSaying
	}) {
		return []Todo{TodoBusy{Fact: f.Name}}
	}
	if s.Question.OK && s.Question.Value.Fact == f.Name && !questionOutdated(a, s.Question.Value, s.Known) {
		return []Todo{TodoBusy{Fact: f.Name}}
	}
	if FactConfirms(f) && refusedLine(a, f, s) {
		return []Todo{TodoStuck{Fact: f.Name, Reason: "they said no"}}
	}
	if FactConfirms(f) && wornLine(a, f, s) {
		return []Todo{
			TodoStuck{Fact: f.Name, Reason: "we asked three times and got no clear answer"},
		}
	}
	return []Todo{TodoTell{Fact: f.Name}}
}

// Whether this is running. A lookup that was started with values that have changed since doesn't count.
func running(f Fact, s State) bool {
	return slices.ContainsFunc(s.Runs, func(r Run) bool {
		return r.Fact == f.Name && !r.Aside && !r.Late && (FactActs(f) || Current(r.Inputs, s.Known))
	})
}

// The number of attempts that count against the limit. If the agent sets `Tries`, a "no" counts too, and so
// does a run that hasn't returned yet, because several at once could otherwise get around the limit. Without
// `Tries`, only errors and timeouts count, and those of a what-if only count against other what-ifs
// (`Aside`).
func attempts(f Fact, w Work, aside bool, s State) int64 {
	failed := prelude.Filter(s.Failures, func(x Failure) bool { return x.Fact == f.Name && !x.Free })
	if w.Tries.OK {
		return int64(len(failed)) +
			int64(len(prelude.Filter(s.Runs, func(r Run) bool { return r.Fact == f.Name && !r.Late })))
	}
	return int64(len(prelude.Filter(failed, func(x Failure) bool { return x.Broke && (aside || !x.Aside) })))
}

func workLimitOfTries(w Work) int64 {
	return w.Tries.Or(3)
}

// Why a lookup or an act can't start because of earlier failures. Empty if it can.
func blocked(a Agent, f Fact, w Work, s State) []Todo {
	failed := prelude.Filter(s.Failures, func(x Failure) bool { return x.Fact == f.Name })
	counted := prelude.Filter(failed, func(x Failure) bool { return !x.Free })
	if w.Act && slices.ContainsFunc(failed, func(x Failure) bool { return x.Broke }) {
		value := "They have been told. "
		if len(w.Unsure) == 0 {
			value = "Say exactly that. "
		}
		return []Todo{
			TodoStuck{
				Fact: f.Name,
				Reason: "something went wrong while it was being done, and nobody can tell whether it was done or not. " +
					value +
					"It must not be done again",
			},
		}
	}
	if workLimitOfTries(w) <= attempts(f, w, false, s) {
		if int64(len(counted)) < workLimitOfTries(w) {
			return []Todo{TodoBusy{Fact: f.Name}}
		}
		return []Todo{
			TodoStuck{
				Fact: f.Name,
				Reason: prelude.MapOption(prelude.Last(counted), func(x Failure) string {
					return x.Reason +
						", and"
				}).Or("it did not work out, and") +
					" it cannot be tried again in this conversation",
			},
		}
	}
	found := prelude.Find(failed, func(x Failure) bool { return failureStands(x, a, w, s.Known) })
	if found.OK {
		x := found.Value
		return []Todo{TodoFix{Fact: f.Name, Reason: x.Reason}}
	}
	return []Todo{}
}

// Why there's nothing to plan for a lookup or an act: it's running, or it can't be done. Empty if there is
// something to plan.
func settledWork(a Agent, f Fact, s State) []Todo {
	switch it := f.How.(type) {
	case HowRun:
		w := it.Work
		if running(f, s) {
			return []Todo{TodoBusy{Fact: f.Name}}
		}
		return blocked(a, f, w, s)
	default:
		return []Todo{}
	}
}

// Whether nothing more will come from the user, because they've left or are about to, and everything they
// said has been noted.
func silenced(s State) bool {
	return (s.Gone.OK || s.Leaving) && !s.Unread && !s.Thought.OK && len(s.Refused) == 0 && len(s.Hints) == 0
}

// Whether the engine continues without this fact. It has to be optional. Then it's skipped if the model
// never asks for it, if the user has left it out, if nothing more will come from the user, or if they've been
// asked for it twice.
func skipped(f Fact, s State) bool {
	return factBlank(f).OK &&
		(f.Unasked || factGuessed(f) || slices.Contains(s.Waived, f.Name) || silenced(s) ||
			!s.Unread && !slices.Contains(s.Sought, f.Name) &&
				2 <= int64(len(prelude.Filter(s.Begged, func(x string) bool { return x == f.Name }))))
}

// The last step for `F`, once everything it needs is known.
func finalStep(a Agent, f Fact, s State) []Todo {
	if skipped(f, s) {
		return []Todo{TodoSkip{Fact: f.Name}}
	}
	switch f.How.(type) {
	case HowAsk, HowInfer, HowPick:
		return []Todo{TodoAsk{Fact: f.Name}}
	case HowRun:
		return []Todo{TodoStart{Fact: f.Name}}
	case HowSay, HowConfirm:
		return todoLine(a, f, s)
	case HowKnow:
		return []Todo{}
	case HowGiven:
		return []Todo{TodoOutside{Fact: f.Name}}
	case HowWatch:
		return []Todo{TodoStuck{Fact: f.Name, Reason: "nothing that they have said shows it"}}
	default:
		panic(prelude.Unreachable)
	}
}

// The steps of the first way that is open. If there is none, these are the steps of the first way that isn't
// stuck, or else of the first one. This way, the user isn't asked to change what they've said while another way
// works.
func bestWay(name string, ways [][]Todo) []Todo {
	found := prelude.Find(ways, func(way []Todo) bool {
		return !slices.ContainsFunc(way, func(t Todo) bool { return todoIsStuck(t) || todoIsDetour(t) })
	})
	if found.OK {
		way := found.Value
		return way
	}
	found2 := prelude.Find(ways, func(way []Todo) bool { return !slices.ContainsFunc(way, todoIsStuck) })
	if found2.OK {
		way := found2.Value
		return way
	}
	return prelude.First(ways).Or([]Todo{TodoStuck{Fact: name, Reason: "it can never be done"}})
}

// The steps from `todo`, each of them once.
func Plan(a Agent, s State, name string) []Todo {
	live := counting(s.Known)
	order := webOrder(agentOpenWeb(a, live, agentDepth(a), []Links{}, []string{name}))
	if len(order.Left) == 0 && int64(len(order.Names)) <= agentDepth(a) {
		reach := reachFor(a, s, order.Names)
		return stepsIn(
			prelude.Fold(
				order.Names,
				func(found []prelude.Pair[string, []Todo], x string) []prelude.Pair[string, []Todo] {
					return slices.Concat(
						[]prelude.Pair[string, []Todo]{
							{
								First:  x,
								Second: distinctSteps(stepsFor(a, s, live, reach, found, x)),
							},
						},
						found,
					)
				},
				[]prelude.Pair[string, []Todo]{},
			),
			name,
		)
	}
	names := unseen([]string{}, slices.Concat(
		[]string{name},
		prelude.FlatMap(a.Facts, func(f Fact) []string { return slices.Concat([]string{f.Name}, FactNeeded(f)) }),
	))
	reach := reachFor(a, s, names)
	start := prelude.Map(names, func(x string) prelude.Pair[string, []Todo] {
		return prelude.Pair[string, []Todo]{
			First:  x,
			Second: []Todo{TodoStuck{Fact: x, Reason: "its needs go round in circles"}},
		}
	})
	return stepsIn(
		stepsForAll(a, s, live, reach, names, prelude.Fold(
			a.Facts,
			func(found []prelude.Pair[string, []Todo], x Fact) []prelude.Pair[string, []Todo] {
				return stepsForAll(a, s, live, reach, names, found)
			},
			start,
		)),
		name,
	)
}

// `factHolds`, if `Live` has everything that is known now.
func factHoldsIn(f Fact, live []Known) bool {
	switch f.How.(type) {
	case HowKnow:
		return prelude.All(FactAllNeeds(f), func(group []Way) bool {
			return slices.ContainsFunc(group, func(way Way) bool {
				return prelude.All(way, func(n Need) bool { return needHoldsIn(n, live) })
			})
		})
	default:
		return slices.ContainsFunc(live, func(k Known) bool { return k.Fact == f.Name })
	}
}

// The facts that `todo` looks at next after `Name`, and perhaps some more.
func agentOpenNeeds(a Agent, live []Known, name string) []string {
	value := AgentFind(a, name)
	if !value.OK {
		return []string{}
	}
	f := value.Value
	if factHoldsIn(f, live) {
		return []string{}
	}
	return prelude.Filter(FactNeeded(f), func(n string) bool {
		return !slices.ContainsFunc(live, func(k Known) bool { return k.Fact == n }) || !AgentFind(a, n).OK
	})
}

// Everything that has to be worked out for `Names`. `Web` has what was found on the levels above.
func agentOpenWeb(a Agent, live []Known, n int64, web Web, names []string) Web {
	for {
		if n == 0 {
			return web
		}
		fuel := n - 1
		if len(names) == 0 {
			return web
		}
		level := prelude.Map(names, func(name string) Links {
			return Links{Name: name, Needs: agentOpenNeeds(a, live, name)}
		})
		web2 := slices.Concat(level, web)
		n, web, names = fuel, web2, unseen(
			prelude.Map(web2, func(x2 Links) string { return x2.Name }),
			prelude.FlatMap(level, func(x3 Links) []string { return x3.Needs }),
		)
	}
}

// `Agent.covers`, if `Reach` says which facts each name leads to.
func coversBy(reach []prelude.Pair[string, []string], fact string, way Way) bool {
	return slices.ContainsFunc(way, func(n Need) bool { return lists(reach, n.Fact, fact) })
}

// `sorted`, if `Reach` says which of the facts in `Leaning` each name leads to.
func sortedBy(a Agent, f Fact, s State, reach []prelude.Pair[string, []string], group []Way) []Way {
	if int64(len(group)) < 2 {
		return group
	}
	ways := prelude.Filter(prelude.FlatMap(FactAllNeeds(f), func(group2 []Way) []Way { return group2 }), func(way Way) bool {
		return !slices.ContainsFunc(way, func(n Need) bool { return AgentIsConfirm(a, n.Fact) })
	})
	found := prelude.Find(s.Leaning, func(fact string) bool {
		return slices.ContainsFunc(group, func(way Way) bool { return coversBy(reach, fact, way) }) &&
			int64(len(prelude.Filter(ways, func(way Way) bool { return coversBy(reach, fact, way) }))) == 1
	})
	if !found.OK {
		return group
	}
	fact := found.Value
	return slices.Concat(
		prelude.Filter(group, func(way Way) bool { return coversBy(reach, fact, way) }),
		prelude.Filter(group, func(way Way) bool { return !coversBy(reach, fact, way) }),
	)
}

// The steps that were found for `Name`.
func stepsIn(found []prelude.Pair[string, []Todo], name string) []Todo {
	return prelude.MapOption(
		prelude.Find(found, func(x prelude.Pair[string, []Todo]) bool { return x.First == name }),
		func(x prelude.Pair[string, []Todo]) []Todo { return x.Second },
	).Or([]Todo{})
}

// `todo` for a single name, if `Found` has the steps for everything it needs.
func stepsFor(
	a Agent,
	s State,
	live []Known,
	reach []prelude.Pair[string, []string],
	found []prelude.Pair[string, []Todo],
	name string,
) []Todo {
	value := AgentFind(a, name)
	if !value.OK {
		return []Todo{TodoStuck{Fact: name, Reason: "there is no such fact"}}
	}
	f := value.Value
	if factHoldsIn(f, live) {
		return []Todo{}
	}
	stop := settledWork(a, f, s)
	if !(len(stop) == 0) {
		return stop
	}
	first := prelude.FlatMap(FactAllNeeds(f), func(group []Way) []Todo {
		if slices.ContainsFunc(group, func(way Way) bool {
			return prelude.All(way, func(n Need) bool { return needHoldsIn(n, live) })
		}) {
			return []Todo{}
		}
		return bestWay(name, prelude.Map(sortedBy(a, f, s, reach, group), func(way Way) []Todo {
			return prelude.FlatMap(way, func(n Need) []Todo {
				if needHoldsIn(n, live) {
					return []Todo{}
				}
				found2 := prelude.Find(live, func(k Known) bool { return k.Fact == n.Fact })
				value2 := AgentFind(a, n.Fact)
				if found2.OK && value2.OK {
					k := found2.Value
					g := value2.Value
					return []Todo{factUnfit(g, k.Value, ValueTextIn(k.Value, AgentSpoken(a, s.Known)))}
				}
				return stepsIn(found, n.Fact)
			})
		}))
	})
	if !(len(first) == 0) {
		return first
	}
	return finalStep(a, f, s)
}

// Each step once.
func distinctSteps(steps []Todo) []Todo {
	return prelude.Fold(
		steps,
		func(all []Todo, t Todo) []Todo {
			if slices.ContainsFunc(all, func(x Todo) bool { return x == t }) {
				return all
			}
			return slices.Concat(all, []Todo{t})
		},
		[]Todo{},
	)
}

// The steps for each of `Names`, given the ones that were found before.
func stepsForAll(
	a Agent,
	s State,
	live []Known,
	reach []prelude.Pair[string, []string],
	names []string,
	found []prelude.Pair[string, []Todo],
) []prelude.Pair[string, []Todo] {
	return prelude.Map(names, func(name string) prelude.Pair[string, []Todo] {
		return prelude.Pair[string, []Todo]{
			First:  name,
			Second: distinctSteps(stepsFor(a, s, live, reach, found, name)),
		}
	})
}

// Which of the facts in `Leaning` everything leads to, if there's more than one way to any of `Names`. Otherwise
// nobody asks.
func reachFor(a Agent, s State, names []string) []prelude.Pair[string, []string] {
	if len(s.Leaning) == 0 {
		return []prelude.Pair[string, []string]{}
	}
	if slices.ContainsFunc(names, func(name string) bool {
		return slices.ContainsFunc(
			prelude.MapOption(AgentFind(a, name), func(f Fact) [][]Way { return f.Needs }).Or([][]Way{}),
			func(group []Way) bool { return 1 < int64(len(group)) },
		)
	}) {
		return agentReach(a, s.Leaning)
	}
	return []prelude.Pair[string, []string]{}
}

// Everything that is missing for the user's requests, except for a yes. Only the user can give that,
// whatever the application supplies.
func lacking(a Agent, s State) []string {
	return prelude.Filter(
		prelude.FlatMap(s.Wants, func(w string) []string { return prelude.FilterMap(Plan(a, s, w), todoLacks) }),
		func(x string) bool { return !AgentIsConfirm(a, x) },
	)
}

// The facts that were missing before the application supplied something and are no longer missing.
func arrived(a Agent, s State) []string {
	left := lacking(a, s)
	return prelude.Filter(s.Lacked, func(x string) bool { return !slices.Contains(left, x) })
}

// The steps for the current request. This is the latest one that isn't stuck.
func focus(a Agent, s State) []Todo {
	return prelude.FindSome(s.Wants, func(w string) prelude.Option[[]Todo] {
		way := Plan(a, s, w)
		if slices.ContainsFunc(way, todoIsStuck) {
			return prelude.Option[[]Todo]{}
		}
		return prelude.Some(way)
	}).Or([]Todo{})
}

// The facts that the model should get from the user.
func Missing(a Agent, s State) []string {
	return prelude.FilterMap(focus(a, s), todoAsks)
}

// Whether one of the user's requests is waiting for this.
func awaited(a Agent, s State, fact string) bool {
	return slices.ContainsFunc(s.Wants, func(w string) bool {
		return slices.ContainsFunc(Plan(a, s, w), func(x Todo) bool { return x == TodoBusy{Fact: fact} })
	})
}

// The questions that keep this request from going ahead, because the user has said no or was asked three
// times without a clear answer. This doesn't wait until everything else is known, because some of it may be out
// of date by now.
func refused(a Agent, s State, want string) []string {
	own := prelude.FilterMap(
		prelude.MapOption(AgentFind(a, want), func(f Fact) []string { return FactNeeded(f) }).Or([]string{}),
		func(name string) prelude.Option[Fact] { return AgentFind(a, name) },
	)
	return prelude.FilterMap(
		slices.Concat(
			prelude.FlatMap(
				prelude.Filter(own, func(f Fact) bool { return FactConfirms(f) }),
				func(f Fact) []Todo { return todoLine(a, f, s) },
			),
			Plan(a, s, want),
		),
		func(t Todo) prelude.Option[string] {
			switch it := t.(type) {
			case TodoStuck:
				fact := it.Fact
				if AgentIsConfirm(a, fact) {
					return prelude.Some(fact)
				}
				return prelude.Option[string]{}
			default:
				return prelude.Option[string]{}
			}
		},
	)
}
