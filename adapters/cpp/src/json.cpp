#include "json.hpp"

#include <algorithm>
#include <cstddef>
#include <cstdint>
#include <map>
#include <utility>

#include "prelude.hpp"

namespace decorum {

const Json* Json::find(std::string_view name) const {
  const auto at = std::find(names.begin(), names.end(), name);
  return at == names.end() ? nullptr : &items[static_cast<std::size_t>(at - names.begin())];
}

namespace {

/// How many lists and objects can be inside of each other, so that nobody can use up the stack.
constexpr int deepest = 128;

constexpr std::string_view replacement = "\xEF\xBF\xBD";

class Parser {
 public:
  explicit Parser(std::string_view text) : text_(text) {}

  Json whole() {
    Json out;
    value(out, 0);
    space();
    if (at_ < text_.size()) refuse("there's something after the JSON value");
    return out;
  }

 private:
  std::string_view text_;
  std::size_t at_ = 0;

  [[noreturn]] void refuse(std::string_view why) const {
    throw Refused(prelude::cat(why, ", at byte ", static_cast<std::int64_t>(at_)));
  }

  /// The next byte, or 0 at the end.
  char peek() const { return at_ < text_.size() ? text_[at_] : '\0'; }

  void space() {
    while (peek() == ' ' || peek() == '\n' || peek() == '\r' || peek() == '\t') at_++;
  }

  bool eat(char mark) {
    space();
    if (peek() != mark) return false;
    at_++;
    return true;
  }

  void word(std::string_view word) {
    if (text_.substr(at_, word.size()) != word) refuse("this isn't JSON");
    at_ += word.size();
  }

  void value(Json& out, int deep) {
    if (deep > deepest) refuse("there are too many lists and objects inside of each other");
    space();
    switch (peek()) {
      case 'n':
        return word("null");
      case 't':
      case 'f':
        out.kind = Json::Kind::flag;
        out.flag = peek() == 't';
        return word(out.flag ? "true" : "false");
      case '"':
        out.kind = Json::Kind::text;
        return string(out.text);
      case '[':
        return items(out, deep);
      case '{':
        return fields(out, deep);
      default:
        return number(out);
    }
  }

  /// Whether there's another item, after a comma.
  bool more(char end) {
    if (eat(end)) return false;
    if (!eat(',')) refuse("expected a comma");
    return true;
  }

  void items(Json& out, int deep) {
    out.kind = Json::Kind::items;
    at_++;
    if (eat(']')) return;
    do {
      value(out.items.emplace_back(), deep + 1);
    } while (more(']'));
  }

  void fields(Json& out, int deep) {
    out.kind = Json::Kind::fields;
    at_++;
    if (eat('}')) return;
    // If there are two fields with one name, the last one counts.
    std::map<std::string, std::size_t> places;
    do {
      const std::size_t place = field(out, places);
      if (!eat(':')) refuse("expected a colon");
      out.items[place] = Json();
      value(out.items[place], deep + 1);
    } while (more('}'));
  }

  /// Reads the name of a field, and finds the place for its value.
  std::size_t field(Json& out, std::map<std::string, std::size_t>& places) {
    space();
    if (peek() != '"') refuse("a field needs a name");
    std::string name;
    string(name);
    const auto [place, isNew] = places.try_emplace(name, out.items.size());
    if (isNew) {
      out.names.push_back(std::move(name));
      out.items.emplace_back();
    }
    return place->second;
  }

  std::size_t digits() {
    const std::size_t start = at_;
    while ('0' <= peek() && peek() <= '9') at_++;
    return at_ - start;
  }

  void number(Json& out) {
    const std::size_t start = at_;
    if (peek() == '-') at_++;
    const bool zero = peek() == '0';
    const std::size_t whole = digits();
    bool fits = whole > 0 && !(zero && whole > 1);
    if (peek() == '.') {
      at_++;
      fits = digits() > 0 && fits;
    }
    if (peek() == 'e' || peek() == 'E') {
      at_++;
      if (peek() == '+' || peek() == '-') at_++;
      fits = digits() > 0 && fits;
    }
    if (!fits) refuse("this isn't JSON");
    out.kind = Json::Kind::number;
    out.text = text_.substr(start, at_ - start);
  }

  void string(std::string& out) {
    at_++;
    while (true) {
      const auto byte = static_cast<unsigned char>(peek());
      if (byte < ' ') refuse("this text has no end");
      if (byte == '"') {
        at_++;
        return;
      }
      if (byte == '\\') {
        at_++;
        escaped(out);
      } else if (byte < 0x80) {
        out += text_[at_++];
      } else {
        const std::size_t width = codePoint();
        out += width == 0 ? replacement : text_.substr(at_, width);
        at_ += std::max<std::size_t>(width, 1);
      }
    }
  }

  /// How many bytes the code point has that begins here, or 0 if these bytes aren't one.
  std::size_t codePoint() const {
    const auto byte = [&](std::size_t i) { return at_ + i < text_.size() ? static_cast<unsigned char>(text_[at_ + i]) : 0U; };
    const unsigned first = byte(0);
    const std::size_t width = first < 0xC2 ? 0 : first < 0xE0 ? 2 : first < 0xF0 ? 3 : first < 0xF5 ? 4 : 0;
    for (std::size_t i = 1; i < width; i++) {
      if ((byte(i) & 0xC0) != 0x80) return 0;
    }
    // Longer than it has to be, half of a surrogate pair, or after the last code point.
    if ((first == 0xE0 && byte(1) < 0xA0) || (first == 0xED && byte(1) >= 0xA0)) return 0;
    if ((first == 0xF0 && byte(1) < 0x90) || (first == 0xF4 && byte(1) >= 0x90)) return 0;
    return width;
  }

  std::int64_t unit() {
    std::int64_t out = 0;
    for (int i = 0; i < 4; i++, at_++) {
      const char c = peek();
      const int digit = '0' <= c && c <= '9'   ? c - '0'
                        : 'a' <= c && c <= 'f' ? c - 'a' + 10
                        : 'A' <= c && c <= 'F' ? c - 'A' + 10
                                               : -1;
      if (digit < 0) refuse("expected four digits");
      out = out * 16 + digit;
    }
    return out;
  }

  void escaped(std::string& out) {
    constexpr std::string_view marks = "\"\\/bfnrt";
    constexpr std::string_view meant = "\"\\/\b\f\n\r\t";
    const char mark = peek();
    at_++;
    if (mark != 'u') {
      const std::size_t i = marks.find(mark);
      if (i == std::string_view::npos) refuse("unknown escape");
      out += meant[i];
      return;
    }
    const std::int64_t first = unit();
    if (first < 0xD800 || first >= 0xE000) {
      out += prelude::char_of(first);
      return;
    }
    if (first < 0xDC00 && text_.substr(at_, 2) == "\\u") {
      const std::size_t before = at_;
      at_ += 2;
      const std::int64_t second = unit();
      if (0xDC00 <= second && second < 0xE000) {
        out += prelude::char_of(0x10000 + (first - 0xD800) * 0x400 + (second - 0xDC00));
        return;
      }
      at_ = before;
    }
    out += replacement;
  }
};

}  // namespace

Json Json::parse(std::string_view text) { return Parser(text).whole(); }

}  // namespace decorum
