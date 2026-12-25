// Generated from core/ by `lake exe render`. Don't edit it.

//! # Working backwards
//!
//! `todo` starts from a fact that is wanted and finds the steps that have to happen first. There is no other
//! planner: asking for a phone number, looking up a customer, reading out a legal notice and getting a yes are
//! all handled as the next thing that is missing.

use super::*;
use crate::prelude::{self};
use crate::prelude::{List, Str};

/// A step that has to happen next.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum Todo {
    /// The model has to get this from the user or work it out.
    Ask { fact: Str },
    /// This is left out, so continue without it.
    Skip { fact: Str },
    /// Only the application can supply this, perhaps after the user has done something.
    Outside { fact: Str },
    /// Everything this lookup or act needs is known, so it can start.
    Start { fact: Str },
    /// This line can be said now.
    Tell { fact: Str },
    /// This is already running or being said.
    Busy { fact: Str },
    /// This didn't work with the current values, but it may work with others.
    Fix { fact: Str, reason: Str },
    /// This can't be done, at least for now. The model says why and doesn't ask for anything else that it
    /// needs.
    Stuck { fact: Str, reason: Str },
}

pub(super) fn todo_is_stuck(todo2: &Todo) -> bool {
    matches!(todo2, Todo::Stuck { .. })
}

/// Whether the engine can do this without the user.
pub(super) fn todo_is_ready(todo2: &Todo) -> bool {
    matches!(todo2, Todo::Start { .. } | Todo::Skip { .. })
}

/// Whether this is something that didn't work with the current values.
pub(super) fn todo_is_fix(todo2: &Todo) -> bool {
    matches!(todo2, Todo::Fix { .. })
}

/// Whether this can only continue if a known value changes or if the application supplies something.
fn todo_is_detour(todo2: &Todo) -> bool {
    matches!(todo2, Todo::Fix { .. } | Todo::Outside { .. })
}

/// The fact that the model has to ask for, if this is a step for the model.
fn todo_asks(todo2: &Todo) -> Option<Str> {
    match todo2 {
        Todo::Ask { fact } => Some(fact.clone()),
        Todo::Outside { fact } => Some(fact.clone()),
        Todo::Fix { fact, .. } => Some(fact.clone()),
        _ => None,
    }
}

/// The fact that is missing, if the engine can't get it by itself.
fn todo_lacks(todo2: &Todo) -> Option<Str> {
    match todo2 {
        Todo::Ask { fact } => Some(fact.clone()),
        Todo::Outside { fact } => Some(fact.clone()),
        Todo::Fix { fact, .. } => Some(fact.clone()),
        Todo::Stuck { fact, .. } => Some(fact.clone()),
        _ => None,
    }
}

/// Whether the fact is known or, for reference text, may be used.
pub(super) fn fact_holds(f: &Fact, s: &State) -> bool {
    match &f.how {
        How::Know { .. } => fact_ready(f, &s.known),
        _ => look(&s.known, &f.name).is_some(),
    }
}

/// Removes values that can change without the user wanting something else. A change in one of those is no
/// reason to do something again, or to ask for it again.
pub(super) fn lasting(a: &Agent, roots: &[Input]) -> List<Input> {
    roots.iter().filter(|&i| !agent_find(a, &i.fact).is_some_and(|f| fact_drifts(&f))).cloned().collect::<List<_>>()
}

/// Whether this "no" still applies to the current values. A lookup can have another result as soon as any of
/// its inputs has changed. But an act isn't tried again because a lookup or the application now says something
/// else.
fn failure_stands(x: &Failure, a: &Agent, w: &Work, known: &[Known]) -> bool {
    !x.broke && !x.again && current(&(if w.act { lasting(a, &x.roots) } else { x.inputs.clone() }), known)
}

/// The step for a fact that is known but doesn't meet the need. `text` is its value in the language that the
/// user speaks.
fn fact_unfit(f: &Fact, v: &Value, text: &str) -> Todo {
    if fact_open(f) {
        Todo::Fix {
            fact: f.name.clone(),
            reason: if f.secret { Str::from("that will not do") } else { Str::from(format!("it cannot be {text}")) },
        }
    } else {
        Todo::Stuck {
            fact: f.name.clone(),
            reason: if f.secret {
                Str::from("it is not what it has to be")
            } else if !fact_watched(f) {
                Str::from(format!("it is {text}"))
            } else if v.data == *"false" {
                Str::from("nothing that they have said shows it")
            } else {
                Str::from(
                    "they have said so, and it has to wait as long as that \
is so",
                )
            },
        }
    }
}

/// Whether the user has said no to this question. If only a lookup or the application says something else
/// now, it's still the same question.
pub(super) fn refused_line(a: &Agent, f: &Fact, s: &State) -> bool {
    s.declined.iter().any(|q| q.fact == f.name && current(&lasting(a, &q.roots), &s.known))
}

/// Whether the user has already been asked this three times.
pub(super) fn worn_line(a: &Agent, f: &Fact, s: &State) -> bool {
    3 <= s.asked.iter().filter(|&q| q.fact == f.name && current(&lasting(a, &q.roots), &s.known)).count() as u64
}

/// What still has to happen until the user has heard a line and, if it's a question, has said yes to it.
fn todo_line(a: &Agent, f: &Fact, s: &State) -> List<Todo> {
    if s.talk.iter().any(|t| t.line.as_deref() == Some(&*f.name) && t.hearing == Hearing::Saying) {
        List::from([Todo::Busy { fact: f.name.clone() }])
    } else if s.question.as_ref().is_some_and(|q| q.fact == f.name && !question_outdated(a, q, &s.known)) {
        List::from([Todo::Busy { fact: f.name.clone() }])
    } else if fact_confirms(f) && refused_line(a, f, s) {
        List::from([Todo::Stuck { fact: f.name.clone(), reason: Str::from("they said no") }])
    } else if fact_confirms(f) && worn_line(a, f, s) {
        List::from([Todo::Stuck {
            fact: f.name.clone(),
            reason: Str::from("we asked three times and got no clear answer"),
        }])
    } else {
        List::from([Todo::Tell { fact: f.name.clone() }])
    }
}

/// Whether this is running. A lookup that was started with values that have changed since doesn't count.
pub(super) fn running(f: &Fact, s: &State) -> bool {
    s.runs.iter().any(|r| r.fact == f.name && !r.aside && !r.late && (fact_acts(f) || current(&r.inputs, &s.known)))
}

/// The number of attempts that count against the limit. If the agent sets `tries`, a "no" counts too, and so
/// does a run that hasn't returned yet, because several at once could otherwise get around the limit. Without
/// `tries`, only errors and timeouts count, and those of a what-if only count against other what-ifs
/// (`aside`).
pub(super) fn attempts(f: &Fact, w: &Work, aside: bool, s: &State) -> u64 {
    let failed = s.failures.iter().filter(|&x| x.fact == f.name && !x.free).cloned().collect::<List<_>>();
    if w.tries.is_some() {
        failed.len() as u64 + s.runs.iter().filter(|&r| r.fact == f.name && !r.late).count() as u64
    } else {
        failed.iter().filter(|&x| x.broke && (aside || !x.aside)).count() as u64
    }
}

pub(super) fn work_limit_of_tries(w: &Work) -> u64 {
    w.tries.unwrap_or(3)
}

/// Why a lookup or an act can't start because of earlier failures. Empty if it can.
fn blocked(a: &Agent, f: &Fact, w: &Work, s: &State) -> List<Todo> {
    let failed = s.failures.iter().filter(|&x| x.fact == f.name).cloned().collect::<List<_>>();
    let counted = failed.iter().filter(|&x| !x.free).cloned().collect::<List<_>>();
    if w.act && failed.iter().any(|x| x.broke) {
        List::from([Todo::Stuck {
            fact: f.name.clone(),
            reason: Str::from(format!(
                "something went wrong while it was being done, and nobody \
can tell whether it was done or not. {}It must not \
be done again",
                (if w.unsure.is_empty() {
                    Str::from("Say exactly that. ")
                } else {
                    Str::from("They have been told. ")
                })
            )),
        }])
    } else if work_limit_of_tries(w) <= attempts(f, w, false, s) {
        if (counted.len() as u64) < work_limit_of_tries(w) {
            List::from([Todo::Busy { fact: f.name.clone() }])
        } else {
            List::from([Todo::Stuck {
                fact: f.name.clone(),
                reason: Str::from(format!(
                    "{} it cannot be tried again in this conversation",
                    counted
                        .last()
                        .map(|x| Str::from(format!("{}, and", x.reason)))
                        .unwrap_or_else(|| Str::from("it did not work out, and"))
                )),
            }])
        }
    } else {
        match failed.iter().find(|&x| failure_stands(x, a, w, &s.known)).cloned() {
            Some(x) => List::from([Todo::Fix { fact: f.name.clone(), reason: x.reason }]),
            None => List::new(),
        }
    }
}

/// Why there's nothing to plan for a lookup or an act: it's running, or it can't be done. Empty if there is
/// something to plan.
fn settled_work(a: &Agent, f: &Fact, s: &State) -> List<Todo> {
    match &f.how {
        How::Run { work: w } => {
            if running(f, s) {
                List::from([Todo::Busy { fact: f.name.clone() }])
            } else {
                blocked(a, f, w, s)
            }
        }
        _ => List::new(),
    }
}

/// Whether nothing more will come from the user, because they've left or are about to, and everything they
/// said has been noted.
fn silenced(s: &State) -> bool {
    (s.gone.is_some() || s.leaving) && !s.unread && s.thought.is_none() && s.refused.is_empty() && s.hints.is_empty()
}

/// Whether the engine continues without this fact. It has to be optional. Then it's skipped if the model
/// never asks for it, if the user has left it out, if nothing more will come from the user, or if they've been
/// asked for it twice.
fn skipped(f: &Fact, s: &State) -> bool {
    fact_blank(f).is_some()
        && (f.unasked
            || fact_guessed(f)
            || prelude::includes(&s.waived, &f.name)
            || silenced(s)
            || !s.unread
                && !prelude::includes(&s.sought, &f.name)
                && 2 <= s.begged.iter().filter(|&x| *x == f.name).count() as u64)
}

/// The last step for `f`, once everything it needs is known.
fn final_step(a: &Agent, f: &Fact, s: &State) -> List<Todo> {
    if skipped(f, s) {
        List::from([Todo::Skip { fact: f.name.clone() }])
    } else {
        match &f.how {
            How::Ask | How::Infer | How::Pick { .. } => List::from([Todo::Ask { fact: f.name.clone() }]),
            How::Run { .. } => List::from([Todo::Start { fact: f.name.clone() }]),
            How::Say { .. } | How::Confirm { .. } => todo_line(a, f, s),
            How::Know { .. } => List::new(),
            How::Given => List::from([Todo::Outside { fact: f.name.clone() }]),
            How::Watch => List::from([Todo::Stuck {
                fact: f.name.clone(),
                reason: Str::from("nothing that they have said shows it"),
            }]),
        }
    }
}

/// The steps of the first way that is open. If there is none, these are the steps of the first way that isn't
/// stuck, or else of the first one. This way, the user isn't asked to change what they've said while another way
/// works.
fn best_way(name: &str, ways: &[List<Todo>]) -> List<Todo> {
    match ways.iter().find(|&way| !way.iter().any(|t| todo_is_stuck(t) || todo_is_detour(t))).cloned() {
        Some(way) => way,
        None => match ways.iter().find(|&way| !way.iter().any(todo_is_stuck)).cloned() {
            Some(way) => way,
            None => ways.first().cloned().unwrap_or_else(|| {
                List::from([Todo::Stuck { fact: Str::from(name), reason: Str::from("it can never be done") }])
            }),
        },
    }
}

/// The steps from `todo`, each of them once.
pub fn plan(a: &Agent, s: &State, name: &str) -> List<Todo> {
    let live = counting(&s.known);
    let order = web_order(&agent_open_web(a, &live, agent_depth(a), List::new(), List::from([Str::from(name)])));
    if order.left.is_empty() && (order.names.len() as u64) <= agent_depth(a) {
        let reach = reach_for(a, s, &order.names);
        steps_in(
            &order.names.iter().fold(List::new(), |found, x| {
                [(x.clone(), distinct_steps(&steps_for(a, s, &live, &reach, &found, x)))]
                    .into_iter()
                    .chain(found.iter().cloned())
                    .collect::<List<_>>()
            }),
            name,
        )
    } else {
        let names = unseen(
            &[],
            &[Str::from(name)]
                .into_iter()
                .chain(
                    a.facts
                        .iter()
                        .flat_map(|f| [f.name.clone()].into_iter().chain(fact_needed(f)).collect::<List<_>>()),
                )
                .collect::<List<_>>(),
        );
        let reach = reach_for(a, s, &names);
        let start = names
            .iter()
            .map(|x| {
                (
                    x.clone(),
                    List::from([Todo::Stuck { fact: x.clone(), reason: Str::from("its needs go round in circles") }]),
                )
            })
            .collect::<List<_>>();
        steps_in(
            &steps_for_all(
                a,
                s,
                &live,
                &reach,
                &names,
                &a.facts.iter().fold(start, |found, _| steps_for_all(a, s, &live, &reach, &names, &found)),
            ),
            name,
        )
    }
}

/// `fact_holds`, if `live` has everything that is known now.
fn fact_holds_in(f: &Fact, live: &[Known]) -> bool {
    match &f.how {
        How::Know { .. } => fact_all_needs(f)
            .into_iter()
            .all(|group| group.iter().any(|way| way.iter().all(|n| need_holds_in(n, live)))),
        _ => live.iter().any(|k| k.fact == f.name),
    }
}

/// The facts that `todo` looks at next after `name`, and perhaps some more.
fn agent_open_needs(a: &Agent, live: &[Known], name: &str) -> List<Str> {
    match agent_find(a, name) {
        None => List::new(),
        Some(f) => {
            if fact_holds_in(&f, live) {
                List::new()
            } else {
                fact_needed(&f)
                    .into_iter()
                    .filter(|n| !live.iter().any(|k| k.fact == *n) || agent_find(a, n).is_none())
                    .collect::<List<_>>()
            }
        }
    }
}

/// Everything that has to be worked out for `names`. `web` has what was found on the levels above.
fn agent_open_web(a: &Agent, live: &[Known], mut n: u64, mut web: Web, mut names: List<Str>) -> Web {
    loop {
        match n {
            0 => {
                return web;
            }
            fuel @ 1.. => {
                let fuel = fuel - 1;
                if names.is_empty() {
                    return web;
                } else {
                    let level = names
                        .iter()
                        .map(|name| Links { name: name.clone(), needs: agent_open_needs(a, live, name) })
                        .collect::<List<_>>();
                    let web2 = level.iter().chain(web.iter()).cloned().collect::<List<_>>();
                    (n, web, names) = (
                        fuel,
                        web2.clone(),
                        unseen(
                            &web2.iter().map(|x2| x2.name.clone()).collect::<List<_>>(),
                            &level.iter().flat_map(|x3| x3.needs.clone()).collect::<List<_>>(),
                        ),
                    );
                }
            }
        }
    }
}

/// `Agent.covers`, if `reach` says which facts each name leads to.
fn covers_by(reach: &[(Str, List<Str>)], fact: &str, way: &[Need]) -> bool {
    way.iter().any(|n| lists(reach, &n.fact, fact))
}

/// `sorted`, if `reach` says which of the facts in `leaning` each name leads to.
fn sorted_by(a: &Agent, f: &Fact, s: &State, reach: &[(Str, List<Str>)], group: &[Way]) -> List<Way> {
    if (group.len() as u64) < 2 {
        List::from(group)
    } else {
        let ways = fact_all_needs(f)
            .into_iter()
            .flatten()
            .filter(|way| !way.iter().any(|n| agent_is_confirm(a, &n.fact)))
            .collect::<List<_>>();
        match s
            .leaning
            .iter()
            .find(|&fact| {
                group.iter().any(|way| covers_by(reach, fact, way))
                    && ways.iter().filter(|&way| covers_by(reach, fact, way)).count() as u64 == 1
            })
            .cloned()
        {
            None => List::from(group),
            Some(fact) => group
                .iter()
                .filter(|&way| covers_by(reach, &fact, way))
                .chain(group.iter().filter(|&way| !covers_by(reach, &fact, way)))
                .cloned()
                .collect::<List<_>>(),
        }
    }
}

/// The steps that were found for `name`.
fn steps_in(found: &[(Str, List<Todo>)], name: &str) -> List<Todo> {
    found.iter().find(|&x| x.0 == *name).map(|x| x.1.clone()).unwrap_or_default()
}

/// `todo` for a single name, if `found` has the steps for everything it needs.
fn steps_for(
    a: &Agent,
    s: &State,
    live: &[Known],
    reach: &[(Str, List<Str>)],
    found: &[(Str, List<Todo>)],
    name: &str,
) -> List<Todo> {
    match agent_find(a, name) {
        None => List::from([Todo::Stuck { fact: Str::from(name), reason: Str::from("there is no such fact") }]),
        Some(f) => {
            if fact_holds_in(&f, live) {
                List::new()
            } else {
                let stop = settled_work(a, &f, s);
                if !stop.is_empty() {
                    stop
                } else {
                    let first = fact_all_needs(&f)
                        .into_iter()
                        .flat_map(|group| {
                            if group.iter().any(|way| way.iter().all(|n| need_holds_in(n, live))) {
                                List::new()
                            } else {
                                best_way(
                                    name,
                                    &sorted_by(a, &f, s, reach, &group)
                                        .into_iter()
                                        .map(|way| {
                                            way.iter()
                                                .flat_map(|n| {
                                                    if need_holds_in(n, live) {
                                                        List::new()
                                                    } else {
                                                        let found2 = live.iter().find(|&k| k.fact == n.fact).cloned();
                                                        let value = agent_find(a, &n.fact);
                                                        match (found2, value) {
                                                            (Some(k), Some(g)) => List::from([fact_unfit(
                                                                &g,
                                                                &k.value,
                                                                &value_text_in(&k.value, &agent_spoken(a, &s.known)),
                                                            )]),
                                                            (_, _) => steps_in(found, &n.fact),
                                                        }
                                                    }
                                                })
                                                .collect::<List<_>>()
                                        })
                                        .collect::<List<_>>(),
                                )
                            }
                        })
                        .collect::<List<_>>();
                    if !first.is_empty() { first } else { final_step(a, &f, s) }
                }
            }
        }
    }
}

/// Each step once.
fn distinct_steps(steps: &[Todo]) -> List<Todo> {
    steps.iter().fold(List::new(), |all, t| {
        if all.contains(t) { all } else { all.iter().cloned().chain([t.clone()]).collect::<List<_>>() }
    })
}

/// The steps for each of `names`, given the ones that were found before.
fn steps_for_all(
    a: &Agent,
    s: &State,
    live: &[Known],
    reach: &[(Str, List<Str>)],
    names: &[Str],
    found: &[(Str, List<Todo>)],
) -> List<(Str, List<Todo>)> {
    names
        .iter()
        .map(|name| (name.clone(), distinct_steps(&steps_for(a, s, live, reach, found, name))))
        .collect::<List<_>>()
}

/// Which of the facts in `leaning` everything leads to, if there's more than one way to any of `names`. Otherwise
/// nobody asks.
fn reach_for(a: &Agent, s: &State, names: &[Str]) -> List<(Str, List<Str>)> {
    if s.leaning.is_empty() {
        List::new()
    } else if names.iter().any(|name| {
        agent_find(a, name).map(|f| f.needs).unwrap_or_default().into_iter().any(|group| 1 < group.len() as u64)
    }) {
        agent_reach(a, &s.leaning)
    } else {
        List::new()
    }
}

/// Everything that is missing for the user's requests, except for a yes. Only the user can give that,
/// whatever the application supplies.
pub(super) fn lacking(a: &Agent, s: &State) -> List<Str> {
    s.wants
        .iter()
        .flat_map(|w| plan(a, s, w).into_iter().filter_map(|todo2| todo_lacks(&todo2)).collect::<List<_>>())
        .filter(|x| !agent_is_confirm(a, x))
        .collect::<List<_>>()
}

/// The facts that were missing before the application supplied something and are no longer missing.
pub(super) fn arrived(a: &Agent, s: &State) -> List<Str> {
    let left = lacking(a, s);
    s.lacked.iter().filter(|&x| !prelude::includes(&left, x)).cloned().collect::<List<_>>()
}

/// The steps for the current request. This is the latest one that isn't stuck.
pub(super) fn focus(a: &Agent, s: &State) -> List<Todo> {
    s.wants
        .iter()
        .find_map(|w| {
            let way = plan(a, s, w);
            if way.iter().any(todo_is_stuck) { None } else { Some(way) }
        })
        .unwrap_or_default()
}

/// The facts that the model should get from the user.
pub fn missing(a: &Agent, s: &State) -> List<Str> {
    focus(a, s).into_iter().filter_map(|todo2| todo_asks(&todo2)).collect::<List<_>>()
}

/// Whether one of the user's requests is waiting for this.
pub(super) fn awaited(a: &Agent, s: &State, fact: &str) -> bool {
    s.wants.iter().any(|w| plan(a, s, w).contains(&Todo::Busy { fact: Str::from(fact) }))
}

/// The questions that keep this request from going ahead, because the user has said no or was asked three
/// times without a clear answer. This doesn't wait until everything else is known, because some of it may be out
/// of date by now.
pub(super) fn refused(a: &Agent, s: &State, want: &str) -> List<Str> {
    let own = agent_find(a, want)
        .map(|f| fact_needed(&f))
        .unwrap_or_default()
        .into_iter()
        .filter_map(|name| agent_find(a, &name))
        .collect::<List<_>>();
    own.iter()
        .filter(|&f| fact_confirms(f))
        .flat_map(|f| todo_line(a, f, s))
        .chain(plan(a, s, want))
        .filter_map(|t| match t {
            Todo::Stuck { fact, .. } => {
                if agent_is_confirm(a, &fact) {
                    Some(fact)
                } else {
                    None
                }
            }
            _ => None,
        })
        .collect::<List<_>>()
}
