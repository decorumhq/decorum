# Generated from core/ by `lake exe render`. Don't edit it.

"""# The engine

`step` takes the agent, the time, an event and the state, and returns the next state. The `out` field of that
state lists what the host has to do. The host is the code around the core, such as
`adapters/typescript/src/conversation.ts`. It plays the words, calls the models, runs the application code, and reports
the results as more events. `step` itself is a pure function.

Every step has three parts:

1. `absorb` writes down what has happened: what was said, heard, noted or returned.
2. `drive` does everything that doesn't need a model.
3. `rest` calls the model if there is still something to say, or waits.

Application code is only started in `launch`, exact words are only said in `utter`, and the words of the model
are only passed on in `voice`. That makes it possible to prove something about them.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import TypeAlias

from .._prelude import (
    filter_map,
    find_some,
    first,
    fold,
    has,
    last,
    map_some,
    mod,
    or_else,
    replace,
    take_while,
    to_list,
)
from .agent import (
    VALUE_UNSEEN,
    Agent,
    Fact,
    HowAsk,
    HowConfirm,
    HowGiven,
    HowInfer,
    HowPick,
    HowSay,
    Item,
    Line,
    Time,
    Trust,
    Value,
    Work,
    agent_alerts,
    agent_blank,
    agent_depth,
    agent_find,
    agent_is_act,
    agent_is_away,
    agent_is_confirm,
    agent_is_secret,
    agent_leads,
    agent_quiet,
    fact_acts,
    fact_away,
    fact_blank,
    fact_confirms,
    fact_guessed,
    fact_list,
    fact_needed,
    fact_picks_from,
    fact_supplied,
    fact_watched,
    fact_work,
    item_value,
    value_reads,
    value_text_in,
    work_outdates,
)
from .state import (
    Admission,
    Aside,
    Deed,
    EffectClose,
    EffectForget,
    EffectHandoff,
    EffectHush,
    EffectLeave,
    EffectMissed,
    EffectRun,
    EffectSay,
    EffectThink,
    EffectWake,
    EffectWatch,
    Exchange,
    Failure,
    Input,
    Known,
    Lookout,
    Note,
    Notes,
    Omission,
    Question,
    Reading,
    Repeat,
    Run,
    State,
    Suppose,
    Thought,
    Turn,
    agent_speaking,
    agent_spoken,
    agreed,
    aside_telling,
    aside_told,
    current,
    fact_gather,
    fact_lapsed,
    fact_met_by,
    fact_ready,
    fact_used,
    fill,
    forget,
    gist,
    learn,
    look,
    question_is_about,
    question_outdated,
    question_replied,
    quoted,
    retire,
    roots_of,
    state_hushed,
    state_knows,
    state_said_before,
    stated,
    thought_held,
    turn_is_of,
    undisturbed,
)
from .plan import (
    Todo,
    TodoAsk,
    TodoBusy,
    TodoFix,
    TodoOutside,
    TodoSkip,
    TodoStart,
    TodoTell,
    arrived,
    attempts,
    awaited,
    fact_holds,
    focus,
    lacking,
    lasting,
    missing,
    plan,
    refused,
    running,
    todo_is_fix,
    todo_is_ready,
    todo_is_stuck,
    work_limit_of_tries,
)
from .brief import (
    TOO_EARLY,
    agent_takes,
    answered,
    balked,
    brief,
    mends,
    not_theirs,
    question_exchange,
    spoke,
    their_turn,
)


@dataclass(frozen=True, slots=True, kw_only=True)
class OutcomeOk:
    value: Value


@dataclass(frozen=True, slots=True, kw_only=True)
class OutcomeNo:
    """A clear no: not found, not allowed, not available. The user is told `tell` in exactly these words,
    unless it's empty. The facts in `stale` are out of date, like the list of free tables when one was just
    taken. With `free`, this doesn't count as an attempt.
    """

    reason: str
    tell: str
    stale: tuple[str, ...]
    free: bool


@dataclass(frozen=True, slots=True, kw_only=True)
class OutcomeBroke:
    """It threw an error, or never returned."""

    reason: str


# What application code returned.
Outcome: TypeAlias = OutcomeOk | OutcomeNo | OutcomeBroke


@dataclass(frozen=True, slots=True, kw_only=True)
class EventBegin:
    pass


@dataclass(frozen=True, slots=True, kw_only=True)
class EventSpeaking:
    """The user started to talk."""


@dataclass(frozen=True, slots=True, kw_only=True)
class EventMaybe:
    """The user has probably finished. This is what they've said so far."""

    text: str
    plain: str


@dataclass(frozen=True, slots=True, kw_only=True)
class EventSaid:
    """The user has finished. `plain` is `text` in lower case and without punctuation. It's empty if there was
    only noise. `seen` is the last turn that the user had seen when they started, if the host knows.
    """

    text: str
    plain: str
    seen: int | None


@dataclass(frozen=True, slots=True, kw_only=True)
class EventPressed:
    """The user pressed a button to answer the question in turn `turn`."""

    yes: bool
    turn: int


@dataclass(frozen=True, slots=True, kw_only=True)
class EventHeard:
    """Everything that there is of this turn so far has been played or shown."""

    id: int


@dataclass(frozen=True, slots=True, kw_only=True)
class EventCut:
    """This turn was interrupted. `text` is what the user heard of it."""

    id: int
    text: str


@dataclass(frozen=True, slots=True, kw_only=True)
class EventSpoke:
    """The next words of the model."""

    call: int
    text: str


@dataclass(frozen=True, slots=True, kw_only=True)
class EventRead:
    """How the reply to the question of this call was read."""

    call: int
    reading: Reading


@dataclass(frozen=True, slots=True, kw_only=True)
class EventNoted:
    call: int
    notes: Notes


@dataclass(frozen=True, slots=True, kw_only=True)
class EventSensed:
    """The check for `watch` facts is done, and this is what it found."""

    lookout: int
    found: tuple[Note, ...]


@dataclass(frozen=True, slots=True, kw_only=True)
class EventThought:
    """The model call is over."""

    call: int


@dataclass(frozen=True, slots=True, kw_only=True)
class EventLost:
    """The model call failed. If the model `declined` to answer, there is no point in asking the same thing
    again.
    """

    call: int
    declined: bool


@dataclass(frozen=True, slots=True, kw_only=True)
class EventRan:
    run: int
    outcome: Outcome


@dataclass(frozen=True, slots=True, kw_only=True)
class EventTold:
    """The application supplies the value of a `given` fact, or takes it back."""

    fact: str
    value: Value | None


@dataclass(frozen=True, slots=True, kw_only=True)
class EventFinish:
    """The application ends the conversation with these words."""

    text: str


@dataclass(frozen=True, slots=True, kw_only=True)
class EventGone:
    """The user has left. Nothing more is said, but the engine still works on what they said last, for up to 30
    seconds. With `at_once` it stops right away, and only application code that is already running may finish.
    """

    at_once: bool


@dataclass(frozen=True, slots=True, kw_only=True)
class EventResumed:
    """The conversation continues after the engine wasn't running for a while. The time limits of everything
    that was running start again, and the model is called again.
    """


@dataclass(frozen=True, slots=True, kw_only=True)
class EventTick:
    pass


Event: TypeAlias = (
    EventBegin
    | EventSpeaking
    | EventMaybe
    | EventSaid
    | EventPressed
    | EventHeard
    | EventCut
    | EventSpoke
    | EventRead
    | EventNoted
    | EventSensed
    | EventThought
    | EventLost
    | EventRan
    | EventTold
    | EventFinish
    | EventGone
    | EventResumed
    | EventTick
)


def audible(s: State) -> bool:
    """Whether something the agent says is still being played."""
    return any(t.hearing == "saying" for t in s.talk)


def asking(a: Agent, s: State) -> bool:
    """Whether a question that needs a yes is open or is being said right now. If a value in it has changed, it no longer
    counts, and the engine asks again without waiting for an answer.
    """
    return (s.question is not None and not question_outdated(a, s.question, s.known)) or any(
        t.hearing == "saying" and (t.line is not None and agent_is_confirm(a, t.line))
        for t in s.talk
    )


def awaiting(a: Agent, s: State) -> bool:
    """Whether it's the user's turn to say yes or no. If they've said something else instead, for example because
    the question needs a button, it's the agent's turn.
    """
    return asking(a, s) and not (s.question is not None and question_replied(s.question, s))


def utter(t: Turn, s: State) -> State:
    """Says exact words. Does nothing while the user is talking or after they've left. An open question is
    closed, because a "yes" could now be meant for these words.
    """
    if state_hushed(s) or not t.text:
        return s
    return replace(
        s,
        talk=(*s.talk, replace(t, id=s.next_id, who="agent", hearing="saying")),
        question=None,
        owed=None,
        unanswered=False,
        quiet=None,
        next_id=s.next_id + 1,
        out=(*s.out, EffectSay(id=s.next_id, text=t.text), EffectClose(id=s.next_id)),
    )


def apologize(a: Agent, s: State) -> State:
    """Says the `fallback`, so that the user isn't left in silence when there is no answer."""
    src = utter(Turn(text=agent_speaking(a, s.known).fallback), s)
    return replace(src, unanswered=False, vain=False)


def voice(id: int, text: str, s: State) -> State:
    """Passes on words of the model. Does nothing while the user is talking or after they've left. If the engine
    has said something since the model's last words, such as a filler, the model's turn moves behind that, because
    `talk` is in the order in which things are played.
    """
    if state_hushed(s) or not text:
        return s
    before = (
        t.text if (t := next((t2 for t2 in s.talk if turn_is_of(t2, id)), None)) is not None else ""
    )
    return replace(
        s,
        talk=(
            *(t2 for t2 in s.talk if not turn_is_of(t2, id)),
            Turn(id=id, text=f"{before}{text}", hearing="saying", own=True),
        ),
        question=None,
        owed=None,
        unanswered=False,
        vain=False,
        quiet=None,
        out=(*s.out, EffectSay(id=id, text=text)),
    )


def watching(s: State) -> bool:
    """Whether the user's words are still being checked for `watch` facts, and the check hasn't taken too long
    yet. While this is true, no answer goes out.
    """
    return any(not w.late for w in s.lookouts)


def abandon(s: State) -> State:
    """Cancels the model call. `news` is set, so that the model is called again, if the call hadn't written its note
    yet, if the note is still held back, or if the model was told something that the user has to hear.
    """
    if s.thought is None:
        return s
    t = s.thought
    return replace(
        s,
        thought=None,
        news=s.news or (not t.mending and (not t.noted or thought_held(t) or watching(s))) or t.due,
        due=s.due or t.due,
        out=(*s.out, EffectForget(id=t.id)),
    )


def reopen(s: State) -> State:
    """If the reply to a question is still being read, opens that question again, even if something else has been
    said since.
    """
    value = s.thought.question if s.thought is not None else None
    return replace(s, question=value) if value is not None else s


def drop_thought(s: State) -> State:
    """Cancels the model call and restores what it was meant to deal with: the user's words still need an answer,
    and the question that they may have answered is open again. If the call asked whether the user really wants to
    leave, the next one asks that again.
    """
    left = s.thought is not None and (
        s.thought.parting and (not s.thought.noted or thought_held(s.thought) or watching(s))
    )
    s2 = abandon(reopen(s))
    return replace(s2, refused=(*s2.refused, TOO_EARLY)) if left else s2


def hand_off(reason: str, s: State) -> State:
    """Hands the conversation over to a person, unless the user has already left."""
    if s.gone is not None:
        return s
    s2 = abandon(s)
    return replace(s2, over=True, out=(*s2.out, EffectHandoff(reason=reason)))


def refuse(why: str, s: State) -> State:
    return replace(s, refused=(*s.refused, why))


def grant(a: Agent, now: Time, trust: Trust, q: Question, s: State) -> State:
    """The user agreed to exactly the values in `q`. If one of them has another value now, the yes doesn't count
    and the engine asks again. If one is only out of date, it's looked up again first, and the yes counts if the
    result is the same.
    """
    s2 = replace(
        s,
        question=None,
        asked=tuple(x for x in s.asked if x.fact != q.fact),
        agreed=q.fact,
        vain=True,
    )
    value = agent_find(a, q.fact)
    if value is None:
        return s2
    if fact_confirms(value) and undisturbed(q.inputs, s2.known):
        return replace(
            s2,
            known=learn(
                s2.known,
                Known(
                    fact=value.name,
                    value=Value(data="true", text="yes"),
                    trust=trust,
                    inputs=q.inputs,
                    since=now,
                ),
            ),
        )
    return s2


def shelve(a: Agent, s: State) -> State:
    """Drops the requests that the user won't say yes to for now. They're taken up again when the user asks for
    them.
    """
    return replace(s, wants=tuple(w for w in s.wants if not refused(a, s, w)))


def give_up(a: Agent, s: State) -> State:
    """Calls `shelve` once the user's last words have been understood. Before that it's too early: the words may
    contain the yes, or other values that make it a new question.
    """
    return s if s.unread else shelve(a, s)


def decline(q: Question, s: State) -> State:
    return replace(s, question=None, declined=(*s.declined, q))


def judge(a: Agent, now: Time, q: Question, reading: Reading, s: State) -> State:
    """Acts on how the reply was read. If it was neither yes nor no, the question is closed for now and asked
    again later.
    """
    match reading:
        case "yes":
            return grant(a, now, "heard", q, s)
        case "no":
            return decline(q, s)
        case "other":
            return replace(s, question=None)


def insist(fact: str, s: State) -> State:
    """The user gave the same value again after something had failed with it, so it may be tried once more. It's
    not enough if the model notes the same value again by itself, because that could go on forever.
    """
    return replace(
        s,
        failures=tuple(
            replace(x, again=True)
            if x.id < s.latest and any(i.fact == fact for i in x.inputs)
            else x
            for x in s.failures
        ),
    )


def offer(fact: str, trust: Trust, s: State) -> State:
    """Application code had rejected the value of `fact`, and the user has given one again. It's tried again even
    if the value is the same, because only the application can tell whether it's enough now. This doesn't apply to
    values that the model worked out by itself.
    """
    return replace(
        s,
        failures=tuple(
            replace(x, again=True) if trust == "heard" and fact in x.stale else x
            for x in s.failures
        ),
    )


def reconsider(fact: str, s: State) -> State:
    """The user has given another value for `fact`, so the questions about the old one are forgotten, including a
    no to them. If the user goes back to the old value, they're asked again.
    """
    return replace(
        s,
        asked=tuple(q for q in s.asked if not question_is_about(q, fact)),
        declined=tuple(q for q in s.declined if not question_is_about(q, fact)),
    )


def supplant(f: Fact, text: str, s: State) -> State:
    """The user has just named something else for `f`, but it's too early to note that. The old value is marked
    as out of date, so that it doesn't count again later, even if everything it was based on comes back the
    same.
    """
    if any(k.fact == f.name and not value_reads(k.value, text) for k in s.known):
        return replace(s, known=retire(s.known, (f.name,)))
    return s


def retry(a: Agent, want: str, s: State) -> State:
    """The user wants this tried once more with the same values."""
    stopped = tuple(t.fact for t in plan(a, s, want) if isinstance(t, TodoFix))
    return replace(
        s,
        failures=tuple(
            replace(x2, again=True) if x2.id < s.latest and x2.fact in stopped else x2
            for x2 in s.failures
        ),
    )


def keep(now: Time, f: Fact, value: Value, trust: Trust, fresh: bool, s: State) -> State:
    """Stores what the model noted. Only `fresh` words can change something that is already known."""
    old = stated(s.known, f.name)
    if old is not None and old.value.data == value.data:
        return insist(f.name, s) if fresh else s
    if old is not None and not fresh:
        return refuse(
            f"That is too old to change {f.name}. Quote what they have said since, or ask them.", s
        )
    if fact_ready(f, s.known):
        s2 = replace(
            s,
            known=learn(
                s.known,
                Known(
                    fact=f.name,
                    value=value,
                    trust=trust,
                    inputs=fact_gather(f, s.known),
                    since=now,
                    turn=s.next_id,
                ),
            ),
        )
        return reconsider(f.name, offer(f.name, trust, s2)) if fresh else s2
    return refuse(f"It is too early for {f.name}.", supplant(f, value.text, s) if fresh else s)


def fresh_from(f: Fact, value: Value, s: State) -> int:
    """The first turn whose words can count for `value`. This is normally the user's latest turn. If the value
    replaces another one, it can be any turn after the old one was noted, because the model often asks back before
    it notes a correction.
    """
    value2 = stated(s.known, f.name)
    return (
        (s.latest if value2.value.data == value.data else min(s.latest, value2.turn))
        if value2 is not None
        else s.latest
    )


def keep_said(now: Time, f: Fact, value: Value, quote: str, old: bool, s: State) -> State:
    """Checks the quote for something the user said, and stores the value. The quote has to be in the turns from
    `fresh_from` on, or in any turn if `old` words are accepted. If the value is already known, a wrong quote is
    ignored.
    """
    fresh = quoted(s.talk, fresh_from(f, value, s), quote)
    if state_said_before(s, f.name, value, quote):
        return refuse(f'"{quote}" is too old for {f.name}. They have to say it again.', s)
    if fresh or (old and quoted(s.talk, 0, quote)):
        return keep(now, f, value, "heard", fresh, s)
    if (k := look(s.known, f.name)) is not None and k.value.data == value.data:
        return s
    if quoted(s.talk, 0, quote):
        return refuse(f'"{quote}" is too old for {f.name}. They have to say it again.', s)
    return (
        refuse(f'They did not say "{quote}" for {f.name}.', s)
        if quote
        else refuse(f"The quote for {f.name} is missing. Copy what they said for it.", s)
    )


def old_will_do(f: Fact, value: Value, s: State) -> bool:
    """Whether older words can count for `value`. They can't if the fact expires, if the value has been used
    already, or if the last answer belonged to something that has changed: another problem needs another
    solution.
    """
    return f.lasts is None and not fact_lapsed(f, s.known) and not fact_used(f, value, s)


def take_note(now: Time, f: Fact, n: Note, s: State) -> State:
    match f.how:
        case HowInfer():
            src = n.value
            value = replace(src, items=())
            return keep(now, f, value, "assumed", True, s)
        case HowAsk():
            src = n.value
            value = replace(src, items=())
            return keep_said(now, f, value, n.quote, old_will_do(f, n.value, s), s)
        case HowPick(list=list_):
            value2 = look(s.known, list_)
            if value2 is None:
                first_ = (
                    min(s.latest, k.turn)
                    if (k := next((k2 for k2 in s.known if k2.fact == f.name), None)) is not None
                    else s.latest
                )
                return supplant(f, n.value.text, s) if quoted(s.talk, first_, n.quote) else s
            found = next((i for i in value2.value.items if i.text == n.value.text), None)
            if found is None:
                return refuse(
                    f"{n.value.text} is not how a choice for {f.name}"
                    + " is written. If they mean one of the choices, note it as it is listed, and say nothing about this. If not, do not note it again, but tell them that there is no such choice, and which there are.",
                    s,
                )
            return keep_said(
                now, f, item_value(found), n.quote, old_will_do(f, item_value(found), s), s
            )
        case _:
            return refuse(f"You cannot note {f.name}.", s)


def take_one(now: Time, asked: tuple[str, ...], f: Fact, n: Note, s: State) -> State:
    """Takes one of the notes. If it's rejected, but the model has `asked` the user for the same fact in this
    answer, the mistake isn't reported. The user is about to say it, and another model call would only ask them a
    second time.
    """
    next_ = take_note(now, f, n, s)
    return replace(next_, refused=s.refused) if f.name in asked else next_


def take_all(
    a: Agent, now: Time, notes: tuple[Note, ...], asked: tuple[str, ...], s: State
) -> State:
    """Takes all notes in the order of the configuration, so it doesn't matter in which order the model wrote
    them.
    """

    def each(s2: State, f: Fact) -> State:
        found = next((n for n in notes if n.fact == f.name), None)
        return take_one(now, asked, f, found, s2) if found is not None else s2

    return fold(a.facts, s, each)


def skip(a: Agent, now: Time, f: Fact, s: State) -> State:
    """Stores a blank value for something that the user leaves out. If they say it after all, the new value
    replaces the blank, and whatever was made without it is out of date.
    """
    value = agent_blank(a, f)
    if value is None:
        return s
    if not fact_ready(f, s.known):
        return s
    return replace(
        s,
        known=learn(
            s.known,
            Known(
                fact=f.name, value=value, trust="heard", inputs=fact_gather(f, s.known), since=now
            ),
        ),
    )


def launch(a: Agent, now: Time, f: Fact, known: tuple[Known, ...], aside: bool, s: State) -> State:
    """Starts application code. This is the only place that does. The inputs have to meet every need by
    themselves. Acts with `away` aren't started once the user has left.
    """
    inputs = agreed(a, known, fact_gather(f, known))
    if not fact_met_by(f, inputs) or (fact_away(f) and s.gone is not None):
        return s
    return replace(
        s,
        known=forget(s.known, tuple(i.fact for i in inputs if agent_is_confirm(a, i.fact)))
        if fact_acts(f)
        else s.known,
        runs=(
            *s.runs,
            Run(
                id=s.next_id,
                fact=f.name,
                inputs=inputs,
                roots=roots_of(a, known, agent_depth(a), inputs),
                since=now,
                aside=aside,
            ),
        ),
        news=s.news and (not fact_acts(f) or f.name in a.always),
        vain=s.vain and not (fact_acts(f) and any(agent_is_confirm(a, i.fact) for i in inputs)),
        next_id=s.next_id + 1,
        out=(*s.out, EffectRun(id=s.next_id, fact=f.name, inputs=inputs)),
    )


def tell_wait(a: Agent, r: Run, s: State) -> State:
    """Says the `wait` line of this run."""
    value = (
        fact_work(f) if (f := agent_find(agent_speaking(a, s.known), r.fact)) is not None else None
    )
    if value is None:
        return s
    s2 = utter(Turn(text=fill(agent_spoken(a, s.known), value.wait, r.inputs)), s)
    return replace(s2, runs=tuple(replace(x, told=True) if x.id == r.id else x for x in s2.runs))


def silent(s: State) -> bool:
    """Whether nothing has been said since the user spoke."""
    return (t := last(s.talk)) is not None and t.who == "person"


def start(a: Agent, now: Time, f: Fact, s: State) -> State:
    """Starts application code. For an act, the `wait` line is said right away if nothing else has been said
    since the user spoke, because they have just told the agent to do it. An act with `away` is always announced,
    so that nobody is taken out of the conversation without a word.
    """
    s2 = launch(a, now, f, s.known, False, s)
    value = last(s2.runs)
    if value is not None:
        return (
            tell_wait(a, value, s2)
            if fact_acts(f) and (silent(s2) or fact_away(f)) and value.fact == f.name
            else s2
        )
    return s2


def tried(f: Fact, inputs: tuple[Input, ...], s: State) -> bool:
    """Whether the same what-if has been tried since the user last spoke, or is running right now."""
    return any(x.fact == f.name and x.inputs == inputs for x in s.asides) or any(
        r.aside and not r.late and r.fact == f.name and r.inputs == inputs for r in s.runs
    )


def skip_all(a: Agent, now: Time, name: str, s: State) -> State:
    """Skips what the user leaves out for `name`, so that a what-if about it can do without it too."""
    return fold(
        plan(a, s, name),
        s,
        lambda s2, t: (skip(a, now, f, s2) if (f := agent_find(a, t.fact)) is not None else s2)
        if isinstance(t, TodoSkip)
        else s2,
    )


def suppose(a: Agent, now: Time, s: State, x: Suppose) -> State:
    """Starts a lookup with other values. This doesn't change anything that is known, so the quotes can come from
    anything the user has said. A secret lookup can't be tried out, because it would already give too much away if
    the model knew whether it works.
    """
    value = agent_find(a, x.fact)
    if value is None:
        return refuse(f"There is no {x.fact}.", s)
    value2 = fact_work(value)
    if value2 is None:
        return refuse(f"Only a lookup can be tried out, not {value.name}.", s)
    s2 = skip_all(a, now, value.name, s)
    if value2.act or value.secret or not value2.what_if:
        return refuse(f"{value.name} cannot be tried out.", s2)
    if work_limit_of_tries(value2) <= attempts(value, value2, True, s2):
        return refuse(f"{value.name} has been tried too often.", s2)
    supposed = take_all(a, now, x.given, (), replace(s2, latest=0, refused=()))
    other = supposed.known
    if supposed.refused:
        return replace(s2, refused=(*s2.refused, *supposed.refused))
    if tried(value, agreed(a, other, fact_gather(value, other)), s2):
        return s2
    return (
        launch(a, now, value, other, True, s2)
        if fact_ready(value, other)
        else refuse(f"There is not enough to look up {value.name} yet.", s2)
    )


@dataclass(frozen=True, slots=True, kw_only=True)
class MoveStart:
    fact: str


@dataclass(frozen=True, slots=True, kw_only=True)
class MoveTell:
    fact: str


@dataclass(frozen=True, slots=True, kw_only=True)
class MoveSkip:
    """Continue without this fact."""

    fact: str


@dataclass(frozen=True, slots=True, kw_only=True)
class MoveReport:
    """Tell the user about a result."""

    news: Turn


@dataclass(frozen=True, slots=True, kw_only=True)
class MoveClose:
    """Remove this request, because it's done."""

    want: str


Move: TypeAlias = MoveStart | MoveTell | MoveSkip | MoveReport | MoveClose


def settled(s: State) -> bool:
    """Whether the model isn't in the middle of an answer: no words are held back, and no more are coming."""
    return not watching(s) and (
        s.thought is None or (not thought_held(s.thought) and (s.thought.noted or s.thought.muted))
    )


def unheard(s: State) -> bool:
    """Whether the agent was cut off three times in a row although the user said nothing. Repeating it doesn't
    help then, so the engine waits until the user says something.
    """
    return 3 <= s.missed


def free(a: Agent, s: State) -> bool:
    """Whether the engine can say something or start an act now. Once the user has left, it only has to wait
    until the model is done and their reply to a question has been read.
    """
    return (
        not s.person
        and settled(s)
        and (answered(a, s) is None if s.gone is not None else not asking(a, s) and not unheard(s))
    )


def untimely(s: State) -> bool:
    """Whether this is the wrong moment to ask for a yes. That's the case if the user is waiting for an answer,
    wants a moment, is about to leave, or has just been asked about something else. Users who hear two questions
    at once tend to answer only one.
    """
    return (
        s.due
        or (s.thought is not None and s.thought.due)
        or s.patient
        or s.leaving
        or any(current((i,), s.known) for i in s.recheck)
        or any(look(s.known, x) is None for x in s.sought)
        or any(r.aside and not r.late for r in s.runs)
    )


def unsettled(a: Agent, fact: str, s: State) -> bool:
    """Whether an act is running that will put out of date what this question is about. The question has to wait
    for it. The engine doesn't wait for acts that have a longer `limit` than usual.
    """
    return any(
        not r.late
        and r.fact not in a.always
        and (
            (w := fact_work(f) if (f := agent_find(a, r.fact)) is not None else None) is not None
            and (
                w.act
                and (w.limit if w.limit is not None else a.pace.limit) <= a.pace.limit
                and any(agent_leads(a, agent_depth(a), fact, x) for x in work_outdates(w, a))
            )
        )
        for r in s.runs
    )


def agreed_to(a: Agent, fact: str, s: State) -> bool:
    """Whether the user has agreed to this act with their last words. A yes no longer counts once they say
    something else.
    """
    return (f := agent_find(a, fact)) is not None and any(
        agent_is_confirm(a, i.fact) for i in fact_gather(f, s.known)
    )


def urgent(a: Agent, fact: str) -> bool:
    """Whether this is in `always`, depends on a `watch` fact and needs nothing from the user. It then doesn't
    have to wait until the rest of what the user said has been understood.
    """
    return fact in agent_alerts(a) and not agent_takes(a, fact)


def todo_move(a: Agent, s: State, t: Todo) -> Move | None:
    """Turns the next step into a move, if it can be done now. While the user's last words haven't been
    understood, the engine doesn't ask for a yes, and it starts no acts except those that the user has just agreed
    to and those that are `urgent`. Once the user has left, nothing is said to them, and no act with `away` is
    started.
    """
    match t:
        case TodoStart(fact=fact):
            if agent_is_away(a, fact) and s.gone is not None:
                return None
            if (
                not agent_is_act(a, fact)
                or urgent(a, fact)
                or (free(a, s) and (not s.unread or agreed_to(a, fact, s)))
            ):
                return MoveStart(fact=fact)
            return None
        case TodoTell(fact=fact):
            if (
                s.gone is None
                and free(a, s)
                and not (
                    agent_is_confirm(a, fact) and (s.unread or untimely(s) or unsettled(a, fact, s))
                )
            ):
                return MoveTell(fact=fact)
            return None
        case TodoSkip(fact=fact):
            return MoveSkip(fact=fact)
        case _:
            return None


def agenda(a: Agent, s: State) -> tuple[Todo, ...]:
    """Everything the engine should work on: first what's in `always`, then the request it's working on, then
    whatever can already be done for the other requests.
    """
    plans = tuple(plan(a, s, w) for w in s.wants)
    return (
        *(part for w in a.always for part in plan(a, s, w)),
        *or_else(next((way for way in plans if not any(map(todo_is_stuck, way))), None), ()),
        *tuple(filter(todo_is_ready, tuple(part for way in plans for part in way))),
    )


def pressing(a: Agent, s: State) -> tuple[Todo, ...]:
    """The steps for everything in `always` that depends on a `watch` fact. They come before everything else,
    even before results that the user hasn't been told yet.
    """
    return tuple(part for w in agent_alerts(a) for part in plan(a, s, w))


def next_move(a: Agent, s: State) -> Move | None:
    value = find_some(pressing(a, s), lambda t: todo_move(a, s, t))
    if value is not None:
        return value
    found = next((w for w in s.wants if (f := agent_find(a, w)) is None or fact_holds(f, s)), None)
    if found is not None:
        return MoveClose(want=found)
    news: Turn | None = first(s.receipts) if free(a, s) and s.gone is None else None
    if news is not None:
        return MoveReport(news=news)
    return find_some(agenda(a, s), lambda t: todo_move(a, s, t))


def tell(a: Agent, f: Fact, line: Line, s: State) -> State:
    """Says a line of the configuration."""
    if not fact_ready(f, s.known):
        return s
    inputs = fact_gather(f, s.known)
    tongue = agent_spoken(a, s.known)
    s2 = utter(
        Turn(
            text=fill(tongue, line, inputs),
            line=f.name,
            inputs=inputs,
            roots=roots_of(a, s.known, agent_depth(a), inputs),
            core=fill(tongue, gist(line), inputs),
        ),
        s,
    )
    return replace(s2, news=False, vain=False) if fact_confirms(f) else s2


def perform(a: Agent, now: Time, m: Move, s: State) -> State:
    match m:
        case MoveStart(fact=fact):
            return start(a, now, f, s) if (f := agent_find(a, fact)) is not None else s
        case MoveSkip(fact=fact):
            return skip(a, now, f, s) if (f := agent_find(a, fact)) is not None else s
        case MoveTell(fact=fact):
            value = agent_find(agent_speaking(a, s.known), fact)
            if value is None:
                return s
            match value.how:
                case HowSay(line=line):
                    return tell(a, value, line, s)
                case HowConfirm(line=line):
                    return tell(a, value, line, s)
                case _:
                    return s
        case MoveReport(news=news):
            src = utter(
                replace(
                    news,
                    id=0,
                    who="agent",
                    plain="",
                    hearing="heard",
                    own=False,
                    line=None,
                    inputs=(),
                    roots=(),
                    receipt=True,
                    seen=None,
                ),
                s,
            )
            return replace(src, receipts=s.receipts[1:])
        case MoveClose(want=want):
            return replace(s, wants=tuple(w for w in s.wants if w != want), news=True, due=True)


def drive(a: Agent, now: Time, n: int, s: State) -> State:
    """Does everything that can be done without a model."""
    while True:
        if n == 0:
            return s
        fuel = n - 1
        value = next_move(a, s)
        if value is not None:
            n, s = fuel, perform(a, now, value, s)
            continue
        return s


def urge(a: Agent, f: Fact, s: State) -> State:
    """The user asks again for something that is still in `wants`: they want it done first, tried again, or want
    to be asked again. If it's running right now, they may want it once more, and the model is asked about that when
    it's done. If it needs no yes, it isn't repeated, because there is only the model's word for it.
    """
    if fact_acts(f) and running(f, s):
        if any(agent_is_confirm(a, fact) for fact in fact_needed(f)):
            return replace(
                s, runs=tuple(replace(r, again=True) if r.fact == f.name else r for r in s.runs)
            )
        return refuse(f"{f.name} is being done already.", s)
    left = refused(a, s, f.name)
    return retry(
        a,
        f.name,
        replace(
            s,
            wants=(f.name, *(x for x in s.wants if x != f.name)),
            asked=tuple(q for q in s.asked if q.fact not in left),
        ),
    )


def fact_repeats(f: Fact, s: State) -> bool:
    """Whether the last time this was done was with the values that are known now. Also true if it was never
    done.
    """
    found = next((d for d in s.deeds[::-1] if d.fact == f.name), None)
    return undisturbed(found.inputs, s.known) if found is not None else True


def done_as_is(w: str, s: State) -> bool:
    """Whether this is known or done with values that haven't changed. If an act has used up a choice, that alone
    isn't a change. Otherwise the user would be asked for a second yes when the model notes the request once more
    after the act. If the user has named another choice, that is a change, even if it's too early to note it.
    """
    k = look(s.known, w)
    if k is None:
        return False
    return undisturbed(k.inputs, s.known) and not any(
        any(i.fact == h.fact and not value_reads(i.value, h.value.text) for i in k.inputs)
        for h in s.hints
    )


def doubt(w: str, s: State) -> State:
    """The user may want it once more, or may only have asked about the one that has just been done. The next model call
    sees that it's done, so it can tell.
    """
    return refuse(
        f"{w}"
        + " has been done by now. If they have asked for one more, or for a change that it can make, note want for it again. If they were only talking about this one, leave it.",
        replace(
            s, repeats=(Repeat(fact=w, since=s.next_id), *(r for r in s.repeats if r.fact != w))
        ),
    )


def want(a: Agent, shown: tuple[str, ...], new: bool, sure: bool, w: str, s: State) -> State:
    """The user asks for something. If the engine had given up on it, it's taken up again. If it's done, they
    want it done once more. If the user has said nothing `new`, there is only the model's word for it, and a
    request that the model was already told about (`shown`) is ignored. If it was done while the model was writing,
    the model is asked again. The same goes for an act that the user has already said yes to with the same values: "Am
    I all set?" is often noted as a request, and the user would be asked for another yes. If the model notes it once
    more after that, it is `sure`.
    """
    value: Fact | None = agent_find(a, w) if w in a.can else None
    if value is None:
        return refuse(f"They cannot ask for {w}.", s)
    if not new and (w in shown or (s.leaving and done_as_is(w, s))):
        return s
    if w in shown and w in s.wants:
        return urge(a, value, s)
    if fact_holds(value, s) and not fact_acts(value):
        return s
    if not new and refused(a, s, w):
        return s
    if done_as_is(w, s) and (
        w in shown
        or (new and not sure and any(agent_is_confirm(a, fact) for fact in fact_needed(value)))
    ):
        return doubt(w, s)
    if not new and done_as_is(w, s):
        return refuse(
            f"{w}"
            + " is done already. Leave it, and do not offer to do it once more. Only if they have asked for another one as well, note want again, together with what is different about that one, with their words for it as the quote.",
            s,
        )
    if (
        fact_holds(value, s)
        and not any(agent_is_confirm(a, fact) for fact in fact_needed(value))
        and fact_repeats(value, s)
    ):
        return refuse(f"{w} is done already, with the same values.", s)
    s2 = replace(s, known=forget(s.known, (w,)), wants=(w, *(x for x in s.wants if x != w)))
    left: tuple[str, ...] = (*refused(a, s2, w), *fact_needed(value))
    return retry(
        a,
        w,
        replace(
            s2,
            asked=tuple(q for q in s2.asked if q.fact not in left),
            declined=tuple(q for q in s2.declined if q.fact not in left),
        ),
    )


def idea(a: Agent, shown: tuple[str, ...], w: str, s: State) -> bool:
    """Whether this request is an act without a `confirm` line that is only the model's idea, because the user has
    said nothing since their requests were noted. Nothing would ask the user for a yes before it's done, so they
    have to ask for it themselves first.
    """
    return (
        s.settled
        and w not in shown
        and w not in s.wants
        and not done_as_is(w, s)
        and (
            (f := agent_find(a, w)) is not None
            and (
                w in a.can
                and fact_acts(f)
                and not any(agent_is_confirm(a, fact) for fact in fact_needed(f))
            )
        )
    )


def wish(a: Agent, t: Thought, new: bool, w: str, s: State) -> State:
    """Takes one of the noted requests. If it's only the model's idea, it counts as an offer, but only if the
    user hears what the model says with it.
    """
    if not idea(a, t.wants, w, s):
        sure = any(r.fact == w and r.since <= t.id for r in s.repeats)
        return want(a, t.wants, new or sure, sure, w, s)
    if t.muted:
        return s
    if any(x.id == t.id for x in s.talk):
        return replace(s, offered=(w, *(x2 for x2 in s.offered if x2 != w)))
    return refuse(
        f"They have not asked for {w}"
        + ", so it is not done. Offer it to them, and note want when they accept.",
        s,
    )


def honour(a: Agent, now: Time, s: State) -> State:
    """Starts the act that the user has just agreed to, if there is one. This happens before the rest of the note
    is taken, because the note can change values or hand the conversation over to a person.
    """
    return or_else(
        find_some(
            agenda(a, s),
            lambda t: (
                perform(a, now, MoveStart(fact=t.fact), s) if agreed_to(a, t.fact, s) else None
            )
            if isinstance(t, TodoStart)
            else None,
        ),
        s,
    )


def asked_back(
    a: Agent, before: tuple[Known, ...], asked: tuple[str, ...], s: State
) -> tuple[Input, ...]:
    """The values that the model asks back about, as they were before its note. This only counts if the model has
    said something to the user. Facts that the application supplies are left out, because the user can't confirm
    them with a yes or no.
    """
    if not spoke(s):
        return ()
    return filter_map(
        asked,
        lambda fact: None
        if (f := agent_find(a, fact)) is None or fact_supplied(f)
        else Input(fact=fact, value=k.value, trust=k.trust)
        if (k := look(before, fact)) is not None
        else None,
    )


def hold(new: bool, back: tuple[Input, ...], s: State) -> State:
    """Remembers what the model asks back about, which delays the engine's own question. This works three times
    in a row. As long as the user says nothing `new`, it counts as the same time.
    """
    if not back:
        return replace(s, rechecks=0 if new else s.rechecks)
    return (
        replace(s, recheck=back)
        if not new and s.recheck
        else replace(s, recheck=back, rechecks=s.rechecks + 1)
        if s.rechecks < 3
        else s
    )


def seek(a: Agent, asked: tuple[str, ...], s: State) -> State:
    """Remembers what the model has asked for that is still missing. This doesn't need a limit, because the
    engine can't continue without it anyway.
    """
    return (
        replace(s, sought=tuple(x for x in missing(a, s) if x in asked or x in s.sought))
        if spoke(s)
        else s
    )


def early(a: Agent, s: State, fact: str) -> bool:
    """Whether this is picked from a list that isn't there yet."""
    value = agent_find(a, fact)
    return (
        isinstance(value.how, HowPick)
        and look(s.known, value.how.list) is None
        and not value.secret
        if value is not None
        else False
    )


def item_is_named(i: Item, text: str) -> bool:
    """Whether the text that was noted for a choice names this item, in full or in part."""
    return any(has(name, text) or has(text, name) for name in (i.text, *(r.text for r in i.also)))


def another(a: Agent, n: Note, s: State) -> bool:
    """Whether this note is about the second of two things that the user asked for at once, when only the first
    is done. Older words can count for the second one, but it has to be on the list that they chose from.
    Otherwise the model might repeat something that was about the first one, like "as soon as possible".
    """
    used = tuple(i for d in s.deeds for i in d.inputs if i.fact == n.fact)
    list_ = (
        k.value.items
        if (
            k := next((k2 for k2 in s.known if k2.fact == l), None)
            if (l := map_some(agent_find(a, n.fact), fact_list)) is not None
            else None
        )
        is not None
        else None
    )
    named = tuple(
        i2 for i2 in (list_ if list_ is not None else ()) if item_is_named(i2, n.value.text)
    )
    return (
        len(used) > 0
        and len(named) > 0
        and not any(any(u.value.data == i2.data for u in used) for i2 in named)
        and quoted(s.talk, 0, n.quote)
    )


def hinted(a: Agent, notes: tuple[Note, ...], s: State) -> tuple[Note, ...]:
    """The hints after this note. A hint is dropped once the choice is known."""
    new = tuple(
        n
        for n in notes
        if early(a, s, n.fact) and (quoted(s.talk, s.latest, n.quote) or another(a, n, s))
    )
    return (
        *(
            h
            for h in s.hints
            if look(s.known, h.fact) is None and not any(n.fact == h.fact for n in new)
        ),
        *new,
    )


def consented(a: Agent, shown: tuple[str, ...], s: State, w: str) -> bool:
    """Whether the user has just said yes to a question about this request, and the model already knew about the
    request. If something about it didn't work out, noting it again means more than that yes.
    """
    return (
        w in shown
        and (s.agreed is not None and agent_leads(a, agent_depth(a), w, s.agreed))
        and not any(todo_is_fix(t) for t in plan(a, s, w))
    )


def pass_on(wants: tuple[str, ...], s: State) -> State:
    """The user asks for something else while application code is running. New values are then taken to be for
    the new request.
    """
    return (
        replace(s, runs=tuple(r if r.fact in wants else replace(r, past=True) for r in s.runs))
        if wants
        else s
    )


def notes_named(notes: Notes, t: Thought) -> tuple[str, ...]:
    """The facts in a note that show which way the user wants to go, clearest first. If the model asks for
    something that it wasn't told is missing, that must be because of what the user has just said, so it comes
    first. What it was told is missing comes last, because the model asks for that in any case.
    """
    return (
        *(x for x in notes.asked if x not in t.shown),
        *(n.fact for n in notes.facts),
        *(x for x in notes.asked if x in t.shown),
    )


def was_put(a: Agent, s: State, fact: str) -> bool:
    """Whether the user has been asked this question with the values that are known now, even if they interrupted
    it.
    """
    return any(q.fact == fact and current(lasting(a, q.roots), s.known) for q in s.asked) or any(
        t.line == fact and t.hearing == "cut" and current(lasting(a, t.roots), s.known)
        for t in s.talk
    )


def ahead(a: Agent, s: State) -> bool:
    """Whether the current request only needs a yes that the user hasn't been asked for yet."""
    way = focus(a, s)
    next_ = (
        agent_find(a, w)
        if (w := next((w2 for w2 in s.wants if not any(map(todo_is_stuck, plan(a, s, w2)))), None))
        is not None
        else None
    )
    holds: bool
    if (
        next_ is not None
        and any(agent_is_confirm(a, fact) for fact in fact_needed(next_))
        and not any(isinstance(t, (TodoAsk, TodoOutside, TodoFix)) for t in way)
    ):

        def each(t: Todo) -> bool:
            match t:
                case TodoTell(fact=fact):
                    return not was_put(a, s, fact)
                case TodoSkip():
                    return True
                case TodoStart(fact=fact):
                    return not agent_is_act(a, fact)
                case TodoBusy(fact=fact):
                    return not agent_is_act(a, fact) and not agent_is_confirm(a, fact)
                case _:
                    return False

        holds = any(map(each, way))
    else:
        holds = False
    return holds


def waits(a: Agent, s: State, w: str) -> bool:
    """Whether this request is waiting for the user, or for something that they may have to do."""

    def each(t: Todo) -> bool:
        match t:
            case TodoAsk() | TodoOutside():
                return True
            case TodoFix(fact=fact3, reason=reason):
                return not state_knows(s, fact3, reason, False)
            case TodoTell(fact=fact4):
                return agent_is_confirm(a, fact4)
            case TodoBusy(fact=fact5):
                return agent_is_confirm(a, fact5)
            case _:
                return False

    return any(map(each, plan(a, s, w)))


def part_(a: Agent, notes: Notes, new: bool, asked: bool, s: State) -> State:
    """The model says that the user is leaving. This only counts if the user has said something `new`, or if the
    model was `asked` about it. The quote has to be in what they said last, because models like to say goodbye first
    and then take their own words for the user's. The model may also think that something is done when it isn't. So the
    engine doesn't hang up while it's about to ask a question that the user has never heard. If they've already heard
    it, or if anything else is missing, the model is asked once whether the user really wants to go.
    """
    if notes.bye is None:
        return s
    if not (new or asked) or ahead(a, s):
        return s
    if not asked and not quoted(s.talk, s.latest, notes.bye):
        return refuse(not_theirs(notes.bye), s)
    return (
        refuse(TOO_EARLY, s)
        if new and any(waits(a, s, w) for w in s.wants)
        else replace(s, leaving=True)
    )


def not_left_out(fact: str) -> str:
    """What the model is told when it leaves something out and the user hasn't said so."""
    return (
        f"They have not said that they leave out {fact}"
        + ". Ask them for it, or quote the words in which they said so."
    )


def not_without(fact: str) -> str:
    """What the model is told when it leaves out something that can't be left out."""
    return f"It does not go without {fact}. If they do not want to give it, tell them so."


def agent_spares(a: Agent, fact: str) -> bool:
    """Whether the user can leave this out."""
    return map_some(agent_find(a, fact), fact_blank) is not None


def waive_one(s: State, x: Omission) -> State:
    return replace(
        s,
        known=retire(s.known, (x.fact,)) if stated(s.known, x.fact) is not None else s.known,
        waived=s.waived if x.fact in s.waived else (*s.waived, x.fact),
    )


def waive(a: Agent, without: tuple[Omission, ...], s: State) -> State:
    """Stores what the user doesn't have or doesn't want to say. A value that they gave before no longer counts.
    The quote has to be from what they said last. Otherwise the model could skip something that nobody has asked
    the user for.
    """
    return fold(
        tuple(x for x in without if agent_spares(a, x.fact) and quoted(s.talk, s.latest, x.quote)),
        s,
        waive_one,
    )


def dispute(a: Agent, without: tuple[Omission, ...], asked: tuple[str, ...], s: State) -> State:
    """Tells the model that something doesn't count as left out, but only while it's missing. Models note the
    same omission again and again with the old quote. If they were called again for that, they would ask for
    something that is already settled. There's also nothing to correct if the model has `asked` the user for it in
    the same answer. Once the user has left, they can't be asked or told anything.
    """
    gaps: tuple[str, ...] = () if s.gone is not None else missing(a, s)
    return replace(
        s,
        refused=(
            *s.refused,
            *(
                not_left_out(x.fact) if agent_spares(a, x.fact) else not_without(x.fact)
                for x in without
                if x.fact in gaps and x.fact not in asked
            ),
        ),
    )


def notes_last(notes: Notes) -> Notes:
    """The part of a note that still counts once the user has left. They can't be asked, waited for or handed
    over to a person any more, and nobody needs the answer to a what-if.
    """
    return replace(notes, asked=(), suppose=(), wait=False, human=False, bye=None)


def contented(a: Agent, s: State) -> State:
    """Clears the mistakes and outdated hints once the user has left. They won't say anything again, so the
    engine continues with what it has.
    """
    return replace(s, refused=(), hints=tuple(h for h in s.hints if early(a, s, h.fact)))


def admit(t: Thought, s: State) -> State:
    """If the model has said anything, the user counts as told about the failures that the model was shown."""
    return replace(
        s,
        admitted=(
            *s.admitted,
            *(
                ()
                if t.muted or not any(x.id == t.id for x in s.talk)
                else tuple(Admission(run=run, turn=t.id) for run in t.failed)
            ),
        ),
    )


def take_notes(a: Agent, now: Time, t: Thought, notes: Notes, s: State) -> State:
    notes2 = notes_last(notes) if s.gone is not None else notes
    new = s.unread
    before = s.known
    asked: tuple[str, ...] = () if t.muted else notes2.asked
    named = notes_named(notes2, t)
    s2 = replace(
        s,
        leaning=(*named, *(x for x in s.leaning if x not in named)),
        unread=False,
        offered=s.offered if s.settled else (),
        refused=(*s.refused, *notes2.faults),
        hints=hinted(a, notes2.facts, s),
        lacked=arrived(a, s),
    )
    agreed = tuple(w for w in notes2.want if consented(a, t.wants, s2, w))
    s3 = honour(a, now, s2) if s2.agreed is not None else s2
    s4 = take_all(a, now, notes2.facts, asked, waive(a, notes2.without, s3))
    more = any(w not in t.wants for w in notes2.want)
    s5 = fold(
        tuple(w for w in notes2.want if not (w in agreed or (more and w in t.wants)))[::-1],
        s4,
        lambda s6, w: wish(a, t, new, w, s6),
    )
    s6 = pass_on(notes2.want, s5)
    s7 = fold(notes2.suppose, s6, lambda s8, x2: suppose(a, now, s8, x2))
    s8 = hold(new, asked_back(a, before, asked, s7), s7)
    s9 = dispute(a, notes2.without, asked, seek(a, asked, s8))
    s10 = replace(
        s9,
        wants=tuple(w for w in s9.wants if not (w in notes2.drop and w not in notes2.want)),
        settled=s9.settled or not s9.refused,
        patient=s9.patient or notes2.wait,
        hints=hinted(a, notes2.facts, s9),
    )
    s11 = part_(a, notes2, new, t.parting, s10)
    if notes2.human and a.human:
        return hand_off("they need a person", s11)
    if s11.refused and s11.extra < 2:
        return replace(
            s11, news=True, due=s11.due or not their_turn(a, admit(t, s11)), extra=s11.extra + 1
        )
    return contented(a, s11) if s11.gone is not None else s11


def end_thought(t: Thought, s: State) -> State:
    """The words of the model are complete, and what the user said has been dealt with. The user now counts as
    told about the what-ifs that the model was shown, except for those that another turn is telling them right
    now. If the model's words were cut off or dropped, nothing counts as told.
    """
    spoke = any(x.id == t.id for x in s.talk)
    src = admit(t, s)
    return replace(
        src,
        asides=tuple(
            replace(x2, turn=t.id)
            if not t.muted and x2.text in t.asides and not aside_telling(x2, s)
            else x2
            for x2 in s.asides
        ),
        thought=None,
        news=s.news or (t.muted and t.due),
        unread=False,
        due=s.due or (t.muted and t.due),
        lost=0,
        repeats=tuple(r for r in s.repeats if t.id < r.since),
        out=(*s.out, EffectClose(id=t.id)) if spoke else s.out,
    )


def wrap_up(a: Agent, t: Thought, s: State) -> State:
    """The model call is over. The model gets another turn if something is missing that it didn't ask for, either
    because it couldn't know about it or because it answered without a note. It also gets one if the user has a
    new request that can't be done, because it couldn't know that either. Once the user has left, only a missing
    note counts.
    """
    forgetful = s.unread and not t.noted
    s2 = end_thought(t, s)
    gaps = missing(a, s2)
    hanging = (
        len(gaps) > 0
        and not s2.patient
        and not s2.leaving
        and not t.muted
        and not any(x in t.asked for x in gaps)
        and (forgetful or not any(x in t.shown for x in gaps))
    )
    vain = any(w not in t.wants and any(map(todo_is_stuck, plan(a, s2, w))) for w in s2.wants)
    s3 = (
        (
            s2
            if t.noted
            else replace(s2, news=True, unread=True, extra=s2.extra + 1)
            if hanging and forgetful and s2.extra < 2
            else contented(a, s2)
        )
        if s2.gone is not None
        else replace(s2, news=True, extra=s2.extra + 1)
        if (hanging or vain) and not s2.news and s2.extra < 2
        else s2
    )
    return replace(s3, urged=s3.urged or (s3.news and s3.unanswered and not t.muted))


def untold(turns: tuple[int, ...], s: State) -> State:
    """These turns weren't heard, so the user doesn't know what was in them. A model call that is already running
    was shown them as if they were being said. If it doesn't mention the results in them, that doesn't mean that
    the user knows.
    """
    lost = tuple(x for x in s.asides if any(x.turn == id for id in turns))
    return replace(
        s,
        admitted=tuple(x2 for x2 in s.admitted if x2.turn not in turns),
        asides=tuple(
            replace(x, turn=None) if any(x.turn == id for id in turns) else x for x in s.asides
        ),
        thought=replace(
            s.thought,
            asides=tuple(
                text for text in s.thought.asides if not any(x.text == text for x in lost)
            ),
        )
        if s.thought is not None
        else None,
    )


def withdraw(s: State) -> State:
    """Takes back everything that is waiting to be said, and drops the rest of a model answer that is part of it.
    The engine says it again later if it's still needed. It's recorded as not heard right away, without waiting
    for the output to report it, because the model would otherwise think that the user has heard it.
    """
    left = tuple(t for t in s.talk if t.hearing == "saying")
    return untold(
        tuple(t.id for t in left),
        replace(
            s,
            talk=tuple(t for t in s.talk if t.hearing != "saying"),
            receipts=(*s.receipts, *(t for t in left if t.receipt)),
            thought=replace(
                s.thought, muted=s.thought.muted or any(turn_is_of(t, s.thought.id) for t in left)
            )
            if s.thought is not None
            else None,
            out=(*s.out, EffectHush()),
        ),
    )


def calls(a: Agent, s: State, fact: str) -> bool:
    """Whether something in `always` that depends on this fact can start or be said now."""
    return any(
        agent_leads(a, agent_depth(a), w, fact)
        and any(isinstance(t, (TodoStart, TodoTell)) for t in plan(a, s, w))
        for w in a.always
    )


def alert(s: State) -> State:
    """Takes back the answer and everything that is still waiting to be said, because it was made without knowing
    what the check has found. An open question would be in the way, so it's closed and asked again later.
    """
    s2 = drop_thought(s)
    s3 = withdraw(s2) if audible(s2) and not s2.person else s2
    return replace(s3, question=None, news=True, due=True)


def summoned(a: Agent, s: State) -> bool:
    """Whether something in `always` that a `watch` fact calls for could happen now if there were no answer on its
    way. That's the case if the check found it while the user was still talking.
    """
    after = alert(s)
    holds: bool
    if not s.person and s.gone is None:

        def each(f: Fact) -> bool:
            holds2: bool
            if fact_watched(f) and (
                (k := look(s.known, f.name)) is not None and k.value.data != "false"
            ):

                def each2(w: str) -> bool:
                    holds3: bool
                    if agent_leads(a, agent_depth(a), w, f.name):

                        def each3(t: Todo) -> bool:
                            match t:
                                case TodoStart() | TodoTell():
                                    return todo_move(a, after, t) is not None
                                case _:
                                    return False

                        holds3 = any(map(each3, plan(a, after, w)))
                    else:
                        holds3 = False
                    return holds3

                holds2 = any(map(each2, a.always))
            else:
                holds2 = False
            return holds2

        holds = any(map(each, a.facts))
    else:
        holds = False
    return holds


def proceed(a: Agent, now: Time, s: State) -> State:
    """Continues with a model call once nothing holds it back any more: first with how the reply was read, then
    with its words, then with its note. After a yes the engine goes ahead and the words aren't said, because "All
    done!" would come too early. If a `watch` fact calls for something else first, and nothing of the answer has been said
    yet, the answer is dropped.
    """
    if s.thought is None:
        return s
    t = s.thought
    if not watching(s) and not any(turn_is_of(x, t.id) for x in s.talk) and summoned(a, s):
        return alert(s)
    if thought_held(t) or watching(s):
        return s
    s2 = (
        judge(a, now, t.question, t.reading if t.reading is not None else "other", s)
        if t.question is not None
        else s
    )
    next_ = replace(t, question=None, words="", muted=t.muted or t.reading == "yes")
    s3 = replace(s2, thought=next_)
    s4 = s3 if next_.muted else voice(next_.id, t.words, s3)
    s5 = take_notes(a, now, next_, t.notes, s4) if t.notes is not None else s4
    s6 = replace(s5, thought=replace(s5.thought, notes=None) if s5.thought is not None else None)
    return wrap_up(a, next_, s6) if next_.finished and s6.thought is not None else s6


def on_spoke(call: int, text: str, s: State) -> State:
    if s.thought is None:
        return s
    t = s.thought
    if t.id != call or t.noted or t.muted:
        return s
    return (
        replace(s, thought=replace(t, words=f"{t.words}{text}"))
        if thought_held(t) or watching(s)
        else voice(t.id, text, s)
    )


def on_read(a: Agent, now: Time, call: int, reading: Reading, s: State) -> State:
    if s.thought is None:
        return s
    t = s.thought
    return (
        s
        if t.id != call or t.question is None or t.reading is not None
        else proceed(a, now, replace(s, thought=replace(t, reading=reading)))
    )


def on_noted(a: Agent, now: Time, call: int, notes: Notes, s: State) -> State:
    if s.thought is None:
        return s
    t = s.thought
    return (
        s
        if t.id != call or t.noted
        else proceed(
            a, now, replace(s, thought=replace(t, asked=notes.asked, noted=True, notes=notes))
        )
    )


def on_thought(a: Agent, now: Time, call: int, s: State) -> State:
    return (
        (
            s
            if s.thought.id != call
            else proceed(a, now, replace(s, thought=replace(s.thought, finished=True)))
        )
        if s.thought is not None
        else s
    )


def untaken(a: Agent, s: State) -> bool:
    """Whether the user has said something that no model call has noted yet, that was noted with a mistake, or
    that couldn't be noted until now. Words that the model has declined to answer don't count, because it wouldn't
    help to show them again.
    """
    return (
        (
            s.unread
            and any(
                t.who == "person" and s.latest <= t.id and t.plain != "" and t.id not in s.hidden
                for t in s.talk
            )
        )
        or any(why != TOO_EARLY for why in s.refused)
        or any(look(s.known, h.fact) is None and not early(a, s, h.fact) for h in s.hints)
    )


def untold_failures(a: Agent, s: State) -> tuple[int, ...]:
    """The failed runs that the model is told about now and that the user doesn't know about yet."""
    return tuple(
        x.id
        for x in s.failures
        if not state_knows(s, x.fact, x.reason, False)
        and any(
            any(t == TodoFix(fact=x.fact, reason=x.reason) for t in plan(a, s, w)) for w in s.wants
        )
    )


def think(a: Agent, now: Time, guess: str | None, draft: str, s: State) -> State:
    """Calls the model. If the user's words may be the reply to a question, a separate call reads that. Requests
    that the user has said no to aren't shown as something they want, so that the model can note them if the user
    wants them after all. If the application has supplied something that was missing, that may be what the user
    asked for a moment for, or was asked back about. So this call has to say again whether that is still open.
    """
    question = answered(a, s)
    shown = shelve(a, s)
    mending = mends(a, shown)
    come = arrived(a, s)
    return replace(
        s,
        thought=Thought(
            id=s.next_id,
            since=now,
            guess=guess,
            draft=draft,
            question=question,
            muted=mending,
            mending=mending,
            shown=missing(a, shown),
            wants=shown.wants,
            asides=tuple(x.text for x in s.asides if not aside_told(x, s)),
            failed=untold_failures(a, shown),
            due=s.due,
            parting=TOO_EARLY in s.refused,
            vital=untaken(a, s),
        ),
        news=False,
        due=False,
        refused=(),
        extra=0 if come else s.extra,
        calls=1 if come else s.calls + 1,
        patient=s.patient and not come,
        recheck=tuple(
            i
            for i in s.recheck
            if not any(
                agent_leads(a, agent_depth(a), w, i.fact)
                and any(agent_leads(a, agent_depth(a), w, a2) for a2 in come)
                for w in s.wants
            )
        ),
        lacked=(),
        lull=False,
        next_id=s.next_id + 1,
        out=(
            *s.out,
            EffectThink(
                id=s.next_id,
                prompt=brief(a, shown),
                exchange=question_exchange(question, a, s) if question is not None else None,
            ),
        ),
    )


def is_last(turn: int, s: State) -> bool:
    """Whether the agent has said nothing after this turn."""
    return (x := last(tuple(x2 for x2 in s.talk if x2.who == "agent"))) is not None and x.id == turn


def hear(text: str, plain: str, seen: int | None, s: State) -> State:
    """Adds the user's words to the conversation. If they hadn't seen the question when they started, or have
    heard something else since, their words aren't an answer to it.
    """
    return replace(
        s,
        talk=(*s.talk, Turn(id=s.next_id, who="person", text=text, plain=plain, seen=seen)),
        question=(
            s.question
            if s.question.turn <= (seen if seen is not None else s.question.turn)
            and is_last(s.question.turn, s)
            else None
        )
        if s.question is not None
        else None,
        unread=True,
        settled=False,
        latest=s.latest if s.unread else s.next_id,
        hints=(),
        next_id=s.next_id + 1,
    )


def fresh(a: Agent, now: Time, s: State) -> State:
    """Resets the counts when the user says something. A yes that hasn't been used by then no longer counts."""
    return replace(
        s,
        known=tuple(k for k in s.known if not agent_is_confirm(a, k.fact)),
        asides=tuple(x for x in s.asides if not aside_told(x, s)),
        refused=(),
        extra=0,
        calls=0,
        person=False,
        owed=now + a.pace.first,
        unanswered=True,
        urged=False,
        agreed=None,
        vain=False,
        fillers=0,
        missed=0,
        quiet=None,
        patient=False,
        recheck=(),
        sought=(),
        begged=(*s.begged, *s.sought),
        repeats=(),
        lacked=(),
        nudged=0,
        lull=False,
        leaving=False,
    )


def backdrop(a: Agent, s: State) -> str:
    """What the agent said last, as context for the check for `watch` facts. The words of a `confirm` question
    are left out. They only repeat what the user has already said, and a yes to "The furnace smelled of gas last
    week. Shall I book it?" must not be taken for an alarm.
    """
    value = last(tuple(t for t in s.talk if t.who == "agent"))
    return (
        (
            "(reads back what it is about to do, and asks whether that is right)"
            if (fact := value.line) is not None and agent_is_confirm(a, fact)
            else value.text
        )
        if value is not None
        else ""
    )


def look_out(a: Agent, now: Time, guess: str | None, heard: State, s: State) -> State:
    """Starts a check for `watch` facts, on everything in `heard` that the user has said and that hasn't been
    understood yet.
    """
    if not any(map(fact_watched, a.facts)):
        return s
    return replace(
        s,
        lookouts=(*s.lookouts, Lookout(id=s.next_id, since=now, guess=guess)),
        next_id=s.next_id + 1,
        out=(
            *s.out,
            EffectWatch(
                id=s.next_id,
                exchange=Exchange(
                    question=backdrop(a, heard),
                    reply=" ".join(
                        t.text
                        for t in heard.talk
                        if t.who == "person" and heard.latest <= t.id and t.plain
                    ),
                ),
            ),
        ),
    )


def calm(a: Agent, now: Time, s: State) -> State:
    """Sets every `watch` fact that isn't known yet to `false`."""
    return fold(
        a.facts,
        s,
        lambda s2, f: s2
        if not fact_watched(f) or look(s2.known, f.name) is not None
        else replace(
            s2,
            known=learn(
                s2.known, Known(fact=f.name, value=VALUE_UNSEEN, trust="assumed", since=now)
            ),
        ),
    )


def drop_guesses(s: State) -> State:
    """Cancels the checks that were started on a guess, because the user didn't say that after all."""
    return replace(
        s,
        lookouts=tuple(w for w in s.lookouts if w.guess is None),
        out=(*s.out, *(EffectForget(id=w.id) for w in s.lookouts if w.guess is not None)),
    )


def sign(a: Agent, now: Time, s: State, n: Note) -> State:
    """Stores one of the `watch` facts that a check has found."""
    value = agent_find(a, n.fact)
    if value is None:
        return s
    if not fact_watched(value) or (
        (k := look(s.known, value.name)) is not None and k.value.data == n.value.data
    ):
        return s
    src = n.value
    value2 = replace(src, items=())
    return replace(
        s, known=learn(s.known, Known(fact=value.name, value=value2, trust="assumed", since=now))
    )


def all_clear(s: State) -> State:
    """A `watch` fact no longer applies. An answer that was made before this was known would only confuse the
    user, so the model makes a new one. If the user is already hearing the old one, the new one comes after it.
    """
    heard = s.thought is not None and any(turn_is_of(t, s.thought.id) for t in s.talk)
    src = s if heard else drop_thought(s)
    return replace(src, news=True, due=True)


def heed(a: Agent, now: Time, s: State) -> State:
    """Stores the result of a check as soon as it's certain that the user has said those words. If something in
    `always` can now be done, it comes before any answer. Once the user has left, there is no answer that could be
    in its way.
    """
    w = next((w2 for w2 in s.lookouts if w2.guess is None and w2.found is not None), None)
    if w is None:
        return s
    notes = or_else(w.found, ())
    before = s.known
    s2 = fold(notes, s, lambda s3, n: sign(a, now, s3, n))
    s3 = replace(s2, lookouts=tuple(x for x in s2.lookouts if x.id != w.id))
    new = tuple(
        n
        for n in notes
        if (k.value.data if (k := look(before, n.fact)) is not None else None)
        != (k.value.data if (k := look(s3.known, n.fact)) is not None else None)
    )
    if s3.gone is not None:
        return s3
    if any(n.value.data != "false" and calls(a, s3, n.fact) for n in new):
        return alert(s3)
    return all_clear(s3) if any(n.value.data == "false" for n in new) else s3


def on_sensed(a: Agent, now: Time, id: int, found: tuple[Note, ...], s: State) -> State:
    return proceed(
        a,
        now,
        heed(
            a,
            now,
            replace(
                s,
                lookouts=tuple(
                    replace(w, found=found) if w.id == id and w.found is None else w
                    for w in s.lookouts
                ),
            ),
        ),
    )


def resume(a: Agent, now: Time, t: Turn | None, s: State) -> State:
    """The agent was cut off in turn `t`, but the user didn't want to say anything, so the model continues from
    there. If these were the model's own words, the engine doesn't ask for a yes before that, and takes back what
    is still waiting to be said after them. The user may not have heard what the model asked for, so it has to ask
    again.
    """
    own = t is not None and t.own
    s2 = replace(s, sought=()) if own else s
    if t is not None and (s2.news or s2.extra < 2):
        s3 = withdraw(s2) if own and audible(s2) else s2
        return replace(
            s3,
            news=True,
            due=s3.due or own,
            extra=s3.extra if s3.news else s3.extra + 1,
            owed=now + a.pace.first,
        )
    return replace(s2, owed=now + a.pace.first) if s2.news else s2


def on_noise(a: Agent, now: Time, s: State) -> State:
    """What sounded like the user was only noise."""
    guessed = s.thought is not None and s.thought.guess is not None
    s2 = drop_guesses(drop_thought(s) if guessed else s)
    last_ = (
        (t2 if t2.who == "agent" and t2.hearing == "cut" else None)
        if (t2 := last(s2.talk)) is not None
        else None
    )
    return resume(a, now, last_, replace(s2, person=False))


def thought_fits(t: Thought, text: str, plain: str, question: Question | None) -> bool:
    """Whether the answer that was prepared for a guess can be used for what the user said in the end. If the
    words may be the reply to a question, they have to be exactly the same, including the punctuation.
    """
    return (
        t.guess == plain
        and (t.question.turn if t.question is not None else None)
        == (question.turn if question is not None else None)
        and (t.question is None or t.draft == text)
    )


def on_said(a: Agent, now: Time, text: str, plain: str, seen: int | None, s: State) -> State:
    """The user has finished. If they said what was guessed, the prepared answer is used. Otherwise it's thrown
    away.
    """
    if not plain:
        return on_noise(a, now, s)
    next_ = hear(text, plain, seen, fresh(a, now, s))
    next2 = (
        replace(
            next_,
            lookouts=tuple(
                replace(w, guess=None) if w.guess == plain else w for w in next_.lookouts
            ),
        )
        if any(w.guess == plain for w in next_.lookouts)
        else look_out(a, now, None, next_, drop_guesses(next_))
    )
    next3: State
    if s.thought is not None:
        if thought_fits(s.thought, text, plain, answered(a, next2)) and not s.news:
            next3 = replace(next2, thought=replace(s.thought, guess=None))
        else:
            src = abandon(next2)
            next3 = replace(src, news=True)
    else:
        next3 = replace(next2, news=True)
    return proceed(a, now, heed(a, now, next3))


def on_maybe(a: Agent, now: Time, text: str, plain: str, s: State) -> State:
    """Prepares an answer before it's certain that the user has finished. Its words and its note are held back
    until then.
    """
    s2 = replace(s, person=True)
    heard = hear(text, plain, None, s2)
    if not plain or (
        s2.thought is not None and thought_fits(s2.thought, text, plain, answered(a, heard))
    ):
        return s2
    s3 = drop_guesses(drop_thought(s2))
    s4 = look_out(a, now, plain, hear(text, plain, None, s3), s3)
    next_ = think(a, now, plain, text, hear(text, plain, None, s4))
    return replace(
        next_,
        talk=s4.talk,
        question=s4.question,
        unread=s4.unread,
        latest=s4.latest,
        hints=s4.hints,
    )


def on_pressed(a: Agent, now: Time, yes: bool, turn: int, s: State) -> State:
    """The user has pressed a button, so no model has to read the reply. But if they've also written something that
    hasn't been read yet, such as "make it three o'clock", a yes to the old question could be wrong. Then the words
    decide: they're read first, and if they weren't a yes, the question is asked again.
    """
    value = (s.question if s.question.turn == turn else None) if s.question is not None else None
    if value is None:
        return s
    written = s.unread and question_replied(value, s)
    s2 = abandon(hear("[yes]" if yes else "[no]", "", None, fresh(a, now, s)))
    if yes and written:
        return replace(s2, news=True)
    if yes:
        src = grant(a, now, "verified", value, s2)
        return replace(src, news=s2.due, unread=False)
    src = shelve(a, decline(value, s2))
    return replace(src, news=True)


def ask(t: Turn, f: Fact, s: State) -> State:
    """The user has heard a question. If they've already answered while the agent was still talking, that answer
    is read now.
    """
    q = Question(turn=t.id, text=t.text, fact=f.name, inputs=t.inputs, roots=t.roots)
    s2 = replace(s, asked=(*s.asked, q))
    if not is_last(t.id, s2):
        return s2
    if question_replied(q, s2):
        src = abandon(s2)
        return replace(src, question=q, news=True, unread=True)
    return replace(s2, question=q)


def reached(a: Agent, now: Time, t: Turn, all_: bool, s: State) -> State:
    """The user has heard all of a line or, if `all` isn't set, the part up to its last value. The text of `t` is
    what they heard.
    """
    value = agent_find(a, t.line) if t.line is not None else None
    if value is None:
        return s
    match value.how:
        case HowConfirm():
            return ask(t, value, s)
        case HowSay():
            if all_ and current(t.inputs, s.known):
                return replace(
                    s,
                    known=learn(
                        s.known,
                        Known(
                            fact=value.name,
                            value=Value(data="true", text="told"),
                            trust="verified",
                            inputs=t.inputs,
                            since=now,
                        ),
                    ),
                )
            return s
        case _:
            return s


def on_heard(a: Agent, now: Time, id: int, s: State) -> State:
    """The user has heard this turn. Turns never overlap, so everything before it has been played as well."""
    found = next((t for t in s.talk if t.id == id and t.hearing == "saying"), None)
    if found is None:
        return s
    before = take_while(s.talk, lambda x: x.id != id)
    return reached(
        a,
        now,
        found,
        True,
        replace(
            s,
            talk=tuple(
                replace(x, hearing="heard")
                if x.hearing == "saying" and (x.id == id or any(y.id == x.id for y in before))
                else x
                for x in s.talk
            ),
            missed=0,
        ),
    )


def unasked(t: Turn, text: str, s: State) -> State:
    """If the user has heard none of the model's words, they haven't been asked anything either."""
    return replace(s, recheck=(), sought=()) if t.own and not text else s


def on_cut(a: Agent, now: Time, id: int, text: str, s: State) -> State:
    """The agent was cut off, by the user or by something else. If the user said nothing, this is counted,
    because the agent might otherwise repeat the same thing forever. The rest of a reply that was cut off isn't
    said, because there would be a gap in it.
    """
    t = next((t2 for t2 in s.talk if t2.id == id and t2.hearing == "saying"), None)
    if t is None:
        return s
    through = has(text, t.core)
    theirs = any(x.who == "person" for x in take_while(s.talk[::-1], lambda x: x.id != id))
    s2 = replace(
        s,
        talk=tuple(
            replace(x, text=text, hearing="cut") if x.id == id and x.hearing == "saying" else x
            for x in s.talk
        )
        if text
        else tuple(x for x in s.talk if not (x.id == id and x.hearing == "saying")),
        receipts=(*s.receipts, t) if t.receipt and not through else s.receipts,
        unanswered=s.unanswered or not text,
    )
    s3 = untold((id,), reached(a, now, replace(t, text=text), False, s2) if through else s2)
    s4 = unasked(t, text, s3)
    if s4.person:
        return replace(s4, news=True, due=True) if t.own and not text else s4
    broke = s4.thought is not None and turn_is_of(t, s4.thought.id)
    s5 = replace(
        s4,
        thought=(replace(s4.thought, muted=True) if broke else s4.thought)
        if s4.thought is not None
        else None,
        missed=s4.missed + 1,
    )
    if theirs:
        return s5
    if s5.unread and not broke:
        if t.own:
            src = drop_thought(s5)
            return replace(src, news=True, due=True)
        return s5
    return resume(a, now, t, s5)


def finish(a: Agent, now: Time, f: Fact, w: Work, r: Run, value: Value, s: State) -> State:
    """An act is done. It stays done until the user gives or chooses other values for it. If a lookup or the
    application now says something else, it isn't done again, because the act itself may have caused that. The
    request stays open only if the user gave other values that weren't for something else. If they seem to have asked
    for it once more while it was running, the model is asked whether they did. The list that they chose from is out of
    date, and so is their choice, unless they've chosen something else by now.
    """
    theirs = tuple(
        i
        for i in lasting(a, r.roots)
        if not ((g := agent_find(a, i.fact)) is not None and fact_guessed(g))
    )
    same = undisturbed(theirs, s.known)
    over = same or (r.past and not r.again)
    known: tuple[Known, ...] = (
        learn(
            s.known,
            Known(fact=f.name, value=value, trust="verified", inputs=theirs, since=now, firm=True),
        )
        if same
        else s.known
    )
    done = (
        w2.done
        if (
            w2 := fact_work(g)
            if (g := agent_find(agent_speaking(a, s.known), f.name)) is not None
            else None
        )
        is not None
        else w.done
    )
    tongue = agent_spoken(a, s.known)
    old = work_outdates(w, a)
    chosen = tuple(
        g2.name
        for g2 in a.facts
        if any(fact_picks_from(g2, fact) for fact in old)
        and any(
            i.fact == g2.name
            and any(k.fact == g2.name and k.value.data == i.value.data for k in s.known)
            for i in r.inputs
        )
    )
    all_: tuple[Input, ...] = (*r.inputs, Input(fact=f.name, value=value, trust="verified"))
    stale = tuple(x for x in old if not ((g := agent_find(a, x)) is not None and fact_supplied(g)))
    s2 = replace(
        s,
        known=retire(known, (*stale, *chosen)),
        wants=tuple(w3 for w3 in s.wants if w3 != f.name) if over else s.wants,
        runs=tuple(
            x2 for x2 in s.runs if x2.aside or agent_is_act(a, x2.fact) or x2.fact not in old
        ),
        deeds=(*s.deeds, Deed(fact=f.name, inputs=r.inputs, value=value, since=now)),
        receipts=(
            *s.receipts,
            Turn(text=fill(tongue, done, all_), core=fill(tongue, gist(done), all_), receipt=True),
        )
        if done
        else s.receipts,
    )
    if same and r.again:
        src = doubt(f.name, s2)
        return replace(src, news=True, due=True)
    return s2


def aside_line(a: Agent, tongue: str | None, r: Run, result: str) -> str:
    """The result of a what-if, as the model is told."""
    return (
        f"{r.fact} with "
        + ", ".join(
            value_text_in(i.value, tongue)
            for i in r.inputs
            if not agent_is_secret(a, i.fact) and not agent_is_confirm(a, i.fact)
        )
        + f": {result}"
    )


def run_about(r: Run, a: Agent) -> bool:
    """Whether this is a lookup for something the user said, and isn't only there for an act in `always` that
    runs in the background.
    """
    return (
        not agent_is_act(a, r.fact)
        and not agent_quiet(a, r.fact)
        and any(i.trust == "heard" for i in r.inputs)
    )


def fact_closes(f: Fact, a: Agent, s: State) -> bool:
    """Whether the act has a `done` line in the language of the conversation."""
    return (
        w := fact_work(g)
        if (g := agent_find(agent_speaking(a, s.known), f.name)) is not None
        else None
    ) is not None and len(w.done) > 0


def matters(a: Agent, s: State, r: Run) -> bool:
    """Whether the conversation was waiting for this, or the user should be told about it. The model isn't called
    for work that runs in the background.
    """
    return (
        r.aside
        or awaited(a, s, r.fact)
        or run_about(r, a)
        or (agent_is_act(a, r.fact) and r.fact not in a.always)
    )


def expected(a: Agent, s: State, r: Run) -> bool:
    """Whether the user is waiting for this result. If it was already looked up since they last spoke, it's only
    looked up again because something has changed in the application, and the user doesn't know about that.
    """
    return (
        r.aside
        or (agent_is_act(a, r.fact) and r.fact not in a.always)
        or (
            awaited(a, s, r.fact)
            and not any(k.fact == r.fact and s.latest < k.turn for k in s.known)
            and not any(x.fact == r.fact and s.latest < x.id for x in s.failures)
        )
    )


def run_failed(r: Run, reason: str, broke: bool) -> Failure:
    return Failure(
        id=r.id,
        fact=r.fact,
        inputs=r.inputs,
        roots=r.roots,
        reason=reason,
        broke=broke,
        aside=r.aside,
    )


def run_failures(r: Run, outcome: Outcome) -> tuple[Failure, ...]:
    """The failure to remember, if application code didn't return a result."""
    match outcome:
        case OutcomeOk():
            return ()
        case OutcomeNo(reason=reason, tell=tell, stale=stale, free=free):
            src = run_failed(r, reason, False)
            value = replace(
                src, free=free, worded=tell != "" and not r.aside, stale=() if r.aside else stale
            )
            return (value,)
        case OutcomeBroke(reason=reason):
            return (run_failed(r, reason, True),)


def set_aside(a: Agent, r: Run, result: str, s: State) -> State:
    """Keeps the result of a what-if until the user has heard it."""
    return replace(
        s,
        asides=(
            *(x for x in s.asides if not (x.fact == r.fact and x.inputs == r.inputs)),
            Aside(
                fact=r.fact,
                inputs=r.inputs,
                text=aside_line(a, agent_spoken(a, s.known), r, result),
            ),
        ),
        due=True,
    )


def unsure(a: Agent, known: tuple[Known, ...], r: Run) -> tuple[Turn, ...]:
    """The `unsure` line of an act, for when nobody can tell whether it was done."""
    value = (
        fact_work(f) if (f := agent_find(agent_speaking(a, known), r.fact)) is not None else None
    )
    if value is None:
        return ()
    if r.aside or not value.act or not value.unsure:
        return ()
    tongue = agent_spoken(a, known)
    return (
        Turn(
            text=fill(tongue, value.unsure, r.inputs),
            core=fill(tongue, gist(value.unsure), r.inputs),
            receipt=True,
        ),
    )


def turn_down(a: Agent, r: Run, reason: str, tell: str, stale: tuple[str, ...], s: State) -> State:
    """Application code has said no. The user hears the words in `tell`, and the facts in `stale` no longer
    count, except for those that the application supplies, which are always up to date. If `tell` is empty, the
    model is told the reason, so that it knows why something is gone that was known before.
    """
    old = tuple(x for x in stale if not ((g := agent_find(a, x)) is not None and fact_supplied(g)))
    s2 = set_aside(a, r, reason, s) if not tell and old else s
    return replace(
        s2,
        known=retire(s2.known, old),
        runs=tuple(
            x2 for x2 in s2.runs if x2.aside or agent_is_act(a, x2.fact) or x2.fact not in old
        ),
        receipts=(*s2.receipts, Turn(text=tell, core=tell, receipt=True)) if tell else s2.receipts,
    )


def fact_tells(f: Fact, a: Agent, value: Value, before: State, after: State) -> bool:
    """Whether this result has something in it that the user hasn't heard. A list tells them nothing if they've
    already chosen from it, and neither does a value that is secret or the same as before.
    """
    picks = tuple(g for g in a.facts if fact_picks_from(g, f.name))
    return (
        not f.secret
        and not any(k.fact == f.name and k.value.data == value.data for k in before.known)
        and (not picks or not value.items or any(g.name in missing(a, after) for g in picks))
    )


def found(a: Agent, now: Time, f: Fact, r: Run, value: Value, was: State, s: State) -> State:
    """Stores the result of a lookup. The model isn't called for it if it would only ask the same thing again.
    `was` is the state in which the lookup was still running.
    """
    same = next((k for k in s.known if k.fact == f.name and k.value.data == value.data), None)
    next_ = (
        replace(
            s,
            known=learn(
                s.known,
                Known(
                    fact=f.name,
                    value=value,
                    trust="verified",
                    inputs=r.inputs,
                    since=now,
                    turn=same.turn if same is not None else s.next_id,
                ),
            ),
        )
        if current(r.inputs, s.known)
        else s
    )
    return replace(
        next_,
        news=s.news
        or (matters(a, was, r) and (not their_turn(a, next_) or fact_tells(f, a, value, s, next_))),
        unanswered=s.unanswered or (expected(a, was, r) and same is None),
        urged=s.urged and not (expected(a, was, r) and same is None),
    )


def on_ran(a: Agent, now: Time, id: int, outcome: Outcome, s: State) -> State:
    found2 = next((r for r in s.runs if r.id == id), None)
    if found2 is None:
        return s
    value = agent_find(a, found2.fact)
    looked: bool
    if value is not None and isinstance(outcome, OutcomeOk):
        f = value
        looked = not found2.aside and (
            not fact_acts(f) or (s.leaving and not found2.again and fact_closes(f, a, s))
        )
    else:
        looked = False
    s2 = replace(
        s,
        runs=tuple(x3 for x3 in s.runs if x3.id != id),
        failures=(*(x4 for x4 in s.failures if x4.id != id), *run_failures(found2, outcome)),
        news=s.news or (matters(a, s, found2) and not looked),
        unanswered=s.unanswered or (expected(a, s, found2) and not looked),
        urged=s.urged and not (expected(a, s, found2) and not looked),
    )
    f2 = agent_find(a, found2.fact)
    if f2 is not None and isinstance(outcome, OutcomeOk):
        value2 = outcome.value
        if found2.aside:
            return set_aside(
                a,
                found2,
                "known" if f2.secret else value_text_in(value2, agent_spoken(a, s2.known)),
                s2,
            )
        value3 = fact_work(f2)
        if value3 is None:
            return s2
        if value3.act:
            return finish(a, now, f2, value3, found2, value2, s2)
        return found(a, now, f2, found2, value2, s, s2)
    if isinstance(outcome, OutcomeNo):
        reason = outcome.reason
        tell = outcome.tell
        stale = outcome.stale
        return (
            set_aside(a, found2, reason, s2)
            if found2.aside
            else turn_down(a, found2, reason, tell, stale, s2)
        )
    if found2.aside:
        return set_aside(a, found2, "it could not be looked up", s2)
    return s2 if found2.late else replace(s2, receipts=(*s2.receipts, *unsure(a, s2.known, found2)))


def declines(s: State) -> int:
    """How many of the user's last turns in a row the model has declined to answer."""
    return len(
        take_while(tuple(t for t in s.talk[::-1] if t.who == "person"), lambda t: t.id in s.hidden)
    )


def pending(a: Agent, s: State) -> bool:
    """Whether the conversation is waiting for application code."""
    return any(
        not r.late and (r.aside or awaited(a, s, r.fact) or (s.leaving and agent_is_act(a, r.fact)))
        for r in s.runs
    )


def content(s: State) -> bool:
    """Whether the user has no more requests, and the last thing they heard was a result."""
    return (
        not s.unread
        and not s.news
        and not s.due
        and not s.wants
        and ((t := last(s.talk)) is not None and t.receipt)
    )


def excuse(a: Agent, final: bool, s: State) -> State:
    """There is no answer from the model. The agent says so, and nothing is changed until the user has been
    understood. If the user had said yes, the engine has already gone ahead, and they don't have to say it again.
    If the calls failed, what else the user said may still be missing. If the model declined, the user may not
    have heard the result of the act. In these cases the model is called again.
    """
    first_ = s.unread
    s2 = replace(s, unread=s.unread and s.agreed is None)
    if final and first_ and s2.agreed is not None:
        return replace(s2, news=s2.news or s2.due)
    if s2.agreed is not None and pending(a, s2):
        return s2
    if s2.agreed is not None and s2.extra < 2 and final != content(s2):
        return replace(s2, news=True, extra=s2.extra + 1)
    if content(s2):
        return s2
    src = apologize(a, s2)
    s3 = replace(src, news=False)
    return (
        hand_off("the model does not answer", s3)
        if a.human and (4 <= s3.lost or 4 <= declines(s3))
        else s3
    )


# How long the engine waits before it calls the model again after two failed calls, once the user has
# left.
PAUSE: Time = 5000


def on_lost(a: Agent, now: Time, call: int, declined: bool, s: State) -> State:
    """The model call failed. It's made once more, unless the model declined to answer. In that case the user's
    last words aren't shown to it again. Once the user has left, they can't repeat what they said, so the model is
    called again for as long as there is time.
    """
    if s.thought is None:
        return s
    t = s.thought
    if t.id != call:
        return s
    final = declined and t.guess is None
    news = s.news
    if t.mending and s.gone is None:
        src = drop_thought(s)
        return replace(src, news=news)
    s2 = drop_thought(s)
    s3 = replace(
        s2,
        hidden=(*s2.hidden, *(x.id for x in s2.talk if x.who == "person" and s2.latest <= x.id))
        if final
        else s2.hidden,
        lost=s2.lost if declined else s2.lost + 1,
        hints=() if final else s2.hints,
    )
    if s3.gone is not None:
        return replace(
            s3,
            news=True,
            unread=s3.unread or (t.vital and not final),
            quiet=None if s3.lost < 2 else now + PAUSE,
        )
    return (
        replace(s3, news=True)
        if (not final and s3.lost < 2) or s3.person
        else excuse(a, final, replace(s3, news=news))
    )


def on_moved(a: Agent, f: Fact, same: bool, s: State, next_: State) -> State:
    """The application has supplied another value for `f`, or taken it back. If one of the user's requests
    depends on it, the model is called.
    """
    if same or not any(agent_leads(a, agent_depth(a), w, f.name) for w in s.wants):
        return next_
    return replace(
        next_, news=True, lacked=(*s.lacked, *(x for x in lacking(a, s) if x not in s.lacked))
    )


def on_told(a: Agent, now: Time, fact: str, value: Value | None, s: State) -> State:
    """The application supplies the value of a `given` fact, or takes it back."""
    value2 = agent_find(a, fact)
    if value2 is None:
        return s
    if isinstance(value2.how, HowGiven) and value is not None:
        v = value
        same = (
            (k if k.value.data == v.data else None)
            if (k := look(s.known, value2.name)) is not None
            else None
        )
        return on_moved(
            a,
            value2,
            same is not None,
            s,
            replace(
                s,
                known=learn(
                    s.known,
                    Known(
                        fact=value2.name,
                        value=v,
                        trust="verified",
                        since=now,
                        turn=same.turn if same is not None else s.next_id,
                    ),
                ),
            ),
        )
    if isinstance(value2.how, HowGiven) and value is None:
        return on_moved(
            a,
            value2,
            look(s.known, value2.name) is None,
            s,
            replace(s, known=forget(s.known, (value2.name,))),
        )
    return s


# How long the engine works on the user's last words after they've left.
LAST_WORDS: Time = 30000


def depart(limit: Time, s: State) -> State:
    """The user has left. Anything that was still on its way to them counts as not heard. If they were talking,
    the host still reports what they had said so far.
    """
    s2 = replace(s, gone=limit)
    s3 = withdraw(s2) if audible(s2) else s2
    return replace(s3, news=s3.news or (s3.unread and s3.thought is None), quiet=None)


def wane(now: Time, s: State) -> State:
    """Once the user has left, a model call is only useful for noting what they said, and there is a time limit
    for that. The question whether they really want to leave is dropped.
    """
    if s.gone is None:
        return s
    if s.gone <= now:
        src = abandon(s)
        return replace(src, over=True)
    s2 = replace(s, refused=tuple(why for why in s.refused if why != TOO_EARLY))
    return (
        s2
        if s2.thought is None
        or (s2.thought.vital and not (s2.thought.noted and s2.thought.notes is None))
        else abandon(s2)
    )


def absorb(a: Agent, now: Time, e: Event, s: State) -> State:
    match e:
        case EventBegin():
            return utter(Turn(text=agent_speaking(a, s.known).opening), calm(a, now, s))
        case EventSpeaking():
            s2: State
            if s.gone is not None:
                s2 = s
            else:
                src = drop_guesses(drop_thought(s))
                s2 = replace(src, person=True, owed=None, quiet=None)
            return replace(s2, out=(*s2.out, EffectHush())) if audible(s2) else s2
        case EventMaybe(text=text, plain=plain):
            return s if s.gone is not None else on_maybe(a, now, text, plain, s)
        case EventSaid(text=text, plain=plain, seen=seen):
            return on_said(a, now, text, plain, seen, s)
        case EventPressed(yes=yes, turn=turn):
            return on_pressed(a, now, yes, turn, s)
        case EventHeard(id=id):
            return on_heard(a, now, id, s)
        case EventCut(id=id, text=text):
            return on_cut(a, now, id, text, s)
        case EventSpoke(call=call, text=text):
            return on_spoke(call, text, s)
        case EventRead(call=call, reading=reading):
            return on_read(a, now, call, reading, s)
        case EventNoted(call=call, notes=notes):
            return on_noted(a, now, call, notes, s)
        case EventSensed(lookout=id, found=found):
            return on_sensed(a, now, id, found, s)
        case EventThought(call=call):
            return on_thought(a, now, call, s)
        case EventLost(call=call, declined=declined):
            return on_lost(a, now, call, declined, s)
        case EventRan(run=id, outcome=outcome):
            return on_ran(a, now, id, outcome, s)
        case EventTold(fact=fact, value=value):
            return on_told(a, now, fact, value, s)
        case EventFinish(text=text):
            s2 = utter(Turn(text=text), abandon(s))
            return replace(s2, over=True, out=(*s2.out, EffectLeave()))
        case EventGone(at_once=at_once):
            return (
                depart(now, s)
                if at_once
                else s
                if s.gone is not None
                else depart(now + LAST_WORDS, s)
            )
        case EventResumed():
            s2 = replace(s, gone=now + LAST_WORDS if s.gone is not None else None)
            v = drop_thought(s2)
            return replace(
                v,
                runs=tuple(replace(r, since=now) for r in v.runs),
                lookouts=tuple(replace(w, since=now) for w in v.lookouts),
                news=v.news or s2.thought is not None,
                owed=None,
                quiet=None,
            )
        case EventTick():
            return s


def expire(a: Agent, now: Time, s: State) -> State:
    """Removes everything that has expired."""
    return replace(
        s,
        known=tuple(
            k
            for k in s.known
            if (d := f.lasts if (f := agent_find(a, k.fact)) is not None else None) is None
            or now <= k.since + d
        ),
    )


def run_due(r: Run, a: Agent) -> Time:
    """The time at which the engine stops waiting for this run."""
    return r.since + or_else(
        w.limit
        if (w := fact_work(f) if (f := agent_find(a, r.fact)) is not None else None) is not None
        else None,
        a.pace.limit,
    )


def overdue(a: Agent, now: Time, s: State) -> State:
    """Stops waiting for anything that takes too long: application code, checks for `watch` facts, and the
    model.
    """
    late = tuple(r for r in s.runs if not r.late and run_due(r, a) <= now)
    s2 = (
        replace(
            s,
            runs=tuple(replace(r, late=True) if run_due(r, a) <= now else r for r in s.runs),
            failures=(*s.failures, *(run_failed(r, "it took too long", True) for r in late)),
            receipts=(*s.receipts, *(part for r in late for part in unsure(a, s.known, r))),
            news=s.news or any(matters(a, s, r) for r in late),
            unanswered=s.unanswered or any(expected(a, s, r) for r in late),
            urged=s.urged and not any(expected(a, s, r) for r in late),
        )
        if late
        else s
    )
    s3 = fold(
        tuple(r for r in late if r.aside), s2, lambda s4, r: set_aside(a, r, "it took too long", s4)
    )
    slow = tuple(w for w in s3.lookouts if not w.late and w.since + a.pace.watch <= now)
    s4 = (
        proceed(
            a,
            now,
            replace(
                s3,
                lookouts=tuple(
                    replace(w, late=True) if w.since + a.pace.watch <= now else w
                    for w in s3.lookouts
                ),
                out=(*s3.out, *(EffectMissed(id=w.id) for w in slow)),
            ),
        )
        if slow
        else s3
    )
    if s4.thought is not None:
        return (
            on_lost(a, now, s4.thought.id, False, s4)
            if s4.thought.since + a.pace.limit <= now
            else s4
        )
    return s4


def coming(a: Agent, s: State) -> bool:
    """Whether there are still results to come about what the user said, so that it's too early to answer."""
    return pending(a, s) or any(not r.late and run_about(r, a) for r in s.runs)


def filler(a: Agent, s: State) -> State:
    """Breaks the silence with a `wait` line or a filler. That isn't an answer, so the user still gets one
    later.
    """
    s2 = replace(s, owed=None)
    untold = next(
        (
            r
            for r in s2.runs
            if not r.told
            and not r.late
            and not r.aside
            and awaited(a, s2, r.fact)
            and fill(
                agent_spoken(a, s2.known),
                w.wait
                if (
                    w := fact_work(f)
                    if (f := agent_find(agent_speaking(a, s2.known), r.fact)) is not None
                    else None
                )
                is not None
                else (),
                r.inputs,
            )
        ),
        None,
    )
    next_: State
    if untold is not None:
        next_ = tell_wait(a, untold, s2)
    else:
        fillers = agent_speaking(a, s2.known).fillers
        text = or_else(first(fillers[mod(s2.filled, len(fillers)) :]), "")
        src = utter(Turn(text=text), s2)
        next_ = replace(src, fillers=s2.fillers + 1, filled=s2.filled + 1)
    return replace(next_, unanswered=s2.unanswered)


def nudge(a: Agent, now: Time, s: State) -> State:
    """Nobody has said anything for a while, so the model checks in, or says goodbye."""
    return think(
        a,
        now,
        None,
        "",
        replace(s, quiet=None, nudged=s.nudged + 1, lull=True, leaving=a.pace.nudges <= s.nudged),
    )


def owing(a: Agent, s: State) -> bool:
    """Whether the user is waiting for an answer. They aren't if they asked for a moment or if it's their turn to
    answer.
    """
    return s.unanswered and not s.patient and not awaiting(a, s) and not their_turn(a, s)


def idle(a: Agent, now: Time, s: State) -> State:
    """Nobody is talking, and there's nothing to do. If the user is still waiting for an answer, the agent says
    its `fallback` and doesn't hang up yet, because the user may want to continue. If it has no `fallback`,
    there's no reason to wait.

    When the agent hangs up, something that the user said may still not have been checked for `watch` facts, because
    the checks have failed so far. Then the conversation isn't over yet. The host reports `gone`, and there's some
    time left to check it.
    """
    if owing(a, s) and not unheard(s) and agent_speaking(a, s.known).fallback:
        src = apologize(a, s)
        return replace(src, leaving=False)
    if s.leaving:
        return replace(s, over=not s.lookouts, out=(*s.out, EffectLeave()))
    if a.pace.quiet == 0:
        return s
    if s.quiet is None:
        slow = s.patient or any(
            (f := agent_find(a, x)) is not None and f.slow for x in missing(a, s)
        )
        return replace(s, quiet=now + (4 * a.pace.quiet if slow else a.pace.quiet))
    return nudge(a, now, s) if s.quiet <= now else s


def watch(a: Agent, now: Time, s: State) -> State:
    """Checks how long it has been silent. While it's the user's turn to say yes or no, the agent doesn't have to
    say anything, even if the model call isn't over yet.
    """
    if (
        s.person
        or audible(s)
        or (s.thought is not None and asking(a, s) and settled(s))
        or (s.thought is not None and s.thought.mending)
    ):
        return s
    if s.thought is not None or (
        not asking(a, s) and (pending(a, s) or (s.unanswered and coming(a, s)))
    ):
        if s.owed is None:
            return replace(s, owed=now + a.pace.again * max(1, s.fillers))
        return filler(a, s) if s.owed <= now else s
    return idle(a, now, replace(s, owed=None))


def alarm(a: Agent, now: Time, s: State) -> Time | None:
    """The next time at which something has to happen. Times that have already passed are left out: they've been
    dealt with, or are waiting for something else.
    """
    start: Time | None = None
    return fold(
        tuple(
            t2
            for t2 in (
                *to_list(s.owed),
                *to_list(s.quiet),
                *to_list(s.gone),
                *(run_due(r, a) for r in s.runs if not r.late),
                *(w.since + a.pace.watch for w in s.lookouts if not w.late),
                *(t.since + a.pace.limit for t in to_list(s.thought)),
            )
            if now < t2
        ),
        start,
        lambda soonest, t2: min(t2, soonest if soonest is not None else t2),
    )


def curious(a: Agent, s: State) -> bool:
    """Whether it's time to call the model. It isn't called while lookups are still running, unless the user has
    said something in the meantime. The number of calls is limited, because every note can lead to more news.
    """
    return (
        s.news
        and s.thought is None
        and not s.person
        and (s.calls < 8 or len(arrived(a, s)) > 0)
        and (s.unread or (not awaiting(a, s) and not coming(a, s)))
    )


def forgotten(a: Agent, s: State) -> bool:
    """Whether the user is waiting for an answer and none is coming: the model has said nothing, and the engine
    has nothing to say or do either.
    """
    return (
        owing(a, s)
        and not s.urged
        and not s.news
        and s.thought is None
        and not s.person
        and not audible(s)
        and not coming(a, s)
    )


def wind_up(a: Agent, now: Time, s: State) -> State:
    """The user has left. The model is called for anything that it hasn't noted yet. The conversation is over as
    soon as there's nothing left to do about what the user said.
    """
    s2 = replace(s, owed=None)
    running = any(not r.aside and (not r.late or agent_is_act(a, r.fact)) for r in s2.runs)
    asks = s2.news and s2.thought is None and s2.calls < 8 and untaken(a, s2)
    if s2.person:
        return s2
    if asks and (s2.unread or not running) and (s2.quiet is None or s2.quiet <= now):
        return think(a, now, None, "", replace(s2, quiet=None))
    return (
        s2 if asks or running or s2.thought is not None or s2.lookouts else replace(s2, over=True)
    )


def attend(a: Agent, now: Time, s: State) -> State:
    """What to do next while the user is still there."""
    s2 = replace(s, unanswered=True) if balked(a, s) else s
    s3 = replace(s2, news=True, urged=True) if forgotten(a, s2) else s2
    s4 = think(a, now, None, "", s3) if curious(a, s3) else s3
    return watch(a, now, s4)


def rest(a: Agent, now: Time, s: State) -> State:
    s2 = wind_up(a, now, s) if s.gone is not None else attend(a, now, s)
    return (
        s2
        if s2.over
        else replace(s2, out=(*s2.out, EffectWake(time=t)))
        if (t := alarm(a, now, s2)) is not None
        else s2
    )


def step(a: Agent, now: Time, e: Event, s: State) -> State:
    s2 = replace(s, out=())
    if s2.over:
        return on_ran(a, now, e.run, e.outcome, s2) if isinstance(e, EventRan) else s2
    s3 = wane(now, overdue(a, now, absorb(a, now, e, expire(a, now, s2))))
    if s3.over:
        return s3
    s4 = give_up(a, s3)
    return rest(a, now, drive(a, now, 3 * len(a.facts) + len(s4.receipts) + len(s4.wants) + 4, s4))
