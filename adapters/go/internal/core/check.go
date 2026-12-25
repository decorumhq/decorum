// Code generated from core/ by `lake exe render`. DO NOT EDIT.

// # Checking a configuration
//
// An agent is data, so mistakes in it can be found before anyone talks to it. `problems` lists all of them, in
// words for the developer. An agent with problems isn't started.

package core

import (
	"slices"
	"strconv"
	"strings"

	"github.com/decorumhq/decorum/adapters/go/internal/prelude"
)

// The facts that need themselves, directly or through others, and the ones that need such a fact.
func agentCircles(a Agent) []string {
	left := webOrder(agentWeb(a)).Left
	return prelude.Filter(prelude.Map(a.Facts, func(f Fact) string { return f.Name }), func(name string) bool {
		return slices.ContainsFunc(left, func(x Links) bool { return x.Name == name })
	})
}

// How many facts in a row can need the one before. Some functions of the engine call themselves for each of
// them, and in some languages a program crashes if that goes too deep. With 100, a stack of 256 KB is more than
// enough.
var mostInRow int64 = 100

// For each fact, how many there are in the longest row that ends with it. Facts that need themselves are left
// out.
func agentRows(a Agent) []prelude.Pair[string, int64] {
	return prelude.Fold(
		webOrder(agentWeb(a)).Names,
		func(found []prelude.Pair[string, int64], name string) []prelude.Pair[string, int64] {
			return slices.Concat(
				[]prelude.Pair[string, int64]{
					{
						First: name,
						Second: 1 +
							prelude.Fold(
								agentNeededBy(a, name),
								func(most int64, n string) int64 {
									return max(most, prelude.MapOption(
										prelude.Find(found, func(x prelude.Pair[string, int64]) bool { return x.First == n }),
										func(x prelude.Pair[string, int64]) int64 { return x.Second },
									).Or(0))
								},
								0,
							),
					},
				},
				found,
			)
		},
		[]prelude.Pair[string, int64]{},
	)
}

// The check can't call itself for each fact either, so this goes through them in order.
func rowProblems(a Agent) []string {
	value := prelude.Fold(
		agentRows(a),
		func(most prelude.Pair[string, int64], x prelude.Pair[string, int64]) prelude.Pair[string, int64] {
			if most.Second < x.Second {
				return x
			}
			return most
		},
		prelude.Pair[string, int64]{First: "", Second: 0},
	)
	name := value.First
	row := value.Second
	if row <= mostInRow {
		return []string{}
	}
	return []string{
		name + " is the last of " + strconv.FormatInt(row, 10) +
			" facts in a row that each need the one before. At most " +
			strconv.FormatInt(mostInRow, 10) +
			" in a row are possible",
	}
}

// The highest trust level that this fact can ever have.
func factBest(f Fact) Trust {
	switch f.How.(type) {
	case HowInfer, HowWatch:
		return TrustAssumed
	case HowAsk, HowPick:
		return TrustHeard
	default:
		return TrustVerified
	}
}

func needProblems(a Agent, f Fact) []string {
	return prelude.FlatMap(FactAllNeeds(f), func(group []Way) []string {
		if len(group) == 0 {
			return []string{f.Name + " has an either without alternatives"}
		}
		if slices.ContainsFunc(group, func(way Way) bool { return len(way) == 0 }) {
			return []string{f.Name + " has an either with an empty alternative"}
		}
		return prelude.FlatMap(group, func(way Way) []string {
			return prelude.FilterMap(way, func(n Need) prelude.Option[string] {
				value := AgentFind(a, n.Fact)
				if !value.OK {
					return prelude.Some(f.Name + " needs " + n.Fact + ", which doesn't exist")
				}
				g := value.Value
				switch g.How.(type) {
				case HowKnow:
					return prelude.Some(f.Name + " needs " + n.Fact + ", but reference text can't be in needs")
				default:
					if TrustCovers(factBest(g), n.Trust) {
						return prelude.Option[string]{}
					}
					return prelude.Some(f.Name + " needs " + n.Fact +
						" to have a higher trust level than it can ever have")
				}
			})
		})
	})
}

// A hint for a line that should mention `Fact` but can't rely on it, because it's only in some of the
// alternatives of an `either`.
func eitherHint(a Agent, f Fact, fact string) string {
	groups := prelude.Filter(FactAllNeeds(f), func(group []Way) bool {
		return 1 < int64(len(group)) &&
			slices.ContainsFunc(group, func(way Way) bool {
				return slices.ContainsFunc(way, func(n Need) bool { return n.Fact == fact })
			})
	})
	if len(groups) == 0 {
		return ""
	}
	if slices.ContainsFunc(groups, func(group []Way) bool {
		return slices.ContainsFunc(group, func(way Way) bool {
			return slices.ContainsFunc(way, func(n Need) bool { return AgentIsSecret(a, n.Fact) })
		})
	}) {
		return ". The either that it's in contains a secret, so its name can't be used in a line. Put the either behind a lookup that isn't secret, and use that lookup instead"
	}
	return ". It's in an either, so use the name of the either instead"
}

// Checks a line. It may only use values that are certain to be known when it's said, and no secrets.
func lineProblems(a Agent, f Fact, what string, line Line, more []string) []string {
	return prelude.FlatMap(line, func(p Piece) []string {
		switch it := p.(type) {
		case PieceWords:
			return []string{}
		case PieceValue:
			facts := it.Facts
			sure := slices.ContainsFunc(facts, func(x string) bool { return slices.Contains(more, x) }) ||
				slices.ContainsFunc(FactAllNeeds(f), func(group []Way) bool {
					return !(len(group) == 0) &&
						prelude.All(group, func(way Way) bool {
							return slices.ContainsFunc(way, func(n Need) bool { return slices.Contains(facts, n.Fact) })
						})
				})
			label := "{" + strings.Join(facts, " or ") + "}"
			why := ", which isn't in its needs"
			if slices.ContainsFunc(facts, func(x string) bool { return slices.Contains(FactNeeded(f), x) }) {
				why = ", which isn't always known" +
					prelude.Fold(
						facts,
						func(hint string, x string) string {
							if hint == "" {
								return eitherHint(a, f, x)
							}
							return hint
						},
						"",
					)
			}
			var value []string
			if sure {
				value = []string{}
			} else {
				value = []string{"the " + what + " of " + f.Name + " uses " + label + why}
			}
			return slices.Concat(value, prelude.FilterMap(facts, func(fact string) prelude.Option[string] {
				value2 := AgentFind(a, fact)
				if value2.OK {
					g := value2.Value
					if g.Secret {
						return prelude.Some("the " + what + " of " + f.Name + " says {" + fact + "}, which is secret")
					}
					if g.Optional == prelude.Some("") {
						return prelude.Some("the " + what + " of " + f.Name + " says {" + fact +
							"}, which the user can leave out. Set the text to say in that case: optional: \"no " +
							fact +
							"\"")
					}
					return prelude.Option[string]{}
				}
				if sure {
					return prelude.Some("the " + what + " of " + f.Name + " says {" + fact + "}, which doesn't exist")
				}
				return prelude.Option[string]{}
			}))
		default:
			panic(prelude.Unreachable)
		}
	})
}

// Checks that a question mentions what the yes covers: every value that the user said or picked, or that the
// model worked out, unless it's secret.
func consentProblems(a Agent, f Fact, line Line) []string {
	return prelude.FilterMap(FactNeeded(f), func(fact string) prelude.Option[string] {
		value := AgentFind(a, fact)
		if !value.OK {
			return prelude.Option[string]{}
		}
		g := value.Value
		if !FactOpen(g) || g.Secret || slices.Contains(lineFacts(line), fact) {
			return prelude.Option[string]{}
		}
		return prelude.Some(f.Name + " asks for a yes without mentioning {" + fact + "}" + eitherHint(a, f, fact))
	})
}

// Checks that the yes covers everything that the act uses.
func coverProblems(a Agent, f Fact) []string {
	return prelude.FlatMap(prelude.FilterMap(FactNeeded(f), func(name string) prelude.Option[Fact] { return AgentFind(a, name) }), func(c Fact) []string {
		if !FactConfirms(c) {
			return []string{}
		}
		return prelude.FilterMap(FactNeeded(f), func(fact string) prelude.Option[string] {
			if fact == c.Name || slices.Contains(FactNeeded(c), fact) {
				return prelude.Option[string]{}
			}
			return prelude.Some(f.Name + " needs " + fact + ", but " + c.Name +
				" doesn't, so a yes wouldn't cover it")
		})
	})
}

func workProblems(a Agent, f Fact, w Work) []string {
	value := []string{}
	if w.Tries == prelude.Some[int64](0) {
		value = []string{"tries of " + f.Name + " must be at least 1"}
	}
	value2 := []string{}
	if w.Limit == prelude.Some[int64](0) {
		value2 = []string{"limit of " + f.Name + " must be more than 0"}
	}
	var value3 []string
	if w.Act || len(w.Done) == 0 && len(w.Unsure) == 0 {
		value3 = []string{}
	} else {
		value3 = []string{f.Name + " is a lookup, so it can't have a done or unsure line"}
	}
	return slices.Concat(lineProblems(a, f, "wait line", w.Wait, []string{}), lineProblems(a, f, "done line", w.Done, []string{f.Name}), lineProblems(a, f, "unsure line", w.Unsure, []string{}), value, value2, value3, coverProblems(a, f), prelude.FilterMap(w.Changes.Or([]string{}), func(x string) prelude.Option[string] {
		if AgentFind(a, x).OK {
			return prelude.Option[string]{}
		}
		return prelude.Some(f.Name + " changes " + x + ", which doesn't exist")
	}))
}

func emptyLine(f Fact, line Line) []string {
	if len(line) == 0 {
		return []string{"the line of " + f.Name + " is empty"}
	}
	return []string{}
}

func howProblems(a Agent, f Fact) []string {
	switch it := f.How.(type) {
	case HowRun:
		w := it.Work
		return workProblems(a, f, w)
	case HowSay:
		line := it.Line
		return slices.Concat(lineProblems(a, f, "line", line, []string{}), emptyLine(f, line))
	case HowConfirm:
		line := it.Line
		return slices.Concat(
			lineProblems(a, f, "confirm line", line, []string{}),
			emptyLine(f, line),
			consentProblems(a, f, line),
		)
	case HowPick:
		list := it.List
		value := AgentFind(a, list)
		if !value.OK {
			return []string{}
		}
		g := value.Value
		value2 := []string{}
		if g.Secret {
			value2 = []string{f.Name + " picks from " + list + ", which is secret"}
		}
		var value3 []string
		switch g.How.(type) {
		case HowRun, HowGiven:
			value3 = []string{}
		default:
			value3 = []string{f.Name + " picks from " + list + ", which isn't a lookup or a given"}
		}
		return slices.Concat(value2, value3)
	case HowGiven:
		if len(f.Needs) == 0 {
			return []string{}
		}
		return []string{f.Name + " is a given, so it can't have needs"}
	case HowWatch:
		if len(f.Needs) == 0 {
			return []string{}
		}
		return []string{f.Name + " is a watch, so it can't have needs"}
	default:
		return []string{}
	}
}

func optionProblems(f Fact) []string {
	value := []string{}
	if f.Optional.OK && !factBlank(f).OK {
		value = []string{f.Name + " can't be optional. Only an ask or an infer can"}
	}
	value2 := []string{}
	if f.Unasked && !f.Optional.OK {
		value2 = []string{f.Name + " is unasked, so it also has to be optional"}
	}
	return slices.Concat(value, value2)
}

func twice(names []string) []string {
	return prelude.Filter(names, func(n string) bool {
		return 1 < int64(len(prelude.Filter(names, func(m string) bool { return m == n })))
	})
}

func AgentProblems(a Agent) []string {
	names := prelude.Map(a.Facts, func(f Fact) string { return f.Name })
	value := []string{}
	if len(twice(names)) == 0 {
		value = slices.Concat(
			prelude.Map(agentCircles(a), func(n string) string { return n + " needs itself" }),
			rowProblems(a),
		)
	}
	value2 := []string{}
	if a.Pace.Limit == 0 {
		value2 = []string{"pace.limit must be more than 0"}
	}
	return slices.Concat(
		prelude.Map(twice(names), func(n string) string { return n + " is defined more than once" }),
		prelude.FilterMap(slices.Concat(a.Can, a.Always), func(n string) prelude.Option[string] {
			if slices.Contains(names, n) {
				return prelude.Option[string]{}
			}
			return prelude.Some(n + " doesn't exist")
		}),
		value,
		prelude.FlatMap(a.Facts, func(f Fact) []string { return needProblems(a, f) }),
		prelude.FlatMap(a.Facts, func(f Fact) []string { return howProblems(a, f) }),
		prelude.FlatMap(a.Facts, optionProblems),
		value2,
	)
}

// The problems in one of the agent's other languages that it doesn't have in its first language.
func tongueProblems(a Agent, t Tongue) []string {
	return slices.Concat(
		prelude.FilterMap(t.Lines, func(w Wording) prelude.Option[string] {
			if AgentFind(a, w.Fact).OK {
				return prelude.Option[string]{}
			}
			return prelude.Some(w.Fact + " doesn't exist")
		}),
		prelude.Filter(
			AgentProblems(agentInTongue(a, t)),
			func(p string) bool { return !slices.Contains(AgentProblems(a), p) },
		),
	)
}

func languageProblems(a Agent) []string {
	if !a.Language.OK {
		if len(a.Tongues) == 0 {
			return []string{}
		}
		return []string{
			"the agent has several languages, but no fact says which one the user speaks",
		}
	}
	l := a.Language.Value
	value := AgentFind(a, l)
	if !value.OK {
		return []string{l + " doesn't exist"}
	}
	f := value.Value
	if f.Secret {
		return []string{l + " says which language the user speaks, so it can't be secret"}
	}
	return []string{}
}

// All problems of the agent, in all of its languages.
func AgentAllProblems(a Agent) []string {
	return slices.Concat(AgentProblems(a), languageProblems(a), prelude.FlatMap(a.Tongues, func(t Tongue) []string {
		return prelude.Map(tongueProblems(a, t), func(p string) string { return t.Language + ": " + p })
	}))
}
