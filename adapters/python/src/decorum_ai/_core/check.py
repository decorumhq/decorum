# Generated from core/ by `lake exe render`. Don't edit it.

"""# Checking a configuration

An agent is data, so mistakes in it can be found before anyone talks to it. `problems` lists all of them, in
words for the developer. An agent with problems isn't started.
"""

from __future__ import annotations

from .._prelude import filter_map, flat_map, fold
from .order import web_order
from .agent import (
    Agent,
    Fact,
    HowAsk,
    HowConfirm,
    HowGiven,
    HowInfer,
    HowKnow,
    HowPick,
    HowRun,
    HowSay,
    HowWatch,
    Line,
    Need,
    Piece,
    PieceWords,
    Tongue,
    Trust,
    Way,
    Work,
    agent_find,
    agent_in_tongue,
    agent_is_secret,
    agent_needed_by,
    agent_web,
    fact_all_needs,
    fact_blank,
    fact_confirms,
    fact_needed,
    fact_open,
    trust_covers,
)
from .state import line_facts


def agent_circles(a: Agent) -> tuple[str, ...]:
    """The facts that need themselves, directly or through others, and the ones that need such a fact."""
    left = web_order(agent_web(a)).left
    return tuple(name for name in (f.name for f in a.facts) if any(x.name == name for x in left))


# How many facts in a row can need the one before. Some functions of the engine call themselves for each of
# them, and in some languages a program crashes if that goes too deep. With 100, a stack of 256 KB is more than
# enough.
MOST_IN_ROW: int = 100


def agent_rows(a: Agent) -> tuple[tuple[str, int], ...]:
    """For each fact, how many there are in the longest row that ends with it. Facts that need themselves are left
    out.
    """
    start: tuple[tuple[str, int], ...] = ()
    return fold(
        web_order(agent_web(a)).names,
        start,
        lambda found, name: (
            (
                name,
                1
                + fold(
                    agent_needed_by(a, name),
                    0,
                    lambda most, n: max(
                        most,
                        x[1]
                        if (x := next((x2 for x2 in found if x2[0] == n), None)) is not None
                        else 0,
                    ),
                ),
            ),
            *found,
        ),
    )


def row_problems(a: Agent) -> tuple[str, ...]:
    """The check can't call itself for each fact either, so this goes through them in order."""
    value = fold(agent_rows(a), ("", 0), lambda most, x: x if most[1] < x[1] else most)
    name = value[0]
    row = value[1]
    return (
        ()
        if row <= MOST_IN_ROW
        else (
            f"{name} is the last of {row} facts in a row that each need the one before. At most {MOST_IN_ROW}"
            + " in a row are possible",
        )
    )


def fact_best(f: Fact) -> Trust:
    """The highest trust level that this fact can ever have."""
    match f.how:
        case HowInfer() | HowWatch():
            return "assumed"
        case HowAsk() | HowPick():
            return "heard"
        case _:
            return "verified"


def need_problems(a: Agent, f: Fact) -> tuple[str, ...]:
    def each(group: tuple[Way, ...]) -> tuple[str, ...]:
        if not group:
            return (f"{f.name} has an either without alternatives",)
        if any(not way for way in group):
            return (f"{f.name} has an either with an empty alternative",)

        def each2(way: Way) -> tuple[str, ...]:
            def each3(n: Need) -> str | None:
                value = agent_find(a, n.fact)
                if value is None:
                    return f"{f.name} needs {n.fact}, which doesn't exist"
                if isinstance(value.how, HowKnow):
                    return f"{f.name} needs {n.fact}, but reference text can't be in needs"
                return (
                    None
                    if trust_covers(fact_best(value), n.trust)
                    else f"{f.name} needs {n.fact} to have a higher trust level than it can ever have"
                )

            return filter_map(way, each3)

        return flat_map(group, each2)

    return flat_map(fact_all_needs(f), each)


def either_hint(a: Agent, f: Fact, fact: str) -> str:
    """A hint for a line that should mention `fact` but can't rely on it, because it's only in some of the
    alternatives of an `either`.
    """
    groups = tuple(
        group
        for group in fact_all_needs(f)
        if 1 < len(group) and any(any(n.fact == fact for n in way) for way in group)
    )
    return (
        (
            ". The either that it's in contains a secret, so its name can't be used in a line. Put the either behind a lookup that isn't secret, and use that lookup instead"
            if any(
                any(any(agent_is_secret(a, n.fact) for n in way) for way in group)
                for group in groups
            )
            else ". It's in an either, so use the name of the either instead"
        )
        if groups
        else ""
    )


def line_problems(
    a: Agent, f: Fact, what: str, line: Line, more: tuple[str, ...]
) -> tuple[str, ...]:
    """Checks a line. It may only use values that are certain to be known when it's said, and no secrets."""

    def each(p: Piece) -> tuple[str, ...]:
        if isinstance(p, PieceWords):
            return ()
        facts = p.facts
        sure = any(x in more for x in facts) or any(
            len(group) > 0 and all(any(n.fact in facts for n in way) for way in group)
            for group in fact_all_needs(f)
        )
        label = "{" + " or ".join(facts) + "}"
        why = (
            ", which isn't always known"
            + fold(facts, "", lambda hint, x: hint if hint else either_hint(a, f, x))
            if any(x in fact_needed(f) for x in facts)
            else ", which isn't in its needs"
        )

        def each2(fact: str) -> str | None:
            value = agent_find(a, fact)
            if value is not None:
                if value.secret:
                    return f"the {what} of {f.name} says {{{fact}}}, which is secret"
                if value.optional == "":
                    return (
                        f"the {what} of {f.name} says {{{fact}"
                        + f'}}, which the user can leave out. Set the text to say in that case: optional: "no {fact}"'
                    )
                return None
            return f"the {what} of {f.name} says {{{fact}}}, which doesn't exist" if sure else None

        return (
            *(() if sure else (f"the {what} of {f.name} uses {label}{why}",)),
            *filter_map(facts, each2),
        )

    return flat_map(line, each)


def consent_problems(a: Agent, f: Fact, line: Line) -> tuple[str, ...]:
    """Checks that a question mentions what the yes covers: every value that the user said or picked, or that the
    model worked out, unless it's secret.
    """

    def each(fact: str) -> str | None:
        value = agent_find(a, fact)
        if value is None:
            return None
        if not fact_open(value) or value.secret or fact in line_facts(line):
            return None
        return f"{f.name} asks for a yes without mentioning {{{fact}}}{either_hint(a, f, fact)}"

    return filter_map(fact_needed(f), each)


def cover_problems(a: Agent, f: Fact) -> tuple[str, ...]:
    """Checks that the yes covers everything that the act uses."""
    return tuple(
        part
        for c in filter_map(fact_needed(f), lambda name: agent_find(a, name))
        for part in (
            tuple(
                f"{f.name} needs {fact}, but {c.name} doesn't, so a yes wouldn't cover it"
                for fact in fact_needed(f)
                if not (fact == c.name or fact in fact_needed(c))
            )
            if fact_confirms(c)
            else ()
        )
    )


def work_problems(a: Agent, f: Fact, w: Work) -> tuple[str, ...]:
    return (
        *line_problems(a, f, "wait line", w.wait, ()),
        *line_problems(a, f, "done line", w.done, (f.name,)),
        *line_problems(a, f, "unsure line", w.unsure, ()),
        *((f"tries of {f.name} must be at least 1",) if w.tries == 0 else ()),
        *((f"limit of {f.name} must be more than 0",) if w.limit == 0 else ()),
        *(
            ()
            if w.act or (not w.done and not w.unsure)
            else (f"{f.name} is a lookup, so it can't have a done or unsure line",)
        ),
        *cover_problems(a, f),
        *(
            f"{f.name} changes {x}, which doesn't exist"
            for x in (w.changes if w.changes is not None else ())
            if agent_find(a, x) is None
        ),
    )


def empty_line(f: Fact, line: Line) -> tuple[str, ...]:
    return () if line else (f"the line of {f.name} is empty",)


def how_problems(a: Agent, f: Fact) -> tuple[str, ...]:
    match f.how:
        case HowRun(work=w):
            return work_problems(a, f, w)
        case HowSay(line=line):
            return (*line_problems(a, f, "line", line, ()), *empty_line(f, line))
        case HowConfirm(line=line):
            return (
                *line_problems(a, f, "confirm line", line, ()),
                *empty_line(f, line),
                *consent_problems(a, f, line),
            )
        case HowPick(list=list_):
            value = agent_find(a, list_)
            if value is None:
                return ()
            value2: tuple[str, ...]
            match value.how:
                case HowRun() | HowGiven():
                    value2 = ()
                case _:
                    value2 = (f"{f.name} picks from {list_}, which isn't a lookup or a given",)
            return (
                *((f"{f.name} picks from {list_}, which is secret",) if value.secret else ()),
                *value2,
            )
        case HowGiven():
            return (f"{f.name} is a given, so it can't have needs",) if f.needs else ()
        case HowWatch():
            return (f"{f.name} is a watch, so it can't have needs",) if f.needs else ()
        case _:
            return ()


def option_problems(f: Fact) -> tuple[str, ...]:
    return (
        *(
            (f"{f.name} can't be optional. Only an ask or an infer can",)
            if f.optional is not None and fact_blank(f) is None
            else ()
        ),
        *(
            (f"{f.name} is unasked, so it also has to be optional",)
            if f.unasked and f.optional is None
            else ()
        ),
    )


def twice(names: tuple[str, ...]) -> tuple[str, ...]:
    return tuple(n for n in names if 1 < len(tuple(m for m in names if m == n)))


def agent_problems(a: Agent) -> tuple[str, ...]:
    names = tuple(f.name for f in a.facts)
    return (
        *(f"{n} is defined more than once" for n in twice(names)),
        *(f"{n} doesn't exist" for n in (*a.can, *a.always) if n not in names),
        *(
            ()
            if twice(names)
            else (*(f"{n} needs itself" for n in agent_circles(a)), *row_problems(a))
        ),
        *(part for f in a.facts for part in need_problems(a, f)),
        *(part for f in a.facts for part in how_problems(a, f)),
        *flat_map(a.facts, option_problems),
        *(("pace.limit must be more than 0",) if a.pace.limit == 0 else ()),
    )


def tongue_problems(a: Agent, t: Tongue) -> tuple[str, ...]:
    """The problems in one of the agent's other languages that it doesn't have in its first language."""
    return (
        *(f"{w.fact} doesn't exist" for w in t.lines if agent_find(a, w.fact) is None),
        *(p for p in agent_problems(agent_in_tongue(a, t)) if p not in agent_problems(a)),
    )


def language_problems(a: Agent) -> tuple[str, ...]:
    if a.language is None:
        return (
            ("the agent has several languages, but no fact says which one the user speaks",)
            if a.tongues
            else ()
        )
    l = a.language
    value = agent_find(a, l)
    return (
        (
            (f"{l} says which language the user speaks, so it can't be secret",)
            if value.secret
            else ()
        )
        if value is not None
        else (f"{l} doesn't exist",)
    )


def agent_all_problems(a: Agent) -> tuple[str, ...]:
    """All problems of the agent, in all of its languages."""
    return (
        *agent_problems(a),
        *language_problems(a),
        *(f"{t.language}: {p}" for t in a.tongues for p in tongue_problems(a, t)),
    )
