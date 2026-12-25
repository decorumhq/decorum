# Generated from core/ by `lake exe render`. Don't edit it.

"""# The words of a text, to find quotes in it

The rules are those of Unicode (UAX 29), without dictionaries. In Chinese and Japanese, every character is a word, and in Thai, Lao, Khmer and
Burmese every letter with its marks. A dictionary would divide the same words differently, depending on what's around them, and then some
quotes wouldn't be found. Unicode keeps Katakana together, but then nobody could quote チーズバーガー from チーズバーガーセット.

Numbers are the exception, because "fifty" isn't a quote from "two hundred and fifty": the characters of 二百五十 are one word, and so are
those of ยี่สิบห้า.
"""

from __future__ import annotations

from dataclasses import dataclass

from ..._prelude import char_of, code_of, fold, replace, split
from ..text.growing import TextGrowing, text_growing_add, text_growing_is_empty, text_growing_text
from ..text.tables import (
    TEXT_WORD_ROWS,
    text_codes,
    text_digit_at,
    text_small_text,
    text_strip,
    text_word_class,
)
from ..text.normal import text_normal


TEXT_A_LETTER: int = 1


TEXT_HEBREW: int = 2


TEXT_DIGIT: int = 3


TEXT_CONNECTOR: int = 5


TEXT_MID_LETTER: int = 6


TEXT_MID_NUMBER: int = 7


TEXT_MID_BOTH: int = 8


TEXT_APOSTROPHE: int = 9


TEXT_QUOTES: int = 10


# Marks and invisible characters. They belong to what comes before them.
TEXT_ATTACHED: int = 11


TEXT_HANGUL: int = 13


# Chinese digits like 五, and the signs for tens like 十.
TEXT_HAN_DIGIT: int = 14


TEXT_HAN_TEN: int = 15


# 期 as in 星期五, before the number of a weekday.
TEXT_BEFORE_WEEKDAY: int = 16


# 点 and 号, behind the number in a time or a date.
TEXT_AFTER_CLOCK: int = 17


# The letters of Thai, Lao, Khmer and Burmese.
TEXT_SOUTHEAST: int = 18


# The signs for larger units, such as 百 and 万.
TEXT_HAN_HUNDRED: int = 19


# Not in the table: a Chinese digit behind `TEXT_BEFORE_WEEKDAY`.
TEXT_WEEKDAY: int = 20


def text_is_western(k: int) -> bool:
    return k == TEXT_A_LETTER or k == TEXT_HEBREW


def text_is_han(k: int) -> bool:
    return k == TEXT_HAN_DIGIT or k == TEXT_HAN_TEN or k == TEXT_HAN_HUNDRED


def text_is_spoken(k: int) -> bool:
    return (1 <= k and k <= 3) or 12 <= k


def text_joins(a: int, b: int) -> bool:
    """Whether two neighbours are in the same word."""
    if b == TEXT_CONNECTOR:
        return a == TEXT_DIGIT or a == TEXT_CONNECTOR or text_is_western(a)
    if text_is_western(a):
        return text_is_western(b) or b == TEXT_DIGIT
    if a == TEXT_DIGIT:
        return text_is_western(b) or b == TEXT_DIGIT or b == TEXT_HAN_TEN or b == TEXT_HAN_HUNDRED
    if a == TEXT_CONNECTOR:
        return text_is_western(b) or b == TEXT_DIGIT
    return (
        text_is_han(b) or b == TEXT_DIGIT
        if a == TEXT_HAN_HUNDRED
        else (text_is_han(a) and text_is_han(b)) or (a == TEXT_HANGUL and b == TEXT_HANGUL)
    )


def text_may_hold(a: int, mid: int) -> bool:
    """Whether `mid` may stand inside a word behind `a`, like the point in "3.5" and the apostrophe in "don't". It depends on what comes
    next.
    """
    return (
        (
            text_is_western(a)
            and (mid == TEXT_MID_LETTER or mid == TEXT_MID_BOTH or mid == TEXT_APOSTROPHE)
        )
        or (a == TEXT_HEBREW and mid == TEXT_QUOTES)
        or (
            a == TEXT_DIGIT
            and (mid == TEXT_MID_NUMBER or mid == TEXT_MID_BOTH or mid == TEXT_APOSTROPHE)
        )
        or (a == TEXT_WEEKDAY and (mid == TEXT_HAN_TEN or mid == TEXT_HAN_HUNDRED))
    )


def text_resolves(a: int, mid: int, b: int) -> bool:
    """Whether the word goes on with `b` behind `mid`."""
    return (
        b == TEXT_DIGIT
        if a == TEXT_DIGIT
        else b == TEXT_HEBREW
        if mid == TEXT_QUOTES
        else text_is_western(b)
    )


@dataclass(frozen=True, slots=True, kw_only=True)
class TextWords:
    """A text that is being divided into words."""

    # The words so far, each with a space in front.
    done: TextGrowing = TextGrowing()
    # Whether the last word can go on.
    inside: bool = False
    # What only belongs to a word if the right thing follows.
    held: TextGrowing = TextGrowing()
    mid: int = 0
    last: int = 0
    # Whether there are letters whose numbers have to be found with `text_join_numbers`.
    southeast: bool = False


def text_words_start(w: TextWords, k: int, c: str) -> TextWords:
    """Starts again with a character that doesn't belong to what comes before it."""
    return TextWords(
        done=text_growing_add(w.done, f" {c}") if text_is_spoken(k) else w.done,
        inside=text_is_spoken(k),
        held=text_growing_add(TextGrowing(), c) if k == TEXT_CONNECTOR else TextGrowing(),
        mid=k,
        last=TEXT_WEEKDAY if k == TEXT_HAN_DIGIT and w.last == TEXT_BEFORE_WEEKDAY else k,
        southeast=w.southeast or k == TEXT_SOUTHEAST,
    )


def text_words_go(w: TextWords, k: int, c: str) -> TextWords:
    """Adds a character while nothing is held."""
    if w.inside and text_joins(w.last, k):
        return replace(w, done=text_growing_add(w.done, c), last=k)
    return (
        replace(w, held=text_growing_add(TextGrowing(), c), mid=k)
        if w.inside and text_may_hold(w.last, k)
        else text_words_start(w, k, c)
    )


def text_words_keep(w: TextWords, last_: int) -> TextWords:
    """Decides that what is held belongs to the word."""
    return replace(
        w, done=text_growing_add(w.done, text_growing_text(w.held)), held=TextGrowing(), last=last_
    )


def text_words_add(w: TextWords, code: int) -> TextWords:
    """Adds a code point."""
    k = text_digit_at(TEXT_WORD_ROWS, text_word_class(code))
    c = "'" if code == 8217 else text_small_text(code)
    if k == TEXT_ATTACHED:
        return (
            (replace(w, done=text_growing_add(w.done, c)) if w.inside else w)
            if text_growing_is_empty(w.held)
            else replace(w, held=text_growing_add(w.held, c))
        )
    if text_growing_is_empty(w.held):
        return text_words_go(w, k, c)
    if not w.inside:
        if text_joins(TEXT_CONNECTOR, k):
            return replace(
                w,
                done=text_growing_add(w.done, f" {text_growing_text(w.held)}{c}"),
                inside=True,
                held=TextGrowing(),
                last=k,
            )
        return text_words_start(w, k, c)
    if w.last == TEXT_WEEKDAY:
        if text_is_han(k):
            return replace(w, held=text_growing_add(w.held, c))
        return (
            text_words_start(
                replace(w, done=text_growing_add(w.done, f" {text_growing_text(w.held)}")), k, c
            )
            if k == TEXT_AFTER_CLOCK
            else text_words_go(text_words_keep(w, w.mid), k, c)
        )
    if text_resolves(w.last, w.mid, k):
        src = text_words_keep(w, k)
        return replace(src, done=text_growing_add(text_words_keep(w, k).done, c))
    return (
        text_words_start(text_words_keep(w, k), k, c)
        if w.last == TEXT_HEBREW and w.mid == TEXT_APOSTROPHE
        else text_words_start(w, k, c)
    )


def text_words_text(w: TextWords) -> str:
    """The words so far, each with a space in front."""
    if w.inside and (
        (w.last == TEXT_HEBREW and w.mid == TEXT_APOSTROPHE) or w.last == TEXT_WEEKDAY
    ):
        return text_growing_text(text_words_keep(w, 0).done)
    return text_growing_text(w.done)


# Words for numbers, as in CLDR's rules for spelling them out, apart from the large ones in Lao, which CLDR has in Thai. In front and behind,
# they have a digit that says what they join with: 1 is for a digit, 2 for ten, a hundred and so on. Longer words come before their parts.
#
# In Burmese, the word for two also means year, and 10 years are written like 12. So it has a 3 in front and doesn't join with a ten before it, unless
# that has the ending for it, a 4.
TEXT_NUMBER_WORDS: str = (
    "1ศูนย์1 1หนึ่ง1 1สอง1 1สาม1 1สี่1 1ห้า1 1หก1 1เจ็ด1 1แปด1 1เก้า1 1เอ็ด1 1ยี่1 2สิบ2 2ร้อย2 2พัน2 2หมื่น2 2แสน2 2ล้าน2 "
    + "1ສູນ1 1ໜຶ່ງ1 1ນຶ່ງ1 1ສອງ1 1ສາມ1 1ສີ່1 1ຫ້າ1 1ຫົກ1 1ເຈັດ1 1ແປດ1 1ເກົ້າ1 1ເອັດ1 2ສິບ2 2ຊາວ2 2ຮ້ອຍ2 2ພັນ2 2ໝື່ນ2 2ແສນ2 2ລ້ານ2 "
    + "1សូន្យ1 1ប្រាំមួយ1 1ប្រាំពីរ1 1ប្រាំបី1 1ប្រាំបួន1 1មួយ1 1ពីរ1 1បី1 1បួន1 1ប្រាំ1 2ដប់2 2ម្ភៃ2 2សាមសិប2 2សែសិប2 2ហាសិប2 2ហុកសិប2 2ចិតសិប2 "
    + "2ប៉ែតសិប2 2កៅសិប2 2រយ2 2ពាន់2 2ម៉ឺន2 2សែន2 2លាន2 2កោដិ2 "
    + "1သုည1 1တစ်1 1သုံး1 1လေး1 1ငါး1 1ခြောက်1 1ခုနှစ်1 1ခုနစ်1 1ရှစ်1 1ကိုး1 3နှစ်1 2ဆယ့်4 2ဆယ်2 2ရာ့4 2ရာ2 2ထောင့်4 2ထောင်2 2သောင်း2 2သိန်း2 2သန်း2 2ကုဋေ2"
)


def text_spaced(words: str) -> str:
    """Words with a space in front, but now each with one on both sides, so that a word can be replaced without looking at its neighbours."""
    return "  ".join(split(words, " "))[1:] + " "


def text_sign_of(digit: str) -> str:
    """The signs that take the places of the digits in `TEXT_NUMBER_WORDS` while a text is worked on. They're never in a word."""
    return char_of(max(0, code_of(digit) - 48))


def _text_numbers() -> tuple[tuple[str, str], ...]:
    def each(entry: str) -> tuple[str, str]:
        word = entry[1:][: max(0, len(entry) - 2)]
        word2 = text_normal(word)
        return (
            text_spaced(text_words_text(fold(text_codes(word2), TextWords(), text_words_add))),
            f"{text_sign_of(entry[:1])}{word2}{text_sign_of(entry[max(0, len(entry) - 1) :])}",
        )

    return tuple(map(each, split(TEXT_NUMBER_WORDS, " ")))


# How each number is divided into words, and what it's replaced with.
TEXT_NUMBERS: tuple[tuple[str, str], ...] = _text_numbers()


def text_join_numbers(words: str) -> str:
    """Makes one word out of the words of each number."""

    def each(text: str, x: tuple[str, str]) -> str:
        word = x[0]
        sign = x[1]
        return sign.join(split(text, word))

    marked = fold(TEXT_NUMBERS, text_spaced(words), each)
    joined = fold(
        ("12", "32", "21", "22", "41", "43"),
        marked,
        lambda text, pair: "".join(
            split(text, f"{text_sign_of(pair[:1])}{text_sign_of(pair[1:])}")
        ),
    )
    return fold(
        ("1", "2", "3", "4"), joined, lambda text, sign: " ".join(split(text, text_sign_of(sign)))
    )


def text_plain(text: str) -> str:
    """The words of a text in small letters and without punctuation, so that quotes can be found in it. A text without words, such as "👍" or
    "?", is returned as it is, because it also says something. The result is only empty if the text was.
    """
    normal = text_strip(text_normal(text))
    words = fold(text_codes(normal), TextWords(), text_words_add)
    found = text_join_numbers(text_words_text(words)) if words.southeast else text_words_text(words)
    found2 = " ".join(word for word in split(found, " ") if word)
    return found2 if found2 else normal
