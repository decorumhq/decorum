// Generated from core/ by `lake exe render`. Don't edit it.

//! # Checking a configuration
//!
//! An agent is data, so mistakes in it can be found before anyone talks to it. `problems` lists all of them, in
//! words for the developer. An agent with problems isn't started.

use super::*;
use crate::prelude::{self};
use crate::prelude::{List, Str};

/// The facts that need themselves, directly or through others, and the ones that need such a fact.
fn agent_circles(a: &Agent) -> List<Str> {
    let left = web_order(&agent_web(a)).left;
    a.facts.iter().map(|f| f.name.clone()).filter(|name| left.iter().any(|x| x.name == *name)).collect::<List<_>>()
}

/// How many facts in a row can need the one before. Some functions of the engine call themselves for each of
/// them, and in some languages a program crashes if that goes too deep. With 100, a stack of 256 KB is more than
/// enough.
const MOST_IN_ROW: u64 = 100;

/// For each fact, how many there are in the longest row that ends with it. Facts that need themselves are left
/// out.
fn agent_rows(a: &Agent) -> List<(Str, u64)> {
    web_order(&agent_web(a)).names.into_iter().fold(List::new(), |found, name| {
        [(
            name.clone(),
            1 + agent_needed_by(a, &name)
                .into_iter()
                .fold(0, |most, n| most.max(found.iter().find(|&x| x.0 == n).map(|x| x.1).unwrap_or_default())),
        )]
        .into_iter()
        .chain(found.iter().cloned())
        .collect::<List<_>>()
    })
}

/// The check can't call itself for each fact either, so this goes through them in order.
fn row_problems(a: &Agent) -> List<Str> {
    let (name, row) = agent_rows(a).into_iter().fold((Str::from(""), 0), |most, x| if most.1 < x.1 { x } else { most });
    if row <= MOST_IN_ROW {
        List::new()
    } else {
        List::from([Str::from(format!(
            "{name} is the last of {row} facts in a row that each \
need the one before. At most {} in a row are possible",
            MOST_IN_ROW
        ))])
    }
}

/// The highest trust level that this fact can ever have.
fn fact_best(f: &Fact) -> Trust {
    match &f.how {
        How::Infer | How::Watch => Trust::Assumed,
        How::Ask | How::Pick { .. } => Trust::Heard,
        _ => Trust::Verified,
    }
}

fn need_problems(a: &Agent, f: &Fact) -> List<Str> {
    fact_all_needs(f)
        .into_iter()
        .flat_map(|group| {
            if group.is_empty() {
                List::from([Str::from(format!("{} has an either without alternatives", f.name))])
            } else if group.iter().any(|way| way.is_empty()) {
                List::from([Str::from(format!("{} has an either with an empty alternative", f.name))])
            } else {
                group
                    .iter()
                    .flat_map(|way| {
                        way.iter()
                            .filter_map(|n| match agent_find(a, &n.fact) {
                                None => Some(Str::from(format!("{} needs {}, which doesn't exist", f.name, n.fact))),
                                Some(g) => match &g.how {
                                    How::Know { .. } => Some(Str::from(format!(
                                        "{} needs {}, but reference text can't be in needs",
                                        f.name, n.fact
                                    ))),
                                    _ => {
                                        if trust_covers(fact_best(&g), n.trust) {
                                            None
                                        } else {
                                            Some(Str::from(format!(
                                                "{} needs {} to have a higher trust level than it can \
ever have",
                                                f.name, n.fact
                                            )))
                                        }
                                    }
                                },
                            })
                            .collect::<List<_>>()
                    })
                    .collect::<List<_>>()
            }
        })
        .collect::<List<_>>()
}

/// A hint for a line that should mention `fact` but can't rely on it, because it's only in some of the
/// alternatives of an `either`.
fn either_hint(a: &Agent, f: &Fact, fact: &str) -> Str {
    let groups = fact_all_needs(f)
        .into_iter()
        .filter(|group| 1 < group.len() as u64 && group.iter().any(|way| way.iter().any(|n| n.fact == *fact)))
        .collect::<List<_>>();
    if groups.is_empty() {
        Str::from("")
    } else if groups.iter().any(|group| group.iter().any(|way| way.iter().any(|n| agent_is_secret(a, &n.fact)))) {
        Str::from(
            ". The either that it's in contains a secret, so its \
name can't be used in a line. Put the either behind \
a lookup that isn't secret, and use that lookup instead",
        )
    } else {
        Str::from(
            ". It's in an either, so use the name of the either \
instead",
        )
    }
}

/// Checks a line. It may only use values that are certain to be known when it's said, and no secrets.
fn line_problems(a: &Agent, f: &Fact, what: &str, line: &[Piece], more: &[Str]) -> List<Str> {
    line.iter()
        .flat_map(|p| match p {
            Piece::Words { .. } => List::new(),
            Piece::Value { facts } => {
                let sure = facts.iter().any(|x| prelude::includes(more, x))
                    || fact_all_needs(f).into_iter().any(|group| {
                        !group.is_empty()
                            && group.iter().all(|way| way.iter().any(|n| prelude::includes(facts, &n.fact)))
                    });
                let label = Str::from(format!("{{{}}}", prelude::join(facts.iter(), " or ")));
                let why = if facts.iter().any(|x| prelude::includes(&fact_needed(f), x)) {
                    Str::from(format!(
                        ", which isn't always known{}",
                        facts.iter().fold(Str::from(""), |hint, x| if hint.is_empty() {
                            either_hint(a, f, x)
                        } else {
                            hint
                        })
                    ))
                } else {
                    Str::from(", which isn't in its needs")
                };
                (if sure {
                    List::new()
                } else {
                    List::from([Str::from(format!("the {what} of {} uses {label}{why}", f.name))])
                })
                .into_iter()
                .chain(facts.iter().filter_map(|fact| match agent_find(a, fact) {
                    Some(g) => {
                        if g.secret {
                            Some(Str::from(format!("the {what} of {} says {{{fact}}}, which is secret", f.name)))
                        } else if g.optional.as_deref() == Some("") {
                            Some(Str::from(format!(
                                "the {what} of {} says {{{fact}}}, which the user can \
leave out. Set the text to say in that case: optional: \
\"no {fact}\"",
                                f.name
                            )))
                        } else {
                            None
                        }
                    }
                    None => {
                        if sure {
                            Some(Str::from(format!("the {what} of {} says {{{fact}}}, which doesn't exist", f.name)))
                        } else {
                            None
                        }
                    }
                }))
                .collect::<List<_>>()
            }
        })
        .collect::<List<_>>()
}

/// Checks that a question mentions what the yes covers: every value that the user said or picked, or that the
/// model worked out, unless it's secret.
fn consent_problems(a: &Agent, f: &Fact, line: &[Piece]) -> List<Str> {
    fact_needed(f)
        .into_iter()
        .filter_map(|fact| match agent_find(a, &fact) {
            None => None,
            Some(g) => {
                if !fact_open(&g) || g.secret || prelude::includes(&line_facts(line), &fact) {
                    None
                } else {
                    Some(Str::from(format!(
                        "{} asks for a yes without mentioning {{{fact}}}{}",
                        f.name,
                        either_hint(a, f, &fact)
                    )))
                }
            }
        })
        .collect::<List<_>>()
}

/// Checks that the yes covers everything that the act uses.
fn cover_problems(a: &Agent, f: &Fact) -> List<Str> {
    fact_needed(f)
        .into_iter()
        .filter_map(|name| agent_find(a, &name))
        .flat_map(|c| {
            if !fact_confirms(&c) {
                List::new()
            } else {
                fact_needed(f)
                    .into_iter()
                    .filter_map(|fact| {
                        if fact == c.name || prelude::includes(&fact_needed(&c), &fact) {
                            None
                        } else {
                            Some(Str::from(format!(
                                "{} needs {fact}, but {} doesn't, so a yes wouldn't \
cover it",
                                f.name, c.name
                            )))
                        }
                    })
                    .collect::<List<_>>()
            }
        })
        .collect::<List<_>>()
}

fn work_problems(a: &Agent, f: &Fact, w: &Work) -> List<Str> {
    line_problems(a, f, "wait line", &w.wait, &[])
        .into_iter()
        .chain(line_problems(a, f, "done line", &w.done, std::slice::from_ref(&f.name)))
        .chain(line_problems(a, f, "unsure line", &w.unsure, &[]))
        .chain(if w.tries == Some(0) {
            List::from([Str::from(format!("tries of {} must be at least 1", f.name))])
        } else {
            List::new()
        })
        .chain(if w.limit == Some(0) {
            List::from([Str::from(format!("limit of {} must be more than 0", f.name))])
        } else {
            List::new()
        })
        .chain(if w.act || w.done.is_empty() && w.unsure.is_empty() {
            List::new()
        } else {
            List::from([Str::from(format!("{} is a lookup, so it can't have a done or unsure line", f.name))])
        })
        .chain(cover_problems(a, f))
        .chain(w.changes.as_ref().cloned().unwrap_or_default().into_iter().filter_map(|x| {
            if agent_find(a, &x).is_some() {
                None
            } else {
                Some(Str::from(format!("{} changes {x}, which doesn't exist", f.name)))
            }
        }))
        .collect::<List<_>>()
}

fn empty_line(f: &Fact, line: &[Piece]) -> List<Str> {
    if line.is_empty() { List::from([Str::from(format!("the line of {} is empty", f.name))]) } else { List::new() }
}

fn how_problems(a: &Agent, f: &Fact) -> List<Str> {
    match &f.how {
        How::Run { work: w } => work_problems(a, f, w),
        How::Say { line } => {
            line_problems(a, f, "line", line, &[]).into_iter().chain(empty_line(f, line)).collect::<List<_>>()
        }
        How::Confirm { line, .. } => line_problems(a, f, "confirm line", line, &[])
            .into_iter()
            .chain(empty_line(f, line))
            .chain(consent_problems(a, f, line))
            .collect::<List<_>>(),
        How::Pick { list } => match agent_find(a, list) {
            None => List::new(),
            Some(g) => (if g.secret {
                List::from([Str::from(format!("{} picks from {list}, which is secret", f.name))])
            } else {
                List::new()
            })
            .into_iter()
            .chain(match &g.how {
                How::Run { .. } | How::Given => List::new(),
                _ => List::from([Str::from(format!("{} picks from {list}, which isn't a lookup or a given", f.name))]),
            })
            .collect::<List<_>>(),
        },
        How::Given => {
            if f.needs.is_empty() {
                List::new()
            } else {
                List::from([Str::from(format!("{} is a given, so it can't have needs", f.name))])
            }
        }
        How::Watch => {
            if f.needs.is_empty() {
                List::new()
            } else {
                List::from([Str::from(format!("{} is a watch, so it can't have needs", f.name))])
            }
        }
        _ => List::new(),
    }
}

fn option_problems(f: &Fact) -> List<Str> {
    (if f.optional.is_some() && fact_blank(f).is_none() {
        List::from([Str::from(format!("{} can't be optional. Only an ask or an infer can", f.name))])
    } else {
        List::new()
    })
    .into_iter()
    .chain(if f.unasked && f.optional.is_none() {
        List::from([Str::from(format!("{} is unasked, so it also has to be optional", f.name))])
    } else {
        List::new()
    })
    .collect::<List<_>>()
}

fn twice(names: &[Str]) -> List<Str> {
    names.iter().filter(|&n| 1 < names.iter().filter(|&m| *m == *n).count() as u64).cloned().collect::<List<_>>()
}

pub fn agent_problems(a: &Agent) -> List<Str> {
    let names = a.facts.iter().map(|f| f.name.clone()).collect::<List<_>>();
    twice(&names)
        .into_iter()
        .map(|n| Str::from(format!("{n} is defined more than once")))
        .chain(a.can.iter().chain(a.always.iter()).filter_map(|n| {
            if prelude::includes(&names, n) { None } else { Some(Str::from(format!("{n} doesn't exist"))) }
        }))
        .chain(if twice(&names).is_empty() {
            agent_circles(a)
                .into_iter()
                .map(|n| Str::from(format!("{n} needs itself")))
                .chain(row_problems(a))
                .collect::<List<_>>()
        } else {
            List::new()
        })
        .chain(a.facts.iter().flat_map(|f| need_problems(a, f)))
        .chain(a.facts.iter().flat_map(|f| how_problems(a, f)))
        .chain(a.facts.iter().flat_map(option_problems))
        .chain(if a.pace.limit == 0 { List::from([Str::from("pace.limit must be more than 0")]) } else { List::new() })
        .collect::<List<_>>()
}

/// The problems in one of the agent's other languages that it doesn't have in its first language.
fn tongue_problems(a: &Agent, t: &Tongue) -> List<Str> {
    t.lines
        .iter()
        .filter_map(|w| {
            if agent_find(a, &w.fact).is_some() { None } else { Some(Str::from(format!("{} doesn't exist", w.fact))) }
        })
        .chain(
            agent_problems(&agent_in_tongue(a.clone(), t))
                .into_iter()
                .filter(|p| !prelude::includes(&agent_problems(a), p)),
        )
        .collect::<List<_>>()
}

fn language_problems(a: &Agent) -> List<Str> {
    match &a.language {
        None => {
            if a.tongues.is_empty() {
                List::new()
            } else {
                List::from([Str::from(
                    "the agent has several languages, but no fact says which \
one the user speaks",
                )])
            }
        }
        Some(l) => match agent_find(a, l) {
            None => List::from([Str::from(format!("{l} doesn't exist"))]),
            Some(f) => {
                if f.secret {
                    List::from([Str::from(format!(
                        "{l} says which language the user speaks, so it can't \
be secret"
                    ))])
                } else {
                    List::new()
                }
            }
        },
    }
}

/// All problems of the agent, in all of its languages.
pub fn agent_all_problems(a: &Agent) -> List<Str> {
    agent_problems(a)
        .into_iter()
        .chain(language_problems(a))
        .chain(a.tongues.iter().flat_map(|t| {
            tongue_problems(a, t).into_iter().map(|p| Str::from(format!("{}: {p}", t.language))).collect::<List<_>>()
        }))
        .collect::<List<_>>()
}
