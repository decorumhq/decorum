# Generated from core/ by `lake exe render`. Don't edit it.

"""# What the engine remembers

The state is a plain value. Together with the agent it determines everything the engine does next, so a
conversation can be stored, resumed, replayed and tested without a model or a microphone.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Literal, TypeAlias

from .._prelude import filter_map, flat_map, fold, has, replace
from .order import Links, web_order
from .agent import (
    Agent,
    Fact,
    HowConfirm,
    Line,
    Need,
    Piece,
    PieceValue,
    PieceWords,
    Time,
    Tongue,
    Trust,
    Value,
    agent_depth,
    agent_find,
    agent_in_tongue,
    agent_is_confirm,
    agent_leads,
    fact_all_needs,
    fact_open,
    fact_picks_from,
    fact_supplied,
    test_passes,
    trust_covers,
    value_is_nothing,
    value_text_in,
)


@dataclass(frozen=True, slots=True, kw_only=True)
class Input:
    """A value that something else was made from."""

    fact: str
    value: Value
    trust: Trust


@dataclass(frozen=True, slots=True, kw_only=True)
class Known:
    """An entry in the notebook: the value of a fact and everything it was made from. It only counts while all of
    its inputs still count and have the same values; see `look`.
    """

    fact: str
    value: Value
    trust: Trust
    inputs: tuple[Input, ...] = ()
    since: Time
    # Whether this is a finished act. Its `inputs` are what the user gave for it. It stays done when one of
    # them is forgotten, but it no longer counts when one of them gets another value.
    firm: bool = False
    # Whether this no longer counts: an act or a "no" has made it out of date, or the user has left it out
    # since, or has named another value that couldn't be noted yet.
    spent: bool = False
    # What the user says from this turn on was said after this was noted, so it can correct this value. For
    # something that was looked up or supplied, `turn` tells whether the value is new since the model last
    # spoke.
    turn: int = 0


@dataclass(frozen=True, slots=True, kw_only=True)
class Run:
    """Application code that has been started and hasn't returned yet."""

    id: int
    fact: str
    inputs: tuple[Input, ...]
    # What the user, the application and the model gave for it, traced back through any lookups in between.
    roots: tuple[Input, ...] = ()
    since: Time
    # Whether the user has been told to wait for this.
    told: bool = False
    # Whether it took too long. The engine no longer waits for it, but a late result still counts.
    late: bool = False
    # Whether this is a what-if. Its result is told to the model and doesn't change anything that is known.
    aside: bool = False
    # Whether the user asked for it once more while it was running.
    again: bool = False
    # Whether the user asked for something else while it was running. New values are then taken to be for that
    # other request.
    past: bool = False


@dataclass(frozen=True, slots=True, kw_only=True)
class Failure:
    # The id of the run that failed.
    id: int
    fact: str
    inputs: tuple[Input, ...]
    roots: tuple[Input, ...] = ()
    reason: str
    # Whether this was an error or a timeout, as opposed to a "no". For an act this means that it's unclear
    # whether it was done.
    broke: bool = False
    # Whether the user wants it tried again with the same values. It still counts as an attempt.
    again: bool = False
    # Whether this was a what-if.
    aside: bool = False
    # Whether this doesn't count as an attempt.
    free: bool = False
    # Whether the application code gave the exact words in which the user is told about this.
    worded: bool = False
    # The facts that application code declared out of date with this "no".
    stale: tuple[str, ...] = ()


@dataclass(frozen=True, slots=True, kw_only=True)
class Deed:
    """An act that is done."""

    fact: str
    inputs: tuple[Input, ...]
    value: Value
    since: Time


Speaker: TypeAlias = Literal[
    "person",
    "agent",
]


Hearing: TypeAlias = Literal[
    # It's being played or shown.
    "saying",
    "heard",
    # It was interrupted. `text` is only the part that the user heard.
    "cut",
]


@dataclass(frozen=True, slots=True, kw_only=True)
class Turn:
    """One turn of the conversation: something that the user or the agent said."""

    id: int = 0
    who: Speaker = "agent"
    text: str
    # The user's words in lower case and without punctuation. Quotes are looked up in this.
    plain: str = ""
    hearing: Hearing = "heard"
    # Whether these are the model's own words.
    own: bool = False
    # The fact that this line belongs to, if it's a line of the configuration.
    line: str | None = None
    inputs: tuple[Input, ...] = ()
    # What the user, the application and the model gave for the values in this line.
    roots: tuple[Input, ...] = ()
    # The part that the user has to hear even if they interrupt the rest: everything up to the last value.
    core: str = ""
    # Whether this tells the user the result of an act or a lookup. If the user doesn't hear it, it's said
    # again.
    receipt: bool = False
    # The last turn of the agent that the user had seen when they started to say this, if the host knows.
    seen: int | None = None


def turn_answers(t: Turn, turn: int) -> bool:
    """Whether this can be an answer to turn `turn`: the user said it after that turn, and they had already seen
    that turn when they started. Pressing a button doesn't count as words.
    """
    return (
        t.who == "person"
        and t.plain != ""
        and turn < t.id
        and turn <= (t.seen if t.seen is not None else turn)
    )


def turn_is_of(t: Turn, call: int) -> bool:
    """Whether these are the model's own words from this call."""
    return t.id == call and t.own


@dataclass(frozen=True, slots=True, kw_only=True)
class Question:
    """A `confirm` line that the user has heard, with the values in it. New words only count as an answer while
    this is the last thing the agent said, because a later "yes" may be meant for something else.
    """

    # The turn in which it was asked.
    turn: int
    # The part that the user heard.
    text: str
    fact: str
    inputs: tuple[Input, ...]
    # What the user, the application and the model gave for the values in the question.
    roots: tuple[Input, ...] = ()


def question_is_about(q: Question, fact: str) -> bool:
    """Whether the question contains a value of `fact`, or one that was made from it."""
    return any(i.fact == fact for i in (*q.inputs, *q.roots))


@dataclass(frozen=True, slots=True, kw_only=True)
class Note:
    """A value that the model noted for a fact."""

    fact: str
    value: Value
    # The user's own words for it, in the same normalized form as `Turn.plain`.
    quote: str = ""


# How the reply to a `confirm` question was read.
Reading: TypeAlias = Literal[
    # A clear yes to exactly this question.
    "yes",
    "no",
    # Anything else, such as a question, a condition, a correction, or something unrelated.
    "other",
]


@dataclass(frozen=True, slots=True, kw_only=True)
class Omission:
    """A fact that the user leaves out, because they don't have it or don't want to say."""

    fact: str
    # The words in which the user said so, in the same normalized form as `Turn.plain`.
    quote: str = ""


@dataclass(frozen=True, slots=True, kw_only=True)
class Exchange:
    """A question and the reply to it. A separate model call reads them without the rest of the conversation, so
    that nothing said earlier can influence the result.
    """

    question: str
    reply: str
    # Descriptions of the facts that the user had left out when the question was asked. If the reply now gives
    # one of them, it isn't a yes to exactly this question.
    without: tuple[str, ...] = ()


@dataclass(frozen=True, slots=True, kw_only=True)
class Suppose:
    """A lookup with other values than the ones that are known, for a question like "and what would it be for
    fifty?"
    """

    fact: str
    given: tuple[Note, ...]


@dataclass(frozen=True, slots=True, kw_only=True)
class Notes:
    """Everything that a model can pass to the engine in one note, apart from the words to say."""

    facts: tuple[Note, ...] = ()
    # What the user asks for. The first one is what they want most.
    want: tuple[str, ...] = ()
    drop: tuple[str, ...] = ()
    # The facts that the model has just asked the user for.
    asked: tuple[str, ...] = ()
    # What the user leaves out.
    without: tuple[Omission, ...] = ()
    suppose: tuple[Suppose, ...] = ()
    # Whether the user asked for a moment.
    wait: bool = False
    # Whether the user asked for a person, or needs one.
    human: bool = False
    # The words with which the user says goodbye, or that they need nothing more.
    bye: str | None = None
    # What the host couldn't parse, such as a date that isn't one. The model is told about it.
    faults: tuple[str, ...] = ()


@dataclass(frozen=True, slots=True, kw_only=True)
class Thought:
    """A model call in progress."""

    id: int
    since: Time
    # The user's words so far in their normalized form, if the call was started before it was certain that the
    # user had finished. `draft` has the same words as they were written.
    guess: str | None = None
    draft: str = ""
    # The question that the user may have just answered. A separate call reads whether the reply was a yes.
    question: Question | None = None
    reading: Reading | None = None
    # Words of the model that are held back until `thought_held` is false and the check for `watch` facts is done.
    words: str = ""
    # Whether the rest of the model's words are dropped. This is the case when the user said yes and the
    # engine goes ahead, when the answer was cut off and the rest would leave a gap, or when `mending` is set.
    muted: bool = False
    # Whether the model has already asked the user something and is only called again to correct its note. Its
    # words aren't said, because it would ask the same question again.
    mending: bool = False
    # The facts that the model was told are missing, and in `asked` the ones that it says it asked for.
    shown: tuple[str, ...] = ()
    asked: tuple[str, ...] = ()
    # The requests that the model was told about. If it notes one of them again, that isn't a new request.
    wants: tuple[str, ...] = ()
    # The results of what-ifs that the model was told.
    asides: tuple[str, ...] = ()
    # The runs that the model was told have failed.
    failed: tuple[int, ...] = ()
    # Whether the model was told something that the user has to hear before the engine may ask for a yes.
    due: bool = False
    # Whether the model was asked if the user really wants to leave.
    parting: bool = False
    # Whether the model still has to note something that the user said. Such a call goes on even after the
    # user has left.
    vital: bool = False
    # Whether the model has written its note. Any words that come after it are ignored.
    noted: bool = False
    # The note, while it's held back together with the words.
    notes: Notes | None = None
    finished: bool = False


def thought_held(t: Thought) -> bool:
    """Whether the words and the note have to be held back: it isn't certain yet that the user had finished, or
    their reply to a question is still being read.
    """
    return t.guess is not None or (t.question is not None and t.reading is None)


@dataclass(frozen=True, slots=True, kw_only=True)
class Lookout:
    """A separate model call that checks the user's words for the `watch` facts."""

    id: int
    since: Time
    # The user's words, if the call was started before it was certain that the user had finished.
    guess: str | None = None
    # Whether it took too long. The reply no longer waits for it, but the result still counts when it
    # arrives.
    late: bool = False
    # The result, while it isn't certain yet that the user has said these words.
    found: tuple[Note, ...] | None = None


@dataclass(frozen=True, slots=True, kw_only=True)
class Message:
    """One message of the conversation, as the model sees it."""

    who: Speaker
    text: str


@dataclass(frozen=True, slots=True, kw_only=True)
class Prompt:
    # The instructions. They stay the same for the whole conversation, so providers can cache them.
    system: str
    # The conversation so far. It only grows, so providers can cache this too.
    messages: tuple[Message, ...]
    # The current situation. It comes last.
    situation: str


@dataclass(frozen=True, slots=True, kw_only=True)
class EffectThink:
    """Call the model, and stream back `spoke`, `noted` and `thought` with this id. If there is an `exchange`,
    also make a separate call at the same time that reads whether the reply is a yes, and report `read`.
    """

    id: int
    prompt: Prompt
    exchange: Exchange | None


@dataclass(frozen=True, slots=True, kw_only=True)
class EffectWatch:
    """Make a separate model call that checks this reply for the agent's `EffectWatch` facts. Run it at the same time
    as everything else, and report `sensed`.
    """

    id: int
    exchange: Exchange


@dataclass(frozen=True, slots=True, kw_only=True)
class EffectMissed:
    """The check with this id takes too long, so the reply goes out without it. Its result still counts when it
    arrives.
    """

    id: int


@dataclass(frozen=True, slots=True, kw_only=True)
class EffectForget:
    """Cancel this model call. Nothing more follows under its id."""

    id: int


@dataclass(frozen=True, slots=True, kw_only=True)
class EffectSay:
    """Say this next. More text may follow under the same id."""

    id: int
    text: str


@dataclass(frozen=True, slots=True, kw_only=True)
class EffectClose:
    """Nothing more follows under this id."""

    id: int


@dataclass(frozen=True, slots=True, kw_only=True)
class EffectHush:
    """Stop talking at once, and report `cut` for what was playing."""


@dataclass(frozen=True, slots=True, kw_only=True)
class EffectRun:
    """Run the application code of this fact, and report `ran`."""

    id: int
    fact: str
    inputs: tuple[Input, ...]


@dataclass(frozen=True, slots=True, kw_only=True)
class EffectWake:
    """Send `tick` at this time. This replaces the previous alarm."""

    time: Time


@dataclass(frozen=True, slots=True, kw_only=True)
class EffectHandoff:
    """Hand the conversation over to a person."""

    reason: str


@dataclass(frozen=True, slots=True, kw_only=True)
class EffectLeave:
    """End the conversation once everything has been played. If it isn't over yet, there's still something to
    check, so report `gone`.
    """


# Something that the host has to do.
Effect: TypeAlias = (
    EffectThink
    | EffectWatch
    | EffectMissed
    | EffectForget
    | EffectSay
    | EffectClose
    | EffectHush
    | EffectRun
    | EffectWake
    | EffectHandoff
    | EffectLeave
)


@dataclass(frozen=True, slots=True, kw_only=True)
class Aside:
    """The result of a what-if."""

    fact: str
    inputs: tuple[Input, ...]
    # The result as the model is told.
    text: str
    # The turn in which the model told the user about this. They may not have heard it yet.
    turn: int | None = None


@dataclass(frozen=True, slots=True, kw_only=True)
class Admission:
    """A record that the user has been told about a failed run."""

    run: int
    # The turn in which the model told the user about this. They may not have heard it yet.
    turn: int


@dataclass(frozen=True, slots=True, kw_only=True)
class Repeat:
    """The model noted a request for an act that was already done or running, and it couldn't know that when it was called. The
    note may only have been about the act that the user was waiting for.
    """

    fact: str
    # The number of the first model call that can know it. That call decides whether the user wants it once more.
    since: int


@dataclass(frozen=True, slots=True, kw_only=True)
class State:
    # The notebook. Use `look` to read it, because not every entry in it still counts.
    known: tuple[Known, ...] = ()
    # What the user has asked for, latest first. When the latest request is done, the engine goes back to the
    # one before.
    wants: tuple[str, ...] = ()
    # The facts that the user has given or was asked for, latest first. This decides which way the engine
    # continues with if there are several.
    leaning: tuple[str, ...] = ()
    runs: tuple[Run, ...] = ()
    failures: tuple[Failure, ...] = ()
    admitted: tuple[Admission, ...] = ()
    deeds: tuple[Deed, ...] = ()
    # The results of what-ifs.
    asides: tuple[Aside, ...] = ()
    # Everything that was said, oldest first.
    talk: tuple[Turn, ...] = ()
    # The ids of the user's turns that the model has declined to answer. It isn't shown them again, because it
    # would decline every time.
    hidden: tuple[int, ...] = ()
    # Lines about results that haven't been said yet: a `done` or `unsure` line, or the words that came with a
    # "no".
    receipts: tuple[Turn, ...] = ()
    # The question that the user has heard and that is waiting for a yes.
    question: Question | None = None
    # The questions that the user has heard so far. This is how the engine knows when to stop asking the same
    # thing.
    asked: tuple[Question, ...] = ()
    # The questions that the user said no to.
    declined: tuple[Question, ...] = ()
    thought: Thought | None = None
    # The running checks for `watch` facts.
    lookouts: tuple[Lookout, ...] = ()
    # Whether something happened that the model should respond to.
    news: bool = False
    # Whether the user has said something that no model call has noted yet. Until then, the engine doesn't ask
    # for a yes, and it starts no acts except those that the user has just agreed to and those that are
    # `urgent`.
    unread: bool = False
    # Whether the user's last words have been noted without anything left to correct. A new request in a later
    # note is then the model's own idea, until the user speaks again.
    settled: bool = False
    # What the model has offered the user, and they haven't answered yet. It isn't done until they accept.
    offered: tuple[str, ...] = ()
    # The first turn of what the user said last. Quotes from this turn on can change what is known.
    latest: int = 0
    # Whether there is something that the model hasn't been told yet, and that the user has to hear before the
    # engine may ask for a yes.
    due: bool = False
    # The mistakes in the model's last note, for the model to correct.
    refused: tuple[str, ...] = ()
    # The number of extra model calls to correct something, since the user last spoke or the application
    # supplied something that was missing.
    extra: int = 0
    # The number of all model calls since then. Each call can lead to more work and that to the next call, so
    # there is a limit.
    calls: int = 0
    # The number of model calls that have failed in a row.
    lost: int = 0
    # Whether the user is talking right now.
    person: bool = False
    # The time by which the user has to hear something, if they're waiting.
    owed: Time | None = None
    # Whether the user has said something or is waiting for a result, and hasn't had an answer since. A filler
    # doesn't count as an answer.
    unanswered: bool = False
    # Whether the model was called again because it had said nothing to the user.
    urged: bool = False
    # The question that the user said yes to with their last words.
    agreed: str | None = None
    # Whether nothing has been done after that yes so far, and the user doesn't know it.
    vain: bool = False
    fillers: int = 0
    # The number of fillers said in the whole conversation. This is used to take turns between them.
    filled: int = 0
    # How many times in a row the agent was cut off although nobody interrupted it.
    missed: int = 0
    # The time to check in, if nobody is talking.
    quiet: Time | None = None
    # Whether the user asked for a moment. The engine then waits longer before it checks in.
    patient: bool = False
    # The values that the model has asked the user back about. Until the user has answered or the value has
    # changed, the engine doesn't ask for a yes, because their answer could be taken for one.
    recheck: tuple[Input, ...] = ()
    # What the model has asked the user for since they last spoke. While that is missing, the engine doesn't
    # ask a question of its own, and the model is told not to ask again.
    sought: tuple[str, ...] = ()
    # What the model has asked the user for so far. A fact is in here once for each time the user said
    # something after being asked for it.
    begged: tuple[str, ...] = ()
    # The facts that the user leaves out, because they don't have them or don't want to say.
    waived: tuple[str, ...] = ()
    # What the user has said for a choice before the list was there, as the model noted it. The model is
    # reminded of it as soon as the list is there. This is cleared when the user says something else, because they
    # may have changed their mind.
    hints: tuple[Note, ...] = ()
    # Requests that only count if the model notes them again.
    repeats: tuple[Repeat, ...] = ()
    # In how many of the user's turns in a row the model has asked back. This is limited, so that a model that
    # always lists something can't keep the engine from asking for a yes.
    rechecks: int = 0
    # The facts that were missing when the application last supplied something that the model hasn't seen
    # yet.
    lacked: tuple[str, ...] = ()
    nudged: int = 0
    # Whether the user has been silent for so long that the agent should check in.
    lull: bool = False
    # Whether the conversation ends once the current work is done.
    leaving: bool = False
    # Set once the user has left. Nothing is said any more, and the engine works on their last words until
    # this time.
    gone: Time | None = None
    over: bool = False
    next_id: int = 1
    # The effects of the current step, in order.
    out: tuple[Effect, ...] = ()


def state_hushed(s: State) -> bool:
    """Whether the agent has to be silent, because the user is talking or has left."""
    return s.person or s.gone is not None


def question_replied(q: Question, s: State) -> bool:
    """Whether the user has said something since the question was asked. A model decides whether that was a
    yes.
    """
    return any(turn_answers(t, q.turn) for t in s.talk)


def aside_telling(x: Aside, s: State) -> bool:
    """Whether the turn that tells the user about this is still being played."""
    return x.turn is not None and any(t.id == x.turn and t.hearing == "saying" for t in s.talk)


def aside_told(x: Aside, s: State) -> bool:
    """Whether this is dealt with: the user has heard it, or the model chose not to mention it."""
    return x.turn is not None and not aside_telling(x, s)


def state_knows(s: State, fact: str, reason: str, telling: bool) -> bool:
    """Whether the user has been told that `fact` failed for this `reason`. With `telling`, it's enough that it's
    being said right now.
    """
    return (
        x := next((x2 for x2 in s.failures[::-1] if x2.fact == fact and x2.reason == reason), None)
    ) is not None and any(
        y.run == x.id
        and (telling or not any(t.id == y.turn and t.hearing == "saying" for t in s.talk))
        for y in s.admitted
    )


def state_worded(s: State, fact: str, reason: str) -> bool:
    """Whether the application code gave the exact words in which the user is told about this failure."""
    return (
        x := next((x2 for x2 in s.failures[::-1] if x2.fact == fact and x2.reason == reason), None)
    ) is not None and x.worded


def state_turned_down(s: State, fact: str) -> Failure | None:
    """The failure with which application code rejected the value of `fact`, unless a new value has been noted
    since.
    """
    k = next((k2 for k2 in s.known if k2.fact == fact), None)
    if k is None:
        return None
    return (
        next((x for x in s.failures[::-1] if fact in x.stale and k.turn <= x.id), None)
        if k.spent
        else None
    )


def look(known: tuple[Known, ...], fact: str) -> Known | None:
    """What is known about `fact` now. An entry stops counting when one of its inputs changes, and counts again
    when the old value comes back.
    """
    found = next((k for k in known if k.fact == fact), None)
    if found is None:
        return None
    return (
        next((x for x in counting(known) if x.fact == fact), None)
        if found.inputs
        else None
        if found.spent
        else found
    )


def known_counts(k: Known, live: tuple[Known, ...]) -> bool:
    """Whether an entry counts, if `live` has everything that counts among its inputs."""
    holds: bool
    if not k.spent:

        def each(i: Input) -> bool:
            found = next((x for x in live if x.fact == i.fact), None)
            return found.value.data == i.value.data if found is not None else k.firm

        holds = all(map(each, k.inputs))
    else:
        holds = False
    return holds


def origins(known: tuple[Known, ...]) -> tuple[Links, ...]:
    """The facts in the notebook, and which others in it each of them was made from. The oldest come first."""

    def each(k: Known) -> Links:
        inputs = (
            x.inputs
            if (x := next((x2 for x2 in known if x2.fact == k.fact), None)) is not None
            else ()
        )
        return Links(
            name=k.fact,
            needs=tuple(
                fact for fact in (i.fact for i in inputs) if any(x2.fact == fact for x2 in known)
            ),
        )

    return tuple(map(each, known[::-1]))


def add_live(known: tuple[Known, ...], live: tuple[Known, ...], fact: str) -> tuple[Known, ...]:
    """Adds the entry for `fact` to `live` if it counts."""
    found = next((k for k in known if k.fact == fact), None)
    return ((found, *live) if known_counts(found, live) else live) if found is not None else live


def recount(known: tuple[Known, ...], live: tuple[Known, ...]) -> tuple[Known, ...]:
    """Checks all entries, given the ones that counted so far."""
    return tuple(
        k
        for k in filter_map(known, lambda k: next((x for x in known if x.fact == k.fact), None))
        if known_counts(k, live)
    )


def counting(known: tuple[Known, ...]) -> tuple[Known, ...]:
    """All entries that count. If entries were made from each other in a circle, there is no order, and they're
    checked as often as `alive` would do it.
    """
    order = web_order(origins(known))
    if not order.left:
        start: tuple[Known, ...] = ()
        return fold(order.names, start, lambda live, fact: add_live(known, live, fact))
    start2: tuple[Known, ...] = ()
    live = fold(known, start2, lambda live2, x: recount(known, live2))
    return recount(known, live)


def stated(known: tuple[Known, ...], fact: str) -> Known | None:
    """What is known about `fact`, or `None` if the user has left it out."""
    value = look(known, fact)
    return (None if value_is_nothing(value.value) else value) if value is not None else None


def agent_tongue(a: Agent, known: tuple[Known, ...]) -> Tongue | None:
    """The language that the user speaks, or `None` if that's the agent's first language."""
    return (
        next((t for t in a.tongues if t.language == k.value.data), None)
        if (k := look(known, a.language) if a.language is not None else None) is not None
        else None
    )


def agent_spoken(a: Agent, known: tuple[Known, ...]) -> str | None:
    """That language as `rendering_pick` expects it."""
    return t.language if (t := agent_tongue(a, known)) is not None else None


def agent_speaking(a: Agent, known: tuple[Known, ...]) -> Agent:
    """The agent in the language that the user speaks."""
    value = agent_tongue(a, known)
    return agent_in_tongue(a, value) if value is not None else a


def learn(known: tuple[Known, ...], k: Known) -> tuple[Known, ...]:
    """Stores an entry and removes the old one for the same fact."""
    return (k, *(other for other in known if other.fact != k.fact))


def forget(known: tuple[Known, ...], facts: tuple[str, ...]) -> tuple[Known, ...]:
    return tuple(k for k in known if k.fact not in facts)


def retire(known: tuple[Known, ...], facts: tuple[str, ...]) -> tuple[Known, ...]:
    """Marks these facts as out of date. The entries stay in the notebook, so the engine still knows what they
    were based on.
    """
    return tuple(replace(k, spent=True) if k.fact in facts else k for k in known)


def current(inputs: tuple[Input, ...], known: tuple[Known, ...]) -> bool:
    """Whether all inputs are still known with the same values."""
    if not inputs:
        return True
    live = counting(known)

    def each(i: Input) -> bool:
        found = next((k for k in live if k.fact == i.fact), None)
        return found is not None and found.value.data == i.value.data

    return all(map(each, inputs))


def undisturbed(inputs: tuple[Input, ...], known: tuple[Known, ...]) -> bool:
    """Whether none of the inputs has another value now. Inputs that are no longer known don't matter."""

    def each(i: Input) -> bool:
        value = look(known, i.fact)
        return value.value.data == i.value.data if value is not None else True

    return all(map(each, inputs))


def line_facts(line: Line) -> tuple[str, ...]:
    """The facts whose values a line mentions."""
    return tuple(part for p in line for part in (p.facts if isinstance(p, PieceValue) else ()))


def fact_named(f: Fact) -> tuple[str, ...]:
    """The facts whose values are mentioned in the question of a `confirm` fact."""
    return line_facts(f.how.line) if isinstance(f.how, HowConfirm) else ()


def question_outdated(a: Agent, q: Question, known: tuple[Known, ...]) -> bool:
    """Whether a value that the question mentions has changed since, so that a yes to it no longer counts."""
    named = fact_named(f) if (f := agent_find(a, q.fact)) is not None else ()
    return not undisturbed(tuple(i for i in q.inputs if i.fact in named), known)


def fact_lapsed(f: Fact, known: tuple[Known, ...]) -> bool:
    """Whether something that the known value depends on has changed, so that the user has to give an answer
    again. The list of a `pick` doesn't matter here: if it's looked up again, what the user said may still fit an
    item on it.
    """
    found = next((k for k in known if k.fact == f.name), None)
    return (
        not current(tuple(i for i in found.inputs if not fact_picks_from(f, i.fact)), known)
        if found is not None
        else False
    )


def fact_used(f: Fact, value: Value, s: State) -> bool:
    """Whether an act has already used this value, or the value is out of date because of an act. If the user
    asked for two things at once, their words still count for the other one.
    """
    return any(
        any(i.fact == f.name and i.value.data == value.data for i in d.inputs) for d in s.deeds
    ) or any(k.fact == f.name and k.spent and k.value.data == value.data for k in s.known)


def recalls(a: Agent, s: State, fact: str) -> bool:
    """Whether anything the user has said so far can count for `fact`, and not only their last words. Older words
    don't count if an act has been done with a value for it, because they may have been about that act. They also
    don't count if the old value expires or no longer counts, because `keep_said` wouldn't accept them.
    """
    return (
        (f := agent_find(a, fact)) is not None
        and (f.lasts is None and not fact_lapsed(f, s.known))
        and not any(agent_leads(a, agent_depth(a), d.fact, fact) for d in s.deeds)
        and not any(k.fact == fact and k.spent for k in s.known)
    )


def need_holds(n: Need, known: tuple[Known, ...]) -> bool:
    value = look(known, n.fact)
    return (
        value is not None
        and trust_covers(value.trust, n.trust)
        and test_passes(n.test, value.value)
    )


def fact_ready(f: Fact, known: tuple[Known, ...]) -> bool:
    """Whether everything `f` needs is known, trusted enough, and passes its tests."""
    if not fact_all_needs(f):
        return True
    live = counting(known)
    return all(
        any(all(need_holds_in(n, live) for n in way) for way in group)
        for group in fact_all_needs(f)
    )


def need_holds_in(n: Need, live: tuple[Known, ...]) -> bool:
    """`need_holds`, if `live` has everything that is known now."""
    found = next((k for k in live if k.fact == n.fact), None)
    return (
        found is not None
        and trust_covers(found.trust, n.trust)
        and test_passes(n.test, found.value)
    )


def distinct(inputs: tuple[Input, ...]) -> tuple[Input, ...]:
    """Removes repeated facts and keeps the first of each."""
    start: tuple[Input, ...] = ()
    return fold(
        inputs, start, lambda all_, i: all_ if any(x.fact == i.fact for x in all_) else (*all_, i)
    )


def fact_gather(f: Fact, known: tuple[Known, ...]) -> tuple[Input, ...]:
    """The values that meet the needs of `f`. This is what the value of `f` will be made from. Ways that aren't
    met as a whole are left out.
    """
    if not fact_all_needs(f):
        return ()
    live = counting(known)
    return distinct(
        flat_map(
            fact_all_needs(f),
            lambda group: flat_map(
                tuple(way for way in group if all(need_holds_in(n, live) for n in way)),
                lambda way: filter_map(
                    way,
                    lambda n: Input(fact=k.fact, value=k.value, trust=k.trust)
                    if (k := next((k2 for k2 in live if k2.fact == n.fact), None)) is not None
                    else None,
                ),
            ),
        )
    )


def need_met_by(n: Need, inputs: tuple[Input, ...]) -> bool:
    """Whether `inputs` alone meet this need."""
    return any(
        i.fact == n.fact and trust_covers(i.trust, n.trust) and test_passes(n.test, i.value)
        for i in inputs
    )


def fact_met_by(f: Fact, inputs: tuple[Input, ...]) -> bool:
    """Whether `inputs` alone meet everything `f` needs."""
    return all(
        any(all(need_met_by(n, inputs) for n in way) for way in group)
        for group in fact_all_needs(f)
    )


def agreed(a: Agent, known: tuple[Known, ...], inputs: tuple[Input, ...]) -> tuple[Input, ...]:
    """If there is a yes among the inputs, this removes everything that the yes doesn't cover. Another way to
    meet a need may have been met since the question was asked.
    """
    yeses = tuple(i for i in inputs if agent_is_confirm(a, i.fact))
    return tuple(
        i
        for i in inputs
        if all(
            yes.fact == i.fact
            or any(
                map(
                    lambda x: x.fact == i.fact,
                    k.inputs if (k := look(known, yes.fact)) is not None else (),
                )
            )
            for yes in yeses
        )
    )


def roots_of(
    a: Agent, known: tuple[Known, ...], fuel: int, inputs: tuple[Input, ...]
) -> tuple[Input, ...]:
    """Traces `inputs` back to what the user, the application or the model gave. `fuel` limits the depth."""
    if fuel == 0:
        return ()
    order = web_order(origins(known))
    live = counting(known)
    if not order.left and len(order.names) < fuel:
        start: tuple[tuple[str, tuple[Input, ...]], ...] = ()
        found = fold(order.names, start, lambda found2, fact: add_roots(a, live, found2, fact))
        return roots_among(a, found, inputs)
    return roots_among(a, roots_within(a, live, max(0, fuel - 1)), inputs)


def roots_among(
    a: Agent, found: tuple[tuple[str, tuple[Input, ...]], ...], inputs: tuple[Input, ...]
) -> tuple[Input, ...]:
    """What `roots_of` gives for these inputs if `found` has what it gives for the inputs of each of them."""
    return distinct(
        flat_map(
            inputs,
            lambda i: (
                *(
                    (i,)
                    if (f := agent_find(a, i.fact)) is not None
                    and (fact_open(f) or fact_supplied(f))
                    else ()
                ),
                *(
                    x[1]
                    if (x := next((x2 for x2 in found if x2[0] == i.fact), None)) is not None
                    else ()
                ),
            ),
        )
    )


def add_roots(
    a: Agent, live: tuple[Known, ...], found: tuple[tuple[str, tuple[Input, ...]], ...], fact: str
) -> tuple[tuple[str, tuple[Input, ...]], ...]:
    return (
        (
            fact,
            roots_among(
                a,
                found,
                k.inputs
                if (k := next((k2 for k2 in live if k2.fact == fact), None)) is not None
                else (),
            ),
        ),
        *found,
    )


def roots_within(
    a: Agent, live: tuple[Known, ...], n: int
) -> tuple[tuple[str, tuple[Input, ...]], ...]:
    """The roots of everything in `live`, if entries were made from each other in a circle."""
    if n == 0:
        return ()
    fuel = n - 1
    found = roots_within(a, live, fuel)
    return tuple((k.fact, roots_among(a, found, k.inputs)) for k in live)


def piece_fill(p: Piece, tongue: str | None, inputs: tuple[Input, ...]) -> str:
    if isinstance(p, PieceWords):
        return p.text
    texts = filter_map(
        p.facts,
        lambda fact: value_text_in(i.value, tongue)
        if (i := next((i2 for i2 in inputs if i2.fact == fact), None)) is not None
        else None,
    )
    return ", ".join(texts) if texts else "…"


def fill(tongue: str | None, line: Line, inputs: tuple[Input, ...]) -> str:
    """The text of a line with its values filled in. `tongue` is the language of the line."""
    return fold(line, "", lambda text, piece: f"{text}{piece_fill(piece, tongue, inputs)}")


@dataclass(frozen=True, slots=True, kw_only=True)
class Split:
    seen: Line = ()
    kept: Line = ()


def gist(line: Line) -> Line:
    """The line up to and including its last value, or the whole line if it has none. People often start to
    answer before the rest of the line is over.
    """

    def each(s: Split, piece: Piece) -> Split:
        seen: Line = (*s.seen, piece)
        return (
            replace(s, seen=seen) if isinstance(piece, PieceWords) else Split(seen=seen, kept=seen)
        )

    split_ = fold(line, Split(), each)
    return split_.kept if split_.kept else line


def quoted(talk: tuple[Turn, ...], first_: int, quote: str) -> bool:
    """Whether the user has said these words, in this order, since turn `first`. The words may be spread over
    several of their turns. This is how the engine checks the quotes in the model's notes.
    """
    theirs = tuple(t for t in talk if t.who == "person" and first_ <= t.id and t.plain)
    return quote != "" and has(" " + " ".join(t.plain for t in theirs) + " ", f" {quote} ")


def state_said_before(s: State, fact: str, value: Value, quote: str) -> bool:
    """Whether the user said this for `fact` only before application code rejected the same value."""
    value2 = state_turned_down(s, fact)
    return (
        value2 is not None
        and any(k.fact == fact and k.value.data == value.data for k in s.known)
        and quoted(s.talk, 0, quote)
        and not quoted(s.talk, value2.id, quote)
    )
