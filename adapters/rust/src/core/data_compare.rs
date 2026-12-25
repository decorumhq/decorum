// Generated from core/ by `lake exe render`. Don't edit it.

//! # Comparing a value with the one that an eval expects

use super::*;
use crate::prelude::Str;
use crate::prelude::{self};

/// A value as people would write it, without quotes. Lists have commas between their items.
fn json_words(json: &Json) -> Str {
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
        Json::Str { text } => text.clone(),
        Json::List { items } => prelude::join(
            items.iter().map(|item| if matches!(item, Json::Null) { Str::from("") } else { json_words(item) }),
            ",",
        ),
        Json::Obj { .. } => Str::from("[object Object]"),
    }
}

/// Whether a value is the expected one. An object can have more fields than expected. Texts are compared without their case and extra spaces, and a
/// number is equal to its text. `None` is a field that's missing.
pub fn json_fits(expected: &Json, actual: &Option<Json>) -> bool {
    match expected {
        Json::List { items } => match actual {
            Some(Json::List { items: there }) => {
                items.len() as u64 == there.len() as u64
                    && prelude::zip(items, there).into_iter().all(|pair| json_fits(&pair.0, &Some(pair.1.clone())))
            }
            _ => false,
        },
        Json::Obj { fields } => match actual {
            Some(Json::Obj { fields: there }) => fields
                .iter()
                .all(|field| json_fits(&field.1, &json_get(&Json::Obj { fields: there.clone() }, &field.0))),
            Some(Json::List { .. }) => fields.is_empty(),
            _ => false,
        },
        _ => {
            text_loose(&json_words(expected))
                == text_loose(&actual.as_ref().map(json_words).unwrap_or_else(|| Str::from("undefined")))
        }
    }
}
