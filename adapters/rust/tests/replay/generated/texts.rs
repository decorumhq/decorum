// Generated from core/ by `lake exe render`. Don't edit it.

//! # Answers calls of the functions about texts, JSON and values
//!
//! `answer` takes a call as JSON, such as `["plain", "Hello!"]`, and returns the result as JSON. It's printed for every language next to its tests,
//! so each of them has to give the same answers.

use decorum::core::*;
use decorum::prelude::{self};
use decorum::prelude::{List, Str};

fn texts_texts(items: &[Str]) -> Json {
    Json::List { items: items.iter().map(|text| Json::Str { text: text.clone() }).collect::<List<_>>() }
}

fn texts_maybe(json: &Option<Json>) -> Json {
    json.as_ref().cloned().unwrap_or(Json::Null)
}

fn texts_text(json: &Option<Json>) -> Str {
    json.as_ref().and_then(json_as_text).unwrap_or_default()
}

fn texts_kind_in(json: &Json) -> Kind {
    kind_of_json(json).unwrap_or_else(|| Kind::Custom { hint: Str::from("not a kind") })
}

fn texts_read_json(read: &Read) -> Json {
    match read {
        Read::Value { data, text } => Json::Obj {
            fields: List::from([
                (Str::from("value"), {
                    match json_read(data) {
                        JsonReading::Value { json: value2 } => value2,
                        JsonReading::Wrong { why } => Json::Str { text: why },
                    }
                }),
                (Str::from("text"), Json::Str { text: text.clone() }),
            ]),
        },
        Read::Problem { why } => {
            Json::Obj { fields: List::from([(Str::from("problem"), Json::Str { text: why.clone() })]) }
        }
        Read::Unfit => Json::Null,
        Read::Outside => Json::Str { text: Str::from("outside") },
    }
}

fn texts_slot(slot: &TextSlot) -> Json {
    match slot {
        TextSlot::Words { text } => Json::Str { text: text.clone() },
        TextSlot::Value { name } => Json::List { items: List::from([Json::Str { text: name.clone() }]) },
    }
}

/// The sentences after each piece of a stream, and what is left at the end.
fn texts_stream(pieces: &[Str]) -> Json {
    let all = pieces.iter().fold(
        (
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
            },
            JsonFrame {
                is_list: true,
                full: List::new(),
                blocks: List::new(),
                recent: List::new(),
                name: Str::from(""),
            },
        ),
        |all, piece| {
            let next = text_stream_push(&all.0, piece);
            (next.0.clone(), json_frame_add(all.1, &texts_texts(&next.1)))
        },
    );
    Json::List {
        items: json_frame_fields(&json_frame_add(all.1.clone(), &texts_texts(&text_stream_finish(&all.0))))
            .into_iter()
            .map(|field| field.1)
            .collect::<List<_>>(),
    }
}

/// What reading a JSON text with `n` characters gives, for the largest numbers that are allowed. Such a text is too long for a recording.
fn texts_long(n: u64) -> Json {
    let more = prelude::chars("1234567").into_iter().fold(Str::from("é"), |all, _| {
        prelude::join(
            [
                all.clone(),
                all.clone(),
                all.clone(),
                all.clone(),
                all.clone(),
                all.clone(),
                all.clone(),
                all.clone(),
                all.clone(),
                all.clone(),
            ]
            .into_iter(),
            "",
        )
    });
    match json_read(&prelude::quote(&prelude::take_text(n.saturating_sub(2), &more))) {
        JsonReading::Value { json } => json_of_int(prelude::length(&texts_text(&Some(json.clone()))) as i64),
        JsonReading::Wrong { why } => Json::Str { text: why },
    }
}

/// A number that changes with each character.
fn texts_sum(text: &str) -> u64 {
    text_codes(text).into_iter().fold(0, |n, c| prelude::modulo(n * 31 + c, 1000003))
}

/// `lake exe render` refuses to go on if one is missing. A wrong character in a table only matters for a few texts, and no other test
/// would get to all of them.
fn texts_tables() -> List<Str> {
    List::from([
        Str::from(TEXT_WORD_BLOCKS),
        Str::from(TEXT_WORD_KINDS),
        Str::from(TEXT_BREAK_BLOCKS),
        Str::from(TEXT_BREAK_KINDS),
        Str::from(TEXT_DECOMPOSED_TABLE),
        Str::from(TEXT_DECOMPOSED_PARTS),
        Str::from(TEXT_PAIRED_TABLE),
        Str::from(TEXT_PAIRED_PARTS),
        Str::from(TEXT_SMALL_TABLE),
        Str::from(TEXT_ORDER_TABLE),
        Str::from(LOCALE_LOCALE_TABLE),
        Str::from(LOCALE_WEEKDAY_TABLE),
        Str::from(LOCALE_MONTH_TABLE),
        Str::from(LOCALE_PATTERN_TABLE),
        Str::from(LOCALE_ALIAS_TABLE),
        Str::from(LOCALE_NAME_TABLE),
        Str::from(LOCALE_PLACE_TABLE),
    ])
}

fn texts_call(f: &str, args: &[Json]) -> Json {
    let arg = |i: u64| args.get(prelude::count(i)).cloned().unwrap_or(Json::Null);
    let str = |i: u64| texts_text(&args.get(prelude::count(i)).cloned());
    match f {
        "normal" => Json::Str { text: text_normal(&str(0)) },
        "plain" => Json::Str { text: text_plain(&str(0)) },
        "lower" => Json::Str { text: text_lower(&str(0)) },
        "strip" => Json::Str { text: text_strip(&str(0)) },
        "oneLine" => Json::Str { text: text_one_line(&str(0)) },
        "spacedOnce" => Json::Str { text: text_spaced_once(&str(0)) },
        "reading" => Json::Str {
            text: if prelude::includes(&[Str::from("yes"), Str::from("no")], &text_one_word(&str(0))) {
                text_one_word(&str(0))
            } else {
                Str::from("other")
            },
        },
        "found" => Json::Bool {
            value: prelude::has(
                &Str::from(format!(" {} ", text_plain(&str(0)))),
                &Str::from(format!(" {} ", text_plain(&str(1)))),
            ),
        },
        "characters" => texts_texts(&text_characters(&str(0))),
        "upTo" => Json::Str { text: text_up_to(&str(0), &str(1)) },
        "stream" => {
            texts_stream(&json_items(&arg(0)).into_iter().filter_map(|json| json_as_text(&json)).collect::<List<_>>())
        }
        "slots" => {
            Json::List { items: text_slots(&str(0)).into_iter().map(|slot| texts_slot(&slot)).collect::<List<_>>() }
        }
        "isName" => Json::Bool { value: text_is_name(&str(0)) },
        "either" => Json::Str {
            text: text_either(
                &json_items(&arg(0)).into_iter().filter_map(|json| json_as_text(&json)).collect::<List<_>>(),
            ),
        },
        "read" => match json_read(&str(0)) {
            JsonReading::Value { json } => Json::List {
                items: List::from([Json::Str { text: json_text(&json) }, Json::Str { text: json_sorted(&json) }]),
            },
            JsonReading::Wrong { why } => Json::Str { text: why },
        },
        "long" => texts_long(digits_of(&json_text(&arg(0)))),
        "tables" => Json::List {
            items: texts_tables().into_iter().map(|table| json_of_int(texts_sum(&table) as i64)).collect::<List<_>>(),
        },
        "same" => Json::Bool { value: json_same(&arg(0), &arg(1)) },
        "fits" => Json::Bool { value: json_fits(&arg(0), &Some(arg(1))) },
        "fixed" => texts_maybe(&json_fixed(&arg(0)).map(json_of_int)),
        "types" => Json::List {
            items: List::from([
                Json::Bool { value: json_is_list(&arg(0)) },
                Json::Bool { value: json_is_object(&arg(0)) },
                texts_maybe(&json_as_bool(&arg(0)).map(|value| Json::Bool { value })),
                texts_maybe(&json_as_int(&arg(0)).map(json_of_int)),
            ]),
        },
        "fields" => {
            let value = json_read(&str(0));
            let json = match value {
                JsonReading::Value { json } => json,
                JsonReading::Wrong { .. } => Json::Null,
            };
            Json::List {
                items: List::from([
                    texts_texts(&json_fields(&json).into_iter().map(|field| field.0).collect::<List<_>>()),
                    texts_maybe(&json_get(&json, &str(1))),
                    texts_maybe(&json_twice(&json).map(|text| Json::Str { text })),
                ]),
            }
        }
        "number" => Json::Str { text: json_number(&str(0)) },
        "phrase" => texts_maybe(&phrase_of_json(&arg(0)).map(|phrase| Json::List {
            items: List::from([phrase_json(&phrase), Json::Str { text: phrase_text_in(&phrase, &str(1)) }]),
        })),
        "hint" => Json::Str { text: kind_hint(&texts_kind_in(&arg(0))) },
        "kind" => kind_json(&texts_kind_in(&arg(0))),
        "form" => Json::Str { text: kind_form(&texts_kind_in(&arg(0))) },
        "accepts" => Json::Bool { value: kind_accepts(&texts_kind_in(&arg(0)), &arg(1)) },
        "locale" => texts_maybe(&kind_locale(&texts_kind_in(&arg(0))).map(|text| Json::Str { text })),
        "fault" => texts_maybe(&kind_fault(&texts_kind_in(&arg(0))).map(|text| Json::Str { text })),
        "value" => texts_read_json(&kind_read(&texts_kind_in(&arg(0)), &str(1), &str(2), &str(3))),
        "answer" => texts_read_json(&read_of_answer(&arg(0))),
        "languageName" => Json::Str { text: language_name(&str(0)) },
        "among" => texts_maybe(
            &among(
                &json_items(&arg(0)).into_iter().filter_map(|json| json_as_text(&json)).collect::<List<_>>(),
                &str(1),
            )
            .map(|text| Json::Str { text }),
        ),
        "tag" => texts_maybe(&locale_usual(&str(0)).map(|text| Json::Str { text })),
        "isKnown" => Json::Bool { value: locale_is_known(&str(0)) },
        "parts" => {
            let l = locale_of(&str(0));
            texts_maybe(&moment_read(&str(1)).map(|m| Json::List {
                items: List::from([
                    Json::Str { text: locale_day_text(&l, m.day.clone()) },
                    Json::Str { text: locale_time_text(&l, m.minute.unwrap_or_default()) },
                    Json::Str { text: day_short(&m.day) },
                ]),
            }))
        }
        "moments" => {
            let l = locale_of(&str(0));
            texts_texts(
                &json_items(&arg(1))
                    .into_iter()
                    .map(|moment| {
                        moment_read(&texts_text(&Some(moment.clone())))
                            .map(|m| locale_moment_text(&l, &m))
                            .unwrap_or_default()
                    })
                    .collect::<List<_>>(),
            )
        }
        "moment" => {
            Json::Str { text: moment_read(&str(0)).map(|m| moment_text(&m)).unwrap_or_else(|| moment_fault(&str(0))) }
        }
        "at" => Json::Str {
            text: moment_text(&moment_at(digits_of(&json_text(&arg(0))), json_as_int(&arg(1)).unwrap_or_default())),
        },
        "coming" => texts_maybe(&day_read(&str(0)).map(|day| Json::Str { text: coming_days(&day) })),
        _ => Json::Str { text: Str::from(format!("there's no function {f}")) },
    }
}

/// Calls a function with a text of many lines: a start, and any two of the characters in the last argument, one for each rule. The answer would
/// be too long for a recording, so this is a number that depends on all of it.
fn texts_neighbours(args: &[Json]) -> Str {
    let str = |i: u64| texts_text(&args.get(prelude::count(i)).cloned());
    let roles = prelude::chars(&str(2));
    let lines = Json::Str {
        text: prelude::join(
            roles
                .iter()
                .flat_map(|a| roles.iter().map(|b| Str::from(format!("{}{a}{b}", str(1)))).collect::<List<_>>()),
            "\n",
        ),
    };
    Str::from(
        texts_sum(&json_text(&texts_call(
            &str(0),
            &[if str(0) == *"stream" { Json::List { items: List::from([lines]) } } else { lines }],
        )))
        .to_string(),
    )
}

/// Answers a line.
pub fn texts_answer(line: &str) -> Str {
    match json_read(line) {
        JsonReading::Value { json: Json::List { items: it1_json_items } }
            if matches!(&*it1_json_items, [Json::Str { .. }, ..]) =>
        {
            let [Json::Str { text: f }, args @ ..] = &*it1_json_items else { unreachable!() };
            if *f == *"neighbours" { texts_neighbours(args) } else { json_text(&texts_call(f, args)) }
        }
        JsonReading::Value { .. } => Str::from(
            "a line has to be a list that starts with the name of \
a function",
        ),
        JsonReading::Wrong { why } => why,
    }
}
