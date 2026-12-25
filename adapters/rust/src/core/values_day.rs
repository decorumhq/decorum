// Generated from core/ by `lake exe render`. Don't edit it.

//! # Days and times
//!
//! A day is a year, a month and a day of the month in our calendar, which is also used for the time before it was introduced. The clock and the
//! time zone come from the adapter: it passes the local date and time, or milliseconds with the offset of the time zone.

use super::*;
use crate::prelude::{self};
use crate::prelude::{List, Str};

/// A day in the Gregorian calendar.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Day {
    pub year: u64,
    pub month: u64,
    pub day: u64,
}

/// A number with at least `width` digits.
pub(super) fn padded(width: u64, n: u64) -> Str {
    let text = Str::from(n.to_string());
    Str::from(format!("{}{text}", zeros(width.saturating_sub(prelude::length(&text)))))
}

/// `2027-01-14`
pub fn day_text(d: &Day) -> Str {
    Str::from(format!("{}-{}-{}", padded(4, d.year), padded(2, d.month), padded(2, d.day)))
}

/// How many days come before this one, counted from March 1 of the year 0. The year starts in March here, so that February 29 is its last
/// day.
pub(super) fn day_number(d: &Day) -> u64 {
    let year = if d.month <= 2 { d.year.saturating_sub(1) } else { d.year };
    let month = if d.month <= 2 { d.month + 9 } else { d.month.saturating_sub(3) };
    ((year * 365 + prelude::div(year, 4)).saturating_sub(prelude::div(year, 100))
        + prelude::div(year, 400)
        + prelude::div(month * 153 + 2, 5)
        + d.day)
        .saturating_sub(1)
}

/// The day with this number.
fn day_of_number(n: u64) -> Day {
    let rest = prelude::modulo(n, 146097);
    let year = prelude::div(
        (rest.saturating_sub(prelude::div(rest, 1460)) + prelude::div(rest, 36524))
            .saturating_sub(prelude::div(rest, 146096)),
        365,
    );
    let in_year = rest.saturating_sub((365 * year + prelude::div(year, 4)).saturating_sub(prelude::div(year, 100)));
    let from_march = prelude::div(5 * in_year + 2, 153);
    let month = if from_march < 10 { from_march + 3 } else { from_march.saturating_sub(9) };
    Day {
        year: prelude::div(n, 146097) * 400 + year + (if month <= 2 { 1 } else { 0 }),
        month,
        day: in_year.saturating_sub(prelude::div(153 * from_march + 2, 5)) + 1,
    }
}

/// The day that comes `days` later.
fn day_after(d: &Day, days: u64) -> Day {
    day_of_number(day_number(d) + days)
}

/// Whether this day exists. There's no year 0.
pub(super) fn day_exists(d: &Day) -> bool {
    0 < d.year && d.day != 0 && d.month <= 12 && d.month != 0 && day_of_number(day_number(d)) == *d
}

/// 0 for Sunday.
pub(super) fn day_weekday(d: &Day) -> u64 {
    prelude::modulo(day_number(d) + 3, 7)
}

/// The English names, starting with Sunday.
pub(super) fn weekdays() -> List<Str> {
    List::from([
        Str::from("Sunday"),
        Str::from("Monday"),
        Str::from("Tuesday"),
        Str::from("Wednesday"),
        Str::from("Thursday"),
        Str::from("Friday"),
        Str::from("Saturday"),
    ])
}

/// The English name of the weekday.
pub(super) fn day_weekday_name(d: &Day) -> Str {
    weekdays().into_iter().nth(prelude::count(day_weekday(d))).unwrap_or_default()
}

/// A day the way it's shown to the model, which can also write it like this: `Thu 2027-01-14`.
pub fn day_short(d: &Day) -> Str {
    Str::from(format!("{} {}", prelude::take_text(3, &day_weekday_name(d)), day_text(d)))
}

/// Reads `2027-01-14`. The day may not exist. Returns `None` if it's written in another way.
pub fn day_read(written: &str) -> Option<Day> {
    match &*prelude::split(written, "-") {
        [year, month, day] => {
            if prelude::length(year) == 4
                && prelude::length(month) == 2
                && prelude::length(day) == 2
                && only_digits(year)
                && only_digits(month)
                && only_digits(day)
            {
                Some(Day { year: digits_of(year), month: digits_of(month), day: digits_of(day) })
            } else {
                None
            }
        }
        _ => None,
    }
}

/// A day, and perhaps the time in minutes since midnight.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Moment {
    pub day: Day,
    pub minute: Option<u64>,
}

impl Moment {
    /// The other fields get the defaults of the core.
    pub fn new(day: Day) -> Self {
        Moment { day, minute: None }
    }
}

/// Reads `18:05` as minutes since midnight.
pub(super) fn minute_in(written: &str) -> Option<u64> {
    match &*prelude::split(written, ":") {
        [hour, minute] => {
            if prelude::length(hour) == 2
                && prelude::length(minute) == 2
                && only_digits(hour)
                && only_digits(minute)
                && digits_of(hour) < 24
                && digits_of(minute) < 60
            {
                Some(digits_of(hour) * 60 + digits_of(minute))
            } else {
                None
            }
        }
        _ => None,
    }
}

/// `18:05`
fn minute_text(minute: u64) -> Str {
    Str::from(format!("{}:{}", padded(2, prelude::div(minute, 60)), padded(2, prelude::modulo(minute, 60))))
}

/// Reads a local date like `2026-12-22`, or a date and time like `2026-12-22T18:00`.
pub fn moment_read(written: &str) -> Option<Moment> {
    let day = |text: &str| day_read(text).and_then(|day| if day_exists(&day) { Some(day) } else { None });
    match &*prelude::split(written, "T") {
        [date] => day(date).map(|day2| Moment { day: day2, minute: None }),
        [date, time] => {
            day(date).and_then(|day2| minute_in(time).map(|minute| Moment { day: day2.clone(), minute: Some(minute) }))
        }
        _ => None,
    }
}

/// What's wrong with a `today` that `moment_read` refuses.
pub fn moment_fault(written: &str) -> Str {
    Str::from(format!(
        "today must be a date like \"2026-12-22\" or a date and \
time like \"2026-12-22T18:00\", but is \"{written}\""
    ))
}

/// `2026-12-22T18:00`, or only the date.
pub fn moment_text(m: &Moment) -> Str {
    Str::from(format!(
        "{}{}",
        day_text(&m.day),
        m.minute.map(|minute| Str::from(format!("T{}", minute_text(minute)))).unwrap_or_default()
    ))
}

/// The local date and time at `now`, in milliseconds since 1970. `offset` is how many minutes the local time is ahead of UTC, so it's
/// negative in America.
pub fn moment_at(now: u64, offset: i64) -> Moment {
    let minutes = prelude::div(now, 60000);
    let size = digits_of(&prelude::drop_text(if offset < 0 { 1 } else { 0 }, &Str::from(offset.to_string())));
    let there = if offset < 0 { minutes.saturating_sub(size) } else { minutes + size };
    Moment {
        day: day_after(&Day { year: 1970, month: 1, day: 1 }, prelude::div(there, 1440)),
        minute: Some(prelude::modulo(there, 1440)),
    }
}

/// What the model is told about the next two weeks if it has to note dates, because models are bad at counting days.
pub fn coming_days(day: &Day) -> Str {
    let days = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]
        .into_iter()
        .map(|n| day_short(&day_after(day, n)))
        .collect::<List<_>>();
    Str::from(format!(
        "today and the days after it, for your notes: {}. Aloud, \
say them as people do.",
        prelude::join(days.iter(), ", ")
    ))
}
