# Generated from core/ by `lake exe render`. Don't edit it.

"""# What an agent is

An agent is a list of facts. Each fact says how the engine gets its value and what it `needs` first. There is
nothing else to configure about the flow of a conversation: the engine starts from what the user wants and
works backwards through the needs to find the next step, the way `make` works backwards from a target.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Literal, TypeAlias

from .._prelude import filter_map, fold, map_some, or_else, replace, unreachable
from .order import Links, unseen, web_order


# A time or a duration in milliseconds. The core has no clock: the host passes the current time with every
# event.
Time: TypeAlias = int


@dataclass(frozen=True, slots=True, kw_only=True)
class Rendering:
    """The text of a value in one of the agent's other languages."""

    # The `data` of the language, as in `Tongue`.
    language: str
    text: str


def rendering_pick(tongue: str | None, text: str, also: tuple[Rendering, ...]) -> str:
    """The text for the language `tongue`. `None` stands for the agent's first language. If there is no text for
    `tongue`, this returns the one in the first language.
    """
    return (
        r.text
        if (
            r := next((r2 for r2 in also if r2.language == tongue), None)
            if tongue is not None
            else None
        )
        is not None
        else text
    )


@dataclass(frozen=True, slots=True, kw_only=True)
class Item:
    """An item of a list that the user can choose from. All items of a list have different texts."""

    # The value that application code receives, as JSON text. The core only compares it for equality and never
    # parses it.
    data: str
    # The text that is said to the user and shown to the model.
    text: str
    # The number in ten-thousandths, if the value is one. This makes `atMost` and `atLeast` exact.
    number: int | None = None
    # The text in the agent's other languages, where it differs.
    also: tuple[Rendering, ...] = ()


@dataclass(frozen=True, slots=True, kw_only=True)
class Value:
    # The value that application code receives, as JSON text. The core only compares it for equality and never
    # parses it.
    data: str
    # The text that is said to the user and shown to the model.
    text: str
    # The number in ten-thousandths, if the value is one. This makes `atMost` and `atLeast` exact.
    number: int | None = None
    # The items to choose from, if the value is a list for a `pick`.
    items: tuple[Item, ...] = ()
    # A remark for the model, such as "there are more on other days". The engine never says it.
    note: str = ""
    # The text in the agent's other languages, where it differs.
    also: tuple[Rendering, ...] = ()


def item_text_in(i: Item, tongue: str | None) -> str:
    return rendering_pick(tongue, i.text, i.also)


def value_text_in(v: Value, tongue: str | None) -> str:
    return rendering_pick(tongue, v.text, v.also)


def value_reads(v: Value, text: str) -> bool:
    """Whether `text` is the text of this value in any of the languages."""
    return v.text == text or any(r.text == text for r in v.also)


def value_nothing(text: str) -> Value:
    """The value of a fact that the user has left out. Application code gets `null`, and lines contain `text`."""
    return Value(data="null", text=text)


def value_is_nothing(v: Value) -> bool:
    return v.data == "null"


# The value of a `watch` fact as long as nothing has been found.
VALUE_UNSEEN: Value = Value(data="false", text="no")


def item_value(i: Item) -> Value:
    return Value(data=i.data, text=i.text, number=i.number, also=i.also)


# How far a value can be trusted. Nothing the model does can make a value `TrustVerified`.
Trust: TypeAlias = Literal[
    # The model concluded it.
    "assumed",
    # The user said it, and the quote was found in their words. A yes in words also counts as `TrustHeard`, and so
    # does an answer that the user leaves out.
    "heard",
    # It came from application code or from a button, or the user has heard the line.
    "verified",
]


def trust_covers(got: Trust, need: Trust) -> bool:
    if got == "verified":
        return True
    if got == "heard" and need == "verified":
        return False
    if got == "heard":
        return True
    if got == "assumed" and need == "assumed":
        return True
    if got == "assumed":
        return False
    unreachable()


@dataclass(frozen=True, slots=True, kw_only=True)
class TestHolds:
    """The fact is known and isn't `false`, so a check that returns `false` doesn't meet the need."""


@dataclass(frozen=True, slots=True, kw_only=True)
class TestKnown:
    """The fact is known, even if it's `false`."""


@dataclass(frozen=True, slots=True, kw_only=True)
class TestIs:
    data: str


@dataclass(frozen=True, slots=True, kw_only=True)
class TestIsNot:
    data: str


@dataclass(frozen=True, slots=True, kw_only=True)
class TestAtMost:
    limit: int


@dataclass(frozen=True, slots=True, kw_only=True)
class TestAtLeast:
    limit: int


Test: TypeAlias = TestHolds | TestKnown | TestIs | TestIsNot | TestAtMost | TestAtLeast


def test_passes(t: Test, v: Value) -> bool:
    match t:
        case TestHolds():
            return v.data != "false"
        case TestKnown():
            return True
        case TestIs(data=data):
            return v.data == data
        case TestIsNot(data=data):
            return v.data != data
        case TestAtMost(limit=limit):
            return v.number is not None and v.number <= limit
        case TestAtLeast(limit=limit):
            return v.number is not None and limit <= v.number


@dataclass(frozen=True, slots=True, kw_only=True)
class Need:
    fact: str
    trust: Trust = "heard"
    test: Test = TestHolds()


# One way to meet a group of needs: all needs in the list have to be met.
Way: TypeAlias = tuple[Need, ...]


@dataclass(frozen=True, slots=True, kw_only=True)
class PieceWords:
    text: str


@dataclass(frozen=True, slots=True, kw_only=True)
class PieceValue:
    """The texts of these facts, filled in when the line is said. There is more than one fact only if the
    placeholder stands for an `either`. In that case the facts that aren't known are skipped.
    """

    facts: tuple[str, ...]


Piece: TypeAlias = PieceWords | PieceValue


# A text that the engine says itself, word for word.
Line: TypeAlias = tuple[Piece, ...]


@dataclass(frozen=True, slots=True, kw_only=True)
class Work:
    """A lookup or an act: how the application code for it is run, and what is said about it."""

    # Whether this is an act, which changes something, or a lookup, which only finds something out.
    act: bool = False
    # Said when the user has to wait for it.
    wait: Line = ()
    # Said when it's done. Only acts have this line.
    done: Line = ()
    # Said when it failed with an error or a timeout, so it's unclear whether it was done. Only acts have this
    # line.
    unsure: Line = ()
    # After this many failed attempts it isn't started again in this conversation. If this is `None`, only
    # errors and timeouts count, and the limit is three.
    tries: int | None = None
    # The facts that are out of date once this is done. If this is `None`, these are all lookups that aren't
    # secret.
    changes: tuple[str, ...] | None = None
    # How long it may take before the engine continues without it. If this is `None`, `Pace.limit` applies.
    limit: Time | None = None
    # The user leaves the conversation when this runs, for example because a call is transferred.
    away: bool = False
    # Whether the model may ask for this lookup with other values than the user's, to answer a what-if.
    what_if: bool = True


@dataclass(frozen=True, slots=True, kw_only=True)
class HowAsk:
    """The user says it, and the model can quote the words."""


@dataclass(frozen=True, slots=True, kw_only=True)
class HowInfer:
    """The model works it out, for example a search query."""


@dataclass(frozen=True, slots=True, kw_only=True)
class HowPick:
    """The user picks one of the items in the value of the fact `list`."""

    list: str


@dataclass(frozen=True, slots=True, kw_only=True)
class HowRun:
    """Application code looks it up or does it."""

    work: Work


@dataclass(frozen=True, slots=True, kw_only=True)
class HowSay:
    """The agent says `line`. The fact is known once the user has heard all of it."""

    line: Line


@dataclass(frozen=True, slots=True, kw_only=True)
class HowConfirm:
    """The agent asks `line`, and the fact is known once the user has said yes. A yes is used up by the act it
    starts, and it no longer counts once the user says something else. With `button`, a yes in words is not
    enough.
    """

    line: Line
    button: bool


@dataclass(frozen=True, slots=True, kw_only=True)
class HowKnow:
    """Reference text. The model only sees it while the needs are met."""

    text: str


@dataclass(frozen=True, slots=True, kw_only=True)
class HowGiven:
    """The application supplies it, for example the signed-in customer."""


@dataclass(frozen=True, slots=True, kw_only=True)
class HowWatch:
    """A separate model call looks for it in everything the user says, while the main model prepares the
    answer.
    """


How: TypeAlias = (
    HowAsk | HowInfer | HowPick | HowRun | HowSay | HowConfirm | HowKnow | HowGiven | HowWatch
)


@dataclass(frozen=True, slots=True, kw_only=True)
class Fact:
    name: str
    # A short description of the fact, for the model.
    about: str
    how: How
    # Every group has to be met. A group is met when all needs in at least one of its ways are met.
    needs: tuple[tuple[Way, ...], ...] = ()
    # How long the value counts after it was learned. If this is `None`, it doesn't expire.
    lasts: Time | None = None
    # Never show the value to the model and never say it. The model is only told that the fact is known.
    secret: bool = False
    # For a `given` fact: the user chooses the value in the application, like the bike they have open. A new
    # value then means that they want something else, so an act that was done for the old value doesn't count as
    # done for the new one.
    chosen: bool = False
    # Set if the user can leave this out. Lines then contain this text in its place, and application code gets
    # `null`.
    optional: str | None = None
    # The model doesn't ask for this fact and only notes it if the user mentions it.
    unasked: bool = False
    # The user needs some time for this, for example to find a code in an email. While it's missing, the
    # engine waits four times as long before it checks in.
    slow: bool = False


@dataclass(frozen=True, slots=True, kw_only=True)
class Pace:
    """Time limits in milliseconds. The defaults are meant for a phone call. For a chat, where a pause means
    nothing, the host sets a longer `first` and sets `quiet` to 0.
    """

    # The longest silence before the first word of a reply.
    first: Time = 800
    # The longest silence after that, while the user is still waiting. It gets longer with each filler.
    again: Time = 6000
    # How long application code or the model may take before the engine continues without it.
    limit: Time = 15000
    # How long the user can be silent before the agent checks in. With 0 it never does.
    quiet: Time = 9000
    # How many times the agent checks in before it says goodbye. The model finds the words.
    nudges: int = 2
    # How long a reply waits for the check of the `watch` facts.
    watch: Time = 1500


@dataclass(frozen=True, slots=True, kw_only=True)
class Wording:
    """The lines of one fact in another language. A line that is empty here is said in the first language."""

    fact: str
    # The line of a `say` or a `confirm`.
    line: Line = ()
    wait: Line = ()
    done: Line = ()
    unsure: Line = ()
    # The text to use when the user leaves the fact out, as in `Fact.optional`.
    blank: str | None = None


@dataclass(frozen=True, slots=True, kw_only=True)
class Tongue:
    """Everything the engine says itself, in another language."""

    # The `data` that the fact `Agent.language` has when the user speaks this language.
    language: str
    opening: str = ""
    fillers: tuple[str, ...] = ()
    fallback: str = ""
    lines: tuple[Wording, ...] = ()


@dataclass(frozen=True, slots=True, kw_only=True)
class Agent:
    # Who the agent is, in the second person: "You are the AI receptionist at …".
    role: str
    # The first thing the agent says.
    opening: str = ""
    facts: tuple[Fact, ...]
    # The facts that the user can ask for.
    can: tuple[str, ...] = ()
    # Facts that the engine takes care of without being asked, such as a legal notice, or a lookup that should
    # run as soon as it can.
    always: tuple[str, ...] = ()
    # Instructions for the model. It follows them most of the time. If something has to be enforced, make it a
    # need.
    guidance: tuple[str, ...] = ()
    # Whether the host can hand the conversation over to a person.
    human: bool = False
    # Leave the built-in instructions on how to talk out of the prompt.
    bare: bool = False
    pace: Pace = Pace()
    # Said when the silence gets too long and the model hasn't said anything yet. They take turns. They should
    # be true no matter what comes next, like "One moment."
    fillers: tuple[str, ...] = ()
    # Said when there is no answer from the model, like "Sorry, could you say that again?"
    fallback: str = ""
    # The fact that says which language the user speaks.
    language: str | None = None
    # The agent's other languages. Everything above is written in the first one.
    tongues: tuple[Tongue, ...] = ()


def line_or(line: Line, other: Line) -> Line:
    return line if line else other


def how_reworded(how: How, w: Wording) -> How:
    match how:
        case HowRun(work=work):
            return HowRun(
                work=replace(
                    work,
                    wait=line_or(w.wait, work.wait),
                    done=line_or(w.done, work.done),
                    unsure=line_or(w.unsure, work.unsure),
                )
            )
        case HowSay(line=line):
            return HowSay(line=line_or(w.line, line))
        case HowConfirm(line=line, button=button):
            return HowConfirm(line=line_or(w.line, line), button=button)
        case _:
            return how


def fact_reworded(f: Fact, w: Wording) -> Fact:
    return replace(
        f,
        how=how_reworded(f.how, w),
        optional=(w.blank if w.blank is not None else f.optional)
        if f.optional is not None
        else None,
    )


def agent_in_tongue(a: Agent, t: Tongue) -> Agent:
    """The same agent with its lines in another language. Everything else stays the same."""
    return replace(
        a,
        opening=t.opening if t.opening else a.opening,
        facts=tuple(
            fact_reworded(f, w)
            if (w := next((w2 for w2 in t.lines if w2.fact == f.name), None)) is not None
            else f
            for f in a.facts
        ),
        fillers=t.fillers if t.fillers else a.fillers,
        fallback=t.fallback if t.fallback else a.fallback,
    )


def agent_find(a: Agent, name: str) -> Fact | None:
    return next((f for f in a.facts if f.name == name), None)


def fact_all_needs(f: Fact) -> tuple[tuple[Way, ...], ...]:
    """Everything the fact needs, including the list that a `pick` chooses from."""
    return (((Need(fact=f.how.list),),), *f.needs) if isinstance(f.how, HowPick) else f.needs


def fact_needed(f: Fact) -> tuple[str, ...]:
    """The names of all facts in its needs, including those in alternatives that aren't used."""
    return tuple(n.fact for group in fact_all_needs(f) for way in group for n in way)


def fact_list(f: Fact) -> str | None:
    """The list that a `pick` chooses from."""
    return f.how.list if isinstance(f.how, HowPick) else None


def fact_picks_from(f: Fact, fact: str) -> bool:
    return isinstance(f.how, HowPick) and f.how.list == fact


def fact_work(f: Fact) -> Work | None:
    """The settings of a lookup or an act, or `None` for any other kind of fact."""
    return f.how.work if isinstance(f.how, HowRun) else None


def fact_acts(f: Fact) -> bool:
    """Whether this is an act."""
    return isinstance(f.how, HowRun) and f.how.work.act


def fact_away(f: Fact) -> bool:
    return isinstance(f.how, HowRun) and f.how.work.away


def fact_confirms(f: Fact) -> bool:
    """Whether this is a question that needs a yes."""
    return isinstance(f.how, HowConfirm)


def fact_button(f: Fact) -> bool:
    """Whether this is a question that only a button can answer."""
    return isinstance(f.how, HowConfirm) and f.how.button


def fact_open(f: Fact) -> bool:
    """Whether the user or the model can give another value for this."""
    return isinstance(f.how, (HowAsk, HowInfer, HowPick))


def fact_blank(f: Fact) -> Value | None:
    """The value that is stored when the user leaves this out, or `None` if they can't. A `pick` can't be left
    out. If the user should be able to skip it, put an item like "no preference" on the list.
    """
    match f.how:
        case HowAsk() | HowInfer():
            return map_some(f.optional, value_nothing)
        case _:
            return None


def agent_blank(a: Agent, f: Fact) -> Value | None:
    """`fact_blank` with its text in every language."""
    return (
        replace(
            v,
            also=filter_map(
                a.tongues,
                lambda t: Rendering(language=t.language, text=text)
                if (
                    text := w.blank
                    if (w := next((w2 for w2 in t.lines if w2.fact == f.name), None)) is not None
                    else None
                )
                is not None
                else None,
            ),
        )
        if (v := fact_blank(f)) is not None
        else None
    )


def fact_guessed(f: Fact) -> bool:
    """Whether the model works this out. Its result can be different each time, even if the user hasn't changed
    their mind.
    """
    return isinstance(f.how, HowInfer)


def fact_supplied(f: Fact) -> bool:
    """Whether only the application can supply this."""
    return isinstance(f.how, HowGiven)


def fact_watched(f: Fact) -> bool:
    """Whether this is a `watch` fact."""
    return isinstance(f.how, HowWatch)


def fact_drifts(f: Fact) -> bool:
    """Whether this can change without the user wanting something else, like a balance after a payment."""
    return fact_supplied(f) and not f.chosen


def agent_is_act(a: Agent, fact: str) -> bool:
    return (f := agent_find(a, fact)) is not None and fact_acts(f)


def agent_is_away(a: Agent, fact: str) -> bool:
    return (f := agent_find(a, fact)) is not None and fact_away(f)


def agent_is_confirm(a: Agent, fact: str) -> bool:
    return (f := agent_find(a, fact)) is not None and fact_confirms(f)


def agent_is_open(a: Agent, fact: str) -> bool:
    return (f := agent_find(a, fact)) is not None and fact_open(f)


def fact_is_pick(f: Fact) -> bool:
    """Whether the user picks this from a list."""
    return isinstance(f.how, HowPick)


def agent_is_pick(a: Agent, fact: str) -> bool:
    return (f := agent_find(a, fact)) is not None and fact_is_pick(f)


def agent_sways(a: Agent, pick: str) -> tuple[str, ...]:
    """The facts the user can change that the list for this `pick` depends on. If one of them changes, there will
    be other choices.
    """
    list_ = (
        agent_find(a, name)
        if (name := map_some(agent_find(a, pick), fact_list)) is not None
        else None
    )
    start: tuple[str, ...] = ()
    return fold(
        or_else(map_some(list_, fact_needed), ()),
        start,
        lambda all_, fact: (*all_, fact) if agent_is_open(a, fact) and fact not in all_ else all_,
    )


def agent_wants_button(a: Agent, fact: str) -> bool:
    return (f := agent_find(a, fact)) is not None and fact_button(f)


def agent_leads(a: Agent, fuel: int, name: str, fact: str) -> bool:
    """Whether `name` is `fact`, or needs it directly or through other facts. `fuel` limits the depth."""
    return fact in agent_below(a, fuel, (), (name,))


def agent_needed_by(a: Agent, name: str) -> tuple[str, ...]:
    """The names of the facts that this one needs directly."""
    return fact_needed(f) if (f := agent_find(a, name)) is not None else ()


def agent_below(a: Agent, n: int, seen: tuple[str, ...], names: tuple[str, ...]) -> tuple[str, ...]:
    """`names` and everything that they need, down to `fuel` levels. `seen` has the levels above."""
    while True:
        if n == 0:
            return seen
        fuel = n - 1
        if not names:
            return seen
        seen2: tuple[str, ...] = (*seen, *names)
        n, seen, names = (
            fuel,
            seen2,
            unseen(seen2, tuple(part for n2 in names for part in agent_needed_by(a, n2))),
        )


def agent_depth(a: Agent) -> int:
    """A depth that is enough to reach every fact, because `needs` has no cycles."""
    return len(a.facts) + 1


def agent_web(a: Agent) -> tuple[Links, ...]:
    """What each fact needs. Needs that don't exist are left out."""
    return tuple(
        Links(
            name=f.name,
            needs=tuple(n for n in agent_needed_by(a, f.name) if agent_find(a, n) is not None),
        )
        for f in a.facts
    )


def lists(found: tuple[tuple[str, tuple[str, ...]], ...], name: str, fact: str) -> bool:
    """Whether `name` is `fact`, or `fact` is in the list that `found` has for `name`."""
    return name == fact or fact in (
        x[1] if (x := next((x2 for x2 in found if x2[0] == name), None)) is not None else ()
    )


def agent_reach(a: Agent, facts: tuple[str, ...]) -> tuple[tuple[str, tuple[str, ...]], ...]:
    """Finds out for every name which of `facts` it leads to. That's faster than calling `agent_leads` for each of them."""
    order = web_order(agent_web(a))
    if not order.left:
        start: tuple[tuple[str, tuple[str, ...]], ...] = ()

        def each(
            found: tuple[tuple[str, tuple[str, ...]], ...], name: str
        ) -> tuple[tuple[str, tuple[str, ...]], ...]:
            needs = agent_needed_by(a, name)
            return (
                (name, tuple(fact for fact in facts if any(lists(found, n, fact) for n in needs))),
                *found,
            )

        return fold(order.names, start, each)
    return tuple(
        (f.name, tuple(fact for fact in facts if agent_leads(a, agent_depth(a), f.name, fact)))
        for f in a.facts
    )


def agent_alerts(a: Agent) -> tuple[str, ...]:
    """Everything in `always` that depends on a `watch` fact."""
    return tuple(
        w
        for w in a.always
        if any(fact_watched(f) and agent_leads(a, agent_depth(a), w, f.name) for f in a.facts)
    )


def agent_visible(a: Agent) -> tuple[str, ...]:
    """The names of all lookups that aren't secret. These are out of date after an act, unless it lists its own
    `changes`.
    """
    return tuple(
        f.name for f in a.facts if fact_work(f) is not None and not fact_acts(f) and not f.secret
    )


def work_outdates(w: Work, a: Agent) -> tuple[str, ...]:
    """The facts that are out of date once this is done."""
    return w.changes if w.changes is not None else agent_visible(a)


def fact_shows(f: Fact, a: Agent) -> bool:
    """Whether this matters to the user: they can ask for it, it's in `always` and isn't an act, or it's
    reference text that needs something.
    """
    return (
        len(f.needs) > 0
        if isinstance(f.how, HowKnow)
        else f.name in a.can or (f.name in a.always and not fact_acts(f))
    )


def agent_quiet(a: Agent, fact: str) -> bool:
    """Whether `fact` is only used by acts in `always`, which run in the background."""
    return any(
        agent_is_act(a, w) and agent_leads(a, agent_depth(a), w, fact) for w in a.always
    ) and not any(
        fact_shows(f, a) and agent_leads(a, agent_depth(a), f.name, fact) for f in a.facts
    )


def agent_is_secret(a: Agent, fact: str) -> bool:
    """Whether the fact is secret. An unknown fact counts as secret, to be safe."""
    return (f := agent_find(a, fact)) is None or f.secret
