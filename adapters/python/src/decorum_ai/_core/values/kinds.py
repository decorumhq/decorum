# Generated from core/ by `lake exe render`. Don't edit it.

"""# Kinds: how the model writes a value

Each kind has a hint for the model, checks what the model has written, and gives the text that is said for it.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import TypeAlias

from ..._prelude import (
    as_json,
    code_of,
    div,
    filter_map,
    has,
    lower,
    split,
    take_while,
    unreachable,
)
from ..text.tables import text_codes, text_is_blank, text_lower, text_strip
from ..text.lines import text_either
from ..data.numeral import digits_of, is_digit, numeral_of, numeral_text, only_digits
from ..data.json import (
    Json,
    JsonBool,
    JsonList,
    JsonNum,
    JsonObj,
    JsonStr,
    json_as_int,
    json_as_text,
    json_get,
    json_text,
)
from ..values.day import WEEKDAYS, day_exists, day_read, day_weekday_name, minute_in
from ..values.locale import (
    Locale,
    locale_day_text,
    locale_is_ascii_letter,
    locale_is_known,
    locale_of,
    locale_time_text,
)
from ..values.languages import Phrase, phrase_json, phrase_of_json, phrase_text_in


@dataclass(frozen=True, slots=True, kw_only=True)
class KindText:
    """Any text. This is the default."""


@dataclass(frozen=True, slots=True, kw_only=True)
class KindNumber:
    """A number, such as `1250.5`."""


@dataclass(frozen=True, slots=True, kw_only=True)
class KindInteger:
    """A whole number."""


@dataclass(frozen=True, slots=True, kw_only=True)
class KindYesNo:
    pass


@dataclass(frozen=True, slots=True, kw_only=True)
class KindYesNoAs:
    """A yes or no with its own words for both, such as "it is faulty" and "it is not faulty"."""

    yes: Phrase
    no: Phrase


@dataclass(frozen=True, slots=True, kw_only=True)
class KindDigits:
    """A code with this many digits. The value is a text, because it can start with a zero. It's said digit by digit."""

    count: int


@dataclass(frozen=True, slots=True, kw_only=True)
class KindDate:
    """A calendar day, like `2027-01-14`. With a locale, it's always said the way it's done there."""

    locale: str | None


@dataclass(frozen=True, slots=True, kw_only=True)
class KindTime:
    """A time of day in 24 hours, like `18:30`."""

    locale: str | None


@dataclass(frozen=True, slots=True, kw_only=True)
class KindPhone:
    """A phone number with its country code. `home` is the country code of most users, like `+1`, for numbers without one."""

    home: str | None


@dataclass(frozen=True, slots=True, kw_only=True)
class KindEmail:
    pass


@dataclass(frozen=True, slots=True, kw_only=True)
class KindOneOf:
    """One of a few fixed values."""

    values: tuple[str, ...]


@dataclass(frozen=True, slots=True, kw_only=True)
class KindCustom:
    """A kind whose code runs in the application."""

    hint: str


# The kind of value that a question accepts.
Kind: TypeAlias = (
    KindText
    | KindNumber
    | KindInteger
    | KindYesNo
    | KindYesNoAs
    | KindDigits
    | KindDate
    | KindTime
    | KindPhone
    | KindEmail
    | KindOneOf
    | KindCustom
)


@dataclass(frozen=True, slots=True, kw_only=True)
class ReadValue:
    """`data` is the value as JSON text, and `text` is said for it."""

    data: str
    text: str


@dataclass(frozen=True, slots=True, kw_only=True)
class ReadProblem:
    """What's wrong, for the model."""

    why: str


@dataclass(frozen=True, slots=True, kw_only=True)
class ReadUnfit:
    """It doesn't fit, and the model is told the hint again."""


@dataclass(frozen=True, slots=True, kw_only=True)
class ReadOutside:
    """The code of the application has to read it. See `read_of_answer`."""


# What became of something that the model wrote.
Read: TypeAlias = ReadValue | ReadProblem | ReadUnfit | ReadOutside


def quoted_value(value: str, text: str) -> Read:
    return ReadValue(data=as_json(value), text=text)


def repeated(text: str, n: int) -> str:
    """`text` as often as `times` says."""
    if n == 0:
        return ""
    times = n - 1
    return f"{text}{repeated(text, times)}"


def kind_hint(kind: Kind) -> str:
    """Tells the model how to write the value."""
    if isinstance(kind, KindText):
        return ""
    if isinstance(kind, KindNumber):
        return "a number in digits"
    if isinstance(kind, KindInteger):
        return "a whole number in digits"
    if isinstance(kind, KindYesNo):
        return "true or false"
    if isinstance(kind, KindYesNoAs):
        return "true or false"
    if isinstance(kind, KindDigits):
        count = kind.count
        return f"{count} digits, like " + repeated("1234567890", div(count, 10) + 1)[:count]
    if isinstance(kind, KindDate):
        return "a day as YYYY-MM-DD"
    if isinstance(kind, KindTime):
        return "a time as HH:MM in 24 hours"
    if isinstance(kind, KindPhone) and kind.home is None:
        return "a phone number with its country code, like +13125550100. If the country is clear, do not ask them for the code"
    if isinstance(kind, KindPhone) and kind.home is not None:
        home = kind.home
        return (
            f"a phone number in digits, only those that they have given. Without a country code it is one of {home}"
            + ", so do not ask them for that one"
        )
    if isinstance(kind, KindEmail):
        return "an email address"
    if isinstance(kind, KindOneOf):
        values = kind.values
        return "one of: " + ", ".join(values)
    if isinstance(kind, KindCustom):
        hint = kind.hint
        return hint
    unreachable()


def number_parts(written: str) -> tuple[bool, tuple[tuple[str, ...], str]] | None:
    """The parts of a number that is written like `-1,250.50`, or `None`."""
    negative = written[:1] == "-"
    parts = split(written[1:] if negative else written, ".")
    if parts and not parts[1:]:
        whole = parts[0]
        return (negative, (split(whole, ","), "0"))
    if parts and parts[1:] and not parts[1:][1:]:
        whole = parts[0]
        part_ = parts[1:][0]
        return (negative, (split(whole, ","), part_))
    return None


def in_thousands(groups: tuple[str, ...]) -> bool:
    """Whether the commas are only between thousands."""
    if groups:
        first_ = groups[0]
        rest = groups[1:]
        return not rest or (len(first_) <= 3 and all(len(group) == 3 for group in rest))
    return False


def read_number(written: str) -> Read:
    """Reads a number. `1,250.50` is fine, but `1,5` is refused, because the comma could mean two things."""
    value = number_parts(written)
    if value is None:
        return ReadUnfit()
    if value is not None:
        negative = value[0]
        groups = value[1][0]
        part_ = value[1][1]
        if not all(only_digits(group) for group in groups) or not only_digits(part_):
            return ReadUnfit()
        if not in_thousands(groups):
            return (
                ReadProblem(
                    why="the comma could mean two things, so write a point before decimals and nothing between thousands"
                )
                if len(groups) == 2 and not has(written, ".")
                else ReadUnfit()
            )
        n = numeral_of(negative, "".join(groups), part_, 0, 0)
        return (
            ReadProblem(why="it has more than 15 digits, which is too many for a number")
            if 15 < max(len(n.digits), n.up)
            else ReadValue(data=numeral_text(n), text=numeral_text(n))
        )
    unreachable()


def read_integer(written: str) -> Read:
    """Reads a whole number."""
    other = read_number(written)
    if isinstance(other, ReadValue):
        data = other.data
        text = other.text
        return (
            ReadProblem(why="it has to be a whole number, without decimals")
            if has(data, ".") or has(data, "e")
            else ReadValue(data=data, text=text)
        )
    return other


def without_marks(written: str, marks: str) -> str:
    """Without the spaces and those characters that are only there to make it easier to read."""
    return "".join(c for c in tuple(written) if not (has(marks, c) or text_is_blank(code_of(c))))


def read_digits(count: int, written: str) -> Read:
    """Reads exactly `count` digits, such as those of a PIN."""
    value = without_marks(written, "-")
    if not only_digits(value):
        return ReadUnfit()
    return (
        ReadProblem(why=f"it has {len(value)} digits, not {count}")
        if len(value) != count
        else quoted_value(value, " ".join(tuple(value)))
    )


def read_yes_no(yes: str, no: str, written: str) -> Read:
    """Reads `true` or `false`. `yes` and `no` are what's said for them."""
    word = lower(written)
    return (
        ReadValue(data="true", text=yes)
        if word == "true"
        else ReadValue(data="false", text=no)
        if word == "false"
        else ReadUnfit()
    )


def read_one_of(values: tuple[str, ...], written: str) -> Read:
    """Reads one of `values`. Capital and small letters are the same here."""
    found = next(
        (value for value in values if text_lower(text_strip(value)) == text_lower(written)), None
    )
    return quoted_value(found, found) if found is not None else ReadUnfit()


def read_date(l: Locale, written: str) -> Read:
    """Reads `2027-01-14`, `Thu 2027-01-14` or `Thursday, 2027-01-14`."""
    size = len(written)
    name = written[: max(0, size - 10)]
    value = written[max(0, size - 10) :]
    named = lower(name)
    letters = "".join(take_while(tuple(named), lambda c: locale_is_ascii_letter(code_of(c))))
    value2 = day_read(value)
    if value2 is None:
        return ReadUnfit()
    if not (not name or (3 <= len(letters) and named[len(letters) :] in (" ", ". ", ", ", "., "))):
        return ReadUnfit()
    if not day_exists(value2):
        return ReadProblem(why=f"there is no {value} in the calendar")
    right = day_weekday_name(value2)
    value3: str | None = (
        next((w for w in WEEKDAYS if lower(w)[: len(letters)] == letters), None) if name else right
    )
    if value3 is None:
        return ReadUnfit()
    return (
        quoted_value(value, locale_day_text(l, value2))
        if value3 == right
        else ReadProblem(why=f"{value} is a {right}, not a {value3}")
    )


def read_time(l: Locale, written: str) -> Read:
    """Reads a time of day such as `19:00` or `7:30`."""
    value = f"0{written}" if written[1:][:1] == ":" else written
    value2 = minute_in(value)
    return (
        quoted_value(
            value,
            "".join(
                " " if text_is_blank(code_of(c)) else c for c in tuple(locale_time_text(l, value2))
            ),
        )
        if value2 is not None
        else ReadUnfit()
    )


def without_trunk(home: str, digits: str) -> str:
    """The digits without the first one that is only dialed within the country. In Italy, it's a part of the number."""
    first_ = digits[:1]
    if home == "+1":
        return digits[1:] if first_ == "1" and len(digits) == 11 else digits
    return digits[1:] if home != "+39" and first_ == "0" else digits


def read_phone(home: str, written: str, quote: str) -> Read:
    """`home` is a country code like `+1`, or empty. `quote` has the words of the user that the number was taken from."""
    bare = without_marks(written, "().-")
    given = f"+{bare[2:]}" if bare[:2] == "00" else bare
    value = given if not home or not only_digits(given) else f"{home}{without_trunk(home, given)}"
    size = len(value)
    said = without_trunk(home, "".join(c for c in tuple(quote) if is_digit(code_of(c))))
    ends = len(said) <= size and value[max(0, size - len(said)) :] == said
    added = max(0, max(0, size - 1) - len(said)) if 7 <= len(said) and ends else 0
    is_number = value[:1] == "+" and only_digits(value[1:])
    if (max(0, len(home) - 1) if home else 3) < added:
        return ReadProblem(
            why=f"they have only said {said}"
            + ", so ask them for the rest, like the area code. Add no digit that they have not said"
        )
    if not is_number:
        return ReadUnfit()
    if value[:2] == "+1" and size != 12:
        return ReadProblem(
            why=f"it has {max(0, size - 2)} digits, not 10"
            + (". The area code is missing, so ask them for it" if size == 9 else "")
        )
    if size < 9 or 16 < size:
        return ReadProblem(
            why=f"it has {max(0, size - 1)} digits, and with its country code a phone number has 8 to 15"
        )
    if value[:2] == "+0":
        return ReadUnfit()
    national = value[2:]
    return quoted_value(
        value, f"{national[:3]}-{national[3:][:3]}-{national[6:]}" if value[:2] == "+1" else value
    )


def read_email(written: str) -> Read:
    """One `@` with something in front, and at least two parts with points between them behind it."""
    value = split(written, "@")
    if value and value[1:] and not value[1:][1:]:
        name = value[0]
        host = value[1:][0]
        parts = split(host, ".")
        if (
            len(written) <= 254
            and name
            and not any(text_is_blank(c) for c in text_codes(written))
            and 1 < len(parts)
            and all(part_ != "" for part_ in parts)
        ):
            return quoted_value(written, written)
        return ReadUnfit()
    return ReadUnfit()


def kind_read(kind: Kind, language: str, written: str, quote: str) -> Read:
    """Turns what the model wrote into a value and the text for it. `language` is the one that the user speaks, or empty if the agent has none. `quote` has the user's
    words that the model took the value from, as `text_plain` gives them.
    """
    value = text_strip(written)

    def locale(own: str | None) -> Locale:
        return locale_of(own if own is not None else language if language else "en-US")

    match kind:
        case KindText():
            return quoted_value(value, value) if value else ReadUnfit()
        case KindNumber():
            return read_number(value)
        case KindInteger():
            return read_integer(value)
        case KindYesNo():
            return read_yes_no("yes", "no", value)
        case KindYesNoAs(yes=yes, no=no):
            return read_yes_no(phrase_text_in(yes, language), phrase_text_in(no, language), value)
        case KindDigits(count=count):
            return read_digits(count, value)
        case KindDate(locale=own):
            return read_date(locale(own), value)
        case KindTime(locale=own):
            return read_time(locale(own), value)
        case KindPhone(home=home):
            return read_phone(home if home is not None else "", value, quote)
        case KindEmail():
            return read_email(value)
        case KindOneOf(values=values):
            return read_one_of(values, value)
        case KindCustom():
            return ReadOutside()


def read_of_answer(answer: Json) -> Read:
    """What the code of a custom kind has answered: `{ "value": …, "text": "…" }`, `{ "problem": "…" }`, or `null` if it doesn't fit. Anything else counts as `null`."""
    value = json_get(answer, "problem")
    found = json_get(answer, "value")
    text = json_as_text(value2) if (value2 := json_get(answer, "text")) is not None else None
    if value is not None and isinstance(value, JsonStr):
        why = value.text
        return ReadProblem(why=why)
    if found is not None and text is not None:
        return ReadValue(data=json_text(found), text=text)
    return ReadUnfit()


def kind_form(kind: Kind) -> str:
    """What the value of a kind looks like, in a message to the author of an agent."""
    match kind:
        case KindText():
            return "text"
        case KindNumber():
            return "a number"
        case KindInteger():
            return "a whole number"
        case KindYesNo() | KindYesNoAs():
            return "true or false"
        case KindDate():
            return "a day like 2026-12-26"
        case KindTime():
            return "a time like 18:30"
        case KindPhone():
            return "a phone number like +13125550100"
        case KindEmail():
            return "an email address"
        case KindOneOf(values=values):
            return text_either(tuple(as_json(value) for value in values))
        case _:
            return kind_hint(kind)


def kind_accepts(kind: Kind, value: Json) -> bool:
    """Whether a fact of this kind can have exactly this value. The values of custom kinds aren't checked."""
    if isinstance(kind, KindCustom):
        return True
    if isinstance(kind, KindYesNo) and isinstance(value, JsonBool):
        return True
    if isinstance(kind, KindYesNoAs) and isinstance(value, JsonBool):
        return True
    if isinstance(kind, KindNumber) and isinstance(value, JsonNum):
        return True
    if isinstance(kind, KindInteger) and isinstance(value, JsonNum):
        return json_as_int(value) is not None
    if isinstance(kind, KindYesNo):
        return False
    if isinstance(kind, KindYesNoAs):
        return False
    if isinstance(kind, KindNumber):
        return False
    if isinstance(kind, KindInteger):
        return False
    if isinstance(kind, KindOneOf) and isinstance(value, JsonStr):
        values = kind.values
        written = value.text
        return written in values
    if isinstance(value, JsonStr):
        written = value.text
        value2 = kind_read(kind, "", written, "")
        return isinstance(value2, ReadValue) and value2.data == json_text(value)
    return False


def kind_locale(kind: Kind) -> str | None:
    """The locale of a date or a time that is always said the same way."""
    match kind:
        case KindDate(locale=locale):
            return locale
        case KindTime(locale=locale):
            return locale
        case _:
            return None


def kind_fault(kind: Kind) -> str | None:
    """What's wrong with a kind, or `None`."""
    if isinstance(kind, KindPhone) and kind.home is not None:
        home = kind.home
        digits = home[1:]
        if home[:1] == "+" and only_digits(digits) and len(digits) <= 3 and digits[:1] != "0":
            return None
        return f'a country code looks like "+1" or "+44", but this one is "{home}"'
    return (
        (
            None
            if locale_is_known(locale)
            else f"there's no locale {as_json(locale)}. Write it like de-DE"
        )
        if (locale := kind_locale(kind)) is not None
        else None
    )


def kind_of_json(json: Json) -> Kind | None:
    """Reads a kind the way it's written in an agent: `"date"`, `{ "digits": 6 }`, `{ "oneOf": ["garden", "bar"] }`."""
    if isinstance(json, JsonStr) and json.text == "text":
        return KindText()
    if isinstance(json, JsonStr) and json.text == "number":
        return KindNumber()
    if isinstance(json, JsonStr) and json.text == "integer":
        return KindInteger()
    if isinstance(json, JsonStr) and json.text == "yesNo":
        return KindYesNo()
    if isinstance(json, JsonStr) and json.text == "date":
        return KindDate(locale=None)
    if isinstance(json, JsonStr) and json.text == "time":
        return KindTime(locale=None)
    if isinstance(json, JsonStr) and json.text == "phone":
        return KindPhone(home=None)
    if isinstance(json, JsonStr) and json.text == "email":
        return KindEmail()
    if (
        isinstance(json, JsonObj)
        and json.fields
        and json.fields[0][0] == "digits"
        and isinstance(json.fields[0][1], JsonNum)
        and not json.fields[1:]
    ):
        count = json.fields[0][1].text
        return (
            KindDigits(count=digits_of(count))
            if only_digits(count) and len(count) <= 3 and count != "0"
            else None
        )
    if (
        isinstance(json, JsonObj)
        and json.fields
        and json.fields[0][0] == "date"
        and isinstance(json.fields[0][1], JsonStr)
        and not json.fields[1:]
    ):
        locale = json.fields[0][1].text
        return KindDate(locale=locale)
    if (
        isinstance(json, JsonObj)
        and json.fields
        and json.fields[0][0] == "time"
        and isinstance(json.fields[0][1], JsonStr)
        and not json.fields[1:]
    ):
        locale = json.fields[0][1].text
        return KindTime(locale=locale)
    if (
        isinstance(json, JsonObj)
        and json.fields
        and json.fields[0][0] == "phone"
        and isinstance(json.fields[0][1], JsonStr)
        and not json.fields[1:]
    ):
        home = json.fields[0][1].text
        return KindPhone(home=home)
    if (
        isinstance(json, JsonObj)
        and json.fields
        and json.fields[0][0] == "yesNo"
        and isinstance(json.fields[0][1], JsonList)
        and json.fields[0][1].items
        and json.fields[0][1].items[1:]
        and not json.fields[0][1].items[1:][1:]
        and not json.fields[1:]
    ):
        yes = json.fields[0][1].items[0]
        no = json.fields[0][1].items[1:][0]
        return (
            (KindYesNoAs(yes=yes2, no=no2) if (no2 := phrase_of_json(no)) is not None else None)
            if (yes2 := phrase_of_json(yes)) is not None
            else None
        )
    if (
        isinstance(json, JsonObj)
        and json.fields
        and json.fields[0][0] == "oneOf"
        and isinstance(json.fields[0][1], JsonList)
        and not json.fields[1:]
    ):
        values = json.fields[0][1].items
        texts = filter_map(values, json_as_text)
        return KindOneOf(values=texts) if len(texts) == len(values) else None
    if (
        isinstance(json, JsonObj)
        and json.fields
        and json.fields[0][0] == "custom"
        and isinstance(json.fields[0][1], JsonStr)
        and not json.fields[1:]
    ):
        hint = json.fields[0][1].text
        return KindCustom(hint=hint)
    return None


def kind_json(kind: Kind) -> Json:
    """The same, the other way round."""
    match kind:
        case KindText():
            return JsonStr(text="text")
        case KindNumber():
            return JsonStr(text="number")
        case KindInteger():
            return JsonStr(text="integer")
        case KindYesNo():
            return JsonStr(text="yesNo")
        case KindYesNoAs(yes=yes, no=no):
            return JsonObj(fields=(("yesNo", JsonList(items=(phrase_json(yes), phrase_json(no)))),))
        case KindDigits(count=count):
            return JsonObj(fields=(("digits", JsonNum(text=str(count))),))
        case KindDate(locale=locale):
            return kind_json_with("date", locale)
        case KindTime(locale=locale):
            return kind_json_with("time", locale)
        case KindPhone(home=home):
            return kind_json_with("phone", home)
        case KindEmail():
            return JsonStr(text="email")
        case KindOneOf(values=values):
            return JsonObj(
                fields=(("oneOf", JsonList(items=tuple(JsonStr(text=value) for value in values))),)
            )
        case KindCustom(hint=hint):
            return JsonObj(fields=(("custom", JsonStr(text=hint)),))


def kind_json_with(name: str, more: str | None) -> Json:
    return JsonObj(fields=((name, JsonStr(text=more)),)) if more is not None else JsonStr(text=name)
