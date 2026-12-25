//! The types and operations of the core that Rust doesn't have. They're written by hand and not proved.
//! `lake exe operations` checks them against the results from Lean, with unusual arguments.

use std::borrow::Borrow;
use std::fmt;
use std::ops::Deref;
use std::sync::Arc;

/// A text that never changes. Cloning it only counts a reference.
#[derive(Clone, PartialEq, Eq, PartialOrd, Ord, Hash)]
pub struct Str(Arc<str>);

impl Default for Str {
    fn default() -> Self {
        Str::from("")
    }
}
impl Deref for Str {
    type Target = str;
    fn deref(&self) -> &str {
        &self.0
    }
}
impl Borrow<str> for Str {
    fn borrow(&self) -> &str {
        self
    }
}
impl AsRef<str> for Str {
    fn as_ref(&self) -> &str {
        self
    }
}
impl From<&str> for Str {
    fn from(text: &str) -> Self {
        Str(text.into())
    }
}
impl From<String> for Str {
    fn from(text: String) -> Self {
        Str(text.into())
    }
}
impl fmt::Display for Str {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(self)
    }
}
impl fmt::Debug for Str {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        fmt::Debug::fmt(&**self, f)
    }
}
impl PartialEq<str> for Str {
    fn eq(&self, other: &str) -> bool {
        **self == *other
    }
}
impl PartialEq<Str> for str {
    fn eq(&self, other: &Str) -> bool {
        *self == **other
    }
}

/// A list that never changes. Cloning it only counts a reference.
#[derive(PartialEq, Eq)]
pub struct List<T>(Arc<[T]>);

impl<T> List<T> {
    pub fn new() -> Self {
        List(Arc::from([]))
    }
}
impl<T> Default for List<T> {
    fn default() -> Self {
        List::new()
    }
}
impl<T> Clone for List<T> {
    fn clone(&self) -> Self {
        List(self.0.clone())
    }
}
impl<T> Deref for List<T> {
    type Target = [T];
    fn deref(&self) -> &[T] {
        &self.0
    }
}
impl<T: PartialEq> PartialEq<[T]> for List<T> {
    fn eq(&self, other: &[T]) -> bool {
        **self == *other
    }
}
impl<T: PartialEq> PartialEq<List<T>> for [T] {
    fn eq(&self, other: &List<T>) -> bool {
        *self == **other
    }
}
impl<T: fmt::Debug> fmt::Debug for List<T> {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        fmt::Debug::fmt(&**self, f)
    }
}
impl<T: Clone> From<&[T]> for List<T> {
    fn from(items: &[T]) -> Self {
        List(items.into())
    }
}
impl<T, const N: usize> From<[T; N]> for List<T> {
    fn from(items: [T; N]) -> Self {
        List(items.into())
    }
}
impl<T> From<Vec<T>> for List<T> {
    fn from(items: Vec<T>) -> Self {
        List(items.into())
    }
}
impl<T> FromIterator<T> for List<T> {
    fn from_iter<I: IntoIterator<Item = T>>(items: I) -> Self {
        List(items.into_iter().collect())
    }
}
impl<'a, T> IntoIterator for &'a List<T> {
    type Item = &'a T;
    type IntoIter = std::slice::Iter<'a, T>;
    fn into_iter(self) -> Self::IntoIter {
        self.iter()
    }
}
impl<T: Clone> IntoIterator for List<T> {
    type Item = T;
    type IntoIter = Items<T>;
    fn into_iter(self) -> Items<T> {
        Items { list: self, at: 0 }
    }
}

/// Goes through a list that nobody needs any more.
pub struct Items<T> {
    list: List<T>,
    at: usize,
}
impl<T: Clone> Iterator for Items<T> {
    type Item = T;
    fn next(&mut self) -> Option<T> {
        let item = self.list.get(self.at)?.clone();
        self.at += 1;
        Some(item)
    }
    fn size_hint(&self) -> (usize, Option<usize>) {
        let left = self.list.len() - self.at;
        (left, Some(left))
    }
}

/// Divides natural numbers. It rounds down, and dividing by zero gives zero.
pub fn div(a: u64, b: u64) -> u64 {
    a.checked_div(b).unwrap_or(0)
}

/// The remainder of `div`. With zero as the divisor, it's the number itself.
pub fn modulo(a: u64, b: u64) -> u64 {
    a.checked_rem(b).unwrap_or(a)
}

/// Whether `part` occurs in a text. An empty part never does.
pub fn has(text: &str, part: &str) -> bool {
    !part.is_empty() && text.contains(part)
}

/// Splits a text at every `mark`. With an empty mark, the text isn't split.
pub fn split(text: &str, mark: &str) -> List<Str> {
    if mark.is_empty() { List::from([Str::from(text)]) } else { text.split(mark).map(Str::from).collect() }
}

pub fn join(parts: impl Iterator<Item = impl AsRef<str>>, mark: &str) -> Str {
    let mut out = String::new();
    for (i, part) in parts.enumerate() {
        if i > 0 {
            out.push_str(mark);
        }
        out.push_str(part.as_ref());
    }
    Str::from(out)
}

/// Only these four characters count as spaces.
pub fn trim(text: &str) -> Str {
    Str::from(text.trim_matches([' ', '\t', '\n', '\r']))
}

/// Each code point as a text of its own.
pub fn chars(text: &str) -> List<Str> {
    let mut buffer = [0; 4];
    text.chars().map(|c| Str::from(&*c.encode_utf8(&mut buffer))).collect()
}

/// The number of the first code point, or 0 for an empty text.
pub fn code(text: &str) -> u64 {
    text.chars().next().map_or(0, u64::from)
}

/// The code point with this number. If there's none, as for halves of surrogate pairs, it's U+0000.
pub fn of_code(code: u64) -> Str {
    let c = u32::try_from(code).ok().and_then(char::from_u32).unwrap_or('\0');
    Str::from(&*c.encode_utf8(&mut [0; 4]))
}

/// How many code points a text has.
pub fn length(text: &str) -> u64 {
    text.chars().count() as u64
}

/// Where the code point number `n` starts, or the length of the text if it has fewer.
fn place(n: u64, text: &str) -> usize {
    text.char_indices().nth(count(n)).map_or(text.len(), |(at, _)| at)
}

/// The first `n` code points.
pub fn take_text(n: u64, text: &str) -> Str {
    Str::from(&text[..place(n, text)])
}

/// What comes after the first `n` code points.
pub fn drop_text(n: u64, text: &str) -> Str {
    Str::from(&text[place(n, text)..])
}

/// Cuts a text before and after each code point that is in `marks`.
pub fn pieces(text: &str, marks: &str) -> List<Str> {
    let mut out = Vec::new();
    for piece in text.split_inclusive(|c: char| marks.contains(c)) {
        // Only the last code point of a piece can be a mark.
        let end =
            piece.char_indices().next_back().filter(|(_, c)| marks.contains(*c)).map_or(piece.len(), |(at, _)| at);
        out.extend([&piece[..end], &piece[end..]].into_iter().filter(|part| !part.is_empty()).map(Str::from));
    }
    List::from(out)
}

/// Cuts a JSON text into texts with their quotes, the marks `{}[]:,`, and whatever is between them.
pub fn tokens(json: &str) -> List<Str> {
    let is_mark = |c: u8| b"{}[]:,".contains(&c);
    let bytes = json.as_bytes();
    let mut out = Vec::new();
    let mut from = 0;
    while from < bytes.len() {
        let mut at = from + 1;
        if bytes[from] == b'"' {
            // It ends behind the next quote, or in front of a control character.
            while at < bytes.len() && bytes[at] != b'"' && bytes[at] >= 32 {
                at += if bytes[at] == b'\\' && bytes.get(at + 1).is_some_and(|c| *c >= 32) { 2 } else { 1 };
            }
            if bytes.get(at) == Some(&b'"') {
                at += 1;
            }
        } else if !is_mark(bytes[from]) {
            while at < bytes.len() && bytes[at] != b'"' && !is_mark(bytes[at]) {
                at += 1;
            }
        }
        out.push(Str::from(&json[from..at]));
        from = at;
    }
    List::from(out)
}

/// The text as a JSON string with its quotes.
pub fn quote(text: &str) -> Str {
    let mut out = String::with_capacity(text.len() + 2);
    out.push('"');
    for c in text.chars() {
        match c {
            '"' => out.push_str("\\\""),
            '\\' => out.push_str("\\\\"),
            '\n' => out.push_str("\\n"),
            '\r' => out.push_str("\\r"),
            '\t' => out.push_str("\\t"),
            '\u{8}' => out.push_str("\\b"),
            '\u{c}' => out.push_str("\\f"),
            c if c < ' ' => out.push_str(&format!("\\u{:04x}", c as u32)),
            c => out.push(c),
        }
    }
    out.push('"');
    Str::from(out)
}

/// The number of the character at a place of an ASCII text, or 0 behind the end.
pub fn byte_at(table: &str, i: u64) -> u64 {
    table.as_bytes().get(count(i)).copied().map_or(0, u64::from)
}

/// The texts in the order of their code points.
pub fn sorted(texts: &[Str]) -> List<Str> {
    let mut out = texts.to_vec();
    out.sort_unstable();
    List::from(out)
}

/// The items at the same places of two lists, up to the end of the shorter one.
pub fn zip<A: Clone, B: Clone>(a: &[A], b: &[B]) -> List<(A, B)> {
    a.iter().cloned().zip(b.iter().cloned()).collect()
}

/// How many items that is. A computer with 32 bits can't have a list with more than `usize::MAX`.
pub fn count(n: u64) -> usize {
    usize::try_from(n).unwrap_or(usize::MAX)
}

/// `List::contains` for texts, without a `Str` for the one to look for.
pub fn includes(list: &[Str], text: &str) -> bool {
    list.iter().any(|item| **item == *text)
}
