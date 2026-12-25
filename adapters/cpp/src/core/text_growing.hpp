// Generated from core/ by `lake exe render`. Don't edit it.

// # Texts that grow piece by piece
//
// In most languages, `text ++ piece` copies the whole text. Done for every character of a long text, that takes minutes. So the
// pieces are collected in blocks of 64, and those in blocks again, and only the last ones are copied.
#pragma once

#include "prelude.hpp"

namespace decorum::core {

/// Pieces of a text in the order in which they were added.
struct TextGrowing {
  /// Full blocks of blocks.
  List<List<List<std::string>>> full = {};
  List<List<std::string>> blocks = {};
  List<std::string> recent = {};

  bool operator==(const TextGrowing&) const = default;
};

/// Adds a piece at the end.
TextGrowing text_growing_add(const TextGrowing& g, const std::string& piece);

/// All pieces in their order.
List<std::string> text_growing_pieces(const TextGrowing& g);

/// All pieces as one text.
std::string text_growing_text(const TextGrowing& g);

/// Whether there are no pieces. The last one is always in `recent`.
bool text_growing_is_empty(const TextGrowing& g);

}  // namespace decorum::core
