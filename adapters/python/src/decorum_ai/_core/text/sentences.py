# Generated from core/ by `lake exe render`. Don't edit it.

"""# The sentences of a text

What the model writes is said sentence by sentence, while the rest is still being written. The rules are those of Unicode (UAX 29).
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Literal, TypeAlias

from ..._prelude import char_of, fold, replace
from ..text.growing import (
    TextGrowing,
    text_growing_add,
    text_growing_is_empty,
    text_growing_pieces,
    text_growing_text,
)
from ..text.tables import TEXT_BREAK_ROWS, text_break_class, text_codes, text_digit_at, text_strip


TEXT_ATTACHED_MARK: int = 4


TEXT_SPACE_BETWEEN: int = 5


TEXT_SMALL_LETTER: int = 6


TEXT_CAPITAL: int = 7


TEXT_OTHER_LETTER: int = 8


TEXT_NUMBER: int = 9


# A point, which can also belong to an abbreviation.
TEXT_POINT: int = 10


# A comma and the like.
TEXT_GOING_ON: int = 11


# A question mark and the like.
TEXT_ENDING: int = 12


# Quotes and brackets that close.
TEXT_CLOSING: int = 13


def text_is_line_break(k: int) -> bool:
    return 1 <= k and k <= 3


def text_is_end(k: int) -> bool:
    return k == TEXT_POINT or k == TEXT_ENDING


# Where in a sentence we are.
TextPlace: TypeAlias = Literal[
    "inside",
    # Behind a mark that can end it, behind the quotes after the mark, and behind the spaces after those.
    "mark",
    "closing",
    "space",
    # Behind a point and something that isn't a letter. If a small letter comes next, the sentence goes on.
    "unsure",
]


@dataclass(frozen=True, slots=True, kw_only=True)
class TextSentences:
    """A text that is being divided into sentences."""

    done: TextGrowing = TextGrowing()
    # The last sentence, which can go on.
    current: TextGrowing = TextGrowing()
    empty: bool = True
    # What belongs to the next sentence, unless a small letter comes.
    tail: TextGrowing = TextGrowing()
    place: TextPlace = "inside"
    # Whether the last mark was a point.
    abbreviated: bool = False
    before: int = 0
    last: int = 0


def text_sentences_put(s: TextSentences, k: int, c: str) -> TextSentences:
    """Adds a character to the last sentence."""
    return replace(
        s,
        current=text_growing_add(
            s.current
            if text_growing_is_empty(s.tail)
            else text_growing_add(s.current, text_growing_text(s.tail)),
            c,
        ),
        empty=False,
        tail=TextGrowing(),
        place="mark"
        if text_is_end(k)
        else "inside"
        if s.place == "inside" or s.place == "unsure"
        else "closing"
        if k == TEXT_CLOSING
        else "space"
        if k == TEXT_SPACE_BETWEEN
        else "inside",
        abbreviated=k == TEXT_POINT if text_is_end(k) else s.abbreviated,
        before=s.last,
        last=k,
    )


def text_sentences_cut(s: TextSentences) -> TextSentences:
    """Ends the last sentence."""
    return replace(
        s,
        done=s.done if s.empty else text_growing_add(s.done, text_growing_text(s.current)),
        current=s.tail,
        empty=text_growing_is_empty(s.tail),
        tail=TextGrowing(),
        place="inside",
    )


def text_sentences_continues(s: TextSentences, k: int) -> bool:
    """Whether the sentence goes on behind a mark, the quotes after it, or spaces."""
    return (
        (
            s.place == "mark"
            and s.abbreviated
            and (
                k == TEXT_NUMBER
                or (
                    k == TEXT_CAPITAL
                    and (s.before == TEXT_CAPITAL or s.before == TEXT_SMALL_LETTER)
                )
            )
        )
        or k == TEXT_GOING_ON
        or text_is_end(k)
        or k == TEXT_SPACE_BETWEEN
        or text_is_line_break(k)
        or (s.place != "space" and k == TEXT_CLOSING)
        or (s.abbreviated and k == TEXT_SMALL_LETTER)
    )


def text_sentences_add(s: TextSentences, code: int) -> TextSentences:
    k = text_digit_at(TEXT_BREAK_ROWS, text_break_class(code) + 1)
    c = char_of(code)
    if s.last == 1 and k == 2:
        return replace(s, current=text_growing_add(s.current, c), last=k)
    s2: TextSentences
    if text_is_line_break(s.last):
        src = text_sentences_cut(s)
        s2 = replace(src, before=0, last=0)
    else:
        s2 = s
    if k == TEXT_ATTACHED_MARK and not s2.empty:
        return (
            replace(s2, current=text_growing_add(s2.current, c))
            if text_growing_is_empty(s2.tail)
            else replace(s2, tail=text_growing_add(s2.tail, c))
        )
    match s2.place:
        case "inside":
            return text_sentences_put(s2, k, c)
        case "unsure":
            if k == TEXT_SMALL_LETTER:
                return text_sentences_put(s2, k, c)
            if (
                k == TEXT_OTHER_LETTER
                or k == TEXT_CAPITAL
                or text_is_line_break(k)
                or text_is_end(k)
            ):
                return text_sentences_put(text_sentences_cut(s2), k, c)
            return replace(s2, tail=text_growing_add(s2.tail, c), before=s2.last, last=k)
        case _:
            if text_sentences_continues(s2, k):
                return text_sentences_put(s2, k, c)
            if s2.abbreviated and k != TEXT_OTHER_LETTER and k != TEXT_CAPITAL:
                return replace(
                    s2,
                    tail=text_growing_add(TextGrowing(), c),
                    place="unsure",
                    before=s2.last,
                    last=k,
                )
            return text_sentences_put(text_sentences_cut(s2), k, c)


@dataclass(frozen=True, slots=True, kw_only=True)
class TextStream:
    """Splits a stream of text into sentences, so that each one can be said as soon as it's complete."""

    # Empty lines before the sentence that is still open.
    blank: TextGrowing = TextGrowing()
    current: TextSentences = TextSentences()


def text_whole(blank: TextGrowing, sentences: tuple[str, ...]) -> tuple[TextGrowing, TextGrowing]:
    """Adds empty lines to the sentence that follows them."""

    def each(x: tuple[TextGrowing, TextGrowing], sentence: str) -> tuple[TextGrowing, TextGrowing]:
        blank2 = x[0]
        out = x[1]
        return (
            (
                TextGrowing(),
                text_growing_add(out, text_growing_text(text_growing_add(blank2, sentence))),
            )
            if text_strip(sentence)
            else (text_growing_add(blank2, sentence), out)
        )

    return fold(sentences, (blank, TextGrowing()), each)


def text_stream_push(s: TextStream, text: str) -> tuple[TextStream, tuple[str, ...]]:
    """Adds text, and returns the sentences that are certain to be complete now."""
    current = fold(text_codes(text), s.current, text_sentences_add)
    current2 = current if text_growing_is_empty(current.tail) else text_sentences_cut(current)
    value = text_whole(s.blank, text_growing_pieces(current2.done))
    blank = value[0]
    out = value[1]
    return (
        TextStream(blank=blank, current=replace(current2, done=TextGrowing())),
        text_growing_pieces(out),
    )


def text_stream_finish(s: TextStream) -> tuple[str, ...]:
    """What is left at the end of the stream."""
    rest = f"{text_growing_text(s.blank)}{text_growing_text(s.current.current)}"
    return (rest,) if text_strip(rest) else ()
