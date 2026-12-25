#include "prelude.hpp"

namespace decorum::prelude {

std::string join(const List<std::string>& texts, std::string_view mark) {
  std::string out;
  for (const std::string& text : texts) {
    if (&text != texts.begin()) out += mark;
    out += text;
  }
  return out;
}

List<std::string> split(const std::string& text, std::string_view mark) {
  if (mark.empty()) return {text};
  std::vector<std::string> out;
  std::size_t from = 0;
  for (std::size_t at = 0; (at = text.find(mark, from)) != std::string::npos; from = at + mark.size()) {
    out.push_back(text.substr(from, at - from));
  }
  out.push_back(text.substr(from));
  return List<std::string>(std::move(out));
}

std::string lower(std::string text) {
  for (char& c : text) {
    if ('A' <= c && c <= 'Z') c = static_cast<char>(c + ('a' - 'A'));
  }
  return text;
}

std::string trim(const std::string& text) {
  constexpr std::string_view blank = " \t\n\r";
  const std::size_t from = text.find_first_not_of(blank);
  if (from == std::string::npos) return "";
  return text.substr(from, text.find_last_not_of(blank) - from + 1);
}

/// How many bytes the code point has that begins with this one.
static std::size_t width(char first) {
  const auto byte = static_cast<unsigned char>(first);
  return byte < 0x80 ? 1 : byte < 0xE0 ? 2 : byte < 0xF0 ? 3 : 4;
}

List<std::string> chars(const std::string& text) {
  std::vector<std::string> out;
  out.reserve(text.size());
  for (std::size_t at = 0; at < text.size(); at += out.back().size()) out.push_back(text.substr(at, width(text[at])));
  return List<std::string>(std::move(out));
}

std::int64_t code_of(const std::string& text) {
  if (text.empty()) return 0;
  const std::size_t bytes = std::min(width(text[0]), text.size());
  // The first byte says how many there are, and has the first bits.
  std::int64_t code = static_cast<unsigned char>(text[0]);
  if (bytes > 1) code &= 0x7F >> bytes;
  for (std::size_t i = 1; i < bytes; i++) code = code * 64 + (static_cast<unsigned char>(text[i]) & 0x3F);
  return code;
}

std::string char_of(std::int64_t code) {
  if (code > 0x10FFFF || (0xD800 <= code && code < 0xE000)) code = 0;
  const auto byte = [](std::int64_t bits) { return static_cast<char>(static_cast<unsigned char>(bits)); };
  const auto next = [&](int shift) { return byte(0x80 | ((code >> shift) & 0x3F)); };
  if (code < 0x80) return {byte(code)};
  if (code < 0x800) return {byte(0xC0 | (code >> 6)), next(0)};
  if (code < 0x10000) return {byte(0xE0 | (code >> 12)), next(6), next(0)};
  return {byte(0xF0 | (code >> 18)), next(12), next(6), next(0)};
}

std::int64_t length(std::string_view text) {
  return std::count_if(text.begin(), text.end(), [](char c) { return (static_cast<unsigned char>(c) & 0xC0) != 0x80; });
}

/// Where the code point number `n` starts, or the size of the text if it has fewer.
static std::size_t place(std::int64_t n, std::string_view text) {
  std::size_t at = 0;
  for (std::int64_t i = 0; i < n && at < text.size(); i++) at += width(text[at]);
  return std::min(at, text.size());
}

std::string take_text(std::int64_t n, const std::string& text) { return text.substr(0, place(n, text)); }
std::string drop_text(std::int64_t n, const std::string& text) { return text.substr(place(n, text)); }

List<std::string> pieces(std::string_view text, std::string_view marks) {
  std::vector<std::string> out;
  std::size_t from = 0;
  for (std::size_t at = 0, next = 0; at < text.size(); at = next) {
    next = std::min(at + width(text[at]), text.size());
    if (!has(marks, text.substr(at, next - at))) continue;
    if (from < at) out.emplace_back(text.substr(from, at - from));
    out.emplace_back(text.substr(at, next - at));
    from = next;
  }
  if (from < text.size()) out.emplace_back(text.substr(from));
  return List<std::string>(std::move(out));
}

List<std::string> tokens(std::string_view json) {
  constexpr std::string_view marks = "{}[]:,";
  const auto is_control = [&](std::size_t at) { return static_cast<unsigned char>(json[at]) < 32; };
  std::vector<std::string> out;
  for (std::size_t from = 0, at = 0; from < json.size(); from = at) {
    at = from + 1;
    if (json[from] == '"') {
      // It ends behind the next quote, or in front of a control character.
      while (at < json.size() && json[at] != '"' && !is_control(at)) {
        at += json[at] == '\\' && at + 1 < json.size() && !is_control(at + 1) ? 2 : 1;
      }
      if (at < json.size() && json[at] == '"') at++;
    } else if (marks.find(json[from]) == std::string_view::npos) {
      at = std::min(json.find_first_of("\"{}[]:,", at), json.size());
    }
    out.emplace_back(json.substr(from, at - from));
  }
  return List<std::string>(std::move(out));
}

std::string quote(std::string_view text) {
  constexpr std::string_view digits = "0123456789abcdef";
  std::string out = "\"";
  out.reserve(text.size() + 2);
  for (const char c : text) {
    switch (c) {
      case '"': out += "\\\""; break;
      case '\\': out += "\\\\"; break;
      case '\n': out += "\\n"; break;
      case '\r': out += "\\r"; break;
      case '\t': out += "\\t"; break;
      case '\b': out += "\\b"; break;
      case '\f': out += "\\f"; break;
      default:
        if (const auto byte = static_cast<unsigned char>(c); byte < 32) {
          out += "\\u00";
          out += digits[byte / 16];
          out += digits[byte % 16];
        } else {
          out += c;
        }
    }
  }
  return out += '"';
}

List<std::string> sorted(const List<std::string>& texts) {
  std::vector<std::string> out(texts.begin(), texts.end());
  std::sort(out.begin(), out.end());
  return List<std::string>(std::move(out));
}

}  // namespace decorum::prelude
