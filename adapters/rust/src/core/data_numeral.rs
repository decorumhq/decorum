// Generated from core/ by `lake exe render`. Don't edit it.

//! # Numbers as text
//!
//! Values of the application can have decimals, but every language writes and rounds its floating point numbers differently. So here a number is
//! the text of its digits. It's always written the way JavaScript writes numbers, but no digit is lost.

use super::*;
use crate::prelude::{self};
use crate::prelude::{List, Str};

/// The number that these digits stand for.
pub fn digits_of(text: &str) -> u64 {
    text_codes(text).into_iter().fold(0, |n, c| n * 10 + c.saturating_sub(48))
}

/// Whether a code point is one of the digits from 0 to 9.
pub(super) fn is_digit(c: u64) -> bool {
    48 <= c && c <= 57
}

/// Whether a text has only the digits from 0 to 9, and at least one.
pub(super) fn only_digits(text: &str) -> bool {
    !text.is_empty() && text_codes(text).into_iter().all(is_digit)
}

/// The largest whole number that all languages can hold exactly: 2^53 - 1.
pub(super) const LARGEST: u64 = 9007199254740991;

/// `±0.digits × 10^(up - down)`.
#[derive(Default, Clone, Debug, PartialEq, Eq)]
pub struct Numeral {
    pub negative: bool,
    /// Without zeros at either end. It's empty for zero.
    pub digits: Str,
    pub up: u64,
    pub down: u64,
}

/// How many zeros a text starts with.
fn zeros_before(digits: &[Str]) -> u64 {
    digits.iter().take_while(|&c| *c == *"0").count() as u64
}

/// The number `whole.part × 10^(up - down)`.
pub(super) fn numeral_of(negative: bool, whole: &str, part: &str, up: u64, down: u64) -> Numeral {
    let all = Str::from(format!("{whole}{part}"));
    let digits = prelude::chars(&all);
    let front = zeros_before(&digits);
    if front == digits.len() as u64 {
        Numeral { negative: false, digits: Str::from(""), up: 0, down: 0 }
    } else {
        let back = zeros_before(&digits.iter().rev().cloned().collect::<List<_>>());
        Numeral {
            negative,
            digits: prelude::take_text(
                (digits.len() as u64).saturating_sub(front).saturating_sub(back),
                &prelude::drop_text(front, &all),
            ),
            up: (up + prelude::length(whole)).saturating_sub(front.min(up + prelude::length(whole))),
            down: down + front.saturating_sub(up + prelude::length(whole)),
        }
    }
}

/// At most 22 zeros.
pub(super) fn zeros(count: u64) -> Str {
    prelude::take_text(count, "0000000000000000000000")
}

/// The number as JavaScript writes it: `1250.5`, `0.000001`, `1e+21`.
pub(super) fn numeral_text(n: &Numeral) -> Str {
    let count = prelude::length(&n.digits);
    let first = Str::from(format!(
        "{}{}",
        prelude::take_text(1, &n.digits),
        (if count == 1 { Str::from("") } else { Str::from(format!(".{}", prelude::drop_text(1, &n.digits))) })
    ));
    let size = if count == 0 {
        Str::from("0")
    } else if n.down < n.up {
        let whole = n.up.saturating_sub(n.down);
        if 21 < whole {
            Str::from(format!("{first}e+{}", whole.saturating_sub(1)))
        } else if count <= whole {
            Str::from(format!("{}{}", n.digits, zeros(whole.saturating_sub(count))))
        } else {
            Str::from(format!("{}.{}", prelude::take_text(whole, &n.digits), prelude::drop_text(whole, &n.digits)))
        }
    } else {
        let gap = n.down.saturating_sub(n.up);
        if 5 < gap {
            Str::from(format!("{first}e-{}", (gap + 1)))
        } else {
            Str::from(format!("0.{}{}", zeros(gap), n.digits))
        }
    };
    if n.negative { Str::from(format!("-{size}")) } else { size }
}

/// The number after an `e`. Zeros before it don't count. Everything above 99999999 is the same, because no text has enough digits to make up
/// for it.
fn power_of(digits: &str) -> Option<u64> {
    if !only_digits(digits) {
        None
    } else {
        let rest = prelude::drop_text(zeros_before(&prelude::chars(digits)), digits);
        Some(if prelude::length(&rest) <= 8 { digits_of(&rest) } else { 99999999 })
    }
}

/// What's left of a number from its `e` on, as up and down.
fn power_in(parts: &[Str]) -> Option<(u64, u64)> {
    match parts {
        [] => Some((0, 0)),
        [_, digits] => power_of(digits).map(|n| (n, 0)),
        [_, it1_rest_first, digits] if matches!(&**it1_rest_first, "+") => power_of(digits).map(|n| (n, 0)),
        [_, it1_rest_first, digits] if matches!(&**it1_rest_first, "-") => power_of(digits).map(|n| (0, n)),
        _ => None,
    }
}

/// Whether other languages can read the number, and not as infinite or as zero. The largest number they have starts with 0.17976931348623157 ×
/// 10^309, and the smallest one is about 0.5 × 10^-323. Some programs write these two for "no limit".
fn numeral_is_common(n: &Numeral) -> bool {
    let ordered =
        |a: &str, b: &str| prelude::sorted(&[Str::from(a), Str::from(b)]).into_iter().next().as_deref() == Some(a);
    n.up < n.down + 309 && n.down < n.up + 323
        || n.up == n.down + 309 && ordered(&n.digits, "17976931348623157")
        || n.down == n.up + 323 && ordered("3", &n.digits)
}

/// Reads a number as JSON allows it. Returns `None` for one that isn't common.
pub(super) fn numeral_read(text: &str) -> Option<Numeral> {
    let parts = prelude::pieces(text, "-+.eE");
    let negative = parts.first().cloned().as_deref() == Some("-");
    match &*(if negative { parts.iter().skip(1).cloned().collect::<List<_>>() } else { parts }) {
        [] => None,
        [whole, rest @ ..] => {
            if !only_digits(whole) || prelude::take_text(1, whole) == *"0" && prelude::length(whole) != 1 {
                None
            } else {
                let part = if rest.first().cloned().as_deref() == Some(".") {
                    rest.get(1).cloned().unwrap_or_default()
                } else {
                    Str::from("0")
                };
                let rest = if rest.first().cloned().as_deref() == Some(".") {
                    rest.iter().skip(2).cloned().collect::<List<_>>()
                } else {
                    List::from(rest)
                };
                if !only_digits(&part) || !rest.first().is_none_or(|e| *e == *"e" || *e == *"E") {
                    None
                } else {
                    let read = power_in(&rest).map(|x| {
                        let (up, down) = x;
                        numeral_of(negative, whole, &part, up, down)
                    });
                    if read.as_ref().is_some_and(numeral_is_common) { read } else { None }
                }
            }
        }
    }
}

/// In ten-thousandths, rounded, or `None` if it's too large to be compared exactly. Half is rounded up, also below zero.
pub(super) fn numeral_fixed(n: &Numeral) -> Option<i64> {
    if n.digits.is_empty() {
        Some(0)
    } else if n.up + 4 < n.down {
        Some(0)
    } else {
        let keep = (n.up + 4).saturating_sub(n.down);
        if 16 < keep {
            None
        } else {
            let kept = digits_of(&Str::from(format!(
                "{}{}",
                prelude::take_text(keep, &n.digits),
                zeros(keep.saturating_sub(prelude::length(&n.digits)))
            )));
            let rest = prelude::drop_text(keep, &n.digits);
            let next = digits_of(&prelude::take_text(1, &rest));
            let up = if n.negative && rest == *"5" { false } else { 5 <= next };
            let size = if up { kept + 1 } else { kept };
            if LARGEST < size { None } else { Some(if n.negative { -(size as i64) } else { size as i64 }) }
        }
    }
}
