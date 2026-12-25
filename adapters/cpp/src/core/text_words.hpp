// Generated from core/ by `lake exe render`. Don't edit it.

// # The words of a text, to find quotes in it
//
// The rules are those of Unicode (UAX 29), without dictionaries. In Chinese and Japanese, every character is a word, and in Thai, Lao, Khmer and
// Burmese every letter with its marks. A dictionary would divide the same words differently, depending on what's around them, and then some
// quotes wouldn't be found. Unicode keeps Katakana together, but then nobody could quote チーズバーガー from チーズバーガーセット.
//
// Numbers are the exception, because "fifty" isn't a quote from "two hundred and fifty": the characters of 二百五十 are one word, and so are
// those of ยี่สิบห้า.
#pragma once

#include "core/text_growing.hpp"
#include "prelude.hpp"

namespace decorum::core {

/// A text that is being divided into words.
struct TextWords {
  /// The words so far, each with a space in front.
  TextGrowing done = TextGrowing{};
  /// Whether the last word can go on.
  bool inside = false;
  /// What only belongs to a word if the right thing follows.
  TextGrowing held = TextGrowing{};
  std::int64_t mid = 0;
  std::int64_t last = 0;
  /// Whether there are letters whose numbers have to be found with `text_join_numbers`.
  bool southeast = false;

  bool operator==(const TextWords&) const = default;
};

/// The words of a text in small letters and without punctuation, so that quotes can be found in it. A text without words, such as "👍" or
/// "?", is returned as it is, because it also says something. The result is only empty if the text was.
std::string text_plain(const std::string& text);

}  // namespace decorum::core
