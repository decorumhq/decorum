# Generated from core/ by `lake exe render`. Don't edit it.

"""# The characters of a text, and how much of it was heard

A character is what people count as one, such as `é`, 한, a family emoji or a flag, even if it has several code points. The rules are those of
Unicode (UAX 29).
"""

from __future__ import annotations

from dataclasses import dataclass

from ..._prelude import char_of, code_of, fold, mod, take_while
from ..text.growing import (
    TextGrowing,
    text_growing_add,
    text_growing_is_empty,
    text_growing_pieces,
    text_growing_text,
)
from ..text.tables import (
    TEXT_BREAK_ROWS,
    text_break_class,
    text_codes,
    text_digit_at,
    text_is_blank,
    text_is_invisible,
)
from ..text.normal import text_normal


TEXT_CARRIAGE_RETURN: int = 1


TEXT_LINE_FEED: int = 2


TEXT_JOINER: int = 5


# Half of a flag.
TEXT_REGIONAL: int = 6


TEXT_PREFIXED: int = 7


TEXT_LEADING: int = 9


TEXT_VOWEL: int = 10


TEXT_TRAILING: int = 11


TEXT_SYLLABLE: int = 12


TEXT_FULL_SYLLABLE: int = 13


TEXT_PICTURE: int = 14


# Indian consonants, and the signs that link them.
TEXT_CONSONANT: int = 15


TEXT_LINKER: int = 16


def text_character_class(c: int) -> int:
    """The role of a code point. Korean syllables are computed."""
    return (
        (TEXT_SYLLABLE if mod(max(0, c - 44032), 28) == 0 else TEXT_FULL_SYLLABLE)
        if 44032 <= c and c <= 55203
        else text_digit_at(TEXT_BREAK_ROWS, text_break_class(c))
    )


def text_is_control(k: int) -> bool:
    return 1 <= k and k <= 3


def text_is_mark(k: int) -> bool:
    """Marks: 4 and 17 differ in whether they may stand between Indian consonants."""
    return k == 4 or k == 17 or k == TEXT_LINKER


@dataclass(frozen=True, slots=True, kw_only=True)
class TextCharacters:
    """A text that is being divided into characters."""

    done: TextGrowing = TextGrowing()
    # The last character, which can go on.
    current: TextGrowing = TextGrowing()
    last: int = 0
    # Whether the last character is half a flag.
    half: bool = False
    # 1 behind an emoji, 2 if a joiner follows it.
    emoji: int = 0
    # 1 behind an Indian consonant, 2 if a linker follows it.
    linked: int = 0


def text_characters_holds(s: TextCharacters, k: int) -> bool:
    """Whether a code point with this role belongs to the last character."""
    if s.last == TEXT_CARRIAGE_RETURN:
        return k == TEXT_LINE_FEED
    if text_is_control(s.last) or text_is_control(k):
        return False
    return (
        text_is_mark(k)
        or k == TEXT_JOINER
        or k == 8
        or s.last == TEXT_PREFIXED
        or (
            s.last == TEXT_LEADING
            and (
                k == TEXT_LEADING
                or k == TEXT_VOWEL
                or k == TEXT_SYLLABLE
                or k == TEXT_FULL_SYLLABLE
            )
        )
        or (
            (s.last == TEXT_SYLLABLE or s.last == TEXT_VOWEL)
            and (k == TEXT_VOWEL or k == TEXT_TRAILING)
        )
        or ((s.last == TEXT_FULL_SYLLABLE or s.last == TEXT_TRAILING) and k == TEXT_TRAILING)
        or (s.linked == 2 and k == TEXT_CONSONANT)
        or (s.emoji == 2 and k == TEXT_PICTURE)
        or (s.half and k == TEXT_REGIONAL)
    )


def text_characters_add(s: TextCharacters, c: int) -> TextCharacters:
    k = text_character_class(c)
    same = not text_growing_is_empty(s.current) and text_characters_holds(s, k)
    return TextCharacters(
        done=s.done
        if same or text_growing_is_empty(s.current)
        else text_growing_add(s.done, text_growing_text(s.current)),
        current=text_growing_add(s.current if same else TextGrowing(), char_of(c)),
        last=k,
        half=k == TEXT_REGIONAL and not (same and s.half),
        emoji=1
        if k == TEXT_PICTURE or (s.emoji == 1 and text_is_mark(k))
        else 2
        if s.emoji == 1 and k == TEXT_JOINER
        else 0,
        linked=1
        if k == TEXT_CONSONANT
        else 2
        if s.linked > 0 and k == TEXT_LINKER
        else s.linked
        if k == 4 or k == TEXT_JOINER
        else 0,
    )


def text_characters(text: str) -> tuple[str, ...]:
    """The characters of a text, as people count them."""
    s = fold(text_codes(text), TextCharacters(), text_characters_add)
    return (
        ()
        if text_growing_is_empty(s.current)
        else text_growing_pieces(text_growing_add(s.done, text_growing_text(s.current)))
    )


def text_sound(character: str) -> str:
    """What is heard of a character. It's empty for spaces, emoji and flags."""
    first_ = code_of(character)
    k = text_character_class(first_)
    if text_is_blank(first_) or k == TEXT_PICTURE or k == TEXT_REGIONAL:
        return ""
    return "".join(
        char_of(c)
        for c in text_codes(text_normal(character))
        if not text_is_invisible(c) and c != 8419
    )


def text_up_to(text: str, heard: str) -> str:
    """The start of `text` that `heard` covers, exactly as it's written in `text`. The two are compared character by character. Spaces and
    emoji can differ, but at any other difference the comparison stops. So an output that says "twelve hundred" for "1200" still has
    to report "1200".
    """
    written = tuple((c, text_sound(c)) for c in text_characters(text))
    loud = tuple(s for s in (c2[1] for c2 in written) if s)
    sounds = tuple(s for s in tuple(map(text_sound, text_characters(heard))) if s)

    def each(x: tuple[str, str]) -> bool:
        a = x[0]
        b = x[1]
        return a == b

    same = len(take_while(tuple(zip(loud, sounds, strict=False)), each))
    if same == len(loud):
        return text

    def each2(x2: tuple[int, tuple[int, int]], x: tuple[str, str]) -> tuple[int, tuple[int, int]]:
        left = x2[0]
        size = x2[1][0]
        silent = x2[1][1]
        c = x[0]
        sound = x[1]
        if not sound:
            return (left, (size, silent + len(c)))
        return (
            (max(0, left - 1), (size + silent + len(c), 0)) if left > 0 else (left, (size, silent))
        )

    value = fold(written, (same, (0, 0)), each2)
    size = value[1][0]
    return text[:size]
