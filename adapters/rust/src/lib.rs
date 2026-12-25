//! The Rust adapter of Decorum. So far it's only the core: `core::step` decides what happens in a conversation.

#![forbid(unsafe_code)]

pub mod core;
pub mod json;
pub mod prelude;
