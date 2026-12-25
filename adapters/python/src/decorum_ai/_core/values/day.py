# Generated from core/ by `lake exe render`. Don't edit it.

"""# Days and times

A day is a year, a month and a day of the month in our calendar, which is also used for the time before it was introduced. The clock and the
time zone come from the adapter: it passes the local date and time, or milliseconds with the offset of the time zone.
"""

from __future__ import annotations

from dataclasses import dataclass

from ..._prelude import div, first, mod, or_else, split
from ..data.numeral import digits_of, only_digits, zeros


@dataclass(frozen=True, slots=True, kw_only=True)
class Day:
    """A day in the Gregorian calendar."""

    year: int
    month: int
    day: int


def padded(width: int, n: int) -> str:
    """A number with at least `width` digits."""
    text = str(n)
    return f"{zeros(max(0, width - len(text)))}{text}"


def day_text(d: Day) -> str:
    """`2027-01-14`"""
    return f"{padded(4, d.year)}-{padded(2, d.month)}-{padded(2, d.day)}"


def day_number(d: Day) -> int:
    """How many days come before this one, counted from March 1 of the year 0. The year starts in March here, so that February 29 is its last
    day.
    """
    year = max(0, d.year - 1) if d.month <= 2 else d.year
    month = d.month + 9 if d.month <= 2 else max(0, d.month - 3)
    return max(
        0,
        max(0, year * 365 + div(year, 4) - div(year, 100))
        + div(year, 400)
        + div(month * 153 + 2, 5)
        + d.day
        - 1,
    )


def day_of_number(n: int) -> Day:
    """The day with this number."""
    rest = mod(n, 146097)
    year = div(max(0, max(0, rest - div(rest, 1460)) + div(rest, 36524) - div(rest, 146096)), 365)
    in_year = max(0, rest - max(0, 365 * year + div(year, 4) - div(year, 100)))
    from_march = div(5 * in_year + 2, 153)
    month = from_march + 3 if from_march < 10 else max(0, from_march - 9)
    return Day(
        year=div(n, 146097) * 400 + year + (1 if month <= 2 else 0),
        month=month,
        day=max(0, in_year - div(153 * from_march + 2, 5)) + 1,
    )


def day_after(d: Day, days: int) -> Day:
    """The day that comes `days` later."""
    return day_of_number(day_number(d) + days)


def day_exists(d: Day) -> bool:
    """Whether this day exists. There's no year 0."""
    return (
        d.year > 0
        and d.day != 0
        and d.month <= 12
        and d.month != 0
        and day_of_number(day_number(d)) == d
    )


def day_weekday(d: Day) -> int:
    """0 for Sunday."""
    return mod(day_number(d) + 3, 7)


# The English names, starting with Sunday.
WEEKDAYS: tuple[str, ...] = (
    "Sunday",
    "Monday",
    "Tuesday",
    "Wednesday",
    "Thursday",
    "Friday",
    "Saturday",
)


def day_weekday_name(d: Day) -> str:
    """The English name of the weekday."""
    return or_else(first(WEEKDAYS[day_weekday(d) :]), "")


def day_short(d: Day) -> str:
    """A day the way it's shown to the model, which can also write it like this: `Thu 2027-01-14`."""
    return f"{day_weekday_name(d)[:3]} {day_text(d)}"


def day_read(written: str) -> Day | None:
    """Reads `2027-01-14`. The day may not exist. Returns `None` if it's written in another way."""
    value = split(written, "-")
    if value and value[1:] and value[1:][1:] and not value[1:][1:][1:]:
        year = value[0]
        month = value[1:][0]
        day = value[1:][1:][0]
        if (
            len(year) == 4
            and len(month) == 2
            and len(day) == 2
            and only_digits(year)
            and only_digits(month)
            and only_digits(day)
        ):
            return Day(year=digits_of(year), month=digits_of(month), day=digits_of(day))
        return None
    return None


@dataclass(frozen=True, slots=True, kw_only=True)
class Moment:
    """A day, and perhaps the time in minutes since midnight."""

    day: Day
    minute: int | None = None


def minute_in(written: str) -> int | None:
    """Reads `18:05` as minutes since midnight."""
    value = split(written, ":")
    if value and value[1:] and not value[1:][1:]:
        hour = value[0]
        minute = value[1:][0]
        if (
            len(hour) == 2
            and len(minute) == 2
            and only_digits(hour)
            and only_digits(minute)
            and digits_of(hour) < 24
            and digits_of(minute) < 60
        ):
            return digits_of(hour) * 60 + digits_of(minute)
        return None
    return None


def minute_text(minute: int) -> str:
    """`18:05`"""
    return f"{padded(2, div(minute, 60))}:{padded(2, mod(minute, 60))}"


def moment_read(written: str) -> Moment | None:
    """Reads a local date like `2026-12-22`, or a date and time like `2026-12-22T18:00`."""

    def day(text: str) -> Day | None:
        return (
            (day2 if day_exists(day2) else None) if (day2 := day_read(text)) is not None else None
        )

    value = split(written, "T")
    if value and not value[1:]:
        date = value[0]
        return Moment(day=day2) if (day2 := day(date)) is not None else None
    if value and value[1:] and not value[1:][1:]:
        date = value[0]
        time = value[1:][0]
        return (
            (Moment(day=day2, minute=minute) if (minute := minute_in(time)) is not None else None)
            if (day2 := day(date)) is not None
            else None
        )
    return None


def moment_fault(written: str) -> str:
    """What's wrong with a `today` that `moment_read` refuses."""
    return (
        f'today must be a date like "2026-12-22" or a date and time like "2026-12-22T18:00", but is "{written}'
        + '"'
    )


def moment_text(m: Moment) -> str:
    """`2026-12-22T18:00`, or only the date."""
    return f"{day_text(m.day)}" + (f"T{minute_text(m.minute)}" if m.minute is not None else "")


def moment_at(now: int, offset: int) -> Moment:
    """The local date and time at `now`, in milliseconds since 1970. `offset` is how many minutes the local time is ahead of UTC, so it's
    negative in America.
    """
    minutes = div(now, 60000)
    size = digits_of(str(offset)[1 if offset < 0 else 0 :])
    there = max(0, minutes - size) if offset < 0 else minutes + size
    return Moment(
        day=day_after(Day(year=1970, month=1, day=1), div(there, 1440)), minute=mod(there, 1440)
    )


def coming_days(day: Day) -> str:
    """What the model is told about the next two weeks if it has to note dates, because models are bad at counting days."""
    days = tuple(
        day_short(day_after(day, n)) for n in (0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13)
    )
    return (
        "today and the days after it, for your notes: "
        + ", ".join(days)
        + ". Aloud, say them as people do."
    )
