# Generated from core/ by `lake exe render`. Don't edit it.

"""# Comparing a value with the one that an eval expects"""

from __future__ import annotations

from ..text.lines import text_loose
from ..data.json import Json, JsonBool, JsonList, JsonNull, JsonNum, JsonObj, JsonStr, json_get


def json_words(json: Json) -> str:
    """A value as people would write it, without quotes. Lists have commas between their items."""
    match json:
        case JsonNull():
            return "null"
        case JsonBool(value=value):
            return "true" if value else "false"
        case JsonNum(text=text):
            return text
        case JsonStr(text=text):
            return text
        case JsonList(items=items):
            return ",".join(
                "" if isinstance(item, JsonNull) else json_words(item) for item in items
            )
        case JsonObj():
            return "[object Object]"


def json_fits(expected: Json, actual: Json | None) -> bool:
    """Whether a value is the expected one. An object can have more fields than expected. Texts are compared without their case and extra spaces, and a
    number is equal to its text. `None` is a field that's missing.
    """
    match expected:
        case JsonList(items=items):
            return (
                actual is not None
                and isinstance(actual, JsonList)
                and len(items) == len(actual.items)
                and all(
                    json_fits(pair[0], pair[1])
                    for pair in tuple(zip(items, actual.items, strict=False))
                )
            )
        case JsonObj(fields=fields):
            if actual is not None and isinstance(actual, JsonObj):
                there2 = actual.fields
                return all(
                    json_fits(field[1], json_get(JsonObj(fields=there2), field[0]))
                    for field in fields
                )
            if actual is not None and isinstance(actual, JsonList):
                return not fields
            return False
        case _:
            return text_loose(json_words(expected)) == text_loose(
                json_words(actual) if actual is not None else "undefined"
            )
