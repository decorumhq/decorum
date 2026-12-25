# Generated from core/ by `lake exe render`. Don't edit it.

"""# JSON

Agents, notes from the model, and values of the application are JSON. It's read and written here, so that every language gets the same
values and the same messages for mistakes.

Objects keep the order of the author. Numbers keep all their digits. A name that occurs twice in an object is kept twice, and
`Json.get` finds the last one, as in JavaScript. What can't be read is an error, and nothing is left out.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Literal, TypeAlias

from ..._prelude import (
    as_json,
    char_of,
    code_of,
    filter_map,
    first,
    fold,
    has,
    last,
    map_some,
    or_else,
    pieces_of,
    replace,
    split,
    take_while,
    tokens_of,
)
from ..text.growing import TextGrowing, text_growing_add, text_growing_text
from ..text.tables import text_codes
from ..data.numeral import (
    LARGEST,
    digits_of,
    is_digit,
    numeral_fixed,
    numeral_read,
    numeral_text,
    only_digits,
)


@dataclass(frozen=True, slots=True, kw_only=True)
class JsonNull:
    pass


@dataclass(frozen=True, slots=True, kw_only=True)
class JsonBool:
    value: bool


@dataclass(frozen=True, slots=True, kw_only=True)
class JsonNum:
    """The number as JavaScript writes it. See `Numeral`."""

    text: str


@dataclass(frozen=True, slots=True, kw_only=True)
class JsonStr:
    text: str


@dataclass(frozen=True, slots=True, kw_only=True)
class JsonList:
    items: tuple[Json, ...]


@dataclass(frozen=True, slots=True, kw_only=True)
class JsonObj:
    fields: tuple[tuple[str, Json], ...]


# A JSON value.
Json: TypeAlias = JsonNull | JsonBool | JsonNum | JsonStr | JsonList | JsonObj


def json_text(json: Json) -> str:
    """The JSON text, without spaces, as `JSON.stringify` writes it."""
    match json:
        case JsonNull():
            return "null"
        case JsonBool(value=value):
            return "true" if value else "false"
        case JsonNum(text=text):
            return text
        case JsonStr(text=text):
            return as_json(text)
        case JsonList(items=items):
            return "[" + ",".join(json_text(item) for item in items) + "]"
        case JsonObj(fields=fields):
            return (
                "{"
                + ",".join(f"{as_json(field[0])}:{json_text(field[1])}" for field in fields)
                + "}"
            )


def json_sorted(json: Json) -> str:
    """A JSON text that is the same for every order of the fields, for hashes and to compare values."""
    match json:
        case JsonList(items=items):
            return "[" + ",".join(json_sorted(item) for item in items) + "]"
        case JsonObj(fields=fields):
            return (
                "{"
                + ",".join(
                    tuple(
                        sorted(
                            tuple(
                                f"{as_json(field[0])}:{json_sorted(field[1])}" for field in fields
                            )
                        )
                    )
                )
                + "}"
            )
        case _:
            return json_text(json)


def json_same(a: Json, b: Json) -> bool:
    """Whether two values are the same. The order of the fields makes no difference."""
    return json_sorted(a) == json_sorted(b)


def json_fields(json: Json) -> tuple[tuple[str, Json], ...]:
    """The fields of an object, or none for anything else."""
    return json.fields if isinstance(json, JsonObj) else ()


def json_get(json: Json, name: str) -> Json | None:
    """The field with this name. If there are several, it's the last one."""
    return (
        field[1]
        if (
            field := next((field2 for field2 in json_fields(json)[::-1] if field2[0] == name), None)
        )
        is not None
        else None
    )


def json_items(json: Json) -> tuple[Json, ...]:
    """The items of a list, or none for anything else."""
    return json.items if isinstance(json, JsonList) else ()


def json_is_list(json: Json) -> bool:
    """Whether it's a list."""
    return isinstance(json, JsonList)


def json_is_object(json: Json) -> bool:
    """Whether it's an object."""
    return isinstance(json, JsonObj)


def json_as_text(json: Json) -> str | None:
    """The text, or `None` for anything else."""
    return json.text if isinstance(json, JsonStr) else None


def json_as_bool(json: Json) -> bool | None:
    """`true` or `false`, or `None` for anything else."""
    return json.value if isinstance(json, JsonBool) else None


def json_fixed(json: Json) -> int | None:
    """A number in ten-thousandths, rounded, or `None` if it isn't a number or too large to be compared exactly."""
    return map_some(numeral_read(json.text), numeral_fixed) if isinstance(json, JsonNum) else None


def json_as_int(json: Json) -> int | None:
    """A whole number, or `None` for anything else."""
    if isinstance(json, JsonNum):
        digits = json.text[1:] if json.text[:1] == "-" else json.text
        if only_digits(digits) and len(digits) <= 16 and digits_of(digits) <= LARGEST:
            return digits_of(digits) if digits == json.text else -digits_of(digits)
        return None
    return None


def json_number(written: str) -> str:
    """A number from a JSON text the way it's kept in `JsonNum`. The adapters read some JSON by themselves, and use this for the numbers there."""
    return or_else(map_some(numeral_read(written), numeral_text), written)


def json_of_int(value: int) -> Json:
    """A whole number as JSON."""
    return JsonNum(text=str(value))


def json_twice(json: Json) -> str | None:
    """A name that occurs twice in the same object, here or further inside."""
    match json:
        case JsonList(items=items):
            return first(filter_map(items, lambda item: json_twice(item)))
        case JsonObj(fields=fields):
            names = tuple(sorted(tuple(field[0] for field in fields)))
            start: tuple[str | None, str | None] = (None, None)

            def each(x: tuple[str | None, str | None], name: str) -> tuple[str | None, str | None]:
                before = x[0]
                found = x[1]
                return (name, name if before == name else found)

            found2 = fold(names, start, each)
            return or_else(found2[1], first(filter_map(fields, lambda field: json_twice(field[1]))))
        case _:
            return None


@dataclass(frozen=True, slots=True, kw_only=True)
class JsonReadingValue:
    json: Json


@dataclass(frozen=True, slots=True, kw_only=True)
class JsonReadingWrong:
    why: str


# What was read, or why the text isn't JSON.
JsonReading: TypeAlias = JsonReadingValue | JsonReadingWrong


# How deep lists and objects can be inside each other. The stack of some languages is small.
JSON_DEEPEST: int = 100


# How many code points a text can have.
JSON_LONGEST: int = 10000000


# What has to come next.
JsonExpects: TypeAlias = Literal[
    "value",
    "valueOrEnd",
    "name",
    "nameOrEnd",
    "colon",
    "commaOrEnd",
    # Behind the end only spaces can come.
    "nothing",
]


@dataclass(frozen=True, slots=True, kw_only=True)
class JsonFrame:
    """A list or an object that is still open. The items of a list have an empty name. They're collected in blocks, like the pieces of a
    `TextGrowing`.
    """

    is_list: bool
    full: tuple[tuple[tuple[tuple[str, Json], ...], ...], ...] = ()
    blocks: tuple[tuple[tuple[str, Json], ...], ...] = ()
    recent: tuple[tuple[str, Json], ...] = ()
    # The name of the field that comes next.
    name: str = ""


def json_frame_add(f: JsonFrame, json: Json) -> JsonFrame:
    if len(f.recent) < 64:
        return replace(f, recent=(*f.recent, (f.name, json)))
    if len(f.blocks) < 64:
        return replace(f, blocks=(*f.blocks, f.recent), recent=((f.name, json),))
    return replace(f, full=(*f.full, f.blocks), blocks=(f.recent,), recent=((f.name, json),))


def json_frame_fields(f: JsonFrame) -> tuple[tuple[str, Json], ...]:
    return (
        *(
            part
            for block in (*(part for blocks in f.full for part in blocks), *f.blocks)
            for part in block
        ),
        *f.recent,
    )


@dataclass(frozen=True, slots=True, kw_only=True)
class JsonReader:
    """A JSON text that is read token by token."""

    expects: JsonExpects = "value"
    # The lists and objects around this place, the innermost first.
    frames: tuple[JsonFrame, ...] = ()
    result: Json = JsonNull()
    # The first mistake.
    wrong: str = ""


def json_reader_stop(r: JsonReader, why: str) -> JsonReader:
    return replace(r, wrong=why)


def json_reader_take(r: JsonReader, json: Json) -> JsonReader:
    """Takes a value that is complete."""
    if not r.frames:
        return replace(r, expects="nothing", result=json)
    frame = r.frames[0]
    outer = r.frames[1:]
    return replace(r, expects="commaOrEnd", frames=(json_frame_add(frame, json), *outer))


def json_reader_wants(r: JsonReader) -> bool:
    """Whether a value can come next."""
    return r.expects == "value" or r.expects == "valueOrEnd"


def json_reader_enter(r: JsonReader, is_list: bool) -> JsonReader:
    """Opens a list or an object."""
    if JSON_DEEPEST <= len(r.frames):
        return json_reader_stop(
            r, f"it has more than {JSON_DEEPEST} lists and objects inside each other"
        )
    return replace(
        r,
        expects="valueOrEnd" if is_list else "nameOrEnd",
        frames=(JsonFrame(is_list=is_list), *r.frames),
    )


def json_word(text: str) -> Json | None:
    """The value that a word stands for."""
    if text == "true":
        return JsonBool(value=True)
    return (
        JsonBool(value=False)
        if text == "false"
        else JsonNull()
        if text == "null"
        else JsonNum(text=numeral_text(n))
        if (n := numeral_read(text)) is not None
        else None
    )


def json_shown(token: str) -> str:
    """A token in an error message, with its first 40 code points."""
    return as_json(token[:40])


def json_misplaced(token: str) -> str:
    return f"there's a {json_shown(token)} where it can't be"


def json_hex(digits: str) -> int | None:
    """The number that four hexadecimal digits stand for, or `None`."""
    if len(digits) != 4:
        return None
    start: int | None = 0
    return fold(
        text_codes(digits),
        start,
        lambda n, c: (
            n * 16 + max(0, c - 48)
            if is_digit(c)
            else n * 16 + max(0, c - 55)
            if 65 <= c and c <= 70
            else n * 16 + max(0, c - 87)
            if 97 <= c and c <= 102
            else None
        )
        if n is not None
        else None,
    )


@dataclass(frozen=True, slots=True, kw_only=True)
class JsonSpelled:
    """A text with backslashes that is read piece by piece."""

    text: TextGrowing = TextGrowing()
    # Whether the last piece was a backslash that belongs to the next one.
    open: bool = False
    # The first half of a character that is written as two, such as `\ud83d\ude00`. 0 if there's none.
    half: int = 0
    wrong: str = ""


def json_spelled_write(s: JsonSpelled, piece: str) -> JsonSpelled:
    """Adds what a piece stands for. Half a character on its own becomes U+FFFD."""
    return replace(
        s, text=text_growing_add(s.text, piece if s.half == 0 else f"�{piece}"), open=False, half=0
    )


def json_spelled_escape(s: JsonSpelled, piece: str) -> JsonSpelled:
    """Reads the piece behind a backslash. Only its start belongs to the backslash."""

    def simple(c: str) -> JsonSpelled:
        return json_spelled_write(s, f"{c}{piece[1:]}")

    c = piece[:1]
    if c == '"':
        return simple('"')
    if c == "\\":
        return simple("\\")
    if c == "/":
        return simple("/")
    if c == "n":
        return simple("\n")
    if c == "r":
        return simple(char_of(13))
    if c == "t":
        return simple(char_of(9))
    if c == "b":
        return simple(char_of(8))
    if c == "f":
        return simple(char_of(12))
    if c == "u":
        rest = piece[5:]
        value2 = json_hex(piece[1:][:4])
        if value2 is None:
            return replace(s, wrong="a \\u in a text needs four hexadecimal digits behind it")
        if 55296 <= value2 and value2 < 56320:
            s2 = s if s.half == 0 else json_spelled_write(s, "")
            return (
                json_spelled_write(s2, f"�{rest}") if rest else replace(s2, open=False, half=value2)
            )
        if 56320 <= value2 and value2 < 57344:
            if s.half == 0:
                return json_spelled_write(s, f"�{rest}")
            return json_spelled_write(
                replace(s, half=0),
                char_of(65536 + max(0, s.half - 55296) * 1024 + max(0, value2 - 56320)) + f"{rest}",
            )
        return json_spelled_write(s, f"{char_of(value2)}{rest}")
    return replace(s, wrong=f"a text has a backslash before {json_shown(c)}, which has no meaning")


def json_spelled_next(s: JsonSpelled, piece: str) -> JsonSpelled:
    """Reads the next piece."""
    return (
        s
        if s.wrong
        else json_spelled_escape(s, piece)
        if s.open
        else replace(s, open=True)
        if piece == "\\"
        else json_spelled_write(s, piece)
    )


def json_spelled(token: str) -> tuple[str, str]:
    """What a token that starts with a quote stands for, and what's wrong with it. One of them is empty."""
    size = len(token)
    inner = token[1:][: max(0, size - 2)]
    open = "a text doesn't end, or it has a line break or another control character in it. Write that like \\n"
    if size < 2 or token[max(0, size - 1) :] != '"':
        return ("", open)
    if not has(inner, "\\"):
        return (inner, "")
    s = fold(pieces_of(inner, "\\"), JsonSpelled(), json_spelled_next)
    if s.wrong:
        return ("", s.wrong)
    return (
        ("", open)
        if s.open
        else (text_growing_text((s if s.half == 0 else json_spelled_write(s, "")).text), "")
    )


def json_reader_spell(r: JsonReader, text: str) -> JsonReader:
    """Takes a text that is complete, which can be the name of a field."""
    if json_reader_wants(r):
        return json_reader_take(r, JsonStr(text=text))
    if r.frames:
        frame = r.frames[0]
        outer = r.frames[1:]
        return (
            replace(r, expects="colon", frames=(replace(frame, name=text), *outer))
            if r.expects == "name" or r.expects == "nameOrEnd"
            else json_reader_stop(r, "there's a text where it can't be")
        )
    return json_reader_stop(r, "there's a text where it can't be")


def json_reader_leave(r: JsonReader, is_list: bool, before: JsonExpects, token: str) -> JsonReader:
    """The end of the innermost list or object. `before` is what else could have come."""
    if r.frames:
        frame = r.frames[0]
        outer = r.frames[1:]
        if frame.is_list == is_list and (r.expects == before or r.expects == "commaOrEnd"):
            return json_reader_take(
                replace(r, frames=outer),
                JsonList(items=tuple(field[1] for field in json_frame_fields(frame)))
                if is_list
                else JsonObj(fields=json_frame_fields(frame)),
            )
        return json_reader_stop(r, json_misplaced(token))
    return json_reader_stop(r, json_misplaced(token))


def json_reader_value(r: JsonReader, json: Json, token: str) -> JsonReader:
    """Takes a value that `token` stands for, if one can come here."""
    return (
        json_reader_take(r, json)
        if json_reader_wants(r)
        else json_reader_stop(r, json_misplaced(token))
    )


def json_reader_next(r: JsonReader, token: str) -> JsonReader:
    """Reads the next token."""
    if r.wrong:
        return r
    if token == ":":
        return (
            replace(r, expects="value")
            if r.expects == "colon"
            else json_reader_stop(r, json_misplaced(token))
        )
    if token == ",":
        return (
            replace(
                r, expects="value" if (f := first(r.frames)) is not None and f.is_list else "name"
            )
            if r.expects == "commaOrEnd"
            else json_reader_stop(r, json_misplaced(token))
        )
    if token == "{":
        return (
            json_reader_enter(r, False)
            if json_reader_wants(r)
            else json_reader_stop(r, json_misplaced(token))
        )
    if token == "}":
        return json_reader_leave(r, False, "nameOrEnd", token)
    if token == "[":
        return (
            json_reader_enter(r, True)
            if json_reader_wants(r)
            else json_reader_stop(r, json_misplaced(token))
        )
    if token == "]":
        return json_reader_leave(r, True, "valueOrEnd", token)
    if token[:1] == '"':
        value = json_spelled(token)
        text = value[0]
        wrong = value[1]
        return json_reader_stop(r, wrong) if wrong else json_reader_spell(r, text)
    value2 = json_word(token)
    if value2 is not None:
        return json_reader_value(r, value2, token)
    trimmed = token.strip(" \t\n\r")
    if not trimmed:
        return r
    value3 = json_word(trimmed)
    if value3 is not None:
        return json_reader_value(r, value3, trimmed)
    first_ = code_of(trimmed)
    return json_reader_stop(
        r,
        f"{json_shown(trimmed)}"
        + (
            " isn't written like a number in JSON, or it's too large or too small"
            if is_digit(first_) or first_ == 45
            else " isn't a value. Texts and names need double quotes"
        ),
    )


def json_place(text: str) -> str:
    """Where the first mistake is, for a text that has one: `line 3, character 14`."""

    def each(
        x: tuple[JsonReader, tuple[int, str]], token: str
    ) -> tuple[JsonReader, tuple[int, str]]:
        r = x[0]
        before = x[1][0]
        last_ = x[1][1]
        return (
            (r, (before, last_))
            if r.wrong
            else (json_reader_next(r, token), (before + len(last_), token))
        )

    value = fold(tokens_of(text), (JsonReader(), (0, "")), each)
    before = value[1][0]
    bad = value[1][1]
    spaces = len(take_while(tuple(bad), lambda c: not c.strip(" \t\n\r")))
    lines = split(text[: before + spaces], "\n")
    return f"line {len(lines)}, character " + str(len(or_else(last(lines), "")) + 1)


def json_read(text: str) -> JsonReading:
    """Reads a JSON text."""
    if JSON_LONGEST < len(text):
        return JsonReadingWrong(why=f"it has more than {JSON_LONGEST} characters")
    r = fold(tokens_of(text), JsonReader(), json_reader_next)
    if r.wrong:
        return JsonReadingWrong(why=f"{r.wrong} ({json_place(text)})")
    return (
        JsonReadingValue(json=r.result)
        if r.expects == "nothing"
        else JsonReadingWrong(why="it ends too early")
    )
