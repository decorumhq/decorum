// Generated from core/ by `lake exe render`. Don't edit it.

//! # JSON
//!
//! Agents, notes from the model, and values of the application are JSON. It's read and written here, so that every language gets the same
//! values and the same messages for mistakes.
//!
//! Objects keep the order of the author. Numbers keep all their digits. A name that occurs twice in an object is kept twice, and
//! `Json.get` finds the last one, as in JavaScript. What can't be read is an error, and nothing is left out.

use super::*;
use crate::prelude::{self};
use crate::prelude::{List, Str};

/// A JSON value.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum Json {
    Null,
    Bool {
        value: bool,
    },
    /// The number as JavaScript writes it. See `Numeral`.
    Num {
        text: Str,
    },
    Str {
        text: Str,
    },
    List {
        items: List<Json>,
    },
    Obj {
        fields: List<(Str, Json)>,
    },
}

/// The JSON text, without spaces, as `JSON.stringify` writes it.
pub fn json_text(json: &Json) -> Str {
    match json {
        Json::Null => Str::from("null"),
        Json::Bool { value } => {
            if *value {
                Str::from("true")
            } else {
                Str::from("false")
            }
        }
        Json::Num { text } => text.clone(),
        Json::Str { text } => prelude::quote(text),
        Json::List { items } => Str::from(format!("[{}]", prelude::join(items.iter().map(json_text), ","))),
        Json::Obj { fields } => Str::from(format!(
            "{{{}}}",
            prelude::join(
                fields.iter().map(|field| Str::from(format!("{}:{}", prelude::quote(&field.0), json_text(&field.1)))),
                ","
            )
        )),
    }
}

/// A JSON text that is the same for every order of the fields, for hashes and to compare values.
pub fn json_sorted(json: &Json) -> Str {
    match json {
        Json::List { items } => Str::from(format!("[{}]", prelude::join(items.iter().map(json_sorted), ","))),
        Json::Obj { fields } => Str::from(format!(
            "{{{}}}",
            prelude::join(
                prelude::sorted(
                    &fields
                        .iter()
                        .map(|field| Str::from(format!("{}:{}", prelude::quote(&field.0), json_sorted(&field.1))))
                        .collect::<List<_>>()
                )
                .into_iter(),
                ","
            )
        )),
        _ => json_text(json),
    }
}

/// Whether two values are the same. The order of the fields makes no difference.
pub fn json_same(a: &Json, b: &Json) -> bool {
    json_sorted(a) == json_sorted(b)
}

/// The fields of an object, or none for anything else.
pub fn json_fields(json: &Json) -> List<(Str, Json)> {
    match json {
        Json::Obj { fields } => fields.clone(),
        _ => List::new(),
    }
}

/// The field with this name. If there are several, it's the last one.
pub fn json_get(json: &Json, name: &str) -> Option<Json> {
    json_fields(json).iter().rev().find(|&field| field.0 == *name).map(|field| field.1.clone())
}

/// The items of a list, or none for anything else.
pub fn json_items(json: &Json) -> List<Json> {
    match json {
        Json::List { items } => items.clone(),
        _ => List::new(),
    }
}

/// Whether it's a list.
pub fn json_is_list(json: &Json) -> bool {
    matches!(json, Json::List { .. })
}

/// Whether it's an object.
pub fn json_is_object(json: &Json) -> bool {
    matches!(json, Json::Obj { .. })
}

/// The text, or `None` for anything else.
pub fn json_as_text(json: &Json) -> Option<Str> {
    match json {
        Json::Str { text } => Some(text.clone()),
        _ => None,
    }
}

/// `true` or `false`, or `None` for anything else.
pub fn json_as_bool(json: &Json) -> Option<bool> {
    match json {
        Json::Bool { value } => Some(*value),
        _ => None,
    }
}

/// A number in ten-thousandths, rounded, or `None` if it isn't a number or too large to be compared exactly.
pub fn json_fixed(json: &Json) -> Option<i64> {
    match json {
        Json::Num { text } => numeral_read(text).and_then(|n| numeral_fixed(&n)),
        _ => None,
    }
}

/// A whole number, or `None` for anything else.
pub fn json_as_int(json: &Json) -> Option<i64> {
    match json {
        Json::Num { text } => {
            let digits = if prelude::take_text(1, text) == *"-" { prelude::drop_text(1, text) } else { text.clone() };
            if only_digits(&digits) && prelude::length(&digits) <= 16 && digits_of(&digits) <= LARGEST {
                Some(if digits == *text { digits_of(&digits) as i64 } else { -(digits_of(&digits) as i64) })
            } else {
                None
            }
        }
        _ => None,
    }
}

/// A number from a JSON text the way it's kept in `Json::Num`. The adapters read some JSON by themselves, and use this for the numbers there.
pub fn json_number(written: &str) -> Str {
    numeral_read(written).map(|n| numeral_text(&n)).unwrap_or_else(|| Str::from(written))
}

/// A whole number as JSON.
pub fn json_of_int(value: i64) -> Json {
    Json::Num { text: Str::from(value.to_string()) }
}

/// A name that occurs twice in the same object, here or further inside.
pub fn json_twice(json: &Json) -> Option<Str> {
    match json {
        Json::List { items } => items.iter().filter_map(json_twice).next(),
        Json::Obj { fields } => {
            let names = prelude::sorted(&fields.iter().map(|field| field.0.clone()).collect::<List<_>>());
            let found = names.iter().fold((None, None), |x, name| {
                let (before, found) = x;
                (Some(name.clone()), if before.as_deref() == Some(&*name) { Some(name.clone()) } else { found })
            });
            found.1.as_ref().cloned().or_else(|| fields.iter().filter_map(|field| json_twice(&field.1)).next())
        }
        _ => None,
    }
}

/// What was read, or why the text isn't JSON.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum JsonReading {
    Value { json: Json },
    Wrong { why: Str },
}

/// How deep lists and objects can be inside each other. The stack of some languages is small.
const JSON_DEEPEST: u64 = 100;

/// How many code points a text can have.
const JSON_LONGEST: u64 = 10000000;

/// What has to come next.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash)]
pub enum JsonExpects {
    Value,
    ValueOrEnd,
    Name,
    NameOrEnd,
    Colon,
    CommaOrEnd,
    /// Behind the end only spaces can come.
    Nothing,
}

/// A list or an object that is still open. The items of a list have an empty name. They're collected in blocks, like the pieces of a
/// `TextGrowing`.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct JsonFrame {
    pub is_list: bool,
    pub full: List<List<List<(Str, Json)>>>,
    pub blocks: List<List<(Str, Json)>>,
    pub recent: List<(Str, Json)>,
    /// The name of the field that comes next.
    pub name: Str,
}

impl JsonFrame {
    /// The other fields get the defaults of the core.
    pub fn new(is_list: bool) -> Self {
        JsonFrame { is_list, full: List::new(), blocks: List::new(), recent: List::new(), name: Str::from("") }
    }
}

pub fn json_frame_add(f: JsonFrame, json: &Json) -> JsonFrame {
    if (f.recent.len() as u64) < 64 {
        JsonFrame { recent: f.recent.iter().cloned().chain([(f.name.clone(), json.clone())]).collect::<List<_>>(), ..f }
    } else if (f.blocks.len() as u64) < 64 {
        JsonFrame {
            blocks: f.blocks.iter().cloned().chain([f.recent.clone()]).collect::<List<_>>(),
            recent: List::from([(f.name.clone(), json.clone())]),
            ..f
        }
    } else {
        JsonFrame {
            full: f.full.iter().cloned().chain([f.blocks.clone()]).collect::<List<_>>(),
            blocks: List::from([f.recent.clone()]),
            recent: List::from([(f.name.clone(), json.clone())]),
            ..f
        }
    }
}

pub fn json_frame_fields(f: &JsonFrame) -> List<(Str, Json)> {
    f.full
        .iter()
        .flat_map(|blocks| blocks.clone())
        .chain(f.blocks.iter().cloned())
        .flatten()
        .chain(f.recent.iter().cloned())
        .collect::<List<_>>()
}

/// A JSON text that is read token by token.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct JsonReader {
    pub expects: JsonExpects,
    /// The lists and objects around this place, the innermost first.
    pub frames: List<JsonFrame>,
    pub result: Json,
    /// The first mistake.
    pub wrong: Str,
}

impl Default for JsonReader {
    fn default() -> Self {
        JsonReader { expects: JsonExpects::Value, frames: List::new(), result: Json::Null, wrong: Str::from("") }
    }
}

fn json_reader_stop(r: JsonReader, why: &str) -> JsonReader {
    JsonReader { wrong: Str::from(why), ..r }
}

/// Takes a value that is complete.
fn json_reader_take(r: JsonReader, json: &Json) -> JsonReader {
    match &*r.frames {
        [] => JsonReader { expects: JsonExpects::Nothing, result: json.clone(), ..r },
        [frame, outer @ ..] => JsonReader {
            expects: JsonExpects::CommaOrEnd,
            frames: [json_frame_add(frame.clone(), json)].into_iter().chain(outer.iter().cloned()).collect::<List<_>>(),
            ..r
        },
    }
}

/// Whether a value can come next.
fn json_reader_wants(r: &JsonReader) -> bool {
    r.expects == JsonExpects::Value || r.expects == JsonExpects::ValueOrEnd
}

/// Opens a list or an object.
fn json_reader_enter(r: JsonReader, is_list: bool) -> JsonReader {
    if JSON_DEEPEST <= r.frames.len() as u64 {
        json_reader_stop(
            r,
            &Str::from(format!("it has more than {} lists and objects inside each other", JSON_DEEPEST)),
        )
    } else {
        JsonReader {
            expects: if is_list { JsonExpects::ValueOrEnd } else { JsonExpects::NameOrEnd },
            frames: [JsonFrame {
                is_list,
                full: List::new(),
                blocks: List::new(),
                recent: List::new(),
                name: Str::from(""),
            }]
            .into_iter()
            .chain(r.frames.iter().cloned())
            .collect::<List<_>>(),
            ..r
        }
    }
}

/// The value that a word stands for.
fn json_word(text: &str) -> Option<Json> {
    if *text == *"true" {
        Some(Json::Bool { value: true })
    } else if *text == *"false" {
        Some(Json::Bool { value: false })
    } else if *text == *"null" {
        Some(Json::Null)
    } else {
        numeral_read(text).map(|n| Json::Num { text: numeral_text(&n) })
    }
}

/// A token in an error message, with its first 40 code points.
fn json_shown(token: &str) -> Str {
    prelude::quote(&prelude::take_text(40, token))
}

fn json_misplaced(token: &str) -> Str {
    Str::from(format!("there's a {} where it can't be", json_shown(token)))
}

/// The number that four hexadecimal digits stand for, or `None`.
fn json_hex(digits: &str) -> Option<u64> {
    if prelude::length(digits) != 4 {
        None
    } else {
        text_codes(digits).into_iter().fold(Some(0), |n, c| {
            n.and_then(|n2| {
                if is_digit(c) {
                    Some(n2 * 16 + c.saturating_sub(48))
                } else if 65 <= c && c <= 70 {
                    Some(n2 * 16 + c.saturating_sub(55))
                } else if 97 <= c && c <= 102 {
                    Some(n2 * 16 + c.saturating_sub(87))
                } else {
                    None
                }
            })
        })
    }
}

/// A text with backslashes that is read piece by piece.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct JsonSpelled {
    pub text: TextGrowing,
    /// Whether the last piece was a backslash that belongs to the next one.
    pub open: bool,
    /// The first half of a character that is written as two, such as `\ud83d\ude00`. 0 if there's none.
    pub half: u64,
    pub wrong: Str,
}

impl Default for JsonSpelled {
    fn default() -> Self {
        JsonSpelled {
            text: TextGrowing { full: List::new(), blocks: List::new(), recent: List::new() },
            open: false,
            half: 0,
            wrong: Str::from(""),
        }
    }
}

/// Adds what a piece stands for. Half a character on its own becomes U+FFFD.
fn json_spelled_write(s: JsonSpelled, piece: &str) -> JsonSpelled {
    JsonSpelled {
        text: text_growing_add(
            s.text.clone(),
            &(if s.half == 0 { Str::from(piece) } else { Str::from(format!("�{piece}")) }),
        ),
        open: false,
        half: 0,
        ..s
    }
}

/// Reads the piece behind a backslash. Only its start belongs to the backslash.
fn json_spelled_escape(s: JsonSpelled, piece: &str) -> JsonSpelled {
    let simple = |c: &str| json_spelled_write(s.clone(), &Str::from(format!("{c}{}", prelude::drop_text(1, piece))));
    let value = prelude::take_text(1, piece);
    match &*value {
        "\"" => simple("\""),
        "\\" => simple("\\"),
        "/" => simple("/"),
        "n" => simple("\n"),
        "r" => simple(&prelude::of_code(13)),
        "t" => simple(&prelude::of_code(9)),
        "b" => simple(&prelude::of_code(8)),
        "f" => simple(&prelude::of_code(12)),
        "u" => {
            let rest = prelude::drop_text(5, piece);
            match json_hex(&prelude::take_text(4, &prelude::drop_text(1, piece))) {
                None => JsonSpelled {
                    wrong: Str::from(
                        "a \\u in a text needs four hexadecimal digits behind \
it",
                    ),
                    ..s
                },
                Some(n) => {
                    if 55296 <= n && n < 56320 {
                        let s = if s.half == 0 { s } else { json_spelled_write(s, "") };
                        if rest.is_empty() {
                            JsonSpelled { open: false, half: n, ..s }
                        } else {
                            json_spelled_write(s, &Str::from(format!("�{rest}")))
                        }
                    } else if 56320 <= n && n < 57344 {
                        if s.half == 0 {
                            json_spelled_write(s, &Str::from(format!("�{rest}")))
                        } else {
                            json_spelled_write(
                                JsonSpelled { half: 0, ..s.clone() },
                                &Str::from(format!(
                                    "{}{rest}",
                                    prelude::of_code(
                                        65536 + s.half.saturating_sub(55296) * 1024 + n.saturating_sub(56320)
                                    )
                                )),
                            )
                        }
                    } else {
                        json_spelled_write(s, &Str::from(format!("{}{rest}", prelude::of_code(n))))
                    }
                }
            }
        }
        _ => JsonSpelled {
            wrong: Str::from(format!("a text has a backslash before {}, which has no meaning", json_shown(&value))),
            ..s
        },
    }
}

/// Reads the next piece.
fn json_spelled_next(s: JsonSpelled, piece: &str) -> JsonSpelled {
    if !s.wrong.is_empty() {
        s
    } else if s.open {
        json_spelled_escape(s, piece)
    } else if *piece == *"\\" {
        JsonSpelled { open: true, ..s }
    } else {
        json_spelled_write(s, piece)
    }
}

/// What a token that starts with a quote stands for, and what's wrong with it. One of them is empty.
fn json_spelled(token: &str) -> (Str, Str) {
    let size = prelude::length(token);
    let inner = prelude::take_text(size.saturating_sub(2), &prelude::drop_text(1, token));
    let open = "a text doesn't end, or it has a line break or another \
control character in it. Write that like \\n";
    if size < 2 || prelude::drop_text(size.saturating_sub(1), token) != *"\"" {
        (Str::from(""), Str::from(open))
    } else if !prelude::has(&inner, "\\") {
        (inner, Str::from(""))
    } else {
        let s = prelude::pieces(&inner, "\\").into_iter().fold(
            JsonSpelled {
                text: TextGrowing { full: List::new(), blocks: List::new(), recent: List::new() },
                open: false,
                half: 0,
                wrong: Str::from(""),
            },
            |s, piece| json_spelled_next(s, &piece),
        );
        if !s.wrong.is_empty() {
            (Str::from(""), s.wrong)
        } else if s.open {
            (Str::from(""), Str::from(open))
        } else {
            (text_growing_text(&(if s.half == 0 { s } else { json_spelled_write(s, "") }).text), Str::from(""))
        }
    }
}

/// Takes a text that is complete, which can be the name of a field.
fn json_reader_spell(r: JsonReader, text: &str) -> JsonReader {
    if json_reader_wants(&r) {
        json_reader_take(r, &Json::Str { text: Str::from(text) })
    } else {
        match &*r.frames {
            [frame, outer @ ..] => {
                if r.expects == JsonExpects::Name || r.expects == JsonExpects::NameOrEnd {
                    JsonReader {
                        expects: JsonExpects::Colon,
                        frames: [JsonFrame { name: Str::from(text), ..frame.clone() }]
                            .into_iter()
                            .chain(outer.iter().cloned())
                            .collect::<List<_>>(),
                        ..r
                    }
                } else {
                    json_reader_stop(r, "there's a text where it can't be")
                }
            }
            [] => json_reader_stop(r, "there's a text where it can't be"),
        }
    }
}

/// The end of the innermost list or object. `before` is what else could have come.
fn json_reader_leave(r: JsonReader, is_list: bool, before: JsonExpects, token: &str) -> JsonReader {
    match &*r.frames {
        [frame, outer @ ..] => {
            if frame.is_list == is_list && (r.expects == before || r.expects == JsonExpects::CommaOrEnd) {
                json_reader_take(
                    JsonReader { frames: List::from(outer), ..r.clone() },
                    &(if is_list {
                        Json::List {
                            items: json_frame_fields(frame).into_iter().map(|field| field.1).collect::<List<_>>(),
                        }
                    } else {
                        Json::Obj { fields: json_frame_fields(frame) }
                    }),
                )
            } else {
                json_reader_stop(r, &json_misplaced(token))
            }
        }
        [] => json_reader_stop(r, &json_misplaced(token)),
    }
}

/// Takes a value that `token` stands for, if one can come here.
fn json_reader_value(r: JsonReader, json: &Json, token: &str) -> JsonReader {
    if json_reader_wants(&r) { json_reader_take(r, json) } else { json_reader_stop(r, &json_misplaced(token)) }
}

/// Reads the next token.
fn json_reader_next(r: JsonReader, token: &str) -> JsonReader {
    if !r.wrong.is_empty() {
        r
    } else {
        match token {
            ":" => {
                if r.expects == JsonExpects::Colon {
                    JsonReader { expects: JsonExpects::Value, ..r }
                } else {
                    json_reader_stop(r, &json_misplaced(token))
                }
            }
            "," => {
                if r.expects == JsonExpects::CommaOrEnd {
                    JsonReader {
                        expects: if r.frames.first().is_some_and(|f| f.is_list) {
                            JsonExpects::Value
                        } else {
                            JsonExpects::Name
                        },
                        ..r
                    }
                } else {
                    json_reader_stop(r, &json_misplaced(token))
                }
            }
            "{" => {
                if json_reader_wants(&r) {
                    json_reader_enter(r, false)
                } else {
                    json_reader_stop(r, &json_misplaced(token))
                }
            }
            "}" => json_reader_leave(r, false, JsonExpects::NameOrEnd, token),
            "[" => {
                if json_reader_wants(&r) {
                    json_reader_enter(r, true)
                } else {
                    json_reader_stop(r, &json_misplaced(token))
                }
            }
            "]" => json_reader_leave(r, true, JsonExpects::ValueOrEnd, token),
            _ => {
                if prelude::take_text(1, token) == *"\"" {
                    let (text, wrong) = json_spelled(token);
                    if wrong.is_empty() { json_reader_spell(r, &text) } else { json_reader_stop(r, &wrong) }
                } else {
                    match json_word(token) {
                        Some(json) => json_reader_value(r, &json, token),
                        None => {
                            let trimmed = prelude::trim(token);
                            if trimmed.is_empty() {
                                r
                            } else {
                                match json_word(&trimmed) {
                                    Some(json) => json_reader_value(r, &json, &trimmed),
                                    None => {
                                        let first = prelude::code(&trimmed);
                                        json_reader_stop(
                                            r,
                                            &Str::from(format!(
                                                "{}{}",
                                                json_shown(&trimmed),
                                                (if is_digit(first) || first == 45 {
                                                    Str::from(
                                                        " isn't written like a number in JSON, or it's too large \
or too small",
                                                    )
                                                } else {
                                                    Str::from(" isn't a value. Texts and names need double quotes")
                                                })
                                            )),
                                        )
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}

/// Where the first mistake is, for a text that has one: `line 3, character 14`.
fn json_place(text: &str) -> Str {
    let (_, (before, bad)) = prelude::tokens(text).into_iter().fold(
        (
            JsonReader { expects: JsonExpects::Value, frames: List::new(), result: Json::Null, wrong: Str::from("") },
            (0, Str::from("")),
        ),
        |x, token| {
            let (r, (before, last)) = x;
            if r.wrong.is_empty() {
                (json_reader_next(r, &token), (before + prelude::length(&last), token))
            } else {
                (r, (before, last))
            }
        },
    );
    let spaces = prelude::chars(&bad).into_iter().take_while(|c| prelude::trim(c).is_empty()).count() as u64;
    let lines = prelude::split(&prelude::take_text(before + spaces, text), "\n");
    Str::from(format!(
        "line {}, character {}",
        (lines.len() as u64),
        (prelude::length(&lines.last().cloned().unwrap_or_default()) + 1)
    ))
}

/// Reads a JSON text.
pub fn json_read(text: &str) -> JsonReading {
    if JSON_LONGEST < prelude::length(text) {
        JsonReading::Wrong { why: Str::from(format!("it has more than {} characters", JSON_LONGEST)) }
    } else {
        let r = prelude::tokens(text).into_iter().fold(
            JsonReader { expects: JsonExpects::Value, frames: List::new(), result: Json::Null, wrong: Str::from("") },
            |r, token| json_reader_next(r, &token),
        );
        if !r.wrong.is_empty() {
            JsonReading::Wrong { why: Str::from(format!("{} ({})", r.wrong, json_place(text))) }
        } else if r.expects == JsonExpects::Nothing {
            JsonReading::Value { json: r.result }
        } else {
            JsonReading::Wrong { why: Str::from("it ends too early") }
        }
    }
}
