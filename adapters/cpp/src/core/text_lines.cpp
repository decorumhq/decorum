// Generated from core/ by `lake exe render`. Don't edit it.

#include "core/text_lines.hpp"

#include "core/text_growing.hpp"
#include "core/text_tables.hpp"

namespace decorum::core {

DECORUM_APART static TextSlots text_slots_add(const TextSlots& s, const std::string& piece) {
  if (s.is_open && piece == "}") {
    return TextSlots{.done = text_growing_add(s.done, text_growing_text(s.tail))};
  }
  TextSlots next = s;
  next.tail = text_growing_add(s.tail, piece);
  next.is_open = s.is_open || piece == "{";
  return next;
}

DECORUM_APART static List<TextSlot> text_words_in(const std::string& text) {
  return text.empty() ? List<TextSlot>{} : List<TextSlot>{TextSlot{TextSlot::Words{.text = text}}};
}

DECORUM_APART List<TextSlot> text_slots(const std::string& line) {
  TextSlots s = prelude::fold<TextSlots>(prelude::pieces(line, "{}"), text_slots_add, TextSlots{});
  return prelude::append<TextSlot>(
    prelude::flat_map(
      text_growing_pieces(s.done),
      [&](const std::string& part) -> List<TextSlot> {
        std::string name = prelude::last(prelude::split(part, "{")).value_or("");
        return prelude::append<TextSlot>(
          text_words_in(
            prelude::take_text(
              prelude::minus(prelude::minus(prelude::length(part), prelude::length(name)), 1),
              part
            )
          ),
          List<TextSlot>{TextSlot{TextSlot::Value{.name = text_strip(name)}}}
        );
      }
    ),
    text_words_in(text_growing_text(s.tail))
  );
}

bool text_is_name(const std::string& text) {
  List<std::int64_t> all = text_codes(text);
  return prelude::map_some(
        prelude::first(all),
        [&](std::int64_t c) { return c == 95 || text_is_letter(c); }
      ).value_or(false) &&
      prelude::all(all, [&](std::int64_t c) { return c == 95 || text_is_spelled(c); });
}

std::string text_either(const List<std::string>& texts) {
  List<std::string> value = prelude::reverse(texts);
  if (value.empty()) {
    return "";
  }
  if (!value.empty() && prelude::drop(value, 1).empty()) {
    const std::string& one = value.front();
    return one;
  }
  if (!value.empty() && !prelude::drop(value, 1).empty() &&
      prelude::drop(prelude::drop(value, 1), 1).empty()) {
    const std::string& b = value.front();
    std::string a = prelude::drop(value, 1).front();
    return prelude::cat(a, " or ", b);
  }
  if (!value.empty()) {
    const std::string& last = value.front();
    List<std::string> before = prelude::drop(value, 1);
    return prelude::cat(prelude::join(prelude::reverse(before), ", "), ", or ", last);
  }
  prelude::unreachable();
}

std::string text_loose(const std::string& text) {
  return text_lower(text_one_line(text));
}

std::string text_spaced_once(const std::string& text) {
  List<std::int64_t> all = text_codes(text);
  const std::function<std::string(std::optional<std::int64_t>)> side = [&](std::optional<std::int64_t> c) -> std::string {
    return c.has_value() && text_is_blank(*c) ? " " : "";
  };
  std::string inner = text_one_line(text);
  return inner.empty()
    ? side(prelude::first(all))
    : prelude::cat(side(prelude::first(all)), inner, side(prelude::last(all)));
}

/// What a model has written behind its thoughts, if it starts with them.
static std::string text_without_thoughts(const std::string& text) {
  List<std::string> value = prelude::split(text, "<think>");
  if (!value.empty() && !prelude::drop(value, 1).empty()) {
    const std::string& before = value.front();
    std::string rest = prelude::drop_text(prelude::length(before) + 7, text);
    List<std::string> value2 = prelude::split(rest, "</think>");
    if (!value2.empty() && !prelude::drop(value2, 1).empty()) {
      const std::string& thoughts = value2.front();
      return text_strip(before).empty() ? prelude::drop_text(prelude::length(thoughts) + 8, rest) : text;
    }
    return text;
  }
  return text;
}

std::string text_one_word(const std::string& text) {
  return prelude::join(
    prelude::filter(
      prelude::chars(text_lower(text_strip(text_without_thoughts(text)))),
      [&](const std::string& c) { return 97 <= prelude::code_of(c) && prelude::code_of(c) <= 122; }
    ),
    ""
  );
}

}  // namespace decorum::core
