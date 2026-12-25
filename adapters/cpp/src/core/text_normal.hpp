// Generated from core/ by `lake exe render`. Don't edit it.

// # One way to write each character (NFKC)
//
// The same text can be written in several ways: `é` as one code point or as two, digits in full width, ligatures. Before texts are compared,
// they're brought into one form.
#pragma once

#include "core/text_growing.hpp"
#include "prelude.hpp"

namespace decorum::core {

/// A mark, such as an accent, and its place among the marks of a character.
struct TextMark {
  std::int64_t code;
  std::int64_t order;

  bool operator==(const TextMark&) const = default;
};

/// A text that is being normalized. The last character is still open, because more marks can follow.
struct TextNormal {
  TextGrowing done = TextGrowing{};
  std::optional<std::int64_t> base = std::nullopt;
  /// In their canonical order.
  List<TextMark> marks = {};

  bool operator==(const TextNormal&) const = default;
};

/// The text in the form NFKC of Unicode 17.
std::string text_normal(const std::string& text);

}  // namespace decorum::core
