"""The operations of the core that Python doesn't have in exactly this form. They're written by hand and not proved.
`lake exe operations` checks them against the results from Lean, with unusual arguments.
"""

from __future__ import annotations

import re
from collections.abc import Callable, Iterable
from dataclasses import fields
from functools import lru_cache, reduce
from itertools import chain, takewhile
from json.encoder import encode_basestring
from typing import TYPE_CHECKING, Any, NoReturn, TypeVar

A = TypeVar("A")
B = TypeVar("B")

# What isn't tried again needs no memory, also in a text with millions of backslashes.
_TOKEN = re.compile(r'"(?:[^"\\\x00-\x1f]++|\\[^\x00-\x1f])*+["\\]?|[{}\[\]:,]|[^"{}\[\]:,]++')
_LOWER = {code: code + 32 for code in range(ord("A"), ord("Z") + 1)}

if TYPE_CHECKING:
    from dataclasses import replace as replace
else:
    _setters: dict[type, tuple[tuple[str, Callable[[object, Any], None]], ...]] = {}

    def replace(value, /, **changes):
        """A copy of a value with other fields. For the classes of the core it does the same as `dataclasses.replace` in less than half of the
        time. That matters because the core makes such a copy for almost every token of a JSON text."""
        cls = type(value)
        setters = _setters.get(cls)
        if setters is None:
            setters = tuple((field.name, cls.__dict__[field.name].__set__) for field in fields(cls))
            _setters[cls] = setters
        copy = cls.__new__(cls)
        for name, put in setters:
            put(copy, changes[name] if name in changes else getattr(value, name))
        return copy


def div(a: int, b: int) -> int:
    """Division of natural numbers. It rounds down, and dividing by zero gives zero."""
    return a // b if b else 0


def mod(a: int, b: int) -> int:
    """The rest of that division. With zero as the divisor, it's the number itself."""
    return a % b if b else a


def has(text: str, part: str) -> bool:
    """Whether `part` occurs in `text`. Unlike with `in`, an empty part never does."""
    return part != "" and part in text


def split(text: str, mark: str) -> tuple[str, ...]:
    """Splits a text at every mark. With an empty mark, the text isn't split."""
    return tuple(text.split(mark)) if mark else (text,)


def lower(text: str) -> str:
    """Only changes the letters from A to Z."""
    return text.translate(_LOWER)


def code_of(text: str) -> int:
    """The number of the first code point, or 0 for an empty text."""
    return ord(text[0]) if text else 0


def char_of(code: int) -> str:
    """The code point with this number. If there's none, as for halves of surrogate pairs, it's U+0000."""
    return "\0" if code > 0x10FFFF or 0xD800 <= code <= 0xDFFF else chr(code)


@lru_cache
def _cut(marks: str) -> re.Pattern[str]:
    each = re.escape(marks)
    return re.compile(f"[{each}]|[^{each}]+")


def pieces_of(text: str, marks: str) -> tuple[str, ...]:
    """Cuts a text before and after each code point that is in `marks`."""
    if not marks:
        return (text,) if text else ()
    return tuple(_cut(marks).findall(text))


def tokens_of(json: str) -> tuple[str, ...]:
    """Cuts a JSON text into texts with their quotes, the marks `{}[]:,`, and whatever is between them."""
    return tuple(_TOKEN.findall(json))


def as_json(text: str) -> str:
    """The text as a JSON string with its quotes."""
    return encode_basestring(text)


def byte_at(table: str, i: int) -> int:
    """The number of the character at a place of an ASCII text, or 0 behind the end."""
    return ord(table[i]) if i < len(table) else 0


def first(items: tuple[A, ...]) -> A | None:
    return items[0] if items else None


def last(items: tuple[A, ...]) -> A | None:
    return items[-1] if items else None


def some(value: A | None) -> A:
    """The value of an option, where a pattern has already shown that there is one."""
    assert value is not None
    return value


def or_else(value: A | None, other: A) -> A:
    return other if value is None else value


def map_some(value: A | None, f: Callable[[A], B]) -> B | None:
    return None if value is None else f(value)


def to_list(value: A | None) -> tuple[A, ...]:
    return () if value is None else (value,)


def find_some(items: tuple[A, ...], f: Callable[[A], B]) -> B | None:
    """The first result that isn't `None`."""
    return next((found for item in items if (found := f(item)) is not None), None)


def filter_map(items: tuple[A, ...], f: Callable[[A], B | None]) -> tuple[B, ...]:
    """All results that aren't `None`."""
    return tuple(found for item in items if (found := f(item)) is not None)


def flat_map(items: tuple[A, ...], f: Callable[[A], tuple[B, ...]]) -> tuple[B, ...]:
    return tuple(chain.from_iterable(map(f, items)))


def fold(items: Iterable[A], start: B, f: Callable[[B, A], B]) -> B:
    return reduce(f, items, start)


def take_while(items: tuple[A, ...], f: Callable[[A], bool]) -> tuple[A, ...]:
    """The items before the first one that doesn't pass."""
    return tuple(takewhile(f, items))


def unreachable() -> NoReturn:
    """Marks a branch that Lean has proved can't be reached."""
    raise AssertionError("decorum: unreachable branch reached; a value did not match its type")
