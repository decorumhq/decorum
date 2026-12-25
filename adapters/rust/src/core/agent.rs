// Generated from core/ by `lake exe render`. Don't edit it.

//! # What an agent is
//!
//! An agent is a list of facts. Each fact says how the engine gets its value and what it `needs` first. There is
//! nothing else to configure about the flow of a conversation: the engine starts from what the user wants and
//! works backwards through the needs to find the next step, the way `make` works backwards from a target.

use super::*;
use crate::prelude::{self};
use crate::prelude::{List, Str};

/// A time or a duration in milliseconds. The core has no clock: the host passes the current time with every
/// event.
pub type Time = u64;

/// The text of a value in one of the agent's other languages.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Rendering {
    /// The `data` of the language, as in `Tongue`.
    pub language: Str,
    pub text: Str,
}

/// The text for the language `tongue`. `None` stands for the agent's first language. If there is no text for
/// `tongue`, this returns the one in the first language.
fn rendering_pick(tongue: &Option<Str>, text: &str, also: &[Rendering]) -> Str {
    tongue
        .as_ref()
        .and_then(|l| also.iter().find(|&r| r.language == *l).cloned())
        .map(|r| r.text)
        .unwrap_or_else(|| Str::from(text))
}

/// An item of a list that the user can choose from. All items of a list have different texts.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Item {
    /// The value that application code receives, as JSON text. The core only compares it for equality and never
    /// parses it.
    pub data: Str,
    /// The text that is said to the user and shown to the model.
    pub text: Str,
    /// The number in ten-thousandths, if the value is one. This makes `atMost` and `atLeast` exact.
    pub number: Option<i64>,
    /// The text in the agent's other languages, where it differs.
    pub also: List<Rendering>,
}

impl Item {
    /// The other fields get the defaults of the core.
    pub fn new(data: impl Into<Str>, text: impl Into<Str>) -> Self {
        Item { data: data.into(), text: text.into(), number: None, also: List::new() }
    }
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Value {
    /// The value that application code receives, as JSON text. The core only compares it for equality and never
    /// parses it.
    pub data: Str,
    /// The text that is said to the user and shown to the model.
    pub text: Str,
    /// The number in ten-thousandths, if the value is one. This makes `atMost` and `atLeast` exact.
    pub number: Option<i64>,
    /// The items to choose from, if the value is a list for a `pick`.
    pub items: List<Item>,
    /// A remark for the model, such as "there are more on other days". The engine never says it.
    pub note: Str,
    /// The text in the agent's other languages, where it differs.
    pub also: List<Rendering>,
}

impl Value {
    /// The other fields get the defaults of the core.
    pub fn new(data: impl Into<Str>, text: impl Into<Str>) -> Self {
        Value {
            data: data.into(),
            text: text.into(),
            number: None,
            items: List::new(),
            note: Str::from(""),
            also: List::new(),
        }
    }
}

pub fn item_text_in(i: &Item, tongue: &Option<Str>) -> Str {
    rendering_pick(tongue, &i.text, &i.also)
}

pub fn value_text_in(v: &Value, tongue: &Option<Str>) -> Str {
    rendering_pick(tongue, &v.text, &v.also)
}

/// Whether `text` is the text of this value in any of the languages.
pub(super) fn value_reads(v: &Value, text: &str) -> bool {
    v.text == *text || v.also.iter().any(|r| r.text == *text)
}

/// The value of a fact that the user has left out. Application code gets `null`, and lines contain `text`.
pub fn value_nothing(text: &str) -> Value {
    Value {
        data: Str::from("null"),
        text: Str::from(text),
        number: None,
        items: List::new(),
        note: Str::from(""),
        also: List::new(),
    }
}

pub fn value_is_nothing(v: &Value) -> bool {
    v.data == *"null"
}

/// The value of a `watch` fact as long as nothing has been found.
pub(super) fn value_unseen() -> Value {
    Value {
        data: Str::from("false"),
        text: Str::from("no"),
        number: None,
        items: List::new(),
        note: Str::from(""),
        also: List::new(),
    }
}

pub(super) fn item_value(i: &Item) -> Value {
    Value {
        data: i.data.clone(),
        text: i.text.clone(),
        number: i.number,
        items: List::new(),
        note: Str::from(""),
        also: i.also.clone(),
    }
}

/// How far a value can be trusted. Nothing the model does can make a value `Trust::Verified`.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash)]
pub enum Trust {
    /// The model concluded it.
    Assumed,
    /// The user said it, and the quote was found in their words. A yes in words also counts as `Trust::Heard`, and so
    /// does an answer that the user leaves out.
    Heard,
    /// It came from application code or from a button, or the user has heard the line.
    Verified,
}

pub fn trust_covers(got: Trust, need: Trust) -> bool {
    match (got, need) {
        (Trust::Verified, _) => true,
        (Trust::Heard, Trust::Verified) => false,
        (Trust::Heard, _) | (Trust::Assumed, Trust::Assumed) => true,
        (Trust::Assumed, _) => false,
    }
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub enum Test {
    /// The fact is known and isn't `false`, so a check that returns `false` doesn't meet the need.
    Holds,
    /// The fact is known, even if it's `false`.
    Known,
    Is {
        data: Str,
    },
    IsNot {
        data: Str,
    },
    AtMost {
        limit: i64,
    },
    AtLeast {
        limit: i64,
    },
}

pub fn test_passes(t: &Test, v: &Value) -> bool {
    match t {
        Test::Holds => v.data != *"false",
        Test::Known => true,
        Test::Is { data } => v.data == *data,
        Test::IsNot { data } => v.data != *data,
        Test::AtMost { limit } => v.number.is_some_and(|n| n <= *limit),
        Test::AtLeast { limit } => v.number.is_some_and(|n| *limit <= n),
    }
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Need {
    pub fact: Str,
    pub trust: Trust,
    pub test: Test,
}

impl Need {
    /// The other fields get the defaults of the core.
    pub fn new(fact: impl Into<Str>) -> Self {
        Need { fact: fact.into(), trust: Trust::Heard, test: Test::Holds }
    }
}

/// One way to meet a group of needs: all needs in the list have to be met.
pub type Way = List<Need>;

#[derive(Clone, Debug, PartialEq, Eq)]
pub enum Piece {
    Words {
        text: Str,
    },
    /// The texts of these facts, filled in when the line is said. There is more than one fact only if the
    /// placeholder stands for an `either`. In that case the facts that aren't known are skipped.
    Value {
        facts: List<Str>,
    },
}

/// A text that the engine says itself, word for word.
pub type Line = List<Piece>;

/// A lookup or an act: how the application code for it is run, and what is said about it.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Work {
    /// Whether this is an act, which changes something, or a lookup, which only finds something out.
    pub act: bool,
    /// Said when the user has to wait for it.
    pub wait: Line,
    /// Said when it's done. Only acts have this line.
    pub done: Line,
    /// Said when it failed with an error or a timeout, so it's unclear whether it was done. Only acts have this
    /// line.
    pub unsure: Line,
    /// After this many failed attempts it isn't started again in this conversation. If this is `None`, only
    /// errors and timeouts count, and the limit is three.
    pub tries: Option<u64>,
    /// The facts that are out of date once this is done. If this is `None`, these are all lookups that aren't
    /// secret.
    pub changes: Option<List<Str>>,
    /// How long it may take before the engine continues without it. If this is `None`, `Pace.limit` applies.
    pub limit: Option<Time>,
    /// The user leaves the conversation when this runs, for example because a call is transferred.
    pub away: bool,
    /// Whether the model may ask for this lookup with other values than the user's, to answer a what-if.
    pub what_if: bool,
}

impl Default for Work {
    fn default() -> Self {
        Work {
            act: false,
            wait: List::new(),
            done: List::new(),
            unsure: List::new(),
            tries: None,
            changes: None,
            limit: None,
            away: false,
            what_if: true,
        }
    }
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub enum How {
    /// The user says it, and the model can quote the words.
    Ask,
    /// The model works it out, for example a search query.
    Infer,
    /// The user picks one of the items in the value of the fact `list`.
    Pick { list: Str },
    /// Application code looks it up or does it.
    Run { work: Work },
    /// The agent says `line`. The fact is known once the user has heard all of it.
    Say { line: Line },
    /// The agent asks `line`, and the fact is known once the user has said yes. A yes is used up by the act it
    /// starts, and it no longer counts once the user says something else. With `button`, a yes in words is not
    /// enough.
    Confirm { line: Line, button: bool },
    /// Reference text. The model only sees it while the needs are met.
    Know { text: Str },
    /// The application supplies it, for example the signed-in customer.
    Given,
    /// A separate model call looks for it in everything the user says, while the main model prepares the
    /// answer.
    Watch,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Fact {
    pub name: Str,
    /// A short description of the fact, for the model.
    pub about: Str,
    pub how: How,
    /// Every group has to be met. A group is met when all needs in at least one of its ways are met.
    pub needs: List<List<Way>>,
    /// How long the value counts after it was learned. If this is `None`, it doesn't expire.
    pub lasts: Option<Time>,
    /// Never show the value to the model and never say it. The model is only told that the fact is known.
    pub secret: bool,
    /// For a `given` fact: the user chooses the value in the application, like the bike they have open. A new
    /// value then means that they want something else, so an act that was done for the old value doesn't count as
    /// done for the new one.
    pub chosen: bool,
    /// Set if the user can leave this out. Lines then contain this text in its place, and application code gets
    /// `null`.
    pub optional: Option<Str>,
    /// The model doesn't ask for this fact and only notes it if the user mentions it.
    pub unasked: bool,
    /// The user needs some time for this, for example to find a code in an email. While it's missing, the
    /// engine waits four times as long before it checks in.
    pub slow: bool,
}

impl Fact {
    /// The other fields get the defaults of the core.
    pub fn new(name: impl Into<Str>, about: impl Into<Str>, how: How) -> Self {
        Fact {
            name: name.into(),
            about: about.into(),
            how,
            needs: List::new(),
            lasts: None,
            secret: false,
            chosen: false,
            optional: None,
            unasked: false,
            slow: false,
        }
    }
}

/// Time limits in milliseconds. The defaults are meant for a phone call. For a chat, where a pause means
/// nothing, the host sets a longer `first` and sets `quiet` to 0.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Pace {
    /// The longest silence before the first word of a reply.
    pub first: Time,
    /// The longest silence after that, while the user is still waiting. It gets longer with each filler.
    pub again: Time,
    /// How long application code or the model may take before the engine continues without it.
    pub limit: Time,
    /// How long the user can be silent before the agent checks in. With 0 it never does.
    pub quiet: Time,
    /// How many times the agent checks in before it says goodbye. The model finds the words.
    pub nudges: u64,
    /// How long a reply waits for the check of the `watch` facts.
    pub watch: Time,
}

impl Default for Pace {
    fn default() -> Self {
        Pace { first: 800, again: 6000, limit: 15000, quiet: 9000, nudges: 2, watch: 1500 }
    }
}

/// The lines of one fact in another language. A line that is empty here is said in the first language.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Wording {
    pub fact: Str,
    /// The line of a `say` or a `confirm`.
    pub line: Line,
    pub wait: Line,
    pub done: Line,
    pub unsure: Line,
    /// The text to use when the user leaves the fact out, as in `Fact.optional`.
    pub blank: Option<Str>,
}

impl Wording {
    /// The other fields get the defaults of the core.
    pub fn new(fact: impl Into<Str>) -> Self {
        Wording {
            fact: fact.into(),
            line: List::new(),
            wait: List::new(),
            done: List::new(),
            unsure: List::new(),
            blank: None,
        }
    }
}

/// Everything the engine says itself, in another language.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Tongue {
    /// The `data` that the fact `Agent.language` has when the user speaks this language.
    pub language: Str,
    pub opening: Str,
    pub fillers: List<Str>,
    pub fallback: Str,
    pub lines: List<Wording>,
}

impl Tongue {
    /// The other fields get the defaults of the core.
    pub fn new(language: impl Into<Str>) -> Self {
        Tongue {
            language: language.into(),
            opening: Str::from(""),
            fillers: List::new(),
            fallback: Str::from(""),
            lines: List::new(),
        }
    }
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Agent {
    /// Who the agent is, in the second person: "You are the AI receptionist at …".
    pub role: Str,
    /// The first thing the agent says.
    pub opening: Str,
    pub facts: List<Fact>,
    /// The facts that the user can ask for.
    pub can: List<Str>,
    /// Facts that the engine takes care of without being asked, such as a legal notice, or a lookup that should
    /// run as soon as it can.
    pub always: List<Str>,
    /// Instructions for the model. It follows them most of the time. If something has to be enforced, make it a
    /// need.
    pub guidance: List<Str>,
    /// Whether the host can hand the conversation over to a person.
    pub human: bool,
    /// Leave the built-in instructions on how to talk out of the prompt.
    pub bare: bool,
    pub pace: Pace,
    /// Said when the silence gets too long and the model hasn't said anything yet. They take turns. They should
    /// be true no matter what comes next, like "One moment."
    pub fillers: List<Str>,
    /// Said when there is no answer from the model, like "Sorry, could you say that again?"
    pub fallback: Str,
    /// The fact that says which language the user speaks.
    pub language: Option<Str>,
    /// The agent's other languages. Everything above is written in the first one.
    pub tongues: List<Tongue>,
}

impl Agent {
    /// The other fields get the defaults of the core.
    pub fn new(role: impl Into<Str>, facts: impl Into<List<Fact>>) -> Self {
        Agent {
            role: role.into(),
            opening: Str::from(""),
            facts: facts.into(),
            can: List::new(),
            always: List::new(),
            guidance: List::new(),
            human: false,
            bare: false,
            pace: Pace { first: 800, again: 6000, limit: 15000, quiet: 9000, nudges: 2, watch: 1500 },
            fillers: List::new(),
            fallback: Str::from(""),
            language: None,
            tongues: List::new(),
        }
    }
}

fn line_or(line: &[Piece], other: &[Piece]) -> Line {
    if line.is_empty() { List::from(other) } else { List::from(line) }
}

fn how_reworded(how: How, w: &Wording) -> How {
    match how {
        How::Run { work } => How::Run {
            work: Work {
                wait: line_or(&w.wait, &work.wait),
                done: line_or(&w.done, &work.done),
                unsure: line_or(&w.unsure, &work.unsure),
                ..work
            },
        },
        How::Say { line } => How::Say { line: line_or(&w.line, &line) },
        How::Confirm { line, button } => How::Confirm { line: line_or(&w.line, &line), button },
        _ => how,
    }
}

fn fact_reworded(f: Fact, w: &Wording) -> Fact {
    Fact {
        how: how_reworded(f.how.clone(), w),
        optional: f.optional.as_ref().map(|text| w.blank.as_ref().cloned().unwrap_or_else(|| text.clone())),
        ..f
    }
}

/// The same agent with its lines in another language. Everything else stays the same.
pub(super) fn agent_in_tongue(a: Agent, t: &Tongue) -> Agent {
    Agent {
        opening: if t.opening.is_empty() { a.opening.clone() } else { t.opening.clone() },
        facts: a
            .facts
            .iter()
            .map(|f| {
                t.lines
                    .iter()
                    .find(|&w| w.fact == f.name)
                    .map(|w| fact_reworded(f.clone(), w))
                    .unwrap_or_else(|| f.clone())
            })
            .collect::<List<_>>(),
        fillers: if t.fillers.is_empty() { a.fillers.clone() } else { t.fillers.clone() },
        fallback: if t.fallback.is_empty() { a.fallback.clone() } else { t.fallback.clone() },
        ..a
    }
}

pub fn agent_find(a: &Agent, name: &str) -> Option<Fact> {
    a.facts.iter().find(|&f| f.name == *name).cloned()
}

/// Everything the fact needs, including the list that a `pick` chooses from.
pub fn fact_all_needs(f: &Fact) -> List<List<Way>> {
    match &f.how {
        How::Pick { list } => {
            [List::from([List::from([Need { fact: list.clone(), trust: Trust::Heard, test: Test::Holds }])])]
                .into_iter()
                .chain(f.needs.iter().cloned())
                .collect::<List<_>>()
        }
        _ => f.needs.clone(),
    }
}

/// The names of all facts in its needs, including those in alternatives that aren't used.
pub fn fact_needed(f: &Fact) -> List<Str> {
    fact_all_needs(f)
        .into_iter()
        .flat_map(|group| {
            group.iter().flat_map(|way| way.iter().map(|n| n.fact.clone()).collect::<List<_>>()).collect::<List<_>>()
        })
        .collect::<List<_>>()
}

/// The list that a `pick` chooses from.
pub(super) fn fact_list(f: &Fact) -> Option<Str> {
    match &f.how {
        How::Pick { list } => Some(list.clone()),
        _ => None,
    }
}

pub(super) fn fact_picks_from(f: &Fact, fact: &str) -> bool {
    match &f.how {
        How::Pick { list } => *list == *fact,
        _ => false,
    }
}

/// The settings of a lookup or an act, or `None` for any other kind of fact.
pub fn fact_work(f: &Fact) -> Option<Work> {
    match &f.how {
        How::Run { work } => Some(work.clone()),
        _ => None,
    }
}

/// Whether this is an act.
pub fn fact_acts(f: &Fact) -> bool {
    match &f.how {
        How::Run { work } => work.act,
        _ => false,
    }
}

pub fn fact_away(f: &Fact) -> bool {
    match &f.how {
        How::Run { work: w } => w.away,
        _ => false,
    }
}

/// Whether this is a question that needs a yes.
pub fn fact_confirms(f: &Fact) -> bool {
    matches!(&f.how, How::Confirm { .. })
}

/// Whether this is a question that only a button can answer.
pub fn fact_button(f: &Fact) -> bool {
    match &f.how {
        How::Confirm { button, .. } => *button,
        _ => false,
    }
}

/// Whether the user or the model can give another value for this.
pub fn fact_open(f: &Fact) -> bool {
    matches!(&f.how, How::Ask | How::Infer | How::Pick { .. })
}

/// The value that is stored when the user leaves this out, or `None` if they can't. A `pick` can't be left
/// out. If the user should be able to skip it, put an item like "no preference" on the list.
pub(super) fn fact_blank(f: &Fact) -> Option<Value> {
    match &f.how {
        How::Ask | How::Infer => f.optional.as_ref().map(|text| value_nothing(text)),
        _ => None,
    }
}

/// `fact_blank` with its text in every language.
pub(super) fn agent_blank(a: &Agent, f: &Fact) -> Option<Value> {
    fact_blank(f).map(|v| Value {
        also: a
            .tongues
            .iter()
            .filter_map(|t| {
                t.lines
                    .iter()
                    .find(|&w| w.fact == f.name)
                    .and_then(|w| w.blank.clone())
                    .map(|text| Rendering { language: t.language.clone(), text })
            })
            .collect::<List<_>>(),
        ..v
    })
}

/// Whether the model works this out. Its result can be different each time, even if the user hasn't changed
/// their mind.
pub(super) fn fact_guessed(f: &Fact) -> bool {
    matches!(&f.how, How::Infer)
}

/// Whether only the application can supply this.
pub(super) fn fact_supplied(f: &Fact) -> bool {
    matches!(&f.how, How::Given)
}

/// Whether this is a `watch` fact.
pub fn fact_watched(f: &Fact) -> bool {
    matches!(&f.how, How::Watch)
}

/// Whether this can change without the user wanting something else, like a balance after a payment.
pub(super) fn fact_drifts(f: &Fact) -> bool {
    fact_supplied(f) && !f.chosen
}

pub fn agent_is_act(a: &Agent, fact: &str) -> bool {
    agent_find(a, fact).is_some_and(|f| fact_acts(&f))
}

pub fn agent_is_away(a: &Agent, fact: &str) -> bool {
    agent_find(a, fact).is_some_and(|f| fact_away(&f))
}

pub fn agent_is_confirm(a: &Agent, fact: &str) -> bool {
    agent_find(a, fact).is_some_and(|f| fact_confirms(&f))
}

pub(super) fn agent_is_open(a: &Agent, fact: &str) -> bool {
    agent_find(a, fact).is_some_and(|f| fact_open(&f))
}

/// Whether the user picks this from a list.
fn fact_is_pick(f: &Fact) -> bool {
    matches!(&f.how, How::Pick { .. })
}

pub(super) fn agent_is_pick(a: &Agent, fact: &str) -> bool {
    agent_find(a, fact).is_some_and(|f| fact_is_pick(&f))
}

/// The facts the user can change that the list for this `pick` depends on. If one of them changes, there will
/// be other choices.
pub(super) fn agent_sways(a: &Agent, pick: &str) -> List<Str> {
    let list = agent_find(a, pick).and_then(|f| fact_list(&f)).and_then(|name| agent_find(a, &name));
    list.as_ref().map(fact_needed).unwrap_or_default().into_iter().fold(List::new(), |all, fact| {
        if agent_is_open(a, &fact) && !prelude::includes(&all, &fact) {
            all.iter().cloned().chain([fact.clone()]).collect::<List<_>>()
        } else {
            all
        }
    })
}

pub fn agent_wants_button(a: &Agent, fact: &str) -> bool {
    agent_find(a, fact).is_some_and(|f| fact_button(&f))
}

/// Whether `name` is `fact`, or needs it directly or through other facts. `fuel` limits the depth.
pub(super) fn agent_leads(a: &Agent, fuel: u64, name: &str, fact: &str) -> bool {
    prelude::includes(&agent_below(a, fuel, List::new(), List::from([Str::from(name)])), fact)
}

/// The names of the facts that this one needs directly.
pub(super) fn agent_needed_by(a: &Agent, name: &str) -> List<Str> {
    agent_find(a, name).map(|f| fact_needed(&f)).unwrap_or_default()
}

/// `names` and everything that they need, down to `fuel` levels. `seen` has the levels above.
pub(super) fn agent_below(a: &Agent, mut n: u64, mut seen: List<Str>, mut names: List<Str>) -> List<Str> {
    loop {
        match n {
            0 => {
                return seen;
            }
            fuel @ 1.. => {
                let fuel = fuel - 1;
                if names.is_empty() {
                    return seen;
                } else {
                    let seen2 = seen.iter().chain(names.iter()).cloned().collect::<List<_>>();
                    (n, seen, names) = (
                        fuel,
                        seen2.clone(),
                        unseen(&seen2, &names.iter().flat_map(|n2| agent_needed_by(a, n2)).collect::<List<_>>()),
                    );
                }
            }
        }
    }
}

/// A depth that is enough to reach every fact, because `needs` has no cycles.
pub(super) fn agent_depth(a: &Agent) -> u64 {
    a.facts.len() as u64 + 1
}

/// What each fact needs. Needs that don't exist are left out.
pub(super) fn agent_web(a: &Agent) -> List<Links> {
    a.facts
        .iter()
        .map(|f| Links {
            name: f.name.clone(),
            needs: agent_needed_by(a, &f.name).into_iter().filter(|n| agent_find(a, n).is_some()).collect::<List<_>>(),
        })
        .collect::<List<_>>()
}

/// Whether `name` is `fact`, or `fact` is in the list that `found` has for `name`.
pub(super) fn lists(found: &[(Str, List<Str>)], name: &str, fact: &str) -> bool {
    *name == *fact
        || prelude::includes(&found.iter().find(|&x| x.0 == *name).map(|x| x.1.clone()).unwrap_or_default(), fact)
}

/// Finds out for every name which of `facts` it leads to. That's faster than calling `agent_leads` for each of them.
pub(super) fn agent_reach(a: &Agent, facts: &[Str]) -> List<(Str, List<Str>)> {
    let order = web_order(&agent_web(a));
    if order.left.is_empty() {
        order.names.iter().fold(List::new(), |found, name| {
            let needs = agent_needed_by(a, name);
            [(
                name.clone(),
                facts.iter().filter(|&fact| needs.iter().any(|n| lists(&found, n, fact))).cloned().collect::<List<_>>(),
            )]
            .into_iter()
            .chain(found.iter().cloned())
            .collect::<List<_>>()
        })
    } else {
        a.facts
            .iter()
            .map(|f| {
                (
                    f.name.clone(),
                    facts
                        .iter()
                        .filter(|&fact| agent_leads(a, agent_depth(a), &f.name, fact))
                        .cloned()
                        .collect::<List<_>>(),
                )
            })
            .collect::<List<_>>()
    }
}

/// Everything in `always` that depends on a `watch` fact.
pub(super) fn agent_alerts(a: &Agent) -> List<Str> {
    a.always
        .iter()
        .filter(|&w| a.facts.iter().any(|f| fact_watched(f) && agent_leads(a, agent_depth(a), w, &f.name)))
        .cloned()
        .collect::<List<_>>()
}

/// The names of all lookups that aren't secret. These are out of date after an act, unless it lists its own
/// `changes`.
fn agent_visible(a: &Agent) -> List<Str> {
    a.facts
        .iter()
        .filter(|&f| fact_work(f).is_some() && !fact_acts(f) && !f.secret)
        .map(|f| f.name.clone())
        .collect::<List<_>>()
}

/// The facts that are out of date once this is done.
pub(super) fn work_outdates(w: &Work, a: &Agent) -> List<Str> {
    w.changes.as_ref().cloned().unwrap_or_else(|| agent_visible(a))
}

/// Whether this matters to the user: they can ask for it, it's in `always` and isn't an act, or it's
/// reference text that needs something.
fn fact_shows(f: &Fact, a: &Agent) -> bool {
    match &f.how {
        How::Know { .. } => !f.needs.is_empty(),
        _ => prelude::includes(&a.can, &f.name) || prelude::includes(&a.always, &f.name) && !fact_acts(f),
    }
}

/// Whether `fact` is only used by acts in `always`, which run in the background.
pub(super) fn agent_quiet(a: &Agent, fact: &str) -> bool {
    a.always.iter().any(|w| agent_is_act(a, w) && agent_leads(a, agent_depth(a), w, fact))
        && !a.facts.iter().any(|f| fact_shows(f, a) && agent_leads(a, agent_depth(a), &f.name, fact))
}

/// Whether the fact is secret. An unknown fact counts as secret, to be safe.
pub fn agent_is_secret(a: &Agent, fact: &str) -> bool {
    agent_find(a, fact).is_none_or(|f| f.secret)
}
