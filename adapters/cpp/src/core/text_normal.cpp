// Generated from core/ by `lake exe render`. Don't edit it.

#include "core/text_normal.hpp"

#include "core/text_growing.hpp"
#include "core/text_tables.hpp"

namespace decorum::core {

/// The parts of a code point. Those of Korean syllables are computed.
DECORUM_APART static List<std::int64_t> text_parts_of(std::int64_t c) {
  if (44032 <= c && c <= 55203) {
    std::int64_t i = prelude::minus(c, 44032);
    List<std::int64_t> start = List<std::int64_t>{
      4352 + prelude::div(i, 588),
      4449 + prelude::div(prelude::mod(i, 588), 28)
    };
    return prelude::mod(i, 28) == 0
      ? start
      : prelude::append<std::int64_t>(start, List<std::int64_t>{4519 + prelude::mod(i, 28)});
  }
  List<std::int64_t> value = text_mapping_get(text_decomposed(), c);
  if (value.empty()) {
    return List<std::int64_t>{c};
  }
  return value;
}

/// Finds `b` in a list of pairs, and returns what stands behind it.
static std::optional<std::int64_t> text_behind(std::int64_t b, const List<std::int64_t>& pairs) {
  return prelude::fold<std::pair<std::optional<std::int64_t>, std::optional<std::int64_t>>>(
    pairs,
    [&](std::pair<std::optional<std::int64_t>, std::optional<std::int64_t>> found, std::int64_t x) -> std::pair<std::optional<std::int64_t>, std::optional<std::int64_t>> {
      if (!found.second.has_value()) {
        const std::optional<std::int64_t> result = found.first;
        return std::pair<std::optional<std::int64_t>, std::optional<std::int64_t>>{
          result,
          std::optional<std::int64_t>(x)
        };
      }
      if (found.second.has_value()) {
        const std::optional<std::int64_t> result = found.first;
        const std::int64_t second = *found.second;
        return std::pair<std::optional<std::int64_t>, std::optional<std::int64_t>>{
          second == b ? std::optional<std::int64_t>(x) : result,
          std::optional<std::int64_t>()
        };
      }
      prelude::unreachable();
    },
    std::pair<std::optional<std::int64_t>, std::optional<std::int64_t>>{
      std::optional<std::int64_t>(),
      std::optional<std::int64_t>()
    }
  ).first;
}

/// The code point that two of them combine to.
static std::optional<std::int64_t> text_combined(std::int64_t a, std::int64_t b) {
  if (4352 <= a && a <= 4370 && 4449 <= b && b <= 4469) {
    return std::optional<std::int64_t>(44032 + (prelude::minus(a, 4352) * 21 + prelude::minus(b, 4449)) * 28);
  }
  if (44032 <= a && a <= 55203 && prelude::mod(prelude::minus(a, 44032), 28) == 0 && 4520 <= b && b <= 4546) {
    return std::optional<std::int64_t>(a + prelude::minus(b, 4519));
  }
  return text_behind(b, text_mapping_get(text_paired(), a));
}

/// Combines the base with those marks for which there's a code point. A mark behind another one of the same order stays as it is.
DECORUM_APART static TextNormal text_normal_combine(const TextNormal& n) {
  TextNormal next = n;
  next.marks = List<TextMark>{};
  return prelude::fold<TextNormal>(
    n.marks,
    [&](const TextNormal& n2, const TextMark& mark) -> TextNormal {
      std::optional<std::int64_t> value = prelude::any(
        n2.marks,
        [&](const TextMark& x) { return x.order == mark.order; }
      )
        ? std::optional<std::int64_t>()
        : prelude::and_then(
          n2.base,
          [&](std::int64_t b) -> std::optional<std::int64_t> { return text_combined(b, mark.code); }
        );
      if (value.has_value()) {
        const std::int64_t b = *value;
        TextNormal next2 = n2;
        next2.base = std::optional<std::int64_t>(b);
        return next2;
      }
      TextNormal next2 = n2;
      next2.marks = prelude::append<TextMark>(n2.marks, List<TextMark>{mark});
      return next2;
    },
    next
  );
}

/// The text so far, with the open character.
DECORUM_APART static TextGrowing text_normal_closed(const TextNormal& n) {
  TextNormal n2 = text_normal_combine(n);
  return text_growing_add(
    n2.done,
    prelude::join(
      prelude::map(
        prelude::append<std::int64_t>(
          prelude::list_of(n2.base),
          prelude::map(n2.marks, [&](const TextMark& m) -> std::int64_t { return m.code; })
        ),
        [&](std::int64_t c) -> std::string { return prelude::char_of(c); }
      ),
      ""
    )
  );
}

/// Real characters have a few marks at most. Behind 30 of them, the next one starts again, because putting thousands in order would
/// take minutes. Unicode has the same limit for texts that are read bit by bit (UAX 15).
static const std::int64_t& text_most_marks() {
  static const std::int64_t it = 30;
  return it;
}

DECORUM_APART static TextNormal text_normal_add(const TextNormal& n, std::int64_t c) {
  std::int64_t order = prelude::first(text_mapping_get(text_order(), c)).value_or(0);
  if (order == 0) {
    TextNormal last = text_normal_combine(n);
    std::optional<std::int64_t> value = last.marks.empty()
      ? prelude::and_then(
        last.base,
        [&](std::int64_t b) -> std::optional<std::int64_t> { return text_combined(b, c); }
      )
      : std::optional<std::int64_t>();
    if (value.has_value()) {
      const std::int64_t b = *value;
      TextNormal next = last;
      next.base = std::optional<std::int64_t>(b);
      return next;
    }
    return TextNormal{.done = text_normal_closed(n), .base = std::optional<std::int64_t>(c)};
  }
  if (text_most_marks() <= prelude::size(n.marks)) {
    return TextNormal{
      .done = text_normal_closed(n),
      .marks = List<TextMark>{TextMark{.code = c, .order = order}}
    };
  }
  List<TextMark> before = prelude::take_while(n.marks, [&](const TextMark& x) { return x.order <= order; });
  TextNormal next = n;
  next.marks = prelude::append<TextMark>(
    before,
    List<TextMark>{TextMark{.code = c, .order = order}},
    prelude::drop(n.marks, prelude::size(before))
  );
  return next;
}

std::string text_normal(const std::string& text) {
  List<std::int64_t> all = text_codes(text);
  if (prelude::any(
    all,
    [&](std::int64_t c) { return 160 <= c && text_digit_at(text_word_rows(), text_word_class(c) + 2) == 1; }
  )) {
    return text_growing_text(
      text_normal_closed(
        prelude::fold<TextNormal>(prelude::flat_map(all, text_parts_of), text_normal_add, TextNormal{})
      )
    );
  }
  return text;
}

}  // namespace decorum::core
