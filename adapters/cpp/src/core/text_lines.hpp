// Generated from core/ by `lake exe render`. Don't edit it.

// # Taking texts apart
//
// Lines with values in them, names, lists for a reader, and the one-word answers of a model.
#pragma once

#include "core/text_growing.hpp"
#include "prelude.hpp"

namespace decorum::core {

/// A part of a line such as `Move {visit}?`.
struct TextSlot {
  struct Words {
    std::string text;

    bool operator==(const Words&) const = default;
  };

  struct Value {
    std::string name;

    bool operator==(const Value&) const = default;
  };

  std::variant<Words, Value> value;

  bool operator==(const TextSlot&) const = default;
};

/// A line that is being divided.
struct TextSlots {
  /// What ends with the name of a value, without the brace behind it.
  TextGrowing done = TextGrowing{};
  /// What comes after that.
  TextGrowing tail = TextGrowing{};
  /// Whether `tail` has an open brace.
  bool is_open = false;

  bool operator==(const TextSlots&) const = default;
};

/// Splits a line like `Move {visit}?` into words and the names of values. Braces that don't belong to a pair are words.
List<TextSlot> text_slots(const std::string& line);

/// Whether a text can be the name of a fact: letters, digits and `_`, without a digit at the start.
bool text_is_name(const std::string& text);

/// A list for people to choose from: `"a"`, `"a" or "b"`, `"a", "b", or "c"`.
std::string text_either(const List<std::string>& texts);

/// A text the way evals compare it: on one line, without extra spaces, and in small letters.
std::string text_loose(const std::string& text);

/// The text with every run of spaces and line breaks as one space, also at both ends.
std::string text_spaced_once(const std::string& text);

/// The letters from a to z in an answer that should be one word, such as "yes" for `**Yes.**`.
std::string text_one_word(const std::string& text);

}  // namespace decorum::core
