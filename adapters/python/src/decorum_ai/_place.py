"""Reads JSON strictly: a field that's missing, unknown, or has the wrong type is an error that says where it is. The generated
`_core/wire.py` uses this for the types of the core. The rules are in `conformance/README.steps.md`.
"""

from __future__ import annotations

import json
import re
from collections.abc import Callable
from itertools import accumulate
from math import isinf
from typing import NoReturn, TypeVar

A = TypeVar("A")
B = TypeVar("B")
N = TypeVar("N", bound=str)

MOST = 2**53 - 1

_not_brackets = re.compile(r'"(?:[^"\\]+|\\.)*+"?|[^][{}"]+', re.DOTALL)


def _deep(text: str) -> bool:
    """Whether more than 1,000 lists and objects are inside of each other. Python 3.13 doesn't raise an error if they use up the stack of a
    small thread. The process is gone.
    """
    if text.count("[") + text.count("{") <= 1000:
        return False
    steps = (1 if bracket in "[{" else -1 for bracket in _not_brackets.sub("", text))
    return max(accumulate(steps), default=0) > 1000


def parse(text: str) -> object:
    """A JSON text as a value. `json.loads` on its own also takes `NaN`, makes infinity of `1e400`, and
    gives another kind of error if there are too many lists in each other.
    """

    def refuse(constant: str) -> NoReturn:
        raise ValueError(f"{constant} isn't JSON")

    def fraction(written: str) -> float:
        value = float(written)
        if isinf(value):
            raise ValueError(f"the number {written} is too large")
        return value

    if _deep(text):
        raise ValueError("this JSON is too deep")
    try:
        value: object = json.loads(text, parse_constant=refuse, parse_float=fraction)
    except RecursionError:
        raise ValueError("this JSON is too deep") from None
    return value


class Place:
    """A value from `parse`, and where it was."""

    __slots__ = ("value", "name", "above")

    def __init__(self, value: object, name: str, above: Place | None = None) -> None:
        self.value = value
        self.name = name
        self.above = above

    @property
    def path(self) -> str:
        return self.name if self.above is None else self.above.path + self.name

    def fail(self, why: str) -> NoReturn:
        raise ValueError(f"{self.path}: {why}")

    def _object(self) -> dict[str, object]:
        if not isinstance(self.value, dict):
            self.fail("expected an object")
        return self.value

    def only(self, *names: str) -> None:
        """Allows only these fields."""
        for name in self._object():
            if name not in names:
                self.fail(f'there is no field "{name}"')

    def field(self, name: str, read: Callable[[Place], A]) -> A:
        """A field that has to be there."""
        fields = self._object()
        if name not in fields:
            self.fail(f'the field "{name}" is missing')
        return read(Place(fields[name], f".{name}", self))

    def field_or(self, name: str, read: Callable[[Place], A], other: B) -> A | B:
        """A field that has a default."""
        fields = self._object()
        return read(Place(fields[name], f".{name}", self)) if name in fields else other

    def fields(self, read: Callable[[Place], A]) -> tuple[tuple[str, A], ...]:
        """All fields, in their order."""
        return tuple(
            (whole_text(name), read(Place(value, f".{name}", self)))
            for name, value in self._object().items()
        )

    def item(self, index: int, read: Callable[[Place], A]) -> A:
        """An item of a list that's known to have it."""
        assert isinstance(self.value, list)
        return read(Place(self.value[index], f"[{index}]", self))

    def one_of(self, *names: N) -> N:
        for name in names:
            if name == self.value:
                return name
        self.fail("expected " + " or ".join(f'"{name}"' for name in names))

    def kind(self, *names: str) -> str:
        """The kind of a union."""
        return self.field("kind", lambda at: at.one_of(*names))


def _whole(at: Place, least: int) -> int:
    value = at.value
    # In Python, `True` is an `int` as well.
    if isinstance(value, int | float) and not isinstance(value, bool):
        if least <= value <= MOST and value == int(value):
            return int(value)
    at.fail(f"expected a whole number from {least} to {MOST}")


def natural(at: Place) -> int:
    return _whole(at, 0)


def integer(at: Place) -> int:
    return _whole(at, -MOST)


def flag(at: Place) -> bool:
    return at.value if isinstance(at.value, bool) else at.fail("expected true or false")


def text(at: Place) -> str:
    return whole_text(at.value) if isinstance(at.value, str) else at.fail("expected a text")


def whole_text(value: str) -> str:
    """Halves of surrogate pairs become U+FFFD."""
    try:
        value.encode()
    except UnicodeEncodeError:
        return value.encode("utf-16-le", "surrogatepass").decode("utf-16-le", "replace")
    return value


def items(read: Callable[[Place], A]) -> Callable[[Place], tuple[A, ...]]:
    def reads(at: Place) -> tuple[A, ...]:
        if not isinstance(at.value, list):
            at.fail("expected a list")
        return tuple(read(Place(value, f"[{index}]", at)) for index, value in enumerate(at.value))

    return reads


def option(read: Callable[[Place], A]) -> Callable[[Place], A | None]:
    return lambda at: None if at.value is None else read(at)


def pair(
    first: Callable[[Place], A], second: Callable[[Place], B]
) -> Callable[[Place], tuple[A, B]]:
    def reads(at: Place) -> tuple[A, B]:
        if not isinstance(at.value, list) or len(at.value) != 2:
            at.fail("expected a list with two items")
        return at.item(0, first), at.item(1, second)

    return reads


def number(text: str) -> int | float:
    """A number that the core has as a text."""
    try:
        return int(text)
    except ValueError:
        return float(text)
