// Generated from core/ by `lake exe render`. Don't edit it.

// # The characters of a text, and how much of it was heard
//
// A character is what people count as one, such as `é`, 한, a family emoji or a flag, even if it has several code points. The rules are those of
// Unicode (UAX 29).
#pragma once

#include "core/text_growing.hpp"
#include "prelude.hpp"

namespace decorum::core {

/// A text that is being divided into characters.
struct TextCharacters {
  TextGrowing done = TextGrowing{};
  /// The last character, which can go on.
  TextGrowing current = TextGrowing{};
  std::int64_t last = 0;
  /// Whether the last character is half a flag.
  bool half = false;
  /// 1 behind an emoji, 2 if a joiner follows it.
  std::int64_t emoji = 0;
  /// 1 behind an Indian consonant, 2 if a linker follows it.
  std::int64_t linked = 0;

  bool operator==(const TextCharacters&) const = default;
};

/// The characters of a text, as people count them.
List<std::string> text_characters(const std::string& text);

/// The start of `text` that `heard` covers, exactly as it's written in `text`. The two are compared character by character. Spaces and
/// emoji can differ, but at any other difference the comparison stops. So an output that says "twelve hundred" for "1200" still has
/// to report "1200".
std::string text_up_to(const std::string& text, const std::string& heard);

}  // namespace decorum::core
