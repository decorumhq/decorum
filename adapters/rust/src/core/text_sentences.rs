// Generated from core/ by `lake exe render`. Don't edit it.

//! # The sentences of a text
//!
//! What the model writes is said sentence by sentence, while the rest is still being written. The rules are those of Unicode (UAX 29).

use super::*;
use crate::prelude::{self};
use crate::prelude::{List, Str};

const TEXT_ATTACHED_MARK: u64 = 4;

const TEXT_SPACE_BETWEEN: u64 = 5;

const TEXT_SMALL_LETTER: u64 = 6;

const TEXT_CAPITAL: u64 = 7;

const TEXT_OTHER_LETTER: u64 = 8;

const TEXT_NUMBER: u64 = 9;

/// A point, which can also belong to an abbreviation.
const TEXT_POINT: u64 = 10;

/// A comma and the like.
const TEXT_GOING_ON: u64 = 11;

/// A question mark and the like.
const TEXT_ENDING: u64 = 12;

/// Quotes and brackets that close.
const TEXT_CLOSING: u64 = 13;

fn text_is_line_break(k: u64) -> bool {
    1 <= k && k <= 3
}

fn text_is_end(k: u64) -> bool {
    k == TEXT_POINT || k == TEXT_ENDING
}

/// Where in a sentence we are.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash)]
pub enum TextPlace {
    Inside,
    /// Behind a mark that can end it, behind the quotes after the mark, and behind the spaces after those.
    Mark,
    Closing,
    Space,
    /// Behind a point and something that isn't a letter. If a small letter comes next, the sentence goes on.
    Unsure,
}

/// A text that is being divided into sentences.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct TextSentences {
    pub done: TextGrowing,
    /// The last sentence, which can go on.
    pub current: TextGrowing,
    pub empty: bool,
    /// What belongs to the next sentence, unless a small letter comes.
    pub tail: TextGrowing,
    pub place: TextPlace,
    /// Whether the last mark was a point.
    pub abbreviated: bool,
    pub before: u64,
    pub last: u64,
}

impl Default for TextSentences {
    fn default() -> Self {
        TextSentences {
            done: TextGrowing { full: List::new(), blocks: List::new(), recent: List::new() },
            current: TextGrowing { full: List::new(), blocks: List::new(), recent: List::new() },
            empty: true,
            tail: TextGrowing { full: List::new(), blocks: List::new(), recent: List::new() },
            place: TextPlace::Inside,
            abbreviated: false,
            before: 0,
            last: 0,
        }
    }
}

/// Adds a character to the last sentence.
fn text_sentences_put(s: TextSentences, k: u64, c: &str) -> TextSentences {
    TextSentences {
        current: text_growing_add(
            if text_growing_is_empty(&s.tail) {
                s.current.clone()
            } else {
                text_growing_add(s.current.clone(), &text_growing_text(&s.tail))
            },
            c,
        ),
        empty: false,
        tail: TextGrowing { full: List::new(), blocks: List::new(), recent: List::new() },
        place: if text_is_end(k) {
            TextPlace::Mark
        } else if s.place == TextPlace::Inside || s.place == TextPlace::Unsure {
            TextPlace::Inside
        } else if k == TEXT_CLOSING {
            TextPlace::Closing
        } else if k == TEXT_SPACE_BETWEEN {
            TextPlace::Space
        } else {
            TextPlace::Inside
        },
        abbreviated: if text_is_end(k) { k == TEXT_POINT } else { s.abbreviated },
        before: s.last,
        last: k,
        ..s
    }
}

/// Ends the last sentence.
fn text_sentences_cut(s: TextSentences) -> TextSentences {
    TextSentences {
        done: if s.empty { s.done.clone() } else { text_growing_add(s.done.clone(), &text_growing_text(&s.current)) },
        current: s.tail.clone(),
        empty: text_growing_is_empty(&s.tail),
        tail: TextGrowing { full: List::new(), blocks: List::new(), recent: List::new() },
        place: TextPlace::Inside,
        ..s
    }
}

/// Whether the sentence goes on behind a mark, the quotes after it, or spaces.
fn text_sentences_continues(s: &TextSentences, k: u64) -> bool {
    s.place == TextPlace::Mark
        && s.abbreviated
        && (k == TEXT_NUMBER || k == TEXT_CAPITAL && (s.before == TEXT_CAPITAL || s.before == TEXT_SMALL_LETTER))
        || k == TEXT_GOING_ON
        || text_is_end(k)
        || k == TEXT_SPACE_BETWEEN
        || text_is_line_break(k)
        || s.place != TextPlace::Space && k == TEXT_CLOSING
        || s.abbreviated && k == TEXT_SMALL_LETTER
}

fn text_sentences_add(s: TextSentences, code: u64) -> TextSentences {
    let k = text_digit_at(TEXT_BREAK_ROWS, text_break_class(code) + 1);
    let c = prelude::of_code(code);
    if s.last == 1 && k == 2 {
        TextSentences { current: text_growing_add(s.current.clone(), &c), last: k, ..s }
    } else {
        let s = if text_is_line_break(s.last) {
            let src = text_sentences_cut(s);
            TextSentences { before: 0, last: 0, ..src }
        } else {
            s
        };
        if k == TEXT_ATTACHED_MARK && !s.empty {
            if text_growing_is_empty(&s.tail) {
                TextSentences { current: text_growing_add(s.current.clone(), &c), ..s }
            } else {
                TextSentences { tail: text_growing_add(s.tail.clone(), &c), ..s }
            }
        } else {
            match s.place {
                TextPlace::Inside => text_sentences_put(s, k, &c),
                TextPlace::Unsure => {
                    if k == TEXT_SMALL_LETTER {
                        text_sentences_put(s, k, &c)
                    } else if k == TEXT_OTHER_LETTER || k == TEXT_CAPITAL || text_is_line_break(k) || text_is_end(k) {
                        text_sentences_put(text_sentences_cut(s), k, &c)
                    } else {
                        TextSentences { tail: text_growing_add(s.tail.clone(), &c), before: s.last, last: k, ..s }
                    }
                }
                _ => {
                    if text_sentences_continues(&s, k) {
                        text_sentences_put(s, k, &c)
                    } else if s.abbreviated && k != TEXT_OTHER_LETTER && k != TEXT_CAPITAL {
                        TextSentences {
                            tail: text_growing_add(
                                TextGrowing { full: List::new(), blocks: List::new(), recent: List::new() },
                                &c,
                            ),
                            place: TextPlace::Unsure,
                            before: s.last,
                            last: k,
                            ..s
                        }
                    } else {
                        text_sentences_put(text_sentences_cut(s), k, &c)
                    }
                }
            }
        }
    }
}

/// Splits a stream of text into sentences, so that each one can be said as soon as it's complete.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct TextStream {
    /// Empty lines before the sentence that is still open.
    pub blank: TextGrowing,
    pub current: TextSentences,
}

impl Default for TextStream {
    fn default() -> Self {
        TextStream {
            blank: TextGrowing { full: List::new(), blocks: List::new(), recent: List::new() },
            current: TextSentences {
                done: TextGrowing { full: List::new(), blocks: List::new(), recent: List::new() },
                current: TextGrowing { full: List::new(), blocks: List::new(), recent: List::new() },
                empty: true,
                tail: TextGrowing { full: List::new(), blocks: List::new(), recent: List::new() },
                place: TextPlace::Inside,
                abbreviated: false,
                before: 0,
                last: 0,
            },
        }
    }
}

/// Adds empty lines to the sentence that follows them.
fn text_whole(blank: &TextGrowing, sentences: &[Str]) -> (TextGrowing, TextGrowing) {
    sentences.iter().fold(
        (blank.clone(), TextGrowing { full: List::new(), blocks: List::new(), recent: List::new() }),
        |x, sentence| {
            let (blank2, out) = x;
            if text_strip(sentence).is_empty() {
                (text_growing_add(blank2, sentence), out)
            } else {
                (
                    TextGrowing { full: List::new(), blocks: List::new(), recent: List::new() },
                    text_growing_add(out, &text_growing_text(&text_growing_add(blank2, sentence))),
                )
            }
        },
    )
}

/// Adds text, and returns the sentences that are certain to be complete now.
pub fn text_stream_push(s: &TextStream, text: &str) -> (TextStream, List<Str>) {
    let current = text_codes(text).into_iter().fold(s.current.clone(), text_sentences_add);
    let current = if text_growing_is_empty(&current.tail) { current } else { text_sentences_cut(current) };
    let (blank, out) = text_whole(&s.blank, &text_growing_pieces(&current.done));
    (
        TextStream {
            blank,
            current: TextSentences {
                done: TextGrowing { full: List::new(), blocks: List::new(), recent: List::new() },
                ..current
            },
        },
        text_growing_pieces(&out),
    )
}

/// What is left at the end of the stream.
pub fn text_stream_finish(s: &TextStream) -> List<Str> {
    let rest = Str::from(format!("{}{}", text_growing_text(&s.blank), text_growing_text(&s.current.current)));
    if text_strip(&rest).is_empty() { List::new() } else { List::from([rest]) }
}
