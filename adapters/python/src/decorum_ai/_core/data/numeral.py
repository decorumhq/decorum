# Generated from core/ by `lake exe render`. Don't edit it.

"""# Numbers as text

Values of the application can have decimals, but every language writes and rounds its floating point numbers differently. So here a number is
the text of its digits. It's always written the way JavaScript writes numbers, but no digit is lost.
"""

from __future__ import annotations

from dataclasses import dataclass

from ..._prelude import first, fold, map_some, or_else, pieces_of, take_while
from ..text.tables import text_codes


def digits_of(text: str) -> int:
    """The number that these digits stand for."""
    return fold(text_codes(text), 0, lambda n, c: n * 10 + max(0, c - 48))


def is_digit(c: int) -> bool:
    """Whether a code point is one of the digits from 0 to 9."""
    return 48 <= c and c <= 57


def only_digits(text: str) -> bool:
    """Whether a text has only the digits from 0 to 9, and at least one."""
    return text != "" and all(map(is_digit, text_codes(text)))


# The largest whole number that all languages can hold exactly: 2^53 - 1.
LARGEST: int = 9007199254740991


@dataclass(frozen=True, slots=True, kw_only=True)
class Numeral:
    """`±0.digits × 10^(up - down)`."""

    negative: bool = False
    # Without zeros at either end. It's empty for zero.
    digits: str = ""
    up: int = 0
    down: int = 0


def zeros_before(digits: tuple[str, ...]) -> int:
    """How many zeros a text starts with."""
    return len(take_while(digits, lambda c: c == "0"))


def numeral_of(negative: bool, whole: str, part_: str, up: int, down: int) -> Numeral:
    """The number `whole.part × 10^(up - down)`."""
    all_ = f"{whole}{part_}"
    digits = tuple(all_)
    front = zeros_before(digits)
    if front == len(digits):
        return Numeral()
    back = zeros_before(digits[::-1])
    return Numeral(
        negative=negative,
        digits=all_[front:][: max(0, max(0, len(digits) - front) - back)],
        up=max(0, up + len(whole) - min(front, up + len(whole))),
        down=down + max(0, front - (up + len(whole))),
    )


def zeros(count: int) -> str:
    """At most 22 zeros."""
    return "0000000000000000000000"[:count]


def numeral_text(n: Numeral) -> str:
    """The number as JavaScript writes it: `1250.5`, `0.000001`, `1e+21`."""
    count = len(n.digits)
    first_ = f"{n.digits[:1]}" + ("" if count == 1 else f".{n.digits[1:]}")
    size: str
    if count == 0:
        size = "0"
    elif n.down < n.up:
        whole = max(0, n.up - n.down)
        if 21 < whole:
            size = f"{first_}e+{max(0, whole - 1)}"
        else:
            size = (
                f"{n.digits}{zeros(max(0, whole - count))}"
                if count <= whole
                else f"{n.digits[:whole]}.{n.digits[whole:]}"
            )
    else:
        gap = max(0, n.down - n.up)
        size = f"{first_}e-{gap + 1}" if 5 < gap else f"0.{zeros(gap)}{n.digits}"
    return f"-{size}" if n.negative else size


def power_of(digits: str) -> int | None:
    """The number after an `e`. Zeros before it don't count. Everything above 99999999 is the same, because no text has enough digits to make up
    for it.
    """
    if not only_digits(digits):
        return None
    rest = digits[zeros_before(tuple(digits)) :]
    return digits_of(rest) if len(rest) <= 8 else 99999999


def power_in(parts: tuple[str, ...]) -> tuple[int, int] | None:
    """What's left of a number from its `e` on, as up and down."""
    if not parts:
        return (0, 0)
    if parts and parts[1:] and not parts[1:][1:]:
        digits = parts[1:][0]
        return (n, 0) if (n := power_of(digits)) is not None else None
    if parts and parts[1:] and parts[1:][0] == "+" and parts[1:][1:] and not parts[1:][1:][1:]:
        digits = parts[1:][1:][0]
        return (n, 0) if (n := power_of(digits)) is not None else None
    if parts and parts[1:] and parts[1:][0] == "-" and parts[1:][1:] and not parts[1:][1:][1:]:
        digits = parts[1:][1:][0]
        return (0, n) if (n := power_of(digits)) is not None else None
    return None


def numeral_is_common(n: Numeral) -> bool:
    """Whether other languages can read the number, and not as infinite or as zero. The largest number they have starts with 0.17976931348623157 ×
    10^309, and the smallest one is about 0.5 × 10^-323. Some programs write these two for "no limit".
    """

    def ordered(a: str, b: str) -> bool:
        return first(tuple(sorted((a, b)))) == a

    return (
        (n.up < n.down + 309 and n.down < n.up + 323)
        or (n.up == n.down + 309 and ordered(n.digits, "17976931348623157"))
        or (n.down == n.up + 323 and ordered("3", n.digits))
    )


def numeral_read(text: str) -> Numeral | None:
    """Reads a number as JSON allows it. Returns `None` for one that isn't common."""
    parts = pieces_of(text, "-+.eE")
    negative = first(parts) == "-"
    parts2: tuple[str, ...] = parts[1:] if negative else parts
    if not parts2:
        return None
    whole = parts2[0]
    rest = parts2[1:]
    if not only_digits(whole) or (whole[:1] == "0" and len(whole) != 1):
        return None
    part_ = or_else(first(rest[1:]), "") if first(rest) == "." else "0"
    rest2: tuple[str, ...] = rest[2:] if first(rest) == "." else rest
    if not only_digits(part_) or not ((e := first(rest2)) is None or (e == "e" or e == "E")):
        return None

    def each(x: tuple[int, int]) -> Numeral:
        up = x[0]
        down = x[1]
        return numeral_of(negative, whole, part_, up, down)

    read = map_some(power_in(rest2), each)
    return read if read is not None and numeral_is_common(read) else None


def numeral_fixed(n: Numeral) -> int | None:
    """In ten-thousandths, rounded, or `None` if it's too large to be compared exactly. Half is rounded up, also below zero."""
    if not n.digits:
        return 0
    if n.up + 4 < n.down:
        return 0
    keep = max(0, n.up + 4 - n.down)
    if 16 < keep:
        return None
    kept = digits_of(f"{n.digits[:keep]}{zeros(max(0, keep - len(n.digits)))}")
    rest = n.digits[keep:]
    next_ = digits_of(rest[:1])
    up = False if n.negative and rest == "5" else 5 <= next_
    size = kept + 1 if up else kept
    return None if LARGEST < size else -size if n.negative else size
