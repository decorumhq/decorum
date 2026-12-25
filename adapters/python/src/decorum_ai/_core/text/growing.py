# Generated from core/ by `lake exe render`. Don't edit it.

"""# Texts that grow piece by piece

In most languages, `text ++ piece` copies the whole text. Done for every character of a long text, that takes minutes. So the
pieces are collected in blocks of 64, and those in blocks again, and only the last ones are copied.
"""

from __future__ import annotations

from dataclasses import dataclass

from ..._prelude import replace


@dataclass(frozen=True, slots=True, kw_only=True)
class TextGrowing:
    """Pieces of a text in the order in which they were added."""

    # Full blocks of blocks.
    full: tuple[tuple[tuple[str, ...], ...], ...] = ()
    blocks: tuple[tuple[str, ...], ...] = ()
    recent: tuple[str, ...] = ()


def text_growing_add(g: TextGrowing, piece: str) -> TextGrowing:
    """Adds a piece at the end."""
    if len(g.recent) < 64:
        return replace(g, recent=(*g.recent, piece))
    if len(g.blocks) < 64:
        return replace(g, blocks=(*g.blocks, g.recent), recent=(piece,))
    return TextGrowing(full=(*g.full, g.blocks), blocks=(g.recent,), recent=(piece,))


def text_growing_pieces(g: TextGrowing) -> tuple[str, ...]:
    """All pieces in their order."""
    return (
        *(
            part
            for block in (*(part for blocks in g.full for part in blocks), *g.blocks)
            for part in block
        ),
        *g.recent,
    )


def text_growing_text(g: TextGrowing) -> str:
    """All pieces as one text."""
    return "".join(text_growing_pieces(g))


def text_growing_is_empty(g: TextGrowing) -> bool:
    """Whether there are no pieces. The last one is always in `recent`."""
    return not g.recent
