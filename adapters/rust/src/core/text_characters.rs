// Generated from core/ by `lake exe render`. Don't edit it.

//! # The characters of a text, and how much of it was heard
//!
//! A character is what people count as one, such as `é`, 한, a family emoji or a flag, even if it has several code points. The rules are those of
//! Unicode (UAX 29).

use super::*;
use crate::prelude::{self};
use crate::prelude::{List, Str};

const TEXT_CARRIAGE_RETURN: u64 = 1;

const TEXT_LINE_FEED: u64 = 2;

const TEXT_JOINER: u64 = 5;

/// Half of a flag.
const TEXT_REGIONAL: u64 = 6;

const TEXT_PREFIXED: u64 = 7;

const TEXT_LEADING: u64 = 9;

const TEXT_VOWEL: u64 = 10;

const TEXT_TRAILING: u64 = 11;

const TEXT_SYLLABLE: u64 = 12;

const TEXT_FULL_SYLLABLE: u64 = 13;

const TEXT_PICTURE: u64 = 14;

/// Indian consonants, and the signs that link them.
const TEXT_CONSONANT: u64 = 15;

const TEXT_LINKER: u64 = 16;

/// The role of a code point. Korean syllables are computed.
fn text_character_class(c: u64) -> u64 {
    if 44032 <= c && c <= 55203 {
        if prelude::modulo(c.saturating_sub(44032), 28) == 0 { TEXT_SYLLABLE } else { TEXT_FULL_SYLLABLE }
    } else {
        text_digit_at(TEXT_BREAK_ROWS, text_break_class(c))
    }
}

fn text_is_control(k: u64) -> bool {
    1 <= k && k <= 3
}

/// Marks: 4 and 17 differ in whether they may stand between Indian consonants.
fn text_is_mark(k: u64) -> bool {
    k == 4 || k == 17 || k == TEXT_LINKER
}

/// A text that is being divided into characters.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct TextCharacters {
    pub done: TextGrowing,
    /// The last character, which can go on.
    pub current: TextGrowing,
    pub last: u64,
    /// Whether the last character is half a flag.
    pub half: bool,
    /// 1 behind an emoji, 2 if a joiner follows it.
    pub emoji: u64,
    /// 1 behind an Indian consonant, 2 if a linker follows it.
    pub linked: u64,
}

impl Default for TextCharacters {
    fn default() -> Self {
        TextCharacters {
            done: TextGrowing { full: List::new(), blocks: List::new(), recent: List::new() },
            current: TextGrowing { full: List::new(), blocks: List::new(), recent: List::new() },
            last: 0,
            half: false,
            emoji: 0,
            linked: 0,
        }
    }
}

/// Whether a code point with this role belongs to the last character.
fn text_characters_holds(s: &TextCharacters, k: u64) -> bool {
    if s.last == TEXT_CARRIAGE_RETURN {
        k == TEXT_LINE_FEED
    } else if text_is_control(s.last) || text_is_control(k) {
        false
    } else {
        text_is_mark(k)
            || k == TEXT_JOINER
            || k == 8
            || s.last == TEXT_PREFIXED
            || s.last == TEXT_LEADING
                && (k == TEXT_LEADING || k == TEXT_VOWEL || k == TEXT_SYLLABLE || k == TEXT_FULL_SYLLABLE)
            || (s.last == TEXT_SYLLABLE || s.last == TEXT_VOWEL) && (k == TEXT_VOWEL || k == TEXT_TRAILING)
            || (s.last == TEXT_FULL_SYLLABLE || s.last == TEXT_TRAILING) && k == TEXT_TRAILING
            || s.linked == 2 && k == TEXT_CONSONANT
            || s.emoji == 2 && k == TEXT_PICTURE
            || s.half && k == TEXT_REGIONAL
    }
}

fn text_characters_add(s: &TextCharacters, c: u64) -> TextCharacters {
    let k = text_character_class(c);
    let same = !text_growing_is_empty(&s.current) && text_characters_holds(s, k);
    TextCharacters {
        done: if same || text_growing_is_empty(&s.current) {
            s.done.clone()
        } else {
            text_growing_add(s.done.clone(), &text_growing_text(&s.current))
        },
        current: text_growing_add(
            if same {
                s.current.clone()
            } else {
                TextGrowing { full: List::new(), blocks: List::new(), recent: List::new() }
            },
            &prelude::of_code(c),
        ),
        last: k,
        half: k == TEXT_REGIONAL && !(same && s.half),
        emoji: if k == TEXT_PICTURE || s.emoji == 1 && text_is_mark(k) {
            1
        } else if s.emoji == 1 && k == TEXT_JOINER {
            2
        } else {
            0
        },
        linked: if k == TEXT_CONSONANT {
            1
        } else if 0 < s.linked && k == TEXT_LINKER {
            2
        } else if k == 4 || k == TEXT_JOINER {
            s.linked
        } else {
            0
        },
    }
}

/// The characters of a text, as people count them.
pub fn text_characters(text: &str) -> List<Str> {
    let s = text_codes(text).into_iter().fold(
        TextCharacters {
            done: TextGrowing { full: List::new(), blocks: List::new(), recent: List::new() },
            current: TextGrowing { full: List::new(), blocks: List::new(), recent: List::new() },
            last: 0,
            half: false,
            emoji: 0,
            linked: 0,
        },
        |s, c| text_characters_add(&s, c),
    );
    if text_growing_is_empty(&s.current) {
        List::new()
    } else {
        text_growing_pieces(&text_growing_add(s.done.clone(), &text_growing_text(&s.current)))
    }
}

/// What is heard of a character. It's empty for spaces, emoji and flags.
fn text_sound(character: &str) -> Str {
    let first = prelude::code(character);
    let k = text_character_class(first);
    if text_is_blank(first) || k == TEXT_PICTURE || k == TEXT_REGIONAL {
        Str::from("")
    } else {
        prelude::join(
            text_codes(&text_normal(character))
                .into_iter()
                .filter(|&c| !text_is_invisible(c) && c != 8419)
                .map(|c| prelude::of_code(c)),
            "",
        )
    }
}

/// The start of `text` that `heard` covers, exactly as it's written in `text`. The two are compared character by character. Spaces and
/// emoji can differ, but at any other difference the comparison stops. So an output that says "twelve hundred" for "1200" still has
/// to report "1200".
pub fn text_up_to(text: &str, heard: &str) -> Str {
    let written = text_characters(text).into_iter().map(|c| (c.clone(), text_sound(&c))).collect::<List<_>>();
    let loud = written.iter().map(|c| c.1.clone()).filter(|s| !s.is_empty()).collect::<List<_>>();
    let sounds = text_characters(heard)
        .into_iter()
        .map(|character| text_sound(&character))
        .filter(|s| !s.is_empty())
        .collect::<List<_>>();
    let same = prelude::zip(&loud, &sounds)
        .into_iter()
        .take_while(|x| {
            let (a, b) = x;
            *a == *b
        })
        .count() as u64;
    if same == loud.len() as u64 {
        Str::from(text)
    } else {
        let (_, (size, _)) = written.iter().fold((same, (0, 0)), |x, x2| {
            let (left, (size, silent)) = x;
            let (c, sound) = x2;
            if sound.is_empty() {
                (left, (size, silent + prelude::length(c)))
            } else if 0 < left {
                (left.saturating_sub(1), (size + silent + prelude::length(c), 0))
            } else {
                (left, (size, silent))
            }
        });
        prelude::take_text(size, text)
    }
}
