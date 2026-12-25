// Generated from core/ by `lake exe render`. Don't edit it.

//! # Looking things up in the Unicode tables
//!
//! `Tables/make.ts` writes the tables from the files of Unicode 17. They're texts of ASCII characters, so that every language can include them
//! as they are, without reading them first. Each character is a digit to the base of 91: `#` is 0, and there's no backslash.

use crate::prelude::{self};
use crate::prelude::{List, Str};
use std::sync::LazyLock;

/// The digit at a place of a table.
pub(super) fn text_digit_at(table: &str, i: u64) -> u64 {
    let b = prelude::byte_at(table, i);
    if b < 92 { b.saturating_sub(35) } else { b.saturating_sub(36) }
}

/// A number with two digits.
fn text_short_at(table: &str, i: u64) -> u64 {
    text_digit_at(table, i) * 91 + text_digit_at(table, i + 1)
}

/// A number with three digits.
fn text_number_at(table: &str, i: u64) -> u64 {
    text_short_at(table, i) * 91 + text_digit_at(table, i + 2)
}

/// The code points of a text.
pub fn text_codes(text: &str) -> List<u64> {
    prelude::chars(text).into_iter().map(|c| prelude::code(&c)).collect::<List<_>>()
}

/// A class for each code point. `blocks` has the number of a block for every 64 code points, and `kinds` has the blocks.
fn text_class_at(blocks: &str, kinds: &str, code: u64) -> u64 {
    let place = if code < 262144 {
        code
    } else if 917504 <= code && code < 921600 {
        code.saturating_sub(655360)
    } else {
        888
    };
    text_digit_at(kinds, text_short_at(blocks, prelude::div(place, 64) * 2) * 64 + prelude::modulo(place, 64))
}

pub const TEXT_WORD_BLOCKS: &str = include_str!("tables/text_word_blocks.txt");

pub const TEXT_WORD_KINDS: &str = include_str!("tables/text_word_kinds.txt");

/// Four digits for each class: its role in a word, whether it's hidden, whether normalization can change it, and what it spells.
pub(super) const TEXT_WORD_ROWS: &str = "#####%##-###,###*###+###&##%)###$##$(####%$###$#$#$$.$####$%$#$#$###.#$#*#$#)#$#.###%##$&######%5##$5#$$$$#$$##%#$##+#$#(%$#$#$%/##$1##%/##%/#$%/#$$$$$$1##$6##$2##$4##$3##$0##$%#$$(#$#&#$%.#$$";

pub const TEXT_BREAK_BLOCKS: &str = include_str!("tables/text_break_blocks.txt");

pub const TEXT_BREAK_KINDS: &str = include_str!("tables/text_break_kinds.txt");

/// Two digits for each class: its role in a character and in a sentence.
pub(super) const TEXT_BREAK_ROWS: &str = "&#&(%%$$#(#/#0###.#-#,#*#)&&1#&'#+''*,*'+'2+3'*+++#',+-+.+4'('1/1)1*)#'#";

pub(super) fn text_word_class(code: u64) -> u64 {
    text_class_at(TEXT_WORD_BLOCKS, TEXT_WORD_KINDS, code) * 4
}

pub(super) fn text_break_class(code: u64) -> u64 {
    text_class_at(TEXT_BREAK_BLOCKS, TEXT_BREAK_KINDS, code) * 2
}

/// Whether it's a space, a tab or a line break. These are the ones that JavaScript takes for spaces.
pub(super) fn text_is_blank(code: u64) -> bool {
    if code < 128 {
        code == 32 || 9 <= code && code <= 13
    } else {
        code == 65279 || code != 133 && text_digit_at(TEXT_WORD_ROWS, text_word_class(code) + 1) == 2
    }
}

/// Whether it's invisible, like a joiner or a mark for the direction of a text.
pub(super) fn text_is_invisible(code: u64) -> bool {
    text_digit_at(TEXT_WORD_ROWS, text_word_class(code) + 1) == 1
}

pub(super) fn text_is_letter(code: u64) -> bool {
    text_digit_at(TEXT_WORD_ROWS, text_word_class(code) + 3) == 1
}

/// Whether it's a letter or a digit in any script.
pub(super) fn text_is_spelled(code: u64) -> bool {
    text_digit_at(TEXT_WORD_ROWS, text_word_class(code) + 3) != 0
}

/// What code points are mapped to. Each entry has 9 digits: the first code point, how many follow it, a rule, and a number. The
/// rules are in `Tables/pack.ts`.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct TextMapping {
    pub entries: Str,
    pub parts: Str,
    /// How many entries there are.
    pub size: u64,
}

fn text_mapping(entries: &str, parts: &str) -> TextMapping {
    TextMapping {
        entries: Str::from(entries),
        parts: Str::from(parts),
        size: prelude::div(prelude::length(entries), 9),
    }
}

pub const TEXT_DECOMPOSED_TABLE: &str = include_str!("tables/text_decomposed_table.txt");

pub const TEXT_DECOMPOSED_PARTS: &str = include_str!("tables/text_decomposed_parts.txt");

pub const TEXT_PAIRED_TABLE: &str = include_str!("tables/text_paired_table.txt");

pub const TEXT_PAIRED_PARTS: &str = include_str!("tables/text_paired_parts.txt");

pub const TEXT_SMALL_TABLE: &str = include_str!("tables/text_small_table.txt");

const TEXT_SMALL_PARTS: &str = "#$1#+R#)U#'?#)W#)X#'C#(9#)Z#)]#'I#)b#)e#)k#)j#'P#)q#)t#*&#'`#*.#'h#*8#'q#'~#'~#(%#(%#'L#'w$Du#)=#'Q$Dv#'7#*/#*2#.,#.5#}0#}1#|K#|L#}3#}P#}Q#|Q#|R#}a#}b#|U#|V#}f#|S#|T#|W#|X#}t#$3#%R#)m#v{#*##)R#)s#)Q#)S#)h#)^#)c#)n#)l#*D#*-#*C(=|(3J#*(#w0";

pub const TEXT_ORDER_TABLE: &str = include_str!("tables/text_order_table.txt");

pub(super) fn text_decomposed() -> TextMapping {
    static ONCE: LazyLock<TextMapping> = LazyLock::new(|| text_mapping(TEXT_DECOMPOSED_TABLE, TEXT_DECOMPOSED_PARTS));
    ONCE.clone()
}

pub(super) fn text_paired() -> TextMapping {
    static ONCE: LazyLock<TextMapping> = LazyLock::new(|| text_mapping(TEXT_PAIRED_TABLE, TEXT_PAIRED_PARTS));
    ONCE.clone()
}

fn text_small() -> TextMapping {
    static ONCE: LazyLock<TextMapping> = LazyLock::new(|| text_mapping(TEXT_SMALL_TABLE, TEXT_SMALL_PARTS));
    ONCE.clone()
}

pub(super) fn text_order() -> TextMapping {
    static ONCE: LazyLock<TextMapping> = LazyLock::new(|| text_mapping(TEXT_ORDER_TABLE, ""));
    ONCE.clone()
}

/// The place of the entry that may have this code point: the last one that doesn't start behind it. The search halves the part between `low`
/// and `high` each time, so 12 steps are enough for 4,096 entries.
fn text_mapping_search(m: &TextMapping, code: u64, mut n: u64, mut low: u64, mut high: u64) -> u64 {
    loop {
        match n {
            0 => {
                return low * 9;
            }
            steps @ 1.. => {
                let steps = steps - 1;
                if high <= low + 1 {
                    return low * 9;
                } else {
                    let mid = prelude::div(low + high, 2);
                    if text_number_at(&m.entries, mid * 9) <= code {
                        (n, low) = (steps, mid);
                    } else {
                        (n, high) = (steps, mid);
                    }
                }
            }
        }
    }
}

/// `count` code points from the parts.
fn text_mapping_listed(m: &TextMapping, n: u64, place: u64) -> List<u64> {
    match n {
        0 => List::new(),
        count @ 1.. => {
            let count = count - 1;
            [text_number_at(&m.parts, place)]
                .into_iter()
                .chain(text_mapping_listed(m, count, place + 3))
                .collect::<List<_>>()
        }
    }
}

/// What a code point is mapped to, or nothing.
pub(super) fn text_mapping_get(m: &TextMapping, code: u64) -> List<u64> {
    let entry = text_mapping_search(m, code, 12, 0, m.size);
    let first = text_number_at(&m.entries, entry);
    let offset = code.saturating_sub(first);
    if code < first || text_short_at(&m.entries, entry + 3) < offset {
        List::new()
    } else {
        let rule = text_digit_at(&m.entries, entry + 5);
        let value = text_number_at(&m.entries, entry + 6);
        if rule == 0 {
            List::from([value])
        } else if rule == 1 {
            List::from([value + offset])
        } else if rule == 2 {
            if prelude::modulo(offset, 2) == 0 { List::from([value + offset]) } else { List::new() }
        } else {
            text_mapping_listed(m, rule.saturating_sub(2), value + offset * rule.saturating_sub(2) * 3)
        }
    }
}

/// A code point as a small letter, which can be more than one code point.
fn text_small_of(code: u64) -> List<u64> {
    if code < 128 {
        List::from([if 65 <= code && code <= 90 { code + 32 } else { code }])
    } else {
        let value = text_mapping_get(&text_small(), code);
        match &*value {
            [] => List::from([code]),
            _ => value,
        }
    }
}

/// A code point as a text in small letters.
pub(super) fn text_small_text(code: u64) -> Str {
    prelude::join(text_small_of(code).into_iter().map(|c| prelude::of_code(c)), "")
}

/// A text in small letters. The Greek ς at the end of a word becomes σ, so that a word is the same wherever it stands.
pub fn text_lower(text: &str) -> Str {
    prelude::join(text_codes(text).into_iter().map(text_small_text), "")
}

/// Without spaces and line breaks of any kind at both ends.
pub fn text_strip(text: &str) -> Str {
    let all = text_codes(text);
    let front = all.iter().copied().take_while(|&code| text_is_blank(code)).count() as u64;
    if front == all.len() as u64 {
        Str::from("")
    } else {
        prelude::take_text(
            (all.len() as u64)
                .saturating_sub(front)
                .saturating_sub(all.iter().copied().rev().take_while(|&code| text_is_blank(code)).count() as u64),
            &prelude::drop_text(front, text),
        )
    }
}

/// The text on one line and without extra spaces, for lines that are said aloud.
pub fn text_one_line(text: &str) -> Str {
    let spaced = prelude::join(
        prelude::chars(text).into_iter().map(|c| if text_is_blank(prelude::code(&c)) { Str::from(" ") } else { c }),
        "",
    );
    prelude::join(prelude::split(&spaced, " ").into_iter().filter(|word| !word.is_empty()), " ")
}
