// Generated from core/ by `lake exe render`. Don't edit it.

// # The sentences of a text
//
// What the model writes is said sentence by sentence, while the rest is still being written. The rules are those of Unicode (UAX 29).
#pragma once

#include "core/text_growing.hpp"
#include "prelude.hpp"

namespace decorum::core {

/// Where in a sentence we are.
enum class TextPlace {
  inside,
  /// Behind a mark that can end it, behind the quotes after the mark, and behind the spaces after those.
  mark,
  closing,
  space,
  /// Behind a point and something that isn't a letter. If a small letter comes next, the sentence goes on.
  unsure,
};

/// A text that is being divided into sentences.
struct TextSentences {
  TextGrowing done = TextGrowing{};
  /// The last sentence, which can go on.
  TextGrowing current = TextGrowing{};
  bool empty = true;
  /// What belongs to the next sentence, unless a small letter comes.
  TextGrowing tail = TextGrowing{};
  TextPlace place = TextPlace::inside;
  /// Whether the last mark was a point.
  bool abbreviated = false;
  std::int64_t before = 0;
  std::int64_t last = 0;

  bool operator==(const TextSentences&) const = default;
};

/// Splits a stream of text into sentences, so that each one can be said as soon as it's complete.
struct TextStream {
  /// Empty lines before the sentence that is still open.
  TextGrowing blank = TextGrowing{};
  TextSentences current = TextSentences{};

  bool operator==(const TextStream&) const = default;
};

/// Adds text, and returns the sentences that are certain to be complete now.
std::pair<TextStream, List<std::string>> text_stream_push(const TextStream& s, const std::string& text);

/// What is left at the end of the stream.
List<std::string> text_stream_finish(const TextStream& s);

}  // namespace decorum::core
