// Generated from core/ by `lake exe render`. Don't edit it.

#include "core/text_sentences.hpp"

#include "core/text_growing.hpp"
#include "core/text_tables.hpp"

namespace decorum::core {

static const std::int64_t& text_attached_mark() {
  static const std::int64_t it = 4;
  return it;
}

static const std::int64_t& text_space_between() {
  static const std::int64_t it = 5;
  return it;
}

static const std::int64_t& text_small_letter() {
  static const std::int64_t it = 6;
  return it;
}

static const std::int64_t& text_capital() {
  static const std::int64_t it = 7;
  return it;
}

static const std::int64_t& text_other_letter() {
  static const std::int64_t it = 8;
  return it;
}

static const std::int64_t& text_number() {
  static const std::int64_t it = 9;
  return it;
}

/// A point, which can also belong to an abbreviation.
static const std::int64_t& text_point() {
  static const std::int64_t it = 10;
  return it;
}

/// A comma and the like.
static const std::int64_t& text_going_on() {
  static const std::int64_t it = 11;
  return it;
}

/// A question mark and the like.
static const std::int64_t& text_ending() {
  static const std::int64_t it = 12;
  return it;
}

/// Quotes and brackets that close.
static const std::int64_t& text_closing() {
  static const std::int64_t it = 13;
  return it;
}

static bool text_is_line_break(std::int64_t k) {
  return 1 <= k && k <= 3;
}

static bool text_is_end(std::int64_t k) {
  return k == text_point() || k == text_ending();
}

/// Adds a character to the last sentence.
DECORUM_APART static TextSentences text_sentences_put(
  const TextSentences& s,
  std::int64_t k,
  const std::string& c
) {
  TextSentences next = s;
  next.current = text_growing_add(
    text_growing_is_empty(s.tail) ? s.current : text_growing_add(s.current, text_growing_text(s.tail)),
    c
  );
  next.empty = false;
  next.tail = TextGrowing{};
  next.place = text_is_end(k)
    ? TextPlace::mark
    : s.place == TextPlace::inside || s.place == TextPlace::unsure
      ? TextPlace::inside
      : k == text_closing()
        ? TextPlace::closing
        : k == text_space_between() ? TextPlace::space : TextPlace::inside;
  next.abbreviated = text_is_end(k) ? k == text_point() : s.abbreviated;
  next.before = s.last;
  next.last = k;
  return next;
}

/// Ends the last sentence.
DECORUM_APART static TextSentences text_sentences_cut(const TextSentences& s) {
  TextSentences next = s;
  next.done = s.empty ? s.done : text_growing_add(s.done, text_growing_text(s.current));
  next.current = s.tail;
  next.empty = text_growing_is_empty(s.tail);
  next.tail = TextGrowing{};
  next.place = TextPlace::inside;
  return next;
}

/// Whether the sentence goes on behind a mark, the quotes after it, or spaces.
static bool text_sentences_continues(const TextSentences& s, std::int64_t k) {
  return (s.place == TextPlace::mark && s.abbreviated &&
      (k == text_number() ||
      (k == text_capital() && (s.before == text_capital() || s.before == text_small_letter())))) ||
      k == text_going_on() ||
      text_is_end(k) ||
      k == text_space_between() ||
      text_is_line_break(k) ||
      (s.place != TextPlace::space && k == text_closing()) ||
      (s.abbreviated && k == text_small_letter());
}

DECORUM_APART static TextSentences text_sentences_add(const TextSentences& s, std::int64_t code) {
  std::int64_t k = text_digit_at(text_break_rows(), text_break_class(code) + 1);
  std::string c = prelude::char_of(code);
  if (s.last == 1 && k == 2) {
    TextSentences next = s;
    next.current = text_growing_add(s.current, c);
    next.last = k;
    return next;
  }
  TextSentences s2{};
  if (text_is_line_break(s.last)) {
    TextSentences src = text_sentences_cut(s);
    TextSentences next = src;
    next.before = 0;
    next.last = 0;
    s2 = next;
  } else {
    s2 = s;
  }
  if (k == text_attached_mark() && !s2.empty) {
    if (text_growing_is_empty(s2.tail)) {
      TextSentences next = s2;
      next.current = text_growing_add(s2.current, c);
      return next;
    }
    TextSentences next = s2;
    next.tail = text_growing_add(s2.tail, c);
    return next;
  }
  switch (s2.place) {
  case TextPlace::inside:
    return text_sentences_put(s2, k, c);
  case TextPlace::unsure: {
    if (k == text_small_letter()) {
      return text_sentences_put(s2, k, c);
    }
    if (k == text_other_letter() || k == text_capital() || text_is_line_break(k) || text_is_end(k)) {
      return text_sentences_put(text_sentences_cut(s2), k, c);
    }
    TextSentences next = s2;
    next.tail = text_growing_add(s2.tail, c);
    next.before = s2.last;
    next.last = k;
    return next;
  }
  default: {
    if (text_sentences_continues(s2, k)) {
      return text_sentences_put(s2, k, c);
    }
    if (s2.abbreviated && k != text_other_letter() && k != text_capital()) {
      TextSentences next = s2;
      next.tail = text_growing_add(TextGrowing{}, c);
      next.place = TextPlace::unsure;
      next.before = s2.last;
      next.last = k;
      return next;
    }
    return text_sentences_put(text_sentences_cut(s2), k, c);
  }
  }
}

/// Adds empty lines to the sentence that follows them.
DECORUM_APART static std::pair<TextGrowing, TextGrowing> text_whole(
  const TextGrowing& blank,
  const List<std::string>& sentences
) {
  return prelude::fold<std::pair<TextGrowing, TextGrowing>>(
    sentences,
    [&](const std::pair<TextGrowing, TextGrowing>& x, const std::string& sentence) -> std::pair<TextGrowing, TextGrowing> {
      const TextGrowing& blank2 = x.first;
      const TextGrowing& out = x.second;
      return text_strip(sentence).empty()
        ? std::pair<TextGrowing, TextGrowing>{text_growing_add(blank2, sentence), out}
        : std::pair<TextGrowing, TextGrowing>{
          TextGrowing{},
          text_growing_add(out, text_growing_text(text_growing_add(blank2, sentence)))
        };
    },
    std::pair<TextGrowing, TextGrowing>{blank, TextGrowing{}}
  );
}

DECORUM_APART std::pair<TextStream, List<std::string>> text_stream_push(
  const TextStream& s,
  const std::string& text
) {
  TextSentences current = prelude::fold<TextSentences>(text_codes(text), text_sentences_add, s.current);
  TextSentences current2 = text_growing_is_empty(current.tail) ? current : text_sentences_cut(current);
  std::pair<TextGrowing, TextGrowing> value = text_whole(s.blank, text_growing_pieces(current2.done));
  const TextGrowing& blank = value.first;
  const TextGrowing& out = value.second;
  TextSentences next = current2;
  next.done = TextGrowing{};
  return std::pair<TextStream, List<std::string>>{
    TextStream{.blank = blank, .current = next},
    text_growing_pieces(out)
  };
}

DECORUM_APART List<std::string> text_stream_finish(const TextStream& s) {
  std::string rest = prelude::cat(text_growing_text(s.blank), text_growing_text(s.current.current));
  return text_strip(rest).empty() ? List<std::string>{} : List<std::string>{rest};
}

}  // namespace decorum::core
