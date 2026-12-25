# Generated from core/ by `lake exe render`. Don't edit it.

"""# Taking texts apart

Lines with values in them, names, lists for a reader, and the one-word answers of a model.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import TypeAlias

from ..._prelude import (
    code_of,
    first,
    flat_map,
    fold,
    last,
    or_else,
    pieces_of,
    replace,
    split,
    unreachable,
)
from ..text.growing import TextGrowing, text_growing_add, text_growing_pieces, text_growing_text
from ..text.tables import (
    text_codes,
    text_is_blank,
    text_is_letter,
    text_is_spelled,
    text_lower,
    text_one_line,
    text_strip,
)


@dataclass(frozen=True, slots=True, kw_only=True)
class TextSlotWords:
    text: str


@dataclass(frozen=True, slots=True, kw_only=True)
class TextSlotValue:
    name: str


# A part of a line such as `Move {visit}?`.
TextSlot: TypeAlias = TextSlotWords | TextSlotValue


@dataclass(frozen=True, slots=True, kw_only=True)
class TextSlots:
    """A line that is being divided."""

    # What ends with the name of a value, without the brace behind it.
    done: TextGrowing = TextGrowing()
    # What comes after that.
    tail: TextGrowing = TextGrowing()
    # Whether `tail` has an open brace.
    is_open: bool = False


def text_slots_add(s: TextSlots, piece: str) -> TextSlots:
    if s.is_open and piece == "}":
        return TextSlots(done=text_growing_add(s.done, text_growing_text(s.tail)))
    return replace(s, tail=text_growing_add(s.tail, piece), is_open=s.is_open or piece == "{")


def text_words_in(text: str) -> tuple[TextSlot, ...]:
    return (TextSlotWords(text=text),) if text else ()


def text_slots(line: str) -> tuple[TextSlot, ...]:
    """Splits a line like `Move {visit}?` into words and the names of values. Braces that don't belong to a pair are words."""
    s = fold(pieces_of(line, "{}"), TextSlots(), text_slots_add)

    def each(part_: str) -> tuple[TextSlot, ...]:
        name = or_else(last(split(part_, "{")), "")
        return (
            *text_words_in(part_[: max(0, max(0, len(part_) - len(name)) - 1)]),
            TextSlotValue(name=text_strip(name)),
        )

    return (*flat_map(text_growing_pieces(s.done), each), *text_words_in(text_growing_text(s.tail)))


def text_is_name(text: str) -> bool:
    """Whether a text can be the name of a fact: letters, digits and `_`, without a digit at the start."""
    all_ = text_codes(text)
    return (
        (c := first(all_)) is not None
        and (c == 95 or text_is_letter(c))
        and all(c2 == 95 or text_is_spelled(c2) for c2 in all_)
    )


def text_either(texts: tuple[str, ...]) -> str:
    """A list for people to choose from: `"a"`, `"a" or "b"`, `"a", "b", or "c"`."""
    value = texts[::-1]
    if not value:
        return ""
    if value and not value[1:]:
        one = value[0]
        return one
    if value and value[1:] and not value[1:][1:]:
        b = value[0]
        a = value[1:][0]
        return f"{a} or {b}"
    if value:
        last_ = value[0]
        before = value[1:]
        return ", ".join(before[::-1]) + f", or {last_}"
    unreachable()


def text_loose(text: str) -> str:
    """A text the way evals compare it: on one line, without extra spaces, and in small letters."""
    return text_lower(text_one_line(text))


def text_spaced_once(text: str) -> str:
    """The text with every run of spaces and line breaks as one space, also at both ends."""
    all_ = text_codes(text)

    def side(c: int | None) -> str:
        return " " if c is not None and text_is_blank(c) else ""

    inner = text_one_line(text)
    return f"{side(first(all_))}{inner}{side(last(all_))}" if inner else side(first(all_))


def text_without_thoughts(text: str) -> str:
    """What a model has written behind its thoughts, if it starts with them."""
    value = split(text, "<think>")
    if value and value[1:]:
        before = value[0]
        rest = text[len(before) + 7 :]
        value2 = split(rest, "</think>")
        if value2 and value2[1:]:
            thoughts = value2[0]
            return text if text_strip(before) else rest[len(thoughts) + 8 :]
        return text
    return text


def text_one_word(text: str) -> str:
    """The letters from a to z in an answer that should be one word, such as "yes" for `**Yes.**`."""
    return "".join(
        c
        for c in tuple(text_lower(text_strip(text_without_thoughts(text))))
        if 97 <= code_of(c) and code_of(c) <= 122
    )
