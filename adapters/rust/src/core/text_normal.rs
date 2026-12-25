// Generated from core/ by `lake exe render`. Don't edit it.

//! # One way to write each character (NFKC)
//!
//! The same text can be written in several ways: `é` as one code point or as two, digits in full width, ligatures. Before texts are compared,
//! they're brought into one form.

use super::*;
use crate::prelude::{self};
use crate::prelude::{List, Str};

/// The parts of a code point. Those of Korean syllables are computed.
fn text_parts_of(c: u64) -> List<u64> {
    if 44032 <= c && c <= 55203 {
        let i = c.saturating_sub(44032);
        let start = List::from([4352 + prelude::div(i, 588), 4449 + prelude::div(prelude::modulo(i, 588), 28)]);
        if prelude::modulo(i, 28) == 0 {
            start
        } else {
            start.iter().copied().chain([4519 + prelude::modulo(i, 28)]).collect::<List<_>>()
        }
    } else {
        let value = text_mapping_get(&text_decomposed(), c);
        match &*value {
            [] => List::from([c]),
            _ => value,
        }
    }
}

/// Finds `b` in a list of pairs, and returns what stands behind it.
fn text_behind(b: u64, pairs: &[u64]) -> Option<u64> {
    pairs
        .iter()
        .copied()
        .fold((None, None), |found, x| match found {
            (result, None) => (result, Some(x)),
            (result, Some(second)) => (if second == b { Some(x) } else { result }, None),
        })
        .0
}

/// The code point that two of them combine to.
fn text_combined(a: u64, b: u64) -> Option<u64> {
    if 4352 <= a && a <= 4370 && 4449 <= b && b <= 4469 {
        Some(44032 + (a.saturating_sub(4352) * 21 + b.saturating_sub(4449)) * 28)
    } else if 44032 <= a && a <= 55203 && prelude::modulo(a.saturating_sub(44032), 28) == 0 && 4520 <= b && b <= 4546 {
        Some(a + b.saturating_sub(4519))
    } else {
        text_behind(b, &text_mapping_get(&text_paired(), a))
    }
}

/// A mark, such as an accent, and its place among the marks of a character.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct TextMark {
    pub code: u64,
    pub order: u64,
}

/// A text that is being normalized. The last character is still open, because more marks can follow.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct TextNormal {
    pub done: TextGrowing,
    pub base: Option<u64>,
    /// In their canonical order.
    pub marks: List<TextMark>,
}

impl Default for TextNormal {
    fn default() -> Self {
        TextNormal {
            done: TextGrowing { full: List::new(), blocks: List::new(), recent: List::new() },
            base: None,
            marks: List::new(),
        }
    }
}

/// Combines the base with those marks for which there's a code point. A mark behind another one of the same order stays as it is.
fn text_normal_combine(n: TextNormal) -> TextNormal {
    n.marks.iter().fold(TextNormal { marks: List::new(), ..n.clone() }, |n2, mark| {
        match if n2.marks.iter().any(|x| x.order == mark.order) {
            None
        } else {
            n2.base.and_then(|b| text_combined(b, mark.code))
        } {
            Some(b) => TextNormal { base: Some(b), ..n2 },
            None => TextNormal { marks: n2.marks.iter().cloned().chain([mark.clone()]).collect::<List<_>>(), ..n2 },
        }
    })
}

/// The text so far, with the open character.
fn text_normal_closed(n: TextNormal) -> TextGrowing {
    let n = text_normal_combine(n);
    text_growing_add(
        n.done.clone(),
        &prelude::join(n.base.into_iter().chain(n.marks.iter().map(|m| m.code)).map(|c| prelude::of_code(c)), ""),
    )
}

/// Real characters have a few marks at most. Behind 30 of them, the next one starts again, because putting thousands in order would
/// take minutes. Unicode has the same limit for texts that are read bit by bit (UAX 15).
const TEXT_MOST_MARKS: u64 = 30;

fn text_normal_add(n: TextNormal, c: u64) -> TextNormal {
    let order = text_mapping_get(&text_order(), c).into_iter().next().unwrap_or_default();
    if order == 0 {
        let last = text_normal_combine(n.clone());
        match if last.marks.is_empty() { last.base.and_then(|b| text_combined(b, c)) } else { None } {
            Some(b) => TextNormal { base: Some(b), ..last },
            None => TextNormal { done: text_normal_closed(n), base: Some(c), marks: List::new() },
        }
    } else if TEXT_MOST_MARKS <= n.marks.len() as u64 {
        TextNormal { done: text_normal_closed(n), base: None, marks: List::from([TextMark { code: c, order }]) }
    } else {
        let before = n.marks.iter().take_while(|&x| x.order <= order).cloned().collect::<List<_>>();
        TextNormal {
            marks: before
                .iter()
                .cloned()
                .chain([TextMark { code: c, order }])
                .chain(n.marks.iter().skip(prelude::count(before.len() as u64)).cloned())
                .collect::<List<_>>(),
            ..n
        }
    }
}

/// The text in the form NFKC of Unicode 17.
pub fn text_normal(text: &str) -> Str {
    let all = text_codes(text);
    if all.iter().copied().any(|c| 160 <= c && text_digit_at(TEXT_WORD_ROWS, text_word_class(c) + 2) == 1) {
        text_growing_text(&text_normal_closed(all.iter().copied().flat_map(text_parts_of).fold(
            TextNormal {
                done: TextGrowing { full: List::new(), blocks: List::new(), recent: List::new() },
                base: None,
                marks: List::new(),
            },
            text_normal_add,
        )))
    } else {
        Str::from(text)
    }
}
