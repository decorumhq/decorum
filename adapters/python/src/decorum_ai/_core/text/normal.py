# Generated from core/ by `lake exe render`. Don't edit it.

"""# One way to write each character (NFKC)

The same text can be written in several ways: `é` as one code point or as two, digits in full width, ligatures. Before texts are compared,
they're brought into one form.
"""

from __future__ import annotations

from dataclasses import dataclass

from ..._prelude import (
    char_of,
    div,
    first,
    flat_map,
    fold,
    mod,
    or_else,
    replace,
    take_while,
    to_list,
    unreachable,
)
from ..text.growing import TextGrowing, text_growing_add, text_growing_text
from ..text.tables import (
    TEXT_DECOMPOSED,
    TEXT_ORDER,
    TEXT_PAIRED,
    TEXT_WORD_ROWS,
    text_codes,
    text_digit_at,
    text_mapping_get,
    text_word_class,
)


def text_parts_of(c: int) -> tuple[int, ...]:
    """The parts of a code point. Those of Korean syllables are computed."""
    if 44032 <= c and c <= 55203:
        i = max(0, c - 44032)
        start: tuple[int, ...] = (4352 + div(i, 588), 4449 + div(mod(i, 588), 28))
        return start if mod(i, 28) == 0 else (*start, 4519 + mod(i, 28))
    parts = text_mapping_get(TEXT_DECOMPOSED, c)
    if not parts:
        return (c,)
    return parts


def text_behind(b: int, pairs: tuple[int, ...]) -> int | None:
    """Finds `b` in a list of pairs, and returns what stands behind it."""
    start: tuple[int | None, int | None] = (None, None)

    def each(found: tuple[int | None, int | None], x: int) -> tuple[int | None, int | None]:
        if found[1] is None:
            result = found[0]
            return (result, x)
        if found[1] is not None:
            result = found[0]
            second = found[1]
            return (x if second == b else result, None)
        unreachable()

    value = fold(pairs, start, each)
    return value[0]


def text_combined(a: int, b: int) -> int | None:
    """The code point that two of them combine to."""
    if 4352 <= a and a <= 4370 and 4449 <= b and b <= 4469:
        return 44032 + (max(0, a - 4352) * 21 + max(0, b - 4449)) * 28
    if 44032 <= a and a <= 55203 and mod(max(0, a - 44032), 28) == 0 and 4520 <= b and b <= 4546:
        return a + max(0, b - 4519)
    return text_behind(b, text_mapping_get(TEXT_PAIRED, a))


@dataclass(frozen=True, slots=True, kw_only=True)
class TextMark:
    """A mark, such as an accent, and its place among the marks of a character."""

    code: int
    order: int


@dataclass(frozen=True, slots=True, kw_only=True)
class TextNormal:
    """A text that is being normalized. The last character is still open, because more marks can follow."""

    done: TextGrowing = TextGrowing()
    base: int | None = None
    # In their canonical order.
    marks: tuple[TextMark, ...] = ()


def text_normal_combine(n: TextNormal) -> TextNormal:
    """Combines the base with those marks for which there's a code point. A mark behind another one of the same order stays as it is."""

    def each(n2: TextNormal, mark: TextMark) -> TextNormal:
        value: int | None = (
            None
            if any(x.order == mark.order for x in n2.marks)
            else text_combined(n2.base, mark.code)
            if n2.base is not None
            else None
        )
        return (
            replace(n2, base=value) if value is not None else replace(n2, marks=(*n2.marks, mark))
        )

    return fold(n.marks, replace(n, marks=()), each)


def text_normal_closed(n: TextNormal) -> TextGrowing:
    """The text so far, with the open character."""
    n2 = text_normal_combine(n)
    return text_growing_add(
        n2.done, "".join(char_of(c) for c in (*to_list(n2.base), *(m.code for m in n2.marks)))
    )


# Real characters have a few marks at most. Behind 30 of them, the next one starts again, because putting thousands in order would
# take minutes. Unicode has the same limit for texts that are read bit by bit (UAX 15).
TEXT_MOST_MARKS: int = 30


def text_normal_add(n: TextNormal, c: int) -> TextNormal:
    order = or_else(first(text_mapping_get(TEXT_ORDER, c)), 0)
    if order == 0:
        last_ = text_normal_combine(n)
        value: int | None = (
            None
            if last_.marks
            else text_combined(last_.base, c)
            if last_.base is not None
            else None
        )
        return (
            replace(last_, base=value)
            if value is not None
            else TextNormal(done=text_normal_closed(n), base=c)
        )
    if TEXT_MOST_MARKS <= len(n.marks):
        return TextNormal(done=text_normal_closed(n), marks=(TextMark(code=c, order=order),))
    before = take_while(n.marks, lambda x: x.order <= order)
    return replace(n, marks=(*before, TextMark(code=c, order=order), *n.marks[len(before) :]))


def text_normal(text: str) -> str:
    """The text in the form NFKC of Unicode 17."""
    all_ = text_codes(text)
    if any(160 <= c and text_digit_at(TEXT_WORD_ROWS, text_word_class(c) + 2) == 1 for c in all_):
        return text_growing_text(
            text_normal_closed(fold(flat_map(all_, text_parts_of), TextNormal(), text_normal_add))
        )
    return text
