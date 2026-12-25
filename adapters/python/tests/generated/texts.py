# Generated from core/ by `lake exe render`. Don't edit it.

"""# Answers calls of the functions about texts, JSON and values

`answer` takes a call as JSON, such as `["plain", "Hello!"]`, and returns the result as JSON. It's printed for every language next to its tests,
so each of them has to give the same answers.
"""

from __future__ import annotations

from decorum_ai._prelude import (
    as_json,
    filter_map,
    first,
    fold,
    has,
    map_some,
    mod,
    or_else,
    unreachable,
)
from decorum_ai._core.text.tables import (
    TEXT_BREAK_BLOCKS,
    TEXT_BREAK_KINDS,
    TEXT_DECOMPOSED_PARTS,
    TEXT_DECOMPOSED_TABLE,
    TEXT_ORDER_TABLE,
    TEXT_PAIRED_PARTS,
    TEXT_PAIRED_TABLE,
    TEXT_SMALL_TABLE,
    TEXT_WORD_BLOCKS,
    TEXT_WORD_KINDS,
    text_codes,
    text_lower,
    text_one_line,
    text_strip,
)
from decorum_ai._core.text.normal import text_normal
from decorum_ai._core.text.words import text_plain
from decorum_ai._core.text.characters import text_characters, text_up_to
from decorum_ai._core.text.sentences import TextStream, text_stream_finish, text_stream_push
from decorum_ai._core.text.lines import (
    TextSlot,
    TextSlotWords,
    text_either,
    text_is_name,
    text_one_word,
    text_slots,
    text_spaced_once,
)
from decorum_ai._core.data.numeral import digits_of
from decorum_ai._core.data.json import (
    Json,
    JsonBool,
    JsonFrame,
    JsonList,
    JsonNull,
    JsonObj,
    JsonReadingValue,
    JsonReadingWrong,
    JsonStr,
    json_as_bool,
    json_as_int,
    json_as_text,
    json_fields,
    json_fixed,
    json_frame_add,
    json_frame_fields,
    json_get,
    json_is_list,
    json_is_object,
    json_items,
    json_number,
    json_of_int,
    json_read,
    json_same,
    json_sorted,
    json_text,
    json_twice,
)
from decorum_ai._core.data.compare import json_fits
from decorum_ai._core.values.day import (
    coming_days,
    day_read,
    day_short,
    moment_at,
    moment_fault,
    moment_read,
    moment_text,
)
from decorum_ai._core.values.locale import (
    LOCALE_ALIAS_TABLE,
    LOCALE_LOCALE_TABLE,
    LOCALE_MONTH_TABLE,
    LOCALE_NAME_TABLE,
    LOCALE_PATTERN_TABLE,
    LOCALE_WEEKDAY_TABLE,
    locale_day_text,
    locale_is_known,
    locale_moment_text,
    locale_of,
    locale_time_text,
    locale_usual,
)
from decorum_ai._core.values.languages import (
    LOCALE_PLACE_TABLE,
    among,
    language_name,
    phrase_json,
    phrase_of_json,
    phrase_text_in,
)
from decorum_ai._core.values.kinds import (
    Kind,
    KindCustom,
    Read,
    ReadOutside,
    ReadProblem,
    ReadUnfit,
    ReadValue,
    kind_accepts,
    kind_fault,
    kind_form,
    kind_hint,
    kind_json,
    kind_locale,
    kind_of_json,
    kind_read,
    read_of_answer,
)


def texts_texts(items: tuple[str, ...]) -> Json:
    return JsonList(items=tuple(JsonStr(text=text) for text in items))


def texts_maybe(json: Json | None) -> Json:
    return json if json is not None else JsonNull()


def texts_text(json: Json | None) -> str:
    return or_else(json_as_text(json) if json is not None else None, "")


def texts_kind_in(json: Json) -> Kind:
    return value if (value := kind_of_json(json)) is not None else KindCustom(hint="not a kind")


def texts_read_json(read: Read) -> Json:
    match read:
        case ReadValue(data=data, text=text):
            value = json_read(data)
            value2: Json = (
                value.json if isinstance(value, JsonReadingValue) else JsonStr(text=value.why)
            )
            return JsonObj(fields=(("value", value2), ("text", JsonStr(text=text))))
        case ReadProblem(why=why2):
            return JsonObj(fields=(("problem", JsonStr(text=why2)),))
        case ReadUnfit():
            return JsonNull()
        case ReadOutside():
            return JsonStr(text="outside")


def texts_slot(slot: TextSlot) -> Json:
    return (
        JsonStr(text=slot.text)
        if isinstance(slot, TextSlotWords)
        else JsonList(items=(JsonStr(text=slot.name),))
    )


def texts_stream(pieces: tuple[str, ...]) -> Json:
    """The sentences after each piece of a stream, and what is left at the end."""

    def each(all_: tuple[TextStream, JsonFrame], piece: str) -> tuple[TextStream, JsonFrame]:
        next_ = text_stream_push(all_[0], piece)
        return (next_[0], json_frame_add(all_[1], texts_texts(next_[1])))

    all_ = fold(pieces, (TextStream(), JsonFrame(is_list=True)), each)
    return JsonList(
        items=tuple(
            field[1]
            for field in json_frame_fields(
                json_frame_add(all_[1], texts_texts(text_stream_finish(all_[0])))
            )
        )
    )


def texts_long(n: int) -> Json:
    """What reading a JSON text with `n` characters gives, for the largest numbers that are allowed. Such a text is too long for a recording."""
    more = fold(
        tuple("1234567"),
        "é",
        lambda all_, x: "".join((all_, all_, all_, all_, all_, all_, all_, all_, all_, all_)),
    )
    value = json_read(as_json(more[: max(0, n - 2)]))
    return (
        json_of_int(len(texts_text(value.json)))
        if isinstance(value, JsonReadingValue)
        else JsonStr(text=value.why)
    )


def texts_sum(text: str) -> int:
    """A number that changes with each character."""
    return fold(text_codes(text), 0, lambda n, c: mod(n * 31 + c, 1000003))


# `lake exe render` refuses to go on if one is missing. A wrong character in a table only matters for a few texts, and no other test
# would get to all of them.
TEXTS_TABLES: tuple[str, ...] = (
    TEXT_WORD_BLOCKS,
    TEXT_WORD_KINDS,
    TEXT_BREAK_BLOCKS,
    TEXT_BREAK_KINDS,
    TEXT_DECOMPOSED_TABLE,
    TEXT_DECOMPOSED_PARTS,
    TEXT_PAIRED_TABLE,
    TEXT_PAIRED_PARTS,
    TEXT_SMALL_TABLE,
    TEXT_ORDER_TABLE,
    LOCALE_LOCALE_TABLE,
    LOCALE_WEEKDAY_TABLE,
    LOCALE_MONTH_TABLE,
    LOCALE_PATTERN_TABLE,
    LOCALE_ALIAS_TABLE,
    LOCALE_NAME_TABLE,
    LOCALE_PLACE_TABLE,
)


def texts_call(f: str, args: tuple[Json, ...]) -> Json:
    def arg(i: int) -> Json:
        return value if (value := first(args[i:])) is not None else JsonNull()

    def str_(i: int) -> str:
        return texts_text(first(args[i:]))

    if f == "normal":
        return JsonStr(text=text_normal(str_(0)))
    if f == "plain":
        return JsonStr(text=text_plain(str_(0)))
    if f == "lower":
        return JsonStr(text=text_lower(str_(0)))
    if f == "strip":
        return JsonStr(text=text_strip(str_(0)))
    if f == "oneLine":
        return JsonStr(text=text_one_line(str_(0)))
    if f == "spacedOnce":
        return JsonStr(text=text_spaced_once(str_(0)))
    if f == "reading":
        return JsonStr(
            text=text_one_word(str_(0)) if text_one_word(str_(0)) in ("yes", "no") else "other"
        )
    if f == "found":
        return JsonBool(value=has(f" {text_plain(str_(0))} ", f" {text_plain(str_(1))} "))
    if f == "characters":
        return texts_texts(text_characters(str_(0)))
    if f == "upTo":
        return JsonStr(text=text_up_to(str_(0), str_(1)))
    if f == "stream":
        return texts_stream(filter_map(json_items(arg(0)), json_as_text))
    if f == "slots":
        return JsonList(items=tuple(map(texts_slot, text_slots(str_(0)))))
    if f == "isName":
        return JsonBool(value=text_is_name(str_(0)))
    if f == "either":
        return JsonStr(text=text_either(filter_map(json_items(arg(0)), json_as_text)))
    if f == "read":
        value2 = json_read(str_(0))
        return (
            JsonList(
                items=(JsonStr(text=json_text(value2.json)), JsonStr(text=json_sorted(value2.json)))
            )
            if isinstance(value2, JsonReadingValue)
            else JsonStr(text=value2.why)
        )
    if f == "long":
        return texts_long(digits_of(json_text(arg(0))))
    if f == "tables":
        return JsonList(items=tuple(json_of_int(texts_sum(table)) for table in TEXTS_TABLES))
    if f == "same":
        return JsonBool(value=json_same(arg(0), arg(1)))
    if f == "fits":
        return JsonBool(value=json_fits(arg(0), arg(1)))
    if f == "fixed":
        return texts_maybe(map_some(json_fixed(arg(0)), json_of_int))
    if f == "types":
        return JsonList(
            items=(
                JsonBool(value=json_is_list(arg(0))),
                JsonBool(value=json_is_object(arg(0))),
                texts_maybe(
                    JsonBool(value=value3) if (value3 := json_as_bool(arg(0))) is not None else None
                ),
                texts_maybe(map_some(json_as_int(arg(0)), json_of_int)),
            )
        )
    if f == "fields":
        value2 = json_read(str_(0))
        json3: Json = value2.json if isinstance(value2, JsonReadingValue) else JsonNull()
        return JsonList(
            items=(
                texts_texts(tuple(field[0] for field in json_fields(json3))),
                texts_maybe(json_get(json3, str_(1))),
                texts_maybe(
                    JsonStr(text=text) if (text := json_twice(json3)) is not None else None
                ),
            )
        )
    if f == "number":
        return JsonStr(text=json_number(str_(0)))
    if f == "phrase":
        return texts_maybe(
            JsonList(items=(phrase_json(phrase), JsonStr(text=phrase_text_in(phrase, str_(1)))))
            if (phrase := phrase_of_json(arg(0))) is not None
            else None
        )
    if f == "hint":
        return JsonStr(text=kind_hint(texts_kind_in(arg(0))))
    if f == "kind":
        return kind_json(texts_kind_in(arg(0)))
    if f == "form":
        return JsonStr(text=kind_form(texts_kind_in(arg(0))))
    if f == "accepts":
        return JsonBool(value=kind_accepts(texts_kind_in(arg(0)), arg(1)))
    if f == "locale":
        return texts_maybe(
            JsonStr(text=text) if (text := kind_locale(texts_kind_in(arg(0)))) is not None else None
        )
    if f == "fault":
        return texts_maybe(
            JsonStr(text=text) if (text := kind_fault(texts_kind_in(arg(0)))) is not None else None
        )
    if f == "value":
        return texts_read_json(kind_read(texts_kind_in(arg(0)), str_(1), str_(2), str_(3)))
    if f == "answer":
        return texts_read_json(read_of_answer(arg(0)))
    if f == "languageName":
        return JsonStr(text=language_name(str_(0)))
    if f == "among":
        return texts_maybe(
            JsonStr(text=text)
            if (text := among(filter_map(json_items(arg(0)), json_as_text), str_(1))) is not None
            else None
        )
    if f == "tag":
        return texts_maybe(
            JsonStr(text=text) if (text := locale_usual(str_(0))) is not None else None
        )
    if f == "isKnown":
        return JsonBool(value=locale_is_known(str_(0)))
    if f == "parts":
        l = locale_of(str_(0))
        return texts_maybe(
            JsonList(
                items=(
                    JsonStr(text=locale_day_text(l, m.day)),
                    JsonStr(text=locale_time_text(l, m.minute if m.minute is not None else 0)),
                    JsonStr(text=day_short(m.day)),
                )
            )
            if (m := moment_read(str_(1))) is not None
            else None
        )
    if f == "moments":
        l = locale_of(str_(0))
        return texts_texts(
            tuple(
                locale_moment_text(l, m)
                if (m := moment_read(texts_text(moment))) is not None
                else ""
                for moment in json_items(arg(1))
            )
        )
    if f == "moment":
        return JsonStr(
            text=or_else(map_some(moment_read(str_(0)), moment_text), moment_fault(str_(0)))
        )
    if f == "at":
        return JsonStr(
            text=moment_text(
                moment_at(digits_of(json_text(arg(0))), or_else(json_as_int(arg(1)), 0))
            )
        )
    if f == "coming":
        return texts_maybe(
            JsonStr(text=coming_days(day)) if (day := day_read(str_(0))) is not None else None
        )
    return JsonStr(text=f"there's no function {f}")


def texts_neighbours(args: tuple[Json, ...]) -> str:
    """Calls a function with a text of many lines: a start, and any two of the characters in the last argument, one for each rule. The answer would
    be too long for a recording, so this is a number that depends on all of it.
    """

    def str_(i: int) -> str:
        return texts_text(first(args[i:]))

    roles = tuple(str_(2))
    lines: Json = JsonStr(text="\n".join(f"{str_(1)}{a}{b}" for a in roles for b in roles))
    return str(
        texts_sum(
            json_text(
                texts_call(str_(0), (JsonList(items=(lines,)) if str_(0) == "stream" else lines,))
            )
        )
    )


def texts_answer(line: str) -> str:
    """Answers a line."""
    value = json_read(line)
    if (
        isinstance(value, JsonReadingValue)
        and isinstance(value.json, JsonList)
        and value.json.items
        and isinstance(value.json.items[0], JsonStr)
    ):
        f = value.json.items[0].text
        args = value.json.items[1:]
        return texts_neighbours(args) if f == "neighbours" else json_text(texts_call(f, args))
    if isinstance(value, JsonReadingValue):
        return "a line has to be a list that starts with the name of a function"
    if isinstance(value, JsonReadingWrong):
        why = value.why
        return why
    unreachable()
