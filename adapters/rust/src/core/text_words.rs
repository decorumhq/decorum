// Generated from core/ by `lake exe render`. Don't edit it.

//! # The words of a text, to find quotes in it
//!
//! The rules are those of Unicode (UAX 29), without dictionaries. In Chinese and Japanese, every character is a word, and in Thai, Lao, Khmer and
//! Burmese every letter with its marks. A dictionary would divide the same words differently, depending on what's around them, and then some
//! quotes wouldn't be found. Unicode keeps Katakana together, but then nobody could quote チーズバーガー from チーズバーガーセット.
//!
//! Numbers are the exception, because "fifty" isn't a quote from "two hundred and fifty": the characters of 二百五十 are one word, and so are
//! those of ยี่สิบห้า.

use super::*;
use crate::prelude::{self};
use crate::prelude::{List, Str};
use std::sync::LazyLock;

const TEXT_A_LETTER: u64 = 1;

const TEXT_HEBREW: u64 = 2;

const TEXT_DIGIT: u64 = 3;

const TEXT_CONNECTOR: u64 = 5;

const TEXT_MID_LETTER: u64 = 6;

const TEXT_MID_NUMBER: u64 = 7;

const TEXT_MID_BOTH: u64 = 8;

const TEXT_APOSTROPHE: u64 = 9;

const TEXT_QUOTES: u64 = 10;

/// Marks and invisible characters. They belong to what comes before them.
const TEXT_ATTACHED: u64 = 11;

const TEXT_HANGUL: u64 = 13;

/// Chinese digits like 五, and the signs for tens like 十.
const TEXT_HAN_DIGIT: u64 = 14;

const TEXT_HAN_TEN: u64 = 15;

/// 期 as in 星期五, before the number of a weekday.
const TEXT_BEFORE_WEEKDAY: u64 = 16;

/// 点 and 号, behind the number in a time or a date.
const TEXT_AFTER_CLOCK: u64 = 17;

/// The letters of Thai, Lao, Khmer and Burmese.
const TEXT_SOUTHEAST: u64 = 18;

/// The signs for larger units, such as 百 and 万.
const TEXT_HAN_HUNDRED: u64 = 19;

/// Not in the table: a Chinese digit behind `text_before_weekday`.
const TEXT_WEEKDAY: u64 = 20;

fn text_is_western(k: u64) -> bool {
    k == TEXT_A_LETTER || k == TEXT_HEBREW
}

fn text_is_han(k: u64) -> bool {
    k == TEXT_HAN_DIGIT || k == TEXT_HAN_TEN || k == TEXT_HAN_HUNDRED
}

fn text_is_spoken(k: u64) -> bool {
    1 <= k && k <= 3 || 12 <= k
}

/// Whether two neighbours are in the same word.
fn text_joins(a: u64, b: u64) -> bool {
    if b == TEXT_CONNECTOR {
        a == TEXT_DIGIT || a == TEXT_CONNECTOR || text_is_western(a)
    } else if text_is_western(a) {
        text_is_western(b) || b == TEXT_DIGIT
    } else if a == TEXT_DIGIT {
        text_is_western(b) || b == TEXT_DIGIT || b == TEXT_HAN_TEN || b == TEXT_HAN_HUNDRED
    } else if a == TEXT_CONNECTOR {
        text_is_western(b) || b == TEXT_DIGIT
    } else if a == TEXT_HAN_HUNDRED {
        text_is_han(b) || b == TEXT_DIGIT
    } else {
        text_is_han(a) && text_is_han(b) || a == TEXT_HANGUL && b == TEXT_HANGUL
    }
}

/// Whether `mid` may stand inside a word behind `a`, like the point in "3.5" and the apostrophe in "don't". It depends on what comes
/// next.
fn text_may_hold(a: u64, mid: u64) -> bool {
    text_is_western(a) && (mid == TEXT_MID_LETTER || mid == TEXT_MID_BOTH || mid == TEXT_APOSTROPHE)
        || a == TEXT_HEBREW && mid == TEXT_QUOTES
        || a == TEXT_DIGIT && (mid == TEXT_MID_NUMBER || mid == TEXT_MID_BOTH || mid == TEXT_APOSTROPHE)
        || a == TEXT_WEEKDAY && (mid == TEXT_HAN_TEN || mid == TEXT_HAN_HUNDRED)
}

/// Whether the word goes on with `b` behind `mid`.
fn text_resolves(a: u64, mid: u64, b: u64) -> bool {
    if a == TEXT_DIGIT {
        b == TEXT_DIGIT
    } else if mid == TEXT_QUOTES {
        b == TEXT_HEBREW
    } else {
        text_is_western(b)
    }
}

/// A text that is being divided into words.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct TextWords {
    /// The words so far, each with a space in front.
    pub done: TextGrowing,
    /// Whether the last word can go on.
    pub inside: bool,
    /// What only belongs to a word if the right thing follows.
    pub held: TextGrowing,
    pub mid: u64,
    pub last: u64,
    /// Whether there are letters whose numbers have to be found with `text_join_numbers`.
    pub southeast: bool,
}

impl Default for TextWords {
    fn default() -> Self {
        TextWords {
            done: TextGrowing { full: List::new(), blocks: List::new(), recent: List::new() },
            inside: false,
            held: TextGrowing { full: List::new(), blocks: List::new(), recent: List::new() },
            mid: 0,
            last: 0,
            southeast: false,
        }
    }
}

/// Starts again with a character that doesn't belong to what comes before it.
fn text_words_start(w: &TextWords, k: u64, c: &str) -> TextWords {
    TextWords {
        done: if text_is_spoken(k) {
            text_growing_add(w.done.clone(), &Str::from(format!(" {c}")))
        } else {
            w.done.clone()
        },
        inside: text_is_spoken(k),
        held: if k == TEXT_CONNECTOR {
            text_growing_add(TextGrowing { full: List::new(), blocks: List::new(), recent: List::new() }, c)
        } else {
            TextGrowing { full: List::new(), blocks: List::new(), recent: List::new() }
        },
        mid: k,
        last: if k == TEXT_HAN_DIGIT && w.last == TEXT_BEFORE_WEEKDAY { TEXT_WEEKDAY } else { k },
        southeast: w.southeast || k == TEXT_SOUTHEAST,
    }
}

/// Adds a character while nothing is held.
fn text_words_go(w: TextWords, k: u64, c: &str) -> TextWords {
    if w.inside && text_joins(w.last, k) {
        TextWords { done: text_growing_add(w.done.clone(), c), last: k, ..w }
    } else if w.inside && text_may_hold(w.last, k) {
        TextWords {
            held: text_growing_add(TextGrowing { full: List::new(), blocks: List::new(), recent: List::new() }, c),
            mid: k,
            ..w
        }
    } else {
        text_words_start(&w, k, c)
    }
}

/// Decides that what is held belongs to the word.
fn text_words_keep(w: TextWords, last: u64) -> TextWords {
    TextWords {
        done: text_growing_add(w.done.clone(), &text_growing_text(&w.held)),
        held: TextGrowing { full: List::new(), blocks: List::new(), recent: List::new() },
        last,
        ..w
    }
}

/// Adds a code point.
fn text_words_add(w: TextWords, code: u64) -> TextWords {
    let k = text_digit_at(TEXT_WORD_ROWS, text_word_class(code));
    let c = if code == 8217 { Str::from("'") } else { text_small_text(code) };
    if k == TEXT_ATTACHED {
        if !text_growing_is_empty(&w.held) {
            TextWords { held: text_growing_add(w.held.clone(), &c), ..w }
        } else if w.inside {
            TextWords { done: text_growing_add(w.done.clone(), &c), ..w }
        } else {
            w
        }
    } else if text_growing_is_empty(&w.held) {
        text_words_go(w, k, &c)
    } else if !w.inside {
        if text_joins(TEXT_CONNECTOR, k) {
            TextWords {
                done: text_growing_add(w.done.clone(), &Str::from(format!(" {}{c}", text_growing_text(&w.held)))),
                inside: true,
                held: TextGrowing { full: List::new(), blocks: List::new(), recent: List::new() },
                last: k,
                ..w
            }
        } else {
            text_words_start(&w, k, &c)
        }
    } else if w.last == TEXT_WEEKDAY {
        if text_is_han(k) {
            TextWords { held: text_growing_add(w.held.clone(), &c), ..w }
        } else if k == TEXT_AFTER_CLOCK {
            text_words_start(
                &TextWords {
                    done: text_growing_add(w.done.clone(), &Str::from(format!(" {}", text_growing_text(&w.held)))),
                    ..w
                },
                k,
                &c,
            )
        } else {
            text_words_go(text_words_keep(w.clone(), w.mid), k, &c)
        }
    } else if text_resolves(w.last, w.mid, k) {
        let src = text_words_keep(w.clone(), k);
        TextWords { done: text_growing_add(text_words_keep(w, k).done, &c), ..src }
    } else if w.last == TEXT_HEBREW && w.mid == TEXT_APOSTROPHE {
        text_words_start(&text_words_keep(w, k), k, &c)
    } else {
        text_words_start(&w, k, &c)
    }
}

/// The words so far, each with a space in front.
fn text_words_text(w: &TextWords) -> Str {
    if w.inside && (w.last == TEXT_HEBREW && w.mid == TEXT_APOSTROPHE || w.last == TEXT_WEEKDAY) {
        text_growing_text(&text_words_keep(w.clone(), 0).done)
    } else {
        text_growing_text(&w.done)
    }
}

/// Words for numbers, as in CLDR's rules for spelling them out, apart from the large ones in Lao, which CLDR has in Thai. In front and behind,
/// they have a digit that says what they join with: 1 is for a digit, 2 for ten, a hundred and so on. Longer words come before their parts.
///
/// In Burmese, the word for two also means year, and 10 years are written like 12. So it has a 3 in front and doesn't join with a ten before it, unless
/// that has the ending for it, a 4.
fn text_number_words() -> Str {
    Str::from(
        "1ศูนย์1 1หนึ่ง1 1สอง1 1สาม1 1สี่1 1ห้า1 1หก1 1เจ็ด1 \
1แปด1 1เก้า1 1เอ็ด1 1ยี่1 2สิบ2 2ร้อย2 2พัน2 2หมื่น2 \
2แสน2 2ล้าน2 1ສູນ1 1ໜຶ່ງ1 1ນຶ່ງ1 1ສອງ1 1ສາມ1 1ສີ່1 \
1ຫ້າ1 1ຫົກ1 1ເຈັດ1 1ແປດ1 1ເກົ້າ1 1ເອັດ1 2ສິບ2 2ຊາວ2 \
2ຮ້ອຍ2 2ພັນ2 2ໝື່ນ2 2ແສນ2 2ລ້ານ2 1សូន្យ1 1ប្រាំមួយ1 \
1ប្រាំពីរ1 1ប្រាំបី1 1ប្រាំបួន1 1មួយ1 1ពីរ1 1បី1 1បួន1 \
1ប្រាំ1 2ដប់2 2ម្ភៃ2 2សាមសិប2 2សែសិប2 2ហាសិប2 2ហុកសិប2 \
2ចិតសិប2 2ប៉ែតសិប2 2កៅសិប2 2រយ2 2ពាន់2 2ម៉ឺន2 2សែន2 \
2លាន2 2កោដិ2 1သုည1 1တစ်1 1သုံး1 1လေး1 1ငါး1 1ခြောက်1 \
1ခုနှစ်1 1ခုနစ်1 1ရှစ်1 1ကိုး1 3နှစ်1 2ဆယ့်4 2ဆယ်2 \
2ရာ့4 2ရာ2 2ထောင့်4 2ထောင်2 2သောင်း2 2သိန်း2 2သန်း2 \
2ကုဋေ2",
    )
}

/// Words with a space in front, but now each with one on both sides, so that a word can be replaced without looking at its neighbours.
fn text_spaced(words: &str) -> Str {
    Str::from(format!("{} ", prelude::drop_text(1, &prelude::join(prelude::split(words, " ").into_iter(), "  "))))
}

/// The signs that take the places of the digits in `text_number_words` while a text is worked on. They're never in a word.
fn text_sign_of(digit: &str) -> Str {
    prelude::of_code(prelude::code(digit).saturating_sub(48))
}

/// How each number is divided into words, and what it's replaced with.
fn text_numbers() -> List<(Str, Str)> {
    static ONCE: LazyLock<List<(Str, Str)>> = LazyLock::new(|| {
        prelude::split(&text_number_words(), " ")
            .into_iter()
            .map(|entry| {
                let word =
                    prelude::take_text(prelude::length(&entry).saturating_sub(2), &prelude::drop_text(1, &entry));
                let word = text_normal(&word);
                (
                    text_spaced(&text_words_text(&text_codes(&word).into_iter().fold(
                        TextWords {
                            done: TextGrowing { full: List::new(), blocks: List::new(), recent: List::new() },
                            inside: false,
                            held: TextGrowing { full: List::new(), blocks: List::new(), recent: List::new() },
                            mid: 0,
                            last: 0,
                            southeast: false,
                        },
                        text_words_add,
                    ))),
                    Str::from(format!(
                        "{}{word}{}",
                        text_sign_of(&prelude::take_text(1, &entry)),
                        text_sign_of(&prelude::drop_text(prelude::length(&entry).saturating_sub(1), &entry))
                    )),
                )
            })
            .collect::<List<_>>()
    });
    ONCE.clone()
}

/// Makes one word out of the words of each number.
fn text_join_numbers(words: &str) -> Str {
    let marked = text_numbers().into_iter().fold(text_spaced(words), |text, x| {
        let (word, sign) = x;
        prelude::join(prelude::split(&text, &word).into_iter(), &sign)
    });
    let joined = [Str::from("12"), Str::from("32"), Str::from("21"), Str::from("22"), Str::from("41"), Str::from("43")]
        .into_iter()
        .fold(marked, |text, pair| {
            prelude::join(
                prelude::split(
                    &text,
                    &Str::from(format!(
                        "{}{}",
                        text_sign_of(&prelude::take_text(1, &pair)),
                        text_sign_of(&prelude::drop_text(1, &pair))
                    )),
                )
                .into_iter(),
                "",
            )
        });
    [Str::from("1"), Str::from("2"), Str::from("3"), Str::from("4")]
        .into_iter()
        .fold(joined, |text, sign| prelude::join(prelude::split(&text, &text_sign_of(&sign)).into_iter(), " "))
}

/// The words of a text in small letters and without punctuation, so that quotes can be found in it. A text without words, such as "👍" or
/// "?", is returned as it is, because it also says something. The result is only empty if the text was.
pub fn text_plain(text: &str) -> Str {
    let normal = text_strip(&text_normal(text));
    let words = text_codes(&normal).into_iter().fold(
        TextWords {
            done: TextGrowing { full: List::new(), blocks: List::new(), recent: List::new() },
            inside: false,
            held: TextGrowing { full: List::new(), blocks: List::new(), recent: List::new() },
            mid: 0,
            last: 0,
            southeast: false,
        },
        text_words_add,
    );
    let found = if words.southeast { text_join_numbers(&text_words_text(&words)) } else { text_words_text(&words) };
    let found = prelude::join(prelude::split(&found, " ").into_iter().filter(|word| !word.is_empty()), " ");
    if found.is_empty() { normal } else { found }
}
