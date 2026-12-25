# Generated from core/ by `lake exe render`. Don't edit it.

"""# Working backwards

`todo` starts from a fact that is wanted and finds the steps that have to happen first. There is no other
planner: asking for a phone number, looking up a customer, reading out a legal notice and getting a yes are
all handled as the next thing that is missing.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import TypeAlias

from .._prelude import filter_map, find_some, first, flat_map, fold, last, or_else
from .order import Links, Web, unseen, web_order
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
    Need,
    Value,
    Way,
    Work,
    agent_depth,
    agent_find,
    agent_is_confirm,
    agent_reach,
    fact_acts,
    fact_all_needs,
    fact_blank,
    fact_confirms,
    fact_drifts,
    fact_guessed,
    fact_needed,
    fact_open,
    fact_watched,
    lists,
    value_text_in,
)
from .state import (
    Failure,
    Input,
    Known,
    State,
    agent_spoken,
    counting,
    current,
    fact_ready,
    look,
    need_holds_in,
    question_outdated,
)


@dataclass(frozen=True, slots=True, kw_only=True)
class TodoAsk:
    """The model has to get this from the user or work it out."""

    fact: str


@dataclass(frozen=True, slots=True, kw_only=True)
class TodoSkip:
    """This is left out, so continue without it."""

    fact: str


@dataclass(frozen=True, slots=True, kw_only=True)
class TodoOutside:
    """Only the application can supply this, perhaps after the user has done something."""

    fact: str


@dataclass(frozen=True, slots=True, kw_only=True)
class TodoStart:
    """Everything this lookup or act needs is known, so it can start."""

    fact: str


@dataclass(frozen=True, slots=True, kw_only=True)
class TodoTell:
    """This line can be said now."""

    fact: str


@dataclass(frozen=True, slots=True, kw_only=True)
class TodoBusy:
    """This is already running or being said."""

    fact: str


@dataclass(frozen=True, slots=True, kw_only=True)
class TodoFix:
    """This didn't work with the current values, but it may work with others."""

    fact: str
    reason: str


@dataclass(frozen=True, slots=True, kw_only=True)
class TodoStuck:
    """This can't be done, at least for now. The model says why and doesn't ask for anything else that it
    needs.
    """

    fact: str
    reason: str


# A step that has to happen next.
Todo: TypeAlias = (
    TodoAsk | TodoSkip | TodoOutside | TodoStart | TodoTell | TodoBusy | TodoFix | TodoStuck
)


def todo_is_stuck(todo2: Todo) -> bool:
    return isinstance(todo2, TodoStuck)


def todo_is_ready(todo2: Todo) -> bool:
    """Whether the engine can do this without the user."""
    return isinstance(todo2, (TodoStart, TodoSkip))


def todo_is_fix(todo2: Todo) -> bool:
    """Whether this is something that didn't work with the current values."""
    return isinstance(todo2, TodoFix)


def todo_is_detour(todo2: Todo) -> bool:
    """Whether this can only continue if a known value changes or if the application supplies something."""
    return isinstance(todo2, (TodoFix, TodoOutside))


def todo_asks(todo2: Todo) -> str | None:
    """The fact that the model has to ask for, if this is a step for the model."""
    match todo2:
        case TodoAsk(fact=fact):
            return fact
        case TodoOutside(fact=fact):
            return fact
        case TodoFix(fact=fact):
            return fact
        case _:
            return None


def todo_lacks(todo2: Todo) -> str | None:
    """The fact that is missing, if the engine can't get it by itself."""
    match todo2:
        case TodoAsk(fact=fact):
            return fact
        case TodoOutside(fact=fact):
            return fact
        case TodoFix(fact=fact):
            return fact
        case TodoStuck(fact=fact):
            return fact
        case _:
            return None


def fact_holds(f: Fact, s: State) -> bool:
    """Whether the fact is known or, for reference text, may be used."""
    return (
        fact_ready(f, s.known) if isinstance(f.how, HowKnow) else look(s.known, f.name) is not None
    )


def lasting(a: Agent, roots: tuple[Input, ...]) -> tuple[Input, ...]:
    """Removes values that can change without the user wanting something else. A change in one of those is no
    reason to do something again, or to ask for it again.
    """
    return tuple(
        i for i in roots if not ((f := agent_find(a, i.fact)) is not None and fact_drifts(f))
    )


def failure_stands(x: Failure, a: Agent, w: Work, known: tuple[Known, ...]) -> bool:
    """Whether this "no" still applies to the current values. A lookup can have another result as soon as any of
    its inputs has changed. But an act isn't tried again because a lookup or the application now says something
    else.
    """
    return (
        not x.broke and not x.again and current(lasting(a, x.roots) if w.act else x.inputs, known)
    )


def fact_unfit(f: Fact, v: Value, text: str) -> Todo:
    """The step for a fact that is known but doesn't meet the need. `text` is its value in the language that the
    user speaks.
    """
    if fact_open(f):
        return TodoFix(
            fact=f.name, reason="that will not do" if f.secret else f"it cannot be {text}"
        )
    return TodoStuck(
        fact=f.name,
        reason="it is not what it has to be"
        if f.secret
        else (
            "nothing that they have said shows it"
            if v.data == "false"
            else "they have said so, and it has to wait as long as that is so"
        )
        if fact_watched(f)
        else f"it is {text}",
    )


def refused_line(a: Agent, f: Fact, s: State) -> bool:
    """Whether the user has said no to this question. If only a lookup or the application says something else
    now, it's still the same question.
    """
    return any(q.fact == f.name and current(lasting(a, q.roots), s.known) for q in s.declined)


def worn_line(a: Agent, f: Fact, s: State) -> bool:
    """Whether the user has already been asked this three times."""
    return 3 <= len(
        tuple(q for q in s.asked if q.fact == f.name and current(lasting(a, q.roots), s.known))
    )


def todo_line(a: Agent, f: Fact, s: State) -> tuple[Todo, ...]:
    """What still has to happen until the user has heard a line and, if it's a question, has said yes to it."""
    if any(t.line == f.name and t.hearing == "saying" for t in s.talk):
        return (TodoBusy(fact=f.name),)
    if s.question is not None and (
        s.question.fact == f.name and not question_outdated(a, s.question, s.known)
    ):
        return (TodoBusy(fact=f.name),)
    if fact_confirms(f) and refused_line(a, f, s):
        return (TodoStuck(fact=f.name, reason="they said no"),)
    return (
        (TodoStuck(fact=f.name, reason="we asked three times and got no clear answer"),)
        if fact_confirms(f) and worn_line(a, f, s)
        else (TodoTell(fact=f.name),)
    )


def running(f: Fact, s: State) -> bool:
    """Whether this is running. A lookup that was started with values that have changed since doesn't count."""
    return any(
        r.fact == f.name
        and not r.aside
        and not r.late
        and (fact_acts(f) or current(r.inputs, s.known))
        for r in s.runs
    )


def attempts(f: Fact, w: Work, aside: bool, s: State) -> int:
    """The number of attempts that count against the limit. If the agent sets `tries`, a "no" counts too, and so
    does a run that hasn't returned yet, because several at once could otherwise get around the limit. Without
    `tries`, only errors and timeouts count, and those of a what-if only count against other what-ifs
    (`aside`).
    """
    failed = tuple(x for x in s.failures if x.fact == f.name and not x.free)
    if w.tries is not None:
        return len(failed) + len(tuple(r for r in s.runs if r.fact == f.name and not r.late))
    return len(tuple(x for x in failed if x.broke and (aside or not x.aside)))


def work_limit_of_tries(w: Work) -> int:
    return w.tries if w.tries is not None else 3


def blocked(a: Agent, f: Fact, w: Work, s: State) -> tuple[Todo, ...]:
    """Why a lookup or an act can't start because of earlier failures. Empty if it can."""
    failed = tuple(x for x in s.failures if x.fact == f.name)
    counted = tuple(x for x in failed if not x.free)
    if w.act and any(x.broke for x in failed):
        return (
            TodoStuck(
                fact=f.name,
                reason="something went wrong while it was being done, and nobody can tell whether it was done or not. "
                + ("They have been told. " if w.unsure else "Say exactly that. ")
                + "It must not be done again",
            ),
        )
    if work_limit_of_tries(w) <= attempts(f, w, False, s):
        if len(counted) < work_limit_of_tries(w):
            return (TodoBusy(fact=f.name),)
        return (
            TodoStuck(
                fact=f.name,
                reason=(
                    f"{x2.reason}, and"
                    if (x2 := last(counted)) is not None
                    else "it did not work out, and"
                )
                + " it cannot be tried again in this conversation",
            ),
        )
    found = next((x for x in failed if failure_stands(x, a, w, s.known)), None)
    return (TodoFix(fact=f.name, reason=found.reason),) if found is not None else ()


def settled_work(a: Agent, f: Fact, s: State) -> tuple[Todo, ...]:
    """Why there's nothing to plan for a lookup or an act: it's running, or it can't be done. Empty if there is
    something to plan.
    """
    return (
        ((TodoBusy(fact=f.name),) if running(f, s) else blocked(a, f, f.how.work, s))
        if isinstance(f.how, HowRun)
        else ()
    )


def silenced(s: State) -> bool:
    """Whether nothing more will come from the user, because they've left or are about to, and everything they
    said has been noted.
    """
    return (
        (s.gone is not None or s.leaving)
        and not s.unread
        and s.thought is None
        and not s.refused
        and not s.hints
    )


def skipped(f: Fact, s: State) -> bool:
    """Whether the engine continues without this fact. It has to be optional. Then it's skipped if the model
    never asks for it, if the user has left it out, if nothing more will come from the user, or if they've been
    asked for it twice.
    """
    return fact_blank(f) is not None and (
        f.unasked
        or fact_guessed(f)
        or f.name in s.waived
        or silenced(s)
        or (
            not s.unread
            and f.name not in s.sought
            and 2 <= len(tuple(x for x in s.begged if x == f.name))
        )
    )


def final_step(a: Agent, f: Fact, s: State) -> tuple[Todo, ...]:
    """The last step for `f`, once everything it needs is known."""
    if skipped(f, s):
        return (TodoSkip(fact=f.name),)
    match f.how:
        case HowAsk() | HowInfer() | HowPick():
            return (TodoAsk(fact=f.name),)
        case HowRun():
            return (TodoStart(fact=f.name),)
        case HowSay() | HowConfirm():
            return todo_line(a, f, s)
        case HowKnow():
            return ()
        case HowGiven():
            return (TodoOutside(fact=f.name),)
        case HowWatch():
            return (TodoStuck(fact=f.name, reason="nothing that they have said shows it"),)


def best_way(name: str, ways: tuple[tuple[Todo, ...], ...]) -> tuple[Todo, ...]:
    """The steps of the first way that is open. If there is none, these are the steps of the first way that isn't
    stuck, or else of the first one. This way, the user isn't asked to change what they've said while another way
    works.
    """
    found = next(
        (way for way in ways if not any(todo_is_stuck(t) or todo_is_detour(t) for t in way)), None
    )
    if found is not None:
        return found
    found2 = next((way for way in ways if not any(map(todo_is_stuck, way))), None)
    return (
        found2
        if found2 is not None
        else or_else(first(ways), (TodoStuck(fact=name, reason="it can never be done"),))
    )


def plan(a: Agent, s: State, name: str) -> tuple[Todo, ...]:
    """The steps from `todo`, each of them once."""
    live = counting(s.known)
    order = web_order(agent_open_web(a, live, agent_depth(a), (), (name,)))
    if not order.left and len(order.names) <= agent_depth(a):
        reach = reach_for(a, s, order.names)
        start: tuple[tuple[str, tuple[Todo, ...]], ...] = ()
        found = fold(
            order.names,
            start,
            lambda found2, x: (
                (x, distinct_steps(steps_for(a, s, live, reach, found2, x))),
                *found2,
            ),
        )
        return steps_in(found, name)
    names = unseen((), (name, *(part for f in a.facts for part in (f.name, *fact_needed(f)))))
    reach = reach_for(a, s, names)
    start = tuple((x, (TodoStuck(fact=x, reason="its needs go round in circles"),)) for x in names)
    return steps_in(
        steps_for_all(
            a,
            s,
            live,
            reach,
            names,
            fold(a.facts, start, lambda found, x2: steps_for_all(a, s, live, reach, names, found)),
        ),
        name,
    )


def fact_holds_in(f: Fact, live: tuple[Known, ...]) -> bool:
    """`fact_holds`, if `live` has everything that is known now."""
    if isinstance(f.how, HowKnow):
        return all(
            any(all(need_holds_in(n, live) for n in way) for way in group)
            for group in fact_all_needs(f)
        )
    return any(k.fact == f.name for k in live)


def agent_open_needs(a: Agent, live: tuple[Known, ...], name: str) -> tuple[str, ...]:
    """The facts that `todo` looks at next after `name`, and perhaps some more."""
    value = agent_find(a, name)
    if value is None:
        return ()
    return (
        ()
        if fact_holds_in(value, live)
        else tuple(
            n
            for n in fact_needed(value)
            if not any(k.fact == n for k in live) or agent_find(a, n) is None
        )
    )


def agent_open_web(
    a: Agent, live: tuple[Known, ...], n: int, web: Web, names: tuple[str, ...]
) -> Web:
    """Everything that has to be worked out for `names`. `web` has what was found on the levels above."""
    while True:
        if n == 0:
            return web
        fuel = n - 1
        if not names:
            return web
        level = tuple(Links(name=name, needs=agent_open_needs(a, live, name)) for name in names)
        web2: Web = (*level, *web)
        n, web, names = (
            fuel,
            web2,
            unseen(tuple(x2.name for x2 in web2), tuple(part for x3 in level for part in x3.needs)),
        )


def covers_by(reach: tuple[tuple[str, tuple[str, ...]], ...], fact: str, way: Way) -> bool:
    """`Agent.covers`, if `reach` says which facts each name leads to."""
    return any(lists(reach, n.fact, fact) for n in way)


def sorted_by(
    a: Agent,
    f: Fact,
    s: State,
    reach: tuple[tuple[str, tuple[str, ...]], ...],
    group: tuple[Way, ...],
) -> tuple[Way, ...]:
    """`sorted`, if `reach` says which of the facts in `leaning` each name leads to."""
    if len(group) < 2:
        return group
    ways = tuple(
        way
        for way in (part for group2 in fact_all_needs(f) for part in group2)
        if not any(agent_is_confirm(a, n.fact) for n in way)
    )
    fact = next(
        (
            fact2
            for fact2 in s.leaning
            if any(covers_by(reach, fact2, way) for way in group)
            and len(tuple(way for way in ways if covers_by(reach, fact2, way))) == 1
        ),
        None,
    )
    if fact is None:
        return group
    return (
        *(way for way in group if covers_by(reach, fact, way)),
        *(way for way in group if not covers_by(reach, fact, way)),
    )


def steps_in(found: tuple[tuple[str, tuple[Todo, ...]], ...], name: str) -> tuple[Todo, ...]:
    """The steps that were found for `name`."""
    return x[1] if (x := next((x2 for x2 in found if x2[0] == name), None)) is not None else ()


def steps_for(
    a: Agent,
    s: State,
    live: tuple[Known, ...],
    reach: tuple[tuple[str, tuple[str, ...]], ...],
    found: tuple[tuple[str, tuple[Todo, ...]], ...],
    name: str,
) -> tuple[Todo, ...]:
    """`todo` for a single name, if `found` has the steps for everything it needs."""
    f = agent_find(a, name)
    if f is None:
        return (TodoStuck(fact=name, reason="there is no such fact"),)
    if fact_holds_in(f, live):
        return ()
    stop = settled_work(a, f, s)
    if stop:
        return stop

    def each(group: tuple[Way, ...]) -> tuple[Todo, ...]:
        if any(all(need_holds_in(n, live) for n in way) for way in group):
            return ()

        def each2(way: Way) -> tuple[Todo, ...]:
            def each3(n: Need) -> tuple[Todo, ...]:
                if need_holds_in(n, live):
                    return ()
                k = next((k2 for k2 in live if k2.fact == n.fact), None)
                g = agent_find(a, n.fact)
                if k is not None and g is not None:
                    return (
                        fact_unfit(g, k.value, value_text_in(k.value, agent_spoken(a, s.known))),
                    )
                return steps_in(found, n.fact)

            return flat_map(way, each3)

        return best_way(name, tuple(map(each2, sorted_by(a, f, s, reach, group))))

    first_ = flat_map(fact_all_needs(f), each)
    return first_ if first_ else final_step(a, f, s)


def distinct_steps(steps: tuple[Todo, ...]) -> tuple[Todo, ...]:
    """Each step once."""
    start: tuple[Todo, ...] = ()
    return fold(steps, start, lambda all_, t: all_ if any(x == t for x in all_) else (*all_, t))


def steps_for_all(
    a: Agent,
    s: State,
    live: tuple[Known, ...],
    reach: tuple[tuple[str, tuple[str, ...]], ...],
    names: tuple[str, ...],
    found: tuple[tuple[str, tuple[Todo, ...]], ...],
) -> tuple[tuple[str, tuple[Todo, ...]], ...]:
    """The steps for each of `names`, given the ones that were found before."""
    return tuple(
        (name, distinct_steps(steps_for(a, s, live, reach, found, name))) for name in names
    )


def reach_for(
    a: Agent, s: State, names: tuple[str, ...]
) -> tuple[tuple[str, tuple[str, ...]], ...]:
    """Which of the facts in `leaning` everything leads to, if there's more than one way to any of `names`. Otherwise
    nobody asks.
    """
    if not s.leaning:
        return ()
    return (
        agent_reach(a, s.leaning)
        if any(
            any(
                map(
                    lambda group: 1 < len(group),
                    f.needs if (f := agent_find(a, name)) is not None else (),
                )
            )
            for name in names
        )
        else ()
    )


def lacking(a: Agent, s: State) -> tuple[str, ...]:
    """Everything that is missing for the user's requests, except for a yes. Only the user can give that,
    whatever the application supplies.
    """
    return tuple(
        x
        for x in (part for w in s.wants for part in filter_map(plan(a, s, w), todo_lacks))
        if not agent_is_confirm(a, x)
    )


def arrived(a: Agent, s: State) -> tuple[str, ...]:
    """The facts that were missing before the application supplied something and are no longer missing."""
    left = lacking(a, s)
    return tuple(x for x in s.lacked if x not in left)


def focus(a: Agent, s: State) -> tuple[Todo, ...]:
    """The steps for the current request. This is the latest one that isn't stuck."""

    def each(w: str) -> tuple[Todo, ...] | None:
        way = plan(a, s, w)
        return None if any(map(todo_is_stuck, way)) else way

    return or_else(find_some(s.wants, each), ())


def missing(a: Agent, s: State) -> tuple[str, ...]:
    """The facts that the model should get from the user."""
    return filter_map(focus(a, s), todo_asks)


def awaited(a: Agent, s: State, fact: str) -> bool:
    """Whether one of the user's requests is waiting for this."""
    return any(any(x == TodoBusy(fact=fact) for x in plan(a, s, w)) for w in s.wants)


def refused(a: Agent, s: State, want: str) -> tuple[str, ...]:
    """The questions that keep this request from going ahead, because the user has said no or was asked three
    times without a clear answer. This doesn't wait until everything else is known, because some of it may be out
    of date by now.
    """
    own = filter_map(
        fact_needed(f) if (f := agent_find(a, want)) is not None else (),
        lambda name: agent_find(a, name),
    )
    return filter_map(
        (
            *(part for f2 in own if fact_confirms(f2) for part in todo_line(a, f2, s)),
            *plan(a, s, want),
        ),
        lambda t: (t.fact if agent_is_confirm(a, t.fact) else None)
        if isinstance(t, TodoStuck)
        else None,
    )
