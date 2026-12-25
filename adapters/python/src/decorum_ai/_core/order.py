# Generated from core/ by `lake exe render`. Don't edit it.

"""# Working things out in order

Facts need each other, and what is known was made from other things that are known. If two facts both need two
others, which both need two more, the number of paths doubles with every level. Definitions like `todo` follow
every path, because that is the simplest way to say what they mean. Right after such a definition comes a faster
one, with a theorem that both always give the same result. The theorem is marked with `@[csimp]`, so Lean compiles
the faster one, and `Render.Extract` translates it.

The faster ones first sort the names, so that each comes after everything it needs. Then a single loop is enough, in
which every name is worked out once.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import TypeAlias

from .._prelude import fold, replace


@dataclass(frozen=True, slots=True, kw_only=True)
class Links:
    """A name and the names that it needs."""

    name: str
    needs: tuple[str, ...]


Web: TypeAlias = tuple[Links, ...]


@dataclass(frozen=True, slots=True, kw_only=True)
class Order:
    """`names` are sorted: each comes after everything it needs. `left` has the ones that are still missing
    something.
    """

    names: tuple[str, ...] = ()
    left: Web = ()


def order_pass(o: Order) -> Order:
    """Goes through everything in `left` once. The next time, it goes through the rest in the opposite direction, so
    it's fast no matter if a list starts or ends with what the others need.
    """
    return fold(
        o.left,
        replace(o, left=()),
        lambda o2, x: replace(o2, names=(*o2.names, x.name))
        if all(n in o2.names for n in x.needs)
        else replace(o2, left=(x, *o2.left)),
    )


def web_order(web: Web) -> Order:
    """Sorts the names of `web`. The ones in `left` need themselves, directly or through others, or they need such a
    name.
    """
    return fold(web, Order(left=web), lambda o, x: order_pass(o) if o.left else o)


def unseen(seen: tuple[str, ...], names: tuple[str, ...]) -> tuple[str, ...]:
    """`names` without the ones in `seen` and without repeats."""
    start: tuple[str, ...] = ()
    return fold(names, start, lambda all_, x: all_ if x in seen or x in all_ else (*all_, x))
