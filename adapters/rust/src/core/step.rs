// Generated from core/ by `lake exe render`. Don't edit it.

//! # The engine
//!
//! `step` takes the agent, the time, an event and the state, and returns the next state. The `out` field of that
//! state lists what the host has to do. The host is the code around the core, such as
//! `adapters/typescript/src/conversation.ts`. It plays the words, calls the models, runs the application code, and reports
//! the results as more events. `step` itself is a pure function.
//!
//! Every step has three parts:
//!
//! 1. `absorb` writes down what has happened: what was said, heard, noted or returned.
//! 2. `drive` does everything that doesn't need a model.
//! 3. `rest` calls the model if there is still something to say, or waits.
//!
//! Application code is only started in `launch`, exact words are only said in `utter`, and the words of the model
//! are only passed on in `voice`. That makes it possible to prove something about them.

use super::*;
use crate::prelude::{self};
use crate::prelude::{List, Str};

/// What application code returned.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum Outcome {
    Ok {
        value: Value,
    },
    /// A clear no: not found, not allowed, not available. The user is told `tell` in exactly these words,
    /// unless it's empty. The facts in `stale` are out of date, like the list of free tables when one was just
    /// taken. With `free`, this doesn't count as an attempt.
    No {
        reason: Str,
        tell: Str,
        stale: List<Str>,
        free: bool,
    },
    /// It threw an error, or never returned.
    Broke {
        reason: Str,
    },
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub enum Event {
    Begin,
    /// The user started to talk.
    Speaking,
    /// The user has probably finished. This is what they've said so far.
    Maybe {
        text: Str,
        plain: Str,
    },
    /// The user has finished. `plain` is `text` in lower case and without punctuation. It's empty if there was
    /// only noise. `seen` is the last turn that the user had seen when they started, if the host knows.
    Said {
        text: Str,
        plain: Str,
        seen: Option<u64>,
    },
    /// The user pressed a button to answer the question in turn `turn`.
    Pressed {
        yes: bool,
        turn: u64,
    },
    /// Everything that there is of this turn so far has been played or shown.
    Heard {
        id: u64,
    },
    /// This turn was interrupted. `text` is what the user heard of it.
    Cut {
        id: u64,
        text: Str,
    },
    /// The next words of the model.
    Spoke {
        call: u64,
        text: Str,
    },
    /// How the reply to the question of this call was read.
    Read {
        call: u64,
        reading: Reading,
    },
    Noted {
        call: u64,
        notes: Notes,
    },
    /// The check for `watch` facts is done, and this is what it found.
    Sensed {
        lookout: u64,
        found: List<Note>,
    },
    /// The model call is over.
    Thought {
        call: u64,
    },
    /// The model call failed. If the model `declined` to answer, there is no point in asking the same thing
    /// again.
    Lost {
        call: u64,
        declined: bool,
    },
    Ran {
        run: u64,
        outcome: Outcome,
    },
    /// The application supplies the value of a `given` fact, or takes it back.
    Told {
        fact: Str,
        value: Option<Value>,
    },
    /// The application ends the conversation with these words.
    Finish {
        text: Str,
    },
    /// The user has left. Nothing more is said, but the engine still works on what they said last, for up to 30
    /// seconds. With `at_once` it stops right away, and only application code that is already running may finish.
    Gone {
        at_once: bool,
    },
    /// The conversation continues after the engine wasn't running for a while. The time limits of everything
    /// that was running start again, and the model is called again.
    Resumed,
    Tick,
}

/// Whether something the agent says is still being played.
pub fn audible(s: &State) -> bool {
    s.talk.iter().any(|t| t.hearing == Hearing::Saying)
}

/// Whether a question that needs a yes is open or is being said right now. If a value in it has changed, it no longer
/// counts, and the engine asks again without waiting for an answer.
fn asking(a: &Agent, s: &State) -> bool {
    s.question.as_ref().is_some_and(|q| !question_outdated(a, q, &s.known))
        || s.talk
            .iter()
            .any(|t| t.hearing == Hearing::Saying && t.line.as_ref().is_some_and(|fact| agent_is_confirm(a, fact)))
}

/// Whether it's the user's turn to say yes or no. If they've said something else instead, for example because
/// the question needs a button, it's the agent's turn.
fn awaiting(a: &Agent, s: &State) -> bool {
    asking(a, s) && !s.question.as_ref().is_some_and(|q| question_replied(q, s))
}

/// Says exact words. Does nothing while the user is talking or after they've left. An open question is
/// closed, because a "yes" could now be meant for these words.
fn utter(t: &Turn, s: State) -> State {
    if state_hushed(&s) || t.text.is_empty() {
        s
    } else {
        State {
            talk: s
                .talk
                .iter()
                .cloned()
                .chain([Turn { id: s.next_id, who: Speaker::Agent, hearing: Hearing::Saying, ..t.clone() }])
                .collect::<List<_>>(),
            question: None,
            owed: None,
            unanswered: false,
            quiet: None,
            next_id: s.next_id + 1,
            out: s
                .out
                .iter()
                .cloned()
                .chain([Effect::Say { id: s.next_id, text: t.text.clone() }, Effect::Close { id: s.next_id }])
                .collect::<List<_>>(),
            ..s
        }
    }
}

/// Says the `fallback`, so that the user isn't left in silence when there is no answer.
fn apologize(a: &Agent, s: State) -> State {
    let src = utter(
        &Turn {
            id: 0,
            who: Speaker::Agent,
            text: agent_speaking(a.clone(), &s.known).fallback,
            plain: Str::from(""),
            hearing: Hearing::Heard,
            own: false,
            line: None,
            inputs: List::new(),
            roots: List::new(),
            core: Str::from(""),
            receipt: false,
            seen: None,
        },
        s,
    );
    State { unanswered: false, vain: false, ..src }
}

/// Passes on words of the model. Does nothing while the user is talking or after they've left. If the engine
/// has said something since the model's last words, such as a filler, the model's turn moves behind that, because
/// `talk` is in the order in which things are played.
fn voice(id: u64, text: &str, s: State) -> State {
    if state_hushed(&s) || text.is_empty() {
        s
    } else {
        let before = s.talk.iter().find(|&t| turn_is_of(t, id)).map(|t| t.text.clone()).unwrap_or_default();
        State {
            talk: s
                .talk
                .iter()
                .filter(|&t| !turn_is_of(t, id))
                .cloned()
                .chain([Turn {
                    id,
                    who: Speaker::Agent,
                    text: Str::from(format!("{before}{text}")),
                    plain: Str::from(""),
                    hearing: Hearing::Saying,
                    own: true,
                    line: None,
                    inputs: List::new(),
                    roots: List::new(),
                    core: Str::from(""),
                    receipt: false,
                    seen: None,
                }])
                .collect::<List<_>>(),
            question: None,
            owed: None,
            unanswered: false,
            vain: false,
            quiet: None,
            out: s.out.iter().cloned().chain([Effect::Say { id, text: Str::from(text) }]).collect::<List<_>>(),
            ..s
        }
    }
}

/// Whether the user's words are still being checked for `watch` facts, and the check hasn't taken too long
/// yet. While this is true, no answer goes out.
fn watching(s: &State) -> bool {
    s.lookouts.iter().any(|w| !w.late)
}

/// Cancels the model call. `news` is set, so that the model is called again, if the call hadn't written its note
/// yet, if the note is still held back, or if the model was told something that the user has to hear.
fn abandon(s: State) -> State {
    match &s.thought {
        None => s,
        Some(t) => State {
            thought: None,
            news: s.news || !t.mending && (!t.noted || thought_held(t) || watching(&s)) || t.due,
            due: s.due || t.due,
            out: s.out.iter().cloned().chain([Effect::Forget { id: t.id }]).collect::<List<_>>(),
            ..s
        },
    }
}

/// If the reply to a question is still being read, opens that question again, even if something else has been
/// said since.
fn reopen(s: State) -> State {
    match s.thought.as_ref().and_then(|t| t.question.clone()) {
        None => s,
        Some(q) => State { question: Some(q), ..s },
    }
}

/// Cancels the model call and restores what it was meant to deal with: the user's words still need an answer,
/// and the question that they may have answered is open again. If the call asked whether the user really wants to
/// leave, the next one asks that again.
fn drop_thought(s: State) -> State {
    let left = s.thought.as_ref().is_some_and(|t| t.parting && (!t.noted || thought_held(t) || watching(&s)));
    let s = abandon(reopen(s));
    if left {
        State { refused: s.refused.iter().cloned().chain([Str::from(TOO_EARLY)]).collect::<List<_>>(), ..s }
    } else {
        s
    }
}

/// Hands the conversation over to a person, unless the user has already left.
fn hand_off(reason: &str, s: State) -> State {
    if s.gone.is_some() {
        s
    } else {
        let s = abandon(s);
        State {
            over: true,
            out: s.out.iter().cloned().chain([Effect::Handoff { reason: Str::from(reason) }]).collect::<List<_>>(),
            ..s
        }
    }
}

fn refuse(why: &str, s: State) -> State {
    State { refused: s.refused.iter().cloned().chain([Str::from(why)]).collect::<List<_>>(), ..s }
}

/// The user agreed to exactly the values in `q`. If one of them has another value now, the yes doesn't count
/// and the engine asks again. If one is only out of date, it's looked up again first, and the yes counts if the
/// result is the same.
fn grant(a: &Agent, now: Time, trust: Trust, q: &Question, s: State) -> State {
    let s = State {
        question: None,
        asked: s.asked.iter().filter(|&x| x.fact != q.fact).cloned().collect::<List<_>>(),
        agreed: Some(q.fact.clone()),
        vain: true,
        ..s
    };
    match agent_find(a, &q.fact) {
        None => s,
        Some(f) => {
            if fact_confirms(&f) && undisturbed(&q.inputs, &s.known) {
                State {
                    known: learn(
                        &s.known,
                        &Known {
                            fact: f.name,
                            value: Value {
                                data: Str::from("true"),
                                text: Str::from("yes"),
                                number: None,
                                items: List::new(),
                                note: Str::from(""),
                                also: List::new(),
                            },
                            trust,
                            inputs: q.inputs.clone(),
                            since: now,
                            firm: false,
                            spent: false,
                            turn: 0,
                        },
                    ),
                    ..s
                }
            } else {
                s
            }
        }
    }
}

/// Drops the requests that the user won't say yes to for now. They're taken up again when the user asks for
/// them.
fn shelve(a: &Agent, s: State) -> State {
    State { wants: s.wants.iter().filter(|&w| refused(a, &s, w).is_empty()).cloned().collect::<List<_>>(), ..s }
}

/// Calls `shelve` once the user's last words have been understood. Before that it's too early: the words may
/// contain the yes, or other values that make it a new question.
fn give_up(a: &Agent, s: State) -> State {
    if s.unread { s } else { shelve(a, s) }
}

fn decline(q: &Question, s: State) -> State {
    State { question: None, declined: s.declined.iter().cloned().chain([q.clone()]).collect::<List<_>>(), ..s }
}

/// Acts on how the reply was read. If it was neither yes nor no, the question is closed for now and asked
/// again later.
fn judge(a: &Agent, now: Time, q: &Question, reading: Reading, s: State) -> State {
    match reading {
        Reading::Yes => grant(a, now, Trust::Heard, q, s),
        Reading::No => decline(q, s),
        Reading::Other => State { question: None, ..s },
    }
}

/// The user gave the same value again after something had failed with it, so it may be tried once more. It's
/// not enough if the model notes the same value again by itself, because that could go on forever.
fn insist(fact: &str, s: State) -> State {
    State {
        failures: s
            .failures
            .iter()
            .map(|x| {
                if x.id < s.latest && x.inputs.iter().any(|i| i.fact == *fact) {
                    Failure { again: true, ..x.clone() }
                } else {
                    x.clone()
                }
            })
            .collect::<List<_>>(),
        ..s
    }
}

/// Application code had rejected the value of `fact`, and the user has given one again. It's tried again even
/// if the value is the same, because only the application can tell whether it's enough now. This doesn't apply to
/// values that the model worked out by itself.
fn offer(fact: &str, trust: Trust, s: State) -> State {
    State {
        failures: s
            .failures
            .iter()
            .map(|x| {
                if trust == Trust::Heard && prelude::includes(&x.stale, fact) {
                    Failure { again: true, ..x.clone() }
                } else {
                    x.clone()
                }
            })
            .collect::<List<_>>(),
        ..s
    }
}

/// The user has given another value for `fact`, so the questions about the old one are forgotten, including a
/// no to them. If the user goes back to the old value, they're asked again.
fn reconsider(fact: &str, s: State) -> State {
    State {
        asked: s.asked.iter().filter(|&q| !question_is_about(q, fact)).cloned().collect::<List<_>>(),
        declined: s.declined.iter().filter(|&q| !question_is_about(q, fact)).cloned().collect::<List<_>>(),
        ..s
    }
}

/// The user has just named something else for `f`, but it's too early to note that. The old value is marked
/// as out of date, so that it doesn't count again later, even if everything it was based on comes back the
/// same.
fn supplant(f: &Fact, text: &str, s: State) -> State {
    if s.known.iter().any(|k| k.fact == f.name && !value_reads(&k.value, text)) {
        State { known: retire(&s.known, std::slice::from_ref(&f.name)), ..s }
    } else {
        s
    }
}

/// The user wants this tried once more with the same values.
fn retry(a: &Agent, want: &str, s: State) -> State {
    let stopped = plan(a, &s, want)
        .into_iter()
        .filter_map(|t| match t {
            Todo::Fix { fact, .. } => Some(fact),
            _ => None,
        })
        .collect::<List<_>>();
    State {
        failures: s
            .failures
            .iter()
            .map(|x2| {
                if x2.id < s.latest && prelude::includes(&stopped, &x2.fact) {
                    Failure { again: true, ..x2.clone() }
                } else {
                    x2.clone()
                }
            })
            .collect::<List<_>>(),
        ..s
    }
}

/// Stores what the model noted. Only `fresh` words can change something that is already known.
fn keep(now: Time, f: &Fact, value: &Value, trust: Trust, fresh: bool, s: State) -> State {
    let old = stated(&s.known, &f.name);
    if old.as_ref().is_some_and(|k| k.value.data == value.data) {
        if fresh { insist(&f.name, s) } else { s }
    } else if old.is_some() && !fresh {
        refuse(
            &Str::from(format!(
                "That is too old to change {}. Quote what they have \
said since, or ask them.",
                f.name
            )),
            s,
        )
    } else if fact_ready(f, &s.known) {
        let s = State {
            known: learn(
                &s.known,
                &Known {
                    fact: f.name.clone(),
                    value: value.clone(),
                    trust,
                    inputs: fact_gather(f, &s.known),
                    since: now,
                    firm: false,
                    spent: false,
                    turn: s.next_id,
                },
            ),
            ..s
        };
        if fresh { reconsider(&f.name, offer(&f.name, trust, s)) } else { s }
    } else {
        refuse(
            &Str::from(format!("It is too early for {}.", f.name)),
            if fresh { supplant(f, &value.text, s) } else { s },
        )
    }
}

/// The first turn whose words can count for `value`. This is normally the user's latest turn. If the value
/// replaces another one, it can be any turn after the old one was noted, because the model often asks back before
/// it notes a correction.
fn fresh_from(f: &Fact, value: &Value, s: &State) -> u64 {
    match stated(&s.known, &f.name) {
        Some(k) => {
            if k.value.data == value.data {
                s.latest
            } else {
                s.latest.min(k.turn)
            }
        }
        None => s.latest,
    }
}

/// Checks the quote for something the user said, and stores the value. The quote has to be in the turns from
/// `fresh_from` on, or in any turn if `old` words are accepted. If the value is already known, a wrong quote is
/// ignored.
fn keep_said(now: Time, f: &Fact, value: &Value, quote: &str, old: bool, s: State) -> State {
    let fresh = quoted(&s.talk, fresh_from(f, value, &s), quote);
    if state_said_before(&s, &f.name, value, quote) {
        refuse(&Str::from(format!("\"{quote}\" is too old for {}. They have to say it again.", f.name)), s)
    } else if fresh || old && quoted(&s.talk, 0, quote) {
        keep(now, f, value, Trust::Heard, fresh, s)
    } else if look(&s.known, &f.name).is_some_and(|k| k.value.data == value.data) {
        s
    } else if quoted(&s.talk, 0, quote) {
        refuse(&Str::from(format!("\"{quote}\" is too old for {}. They have to say it again.", f.name)), s)
    } else if quote.is_empty() {
        refuse(
            &Str::from(format!(
                "The quote for {} is missing. Copy what they said for \
it.",
                f.name
            )),
            s,
        )
    } else {
        refuse(&Str::from(format!("They did not say \"{quote}\" for {}.", f.name)), s)
    }
}

/// Whether older words can count for `value`. They can't if the fact expires, if the value has been used
/// already, or if the last answer belonged to something that has changed: another problem needs another
/// solution.
fn old_will_do(f: &Fact, value: &Value, s: &State) -> bool {
    f.lasts.is_none() && !fact_lapsed(f, &s.known) && !fact_used(f, value, s)
}

fn take_note(now: Time, f: &Fact, n: &Note, s: State) -> State {
    match &f.how {
        How::Infer => keep(
            now,
            f,
            &{
                let src = &n.value;
                Value { items: List::new(), ..src.clone() }
            },
            Trust::Assumed,
            true,
            s,
        ),
        How::Ask => keep_said(
            now,
            f,
            &{
                let src = &n.value;
                Value { items: List::new(), ..src.clone() }
            },
            &n.quote,
            old_will_do(f, &n.value, &s),
            s,
        ),
        How::Pick { list } => match look(&s.known, list) {
            None => {
                let first =
                    s.known.iter().find(|&k| k.fact == f.name).map(|k| s.latest.min(k.turn)).unwrap_or(s.latest);
                if quoted(&s.talk, first, &n.quote) { supplant(f, &n.value.text, s) } else { s }
            }
            Some(k) => match k.value.items.iter().find(|&i| i.text == n.value.text).cloned() {
                None => refuse(
                    &Str::from(format!(
                        "{} is not how a choice for {} is written. If they mean \
one of the choices, note it as it is listed, and say \
nothing about this. If not, do not note it again, but \
tell them that there is no such choice, and which there \
are.",
                        n.value.text, f.name
                    )),
                    s,
                ),
                Some(item) => {
                    keep_said(now, f, &item_value(&item), &n.quote, old_will_do(f, &item_value(&item), &s), s)
                }
            },
        },
        _ => refuse(&Str::from(format!("You cannot note {}.", f.name)), s),
    }
}

/// Takes one of the notes. If it's rejected, but the model has `asked` the user for the same fact in this
/// answer, the mistake isn't reported. The user is about to say it, and another model call would only ask them a
/// second time.
fn take_one(now: Time, asked: &[Str], f: &Fact, n: &Note, s: State) -> State {
    let next = take_note(now, f, n, s.clone());
    if prelude::includes(asked, &f.name) { State { refused: s.refused, ..next } } else { next }
}

/// Takes all notes in the order of the configuration, so it doesn't matter in which order the model wrote
/// them.
fn take_all(a: &Agent, now: Time, notes: &[Note], asked: &[Str], s: State) -> State {
    a.facts.iter().fold(s, |s2, f| match notes.iter().find(|&n| n.fact == f.name).cloned() {
        Some(n) => take_one(now, asked, f, &n, s2),
        None => s2,
    })
}

/// Stores a blank value for something that the user leaves out. If they say it after all, the new value
/// replaces the blank, and whatever was made without it is out of date.
fn skip(a: &Agent, now: Time, f: &Fact, s: State) -> State {
    match agent_blank(a, f) {
        None => s,
        Some(value2) => {
            if !fact_ready(f, &s.known) {
                s
            } else {
                State {
                    known: learn(
                        &s.known,
                        &Known {
                            fact: f.name.clone(),
                            value: value2,
                            trust: Trust::Heard,
                            inputs: fact_gather(f, &s.known),
                            since: now,
                            firm: false,
                            spent: false,
                            turn: 0,
                        },
                    ),
                    ..s
                }
            }
        }
    }
}

/// Starts application code. This is the only place that does. The inputs have to meet every need by
/// themselves. Acts with `away` aren't started once the user has left.
fn launch(a: &Agent, now: Time, f: &Fact, known: &[Known], aside: bool, s: State) -> State {
    let inputs = agreed(a, known, &fact_gather(f, known));
    if !fact_met_by(f, &inputs) || fact_away(f) && s.gone.is_some() {
        s
    } else {
        State {
            known: if fact_acts(f) {
                forget(
                    &s.known,
                    &inputs
                        .iter()
                        .filter(|&i| agent_is_confirm(a, &i.fact))
                        .map(|i| i.fact.clone())
                        .collect::<List<_>>(),
                )
            } else {
                s.known.clone()
            },
            runs: s
                .runs
                .iter()
                .cloned()
                .chain([Run {
                    id: s.next_id,
                    fact: f.name.clone(),
                    inputs: inputs.clone(),
                    roots: roots_of(a, known, agent_depth(a), &inputs),
                    since: now,
                    told: false,
                    late: false,
                    aside,
                    again: false,
                    past: false,
                }])
                .collect::<List<_>>(),
            news: s.news && (!fact_acts(f) || prelude::includes(&a.always, &f.name)),
            vain: s.vain && !(fact_acts(f) && inputs.iter().any(|i| agent_is_confirm(a, &i.fact))),
            next_id: s.next_id + 1,
            out: s
                .out
                .iter()
                .cloned()
                .chain([Effect::Run { id: s.next_id, fact: f.name.clone(), inputs: inputs.clone() }])
                .collect::<List<_>>(),
            ..s
        }
    }
}

/// Says the `wait` line of this run.
fn tell_wait(a: &Agent, r: &Run, s: State) -> State {
    match agent_find(&agent_speaking(a.clone(), &s.known), &r.fact).and_then(|f| fact_work(&f)) {
        None => s,
        Some(w) => {
            let s = utter(
                &Turn {
                    id: 0,
                    who: Speaker::Agent,
                    text: fill(&agent_spoken(a, &s.known), &w.wait, &r.inputs),
                    plain: Str::from(""),
                    hearing: Hearing::Heard,
                    own: false,
                    line: None,
                    inputs: List::new(),
                    roots: List::new(),
                    core: Str::from(""),
                    receipt: false,
                    seen: None,
                },
                s,
            );
            State {
                runs: s
                    .runs
                    .iter()
                    .map(|x| if x.id == r.id { Run { told: true, ..x.clone() } } else { x.clone() })
                    .collect::<List<_>>(),
                ..s
            }
        }
    }
}

/// Whether nothing has been said since the user spoke.
fn silent(s: &State) -> bool {
    s.talk.last().is_some_and(|t| t.who == Speaker::Person)
}

/// Starts application code. For an act, the `wait` line is said right away if nothing else has been said
/// since the user spoke, because they have just told the agent to do it. An act with `away` is always announced,
/// so that nobody is taken out of the conversation without a word.
fn start(a: &Agent, now: Time, f: &Fact, s: State) -> State {
    let s = launch(a, now, f, &s.known, false, s.clone());
    match s.runs.last().cloned() {
        Some(r) => {
            if fact_acts(f) && (silent(&s) || fact_away(f)) && r.fact == f.name {
                tell_wait(a, &r, s)
            } else {
                s
            }
        }
        None => s,
    }
}

/// Whether the same what-if has been tried since the user last spoke, or is running right now.
fn tried(f: &Fact, inputs: &[Input], s: &State) -> bool {
    s.asides.iter().any(|x| x.fact == f.name && x.inputs == *inputs)
        || s.runs.iter().any(|r| r.aside && !r.late && r.fact == f.name && r.inputs == *inputs)
}

/// Skips what the user leaves out for `name`, so that a what-if about it can do without it too.
fn skip_all(a: &Agent, now: Time, name: &str, s: State) -> State {
    plan(a, &s, name).into_iter().fold(s.clone(), |s2, t| match t {
        Todo::Skip { fact } => agent_find(a, &fact).map(|f| skip(a, now, &f, s2.clone())).unwrap_or_else(|| s2.clone()),
        _ => s2,
    })
}

/// Starts a lookup with other values. This doesn't change anything that is known, so the quotes can come from
/// anything the user has said. A secret lookup can't be tried out, because it would already give too much away if
/// the model knew whether it works.
fn suppose(a: &Agent, now: Time, s: State, x: &Suppose) -> State {
    match agent_find(a, &x.fact) {
        None => refuse(&Str::from(format!("There is no {}.", x.fact)), s),
        Some(f) => match fact_work(&f) {
            None => refuse(&Str::from(format!("Only a lookup can be tried out, not {}.", f.name)), s),
            Some(w) => {
                let s = skip_all(a, now, &f.name, s);
                if w.act || f.secret || !w.what_if {
                    refuse(&Str::from(format!("{} cannot be tried out.", f.name)), s)
                } else if work_limit_of_tries(&w) <= attempts(&f, &w, true, &s) {
                    refuse(&Str::from(format!("{} has been tried too often.", f.name)), s)
                } else {
                    let supposed =
                        take_all(a, now, &x.given, &[], State { latest: 0, refused: List::new(), ..s.clone() });
                    let other = &supposed.known;
                    if !supposed.refused.is_empty() {
                        State {
                            refused: s.refused.iter().chain(supposed.refused.iter()).cloned().collect::<List<_>>(),
                            ..s
                        }
                    } else if tried(&f, &agreed(a, other, &fact_gather(&f, other)), &s) {
                        s
                    } else if fact_ready(&f, other) {
                        launch(a, now, &f, other, true, s)
                    } else {
                        refuse(&Str::from(format!("There is not enough to look up {} yet.", f.name)), s)
                    }
                }
            }
        },
    }
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub enum Move {
    Start {
        fact: Str,
    },
    Tell {
        fact: Str,
    },
    /// Continue without this fact.
    Skip {
        fact: Str,
    },
    /// Tell the user about a result.
    Report {
        news: Turn,
    },
    /// Remove this request, because it's done.
    Close {
        want: Str,
    },
}

/// Whether the model isn't in the middle of an answer: no words are held back, and no more are coming.
pub fn settled(s: &State) -> bool {
    !watching(s) && s.thought.as_ref().is_none_or(|t| !thought_held(t) && (t.noted || t.muted))
}

/// Whether the agent was cut off three times in a row although the user said nothing. Repeating it doesn't
/// help then, so the engine waits until the user says something.
pub fn unheard(s: &State) -> bool {
    3 <= s.missed
}

/// Whether the engine can say something or start an act now. Once the user has left, it only has to wait
/// until the model is done and their reply to a question has been read.
fn free(a: &Agent, s: &State) -> bool {
    !s.person && settled(s) && (if s.gone.is_some() { answered(a, s).is_none() } else { !asking(a, s) && !unheard(s) })
}

/// Whether this is the wrong moment to ask for a yes. That's the case if the user is waiting for an answer,
/// wants a moment, is about to leave, or has just been asked about something else. Users who hear two questions
/// at once tend to answer only one.
fn untimely(s: &State) -> bool {
    s.due
        || s.thought.as_ref().is_some_and(|t| t.due)
        || s.patient
        || s.leaving
        || s.recheck.iter().any(|i| current(std::slice::from_ref(i), &s.known))
        || s.sought.iter().any(|x| look(&s.known, x).is_none())
        || s.runs.iter().any(|r| r.aside && !r.late)
}

/// Whether an act is running that will put out of date what this question is about. The question has to wait
/// for it. The engine doesn't wait for acts that have a longer `limit` than usual.
fn unsettled(a: &Agent, fact: &str, s: &State) -> bool {
    s.runs.iter().any(|r| {
        !r.late
            && !prelude::includes(&a.always, &r.fact)
            && agent_find(a, &r.fact).and_then(|f| fact_work(&f)).is_some_and(|w| {
                w.act
                    && w.limit.unwrap_or(a.pace.limit) <= a.pace.limit
                    && work_outdates(&w, a).into_iter().any(|x| agent_leads(a, agent_depth(a), fact, &x))
            })
    })
}

/// Whether the user has agreed to this act with their last words. A yes no longer counts once they say
/// something else.
fn agreed_to(a: &Agent, fact: &str, s: &State) -> bool {
    agent_find(a, fact).is_some_and(|f| fact_gather(&f, &s.known).into_iter().any(|i| agent_is_confirm(a, &i.fact)))
}

/// Whether this is in `always`, depends on a `watch` fact and needs nothing from the user. It then doesn't
/// have to wait until the rest of what the user said has been understood.
pub fn urgent(a: &Agent, fact: &str) -> bool {
    prelude::includes(&agent_alerts(a), fact) && agent_takes(a, fact).is_empty()
}

/// Turns the next step into a move, if it can be done now. While the user's last words haven't been
/// understood, the engine doesn't ask for a yes, and it starts no acts except those that the user has just agreed
/// to and those that are `urgent`. Once the user has left, nothing is said to them, and no act with `away` is
/// started.
fn todo_move(a: &Agent, s: &State, t: &Todo) -> Option<Move> {
    match t {
        Todo::Start { fact } => {
            if agent_is_away(a, fact) && s.gone.is_some() {
                None
            } else if !agent_is_act(a, fact) || urgent(a, fact) || free(a, s) && (!s.unread || agreed_to(a, fact, s)) {
                Some(Move::Start { fact: fact.clone() })
            } else {
                None
            }
        }
        Todo::Tell { fact } => {
            if s.gone.is_none()
                && free(a, s)
                && !(agent_is_confirm(a, fact) && (s.unread || untimely(s) || unsettled(a, fact, s)))
            {
                Some(Move::Tell { fact: fact.clone() })
            } else {
                None
            }
        }
        Todo::Skip { fact } => Some(Move::Skip { fact: fact.clone() }),
        _ => None,
    }
}

/// Everything the engine should work on: first what's in `always`, then the request it's working on, then
/// whatever can already be done for the other requests.
fn agenda(a: &Agent, s: &State) -> List<Todo> {
    let plans = s.wants.iter().map(|w| plan(a, s, w)).collect::<List<_>>();
    a.always
        .iter()
        .flat_map(|w| plan(a, s, w))
        .chain(plans.iter().find(|&way| !way.iter().any(todo_is_stuck)).cloned().unwrap_or_default())
        .chain(plans.iter().flat_map(|way| way.clone()).filter(todo_is_ready))
        .collect::<List<_>>()
}

/// The steps for everything in `always` that depends on a `watch` fact. They come before everything else,
/// even before results that the user hasn't been told yet.
fn pressing(a: &Agent, s: &State) -> List<Todo> {
    agent_alerts(a).into_iter().flat_map(|w| plan(a, s, &w)).collect::<List<_>>()
}

fn next_move(a: &Agent, s: &State) -> Option<Move> {
    match pressing(a, s).into_iter().find_map(|t| todo_move(a, s, &t)) {
        Some(move_) => Some(move_),
        None => match s.wants.iter().find(|&w| agent_find(a, w).is_none_or(|f| fact_holds(&f, s))).cloned() {
            Some(w) => Some(Move::Close { want: w }),
            None => match if free(a, s) && s.gone.is_none() { s.receipts.first().cloned() } else { None } {
                Some(news) => Some(Move::Report { news }),
                None => agenda(a, s).into_iter().find_map(|t| todo_move(a, s, &t)),
            },
        },
    }
}

/// Says a line of the configuration.
fn tell(a: &Agent, f: &Fact, line: &[Piece], s: State) -> State {
    if !fact_ready(f, &s.known) {
        s
    } else {
        let inputs = fact_gather(f, &s.known);
        let tongue = agent_spoken(a, &s.known);
        let s = utter(
            &Turn {
                id: 0,
                who: Speaker::Agent,
                text: fill(&tongue, line, &inputs),
                plain: Str::from(""),
                hearing: Hearing::Heard,
                own: false,
                line: Some(f.name.clone()),
                inputs: inputs.clone(),
                roots: roots_of(a, &s.known, agent_depth(a), &inputs),
                core: fill(&tongue, &gist(line), &inputs),
                receipt: false,
                seen: None,
            },
            s,
        );
        if fact_confirms(f) { State { news: false, vain: false, ..s } } else { s }
    }
}

fn perform(a: &Agent, now: Time, m: &Move, s: State) -> State {
    match m {
        Move::Start { fact } => agent_find(a, fact).map(|f| start(a, now, &f, s.clone())).unwrap_or_else(|| s.clone()),
        Move::Skip { fact } => agent_find(a, fact).map(|f| skip(a, now, &f, s.clone())).unwrap_or_else(|| s.clone()),
        Move::Tell { fact } => match agent_find(&agent_speaking(a.clone(), &s.known), fact) {
            None => s,
            Some(f) => match &f.how {
                How::Say { line } => tell(a, &f, line, s),
                How::Confirm { line, .. } => tell(a, &f, line, s),
                _ => s,
            },
        },
        Move::Report { news } => {
            let src = utter(
                &Turn {
                    id: 0,
                    who: Speaker::Agent,
                    plain: Str::from(""),
                    hearing: Hearing::Heard,
                    own: false,
                    line: None,
                    inputs: List::new(),
                    roots: List::new(),
                    receipt: true,
                    seen: None,
                    ..news.clone()
                },
                s.clone(),
            );
            State { receipts: s.receipts.iter().skip(1).cloned().collect::<List<_>>(), ..src }
        }
        Move::Close { want } => State {
            wants: s.wants.iter().filter(|&w| *w != *want).cloned().collect::<List<_>>(),
            news: true,
            due: true,
            ..s
        },
    }
}

/// Does everything that can be done without a model.
fn drive(a: &Agent, now: Time, mut n: u64, mut s: State) -> State {
    loop {
        match n {
            0 => {
                return s;
            }
            fuel @ 1.. => {
                let fuel = fuel - 1;
                match next_move(a, &s) {
                    Some(m) => {
                        (n, s) = (fuel, perform(a, now, &m, s));
                    }
                    None => {
                        return s;
                    }
                }
            }
        }
    }
}

/// The user asks again for something that is still in `wants`: they want it done first, tried again, or want
/// to be asked again. If it's running right now, they may want it once more, and the model is asked about that when
/// it's done. If it needs no yes, it isn't repeated, because there is only the model's word for it.
fn urge(a: &Agent, f: &Fact, s: State) -> State {
    if fact_acts(f) && running(f, &s) {
        if fact_needed(f).into_iter().any(|fact| agent_is_confirm(a, &fact)) {
            State {
                runs: s
                    .runs
                    .iter()
                    .map(|r| if r.fact == f.name { Run { again: true, ..r.clone() } } else { r.clone() })
                    .collect::<List<_>>(),
                ..s
            }
        } else {
            refuse(&Str::from(format!("{} is being done already.", f.name)), s)
        }
    } else {
        let left = refused(a, &s, &f.name);
        retry(
            a,
            &f.name,
            State {
                wants: [f.name.clone()]
                    .into_iter()
                    .chain(s.wants.iter().filter(|&x| *x != f.name).cloned())
                    .collect::<List<_>>(),
                asked: s.asked.iter().filter(|&q| !prelude::includes(&left, &q.fact)).cloned().collect::<List<_>>(),
                ..s
            },
        )
    }
}

/// Whether the last time this was done was with the values that are known now. Also true if it was never
/// done.
fn fact_repeats(f: &Fact, s: &State) -> bool {
    match s.deeds.iter().rev().find(|&d| d.fact == f.name).cloned() {
        Some(d) => undisturbed(&d.inputs, &s.known),
        None => true,
    }
}

/// Whether this is known or done with values that haven't changed. If an act has used up a choice, that alone
/// isn't a change. Otherwise the user would be asked for a second yes when the model notes the request once more
/// after the act. If the user has named another choice, that is a change, even if it's too early to note it.
fn done_as_is(w: &str, s: &State) -> bool {
    match look(&s.known, w) {
        None => false,
        Some(k) => {
            undisturbed(&k.inputs, &s.known)
                && !s
                    .hints
                    .iter()
                    .any(|h| k.inputs.iter().any(|i| i.fact == h.fact && !value_reads(&i.value, &h.value.text)))
        }
    }
}

/// The user may want it once more, or may only have asked about the one that has just been done. The next model call
/// sees that it's done, so it can tell.
fn doubt(w: &str, s: State) -> State {
    refuse(
        &Str::from(format!(
            "{w} has been done by now. If they have asked for one \
more, or for a change that it can make, note want for \
it again. If they were only talking about this one, \
leave it."
        )),
        State {
            repeats: [Repeat { fact: Str::from(w), since: s.next_id }]
                .into_iter()
                .chain(s.repeats.iter().filter(|&r| r.fact != *w).cloned())
                .collect::<List<_>>(),
            ..s
        },
    )
}

/// The user asks for something. If the engine had given up on it, it's taken up again. If it's done, they
/// want it done once more. If the user has said nothing `new`, there is only the model's word for it, and a
/// request that the model was already told about (`shown`) is ignored. If it was done while the model was writing,
/// the model is asked again. The same goes for an act that the user has already said yes to with the same values: "Am
/// I all set?" is often noted as a request, and the user would be asked for another yes. If the model notes it once
/// more after that, it is `sure`.
fn want(a: &Agent, shown: &[Str], new: bool, sure: bool, w: &str, s: State) -> State {
    match if prelude::includes(&a.can, w) { agent_find(a, w) } else { None } {
        None => refuse(&Str::from(format!("They cannot ask for {w}.")), s),
        Some(f) => {
            if !new && (prelude::includes(shown, w) || s.leaving && done_as_is(w, &s)) {
                s
            } else if prelude::includes(shown, w) && prelude::includes(&s.wants, w) {
                urge(a, &f, s)
            } else if fact_holds(&f, &s) && !fact_acts(&f) {
                s
            } else if !new && !refused(a, &s, w).is_empty() {
                s
            } else if done_as_is(w, &s)
                && (prelude::includes(shown, w)
                    || new && !sure && fact_needed(&f).into_iter().any(|fact| agent_is_confirm(a, &fact)))
            {
                doubt(w, s)
            } else if !new && done_as_is(w, &s) {
                refuse(
                    &Str::from(format!(
                        "{w} is done already. Leave it, and do not offer to \
do it once more. Only if they have asked for another \
one as well, note want again, together with what is \
different about that one, with their words for it as \
the quote."
                    )),
                    s,
                )
            } else if fact_holds(&f, &s)
                && !fact_needed(&f).into_iter().any(|fact| agent_is_confirm(a, &fact))
                && fact_repeats(&f, &s)
            {
                refuse(&Str::from(format!("{w} is done already, with the same values.")), s)
            } else {
                let s = State {
                    known: forget(&s.known, &[Str::from(w)]),
                    wants: [Str::from(w)]
                        .into_iter()
                        .chain(s.wants.iter().filter(|&x| *x != *w).cloned())
                        .collect::<List<_>>(),
                    ..s
                };
                let left = refused(a, &s, w).into_iter().chain(fact_needed(&f)).collect::<List<_>>();
                retry(
                    a,
                    w,
                    State {
                        asked: s
                            .asked
                            .iter()
                            .filter(|&q| !prelude::includes(&left, &q.fact))
                            .cloned()
                            .collect::<List<_>>(),
                        declined: s
                            .declined
                            .iter()
                            .filter(|&q| !prelude::includes(&left, &q.fact))
                            .cloned()
                            .collect::<List<_>>(),
                        ..s
                    },
                )
            }
        }
    }
}

/// Whether this request is an act without a `confirm` line that is only the model's idea, because the user has
/// said nothing since their requests were noted. Nothing would ask the user for a yes before it's done, so they
/// have to ask for it themselves first.
fn idea(a: &Agent, shown: &[Str], w: &str, s: &State) -> bool {
    s.settled
        && !prelude::includes(shown, w)
        && !prelude::includes(&s.wants, w)
        && !done_as_is(w, s)
        && agent_find(a, w).is_some_and(|f| {
            prelude::includes(&a.can, w)
                && fact_acts(&f)
                && !fact_needed(&f).into_iter().any(|fact| agent_is_confirm(a, &fact))
        })
}

/// Takes one of the noted requests. If it's only the model's idea, it counts as an offer, but only if the
/// user hears what the model says with it.
fn wish(a: &Agent, t: &Thought, new: bool, w: &str, s: State) -> State {
    if !idea(a, &t.wants, w, &s) {
        let sure = s.repeats.iter().any(|r| r.fact == *w && r.since <= t.id);
        want(a, &t.wants, new || sure, sure, w, s)
    } else if t.muted {
        s
    } else if s.talk.iter().any(|x| x.id == t.id) {
        State {
            offered: [Str::from(w)]
                .into_iter()
                .chain(s.offered.iter().filter(|&x| *x != *w).cloned())
                .collect::<List<_>>(),
            ..s
        }
    } else {
        refuse(
            &Str::from(format!(
                "They have not asked for {w}, so it is not done. Offer \
it to them, and note want when they accept."
            )),
            s,
        )
    }
}

/// Starts the act that the user has just agreed to, if there is one. This happens before the rest of the note
/// is taken, because the note can change values or hand the conversation over to a person.
fn honour(a: &Agent, now: Time, s: State) -> State {
    agenda(a, &s)
        .into_iter()
        .find_map(|t| match t {
            Todo::Start { fact } => {
                if agreed_to(a, &fact, &s) {
                    Some(perform(a, now, &Move::Start { fact }, s.clone()))
                } else {
                    None
                }
            }
            _ => None,
        })
        .unwrap_or_else(|| s.clone())
}

/// The values that the model asks back about, as they were before its note. This only counts if the model has
/// said something to the user. Facts that the application supplies are left out, because the user can't confirm
/// them with a yes or no.
fn asked_back(a: &Agent, before: &[Known], asked: &[Str], s: &State) -> List<Input> {
    if !spoke(s) {
        List::new()
    } else {
        asked
            .iter()
            .filter_map(|fact| {
                if agent_find(a, fact).is_none_or(|f| fact_supplied(&f)) {
                    None
                } else {
                    look(before, fact).map(|k| Input { fact: fact.clone(), value: k.value.clone(), trust: k.trust })
                }
            })
            .collect::<List<_>>()
    }
}

/// Remembers what the model asks back about, which delays the engine's own question. This works three times
/// in a row. As long as the user says nothing `new`, it counts as the same time.
fn hold(new: bool, back: &[Input], s: State) -> State {
    if back.is_empty() {
        State { rechecks: if new { 0 } else { s.rechecks }, ..s }
    } else if !new && !s.recheck.is_empty() {
        State { recheck: List::from(back), ..s }
    } else if s.rechecks < 3 {
        State { recheck: List::from(back), rechecks: s.rechecks + 1, ..s }
    } else {
        s
    }
}

/// Remembers what the model has asked for that is still missing. This doesn't need a limit, because the
/// engine can't continue without it anyway.
fn seek(a: &Agent, asked: &[Str], s: State) -> State {
    if spoke(&s) {
        State {
            sought: missing(a, &s)
                .into_iter()
                .filter(|x| prelude::includes(asked, x) || prelude::includes(&s.sought, x))
                .collect::<List<_>>(),
            ..s
        }
    } else {
        s
    }
}

/// Whether this is picked from a list that isn't there yet.
fn early(a: &Agent, s: &State, fact: &str) -> bool {
    match agent_find(a, fact) {
        None => false,
        Some(f) => match &f.how {
            How::Pick { list } => look(&s.known, list).is_none() && !f.secret,
            _ => false,
        },
    }
}

/// Whether the text that was noted for a choice names this item, in full or in part.
fn item_is_named(i: &Item, text: &str) -> bool {
    [i.text.clone()]
        .into_iter()
        .chain(i.also.iter().map(|r| r.text.clone()))
        .any(|name| prelude::has(&name, text) || prelude::has(text, &name))
}

/// Whether this note is about the second of two things that the user asked for at once, when only the first
/// is done. Older words can count for the second one, but it has to be on the list that they chose from.
/// Otherwise the model might repeat something that was about the first one, like "as soon as possible".
fn another(a: &Agent, n: &Note, s: &State) -> bool {
    let used = s
        .deeds
        .iter()
        .flat_map(|d| d.inputs.iter().filter(|&i| i.fact == n.fact).cloned().collect::<List<_>>())
        .collect::<List<_>>();
    let list = agent_find(a, &n.fact)
        .and_then(|f| fact_list(&f))
        .and_then(|l| s.known.iter().find(|&k| k.fact == l).cloned())
        .map(|k| k.value.items);
    let named = list
        .as_ref()
        .cloned()
        .unwrap_or_default()
        .into_iter()
        .filter(|i| item_is_named(i, &n.value.text))
        .collect::<List<_>>();
    !used.is_empty()
        && !named.is_empty()
        && !named.iter().any(|i| used.iter().any(|u| u.value.data == i.data))
        && quoted(&s.talk, 0, &n.quote)
}

/// The hints after this note. A hint is dropped once the choice is known.
fn hinted(a: &Agent, notes: &[Note], s: &State) -> List<Note> {
    let new = notes
        .iter()
        .filter(|&n| early(a, s, &n.fact) && (quoted(&s.talk, s.latest, &n.quote) || another(a, n, s)))
        .cloned()
        .collect::<List<_>>();
    s.hints
        .iter()
        .filter(|&h| look(&s.known, &h.fact).is_none() && !new.iter().any(|n| n.fact == h.fact))
        .chain(new.iter())
        .cloned()
        .collect::<List<_>>()
}

/// Whether the user has just said yes to a question about this request, and the model already knew about the
/// request. If something about it didn't work out, noting it again means more than that yes.
fn consented(a: &Agent, shown: &[Str], s: &State, w: &str) -> bool {
    prelude::includes(shown, w)
        && s.agreed.as_ref().is_some_and(|q| agent_leads(a, agent_depth(a), w, q))
        && !plan(a, s, w).into_iter().any(|t| todo_is_fix(&t))
}

/// The user asks for something else while application code is running. New values are then taken to be for
/// the new request.
fn pass_on(wants: &[Str], s: State) -> State {
    if wants.is_empty() {
        s
    } else {
        State {
            runs: s
                .runs
                .iter()
                .map(|r| if prelude::includes(wants, &r.fact) { r.clone() } else { Run { past: true, ..r.clone() } })
                .collect::<List<_>>(),
            ..s
        }
    }
}

/// The facts in a note that show which way the user wants to go, clearest first. If the model asks for
/// something that it wasn't told is missing, that must be because of what the user has just said, so it comes
/// first. What it was told is missing comes last, because the model asks for that in any case.
fn notes_named(notes: &Notes, t: &Thought) -> List<Str> {
    notes
        .asked
        .iter()
        .filter(|&x| !prelude::includes(&t.shown, x))
        .cloned()
        .chain(notes.facts.iter().map(|n| n.fact.clone()))
        .chain(notes.asked.iter().filter(|&x| prelude::includes(&t.shown, x)).cloned())
        .collect::<List<_>>()
}

/// Whether the user has been asked this question with the values that are known now, even if they interrupted
/// it.
fn was_put(a: &Agent, s: &State, fact: &str) -> bool {
    s.asked.iter().any(|q| q.fact == *fact && current(&lasting(a, &q.roots), &s.known))
        || s.talk.iter().any(|t| {
            t.line.as_deref() == Some(fact) && t.hearing == Hearing::Cut && current(&lasting(a, &t.roots), &s.known)
        })
}

/// Whether the current request only needs a yes that the user hasn't been asked for yet.
fn ahead(a: &Agent, s: &State) -> bool {
    let way = focus(a, s);
    let next = s
        .wants
        .iter()
        .find(|&w| !plan(a, s, w).into_iter().any(|todo2| todo_is_stuck(&todo2)))
        .and_then(|w| agent_find(a, w));
    next.as_ref().is_some_and(|f| fact_needed(f).into_iter().any(|fact| agent_is_confirm(a, &fact)))
        && !way.iter().any(|t| matches!(t, Todo::Ask { .. } | Todo::Outside { .. } | Todo::Fix { .. }))
        && way.iter().any(|t| match t {
            Todo::Tell { fact } => !was_put(a, s, fact),
            Todo::Skip { .. } => true,
            Todo::Start { fact } => !agent_is_act(a, fact),
            Todo::Busy { fact } => !agent_is_act(a, fact) && !agent_is_confirm(a, fact),
            _ => false,
        })
}

/// Whether this request is waiting for the user, or for something that they may have to do.
fn waits(a: &Agent, s: &State, w: &str) -> bool {
    plan(a, s, w).into_iter().any(|t| match t {
        Todo::Ask { .. } | Todo::Outside { .. } => true,
        Todo::Fix { fact: fact3, reason } => !state_knows(s, &fact3, &reason, false),
        Todo::Tell { fact: fact4 } => agent_is_confirm(a, &fact4),
        Todo::Busy { fact: fact5 } => agent_is_confirm(a, &fact5),
        _ => false,
    })
}

/// The model says that the user is leaving. This only counts if the user has said something `new`, or if the
/// model was `asked` about it. The quote has to be in what they said last, because models like to say goodbye first
/// and then take their own words for the user's. The model may also think that something is done when it isn't. So the
/// engine doesn't hang up while it's about to ask a question that the user has never heard. If they've already heard
/// it, or if anything else is missing, the model is asked once whether the user really wants to go.
fn part(a: &Agent, notes: &Notes, new: bool, asked: bool, s: State) -> State {
    match &notes.bye {
        None => s,
        Some(words) => {
            if !(new || asked) || ahead(a, &s) {
                s
            } else if !asked && !quoted(&s.talk, s.latest, words) {
                refuse(&not_theirs(words), s)
            } else if new && s.wants.iter().any(|w| waits(a, &s, w)) {
                refuse(TOO_EARLY, s)
            } else {
                State { leaving: true, ..s }
            }
        }
    }
}

/// What the model is told when it leaves something out and the user hasn't said so.
fn not_left_out(fact: &str) -> Str {
    Str::from(format!(
        "They have not said that they leave out {fact}. Ask \
them for it, or quote the words in which they said \
so."
    ))
}

/// What the model is told when it leaves out something that can't be left out.
fn not_without(fact: &str) -> Str {
    Str::from(format!(
        "It does not go without {fact}. If they do not want \
to give it, tell them so."
    ))
}

/// Whether the user can leave this out.
fn agent_spares(a: &Agent, fact: &str) -> bool {
    agent_find(a, fact).and_then(|f| fact_blank(&f)).is_some()
}

fn waive_one(s: State, x: &Omission) -> State {
    State {
        known: if stated(&s.known, &x.fact).is_some() {
            retire(&s.known, std::slice::from_ref(&x.fact))
        } else {
            s.known.clone()
        },
        waived: if prelude::includes(&s.waived, &x.fact) {
            s.waived.clone()
        } else {
            s.waived.iter().cloned().chain([x.fact.clone()]).collect::<List<_>>()
        },
        ..s
    }
}

/// Stores what the user doesn't have or doesn't want to say. A value that they gave before no longer counts.
/// The quote has to be from what they said last. Otherwise the model could skip something that nobody has asked
/// the user for.
fn waive(a: &Agent, without: &[Omission], s: State) -> State {
    without
        .iter()
        .filter(|&x| agent_spares(a, &x.fact) && quoted(&s.talk, s.latest, &x.quote))
        .fold(s.clone(), waive_one)
}

/// Tells the model that something doesn't count as left out, but only while it's missing. Models note the
/// same omission again and again with the old quote. If they were called again for that, they would ask for
/// something that is already settled. There's also nothing to correct if the model has `asked` the user for it in
/// the same answer. Once the user has left, they can't be asked or told anything.
fn dispute(a: &Agent, without: &[Omission], asked: &[Str], s: State) -> State {
    let gaps = if s.gone.is_some() { List::new() } else { missing(a, &s) };
    State {
        refused: s
            .refused
            .iter()
            .cloned()
            .chain(
                without
                    .iter()
                    .filter(|&x| prelude::includes(&gaps, &x.fact) && !prelude::includes(asked, &x.fact))
                    .map(|x| if agent_spares(a, &x.fact) { not_left_out(&x.fact) } else { not_without(&x.fact) }),
            )
            .collect::<List<_>>(),
        ..s
    }
}

/// The part of a note that still counts once the user has left. They can't be asked, waited for or handed
/// over to a person any more, and nobody needs the answer to a what-if.
fn notes_last(notes: Notes) -> Notes {
    Notes { asked: List::new(), suppose: List::new(), wait: false, human: false, bye: None, ..notes }
}

/// Clears the mistakes and outdated hints once the user has left. They won't say anything again, so the
/// engine continues with what it has.
fn contented(a: &Agent, s: State) -> State {
    State {
        refused: List::new(),
        hints: s.hints.iter().filter(|&h| early(a, &s, &h.fact)).cloned().collect::<List<_>>(),
        ..s
    }
}

/// If the model has said anything, the user counts as told about the failures that the model was shown.
fn admit(t: &Thought, s: State) -> State {
    State {
        admitted: s
            .admitted
            .iter()
            .cloned()
            .chain(if t.muted || !s.talk.iter().any(|x| x.id == t.id) {
                List::new()
            } else {
                t.failed.iter().copied().map(|run| Admission { run, turn: t.id }).collect::<List<_>>()
            })
            .collect::<List<_>>(),
        ..s
    }
}

fn take_notes(a: &Agent, now: Time, t: &Thought, notes: Notes, s: State) -> State {
    let notes = if s.gone.is_some() { notes_last(notes) } else { notes };
    let new = s.unread;
    let before = &s.known;
    let asked = if t.muted { List::new() } else { notes.asked.clone() };
    let named = notes_named(&notes, t);
    let s = State {
        leaning: named
            .iter()
            .chain(s.leaning.iter().filter(|&x| !prelude::includes(&named, x)))
            .cloned()
            .collect::<List<_>>(),
        unread: false,
        offered: if s.settled { s.offered.clone() } else { List::new() },
        refused: s.refused.iter().chain(notes.faults.iter()).cloned().collect::<List<_>>(),
        hints: hinted(a, &notes.facts, &s),
        lacked: arrived(a, &s),
        ..s.clone()
    };
    let agreed = notes.want.iter().filter(|&w| consented(a, &t.wants, &s, w)).cloned().collect::<List<_>>();
    let s = if s.agreed.is_none() { s } else { honour(a, now, s) };
    let s = take_all(a, now, &notes.facts, &asked, waive(a, &notes.without, s));
    let more = notes.want.iter().any(|w| !prelude::includes(&t.wants, w));
    let s = notes
        .want
        .iter()
        .filter(|&w| !(prelude::includes(&agreed, w) || more && prelude::includes(&t.wants, w)))
        .cloned()
        .collect::<List<_>>()
        .iter()
        .rev()
        .fold(s, |s2, w| wish(a, t, new, w, s2));
    let s = pass_on(&notes.want, s);
    let s = notes.suppose.iter().fold(s, |s2, x| suppose(a, now, s2, x));
    let s = hold(new, &asked_back(a, before, &asked, &s), s);
    let s = dispute(a, &notes.without, &asked, seek(a, &asked, s));
    let s = State {
        wants: s
            .wants
            .iter()
            .filter(|&w| !(prelude::includes(&notes.drop, w) && !prelude::includes(&notes.want, w)))
            .cloned()
            .collect::<List<_>>(),
        settled: s.settled || s.refused.is_empty(),
        patient: s.patient || notes.wait,
        hints: hinted(a, &notes.facts, &s),
        ..s
    };
    let s = part(a, &notes, new, t.parting, s);
    if notes.human && a.human {
        hand_off("they need a person", s)
    } else if !s.refused.is_empty() && s.extra < 2 {
        State { news: true, due: s.due || !their_turn(a, &admit(t, s.clone())), extra: s.extra + 1, ..s }
    } else if s.gone.is_some() {
        contented(a, s)
    } else {
        s
    }
}

/// The words of the model are complete, and what the user said has been dealt with. The user now counts as
/// told about the what-ifs that the model was shown, except for those that another turn is telling them right
/// now. If the model's words were cut off or dropped, nothing counts as told.
fn end_thought(t: &Thought, s: State) -> State {
    let spoke = s.talk.iter().any(|x| x.id == t.id);
    let src = admit(t, s.clone());
    State {
        asides: s
            .asides
            .iter()
            .map(|x| {
                if !t.muted && prelude::includes(&t.asides, &x.text) && !aside_telling(x, &s) {
                    Aside { turn: Some(t.id), ..x.clone() }
                } else {
                    x.clone()
                }
            })
            .collect::<List<_>>(),
        thought: None,
        news: s.news || t.muted && t.due,
        unread: false,
        due: s.due || t.muted && t.due,
        lost: 0,
        repeats: s.repeats.iter().filter(|&r| t.id < r.since).cloned().collect::<List<_>>(),
        out: if spoke { s.out.iter().cloned().chain([Effect::Close { id: t.id }]).collect::<List<_>>() } else { s.out },
        ..src
    }
}

/// The model call is over. The model gets another turn if something is missing that it didn't ask for, either
/// because it couldn't know about it or because it answered without a note. It also gets one if the user has a
/// new request that can't be done, because it couldn't know that either. Once the user has left, only a missing
/// note counts.
fn wrap_up(a: &Agent, t: &Thought, s: State) -> State {
    let forgetful = s.unread && !t.noted;
    let s = end_thought(t, s);
    let gaps = missing(a, &s);
    let hanging = !gaps.is_empty()
        && !s.patient
        && !s.leaving
        && !t.muted
        && !gaps.iter().any(|x| prelude::includes(&t.asked, x))
        && (forgetful || !gaps.iter().any(|x| prelude::includes(&t.shown, x)));
    let vain = s
        .wants
        .iter()
        .any(|w| !prelude::includes(&t.wants, w) && plan(a, &s, w).into_iter().any(|todo2| todo_is_stuck(&todo2)));
    let s = if s.gone.is_some() {
        if t.noted {
            s
        } else if hanging && forgetful && s.extra < 2 {
            State { news: true, unread: true, extra: s.extra + 1, ..s }
        } else {
            contented(a, s)
        }
    } else if (hanging || vain) && !s.news && s.extra < 2 {
        State { news: true, extra: s.extra + 1, ..s }
    } else {
        s
    };
    State { urged: s.urged || s.news && s.unanswered && !t.muted, ..s }
}

/// These turns weren't heard, so the user doesn't know what was in them. A model call that is already running
/// was shown them as if they were being said. If it doesn't mention the results in them, that doesn't mean that
/// the user knows.
fn untold(turns: &[u64], s: State) -> State {
    let lost =
        s.asides.iter().filter(|&x| turns.iter().copied().any(|id| x.turn == Some(id))).cloned().collect::<List<_>>();
    State {
        admitted: s.admitted.iter().filter(|&x| !turns.contains(&x.turn)).cloned().collect::<List<_>>(),
        asides: s
            .asides
            .iter()
            .map(|x| {
                if turns.iter().copied().any(|id| x.turn == Some(id)) {
                    Aside { turn: None, ..x.clone() }
                } else {
                    x.clone()
                }
            })
            .collect::<List<_>>(),
        thought: s.thought.as_ref().map(|r| Thought {
            asides: r.asides.iter().filter(|&text| !lost.iter().any(|x| x.text == *text)).cloned().collect::<List<_>>(),
            ..r.clone()
        }),
        ..s
    }
}

/// Takes back everything that is waiting to be said, and drops the rest of a model answer that is part of it.
/// The engine says it again later if it's still needed. It's recorded as not heard right away, without waiting
/// for the output to report it, because the model would otherwise think that the user has heard it.
fn withdraw(s: State) -> State {
    let left = s.talk.iter().filter(|&t| t.hearing == Hearing::Saying).cloned().collect::<List<_>>();
    untold(
        &left.iter().map(|t| t.id).collect::<List<_>>(),
        State {
            talk: s.talk.iter().filter(|&t| t.hearing != Hearing::Saying).cloned().collect::<List<_>>(),
            receipts: s.receipts.iter().chain(left.iter().filter(|&t| t.receipt)).cloned().collect::<List<_>>(),
            thought: s
                .thought
                .as_ref()
                .map(|r| Thought { muted: r.muted || left.iter().any(|t| turn_is_of(t, r.id)), ..r.clone() }),
            out: s.out.iter().cloned().chain([Effect::Hush]).collect::<List<_>>(),
            ..s
        },
    )
}

/// Whether something in `always` that depends on this fact can start or be said now.
fn calls(a: &Agent, s: &State, fact: &str) -> bool {
    a.always.iter().any(|w| {
        agent_leads(a, agent_depth(a), w, fact)
            && plan(a, s, w).into_iter().any(|t| matches!(t, Todo::Start { .. } | Todo::Tell { .. }))
    })
}

/// Takes back the answer and everything that is still waiting to be said, because it was made without knowing
/// what the check has found. An open question would be in the way, so it's closed and asked again later.
fn alert(s: State) -> State {
    let s = drop_thought(s);
    let s = if audible(&s) && !s.person { withdraw(s) } else { s };
    State { question: None, news: true, due: true, ..s }
}

/// Whether something in `always` that a `watch` fact calls for could happen now if there were no answer on its
/// way. That's the case if the check found it while the user was still talking.
fn summoned(a: &Agent, s: State) -> bool {
    let after = alert(s.clone());
    !s.person
        && s.gone.is_none()
        && a.facts.iter().any(|f| {
            fact_watched(f)
                && look(&s.known, &f.name).is_some_and(|k| k.value.data != *"false")
                && a.always.iter().any(|w| {
                    agent_leads(a, agent_depth(a), w, &f.name)
                        && plan(a, &after, w).into_iter().any(|t| match t {
                            Todo::Start { .. } | Todo::Tell { .. } => todo_move(a, &after, &t).is_some(),
                            _ => false,
                        })
                })
        })
}

/// Continues with a model call once nothing holds it back any more: first with how the reply was read, then
/// with its words, then with its note. After a yes the engine goes ahead and the words aren't said, because "All
/// done!" would come too early. If a `watch` fact calls for something else first, and nothing of the answer has been said
/// yet, the answer is dropped.
fn proceed(a: &Agent, now: Time, s: State) -> State {
    match &s.thought {
        None => s,
        Some(t) => {
            if !watching(&s) && !s.talk.iter().any(|x| turn_is_of(x, t.id)) && summoned(a, s.clone()) {
                alert(s)
            } else if thought_held(t) || watching(&s) {
                s
            } else {
                let s = t
                    .question
                    .as_ref()
                    .map(|q| judge(a, now, q, t.reading.unwrap_or(Reading::Other), s.clone()))
                    .unwrap_or_else(|| s.clone());
                let next = Thought {
                    question: None,
                    words: Str::from(""),
                    muted: t.muted || t.reading == Some(Reading::Yes),
                    ..t.clone()
                };
                let s = State { thought: Some(next.clone()), ..s };
                let s = if next.muted { s } else { voice(next.id, &t.words, s) };
                let s = t
                    .notes
                    .as_ref()
                    .map(|notes| take_notes(a, now, &next, notes.clone(), s.clone()))
                    .unwrap_or_else(|| s.clone());
                let s = State { thought: s.thought.as_ref().map(|t2| Thought { notes: None, ..t2.clone() }), ..s };
                if next.finished && s.thought.is_some() { wrap_up(a, &next, s) } else { s }
            }
        }
    }
}

fn on_spoke(call: u64, text: &str, s: State) -> State {
    match &s.thought {
        None => s,
        Some(t) => {
            if t.id != call || t.noted || t.muted {
                s
            } else if thought_held(t) || watching(&s) {
                State { thought: Some(Thought { words: Str::from(format!("{}{text}", t.words)), ..t.clone() }), ..s }
            } else {
                voice(t.id, text, s.clone())
            }
        }
    }
}

fn on_read(a: &Agent, now: Time, call: u64, reading: Reading, s: State) -> State {
    match &s.thought {
        None => s,
        Some(t) => {
            if t.id != call || t.question.is_none() || t.reading.is_some() {
                s
            } else {
                proceed(a, now, State { thought: Some(Thought { reading: Some(reading), ..t.clone() }), ..s })
            }
        }
    }
}

fn on_noted(a: &Agent, now: Time, call: u64, notes: &Notes, s: State) -> State {
    match &s.thought {
        None => s,
        Some(t) => {
            if t.id != call || t.noted {
                s
            } else {
                proceed(
                    a,
                    now,
                    State {
                        thought: Some(Thought {
                            asked: notes.asked.clone(),
                            noted: true,
                            notes: Some(notes.clone()),
                            ..t.clone()
                        }),
                        ..s
                    },
                )
            }
        }
    }
}

fn on_thought(a: &Agent, now: Time, call: u64, s: State) -> State {
    match &s.thought {
        None => s,
        Some(t) => {
            if t.id != call {
                s
            } else {
                proceed(a, now, State { thought: Some(Thought { finished: true, ..t.clone() }), ..s })
            }
        }
    }
}

/// Whether the user has said something that no model call has noted yet, that was noted with a mistake, or
/// that couldn't be noted until now. Words that the model has declined to answer don't count, because it wouldn't
/// help to show them again.
fn untaken(a: &Agent, s: &State) -> bool {
    s.unread
        && s.talk
            .iter()
            .any(|t| t.who == Speaker::Person && s.latest <= t.id && !t.plain.is_empty() && !s.hidden.contains(&t.id))
        || s.refused.iter().any(|why| *why != *TOO_EARLY)
        || s.hints.iter().any(|h| look(&s.known, &h.fact).is_none() && !early(a, s, &h.fact))
}

/// The failed runs that the model is told about now and that the user doesn't know about yet.
fn untold_failures(a: &Agent, s: &State) -> List<u64> {
    s.failures
        .iter()
        .filter(|&x| {
            !state_knows(s, &x.fact, &x.reason, false)
                && s.wants
                    .iter()
                    .any(|w| plan(a, s, w).contains(&Todo::Fix { fact: x.fact.clone(), reason: x.reason.clone() }))
        })
        .map(|x| x.id)
        .collect::<List<_>>()
}

/// Calls the model. If the user's words may be the reply to a question, a separate call reads that. Requests
/// that the user has said no to aren't shown as something they want, so that the model can note them if the user
/// wants them after all. If the application has supplied something that was missing, that may be what the user
/// asked for a moment for, or was asked back about. So this call has to say again whether that is still open.
fn think(a: &Agent, now: Time, guess: &Option<Str>, draft: &str, s: State) -> State {
    let question = answered(a, &s);
    let shown = shelve(a, s.clone());
    let mending = mends(a, &shown);
    let come = arrived(a, &s);
    State {
        thought: Some(Thought {
            id: s.next_id,
            since: now,
            guess: guess.clone(),
            draft: Str::from(draft),
            question: question.clone(),
            reading: None,
            words: Str::from(""),
            muted: mending,
            mending,
            shown: missing(a, &shown),
            asked: List::new(),
            wants: shown.wants.clone(),
            asides: s.asides.iter().filter(|&x| !aside_told(x, &s)).map(|x| x.text.clone()).collect::<List<_>>(),
            failed: untold_failures(a, &shown),
            due: s.due,
            parting: prelude::includes(&s.refused, TOO_EARLY),
            vital: untaken(a, &s),
            noted: false,
            notes: None,
            finished: false,
        }),
        news: false,
        due: false,
        refused: List::new(),
        extra: if come.is_empty() { s.extra } else { 0 },
        calls: if come.is_empty() { s.calls + 1 } else { 1 },
        patient: s.patient && come.is_empty(),
        recheck: s
            .recheck
            .iter()
            .filter(|&i| {
                !s.wants.iter().any(|w| {
                    agent_leads(a, agent_depth(a), w, &i.fact)
                        && come.iter().any(|a2| agent_leads(a, agent_depth(a), w, a2))
                })
            })
            .cloned()
            .collect::<List<_>>(),
        lacked: List::new(),
        lull: false,
        next_id: s.next_id + 1,
        out: s
            .out
            .iter()
            .cloned()
            .chain([Effect::Think {
                id: s.next_id,
                prompt: brief(a, &shown),
                exchange: question.as_ref().map(|q| question_exchange(q, a, &s)),
            }])
            .collect::<List<_>>(),
        ..s
    }
}

/// Whether the agent has said nothing after this turn.
fn is_last(turn: u64, s: &State) -> bool {
    s.talk.iter().rfind(|&x| x.who == Speaker::Agent).is_some_and(|x| x.id == turn)
}

/// Adds the user's words to the conversation. If they hadn't seen the question when they started, or have
/// heard something else since, their words aren't an answer to it.
fn hear(text: &str, plain: &str, seen: Option<u64>, s: State) -> State {
    State {
        talk: s
            .talk
            .iter()
            .cloned()
            .chain([Turn {
                id: s.next_id,
                who: Speaker::Person,
                text: Str::from(text),
                plain: Str::from(plain),
                hearing: Hearing::Heard,
                own: false,
                line: None,
                inputs: List::new(),
                roots: List::new(),
                core: Str::from(""),
                receipt: false,
                seen,
            }])
            .collect::<List<_>>(),
        question: s
            .question
            .as_ref()
            .and_then(|q| if q.turn <= seen.unwrap_or(q.turn) && is_last(q.turn, &s) { Some(q.clone()) } else { None }),
        unread: true,
        settled: false,
        latest: if s.unread { s.latest } else { s.next_id },
        hints: List::new(),
        next_id: s.next_id + 1,
        ..s
    }
}

/// Resets the counts when the user says something. A yes that hasn't been used by then no longer counts.
fn fresh(a: &Agent, now: Time, s: State) -> State {
    State {
        known: s.known.iter().filter(|&k| !agent_is_confirm(a, &k.fact)).cloned().collect::<List<_>>(),
        asides: s.asides.iter().filter(|&x| !aside_told(x, &s)).cloned().collect::<List<_>>(),
        refused: List::new(),
        extra: 0,
        calls: 0,
        person: false,
        owed: Some(now + a.pace.first),
        unanswered: true,
        urged: false,
        agreed: None,
        vain: false,
        fillers: 0,
        missed: 0,
        quiet: None,
        patient: false,
        recheck: List::new(),
        sought: List::new(),
        begged: s.begged.iter().chain(s.sought.iter()).cloned().collect::<List<_>>(),
        repeats: List::new(),
        lacked: List::new(),
        nudged: 0,
        lull: false,
        leaving: false,
        ..s
    }
}

/// What the agent said last, as context for the check for `watch` facts. The words of a `confirm` question
/// are left out. They only repeat what the user has already said, and a yes to "The furnace smelled of gas last
/// week. Shall I book it?" must not be taken for an alarm.
fn backdrop(a: &Agent, s: &State) -> Str {
    match s.talk.iter().rfind(|&t| t.who == Speaker::Agent).cloned() {
        None => Str::from(""),
        Some(t) => {
            if t.line.as_ref().is_some_and(|fact| agent_is_confirm(a, fact)) {
                Str::from(
                    "(reads back what it is about to do, and asks whether \
that is right)",
                )
            } else {
                t.text
            }
        }
    }
}

/// Starts a check for `watch` facts, on everything in `heard` that the user has said and that hasn't been
/// understood yet.
fn look_out(a: &Agent, now: Time, guess: &Option<Str>, heard: &State, s: State) -> State {
    if !a.facts.iter().any(fact_watched) {
        s
    } else {
        State {
            lookouts: s
                .lookouts
                .iter()
                .cloned()
                .chain([Lookout { id: s.next_id, since: now, guess: guess.clone(), late: false, found: None }])
                .collect::<List<_>>(),
            next_id: s.next_id + 1,
            out: s
                .out
                .iter()
                .cloned()
                .chain([Effect::Watch {
                    id: s.next_id,
                    exchange: Exchange {
                        question: backdrop(a, heard),
                        reply: prelude::join(
                            heard
                                .talk
                                .iter()
                                .filter(|&t| t.who == Speaker::Person && heard.latest <= t.id && !t.plain.is_empty())
                                .map(|t| t.text.clone()),
                            " ",
                        ),
                        without: List::new(),
                    },
                }])
                .collect::<List<_>>(),
            ..s
        }
    }
}

/// Sets every `watch` fact that isn't known yet to `false`.
fn calm(a: &Agent, now: Time, s: State) -> State {
    a.facts.iter().fold(s, |s2, f| {
        if !fact_watched(f) || look(&s2.known, &f.name).is_some() {
            s2
        } else {
            State {
                known: learn(
                    &s2.known,
                    &Known {
                        fact: f.name.clone(),
                        value: value_unseen(),
                        trust: Trust::Assumed,
                        inputs: List::new(),
                        since: now,
                        firm: false,
                        spent: false,
                        turn: 0,
                    },
                ),
                ..s2
            }
        }
    })
}

/// Cancels the checks that were started on a guess, because the user didn't say that after all.
fn drop_guesses(s: State) -> State {
    State {
        lookouts: s.lookouts.iter().filter(|&w| w.guess.is_none()).cloned().collect::<List<_>>(),
        out: s
            .out
            .iter()
            .cloned()
            .chain(s.lookouts.iter().filter(|&w| w.guess.is_some()).map(|w| Effect::Forget { id: w.id }))
            .collect::<List<_>>(),
        ..s
    }
}

/// Stores one of the `watch` facts that a check has found.
fn sign(a: &Agent, now: Time, s: State, n: &Note) -> State {
    match agent_find(a, &n.fact) {
        None => s,
        Some(f) => {
            if !fact_watched(&f) || look(&s.known, &f.name).is_some_and(|k| k.value.data == n.value.data) {
                s
            } else {
                State {
                    known: learn(
                        &s.known,
                        &Known {
                            fact: f.name,
                            value: {
                                let src = &n.value;
                                Value { items: List::new(), ..src.clone() }
                            },
                            trust: Trust::Assumed,
                            inputs: List::new(),
                            since: now,
                            firm: false,
                            spent: false,
                            turn: 0,
                        },
                    ),
                    ..s
                }
            }
        }
    }
}

/// A `watch` fact no longer applies. An answer that was made before this was known would only confuse the
/// user, so the model makes a new one. If the user is already hearing the old one, the new one comes after it.
fn all_clear(s: State) -> State {
    let heard = s.thought.as_ref().is_some_and(|r| s.talk.iter().any(|t| turn_is_of(t, r.id)));
    let src = if heard { s } else { drop_thought(s) };
    State { news: true, due: true, ..src }
}

/// Stores the result of a check as soon as it's certain that the user has said those words. If something in
/// `always` can now be done, it comes before any answer. Once the user has left, there is no answer that could be
/// in its way.
fn heed(a: &Agent, now: Time, s: State) -> State {
    match s.lookouts.iter().find(|&w| w.guess.is_none() && w.found.is_some()).cloned() {
        None => s,
        Some(w) => {
            let notes = w.found.as_ref().cloned().unwrap_or_default();
            let before = &s.known;
            let s = notes.iter().fold(s.clone(), |s2, n| sign(a, now, s2, n));
            let s = State { lookouts: s.lookouts.iter().filter(|&x| x.id != w.id).cloned().collect::<List<_>>(), ..s };
            let new = notes
                .iter()
                .filter(|&n| {
                    look(before, &n.fact).map(|k| k.value.data).as_deref()
                        != look(&s.known, &n.fact).map(|k| k.value.data).as_deref()
                })
                .cloned()
                .collect::<List<_>>();
            if s.gone.is_some() {
                s
            } else if new.iter().any(|n| n.value.data != *"false" && calls(a, &s, &n.fact)) {
                alert(s)
            } else if new.iter().any(|n| n.value.data == *"false") {
                all_clear(s)
            } else {
                s
            }
        }
    }
}

fn on_sensed(a: &Agent, now: Time, id: u64, found: &[Note], s: State) -> State {
    proceed(
        a,
        now,
        heed(
            a,
            now,
            State {
                lookouts: s
                    .lookouts
                    .iter()
                    .map(|w| {
                        if w.id == id && w.found.is_none() {
                            Lookout { found: Some(List::from(found)), ..w.clone() }
                        } else {
                            w.clone()
                        }
                    })
                    .collect::<List<_>>(),
                ..s
            },
        ),
    )
}

/// The agent was cut off in turn `t`, but the user didn't want to say anything, so the model continues from
/// there. If these were the model's own words, the engine doesn't ask for a yes before that, and takes back what
/// is still waiting to be said after them. The user may not have heard what the model asked for, so it has to ask
/// again.
fn resume(a: &Agent, now: Time, t: &Option<Turn>, s: State) -> State {
    let own = t.as_ref().is_some_and(|t2| t2.own);
    let s = if own { State { sought: List::new(), ..s } } else { s };
    if t.is_some() && (s.news || s.extra < 2) {
        let s = if own && audible(&s) { withdraw(s) } else { s };
        State {
            news: true,
            due: s.due || own,
            extra: if s.news { s.extra } else { s.extra + 1 },
            owed: Some(now + a.pace.first),
            ..s
        }
    } else if s.news {
        State { owed: Some(now + a.pace.first), ..s }
    } else {
        s
    }
}

/// What sounded like the user was only noise.
fn on_noise(a: &Agent, now: Time, s: State) -> State {
    let guessed = s.thought.as_ref().is_some_and(|t| t.guess.is_some());
    let s = drop_guesses(if guessed { drop_thought(s) } else { s });
    let last = s
        .talk
        .last()
        .and_then(|t| if t.who == Speaker::Agent && t.hearing == Hearing::Cut { Some(t.clone()) } else { None });
    resume(a, now, &last, State { person: false, ..s })
}

/// Whether the answer that was prepared for a guess can be used for what the user said in the end. If the
/// words may be the reply to a question, they have to be exactly the same, including the punctuation.
fn thought_fits(t: &Thought, text: &str, plain: &str, question: &Option<Question>) -> bool {
    t.guess.as_deref() == Some(plain)
        && t.question.as_ref().map(|q| q.turn) == question.as_ref().map(|q| q.turn)
        && (t.question.is_none() || t.draft == *text)
}

/// The user has finished. If they said what was guessed, the prepared answer is used. Otherwise it's thrown
/// away.
fn on_said(a: &Agent, now: Time, text: &str, plain: &str, seen: Option<u64>, s: State) -> State {
    if plain.is_empty() {
        on_noise(a, now, s)
    } else {
        let next = hear(text, plain, seen, fresh(a, now, s.clone()));
        let next = if next.lookouts.iter().any(|w| w.guess.as_deref() == Some(plain)) {
            State {
                lookouts: next
                    .lookouts
                    .iter()
                    .map(|w| {
                        if w.guess.as_deref() == Some(plain) { Lookout { guess: None, ..w.clone() } } else { w.clone() }
                    })
                    .collect::<List<_>>(),
                ..next
            }
        } else {
            look_out(a, now, &None, &next, drop_guesses(next.clone()))
        };
        let next = match &s.thought {
            Some(t) => {
                if thought_fits(t, text, plain, &answered(a, &next)) && !s.news {
                    State { thought: Some(Thought { guess: None, ..t.clone() }), ..next }
                } else {
                    let src = abandon(next);
                    State { news: true, ..src }
                }
            }
            None => State { news: true, ..next },
        };
        proceed(a, now, heed(a, now, next))
    }
}

/// Prepares an answer before it's certain that the user has finished. Its words and its note are held back
/// until then.
fn on_maybe(a: &Agent, now: Time, text: &str, plain: &str, s: State) -> State {
    let s = State { person: true, ..s };
    let heard = hear(text, plain, None, s.clone());
    if plain.is_empty() || s.thought.as_ref().is_some_and(|t| thought_fits(t, text, plain, &answered(a, &heard))) {
        s
    } else {
        let s = drop_guesses(drop_thought(s));
        let s = look_out(a, now, &Some(Str::from(plain)), &hear(text, plain, None, s.clone()), s);
        let next = think(a, now, &Some(Str::from(plain)), text, hear(text, plain, None, s.clone()));
        State {
            talk: s.talk.clone(),
            question: s.question.clone(),
            unread: s.unread,
            latest: s.latest,
            hints: s.hints,
            ..next
        }
    }
}

/// The user has pressed a button, so no model has to read the reply. But if they've also written something that
/// hasn't been read yet, such as "make it three o'clock", a yes to the old question could be wrong. Then the words
/// decide: they're read first, and if they weren't a yes, the question is asked again.
fn on_pressed(a: &Agent, now: Time, yes: bool, turn: u64, s: State) -> State {
    match s.question.as_ref().and_then(|q| if q.turn == turn { Some(q.clone()) } else { None }) {
        None => s,
        Some(q) => {
            let written = s.unread && question_replied(&q, &s);
            let s =
                abandon(hear(&(if yes { Str::from("[yes]") } else { Str::from("[no]") }), "", None, fresh(a, now, s)));
            if yes && written {
                State { news: true, ..s }
            } else if yes {
                let src = grant(a, now, Trust::Verified, &q, s.clone());
                State { news: s.due, unread: false, ..src }
            } else {
                let src = shelve(a, decline(&q, s));
                State { news: true, ..src }
            }
        }
    }
}

/// The user has heard a question. If they've already answered while the agent was still talking, that answer
/// is read now.
fn ask(t: &Turn, f: &Fact, s: State) -> State {
    let q = Question {
        turn: t.id,
        text: t.text.clone(),
        fact: f.name.clone(),
        inputs: t.inputs.clone(),
        roots: t.roots.clone(),
    };
    let s = State { asked: s.asked.iter().cloned().chain([q.clone()]).collect::<List<_>>(), ..s };
    if !is_last(t.id, &s) {
        s
    } else if question_replied(&q, &s) {
        let src = abandon(s);
        State { question: Some(q), news: true, unread: true, ..src }
    } else {
        State { question: Some(q), ..s }
    }
}

/// The user has heard all of a line or, if `all` isn't set, the part up to its last value. The text of `t` is
/// what they heard.
fn reached(a: &Agent, now: Time, t: &Turn, all: bool, s: State) -> State {
    match t.line.as_ref().and_then(|name| agent_find(a, name)) {
        None => s,
        Some(f) => match &f.how {
            How::Confirm { .. } => ask(t, &f, s),
            How::Say { .. } => {
                if all && current(&t.inputs, &s.known) {
                    State {
                        known: learn(
                            &s.known,
                            &Known {
                                fact: f.name,
                                value: Value {
                                    data: Str::from("true"),
                                    text: Str::from("told"),
                                    number: None,
                                    items: List::new(),
                                    note: Str::from(""),
                                    also: List::new(),
                                },
                                trust: Trust::Verified,
                                inputs: t.inputs.clone(),
                                since: now,
                                firm: false,
                                spent: false,
                                turn: 0,
                            },
                        ),
                        ..s
                    }
                } else {
                    s
                }
            }
            _ => s,
        },
    }
}

/// The user has heard this turn. Turns never overlap, so everything before it has been played as well.
fn on_heard(a: &Agent, now: Time, id: u64, s: State) -> State {
    match s.talk.iter().find(|&t| t.id == id && t.hearing == Hearing::Saying).cloned() {
        None => s,
        Some(t) => {
            let before = s.talk.iter().take_while(|&x| x.id != id).cloned().collect::<List<_>>();
            reached(
                a,
                now,
                &t,
                true,
                State {
                    talk: s
                        .talk
                        .iter()
                        .map(|x| {
                            if x.hearing == Hearing::Saying && (x.id == id || before.iter().any(|y| y.id == x.id)) {
                                Turn { hearing: Hearing::Heard, ..x.clone() }
                            } else {
                                x.clone()
                            }
                        })
                        .collect::<List<_>>(),
                    missed: 0,
                    ..s
                },
            )
        }
    }
}

/// If the user has heard none of the model's words, they haven't been asked anything either.
fn unasked(t: &Turn, text: &str, s: State) -> State {
    if t.own && text.is_empty() { State { recheck: List::new(), sought: List::new(), ..s } } else { s }
}

/// The agent was cut off, by the user or by something else. If the user said nothing, this is counted,
/// because the agent might otherwise repeat the same thing forever. The rest of a reply that was cut off isn't
/// said, because there would be a gap in it.
fn on_cut(a: &Agent, now: Time, id: u64, text: &str, s: State) -> State {
    match s.talk.iter().find(|&t| t.id == id && t.hearing == Hearing::Saying).cloned() {
        None => s,
        Some(t) => {
            let through = prelude::has(text, &t.core);
            let theirs = s.talk.iter().rev().take_while(|&x| x.id != id).any(|x| x.who == Speaker::Person);
            let s = State {
                talk: if text.is_empty() {
                    s.talk
                        .iter()
                        .filter(|&x| !(x.id == id && x.hearing == Hearing::Saying))
                        .cloned()
                        .collect::<List<_>>()
                } else {
                    s.talk
                        .iter()
                        .map(|x| {
                            if x.id == id && x.hearing == Hearing::Saying {
                                Turn { text: Str::from(text), hearing: Hearing::Cut, ..x.clone() }
                            } else {
                                x.clone()
                            }
                        })
                        .collect::<List<_>>()
                },
                receipts: if t.receipt && !through {
                    s.receipts.iter().cloned().chain([t.clone()]).collect::<List<_>>()
                } else {
                    s.receipts.clone()
                },
                unanswered: s.unanswered || text.is_empty(),
                ..s
            };
            let s = untold(
                &[id],
                if through { reached(a, now, &Turn { text: Str::from(text), ..t.clone() }, false, s) } else { s },
            );
            let s = unasked(&t, text, s);
            if s.person {
                if t.own && text.is_empty() { State { news: true, due: true, ..s } } else { s }
            } else {
                let broke = s.thought.as_ref().is_some_and(|r| turn_is_of(&t, r.id));
                let s = State {
                    thought: s
                        .thought
                        .as_ref()
                        .map(|r| if broke { Thought { muted: true, ..r.clone() } } else { r.clone() }),
                    missed: s.missed + 1,
                    ..s
                };
                if theirs {
                    s
                } else if s.unread && !broke {
                    if t.own {
                        let src = drop_thought(s);
                        State { news: true, due: true, ..src }
                    } else {
                        s
                    }
                } else {
                    resume(a, now, &Some(t), s)
                }
            }
        }
    }
}

/// An act is done. It stays done until the user gives or chooses other values for it. If a lookup or the
/// application now says something else, it isn't done again, because the act itself may have caused that. The
/// request stays open only if the user gave other values that weren't for something else. If they seem to have asked
/// for it once more while it was running, the model is asked whether they did. The list that they chose from is out of
/// date, and so is their choice, unless they've chosen something else by now.
fn finish(a: &Agent, now: Time, f: &Fact, w: &Work, r: &Run, value: &Value, s: State) -> State {
    let theirs = lasting(a, &r.roots)
        .into_iter()
        .filter(|i| !agent_find(a, &i.fact).is_some_and(|g| fact_guessed(&g)))
        .collect::<List<_>>();
    let same = undisturbed(&theirs, &s.known);
    let over = same || r.past && !r.again;
    let known = if same {
        learn(
            &s.known,
            &Known {
                fact: f.name.clone(),
                value: value.clone(),
                trust: Trust::Verified,
                inputs: theirs,
                since: now,
                firm: true,
                spent: false,
                turn: 0,
            },
        )
    } else {
        s.known.clone()
    };
    let done = agent_find(&agent_speaking(a.clone(), &s.known), &f.name)
        .and_then(|g| fact_work(&g))
        .map(|w2| w2.done)
        .unwrap_or_else(|| w.done.clone());
    let tongue = agent_spoken(a, &s.known);
    let old = work_outdates(w, a);
    let chosen = a
        .facts
        .iter()
        .filter(|&g| {
            old.iter().any(|fact| fact_picks_from(g, fact))
                && r.inputs.iter().any(|i| {
                    i.fact == g.name && s.known.iter().any(|k| k.fact == g.name && k.value.data == i.value.data)
                })
        })
        .map(|g| g.name.clone())
        .collect::<List<_>>();
    let all = r
        .inputs
        .iter()
        .cloned()
        .chain([Input { fact: f.name.clone(), value: value.clone(), trust: Trust::Verified }])
        .collect::<List<_>>();
    let stale =
        old.iter().filter(|&x| !agent_find(a, x).is_some_and(|g| fact_supplied(&g))).cloned().collect::<List<_>>();
    let s = State {
        known: retire(&known, &stale.iter().chain(chosen.iter()).cloned().collect::<List<_>>()),
        wants: if over {
            s.wants.iter().filter(|&w2| *w2 != f.name).cloned().collect::<List<_>>()
        } else {
            s.wants.clone()
        },
        runs: s
            .runs
            .iter()
            .filter(|&x| x.aside || agent_is_act(a, &x.fact) || !prelude::includes(&old, &x.fact))
            .cloned()
            .collect::<List<_>>(),
        deeds: s
            .deeds
            .iter()
            .cloned()
            .chain([Deed { fact: f.name.clone(), inputs: r.inputs.clone(), value: value.clone(), since: now }])
            .collect::<List<_>>(),
        receipts: if done.is_empty() {
            s.receipts.clone()
        } else {
            s.receipts
                .iter()
                .cloned()
                .chain([Turn {
                    id: 0,
                    who: Speaker::Agent,
                    text: fill(&tongue, &done, &all),
                    plain: Str::from(""),
                    hearing: Hearing::Heard,
                    own: false,
                    line: None,
                    inputs: List::new(),
                    roots: List::new(),
                    core: fill(&tongue, &gist(&done), &all),
                    receipt: true,
                    seen: None,
                }])
                .collect::<List<_>>()
        },
        ..s
    };
    if same && r.again {
        let src = doubt(&f.name, s);
        State { news: true, due: true, ..src }
    } else {
        s
    }
}

/// The result of a what-if, as the model is told.
fn aside_line(a: &Agent, tongue: &Option<Str>, r: &Run, result: &str) -> Str {
    Str::from(format!(
        "{} with {}: {result}",
        r.fact,
        prelude::join(
            r.inputs
                .iter()
                .filter(|&i| !agent_is_secret(a, &i.fact) && !agent_is_confirm(a, &i.fact))
                .map(|i| value_text_in(&i.value, tongue)),
            ", "
        )
    ))
}

/// Whether this is a lookup for something the user said, and isn't only there for an act in `always` that
/// runs in the background.
fn run_about(r: &Run, a: &Agent) -> bool {
    !agent_is_act(a, &r.fact) && !agent_quiet(a, &r.fact) && r.inputs.iter().any(|i| i.trust == Trust::Heard)
}

/// Whether the act has a `done` line in the language of the conversation.
fn fact_closes(f: &Fact, a: &Agent, s: &State) -> bool {
    agent_find(&agent_speaking(a.clone(), &s.known), &f.name)
        .and_then(|g| fact_work(&g))
        .is_some_and(|w| !w.done.is_empty())
}

/// Whether the conversation was waiting for this, or the user should be told about it. The model isn't called
/// for work that runs in the background.
fn matters(a: &Agent, s: &State, r: &Run) -> bool {
    r.aside
        || awaited(a, s, &r.fact)
        || run_about(r, a)
        || agent_is_act(a, &r.fact) && !prelude::includes(&a.always, &r.fact)
}

/// Whether the user is waiting for this result. If it was already looked up since they last spoke, it's only
/// looked up again because something has changed in the application, and the user doesn't know about that.
fn expected(a: &Agent, s: &State, r: &Run) -> bool {
    r.aside
        || agent_is_act(a, &r.fact) && !prelude::includes(&a.always, &r.fact)
        || awaited(a, s, &r.fact)
            && !s.known.iter().any(|k| k.fact == r.fact && s.latest < k.turn)
            && !s.failures.iter().any(|x| x.fact == r.fact && s.latest < x.id)
}

fn run_failed(r: &Run, reason: &str, broke: bool) -> Failure {
    Failure {
        id: r.id,
        fact: r.fact.clone(),
        inputs: r.inputs.clone(),
        roots: r.roots.clone(),
        reason: Str::from(reason),
        broke,
        again: false,
        aside: r.aside,
        free: false,
        worded: false,
        stale: List::new(),
    }
}

/// The failure to remember, if application code didn't return a result.
fn run_failures(r: &Run, outcome: &Outcome) -> List<Failure> {
    match outcome {
        Outcome::Ok { .. } => List::new(),
        Outcome::No { reason, tell, stale, free } => List::from([{
            let src = run_failed(r, reason, false);
            Failure {
                free: *free,
                worded: !tell.is_empty() && !r.aside,
                stale: if r.aside { List::new() } else { stale.clone() },
                ..src
            }
        }]),
        Outcome::Broke { reason } => List::from([run_failed(r, reason, true)]),
    }
}

/// Keeps the result of a what-if until the user has heard it.
fn set_aside(a: &Agent, r: &Run, result: &str, s: State) -> State {
    State {
        asides: s
            .asides
            .iter()
            .filter(|&x| !(x.fact == r.fact && x.inputs == r.inputs))
            .cloned()
            .chain([Aside {
                fact: r.fact.clone(),
                inputs: r.inputs.clone(),
                text: aside_line(a, &agent_spoken(a, &s.known), r, result),
                turn: None,
            }])
            .collect::<List<_>>(),
        due: true,
        ..s
    }
}

/// The `unsure` line of an act, for when nobody can tell whether it was done.
fn unsure(a: &Agent, known: &[Known], r: &Run) -> List<Turn> {
    match agent_find(&agent_speaking(a.clone(), known), &r.fact).and_then(|f| fact_work(&f)) {
        None => List::new(),
        Some(w) => {
            if r.aside || !w.act || w.unsure.is_empty() {
                List::new()
            } else {
                let tongue = agent_spoken(a, known);
                List::from([Turn {
                    id: 0,
                    who: Speaker::Agent,
                    text: fill(&tongue, &w.unsure, &r.inputs),
                    plain: Str::from(""),
                    hearing: Hearing::Heard,
                    own: false,
                    line: None,
                    inputs: List::new(),
                    roots: List::new(),
                    core: fill(&tongue, &gist(&w.unsure), &r.inputs),
                    receipt: true,
                    seen: None,
                }])
            }
        }
    }
}

/// Application code has said no. The user hears the words in `tell`, and the facts in `stale` no longer
/// count, except for those that the application supplies, which are always up to date. If `tell` is empty, the
/// model is told the reason, so that it knows why something is gone that was known before.
fn turn_down(a: &Agent, r: &Run, reason: &str, tell: &str, stale: &[Str], s: State) -> State {
    let old =
        stale.iter().filter(|&x| !agent_find(a, x).is_some_and(|g| fact_supplied(&g))).cloned().collect::<List<_>>();
    let s = if tell.is_empty() && !old.is_empty() { set_aside(a, r, reason, s) } else { s };
    State {
        known: retire(&s.known, &old),
        runs: s
            .runs
            .iter()
            .filter(|&x| x.aside || agent_is_act(a, &x.fact) || !prelude::includes(&old, &x.fact))
            .cloned()
            .collect::<List<_>>(),
        receipts: if tell.is_empty() {
            s.receipts.clone()
        } else {
            s.receipts
                .iter()
                .cloned()
                .chain([Turn {
                    id: 0,
                    who: Speaker::Agent,
                    text: Str::from(tell),
                    plain: Str::from(""),
                    hearing: Hearing::Heard,
                    own: false,
                    line: None,
                    inputs: List::new(),
                    roots: List::new(),
                    core: Str::from(tell),
                    receipt: true,
                    seen: None,
                }])
                .collect::<List<_>>()
        },
        ..s
    }
}

/// Whether this result has something in it that the user hasn't heard. A list tells them nothing if they've
/// already chosen from it, and neither does a value that is secret or the same as before.
fn fact_tells(f: &Fact, a: &Agent, value: &Value, before: &State, after: &State) -> bool {
    let picks = a.facts.iter().filter(|&g| fact_picks_from(g, &f.name)).cloned().collect::<List<_>>();
    !f.secret
        && !before.known.iter().any(|k| k.fact == f.name && k.value.data == value.data)
        && (picks.is_empty()
            || value.items.is_empty()
            || picks.iter().any(|g| prelude::includes(&missing(a, after), &g.name)))
}

/// Stores the result of a lookup. The model isn't called for it if it would only ask the same thing again.
/// `was` is the state in which the lookup was still running.
fn found(a: &Agent, now: Time, f: &Fact, r: &Run, value: &Value, was: &State, s: State) -> State {
    let same = s.known.iter().find(|&k| k.fact == f.name && k.value.data == value.data).cloned();
    let next = if current(&r.inputs, &s.known) {
        State {
            known: learn(
                &s.known,
                &Known {
                    fact: f.name.clone(),
                    value: value.clone(),
                    trust: Trust::Verified,
                    inputs: r.inputs.clone(),
                    since: now,
                    firm: false,
                    spent: false,
                    turn: same.as_ref().map(|k| k.turn).unwrap_or(s.next_id),
                },
            ),
            ..s.clone()
        }
    } else {
        s.clone()
    };
    State {
        news: s.news || matters(a, was, r) && (!their_turn(a, &next) || fact_tells(f, a, value, &s, &next)),
        unanswered: s.unanswered || expected(a, was, r) && same.is_none(),
        urged: s.urged && !(expected(a, was, r) && same.is_none()),
        ..next
    }
}

fn on_ran(a: &Agent, now: Time, id: u64, outcome: &Outcome, s: State) -> State {
    match s.runs.iter().find(|&r| r.id == id).cloned() {
        None => s,
        Some(r) => {
            let value = agent_find(a, &r.fact);
            let looked = match (value, outcome) {
                (Some(f), Outcome::Ok { .. }) => {
                    !r.aside && (!fact_acts(&f) || s.leaving && !r.again && fact_closes(&f, a, &s))
                }
                (_, _) => false,
            };
            let s2 = State {
                runs: s.runs.iter().filter(|&x3| x3.id != id).cloned().collect::<List<_>>(),
                failures: s
                    .failures
                    .iter()
                    .filter(|&x4| x4.id != id)
                    .cloned()
                    .chain(run_failures(&r, outcome))
                    .collect::<List<_>>(),
                news: s.news || matters(a, &s, &r) && !looked,
                unanswered: s.unanswered || expected(a, &s, &r) && !looked,
                urged: s.urged && !(expected(a, &s, &r) && !looked),
                ..s.clone()
            };
            let value = agent_find(a, &r.fact);
            match (value, outcome) {
                (Some(f), Outcome::Ok { value: value2 }) => {
                    if r.aside {
                        set_aside(
                            a,
                            &r,
                            &(if f.secret {
                                Str::from("known")
                            } else {
                                value_text_in(value2, &agent_spoken(a, &s2.known))
                            }),
                            s2,
                        )
                    } else {
                        match fact_work(&f) {
                            None => s2,
                            Some(w) => {
                                if w.act {
                                    finish(a, now, &f, &w, &r, value2, s2)
                                } else {
                                    found(a, now, &f, &r, value2, &s, s2)
                                }
                            }
                        }
                    }
                }
                (_, Outcome::No { reason, tell, stale, .. }) => {
                    if r.aside {
                        set_aside(a, &r, reason, s2)
                    } else {
                        turn_down(a, &r, reason, tell, stale, s2)
                    }
                }
                (_, _) => {
                    if r.aside {
                        set_aside(a, &r, "it could not be looked up", s2)
                    } else if r.late {
                        s2
                    } else {
                        State {
                            receipts: s2.receipts.iter().cloned().chain(unsure(a, &s2.known, &r)).collect::<List<_>>(),
                            ..s2
                        }
                    }
                }
            }
        }
    }
}

/// How many of the user's last turns in a row the model has declined to answer.
fn declines(s: &State) -> u64 {
    s.talk.iter().rev().filter(|&t| t.who == Speaker::Person).take_while(|&t| s.hidden.contains(&t.id)).count() as u64
}

/// Whether the conversation is waiting for application code.
pub fn pending(a: &Agent, s: &State) -> bool {
    s.runs.iter().any(|r| !r.late && (r.aside || awaited(a, s, &r.fact) || s.leaving && agent_is_act(a, &r.fact)))
}

/// Whether the user has no more requests, and the last thing they heard was a result.
fn content(s: &State) -> bool {
    !s.unread && !s.news && !s.due && s.wants.is_empty() && s.talk.last().is_some_and(|t| t.receipt)
}

/// There is no answer from the model. The agent says so, and nothing is changed until the user has been
/// understood. If the user had said yes, the engine has already gone ahead, and they don't have to say it again.
/// If the calls failed, what else the user said may still be missing. If the model declined, the user may not
/// have heard the result of the act. In these cases the model is called again.
fn excuse(a: &Agent, final_: bool, s: State) -> State {
    let first = s.unread;
    let s = State { unread: s.unread && s.agreed.is_none(), ..s };
    if final_ && first && s.agreed.is_some() {
        State { news: s.news || s.due, ..s }
    } else if s.agreed.is_some() && pending(a, &s) {
        s
    } else if s.agreed.is_some() && s.extra < 2 && final_ != content(&s) {
        State { news: true, extra: s.extra + 1, ..s }
    } else if content(&s) {
        s
    } else {
        let src = apologize(a, s);
        let s = State { news: false, ..src };
        if a.human && (4 <= s.lost || 4 <= declines(&s)) { hand_off("the model does not answer", s) } else { s }
    }
}

/// How long the engine waits before it calls the model again after two failed calls, once the user has
/// left.
pub const PAUSE: Time = 5000;

/// The model call failed. It's made once more, unless the model declined to answer. In that case the user's
/// last words aren't shown to it again. Once the user has left, they can't repeat what they said, so the model is
/// called again for as long as there is time.
fn on_lost(a: &Agent, now: Time, call: u64, declined: bool, s: State) -> State {
    match &s.thought {
        None => s,
        Some(t) => {
            if t.id != call {
                s
            } else {
                let final_ = declined && t.guess.is_none();
                let news = s.news;
                if t.mending && s.gone.is_none() {
                    let src = drop_thought(s);
                    State { news, ..src }
                } else {
                    let s = drop_thought(s.clone());
                    let s = State {
                        hidden: if !final_ {
                            s.hidden.clone()
                        } else {
                            s.hidden
                                .iter()
                                .copied()
                                .chain(
                                    s.talk
                                        .iter()
                                        .filter(|&x| x.who == Speaker::Person && s.latest <= x.id)
                                        .map(|x| x.id),
                                )
                                .collect::<List<_>>()
                        },
                        lost: if declined { s.lost } else { s.lost + 1 },
                        hints: if final_ { List::new() } else { s.hints.clone() },
                        ..s
                    };
                    if s.gone.is_some() {
                        State {
                            news: true,
                            unread: s.unread || t.vital && !final_,
                            quiet: if s.lost < 2 { None } else { Some(now + PAUSE) },
                            ..s
                        }
                    } else if !final_ && s.lost < 2 || s.person {
                        State { news: true, ..s }
                    } else {
                        excuse(a, final_, State { news, ..s })
                    }
                }
            }
        }
    }
}

/// The application has supplied another value for `f`, or taken it back. If one of the user's requests
/// depends on it, the model is called.
fn on_moved(a: &Agent, f: &Fact, same: bool, s: &State, next: State) -> State {
    if same || !s.wants.iter().any(|w| agent_leads(a, agent_depth(a), w, &f.name)) {
        next
    } else {
        State {
            news: true,
            lacked: s
                .lacked
                .iter()
                .cloned()
                .chain(lacking(a, s).into_iter().filter(|x| !prelude::includes(&s.lacked, x)))
                .collect::<List<_>>(),
            ..next
        }
    }
}

/// The application supplies the value of a `given` fact, or takes it back.
fn on_told(a: &Agent, now: Time, fact: &str, value: &Option<Value>, s: State) -> State {
    match agent_find(a, fact) {
        None => s,
        Some(f) => match (&f.how, value) {
            (How::Given, Some(v)) => {
                let same = look(&s.known, &f.name).and_then(|k| if k.value.data == v.data { Some(k) } else { None });
                on_moved(
                    a,
                    &f,
                    same.is_some(),
                    &s,
                    State {
                        known: learn(
                            &s.known,
                            &Known {
                                fact: f.name.clone(),
                                value: v.clone(),
                                trust: Trust::Verified,
                                inputs: List::new(),
                                since: now,
                                firm: false,
                                spent: false,
                                turn: same.as_ref().map(|k| k.turn).unwrap_or(s.next_id),
                            },
                        ),
                        ..s.clone()
                    },
                )
            }
            (How::Given, None) => on_moved(
                a,
                &f,
                look(&s.known, &f.name).is_none(),
                &s,
                State { known: forget(&s.known, std::slice::from_ref(&f.name)), ..s.clone() },
            ),
            (_, _) => s,
        },
    }
}

/// How long the engine works on the user's last words after they've left.
const LAST_WORDS: Time = 30000;

/// The user has left. Anything that was still on its way to them counts as not heard. If they were talking,
/// the host still reports what they had said so far.
fn depart(limit: Time, s: State) -> State {
    let s = State { gone: Some(limit), ..s };
    let s = if audible(&s) { withdraw(s) } else { s };
    State { news: s.news || s.unread && s.thought.is_none(), quiet: None, ..s }
}

/// Once the user has left, a model call is only useful for noting what they said, and there is a time limit
/// for that. The question whether they really want to leave is dropped.
fn wane(now: Time, s: State) -> State {
    match s.gone {
        None => s,
        Some(limit) => {
            if limit <= now {
                let src = abandon(s);
                State { over: true, ..src }
            } else {
                let s = State {
                    refused: s.refused.iter().filter(|&why| *why != *TOO_EARLY).cloned().collect::<List<_>>(),
                    ..s
                };
                if s.thought.as_ref().is_none_or(|t| t.vital && !(t.noted && t.notes.is_none())) {
                    s
                } else {
                    abandon(s)
                }
            }
        }
    }
}

fn absorb(a: &Agent, now: Time, e: &Event, s: State) -> State {
    match e {
        Event::Begin => utter(
            &Turn {
                id: 0,
                who: Speaker::Agent,
                text: agent_speaking(a.clone(), &s.known).opening,
                plain: Str::from(""),
                hearing: Hearing::Heard,
                own: false,
                line: None,
                inputs: List::new(),
                roots: List::new(),
                core: Str::from(""),
                receipt: false,
                seen: None,
            },
            calm(a, now, s),
        ),
        Event::Speaking => {
            let s = if s.gone.is_some() {
                s
            } else {
                let src = drop_guesses(drop_thought(s));
                State { person: true, owed: None, quiet: None, ..src }
            };
            if audible(&s) {
                State { out: s.out.iter().cloned().chain([Effect::Hush]).collect::<List<_>>(), ..s }
            } else {
                s
            }
        }
        Event::Maybe { text, plain } => {
            if s.gone.is_some() {
                s
            } else {
                on_maybe(a, now, text, plain, s)
            }
        }
        Event::Said { text, plain, seen } => on_said(a, now, text, plain, *seen, s),
        Event::Pressed { yes, turn } => on_pressed(a, now, *yes, *turn, s),
        Event::Heard { id } => on_heard(a, now, *id, s),
        Event::Cut { id, text } => on_cut(a, now, *id, text, s),
        Event::Spoke { call, text } => on_spoke(*call, text, s),
        Event::Read { call, reading } => on_read(a, now, *call, *reading, s),
        Event::Noted { call, notes } => on_noted(a, now, *call, notes, s),
        Event::Sensed { lookout: id, found } => on_sensed(a, now, *id, found, s),
        Event::Thought { call } => on_thought(a, now, *call, s),
        Event::Lost { call, declined } => on_lost(a, now, *call, *declined, s),
        Event::Ran { run: id, outcome } => on_ran(a, now, *id, outcome, s),
        Event::Told { fact, value } => on_told(a, now, fact, value, s),
        Event::Finish { text } => {
            let s = utter(
                &Turn {
                    id: 0,
                    who: Speaker::Agent,
                    text: text.clone(),
                    plain: Str::from(""),
                    hearing: Hearing::Heard,
                    own: false,
                    line: None,
                    inputs: List::new(),
                    roots: List::new(),
                    core: Str::from(""),
                    receipt: false,
                    seen: None,
                },
                abandon(s),
            );
            State { over: true, out: s.out.iter().cloned().chain([Effect::Leave]).collect::<List<_>>(), ..s }
        }
        Event::Gone { at_once } => {
            if *at_once {
                depart(now, s)
            } else if s.gone.is_none() {
                depart(now + LAST_WORDS, s)
            } else {
                s
            }
        }
        Event::Resumed => {
            let s = State { gone: s.gone.map(|_| now + LAST_WORDS), ..s };
            let v = drop_thought(s.clone());
            State {
                runs: v.runs.iter().map(|r| Run { since: now, ..r.clone() }).collect::<List<_>>(),
                lookouts: v.lookouts.iter().map(|w| Lookout { since: now, ..w.clone() }).collect::<List<_>>(),
                news: v.news || s.thought.is_some(),
                owed: None,
                quiet: None,
                ..v
            }
        }
        Event::Tick => s,
    }
}

/// Removes everything that has expired.
fn expire(a: &Agent, now: Time, s: State) -> State {
    State {
        known: s
            .known
            .iter()
            .filter(|&k| agent_find(a, &k.fact).and_then(|f| f.lasts).is_none_or(|d| now <= k.since + d))
            .cloned()
            .collect::<List<_>>(),
        ..s
    }
}

/// The time at which the engine stops waiting for this run.
pub fn run_due(r: &Run, a: &Agent) -> Time {
    r.since + agent_find(a, &r.fact).and_then(|f| fact_work(&f)).and_then(|w| w.limit).unwrap_or(a.pace.limit)
}

/// Stops waiting for anything that takes too long: application code, checks for `watch` facts, and the
/// model.
fn overdue(a: &Agent, now: Time, s: State) -> State {
    let late = s.runs.iter().filter(|&r| !r.late && run_due(r, a) <= now).cloned().collect::<List<_>>();
    let s = if late.is_empty() {
        s
    } else {
        State {
            runs: s
                .runs
                .iter()
                .map(|r| if run_due(r, a) <= now { Run { late: true, ..r.clone() } } else { r.clone() })
                .collect::<List<_>>(),
            failures: s
                .failures
                .iter()
                .cloned()
                .chain(late.iter().map(|r| run_failed(r, "it took too long", true)))
                .collect::<List<_>>(),
            receipts: s
                .receipts
                .iter()
                .cloned()
                .chain(late.iter().flat_map(|r| unsure(a, &s.known, r)))
                .collect::<List<_>>(),
            news: s.news || late.iter().any(|r| matters(a, &s, r)),
            unanswered: s.unanswered || late.iter().any(|r| expected(a, &s, r)),
            urged: s.urged && !late.iter().any(|r| expected(a, &s, r)),
            ..s
        }
    };
    let s = late.iter().filter(|&r| r.aside).fold(s, |s2, r| set_aside(a, r, "it took too long", s2));
    let slow = s.lookouts.iter().filter(|&w| !w.late && w.since + a.pace.watch <= now).cloned().collect::<List<_>>();
    let s = if slow.is_empty() {
        s
    } else {
        proceed(
            a,
            now,
            State {
                lookouts: s
                    .lookouts
                    .iter()
                    .map(
                        |w| if w.since + a.pace.watch <= now { Lookout { late: true, ..w.clone() } } else { w.clone() },
                    )
                    .collect::<List<_>>(),
                out: s.out.iter().cloned().chain(slow.iter().map(|w| Effect::Missed { id: w.id })).collect::<List<_>>(),
                ..s
            },
        )
    };
    match &s.thought {
        Some(t) => {
            if t.since + a.pace.limit <= now {
                on_lost(a, now, t.id, false, s.clone())
            } else {
                s
            }
        }
        None => s,
    }
}

/// Whether there are still results to come about what the user said, so that it's too early to answer.
pub fn coming(a: &Agent, s: &State) -> bool {
    pending(a, s) || s.runs.iter().any(|r| !r.late && run_about(r, a))
}

/// Breaks the silence with a `wait` line or a filler. That isn't an answer, so the user still gets one
/// later.
fn filler(a: &Agent, s: State) -> State {
    let s = State { owed: None, ..s };
    let untold = s
        .runs
        .iter()
        .find(|&r| {
            !r.told
                && !r.late
                && !r.aside
                && awaited(a, &s, &r.fact)
                && !fill(
                    &agent_spoken(a, &s.known),
                    &agent_find(&agent_speaking(a.clone(), &s.known), &r.fact)
                        .and_then(|f| fact_work(&f))
                        .map(|w| w.wait)
                        .unwrap_or_default(),
                    &r.inputs,
                )
                .is_empty()
        })
        .cloned();
    let next = match untold {
        Some(r) => tell_wait(a, &r, s.clone()),
        None => {
            let fillers = agent_speaking(a.clone(), &s.known).fillers;
            let text =
                fillers.get(prelude::modulo(s.filled, fillers.len() as u64) as usize).cloned().unwrap_or_default();
            let src = utter(
                &Turn {
                    id: 0,
                    who: Speaker::Agent,
                    text,
                    plain: Str::from(""),
                    hearing: Hearing::Heard,
                    own: false,
                    line: None,
                    inputs: List::new(),
                    roots: List::new(),
                    core: Str::from(""),
                    receipt: false,
                    seen: None,
                },
                s.clone(),
            );
            State { fillers: s.fillers + 1, filled: s.filled + 1, ..src }
        }
    };
    State { unanswered: s.unanswered, ..next }
}

/// Nobody has said anything for a while, so the model checks in, or says goodbye.
fn nudge(a: &Agent, now: Time, s: State) -> State {
    think(
        a,
        now,
        &None,
        "",
        State { quiet: None, nudged: s.nudged + 1, lull: true, leaving: a.pace.nudges <= s.nudged, ..s },
    )
}

/// Whether the user is waiting for an answer. They aren't if they asked for a moment or if it's their turn to
/// answer.
pub fn owing(a: &Agent, s: &State) -> bool {
    s.unanswered && !s.patient && !awaiting(a, s) && !their_turn(a, s)
}

/// Nobody is talking, and there's nothing to do. If the user is still waiting for an answer, the agent says
/// its `fallback` and doesn't hang up yet, because the user may want to continue. If it has no `fallback`,
/// there's no reason to wait.
///
/// When the agent hangs up, something that the user said may still not have been checked for `watch` facts, because
/// the checks have failed so far. Then the conversation isn't over yet. The host reports `gone`, and there's some
/// time left to check it.
fn idle(a: &Agent, now: Time, s: State) -> State {
    if owing(a, &s) && !unheard(&s) && !agent_speaking(a.clone(), &s.known).fallback.is_empty() {
        let src = apologize(a, s);
        State { leaving: false, ..src }
    } else if s.leaving {
        State {
            over: s.lookouts.is_empty(),
            out: s.out.iter().cloned().chain([Effect::Leave]).collect::<List<_>>(),
            ..s
        }
    } else if a.pace.quiet == 0 {
        s
    } else {
        match s.quiet {
            None => {
                let slow = s.patient || missing(a, &s).into_iter().any(|x| agent_find(a, &x).is_some_and(|f| f.slow));
                State { quiet: Some(now + (if slow { 4 * a.pace.quiet } else { a.pace.quiet })), ..s }
            }
            Some(due) => {
                if due <= now {
                    nudge(a, now, s)
                } else {
                    s
                }
            }
        }
    }
}

/// Checks how long it has been silent. While it's the user's turn to say yes or no, the agent doesn't have to
/// say anything, even if the model call isn't over yet.
fn watch(a: &Agent, now: Time, s: State) -> State {
    if s.person
        || audible(&s)
        || s.thought.is_some() && asking(a, &s) && settled(&s)
        || s.thought.as_ref().is_some_and(|t| t.mending)
    {
        s
    } else if s.thought.is_some() || !asking(a, &s) && (pending(a, &s) || s.unanswered && coming(a, &s)) {
        match s.owed {
            None => State { owed: Some(now + a.pace.again * 1.max(s.fillers)), ..s },
            Some(due) => {
                if due <= now {
                    filler(a, s)
                } else {
                    s
                }
            }
        }
    } else {
        idle(a, now, State { owed: None, ..s })
    }
}

/// The next time at which something has to happen. Times that have already passed are left out: they've been
/// dealt with, or are waiting for something else.
fn alarm(a: &Agent, now: Time, s: &State) -> Option<Time> {
    s.owed
        .into_iter()
        .chain(s.quiet)
        .chain(s.gone)
        .chain(s.runs.iter().filter(|&r| !r.late).map(|r| run_due(r, a)))
        .chain(s.lookouts.iter().filter(|&w| !w.late).map(|w| w.since + a.pace.watch))
        .chain(s.thought.as_ref().into_iter().map(|t| t.since + a.pace.limit))
        .filter(|&t| now < t)
        .fold(None, |soonest, t| Some(t.min(soonest.unwrap_or(t))))
}

/// Whether it's time to call the model. It isn't called while lookups are still running, unless the user has
/// said something in the meantime. The number of calls is limited, because every note can lead to more news.
fn curious(a: &Agent, s: &State) -> bool {
    s.news
        && s.thought.is_none()
        && !s.person
        && (s.calls < 8 || !arrived(a, s).is_empty())
        && (s.unread || !awaiting(a, s) && !coming(a, s))
}

/// Whether the user is waiting for an answer and none is coming: the model has said nothing, and the engine
/// has nothing to say or do either.
fn forgotten(a: &Agent, s: &State) -> bool {
    owing(a, s) && !s.urged && !s.news && s.thought.is_none() && !s.person && !audible(s) && !coming(a, s)
}

/// The user has left. The model is called for anything that it hasn't noted yet. The conversation is over as
/// soon as there's nothing left to do about what the user said.
fn wind_up(a: &Agent, now: Time, s: State) -> State {
    let s = State { owed: None, ..s };
    let running = s.runs.iter().any(|r| !r.aside && (!r.late || agent_is_act(a, &r.fact)));
    let asks = s.news && s.thought.is_none() && s.calls < 8 && untaken(a, &s);
    if s.person {
        s
    } else if asks && (s.unread || !running) && s.quiet.is_none_or(|t| t <= now) {
        think(a, now, &None, "", State { quiet: None, ..s })
    } else if asks || running || s.thought.is_some() || !s.lookouts.is_empty() {
        s
    } else {
        State { over: true, ..s }
    }
}

/// What to do next while the user is still there.
fn attend(a: &Agent, now: Time, s: State) -> State {
    let s = if balked(a, &s) { State { unanswered: true, ..s } } else { s };
    let s = if forgotten(a, &s) { State { news: true, urged: true, ..s } } else { s };
    let s = if curious(a, &s) { think(a, now, &None, "", s) } else { s };
    watch(a, now, s)
}

fn rest(a: &Agent, now: Time, s: State) -> State {
    let s = if s.gone.is_some() { wind_up(a, now, s) } else { attend(a, now, s) };
    if s.over {
        s
    } else {
        alarm(a, now, &s)
            .map(|t| State {
                out: s.out.iter().cloned().chain([Effect::Wake { time: t }]).collect::<List<_>>(),
                ..s.clone()
            })
            .unwrap_or_else(|| s.clone())
    }
}

pub fn step(a: &Agent, now: Time, e: &Event, s: State) -> State {
    let s = State { out: List::new(), ..s };
    if s.over {
        match e {
            Event::Ran { run: id, outcome } => on_ran(a, now, *id, outcome, s),
            _ => s,
        }
    } else {
        let s = wane(now, overdue(a, now, absorb(a, now, e, expire(a, now, s))));
        if s.over {
            s
        } else {
            let s = give_up(a, s);
            rest(
                a,
                now,
                drive(a, now, 3 * a.facts.len() as u64 + s.receipts.len() as u64 + s.wants.len() as u64 + 4, s),
            )
        }
    }
}
