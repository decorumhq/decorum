//! Reads JSON strictly: a field that's missing, unknown, or has the wrong type is an error that says where it is.
//! The types of the core implement `Wire` in the generated code. The rules are in conformance/README.steps.md.

use crate::prelude::{List, Str};
use std::collections::HashMap;
use std::fmt;
use std::sync::Arc;

/// JSON that's been taken apart, before anybody looks at it. Objects keep the order of their fields. The core has a type `Json` of its own.
#[derive(Clone, Debug, PartialEq)]
pub enum Parsed {
    Null,
    Bool(bool),
    /// As it was written.
    Number(String),
    Text(String),
    List(Vec<Parsed>),
    Object(Vec<(String, Parsed)>),
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Error(pub String);

impl fmt::Display for Error {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(&self.0)
    }
}
impl std::error::Error for Error {}

/// A type that can be read from JSON and written as JSON.
pub trait Wire: Sized {
    fn read(at: &Place) -> Result<Self, Error>;
    fn write(&self, to: &mut Writer);
}

/// Reads a value from a JSON text. Errors call the whole value by this name.
pub fn from_text<T: Wire>(text: &str, name: &str) -> Result<T, Error> {
    T::read(&Place::new(&Parsed::parse(text)?, name))
}

/// Writes a value as a JSON text.
pub fn to_text<T: Wire>(value: &T) -> String {
    let mut to = Writer::default();
    value.write(&mut to);
    to.text
}

enum Step<'a> {
    Name(&'a str),
    Item(usize),
}

/// A JSON value, and where it was.
pub struct Place<'a> {
    pub value: &'a Parsed,
    step: Step<'a>,
    above: Option<&'a Place<'a>>,
}

impl<'a> Place<'a> {
    pub fn new(value: &'a Parsed, name: &'a str) -> Self {
        Place { value, step: Step::Name(name), above: None }
    }

    fn path(&self) -> String {
        match (self.above, &self.step) {
            (None, Step::Name(name)) => name.to_string(),
            (Some(above), Step::Name(name)) => format!("{}.{name}", above.path()),
            (above, Step::Item(i)) => format!("{}[{i}]", above.map(Place::path).unwrap_or_default()),
        }
    }

    fn fail<T>(&self, why: &str) -> Result<T, Error> {
        Err(Error(format!("{}: {why}", self.path())))
    }

    /// Allows no other fields than these.
    pub fn only(&self, names: &[&str]) -> Result<(), Error> {
        let Parsed::Object(fields) = self.value else { return self.fail("expected an object") };
        match fields.iter().find(|(name, _)| !names.contains(&name.as_str())) {
            Some((name, _)) => self.fail(&format!("there is no field \"{name}\"")),
            None => Ok(()),
        }
    }

    /// Reads one of these texts, and returns what it stands for.
    pub fn one_of<T: Copy>(&self, all: &[(&str, T)]) -> Result<T, Error> {
        let found = match self.value {
            Parsed::Text(text) => all.iter().find(|(name, _)| name == text),
            _ => None,
        };
        match found {
            Some((_, value)) => Ok(*value),
            None => {
                let names: Vec<_> = all.iter().map(|(name, _)| format!("\"{name}\"")).collect();
                self.fail(&format!("expected {}", names.join(" or ")))
            }
        }
    }

    /// Reads the kind of a union, which is one of these.
    pub fn kind<'k>(&self, names: &[&'k str]) -> Result<&'k str, Error> {
        let all: Vec<_> = names.iter().map(|name| (*name, *name)).collect();
        self.at("kind", |at| at.one_of(&all))
    }

    fn at<T>(&self, name: &str, read: impl FnOnce(&Place) -> Result<T, Error>) -> Result<T, Error> {
        if !matches!(self.value, Parsed::Object(_)) {
            return self.fail("expected an object");
        }
        match self.value.get(name) {
            Some(value) => read(&Place { value, step: Step::Name(name), above: Some(self) }),
            None => self.fail(&format!("the field \"{name}\" is missing")),
        }
    }

    /// Reads a field that has to be there.
    pub fn field<T: Wire>(&self, name: &str) -> Result<T, Error> {
        self.at(name, T::read)
    }

    /// Reads a field that has a default.
    pub fn maybe<T: Wire>(&self, name: &str) -> Result<Option<T>, Error> {
        if self.value.get(name).is_some() { self.field(name).map(Some) } else { Ok(None) }
    }

    pub fn field_or_default<T: Wire + Default>(&self, name: &str) -> Result<T, Error> {
        Ok(self.maybe(name)?.unwrap_or_default())
    }

    /// Reads all fields of an object. If there are two with one name, the last one counts.
    pub fn fields<T: Wire>(&self) -> Result<List<(Str, T)>, Error> {
        let Parsed::Object(fields) = self.value else { return self.fail("expected an object") };
        let last: HashMap<&String, usize> = fields.iter().enumerate().map(|(i, (name, _))| (name, i)).collect();
        let mut out = vec![];
        for (i, (name, value)) in fields.iter().enumerate() {
            if last[name] == i {
                out.push((
                    Str::from(name.as_str()),
                    T::read(&Place { value, step: Step::Name(name), above: Some(self) })?,
                ));
            }
        }
        Ok(out.into())
    }

    /// Reads an item of a list.
    pub fn item<T: Wire>(&self, i: usize) -> Result<T, Error> {
        match self.value {
            Parsed::List(items) if i < items.len() => {
                T::read(&Place { value: &items[i], step: Step::Item(i), above: Some(self) })
            }
            _ => self.fail(&format!("the item {i} is missing")),
        }
    }

    fn whole(&self, least: i64) -> Result<i64, Error> {
        if let Parsed::Number(text) = self.value {
            // "1.0" and "1e3" are whole numbers as well.
            let whole = |n: f64| (n.fract() == 0.0 && n.abs() <= MOST as f64).then_some(n as i64);
            let n = text.parse().ok().or_else(|| text.parse().ok().and_then(whole));
            if let Some(n) = n.filter(|n| (least..=MOST).contains(n)) {
                return Ok(n);
            }
        }
        self.fail(&format!("expected a whole number from {least} to {MOST}"))
    }
}

/// The largest whole number that every language has exactly.
const MOST: i64 = (1 << 53) - 1;

/// Builds a JSON text.
#[derive(Default)]
pub struct Writer {
    text: String,
    /// Whether something has to be separated from what comes next.
    comma: bool,
}

impl Writer {
    fn raw(&mut self, text: &str) {
        if self.comma {
            self.text.push(',');
        }
        self.text.push_str(text);
        self.comma = true;
    }

    fn start(&mut self, mark: &str) {
        self.raw(mark);
        self.comma = false;
    }

    fn end(&mut self, mark: &str) {
        self.comma = false;
        self.raw(mark);
    }

    /// Starts an object. `close` ends it.
    pub fn open(&mut self) {
        self.start("{");
    }

    pub fn close(&mut self) {
        self.end("}");
    }

    pub fn null(&mut self) {
        self.raw("null");
    }

    /// Writes a number that's already a text.
    pub fn number(&mut self, text: &str) {
        self.raw(text);
    }

    pub fn text(&mut self, text: &str) {
        self.start("\"");
        for c in text.chars() {
            match c {
                '"' => self.text.push_str("\\\""),
                '\\' => self.text.push_str("\\\\"),
                '\n' => self.text.push_str("\\n"),
                c if c < ' ' => self.text.push_str(&format!("\\u{:04x}", c as u32)),
                c => self.text.push(c),
            }
        }
        self.end("\"");
    }

    pub fn field(&mut self, name: &str, value: &impl Wire) {
        self.text(name);
        self.text.push(':');
        self.comma = false;
        value.write(self);
    }

    pub fn kind(&mut self, name: &str) {
        self.field("kind", &Str::from(name));
    }

    pub fn object(&mut self, fields: &[(Str, impl Wire)]) {
        self.open();
        for (name, value) in fields {
            self.field(name, value);
        }
        self.close();
    }
}

impl Wire for bool {
    fn read(at: &Place) -> Result<Self, Error> {
        if let Parsed::Bool(value) = at.value { Ok(*value) } else { at.fail("expected true or false") }
    }
    fn write(&self, to: &mut Writer) {
        to.raw(if *self { "true" } else { "false" });
    }
}
impl Wire for i64 {
    fn read(at: &Place) -> Result<Self, Error> {
        at.whole(-MOST)
    }
    fn write(&self, to: &mut Writer) {
        to.raw(&self.to_string());
    }
}
impl Wire for u64 {
    fn read(at: &Place) -> Result<Self, Error> {
        at.whole(0).map(i64::unsigned_abs)
    }
    fn write(&self, to: &mut Writer) {
        to.raw(&self.to_string());
    }
}
impl Wire for Str {
    fn read(at: &Place) -> Result<Self, Error> {
        if let Parsed::Text(text) = at.value { Ok(Str::from(text.as_str())) } else { at.fail("expected a text") }
    }
    fn write(&self, to: &mut Writer) {
        to.text(self);
    }
}
impl<T: Wire> Wire for Option<T> {
    fn read(at: &Place) -> Result<Self, Error> {
        if *at.value == Parsed::Null { Ok(None) } else { T::read(at).map(Some) }
    }
    fn write(&self, to: &mut Writer) {
        match self {
            Some(value) => value.write(to),
            None => to.null(),
        }
    }
}
impl<T: Wire> Wire for List<T> {
    fn read(at: &Place) -> Result<Self, Error> {
        let Parsed::List(items) = at.value else { return at.fail("expected a list") };
        (0..items.len()).map(|i| at.item(i)).collect()
    }
    fn write(&self, to: &mut Writer) {
        to.start("[");
        self.iter().for_each(|item| item.write(to));
        to.end("]");
    }
}
impl<A: Wire, B: Wire> Wire for (A, B) {
    fn read(at: &Place) -> Result<Self, Error> {
        match at.value {
            Parsed::List(items) if items.len() == 2 => Ok((at.item(0)?, at.item(1)?)),
            _ => at.fail("expected a list with two items"),
        }
    }
    fn write(&self, to: &mut Writer) {
        to.start("[");
        self.0.write(to);
        self.1.write(to);
        to.end("]");
    }
}
impl<T: Wire> Wire for Arc<T> {
    fn read(at: &Place) -> Result<Self, Error> {
        T::read(at).map(Arc::new)
    }
    fn write(&self, to: &mut Writer) {
        T::write(self, to);
    }
}

impl fmt::Display for Parsed {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        fn write(value: &Parsed, to: &mut Writer) {
            match value {
                Parsed::Null => to.null(),
                Parsed::Bool(value) => value.write(to),
                Parsed::Number(text) => to.number(text),
                Parsed::Text(text) => to.text(text),
                Parsed::List(items) => {
                    to.start("[");
                    items.iter().for_each(|item| write(item, to));
                    to.end("]");
                }
                Parsed::Object(fields) => {
                    to.open();
                    for (name, value) in fields {
                        to.text(name);
                        to.text.push(':');
                        to.comma = false;
                        write(value, to);
                    }
                    to.close();
                }
            }
        }
        let mut to = Writer::default();
        write(self, &mut to);
        f.write_str(&to.text)
    }
}

impl Parsed {
    /// Reads one JSON value. Halves of surrogate pairs become U+FFFD.
    pub fn parse(text: &str) -> Result<Parsed, Error> {
        let mut parser = Parser { text, at: 0 };
        let value = parser.value(0)?;
        parser.space();
        if parser.at == text.len() { Ok(value) } else { parser.fail("there's something after the JSON value") }
    }

    /// A field of an object. If there are two with this name, the last one counts.
    pub fn get(&self, name: &str) -> Option<&Parsed> {
        let Parsed::Object(fields) = self else { return None };
        fields.iter().rev().find(|(other, _)| other == name).map(|(_, value)| value)
    }
}

/// How many lists and objects can be inside of each other, so that nobody can use up the stack.
const DEEPEST: usize = 128;

struct Parser<'a> {
    text: &'a str,
    at: usize,
}

impl Parser<'_> {
    fn fail<T>(&self, why: &str) -> Result<T, Error> {
        Err(Error(format!("{why}, at byte {}", self.at)))
    }

    fn peek(&self) -> Option<u8> {
        self.text.as_bytes().get(self.at).copied()
    }

    fn space(&mut self) {
        while matches!(self.peek(), Some(b' ' | b'\n' | b'\r' | b'\t')) {
            self.at += 1;
        }
    }

    fn eat(&mut self, mark: u8) -> bool {
        self.space();
        let is_there = self.peek() == Some(mark);
        self.at += usize::from(is_there);
        is_there
    }

    fn word(&mut self, word: &str, value: Parsed) -> Result<Parsed, Error> {
        if !self.text[self.at..].starts_with(word) {
            return self.fail("this isn't JSON");
        }
        self.at += word.len();
        Ok(value)
    }

    fn value(&mut self, deep: usize) -> Result<Parsed, Error> {
        if deep > DEEPEST {
            return self.fail("there are too many lists and objects inside of each other");
        }
        self.space();
        match self.peek() {
            Some(b'n') => self.word("null", Parsed::Null),
            Some(b't') => self.word("true", Parsed::Bool(true)),
            Some(b'f') => self.word("false", Parsed::Bool(false)),
            Some(b'"') => self.string().map(Parsed::Text),
            Some(b'[') => {
                let mut items = vec![];
                self.items(b']', |parser| {
                    items.push(parser.value(deep + 1)?);
                    Ok(())
                })?;
                Ok(Parsed::List(items))
            }
            Some(b'{') => {
                let mut fields = vec![];
                self.items(b'}', |parser| {
                    parser.space();
                    if parser.peek() != Some(b'"') {
                        return parser.fail("a field needs a name");
                    }
                    let name = parser.string()?;
                    if !parser.eat(b':') {
                        return parser.fail("expected a colon");
                    }
                    fields.push((name, parser.value(deep + 1)?));
                    Ok(())
                })?;
                Ok(Parsed::Object(fields))
            }
            _ => self.number(),
        }
    }

    /// What's between brackets, with commas.
    fn items(&mut self, end: u8, mut item: impl FnMut(&mut Self) -> Result<(), Error>) -> Result<(), Error> {
        self.at += 1;
        if self.eat(end) {
            return Ok(());
        }
        loop {
            item(self)?;
            if self.eat(end) {
                return Ok(());
            }
            if !self.eat(b',') {
                return self.fail("expected a comma");
            }
        }
    }

    fn digits(&mut self) -> usize {
        let start = self.at;
        while matches!(self.peek(), Some(b'0'..=b'9')) {
            self.at += 1;
        }
        self.at - start
    }

    fn number(&mut self) -> Result<Parsed, Error> {
        let start = self.at;
        self.at += usize::from(self.peek() == Some(b'-'));
        let zero = self.peek() == Some(b'0');
        let digits = self.digits();
        let mut fits = digits > 0 && !(zero && digits > 1);
        if self.peek() == Some(b'.') {
            self.at += 1;
            fits &= self.digits() > 0;
        }
        if matches!(self.peek(), Some(b'e' | b'E')) {
            self.at += 1;
            self.at += usize::from(matches!(self.peek(), Some(b'+' | b'-')));
            fits &= self.digits() > 0;
        }
        if fits { Ok(Parsed::Number(self.text[start..self.at].to_string())) } else { self.fail("this isn't JSON") }
    }

    fn hex(&mut self) -> Result<u32, Error> {
        let digits = self.text.get(self.at..self.at + 4).filter(|text| text.bytes().all(|b| b.is_ascii_hexdigit()));
        let Some(n) = digits.and_then(|text| u32::from_str_radix(text, 16).ok()) else {
            return self.fail("expected four digits");
        };
        self.at += 4;
        Ok(n)
    }

    fn string(&mut self) -> Result<String, Error> {
        self.at += 1;
        let mut out = String::new();
        loop {
            let start = self.at;
            while !matches!(self.peek(), None | Some(b'"' | b'\\' | 0..=31)) {
                self.at += 1;
            }
            out.push_str(&self.text[start..self.at]);
            let mark = self.peek();
            self.at += 1;
            match mark {
                Some(b'"') => return Ok(out),
                Some(b'\\') => out.push(self.escaped()?),
                _ => return self.fail("this text has no end"),
            }
        }
    }

    fn escaped(&mut self) -> Result<char, Error> {
        let mark = self.peek();
        self.at += 1;
        Ok(match mark {
            Some(b'"') => '"',
            Some(b'\\') => '\\',
            Some(b'/') => '/',
            Some(b'b') => '\u{8}',
            Some(b'f') => '\u{c}',
            Some(b'n') => '\n',
            Some(b'r') => '\r',
            Some(b't') => '\t',
            Some(b'u') => {
                let mut n = self.hex()?;
                if (0xd800..0xdc00).contains(&n) && self.text[self.at..].starts_with("\\u") {
                    let back = self.at;
                    self.at += 2;
                    let low = self.hex()?;
                    if (0xdc00..0xe000).contains(&low) {
                        n = 0x10000 + ((n - 0xd800) << 10) + (low - 0xdc00);
                    } else {
                        self.at = back;
                    }
                }
                char::from_u32(n).unwrap_or('\u{fffd}')
            }
            _ => return self.fail("unknown escape"),
        })
    }
}
