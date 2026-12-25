// Generated from core/ by `lake exe render`. Don't edit it.

//! What happens in a conversation. It's written and proved in Lean, and printed from there.

// The code follows the Lean source, also where Rust has a shorter way.
#![allow(clippy::borrow_deref_ref, clippy::if_same_then_else, clippy::manual_filter, clippy::manual_range_contains)]
#![allow(clippy::manual_try_fold, clippy::redundant_closure)]

mod agent;
mod brief;
mod check;
mod data_compare;
mod data_json;
mod data_numeral;
mod order;
mod plan;
mod state;
mod step;
mod text_characters;
mod text_growing;
mod text_lines;
mod text_normal;
mod text_sentences;
mod text_tables;
mod text_words;
mod values_day;
mod values_kinds;
mod values_languages;
mod values_locale;
mod wire;

pub use agent::*;
pub use brief::*;
pub use check::*;
pub use data_compare::*;
pub use data_json::*;
pub use data_numeral::*;
pub use order::*;
pub use plan::*;
pub use state::*;
pub use step::*;
pub use text_characters::*;
pub use text_growing::*;
pub use text_lines::*;
pub use text_normal::*;
pub use text_sentences::*;
pub use text_tables::*;
pub use text_words::*;
pub use values_day::*;
pub use values_kinds::*;
pub use values_languages::*;
pub use values_locale::*;
