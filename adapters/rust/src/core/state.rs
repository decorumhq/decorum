// Generated from core/ by `lake exe render`. Don't edit it.

//! # What the engine remembers
//!
//! The state is a plain value. Together with the agent it determines everything the engine does next, so a
//! conversation can be stored, resumed, replayed and tested without a model or a microphone.

use super::*;
use crate::prelude::{self};
use crate::prelude::{List, Str};

/// A value that something else was made from.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Input {
    pub fact: Str,
    pub value: Value,
    pub trust: Trust,
}

/// An entry in the notebook: the value of a fact and everything it was made from. It only counts while all of
/// its inputs still count and have the same values; see `look`.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Known {
    pub fact: Str,
    pub value: Value,
    pub trust: Trust,
    pub inputs: List<Input>,
    pub since: Time,
    /// Whether this is a finished act. Its `inputs` are what the user gave for it. It stays done when one of
    /// them is forgotten, but it no longer counts when one of them gets another value.
    pub firm: bool,
    /// Whether this no longer counts: an act or a "no" has made it out of date, or the user has left it out
    /// since, or has named another value that couldn't be noted yet.
    pub spent: bool,
    /// What the user says from this turn on was said after this was noted, so it can correct this value. For
    /// something that was looked up or supplied, `turn` tells whether the value is new since the model last
    /// spoke.
    pub turn: u64,
}

impl Known {
    /// The other fields get the defaults of the core.
    pub fn new(fact: impl Into<Str>, value: Value, trust: Trust, since: Time) -> Self {
        Known { fact: fact.into(), value, trust, inputs: List::new(), since, firm: false, spent: false, turn: 0 }
    }
}

/// Application code that has been started and hasn't returned yet.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Run {
    pub id: u64,
    pub fact: Str,
    pub inputs: List<Input>,
    /// What the user, the application and the model gave for it, traced back through any lookups in between.
    pub roots: List<Input>,
    pub since: Time,
    /// Whether the user has been told to wait for this.
    pub told: bool,
    /// Whether it took too long. The engine no longer waits for it, but a late result still counts.
    pub late: bool,
    /// Whether this is a what-if. Its result is told to the model and doesn't change anything that is known.
    pub aside: bool,
    /// Whether the user asked for it once more while it was running.
    pub again: bool,
    /// Whether the user asked for something else while it was running. New values are then taken to be for that
    /// other request.
    pub past: bool,
}

impl Run {
    /// The other fields get the defaults of the core.
    pub fn new(id: u64, fact: impl Into<Str>, inputs: impl Into<List<Input>>, since: Time) -> Self {
        Run {
            id,
            fact: fact.into(),
            inputs: inputs.into(),
            roots: List::new(),
            since,
            told: false,
            late: false,
            aside: false,
            again: false,
            past: false,
        }
    }
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Failure {
    /// The id of the run that failed.
    pub id: u64,
    pub fact: Str,
    pub inputs: List<Input>,
    pub roots: List<Input>,
    pub reason: Str,
    /// Whether this was an error or a timeout, as opposed to a "no". For an act this means that it's unclear
    /// whether it was done.
    pub broke: bool,
    /// Whether the user wants it tried again with the same values. It still counts as an attempt.
    pub again: bool,
    /// Whether this was a what-if.
    pub aside: bool,
    /// Whether this doesn't count as an attempt.
    pub free: bool,
    /// Whether the application code gave the exact words in which the user is told about this.
    pub worded: bool,
    /// The facts that application code declared out of date with this "no".
    pub stale: List<Str>,
}

impl Failure {
    /// The other fields get the defaults of the core.
    pub fn new(id: u64, fact: impl Into<Str>, inputs: impl Into<List<Input>>, reason: impl Into<Str>) -> Self {
        Failure {
            id,
            fact: fact.into(),
            inputs: inputs.into(),
            roots: List::new(),
            reason: reason.into(),
            broke: false,
            again: false,
            aside: false,
            free: false,
            worded: false,
            stale: List::new(),
        }
    }
}

/// An act that is done.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Deed {
    pub fact: Str,
    pub inputs: List<Input>,
    pub value: Value,
    pub since: Time,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash)]
pub enum Speaker {
    Person,
    Agent,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash)]
pub enum Hearing {
    /// It's being played or shown.
    Saying,
    Heard,
    /// It was interrupted. `text` is only the part that the user heard.
    Cut,
}

/// One turn of the conversation: something that the user or the agent said.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Turn {
    pub id: u64,
    pub who: Speaker,
    pub text: Str,
    /// The user's words in lower case and without punctuation. Quotes are looked up in this.
    pub plain: Str,
    pub hearing: Hearing,
    /// Whether these are the model's own words.
    pub own: bool,
    /// The fact that this line belongs to, if it's a line of the configuration.
    pub line: Option<Str>,
    pub inputs: List<Input>,
    /// What the user, the application and the model gave for the values in this line.
    pub roots: List<Input>,
    /// The part that the user has to hear even if they interrupt the rest: everything up to the last value.
    pub core: Str,
    /// Whether this tells the user the result of an act or a lookup. If the user doesn't hear it, it's said
    /// again.
    pub receipt: bool,
    /// The last turn of the agent that the user had seen when they started to say this, if the host knows.
    pub seen: Option<u64>,
}

impl Turn {
    /// The other fields get the defaults of the core.
    pub fn new(text: impl Into<Str>) -> Self {
        Turn {
            id: 0,
            who: Speaker::Agent,
            text: text.into(),
            plain: Str::from(""),
            hearing: Hearing::Heard,
            own: false,
            line: None,
            inputs: List::new(),
            roots: List::new(),
            core: Str::from(""),
            receipt: false,
            seen: None,
        }
    }
}

/// Whether this can be an answer to turn `turn`: the user said it after that turn, and they had already seen
/// that turn when they started. Pressing a button doesn't count as words.
pub fn turn_answers(t: &Turn, turn: u64) -> bool {
    t.who == Speaker::Person && !t.plain.is_empty() && turn < t.id && turn <= t.seen.unwrap_or(turn)
}

/// Whether these are the model's own words from this call.
pub(super) fn turn_is_of(t: &Turn, call: u64) -> bool {
    t.id == call && t.own
}

/// A `confirm` line that the user has heard, with the values in it. New words only count as an answer while
/// this is the last thing the agent said, because a later "yes" may be meant for something else.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Question {
    /// The turn in which it was asked.
    pub turn: u64,
    /// The part that the user heard.
    pub text: Str,
    pub fact: Str,
    pub inputs: List<Input>,
    /// What the user, the application and the model gave for the values in the question.
    pub roots: List<Input>,
}

impl Question {
    /// The other fields get the defaults of the core.
    pub fn new(turn: u64, text: impl Into<Str>, fact: impl Into<Str>, inputs: impl Into<List<Input>>) -> Self {
        Question { turn, text: text.into(), fact: fact.into(), inputs: inputs.into(), roots: List::new() }
    }
}

/// Whether the question contains a value of `fact`, or one that was made from it.
pub(super) fn question_is_about(q: &Question, fact: &str) -> bool {
    q.inputs.iter().chain(q.roots.iter()).any(|i| i.fact == *fact)
}

/// A value that the model noted for a fact.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Note {
    pub fact: Str,
    pub value: Value,
    /// The user's own words for it, in the same normalized form as `Turn.plain`.
    pub quote: Str,
}

impl Note {
    /// The other fields get the defaults of the core.
    pub fn new(fact: impl Into<Str>, value: Value) -> Self {
        Note { fact: fact.into(), value, quote: Str::from("") }
    }
}

/// How the reply to a `confirm` question was read.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash)]
pub enum Reading {
    /// A clear yes to exactly this question.
    Yes,
    No,
    /// Anything else, such as a question, a condition, a correction, or something unrelated.
    Other,
}

/// A fact that the user leaves out, because they don't have it or don't want to say.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Omission {
    pub fact: Str,
    /// The words in which the user said so, in the same normalized form as `Turn.plain`.
    pub quote: Str,
}

impl Omission {
    /// The other fields get the defaults of the core.
    pub fn new(fact: impl Into<Str>) -> Self {
        Omission { fact: fact.into(), quote: Str::from("") }
    }
}

/// A question and the reply to it. A separate model call reads them without the rest of the conversation, so
/// that nothing said earlier can influence the result.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Exchange {
    pub question: Str,
    pub reply: Str,
    /// Descriptions of the facts that the user had left out when the question was asked. If the reply now gives
    /// one of them, it isn't a yes to exactly this question.
    pub without: List<Str>,
}

impl Exchange {
    /// The other fields get the defaults of the core.
    pub fn new(question: impl Into<Str>, reply: impl Into<Str>) -> Self {
        Exchange { question: question.into(), reply: reply.into(), without: List::new() }
    }
}

/// A lookup with other values than the ones that are known, for a question like "and what would it be for
/// fifty?"
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Suppose {
    pub fact: Str,
    pub given: List<Note>,
}

/// Everything that a model can pass to the engine in one note, apart from the words to say.
#[derive(Default, Clone, Debug, PartialEq, Eq)]
pub struct Notes {
    pub facts: List<Note>,
    /// What the user asks for. The first one is what they want most.
    pub want: List<Str>,
    pub drop: List<Str>,
    /// The facts that the model has just asked the user for.
    pub asked: List<Str>,
    /// What the user leaves out.
    pub without: List<Omission>,
    pub suppose: List<Suppose>,
    /// Whether the user asked for a moment.
    pub wait: bool,
    /// Whether the user asked for a person, or needs one.
    pub human: bool,
    /// The words with which the user says goodbye, or that they need nothing more.
    pub bye: Option<Str>,
    /// What the host couldn't parse, such as a date that isn't one. The model is told about it.
    pub faults: List<Str>,
}

/// A model call in progress.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Thought {
    pub id: u64,
    pub since: Time,
    /// The user's words so far in their normalized form, if the call was started before it was certain that the
    /// user had finished. `draft` has the same words as they were written.
    pub guess: Option<Str>,
    pub draft: Str,
    /// The question that the user may have just answered. A separate call reads whether the reply was a yes.
    pub question: Option<Question>,
    pub reading: Option<Reading>,
    /// Words of the model that are held back until `thought_held` is false and the check for `watch` facts is done.
    pub words: Str,
    /// Whether the rest of the model's words are dropped. This is the case when the user said yes and the
    /// engine goes ahead, when the answer was cut off and the rest would leave a gap, or when `mending` is set.
    pub muted: bool,
    /// Whether the model has already asked the user something and is only called again to correct its note. Its
    /// words aren't said, because it would ask the same question again.
    pub mending: bool,
    /// The facts that the model was told are missing, and in `asked` the ones that it says it asked for.
    pub shown: List<Str>,
    pub asked: List<Str>,
    /// The requests that the model was told about. If it notes one of them again, that isn't a new request.
    pub wants: List<Str>,
    /// The results of what-ifs that the model was told.
    pub asides: List<Str>,
    /// The runs that the model was told have failed.
    pub failed: List<u64>,
    /// Whether the model was told something that the user has to hear before the engine may ask for a yes.
    pub due: bool,
    /// Whether the model was asked if the user really wants to leave.
    pub parting: bool,
    /// Whether the model still has to note something that the user said. Such a call goes on even after the
    /// user has left.
    pub vital: bool,
    /// Whether the model has written its note. Any words that come after it are ignored.
    pub noted: bool,
    /// The note, while it's held back together with the words.
    pub notes: Option<Notes>,
    pub finished: bool,
}

impl Thought {
    /// The other fields get the defaults of the core.
    pub fn new(id: u64, since: Time) -> Self {
        Thought {
            id,
            since,
            guess: None,
            draft: Str::from(""),
            question: None,
            reading: None,
            words: Str::from(""),
            muted: false,
            mending: false,
            shown: List::new(),
            asked: List::new(),
            wants: List::new(),
            asides: List::new(),
            failed: List::new(),
            due: false,
            parting: false,
            vital: false,
            noted: false,
            notes: None,
            finished: false,
        }
    }
}

/// Whether the words and the note have to be held back: it isn't certain yet that the user had finished, or
/// their reply to a question is still being read.
pub(super) fn thought_held(t: &Thought) -> bool {
    t.guess.is_some() || t.question.is_some() && t.reading.is_none()
}

/// A separate model call that checks the user's words for the `watch` facts.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Lookout {
    pub id: u64,
    pub since: Time,
    /// The user's words, if the call was started before it was certain that the user had finished.
    pub guess: Option<Str>,
    /// Whether it took too long. The reply no longer waits for it, but the result still counts when it
    /// arrives.
    pub late: bool,
    /// The result, while it isn't certain yet that the user has said these words.
    pub found: Option<List<Note>>,
}

impl Lookout {
    /// The other fields get the defaults of the core.
    pub fn new(id: u64, since: Time) -> Self {
        Lookout { id, since, guess: None, late: false, found: None }
    }
}

/// One message of the conversation, as the model sees it.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Message {
    pub who: Speaker,
    pub text: Str,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Prompt {
    /// The instructions. They stay the same for the whole conversation, so providers can cache them.
    pub system: Str,
    /// The conversation so far. It only grows, so providers can cache this too.
    pub messages: List<Message>,
    /// The current situation. It comes last.
    pub situation: Str,
}

/// Something that the host has to do.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum Effect {
    /// Call the model, and stream back `spoke`, `noted` and `thought` with this id. If there is an `exchange`,
    /// also make a separate call at the same time that reads whether the reply is a yes, and report `read`.
    Think { id: u64, prompt: Prompt, exchange: Option<Exchange> },
    /// Make a separate model call that checks this reply for the agent's `Effect::Watch` facts. Run it at the same time
    /// as everything else, and report `sensed`.
    Watch { id: u64, exchange: Exchange },
    /// The check with this id takes too long, so the reply goes out without it. Its result still counts when it
    /// arrives.
    Missed { id: u64 },
    /// Cancel this model call. Nothing more follows under its id.
    Forget { id: u64 },
    /// Say this next. More text may follow under the same id.
    Say { id: u64, text: Str },
    /// Nothing more follows under this id.
    Close { id: u64 },
    /// Stop talking at once, and report `cut` for what was playing.
    Hush,
    /// Run the application code of this fact, and report `ran`.
    Run { id: u64, fact: Str, inputs: List<Input> },
    /// Send `tick` at this time. This replaces the previous alarm.
    Wake { time: Time },
    /// Hand the conversation over to a person.
    Handoff { reason: Str },
    /// End the conversation once everything has been played. If it isn't over yet, there's still something to
    /// check, so report `gone`.
    Leave,
}

/// The result of a what-if.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Aside {
    pub fact: Str,
    pub inputs: List<Input>,
    /// The result as the model is told.
    pub text: Str,
    /// The turn in which the model told the user about this. They may not have heard it yet.
    pub turn: Option<u64>,
}

impl Aside {
    /// The other fields get the defaults of the core.
    pub fn new(fact: impl Into<Str>, inputs: impl Into<List<Input>>, text: impl Into<Str>) -> Self {
        Aside { fact: fact.into(), inputs: inputs.into(), text: text.into(), turn: None }
    }
}

/// A record that the user has been told about a failed run.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Admission {
    pub run: u64,
    /// The turn in which the model told the user about this. They may not have heard it yet.
    pub turn: u64,
}

/// The model noted a request for an act that was already done or running, and it couldn't know that when it was called. The
/// note may only have been about the act that the user was waiting for.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Repeat {
    pub fact: Str,
    /// The number of the first model call that can know it. That call decides whether the user wants it once more.
    pub since: u64,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct State {
    /// The notebook. Use `look` to read it, because not every entry in it still counts.
    pub known: List<Known>,
    /// What the user has asked for, latest first. When the latest request is done, the engine goes back to the
    /// one before.
    pub wants: List<Str>,
    /// The facts that the user has given or was asked for, latest first. This decides which way the engine
    /// continues with if there are several.
    pub leaning: List<Str>,
    pub runs: List<Run>,
    pub failures: List<Failure>,
    pub admitted: List<Admission>,
    pub deeds: List<Deed>,
    /// The results of what-ifs.
    pub asides: List<Aside>,
    /// Everything that was said, oldest first.
    pub talk: List<Turn>,
    /// The ids of the user's turns that the model has declined to answer. It isn't shown them again, because it
    /// would decline every time.
    pub hidden: List<u64>,
    /// Lines about results that haven't been said yet: a `done` or `unsure` line, or the words that came with a
    /// "no".
    pub receipts: List<Turn>,
    /// The question that the user has heard and that is waiting for a yes.
    pub question: Option<Question>,
    /// The questions that the user has heard so far. This is how the engine knows when to stop asking the same
    /// thing.
    pub asked: List<Question>,
    /// The questions that the user said no to.
    pub declined: List<Question>,
    pub thought: Option<Thought>,
    /// The running checks for `watch` facts.
    pub lookouts: List<Lookout>,
    /// Whether something happened that the model should respond to.
    pub news: bool,
    /// Whether the user has said something that no model call has noted yet. Until then, the engine doesn't ask
    /// for a yes, and it starts no acts except those that the user has just agreed to and those that are
    /// `urgent`.
    pub unread: bool,
    /// Whether the user's last words have been noted without anything left to correct. A new request in a later
    /// note is then the model's own idea, until the user speaks again.
    pub settled: bool,
    /// What the model has offered the user, and they haven't answered yet. It isn't done until they accept.
    pub offered: List<Str>,
    /// The first turn of what the user said last. Quotes from this turn on can change what is known.
    pub latest: u64,
    /// Whether there is something that the model hasn't been told yet, and that the user has to hear before the
    /// engine may ask for a yes.
    pub due: bool,
    /// The mistakes in the model's last note, for the model to correct.
    pub refused: List<Str>,
    /// The number of extra model calls to correct something, since the user last spoke or the application
    /// supplied something that was missing.
    pub extra: u64,
    /// The number of all model calls since then. Each call can lead to more work and that to the next call, so
    /// there is a limit.
    pub calls: u64,
    /// The number of model calls that have failed in a row.
    pub lost: u64,
    /// Whether the user is talking right now.
    pub person: bool,
    /// The time by which the user has to hear something, if they're waiting.
    pub owed: Option<Time>,
    /// Whether the user has said something or is waiting for a result, and hasn't had an answer since. A filler
    /// doesn't count as an answer.
    pub unanswered: bool,
    /// Whether the model was called again because it had said nothing to the user.
    pub urged: bool,
    /// The question that the user said yes to with their last words.
    pub agreed: Option<Str>,
    /// Whether nothing has been done after that yes so far, and the user doesn't know it.
    pub vain: bool,
    pub fillers: u64,
    /// The number of fillers said in the whole conversation. This is used to take turns between them.
    pub filled: u64,
    /// How many times in a row the agent was cut off although nobody interrupted it.
    pub missed: u64,
    /// The time to check in, if nobody is talking.
    pub quiet: Option<Time>,
    /// Whether the user asked for a moment. The engine then waits longer before it checks in.
    pub patient: bool,
    /// The values that the model has asked the user back about. Until the user has answered or the value has
    /// changed, the engine doesn't ask for a yes, because their answer could be taken for one.
    pub recheck: List<Input>,
    /// What the model has asked the user for since they last spoke. While that is missing, the engine doesn't
    /// ask a question of its own, and the model is told not to ask again.
    pub sought: List<Str>,
    /// What the model has asked the user for so far. A fact is in here once for each time the user said
    /// something after being asked for it.
    pub begged: List<Str>,
    /// The facts that the user leaves out, because they don't have them or don't want to say.
    pub waived: List<Str>,
    /// What the user has said for a choice before the list was there, as the model noted it. The model is
    /// reminded of it as soon as the list is there. This is cleared when the user says something else, because they
    /// may have changed their mind.
    pub hints: List<Note>,
    /// Requests that only count if the model notes them again.
    pub repeats: List<Repeat>,
    /// In how many of the user's turns in a row the model has asked back. This is limited, so that a model that
    /// always lists something can't keep the engine from asking for a yes.
    pub rechecks: u64,
    /// The facts that were missing when the application last supplied something that the model hasn't seen
    /// yet.
    pub lacked: List<Str>,
    pub nudged: u64,
    /// Whether the user has been silent for so long that the agent should check in.
    pub lull: bool,
    /// Whether the conversation ends once the current work is done.
    pub leaving: bool,
    /// Set once the user has left. Nothing is said any more, and the engine works on their last words until
    /// this time.
    pub gone: Option<Time>,
    pub over: bool,
    pub next_id: u64,
    /// The effects of the current step, in order.
    pub out: List<Effect>,
}

impl Default for State {
    fn default() -> Self {
        State {
            known: List::new(),
            wants: List::new(),
            leaning: List::new(),
            runs: List::new(),
            failures: List::new(),
            admitted: List::new(),
            deeds: List::new(),
            asides: List::new(),
            talk: List::new(),
            hidden: List::new(),
            receipts: List::new(),
            question: None,
            asked: List::new(),
            declined: List::new(),
            thought: None,
            lookouts: List::new(),
            news: false,
            unread: false,
            settled: false,
            offered: List::new(),
            latest: 0,
            due: false,
            refused: List::new(),
            extra: 0,
            calls: 0,
            lost: 0,
            person: false,
            owed: None,
            unanswered: false,
            urged: false,
            agreed: None,
            vain: false,
            fillers: 0,
            filled: 0,
            missed: 0,
            quiet: None,
            patient: false,
            recheck: List::new(),
            sought: List::new(),
            begged: List::new(),
            waived: List::new(),
            hints: List::new(),
            repeats: List::new(),
            rechecks: 0,
            lacked: List::new(),
            nudged: 0,
            lull: false,
            leaving: false,
            gone: None,
            over: false,
            next_id: 1,
            out: List::new(),
        }
    }
}

/// Whether the agent has to be silent, because the user is talking or has left.
pub(super) fn state_hushed(s: &State) -> bool {
    s.person || s.gone.is_some()
}

/// Whether the user has said something since the question was asked. A model decides whether that was a
/// yes.
pub(super) fn question_replied(q: &Question, s: &State) -> bool {
    s.talk.iter().any(|t| turn_answers(t, q.turn))
}

/// Whether the turn that tells the user about this is still being played.
pub(super) fn aside_telling(x: &Aside, s: &State) -> bool {
    x.turn.is_some_and(|id| s.talk.iter().any(|t| t.id == id && t.hearing == Hearing::Saying))
}

/// Whether this is dealt with: the user has heard it, or the model chose not to mention it.
pub(super) fn aside_told(x: &Aside, s: &State) -> bool {
    x.turn.is_some() && !aside_telling(x, s)
}

/// Whether the user has been told that `fact` failed for this `reason`. With `telling`, it's enough that it's
/// being said right now.
pub(super) fn state_knows(s: &State, fact: &str, reason: &str, telling: bool) -> bool {
    s.failures.iter().rev().find(|&x| x.fact == *fact && x.reason == *reason).is_some_and(|x| {
        s.admitted.iter().any(|y| {
            y.run == x.id && (telling || !s.talk.iter().any(|t| t.id == y.turn && t.hearing == Hearing::Saying))
        })
    })
}

/// Whether the application code gave the exact words in which the user is told about this failure.
pub(super) fn state_worded(s: &State, fact: &str, reason: &str) -> bool {
    s.failures.iter().rev().find(|&x| x.fact == *fact && x.reason == *reason).is_some_and(|x| x.worded)
}

/// The failure with which application code rejected the value of `fact`, unless a new value has been noted
/// since.
pub(super) fn state_turned_down(s: &State, fact: &str) -> Option<Failure> {
    match s.known.iter().find(|&k| k.fact == *fact).cloned() {
        None => None,
        Some(k) => {
            if !k.spent {
                None
            } else {
                s.failures.iter().rev().find(|&x| prelude::includes(&x.stale, fact) && k.turn <= x.id).cloned()
            }
        }
    }
}

/// What is known about `fact` now. An entry stops counting when one of its inputs changes, and counts again
/// when the old value comes back.
pub fn look(known: &[Known], fact: &str) -> Option<Known> {
    match known.iter().find(|&k| k.fact == *fact).cloned() {
        None => None,
        Some(k) => {
            if k.inputs.is_empty() {
                if k.spent { None } else { Some(k) }
            } else {
                counting(known).into_iter().find(|x| x.fact == *fact)
            }
        }
    }
}

/// Whether an entry counts, if `live` has everything that counts among its inputs.
fn known_counts(k: &Known, live: &[Known]) -> bool {
    !k.spent
        && k.inputs.iter().all(|i| match live.iter().find(|&x| x.fact == i.fact).cloned() {
            Some(x) => x.value.data == i.value.data,
            None => k.firm,
        })
}

/// The facts in the notebook, and which others in it each of them was made from. The oldest come first.
fn origins(known: &[Known]) -> List<Links> {
    known
        .iter()
        .rev()
        .map(|k| {
            let inputs = known.iter().find(|&x| x.fact == k.fact).map(|x| x.inputs.clone()).unwrap_or_default();
            Links {
                name: k.fact.clone(),
                needs: inputs
                    .iter()
                    .map(|i| i.fact.clone())
                    .filter(|fact| known.iter().any(|x| x.fact == *fact))
                    .collect::<List<_>>(),
            }
        })
        .collect::<List<_>>()
}

/// Adds the entry for `fact` to `live` if it counts.
fn add_live(known: &[Known], live: &[Known], fact: &str) -> List<Known> {
    match known.iter().find(|&k| k.fact == *fact).cloned() {
        Some(k) => {
            if known_counts(&k, live) {
                [k].into_iter().chain(live.iter().cloned()).collect::<List<_>>()
            } else {
                List::from(live)
            }
        }
        None => List::from(live),
    }
}

/// Checks all entries, given the ones that counted so far.
fn recount(known: &[Known], live: &[Known]) -> List<Known> {
    known
        .iter()
        .filter_map(|k| known.iter().find(|&x| x.fact == k.fact).cloned())
        .filter(|k| known_counts(k, live))
        .collect::<List<_>>()
}

/// All entries that count. If entries were made from each other in a circle, there is no order, and they're
/// checked as often as `alive` would do it.
pub(super) fn counting(known: &[Known]) -> List<Known> {
    let order = web_order(&origins(known));
    if order.left.is_empty() {
        order.names.iter().fold(List::new(), |live, fact| add_live(known, &live, fact))
    } else {
        recount(known, &known.iter().fold(List::new(), |live, _| recount(known, &live)))
    }
}

/// What is known about `fact`, or `None` if the user has left it out.
pub(super) fn stated(known: &[Known], fact: &str) -> Option<Known> {
    match look(known, fact) {
        Some(k) => {
            if value_is_nothing(&k.value) {
                None
            } else {
                Some(k)
            }
        }
        None => None,
    }
}

/// The language that the user speaks, or `None` if that's the agent's first language.
fn agent_tongue(a: &Agent, known: &[Known]) -> Option<Tongue> {
    a.language
        .as_ref()
        .and_then(|l| look(known, l))
        .and_then(|k| a.tongues.iter().find(|&t| t.language == k.value.data).cloned())
}

/// That language as `rendering_pick` expects it.
pub fn agent_spoken(a: &Agent, known: &[Known]) -> Option<Str> {
    agent_tongue(a, known).map(|t| t.language)
}

/// The agent in the language that the user speaks.
pub(super) fn agent_speaking(a: Agent, known: &[Known]) -> Agent {
    match agent_tongue(&a, known) {
        Some(t) => agent_in_tongue(a, &t),
        None => a,
    }
}

/// Stores an entry and removes the old one for the same fact.
pub(super) fn learn(known: &[Known], k: &Known) -> List<Known> {
    [k.clone()].into_iter().chain(known.iter().filter(|&other| other.fact != k.fact).cloned()).collect::<List<_>>()
}

pub(super) fn forget(known: &[Known], facts: &[Str]) -> List<Known> {
    known.iter().filter(|&k| !prelude::includes(facts, &k.fact)).cloned().collect::<List<_>>()
}

/// Marks these facts as out of date. The entries stay in the notebook, so the engine still knows what they
/// were based on.
pub(super) fn retire(known: &[Known], facts: &[Str]) -> List<Known> {
    known
        .iter()
        .map(|k| if prelude::includes(facts, &k.fact) { Known { spent: true, ..k.clone() } } else { k.clone() })
        .collect::<List<_>>()
}

/// Whether all inputs are still known with the same values.
pub fn current(inputs: &[Input], known: &[Known]) -> bool {
    if inputs.is_empty() {
        true
    } else {
        let live = counting(known);
        inputs.iter().all(|i| match live.iter().find(|&k| k.fact == i.fact).cloned() {
            Some(k) => k.value.data == i.value.data,
            None => false,
        })
    }
}

/// Whether none of the inputs has another value now. Inputs that are no longer known don't matter.
pub(super) fn undisturbed(inputs: &[Input], known: &[Known]) -> bool {
    inputs.iter().all(|i| match look(known, &i.fact) {
        Some(k) => k.value.data == i.value.data,
        None => true,
    })
}

/// The facts whose values a line mentions.
pub(super) fn line_facts(line: &[Piece]) -> List<Str> {
    line.iter()
        .flat_map(|p| match p {
            Piece::Value { facts } => facts.clone(),
            Piece::Words { .. } => List::new(),
        })
        .collect::<List<_>>()
}

/// The facts whose values are mentioned in the question of a `confirm` fact.
fn fact_named(f: &Fact) -> List<Str> {
    match &f.how {
        How::Confirm { line, .. } => line_facts(line),
        _ => List::new(),
    }
}

/// Whether a value that the question mentions has changed since, so that a yes to it no longer counts.
pub(super) fn question_outdated(a: &Agent, q: &Question, known: &[Known]) -> bool {
    let named = agent_find(a, &q.fact).map(|f| fact_named(&f)).unwrap_or_default();
    !undisturbed(&q.inputs.iter().filter(|&i| prelude::includes(&named, &i.fact)).cloned().collect::<List<_>>(), known)
}

/// Whether something that the known value depends on has changed, so that the user has to give an answer
/// again. The list of a `pick` doesn't matter here: if it's looked up again, what the user said may still fit an
/// item on it.
pub(super) fn fact_lapsed(f: &Fact, known: &[Known]) -> bool {
    match known.iter().find(|&k| k.fact == f.name).cloned() {
        None => false,
        Some(k) => {
            !current(&k.inputs.iter().filter(|&i| !fact_picks_from(f, &i.fact)).cloned().collect::<List<_>>(), known)
        }
    }
}

/// Whether an act has already used this value, or the value is out of date because of an act. If the user
/// asked for two things at once, their words still count for the other one.
pub(super) fn fact_used(f: &Fact, value: &Value, s: &State) -> bool {
    s.deeds.iter().any(|d| d.inputs.iter().any(|i| i.fact == f.name && i.value.data == value.data))
        || s.known.iter().any(|k| k.fact == f.name && k.spent && k.value.data == value.data)
}

/// Whether anything the user has said so far can count for `fact`, and not only their last words. Older words
/// don't count if an act has been done with a value for it, because they may have been about that act. They also
/// don't count if the old value expires or no longer counts, because `keep_said` wouldn't accept them.
pub(super) fn recalls(a: &Agent, s: &State, fact: &str) -> bool {
    agent_find(a, fact).is_some_and(|f| f.lasts.is_none() && !fact_lapsed(&f, &s.known))
        && !s.deeds.iter().any(|d| agent_leads(a, agent_depth(a), &d.fact, fact))
        && !s.known.iter().any(|k| k.fact == *fact && k.spent)
}

pub fn need_holds(n: &Need, known: &[Known]) -> bool {
    match look(known, &n.fact) {
        Some(k) => trust_covers(k.trust, n.trust) && test_passes(&n.test, &k.value),
        None => false,
    }
}

/// Whether everything `f` needs is known, trusted enough, and passes its tests.
pub fn fact_ready(f: &Fact, known: &[Known]) -> bool {
    if fact_all_needs(f).is_empty() {
        true
    } else {
        let live = counting(known);
        fact_all_needs(f).into_iter().all(|group| group.iter().any(|way| way.iter().all(|n| need_holds_in(n, &live))))
    }
}

/// `need_holds`, if `live` has everything that is known now.
pub(super) fn need_holds_in(n: &Need, live: &[Known]) -> bool {
    match live.iter().find(|&k| k.fact == n.fact).cloned() {
        Some(k) => trust_covers(k.trust, n.trust) && test_passes(&n.test, &k.value),
        None => false,
    }
}

/// Removes repeated facts and keeps the first of each.
fn distinct(inputs: &[Input]) -> List<Input> {
    inputs.iter().fold(List::new(), |all, i| {
        if all.iter().any(|x| x.fact == i.fact) {
            all
        } else {
            all.iter().cloned().chain([i.clone()]).collect::<List<_>>()
        }
    })
}

/// The values that meet the needs of `f`. This is what the value of `f` will be made from. Ways that aren't
/// met as a whole are left out.
pub(super) fn fact_gather(f: &Fact, known: &[Known]) -> List<Input> {
    if fact_all_needs(f).is_empty() {
        List::new()
    } else {
        let live = counting(known);
        distinct(
            &fact_all_needs(f)
                .into_iter()
                .flat_map(|group| {
                    group
                        .iter()
                        .filter(|&way| way.iter().all(|n| need_holds_in(n, &live)))
                        .flat_map(|way| {
                            way.iter()
                                .filter_map(|n| {
                                    live.iter().find(|&k| k.fact == n.fact).map(|k| Input {
                                        fact: k.fact.clone(),
                                        value: k.value.clone(),
                                        trust: k.trust,
                                    })
                                })
                                .collect::<List<_>>()
                        })
                        .collect::<List<_>>()
                })
                .collect::<List<_>>(),
        )
    }
}

/// Whether `inputs` alone meet this need.
pub fn need_met_by(n: &Need, inputs: &[Input]) -> bool {
    inputs.iter().any(|i| i.fact == n.fact && trust_covers(i.trust, n.trust) && test_passes(&n.test, &i.value))
}

/// Whether `inputs` alone meet everything `f` needs.
pub(super) fn fact_met_by(f: &Fact, inputs: &[Input]) -> bool {
    fact_all_needs(f).into_iter().all(|group| group.iter().any(|way| way.iter().all(|n| need_met_by(n, inputs))))
}

/// If there is a yes among the inputs, this removes everything that the yes doesn't cover. Another way to
/// meet a need may have been met since the question was asked.
pub(super) fn agreed(a: &Agent, known: &[Known], inputs: &[Input]) -> List<Input> {
    let yeses = inputs.iter().filter(|&i| agent_is_confirm(a, &i.fact)).cloned().collect::<List<_>>();
    inputs
        .iter()
        .filter(|&i| {
            yeses.iter().all(|yes| {
                yes.fact == i.fact
                    || look(known, &yes.fact)
                        .map(|k| k.inputs)
                        .unwrap_or_default()
                        .into_iter()
                        .any(|x| x.fact == i.fact)
            })
        })
        .cloned()
        .collect::<List<_>>()
}

/// Traces `inputs` back to what the user, the application or the model gave. `fuel` limits the depth.
pub(super) fn roots_of(a: &Agent, known: &[Known], fuel: u64, inputs: &[Input]) -> List<Input> {
    if fuel == 0 {
        List::new()
    } else {
        let order = web_order(&origins(known));
        let live = counting(known);
        if order.left.is_empty() && (order.names.len() as u64) < fuel {
            roots_among(
                a,
                &order.names.iter().fold(List::new(), |found, fact| add_roots(a, &live, &found, fact)),
                inputs,
            )
        } else {
            roots_among(a, &roots_within(a, &live, fuel.saturating_sub(1)), inputs)
        }
    }
}

/// What `roots_of` gives for these inputs if `found` has what it gives for the inputs of each of them.
fn roots_among(a: &Agent, found: &[(Str, List<Input>)], inputs: &[Input]) -> List<Input> {
    distinct(
        &inputs
            .iter()
            .flat_map(|i| {
                (if agent_find(a, &i.fact).is_some_and(|f| fact_open(&f) || fact_supplied(&f)) {
                    List::from([i.clone()])
                } else {
                    List::new()
                })
                .into_iter()
                .chain(found.iter().find(|&x| x.0 == i.fact).map(|x| x.1.clone()).unwrap_or_default())
                .collect::<List<_>>()
            })
            .collect::<List<_>>(),
    )
}

fn add_roots(a: &Agent, live: &[Known], found: &[(Str, List<Input>)], fact: &str) -> List<(Str, List<Input>)> {
    [(
        Str::from(fact),
        roots_among(a, found, &live.iter().find(|&k| k.fact == *fact).map(|k| k.inputs.clone()).unwrap_or_default()),
    )]
    .into_iter()
    .chain(found.iter().cloned())
    .collect::<List<_>>()
}

/// The roots of everything in `live`, if entries were made from each other in a circle.
fn roots_within(a: &Agent, live: &[Known], n: u64) -> List<(Str, List<Input>)> {
    match n {
        0 => List::new(),
        fuel @ 1.. => {
            let fuel = fuel - 1;
            let found = roots_within(a, live, fuel);
            live.iter().map(|k| (k.fact.clone(), roots_among(a, &found, &k.inputs))).collect::<List<_>>()
        }
    }
}

fn piece_fill(p: &Piece, tongue: &Option<Str>, inputs: &[Input]) -> Str {
    match p {
        Piece::Words { text } => text.clone(),
        Piece::Value { facts } => {
            let texts = facts
                .iter()
                .filter_map(|fact| inputs.iter().find(|&i| i.fact == *fact).map(|i| value_text_in(&i.value, tongue)))
                .collect::<List<_>>();
            if texts.is_empty() { Str::from("…") } else { prelude::join(texts.iter(), ", ") }
        }
    }
}

/// The text of a line with its values filled in. `tongue` is the language of the line.
pub fn fill(tongue: &Option<Str>, line: &[Piece], inputs: &[Input]) -> Str {
    line.iter().fold(Str::from(""), |text, piece| Str::from(format!("{text}{}", piece_fill(piece, tongue, inputs))))
}

#[derive(Default, Clone, Debug, PartialEq, Eq)]
pub struct Split {
    pub seen: Line,
    pub kept: Line,
}

/// The line up to and including its last value, or the whole line if it has none. People often start to
/// answer before the rest of the line is over.
pub(super) fn gist(line: &[Piece]) -> Line {
    let split = line.iter().fold(Split { seen: List::new(), kept: List::new() }, |s, piece| {
        let seen = s.seen.iter().cloned().chain([piece.clone()]).collect::<List<_>>();
        match piece {
            Piece::Words { .. } => Split { seen, ..s },
            Piece::Value { .. } => Split { seen: seen.clone(), kept: seen },
        }
    });
    if split.kept.is_empty() { List::from(line) } else { split.kept }
}

/// Whether the user has said these words, in this order, since turn `first`. The words may be spread over
/// several of their turns. This is how the engine checks the quotes in the model's notes.
pub(super) fn quoted(talk: &[Turn], first: u64, quote: &str) -> bool {
    let theirs = talk
        .iter()
        .filter(|&t| t.who == Speaker::Person && first <= t.id && !t.plain.is_empty())
        .cloned()
        .collect::<List<_>>();
    !quote.is_empty()
        && prelude::has(
            &Str::from(format!(" {} ", prelude::join(theirs.iter().map(|t| t.plain.clone()), " "))),
            &Str::from(format!(" {quote} ")),
        )
}

/// Whether the user said this for `fact` only before application code rejected the same value.
pub(super) fn state_said_before(s: &State, fact: &str, value: &Value, quote: &str) -> bool {
    match state_turned_down(s, fact) {
        Some(x) => {
            s.known.iter().any(|k| k.fact == *fact && k.value.data == value.data)
                && quoted(&s.talk, 0, quote)
                && !quoted(&s.talk, x.id, quote)
        }
        None => false,
    }
}
