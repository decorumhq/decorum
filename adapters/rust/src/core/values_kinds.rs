// Generated from core/ by `lake exe render`. Don't edit it.

//! # Kinds: how the model writes a value
//!
//! Each kind has a hint for the model, checks what the model has written, and gives the text that is said for it.

use super::*;
use crate::prelude::{self};
use crate::prelude::{List, Str};

/// The kind of value that a question accepts.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum Kind {
    /// Any text. This is the default.
    Text,
    /// A number, such as `1250.5`.
    Number,
    /// A whole number.
    Integer,
    YesNo,
    /// A yes or no with its own words for both, such as "it is faulty" and "it is not faulty".
    YesNoAs {
        yes: Phrase,
        no: Phrase,
    },
    /// A code with this many digits. The value is a text, because it can start with a zero. It's said digit by digit.
    Digits {
        count: u64,
    },
    /// A calendar day, like `2027-01-14`. With a locale, it's always said the way it's done there.
    Date {
        locale: Option<Str>,
    },
    /// A time of day in 24 hours, like `18:30`.
    Time {
        locale: Option<Str>,
    },
    /// A phone number with its country code. `home` is the country code of most users, like `+1`, for numbers without one.
    Phone {
        home: Option<Str>,
    },
    Email,
    /// One of a few fixed values.
    OneOf {
        values: List<Str>,
    },
    /// A kind whose code runs in the application.
    Custom {
        hint: Str,
    },
}

/// What became of something that the model wrote.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum Read {
    /// `data` is the value as JSON text, and `text` is said for it.
    Value { data: Str, text: Str },
    /// What's wrong, for the model.
    Problem { why: Str },
    /// It doesn't fit, and the model is told the hint again.
    Unfit,
    /// The code of the application has to read it. See `read_of_answer`.
    Outside,
}

fn quoted_value(value: &str, text: &str) -> Read {
    Read::Value { data: prelude::quote(value), text: Str::from(text) }
}

/// `text` as often as `times` says.
fn repeated(text: &str, n: u64) -> Str {
    match n {
        0 => Str::from(""),
        times @ 1.. => {
            let times = times - 1;
            Str::from(format!("{text}{}", repeated(text, times)))
        }
    }
}

/// Tells the model how to write the value.
pub fn kind_hint(kind: &Kind) -> Str {
    match kind {
        Kind::Text => Str::from(""),
        Kind::Number => Str::from("a number in digits"),
        Kind::Integer => Str::from("a whole number in digits"),
        Kind::YesNo | Kind::YesNoAs { .. } => Str::from("true or false"),
        Kind::Digits { count } => Str::from(format!(
            "{count} digits, like {}",
            prelude::take_text(*count, &repeated("1234567890", prelude::div(*count, 10) + 1))
        )),
        Kind::Date { .. } => Str::from("a day as YYYY-MM-DD"),
        Kind::Time { .. } => Str::from("a time as HH:MM in 24 hours"),
        Kind::Phone { home: None } => Str::from(
            "a phone number with its country code, like +13125550100. \
If the country is clear, do not ask them for the code",
        ),
        Kind::Phone { home: Some(home) } => Str::from(format!(
            "a phone number in digits, only those that they have \
given. Without a country code it is one of {home}, \
so do not ask them for that one"
        )),
        Kind::Email => Str::from("an email address"),
        Kind::OneOf { values } => Str::from(format!("one of: {}", prelude::join(values.iter(), ", "))),
        Kind::Custom { hint } => hint.clone(),
    }
}

/// The parts of a number that is written like `-1,250.50`, or `None`.
fn number_parts(written: &str) -> Option<(bool, (List<Str>, Str))> {
    let negative = prelude::take_text(1, written) == *"-";
    match &*prelude::split(&(if negative { prelude::drop_text(1, written) } else { Str::from(written) }), ".") {
        [whole] => Some((negative, (prelude::split(whole, ","), Str::from("0")))),
        [whole, part] => Some((negative, (prelude::split(whole, ","), part.clone()))),
        _ => None,
    }
}

/// Whether the commas are only between thousands.
fn in_thousands(groups: &[Str]) -> bool {
    match groups {
        [first, rest @ ..] => {
            rest.is_empty() || prelude::length(first) <= 3 && rest.iter().all(|group| prelude::length(group) == 3)
        }
        [] => false,
    }
}

/// Reads a number. `1,250.50` is fine, but `1,5` is refused, because the comma could mean two things.
fn read_number(written: &str) -> Read {
    match number_parts(written) {
        None => Read::Unfit,
        Some((negative, (groups, part))) => {
            if !groups.iter().all(|group| only_digits(group)) || !only_digits(&part) {
                Read::Unfit
            } else if !in_thousands(&groups) {
                if groups.len() as u64 == 2 && !prelude::has(written, ".") {
                    Read::Problem {
                        why: Str::from(
                            "the comma could mean two things, so write a point before \
decimals and nothing between thousands",
                        ),
                    }
                } else {
                    Read::Unfit
                }
            } else {
                let n = numeral_of(negative, &prelude::join(groups.iter(), ""), &part, 0, 0);
                if 15 < prelude::length(&n.digits).max(n.up) {
                    Read::Problem {
                        why: Str::from(
                            "it has more than 15 digits, which is too many for a \
number",
                        ),
                    }
                } else {
                    Read::Value { data: numeral_text(&n), text: numeral_text(&n) }
                }
            }
        }
    }
}

/// Reads a whole number.
fn read_integer(written: &str) -> Read {
    let value = read_number(written);
    match value {
        Read::Value { data, text } => {
            if prelude::has(&data, ".") || prelude::has(&data, "e") {
                Read::Problem { why: Str::from("it has to be a whole number, without decimals") }
            } else {
                Read::Value { data, text }
            }
        }
        _ => value,
    }
}

/// Without the spaces and those characters that are only there to make it easier to read.
fn without_marks(written: &str, marks: &str) -> Str {
    prelude::join(
        prelude::chars(written).into_iter().filter(|c| !(prelude::has(marks, c) || text_is_blank(prelude::code(c)))),
        "",
    )
}

/// Reads exactly `count` digits, such as those of a PIN.
fn read_digits(count: u64, written: &str) -> Read {
    let value = without_marks(written, "-");
    if !only_digits(&value) {
        Read::Unfit
    } else if prelude::length(&value) != count {
        Read::Problem { why: Str::from(format!("it has {} digits, not {count}", prelude::length(&value))) }
    } else {
        quoted_value(&value, &prelude::join(prelude::chars(&value).into_iter(), " "))
    }
}

/// Reads `true` or `false`. `yes` and `no` are what's said for them.
fn read_yes_no(yes: &str, no: &str, written: &str) -> Read {
    let word = Str::from(written.to_ascii_lowercase());
    if word == *"true" {
        Read::Value { data: Str::from("true"), text: Str::from(yes) }
    } else if word == *"false" {
        Read::Value { data: Str::from("false"), text: Str::from(no) }
    } else {
        Read::Unfit
    }
}

/// Reads one of `values`. Capital and small letters are the same here.
fn read_one_of(values: &[Str], written: &str) -> Read {
    match values.iter().find(|&value| text_lower(&text_strip(value)) == text_lower(written)).cloned() {
        Some(value) => quoted_value(&value, &value),
        None => Read::Unfit,
    }
}

/// Reads `2027-01-14`, `Thu 2027-01-14` or `Thursday, 2027-01-14`.
fn read_date(l: &Locale, written: &str) -> Read {
    let size = prelude::length(written);
    let name = prelude::take_text(size.saturating_sub(10), written);
    let value = prelude::drop_text(size.saturating_sub(10), written);
    let named = Str::from(name.to_ascii_lowercase());
    let letters =
        prelude::join(prelude::chars(&named).into_iter().take_while(|c| locale_is_ascii_letter(prelude::code(c))), "");
    match day_read(&value) {
        None => Read::Unfit,
        Some(day) => {
            if !(name.is_empty()
                || 3 <= prelude::length(&letters)
                    && prelude::includes(
                        &[Str::from(" "), Str::from(". "), Str::from(", "), Str::from("., ")],
                        &prelude::drop_text(prelude::length(&letters), &named),
                    ))
            {
                Read::Unfit
            } else if !day_exists(&day) {
                Read::Problem { why: Str::from(format!("there is no {value} in the calendar")) }
            } else {
                let right = day_weekday_name(&day);
                match if name.is_empty() {
                    Some(right.clone())
                } else {
                    weekdays().into_iter().find(|w| {
                        prelude::take_text(prelude::length(&letters), &Str::from(w.to_ascii_lowercase())) == letters
                    })
                } {
                    None => Read::Unfit,
                    Some(weekday) => {
                        if weekday == right {
                            quoted_value(&value, &locale_day_text(l, day))
                        } else {
                            Read::Problem { why: Str::from(format!("{value} is a {right}, not a {weekday}")) }
                        }
                    }
                }
            }
        }
    }
}

/// Reads a time of day such as `19:00` or `7:30`.
fn read_time(l: &Locale, written: &str) -> Read {
    let value = if prelude::take_text(1, &prelude::drop_text(1, written)) == *":" {
        Str::from(format!("0{written}"))
    } else {
        Str::from(written)
    };
    match minute_in(&value) {
        None => Read::Unfit,
        Some(minute) => quoted_value(
            &value,
            &prelude::join(
                prelude::chars(&locale_time_text(l, minute))
                    .into_iter()
                    .map(|c| if text_is_blank(prelude::code(&c)) { Str::from(" ") } else { c }),
                "",
            ),
        ),
    }
}

/// The digits without the first one that is only dialed within the country. In Italy, it's a part of the number.
fn without_trunk(home: &str, digits: &str) -> Str {
    let first = prelude::take_text(1, digits);
    if *home == *"+1" {
        if first == *"1" && prelude::length(digits) == 11 { prelude::drop_text(1, digits) } else { Str::from(digits) }
    } else if *home != *"+39" && first == *"0" {
        prelude::drop_text(1, digits)
    } else {
        Str::from(digits)
    }
}

/// `home` is a country code like `+1`, or empty. `quote` has the words of the user that the number was taken from.
fn read_phone(home: &str, written: &str, quote: &str) -> Read {
    let bare = without_marks(written, "().-");
    let given = if prelude::take_text(2, &bare) == *"00" {
        Str::from(format!("+{}", prelude::drop_text(2, &bare)))
    } else {
        bare
    };
    let value = if home.is_empty() || !only_digits(&given) {
        given
    } else {
        Str::from(format!("{home}{}", without_trunk(home, &given)))
    };
    let size = prelude::length(&value);
    let said = without_trunk(
        home,
        &prelude::join(prelude::chars(quote).into_iter().filter(|c| is_digit(prelude::code(c))), ""),
    );
    let ends = prelude::length(&said) <= size
        && prelude::drop_text(size.saturating_sub(prelude::length(&said)), &value) == said;
    let added = if 7 <= prelude::length(&said) && ends {
        size.saturating_sub(1).saturating_sub(prelude::length(&said))
    } else {
        0
    };
    let is_number = prelude::take_text(1, &value) == *"+" && only_digits(&prelude::drop_text(1, &value));
    if (if home.is_empty() { 3 } else { prelude::length(home).saturating_sub(1) }) < added {
        Read::Problem {
            why: Str::from(format!(
                "they have only said {said}, so ask them for the rest, \
like the area code. Add no digit that they have not \
said"
            )),
        }
    } else if !is_number {
        Read::Unfit
    } else if prelude::take_text(2, &value) == *"+1" && size != 12 {
        Read::Problem {
            why: Str::from(format!(
                "it has {} digits, not 10{}",
                size.saturating_sub(2),
                (if size == 9 { Str::from(". The area code is missing, so ask them for it") } else { Str::from("") })
            )),
        }
    } else if size < 9 || 16 < size {
        Read::Problem {
            why: Str::from(format!(
                "it has {} digits, and with its country code a phone \
number has 8 to 15",
                size.saturating_sub(1)
            )),
        }
    } else if prelude::take_text(2, &value) == *"+0" {
        Read::Unfit
    } else {
        let national = prelude::drop_text(2, &value);
        quoted_value(
            &value,
            &(if prelude::take_text(2, &value) == *"+1" {
                Str::from(format!(
                    "{}-{}-{}",
                    prelude::take_text(3, &national),
                    prelude::take_text(3, &prelude::drop_text(3, &national)),
                    prelude::drop_text(6, &national)
                ))
            } else {
                value.clone()
            }),
        )
    }
}

/// One `@` with something in front, and at least two parts with points between them behind it.
fn read_email(written: &str) -> Read {
    match &*prelude::split(written, "@") {
        [name, host] => {
            let parts = prelude::split(host, ".");
            if prelude::length(written) <= 254
                && !name.is_empty()
                && !text_codes(written).into_iter().any(text_is_blank)
                && 1 < parts.len() as u64
                && parts.iter().all(|part| !part.is_empty())
            {
                quoted_value(written, written)
            } else {
                Read::Unfit
            }
        }
        _ => Read::Unfit,
    }
}

/// Turns what the model wrote into a value and the text for it. `language` is the one that the user speaks, or empty if the agent has none. `quote` has the user's
/// words that the model took the value from, as `text_plain` gives them.
pub fn kind_read(kind: &Kind, language: &str, written: &str, quote: &str) -> Read {
    let value = text_strip(written);
    let locale = |own: &Option<Str>| {
        locale_of(
            &own.as_ref()
                .cloned()
                .unwrap_or_else(|| if language.is_empty() { Str::from("en-US") } else { Str::from(language) }),
        )
    };
    match kind {
        Kind::Text => {
            if value.is_empty() {
                Read::Unfit
            } else {
                quoted_value(&value, &value)
            }
        }
        Kind::Number => read_number(&value),
        Kind::Integer => read_integer(&value),
        Kind::YesNo => read_yes_no("yes", "no", &value),
        Kind::YesNoAs { yes, no } => read_yes_no(&phrase_text_in(yes, language), &phrase_text_in(no, language), &value),
        Kind::Digits { count } => read_digits(*count, &value),
        Kind::Date { locale: own } => read_date(&locale(own), &value),
        Kind::Time { locale: own } => read_time(&locale(own), &value),
        Kind::Phone { home } => read_phone(&home.as_ref().cloned().unwrap_or_default(), &value, quote),
        Kind::Email => read_email(&value),
        Kind::OneOf { values } => read_one_of(values, &value),
        Kind::Custom { .. } => Read::Outside,
    }
}

/// What the code of a custom kind has answered: `{ "value": …, "text": "…" }`, `{ "problem": "…" }`, or `null` if it doesn't fit. Anything else counts as `null`.
pub fn read_of_answer(answer: &Json) -> Read {
    let value = json_get(answer, "problem");
    let value2 = json_get(answer, "value");
    let value3 = json_get(answer, "text").and_then(|json| json_as_text(&json));
    match (value, value2, value3) {
        (Some(Json::Str { text: why }), _, _) => Read::Problem { why },
        (_, Some(found), Some(text)) => Read::Value { data: json_text(&found), text },
        (_, _, _) => Read::Unfit,
    }
}

/// What the value of a kind looks like, in a message to the author of an agent.
pub fn kind_form(kind: &Kind) -> Str {
    match kind {
        Kind::Text => Str::from("text"),
        Kind::Number => Str::from("a number"),
        Kind::Integer => Str::from("a whole number"),
        Kind::YesNo | Kind::YesNoAs { .. } => Str::from("true or false"),
        Kind::Date { .. } => Str::from("a day like 2026-12-26"),
        Kind::Time { .. } => Str::from("a time like 18:30"),
        Kind::Phone { .. } => Str::from("a phone number like +13125550100"),
        Kind::Email => Str::from("an email address"),
        Kind::OneOf { values } => text_either(&values.iter().map(|value| prelude::quote(value)).collect::<List<_>>()),
        _ => kind_hint(kind),
    }
}

/// Whether a fact of this kind can have exactly this value. The values of custom kinds aren't checked.
pub fn kind_accepts(kind: &Kind, value: &Json) -> bool {
    match (kind, value) {
        (Kind::Custom { .. }, _)
        | (Kind::YesNo, Json::Bool { .. })
        | (Kind::YesNoAs { .. }, Json::Bool { .. })
        | (Kind::Number, Json::Num { .. }) => true,
        (Kind::Integer, Json::Num { .. }) => json_as_int(value).is_some(),
        (Kind::YesNo, _) | (Kind::YesNoAs { .. }, _) | (Kind::Number, _) | (Kind::Integer, _) => false,
        (Kind::OneOf { values }, Json::Str { text: written }) => prelude::includes(values, written),
        (_, Json::Str { text: written }) => match kind_read(kind, "", written, "") {
            Read::Value { data, .. } => data == json_text(value),
            _ => false,
        },
        (_, _) => false,
    }
}

/// The locale of a date or a time that is always said the same way.
pub fn kind_locale(kind: &Kind) -> Option<Str> {
    match kind {
        Kind::Date { locale } => locale.clone(),
        Kind::Time { locale } => locale.clone(),
        _ => None,
    }
}

/// What's wrong with a kind, or `None`.
pub fn kind_fault(kind: &Kind) -> Option<Str> {
    match kind {
        Kind::Phone { home: Some(home) } => {
            let digits = prelude::drop_text(1, home);
            if prelude::take_text(1, home) == *"+"
                && only_digits(&digits)
                && prelude::length(&digits) <= 3
                && prelude::take_text(1, &digits) != *"0"
            {
                None
            } else {
                Some(Str::from(format!(
                    "a country code looks like \"+1\" or \"+44\", but this one \
is \"{home}\""
                )))
            }
        }
        _ => kind_locale(kind).and_then(|locale| {
            if locale_is_known(&locale) {
                None
            } else {
                Some(Str::from(format!("there's no locale {}. Write it like de-DE", prelude::quote(&locale))))
            }
        }),
    }
}

/// Reads a kind the way it's written in an agent: `"date"`, `{ "digits": 6 }`, `{ "oneOf": ["garden", "bar"] }`.
pub fn kind_of_json(json: &Json) -> Option<Kind> {
    match json {
        Json::Str { text: it1_text } if matches!(&**it1_text, "text") => Some(Kind::Text),
        Json::Str { text: it1_text } if matches!(&**it1_text, "number") => Some(Kind::Number),
        Json::Str { text: it1_text } if matches!(&**it1_text, "integer") => Some(Kind::Integer),
        Json::Str { text: it1_text } if matches!(&**it1_text, "yesNo") => Some(Kind::YesNo),
        Json::Str { text: it1_text } if matches!(&**it1_text, "date") => Some(Kind::Date { locale: None }),
        Json::Str { text: it1_text } if matches!(&**it1_text, "time") => Some(Kind::Time { locale: None }),
        Json::Str { text: it1_text } if matches!(&**it1_text, "phone") => Some(Kind::Phone { home: None }),
        Json::Str { text: it1_text } if matches!(&**it1_text, "email") => Some(Kind::Email),
        Json::Obj { fields: it1_fields } if matches!(&**it1_fields, [(it1_fields_first_0, Json::Num { .. })] if matches!(&**it1_fields_first_0, "digits")) =>
        {
            let [(_, Json::Num { text: count }), ..] = &**it1_fields else { unreachable!() };
            if only_digits(count) && prelude::length(count) <= 3 && *count != *"0" {
                Some(Kind::Digits { count: digits_of(count) })
            } else {
                None
            }
        }
        Json::Obj { fields: it1_fields } if matches!(&**it1_fields, [(it1_fields_first_0, Json::Str { .. })] if matches!(&**it1_fields_first_0, "date")) =>
        {
            let [(_, Json::Str { text: locale }), ..] = &**it1_fields else { unreachable!() };
            Some(Kind::Date { locale: Some(locale.clone()) })
        }
        Json::Obj { fields: it1_fields } if matches!(&**it1_fields, [(it1_fields_first_0, Json::Str { .. })] if matches!(&**it1_fields_first_0, "time")) =>
        {
            let [(_, Json::Str { text: locale }), ..] = &**it1_fields else { unreachable!() };
            Some(Kind::Time { locale: Some(locale.clone()) })
        }
        Json::Obj { fields: it1_fields } if matches!(&**it1_fields, [(it1_fields_first_0, Json::Str { .. })] if matches!(&**it1_fields_first_0, "phone")) =>
        {
            let [(_, Json::Str { text: home }), ..] = &**it1_fields else { unreachable!() };
            Some(Kind::Phone { home: Some(home.clone()) })
        }
        Json::Obj { fields: it1_fields } if matches!(&**it1_fields, [(it1_fields_first_0, Json::List { items: it1_fields_first_1_items })] if matches!(&**it1_fields_first_0, "yesNo") && matches!(&**it1_fields_first_1_items, [_, _])) =>
        {
            let [(_, Json::List { items: it1_fields_first_1_items }), ..] = &**it1_fields else { unreachable!() };
            let [yes, no, ..] = &**it1_fields_first_1_items else { unreachable!() };
            phrase_of_json(yes)
                .and_then(|yes2| phrase_of_json(no).map(|no2| Kind::YesNoAs { yes: yes2.clone(), no: no2 }))
        }
        Json::Obj { fields: it1_fields } if matches!(&**it1_fields, [(it1_fields_first_0, Json::List { .. })] if matches!(&**it1_fields_first_0, "oneOf")) =>
        {
            let [(_, Json::List { items: values }), ..] = &**it1_fields else { unreachable!() };
            let texts = values.iter().filter_map(json_as_text).collect::<List<_>>();
            if texts.len() as u64 == values.len() as u64 { Some(Kind::OneOf { values: texts }) } else { None }
        }
        Json::Obj { fields: it1_fields } if matches!(&**it1_fields, [(it1_fields_first_0, Json::Str { .. })] if matches!(&**it1_fields_first_0, "custom")) =>
        {
            let [(_, Json::Str { text: hint }), ..] = &**it1_fields else { unreachable!() };
            Some(Kind::Custom { hint: hint.clone() })
        }
        _ => None,
    }
}

/// The same, the other way round.
pub fn kind_json(kind: &Kind) -> Json {
    match kind {
        Kind::Text => Json::Str { text: Str::from("text") },
        Kind::Number => Json::Str { text: Str::from("number") },
        Kind::Integer => Json::Str { text: Str::from("integer") },
        Kind::YesNo => Json::Str { text: Str::from("yesNo") },
        Kind::YesNoAs { yes, no } => Json::Obj {
            fields: List::from([(
                Str::from("yesNo"),
                Json::List { items: List::from([phrase_json(yes), phrase_json(no)]) },
            )]),
        },
        Kind::Digits { count } => Json::Obj {
            fields: List::from([(Str::from("digits"), Json::Num { text: Str::from((*count).to_string()) })]),
        },
        Kind::Date { locale } => kind_json_with("date", locale),
        Kind::Time { locale } => kind_json_with("time", locale),
        Kind::Phone { home } => kind_json_with("phone", home),
        Kind::Email => Json::Str { text: Str::from("email") },
        Kind::OneOf { values } => Json::Obj {
            fields: List::from([(
                Str::from("oneOf"),
                Json::List { items: values.iter().map(|value| Json::Str { text: value.clone() }).collect::<List<_>>() },
            )]),
        },
        Kind::Custom { hint } => {
            Json::Obj { fields: List::from([(Str::from("custom"), Json::Str { text: hint.clone() })]) }
        }
    }
}

fn kind_json_with(name: &str, more: &Option<Str>) -> Json {
    more.as_ref()
        .map(|x| Json::Obj { fields: List::from([(Str::from(name), Json::Str { text: x.clone() })]) })
        .unwrap_or_else(|| Json::Str { text: Str::from(name) })
}
