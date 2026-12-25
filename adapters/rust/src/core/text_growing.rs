// Generated from core/ by `lake exe render`. Don't edit it.

//! # Texts that grow piece by piece
//!
//! In most languages, `text ++ piece` copies the whole text. Done for every character of a long text, that takes minutes. So the
//! pieces are collected in blocks of 64, and those in blocks again, and only the last ones are copied.

use crate::prelude::{self};
use crate::prelude::{List, Str};

/// Pieces of a text in the order in which they were added.
#[derive(Default, Clone, Debug, PartialEq, Eq)]
pub struct TextGrowing {
    /// Full blocks of blocks.
    pub full: List<List<List<Str>>>,
    pub blocks: List<List<Str>>,
    pub recent: List<Str>,
}

/// Adds a piece at the end.
pub(super) fn text_growing_add(g: TextGrowing, piece: &str) -> TextGrowing {
    if (g.recent.len() as u64) < 64 {
        TextGrowing { recent: g.recent.iter().cloned().chain([Str::from(piece)]).collect::<List<_>>(), ..g }
    } else if (g.blocks.len() as u64) < 64 {
        TextGrowing {
            blocks: g.blocks.iter().cloned().chain([g.recent.clone()]).collect::<List<_>>(),
            recent: List::from([Str::from(piece)]),
            ..g
        }
    } else {
        TextGrowing {
            full: g.full.iter().cloned().chain([g.blocks.clone()]).collect::<List<_>>(),
            blocks: List::from([g.recent]),
            recent: List::from([Str::from(piece)]),
        }
    }
}

/// All pieces in their order.
pub(super) fn text_growing_pieces(g: &TextGrowing) -> List<Str> {
    g.full
        .iter()
        .flat_map(|blocks| blocks.clone())
        .chain(g.blocks.iter().cloned())
        .flatten()
        .chain(g.recent.iter().cloned())
        .collect::<List<_>>()
}

/// All pieces as one text.
pub(super) fn text_growing_text(g: &TextGrowing) -> Str {
    prelude::join(text_growing_pieces(g).into_iter(), "")
}

/// Whether there are no pieces. The last one is always in `recent`.
pub(super) fn text_growing_is_empty(g: &TextGrowing) -> bool {
    g.recent.is_empty()
}
