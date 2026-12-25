// Generated from core/ by `lake exe render`. Don't edit it.

#include "core/text_characters.hpp"

#include "core/text_growing.hpp"
#include "core/text_tables.hpp"
#include "core/text_normal.hpp"

namespace decorum::core {

static const std::int64_t& text_carriage_return() {
  static const std::int64_t it = 1;
  return it;
}

static const std::int64_t& text_line_feed() {
  static const std::int64_t it = 2;
  return it;
}

static const std::int64_t& text_joiner() {
  static const std::int64_t it = 5;
  return it;
}

/// Half of a flag.
static const std::int64_t& text_regional() {
  static const std::int64_t it = 6;
  return it;
}

static const std::int64_t& text_prefixed() {
  static const std::int64_t it = 7;
  return it;
}

static const std::int64_t& text_leading() {
  static const std::int64_t it = 9;
  return it;
}

static const std::int64_t& text_vowel() {
  static const std::int64_t it = 10;
  return it;
}

static const std::int64_t& text_trailing() {
  static const std::int64_t it = 11;
  return it;
}

static const std::int64_t& text_syllable() {
  static const std::int64_t it = 12;
  return it;
}

static const std::int64_t& text_full_syllable() {
  static const std::int64_t it = 13;
  return it;
}

static const std::int64_t& text_picture() {
  static const std::int64_t it = 14;
  return it;
}

/// Indian consonants, and the signs that link them.
static const std::int64_t& text_consonant() {
  static const std::int64_t it = 15;
  return it;
}

static const std::int64_t& text_linker() {
  static const std::int64_t it = 16;
  return it;
}

/// The role of a code point. Korean syllables are computed.
static std::int64_t text_character_class(std::int64_t c) {
  return 44032 <= c && c <= 55203
    ? prelude::mod(prelude::minus(c, 44032), 28) == 0 ? text_syllable() : text_full_syllable()
    : text_digit_at(text_break_rows(), text_break_class(c));
}

static bool text_is_control(std::int64_t k) {
  return 1 <= k && k <= 3;
}

/// Marks: 4 and 17 differ in whether they may stand between Indian consonants.
static bool text_is_mark(std::int64_t k) {
  return k == 4 || k == 17 || k == text_linker();
}

/// Whether a code point with this role belongs to the last character.
static bool text_characters_holds(const TextCharacters& s, std::int64_t k) {
  if (s.last == text_carriage_return()) {
    return k == text_line_feed();
  }
  if (text_is_control(s.last) || text_is_control(k)) {
    return false;
  }
  return text_is_mark(k) || k == text_joiner() || k == 8 || s.last == text_prefixed() ||
      (s.last == text_leading() &&
      (k == text_leading() || k == text_vowel() || k == text_syllable() || k == text_full_syllable())) ||
      ((s.last == text_syllable() || s.last == text_vowel()) &&
      (k == text_vowel() || k == text_trailing())) ||
      ((s.last == text_full_syllable() || s.last == text_trailing()) && k == text_trailing()) ||
      (s.linked == 2 && k == text_consonant()) ||
      (s.emoji == 2 && k == text_picture()) ||
      (s.half && k == text_regional());
}

DECORUM_APART static TextCharacters text_characters_add(const TextCharacters& s, std::int64_t c) {
  std::int64_t k = text_character_class(c);
  bool same = !text_growing_is_empty(s.current) && text_characters_holds(s, k);
  return TextCharacters{
    .done = same || text_growing_is_empty(s.current)
      ? s.done
      : text_growing_add(s.done, text_growing_text(s.current)),
    .current = text_growing_add(same ? s.current : TextGrowing{}, prelude::char_of(c)),
    .last = k,
    .half = k == text_regional() && !(same && s.half),
    .emoji = k == text_picture() || (s.emoji == 1 && text_is_mark(k))
      ? 1
      : s.emoji == 1 && k == text_joiner() ? 2 : 0,
    .linked = k == text_consonant()
      ? 1
      : s.linked > 0 && k == text_linker() ? 2 : k == 4 || k == text_joiner() ? s.linked : 0
  };
}

DECORUM_APART List<std::string> text_characters(const std::string& text) {
  TextCharacters s = prelude::fold<TextCharacters>(text_codes(text), text_characters_add, TextCharacters{});
  return text_growing_is_empty(s.current)
    ? List<std::string>{}
    : text_growing_pieces(text_growing_add(s.done, text_growing_text(s.current)));
}

/// What is heard of a character. It's empty for spaces, emoji and flags.
static std::string text_sound(const std::string& character) {
  std::int64_t first = prelude::code_of(character);
  std::int64_t k = text_character_class(first);
  if (text_is_blank(first) || k == text_picture() || k == text_regional()) {
    return "";
  }
  return prelude::join(
    prelude::map(
      prelude::filter(
        text_codes(text_normal(character)),
        [&](std::int64_t c) { return !text_is_invisible(c) && c != 8419; }
      ),
      [&](std::int64_t c) -> std::string { return prelude::char_of(c); }
    ),
    ""
  );
}

std::string text_up_to(const std::string& text, const std::string& heard) {
  List<std::pair<std::string, std::string>> written = prelude::map(
    text_characters(text),
    [&](const std::string& c) -> std::pair<std::string, std::string> {
      return std::pair<std::string, std::string>{c, text_sound(c)};
    }
  );
  List<std::string> loud = prelude::filter(
    prelude::map(
      written,
      [&](const std::pair<std::string, std::string>& c) -> std::string { return c.second; }
    ),
    [&](const std::string& s) { return !s.empty(); }
  );
  List<std::string> sounds = prelude::filter(
    prelude::map(text_characters(heard), text_sound),
    [&](const std::string& s) { return !s.empty(); }
  );
  std::int64_t same = prelude::size(prelude::take_while(
    prelude::zip(loud, sounds),
    [&](const std::pair<std::string, std::string>& x) {
      const std::string& a = x.first;
      const std::string& b = x.second;
      return a == b;
    }
  ));
  if (same == prelude::size(loud)) {
    return text;
  }
  std::pair<std::int64_t, std::pair<std::int64_t, std::int64_t>> value = prelude::fold<std::pair<std::int64_t, std::pair<std::int64_t, std::int64_t>>>(
    written,
    [&](std::pair<std::int64_t, std::pair<std::int64_t, std::int64_t>> x, const std::pair<std::string, std::string>& x2) -> std::pair<std::int64_t, std::pair<std::int64_t, std::int64_t>> {
      const std::int64_t left = x.first;
      const std::int64_t size = x.second.first;
      const std::int64_t silent = x.second.second;
      const std::string& c = x2.first;
      const std::string& sound = x2.second;
      if (sound.empty()) {
        return std::pair<std::int64_t, std::pair<std::int64_t, std::int64_t>>{
          left,
          std::pair<std::int64_t, std::int64_t>{size, silent + prelude::length(c)}
        };
      }
      return left > 0
        ? std::pair<std::int64_t, std::pair<std::int64_t, std::int64_t>>{
          prelude::minus(left, 1),
          std::pair<std::int64_t, std::int64_t>{size + silent + prelude::length(c), 0}
        }
        : std::pair<std::int64_t, std::pair<std::int64_t, std::int64_t>>{
          left,
          std::pair<std::int64_t, std::int64_t>{size, silent}
        };
    },
    std::pair<std::int64_t, std::pair<std::int64_t, std::int64_t>>{
      same,
      std::pair<std::int64_t, std::int64_t>{0, 0}
    }
  );
  const std::int64_t size = value.second.first;
  return prelude::take_text(size, text);
}

}  // namespace decorum::core
