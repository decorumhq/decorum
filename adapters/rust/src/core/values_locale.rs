// Generated from core/ by `lake exe render`. Don't edit it.

//! # How dates and times are said in each language
//!
//! The names and patterns are from CLDR. `Tables/make.ts` writes them into the tables. A locale that isn't in them is refused, because
//! otherwise a typing mistake would make an agent say dates in another language.

use super::*;
use crate::prelude::{self};
use crate::prelude::{List, Str};

/// A line for each locale that differs from the one above it: the lines of its names and patterns, its digit for 0, and its calendar.
pub const LOCALE_LOCALE_TABLE: &str = include_str!("tables/locale_locale_table.txt");

pub const LOCALE_WEEKDAY_TABLE: &str = include_str!("tables/locale_weekday_table.txt");

pub const LOCALE_MONTH_TABLE: &str = include_str!("tables/locale_month_table.txt");

pub const LOCALE_PATTERN_TABLE: &str = include_str!("tables/locale_pattern_table.txt");

pub const LOCALE_ALIAS_TABLE: &str = include_str!("tables/locale_alias_table.txt");

/// A line like `es=Spanish=español` for each language, and for those tags that have a name of their own. It also has languages for which we don't
/// know how to say a date, such as Haitian Creole.
pub const LOCALE_NAME_TABLE: &str = include_str!("tables/locale_name_table.txt");

/// What a line of a table has behind `name` and `mark`.
pub(super) fn line_for(table: &str, name: &str, mark: &str) -> Option<Str> {
    match &*prelude::split(&Str::from(format!("\n{table}")), &Str::from(format!("\n{name}{mark}"))) {
        [_, rest, ..] => prelude::split(rest, "\n").into_iter().next(),
        _ => None,
    }
}

/// A line by its number.
fn line_at(table: &str, n: &str) -> Str {
    prelude::split(table, "\n").into_iter().nth(prelude::count(digits_of(n))).unwrap_or_default()
}

/// How a locale writes dates and times. In the patterns, names in braces stand for the parts, such as `{E}, {M} {d}, {y}`.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Locale {
    pub weekdays: List<Str>,
    pub months: List<Str>,
    pub date: Str,
    /// A date `{1}` with a time `{0}`.
    pub both: Str,
    pub time: Str,
    /// What `{a}` stands for: the two halves of the day, or each hour of it.
    pub periods: List<Str>,
    /// The code point of the digit 0. The other digits follow it.
    pub zero: u64,
    pub calendar: Str,
}

impl Default for Locale {
    fn default() -> Self {
        Locale {
            weekdays: List::new(),
            months: List::new(),
            date: Str::from(""),
            both: Str::from(""),
            time: Str::from(""),
            periods: List::new(),
            zero: 48,
            calendar: Str::from(""),
        }
    }
}

pub(super) fn locale_is_ascii_letter(c: u64) -> bool {
    65 <= c && c <= 90 || 97 <= c && c <= 122
}

pub(super) fn locale_only_letters(text: &str, length: u64) -> bool {
    prelude::length(text) == length && text_codes(text).into_iter().all(locale_is_ascii_letter)
}

fn locale_upper(text: &str) -> Str {
    prelude::join(
        text_codes(text)
            .into_iter()
            .map(|c| prelude::of_code(if 97 <= c && c <= 122 { c.saturating_sub(32) } else { c })),
        "",
    )
}

fn locale_aliased(name: &str) -> Str {
    line_for(LOCALE_ALIAS_TABLE, name, "=").unwrap_or_else(|| Str::from(name))
}

/// A language tag in its usual form: `EN-us` is `en-US`, and `iw` is `he`. Returns `None` for anything that has more than a language, a
/// script and a region, and for languages that aren't in the tables.
pub fn locale_usual(written: &str) -> Option<Str> {
    match &*prelude::split(written, "-") {
        [] => None,
        [language, rest @ ..] => {
            if !(locale_only_letters(language, 2) || locale_only_letters(language, 3)) {
                None
            } else {
                let is_script = |part: &str| locale_only_letters(part, 4);
                let is_region =
                    |part: &str| locale_only_letters(part, 2) || prelude::length(part) == 3 && only_digits(part);
                let script = rest
                    .first()
                    .and_then(|part| {
                        if is_script(part) {
                            Some(Str::from(format!(
                                "{}{}",
                                locale_upper(&prelude::take_text(1, part)),
                                Str::from(prelude::drop_text(1, part).to_ascii_lowercase())
                            )))
                        } else {
                            None
                        }
                    })
                    .unwrap_or_default();
                let rest = if script.is_empty() {
                    List::from(rest)
                } else {
                    rest.iter().skip(1).cloned().collect::<List<_>>()
                };
                let region = rest
                    .first()
                    .and_then(|part| if is_region(part) { Some(locale_aliased(&locale_upper(part))) } else { None })
                    .unwrap_or_default();
                if !(if region.is_empty() { rest } else { rest.iter().skip(1).cloned().collect::<List<_>>() })
                    .is_empty()
                {
                    None
                } else {
                    let known = prelude::split(&locale_aliased(&Str::from(language.to_ascii_lowercase())), "-");
                    let language = known.first().cloned().unwrap_or_default();
                    let script = if script.is_empty() { known.get(1).cloned().unwrap_or_default() } else { script };
                    let tag = prelude::join(
                        [language.clone(), script.clone(), region.clone()].into_iter().filter(|part| !part.is_empty()),
                        "-",
                    );
                    if line_for(LOCALE_NAME_TABLE, &language, "=").is_some() { Some(tag) } else { None }
                }
            }
        }
    }
}

/// The same, under the name that it has in the tables: `zh-TW` is `zh-Hant-TW` there.
pub(super) fn locale_tag_of(written: &str) -> Option<Str> {
    locale_usual(written).map(|tag| line_for(LOCALE_ALIAS_TABLE, &tag, ">").unwrap_or_else(|| tag.clone()))
}

/// A tag and the ones above it, the longest first: `zh-Hant-TW`, `zh-Hant`, `zh`.
pub(super) fn locale_above(tag: &str) -> List<Str> {
    let value = prelude::split(tag, "-");
    match &*value {
        [a, b, c] => List::from([Str::from(format!("{a}-{b}-{c}")), Str::from(format!("{a}-{b}")), a.clone()]),
        [a, b] => List::from([Str::from(format!("{a}-{b}")), a.clone()]),
        _ => value,
    }
}

/// The locale for a language tag, such as `en`, `de-CH` or `zh-Hant-TW`, or `None` if there's no such locale. A region that has no
/// data of its own gets that of the language.
fn locale_find(tag: &str) -> Option<Locale> {
    locale_tag_of(tag).and_then(|tag2| {
        locale_above(&tag2).into_iter().find_map(|tag3| line_for(LOCALE_LOCALE_TABLE, &tag3, " ")).and_then(|line| {
            match &*prelude::split(&line, " ") {
                [days, months, date, both, time, periods, zero, calendar] => Some(Locale {
                    weekdays: prelude::split(&line_at(LOCALE_WEEKDAY_TABLE, days), "|"),
                    months: prelude::split(&line_at(LOCALE_MONTH_TABLE, months), "|"),
                    date: line_at(LOCALE_PATTERN_TABLE, date),
                    both: line_at(LOCALE_PATTERN_TABLE, both),
                    time: line_at(LOCALE_PATTERN_TABLE, time),
                    periods: prelude::split(&line_at(LOCALE_PATTERN_TABLE, periods), "|"),
                    zero: digits_of(zero),
                    calendar: calendar.clone(),
                }),
                _ => None,
            }
        })
    })
}

/// Whether there is such a locale, so that dates and times can be said in it.
pub fn locale_is_known(tag: &str) -> bool {
    locale_find(tag).is_some()
}

/// The locale for a tag that has been checked. For others, it's American English.
pub fn locale_of(tag: &str) -> Locale {
    locale_find(tag).unwrap_or_else(|| {
        locale_find("en-US").unwrap_or_else(|| Locale {
            weekdays: List::new(),
            months: List::new(),
            date: Str::from(""),
            both: Str::from(""),
            time: Str::from(""),
            periods: List::new(),
            zero: 48,
            calendar: Str::from(""),
        })
    })
}

/// The number of the first day of a year in the calendar of Iran and Afghanistan, as in `day_number`. The leap years repeat after 33 years.
fn locale_persian_year(year: u64) -> u64 {
    227200 + 365 * year.saturating_sub(1) + prelude::div(8 * year + 21, 33)
}

/// The year, the month and the day in the calendar of the locale.
fn locale_in_calendar(l: &Locale, d: Day) -> Day {
    if l.calendar == *"buddhist" {
        Day { year: d.year + 543, ..d }
    } else if l.calendar != *"persian" || d.year < 623 {
        d
    } else {
        let number = day_number(&d);
        let guess = d.year.saturating_sub(621);
        let year = if locale_persian_year(guess) <= number { guess } else { guess.saturating_sub(1) };
        let n = number.saturating_sub(locale_persian_year(year));
        if n < 186 {
            Day { year, month: prelude::div(n, 31) + 1, day: prelude::modulo(n, 31) + 1 }
        } else {
            Day {
                year,
                month: prelude::div(n.saturating_sub(186), 30) + 7,
                day: prelude::modulo(n.saturating_sub(186), 30) + 1,
            }
        }
    }
}

/// A number in the digits of the locale.
fn locale_number(l: &Locale, text: &str) -> Str {
    prelude::join(text_codes(text).into_iter().map(|c| prelude::of_code(c.saturating_sub(48) + l.zero)), "")
}

fn locale_fill(pattern: &str, values: &[(Str, Str)]) -> Str {
    values.iter().fold(Str::from(pattern), |text, x| {
        let (name, value) = x;
        prelude::join(prelude::split(&text, &Str::from(format!("{{{name}}}"))).into_iter(), value)
    })
}

fn locale_nth(texts: &[Str], n: u64) -> Str {
    texts.get(prelude::count(n)).cloned().unwrap_or_default()
}

/// A day in words: `Thursday, January 14, 2027`.
pub fn locale_day_text(l: &Locale, d: Day) -> Str {
    let there = locale_in_calendar(l, d.clone());
    locale_fill(
        &l.date,
        &[
            (Str::from("E"), locale_nth(&l.weekdays, day_weekday(&d))),
            (Str::from("M"), locale_nth(&l.months, there.month.saturating_sub(1))),
            (Str::from("y"), locale_number(l, &Str::from(there.year.to_string()))),
            (Str::from("d"), locale_number(l, &Str::from(there.day.to_string()))),
            (Str::from("dd"), locale_number(l, &padded(2, there.day))),
        ],
    )
}

/// A time of day: `6:05 PM`. `minute` counts from midnight.
pub fn locale_time_text(l: &Locale, minute: u64) -> Str {
    let hour = prelude::div(minute, 60);
    let short = if prelude::modulo(hour, 12) == 0 { 12 } else { prelude::modulo(hour, 12) };
    let minute = prelude::modulo(minute, 60);
    locale_fill(
        &l.time,
        &[
            (
                Str::from("a"),
                locale_nth(&l.periods, if l.periods.len() as u64 == 24 { hour } else { prelude::div(hour, 12) }),
            ),
            (Str::from("h"), locale_number(l, &Str::from(short.to_string()))),
            (Str::from("hh"), locale_number(l, &padded(2, short))),
            (Str::from("H"), locale_number(l, &Str::from(hour.to_string()))),
            (Str::from("HH"), locale_number(l, &padded(2, hour))),
            (Str::from("m"), locale_number(l, &Str::from(minute.to_string()))),
            (Str::from("mm"), locale_number(l, &padded(2, minute))),
        ],
    )
}

/// A day, with the time if there is one: `Thursday, January 14, 2027 at 6:05 PM`.
pub fn locale_moment_text(l: &Locale, m: &Moment) -> Str {
    match m.minute {
        None => locale_day_text(l, m.day.clone()),
        Some(minute) => locale_fill(
            &l.both,
            &[(Str::from("1"), locale_day_text(l, m.day.clone())), (Str::from("0"), locale_time_text(l, minute))],
        ),
    }
}
