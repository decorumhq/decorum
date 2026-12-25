// Generated from core/ by `lake exe render`. Don't edit it.

//! # Taking texts apart
//!
//! Lines with values in them, names, lists for a reader, and the one-word answers of a model.

use super::*;
use crate::prelude::{self};
use crate::prelude::{List, Str};

/// A part of a line such as `Move {visit}?`.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum TextSlot {
    Words { text: Str },
    Value { name: Str },
}

/// A line that is being divided.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct TextSlots {
    /// What ends with the name of a value, without the brace behind it.
    pub done: TextGrowing,
    /// What comes after that.
    pub tail: TextGrowing,
    /// Whether `tail` has an open brace.
    pub is_open: bool,
}

impl Default for TextSlots {
    fn default() -> Self {
        TextSlots {
            done: TextGrowing { full: List::new(), blocks: List::new(), recent: List::new() },
            tail: TextGrowing { full: List::new(), blocks: List::new(), recent: List::new() },
            is_open: false,
        }
    }
}

fn text_slots_add(s: TextSlots, piece: &str) -> TextSlots {
    if s.is_open && *piece == *"}" {
        TextSlots {
            done: text_growing_add(s.done.clone(), &text_growing_text(&s.tail)),
            tail: TextGrowing { full: List::new(), blocks: List::new(), recent: List::new() },
            is_open: false,
        }
    } else {
        TextSlots { tail: text_growing_add(s.tail.clone(), piece), is_open: s.is_open || *piece == *"{", ..s }
    }
}

fn text_words_in(text: &str) -> List<TextSlot> {
    if text.is_empty() { List::new() } else { List::from([TextSlot::Words { text: Str::from(text) }]) }
}

/// Splits a line like `Move {visit}?` into words and the names of values. Braces that don't belong to a pair are words.
pub fn text_slots(line: &str) -> List<TextSlot> {
    let s = prelude::pieces(line, "{}").into_iter().fold(
        TextSlots {
            done: TextGrowing { full: List::new(), blocks: List::new(), recent: List::new() },
            tail: TextGrowing { full: List::new(), blocks: List::new(), recent: List::new() },
            is_open: false,
        },
        |s, piece| text_slots_add(s, &piece),
    );
    text_growing_pieces(&s.done)
        .into_iter()
        .flat_map(|part| {
            let name = prelude::split(&part, "{").into_iter().last().unwrap_or_default();
            text_words_in(&prelude::take_text(
                prelude::length(&part).saturating_sub(prelude::length(&name)).saturating_sub(1),
                &part,
            ))
            .into_iter()
            .chain([TextSlot::Value { name: text_strip(&name) }])
            .collect::<List<_>>()
        })
        .chain(text_words_in(&text_growing_text(&s.tail)))
        .collect::<List<_>>()
}

/// Whether a text can be the name of a fact: letters, digits and `_`, without a digit at the start.
pub fn text_is_name(text: &str) -> bool {
    let all = text_codes(text);
    all.first().copied().is_some_and(|c| c == 95 || text_is_letter(c))
        && all.iter().copied().all(|c| c == 95 || text_is_spelled(c))
}

/// A list for people to choose from: `"a"`, `"a" or "b"`, `"a", "b", or "c"`.
pub fn text_either(texts: &[Str]) -> Str {
    match &*texts.iter().rev().cloned().collect::<List<_>>() {
        [] => Str::from(""),
        [one] => one.clone(),
        [b, a] => Str::from(format!("{a} or {b}")),
        [last, before @ ..] => Str::from(format!("{}, or {last}", prelude::join(before.iter().rev(), ", "))),
    }
}

/// A text the way evals compare it: on one line, without extra spaces, and in small letters.
pub(super) fn text_loose(text: &str) -> Str {
    text_lower(&text_one_line(text))
}

/// The text with every run of spaces and line breaks as one space, also at both ends.
pub fn text_spaced_once(text: &str) -> Str {
    let all = text_codes(text);
    let side = |c: Option<u64>| if c.is_some_and(text_is_blank) { Str::from(" ") } else { Str::from("") };
    let inner = text_one_line(text);
    if inner.is_empty() {
        side(all.first().copied())
    } else {
        Str::from(format!("{}{inner}{}", side(all.first().copied()), side(all.last().copied())))
    }
}

/// What a model has written behind its thoughts, if it starts with them.
fn text_without_thoughts(text: &str) -> Str {
    match &*prelude::split(text, "<think>") {
        [before, _, ..] => {
            let rest = prelude::drop_text(prelude::length(before) + 7, text);
            match &*prelude::split(&rest, "</think>") {
                [thoughts, _, ..] => {
                    if text_strip(before).is_empty() {
                        prelude::drop_text(prelude::length(thoughts) + 8, &rest)
                    } else {
                        Str::from(text)
                    }
                }
                _ => Str::from(text),
            }
        }
        _ => Str::from(text),
    }
}

/// The letters from a to z in an answer that should be one word, such as "yes" for `**Yes.**`.
pub fn text_one_word(text: &str) -> Str {
    prelude::join(
        prelude::chars(&text_lower(&text_strip(&text_without_thoughts(text))))
            .into_iter()
            .filter(|c| 97 <= prelude::code(c) && prelude::code(c) <= 122),
        "",
    )
}
