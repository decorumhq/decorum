// Generated from core/ by `lake exe render`. Don't edit it.

// # Looking things up in the Unicode tables
//
// `Tables/make.ts` writes the tables from the files of Unicode 17. They're texts of ASCII characters, so that every language can include them
// as they are, without reading them first. Each character is a digit to the base of 91: `#` is 0, and there's no backslash.
#pragma once

#include "prelude.hpp"

namespace decorum::core {

/// The digit at a place of a table.
std::int64_t text_digit_at(const std::string& table, std::int64_t i);

/// The code points of a text.
List<std::int64_t> text_codes(const std::string& text);

const std::string& text_word_blocks();

const std::string& text_word_kinds();

/// Four digits for each class: its role in a word, whether it's hidden, whether normalization can change it, and what it spells.
const std::string& text_word_rows();

const std::string& text_break_blocks();

const std::string& text_break_kinds();

/// Two digits for each class: its role in a character and in a sentence.
const std::string& text_break_rows();

std::int64_t text_word_class(std::int64_t code);

std::int64_t text_break_class(std::int64_t code);

/// Whether it's a space, a tab or a line break. These are the ones that JavaScript takes for spaces.
bool text_is_blank(std::int64_t code);

/// Whether it's invisible, like a joiner or a mark for the direction of a text.
bool text_is_invisible(std::int64_t code);

bool text_is_letter(std::int64_t code);

/// Whether it's a letter or a digit in any script.
bool text_is_spelled(std::int64_t code);

/// What code points are mapped to. Each entry has 9 digits: the first code point, how many follow it, a rule, and a number. The
/// rules are in `Tables/pack.ts`.
struct TextMapping {
  std::string entries;
  std::string parts;
  /// How many entries there are.
  std::int64_t size;

  bool operator==(const TextMapping&) const = default;
};

const std::string& text_decomposed_table();

const std::string& text_decomposed_parts();

const std::string& text_paired_table();

const std::string& text_paired_parts();

const std::string& text_small_table();

const std::string& text_order_table();

const TextMapping& text_decomposed();

const TextMapping& text_paired();

const TextMapping& text_order();

/// What a code point is mapped to, or nothing.
List<std::int64_t> text_mapping_get(const TextMapping& m, std::int64_t code);

/// A code point as a text in small letters.
std::string text_small_text(std::int64_t code);

/// A text in small letters. The Greek ς at the end of a word becomes σ, so that a word is the same wherever it stands.
std::string text_lower(const std::string& text);

/// Without spaces and line breaks of any kind at both ends.
std::string text_strip(const std::string& text);

/// The text on one line and without extra spaces, for lines that are said aloud.
std::string text_one_line(const std::string& text);

}  // namespace decorum::core
