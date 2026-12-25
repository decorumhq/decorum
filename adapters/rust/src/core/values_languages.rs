// Generated from core/ by `lake exe render`. Don't edit it.

//! # Languages, and texts in several of them

use super::*;
use crate::prelude::{self};
use crate::prelude::{List, Str};

/// A text, or one for each language of the agent: `{ "en": "One moment.", "es": "Un momento." }`.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum Phrase {
    Same { text: Str },
    Each { texts: List<(Str, Str)> },
}

/// The text for a language. If there is none, it's the first text.
pub fn phrase_text_in(p: &Phrase, language: &str) -> Str {
    match p {
        Phrase::Same { text } => text.clone(),
        Phrase::Each { texts } => texts
            .iter()
            .find(|&t| t.0 == *language)
            .cloned()
            .or_else(|| texts.first().cloned())
            .map(|t| t.1)
            .unwrap_or_default(),
    }
}

/// Reads a text or an object with texts. Returns `None` for anything else, and if there is no text.
pub fn phrase_of_json(json: &Json) -> Option<Phrase> {
    match json {
        Json::Str { text } => Some(Phrase::Same { text: text.clone() }),
        Json::Obj { fields } => {
            let texts = fields
                .iter()
                .filter_map(|x| {
                    let (language, text) = x;
                    json_as_text(text).map(|text2| (language.clone(), text2))
                })
                .collect::<List<_>>();
            if texts.is_empty() || texts.len() as u64 != fields.len() as u64 {
                None
            } else {
                Some(Phrase::Each { texts })
            }
        }
        _ => None,
    }
}

/// The phrase as it's written in an agent.
pub fn phrase_json(p: &Phrase) -> Json {
    match p {
        Phrase::Same { text } => Json::Str { text: text.clone() },
        Phrase::Each { texts } => Json::Obj {
            fields: texts
                .iter()
                .map(|x| {
                    let (language, text) = x;
                    (language.clone(), Json::Str { text: text.clone() })
                })
                .collect::<List<_>>(),
        },
    }
}

/// The English names of scripts and regions.
pub const LOCALE_PLACE_TABLE: &str = include_str!("tables/locale_place_table.txt");

/// The names that belong to exactly this tag: the English one, and the one in the language itself. Both can be empty.
fn locale_names(tag: &str) -> (Str, Str) {
    match line_for(LOCALE_NAME_TABLE, tag, "=").map(|line| prelude::split(&line, "=")) {
        Some(it1) if matches!(&*it1, [_, _]) => {
            let [english, own, ..] = &*it1 else { unreachable!() };
            (english.clone(), own.clone())
        }
        _ => (Str::from(""), Str::from("")),
    }
}

/// The English name with the script and the region behind it, such as `Spanish (Mexico)` for `es-MX`.
fn locale_placed(tag: &str) -> Str {
    let parts = prelude::split(tag, "-");
    let places = parts
        .iter()
        .skip(1)
        .map(|place| line_for(LOCALE_PLACE_TABLE, place, "=").unwrap_or_else(|| place.clone()))
        .collect::<List<_>>();
    Str::from(format!(
        "{}{}",
        locale_names(&parts.first().cloned().unwrap_or_default()).0,
        (if places.is_empty() {
            Str::from("")
        } else {
            Str::from(format!(" ({})", prelude::join(places.iter(), ", ")))
        })
    ))
}

/// The English name of a language, for the model: `Spanish`, `Mexican Spanish`, `Spanish (Argentina)`. For a tag that isn't known, it's the
/// tag.
pub fn language_name(language: &str) -> Str {
    match locale_usual(language) {
        None => Str::from(language),
        Some(tag) => {
            let own = locale_names(&tag).0;
            if own.is_empty() { locale_placed(&tag) } else { own }
        }
    }
}

/// What people call a language, in small letters: in English, also as `Spanish (Mexico)`, and in the language itself. With `loosely`, it's the names without the region, such
/// as "Spanish" for `es-MX`.
fn names_of(language: &str, loosely: bool) -> List<Str> {
    let tag = locale_tag_of(language).unwrap_or_else(|| Str::from(language));
    let all = if loosely {
        locale_above(&tag)
            .into_iter()
            .flat_map(|t| List::from([locale_names(&t).0, locale_names(&t).1]))
            .collect::<List<_>>()
    } else {
        [language_name(language), locale_names(&tag).1, locale_names(language).1]
            .into_iter()
            .chain(
                [Str::from(language)]
                    .into_iter()
                    .chain(locale_above(&tag))
                    .filter(|t| prelude::has(t, "-"))
                    .map(|tag| locale_placed(&tag)),
            )
            .collect::<List<_>>()
    };
    all.iter().filter(|&name| !name.is_empty()).map(|name| text_lower(name)).collect::<List<_>>()
}

/// Finds the entry of `languages` for a tag like `es` or `es-MX`, or for the name of a language, in English or in the language itself.
/// Returns `None` if there is none.
pub fn among(languages: &[Str], written: &str) -> Option<Str> {
    let wanted = prelude::join(prelude::split(&text_lower(&text_strip(written)), "_").into_iter(), "-");
    if wanted.is_empty() {
        None
    } else {
        let base = |tag: &str| prelude::split(&text_lower(tag), "-").into_iter().next().unwrap_or_default();
        let is_tag = locale_only_letters(&base(&wanted), 2) || locale_only_letters(&base(&wanted), 3);
        let bare = prelude::join(
            prelude::split(&prelude::join(prelude::split(&wanted, "（").into_iter(), "("), " (").into_iter(),
            "(",
        );
        let is_name = |name: &str| {
            wanted == *name
                || prelude::take_text(prelude::length(name) + 1, &bare)
                    == Str::from(format!("{}(", prelude::join(prelude::split(name, " (").into_iter(), "(")))
        };
        languages
            .iter()
            .find(|&l| text_lower(l) == wanted)
            .cloned()
            .or_else(|| if is_tag { languages.iter().find(|&l| base(l) == base(&wanted)).cloned() } else { None })
            .or_else(|| {
                languages.iter().find(|&l| prelude::includes(&names_of(l, false), &wanted)).cloned().or_else(|| {
                    languages.iter().find(|&l| names_of(l, true).into_iter().any(|arg1| is_name(&arg1))).cloned()
                })
            })
    }
}
