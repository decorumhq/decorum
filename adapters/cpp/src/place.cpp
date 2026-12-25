#include "place.hpp"

#include <algorithm>

namespace decorum {

// Place

std::string Place::path() const {
  if (!above_) return std::string(name_);
  if (name_.empty()) return prelude::cat(above_->path(), "[", static_cast<std::int64_t>(index_), "]");
  return prelude::cat(above_->path(), ".", name_);
}

void Place::refuse(std::string_view why) const { throw Refused(prelude::cat(path(), ": ", why)); }

const Json& Place::object() const {
  if (value_.kind != Json::Kind::fields) refuse("expected an object");
  return value_;
}

const Json& Place::needed(std::string_view name) const {
  const Json* found = object().find(name);
  if (!found) refuse(prelude::cat("the field \"", name, "\" is missing"));
  return *found;
}

void Place::only(std::initializer_list<std::string_view> names) const {
  for (const std::string& name : object().names) {
    if (std::find(names.begin(), names.end(), name) == names.end()) refuse(prelude::cat("there is no field \"", name, "\""));
  }
}

const std::string& Place::one_of(std::initializer_list<std::string_view> names) const {
  if (value_.kind == Json::Kind::text && std::find(names.begin(), names.end(), value_.text) != names.end()) return value_.text;
  std::string all;
  for (const std::string_view name : names) all += prelude::cat(all.empty() ? "" : " or ", "\"", name, "\"");
  refuse(prelude::cat("expected ", all));
}

const std::string& Place::kind(std::initializer_list<std::string_view> names) const {
  return Place(needed("kind"), this, "kind", 0).one_of(names);
}

// How to read values

/// The largest whole number that every language has exactly.
static constexpr std::int64_t most = (std::int64_t{1} << 53) - 1;

/// The number, if it's whole and not too large. `1.0` and `1e3` are whole numbers as well.
static std::optional<std::int64_t> whole(const std::string& text) {
  const bool negative = text[0] == '-';
  const std::size_t e = std::min(text.find_first_of("eE"), text.size());
  const std::size_t point = std::min(text.find('.'), e);
  std::string digits = text.substr(negative, point - negative);
  if (point < e) digits += text.substr(point + 1, e - point - 1);
  // How many zeros come after the digits. A large exponent only has to stay large.
  std::int64_t zeros = 0;
  for (const char c : text.substr(e)) {
    if ('0' <= c && c <= '9') zeros = std::min<std::int64_t>(zeros * 10 + (c - '0'), 1'000'000'000'000);
  }
  if (e + 1 < text.size() && text[e + 1] == '-') zeros = -zeros;
  if (point < e) zeros -= static_cast<std::int64_t>(e - point - 1);
  digits.erase(0, std::min(digits.find_first_not_of('0'), digits.size()));
  if (digits.empty()) return 0;
  for (; digits.back() == '0'; digits.pop_back()) zeros++;
  if (zeros < 0 || static_cast<std::int64_t>(digits.size()) + zeros > 16) return std::nullopt;
  digits.append(static_cast<std::size_t>(zeros), '0');
  const std::int64_t number = std::stoll(digits);
  if (number > most) return std::nullopt;
  return negative ? -number : number;
}

static std::int64_t from(std::int64_t least, const Place& at) {
  if (at.value().kind == Json::Kind::number) {
    const std::optional<std::int64_t> number = whole(at.value().text);
    if (number && *number >= least) return *number;
  }
  at.refuse(prelude::cat("expected a whole number from ", least, " to ", most));
}

std::int64_t read::nat(const Place& at) { return from(0, at); }
std::int64_t read::integer(const Place& at) { return from(-most, at); }

bool read::flag(const Place& at) {
  if (at.value().kind != Json::Kind::flag) at.refuse("expected true or false");
  return at.value().flag;
}

std::string read::text(const Place& at) {
  if (at.value().kind != Json::Kind::text) at.refuse("expected a text");
  return at.value().text;
}

// Writer

void Writer::raw(std::string_view json) {
  if (comma_) out_ += ',';
  out_ += json;
  comma_ = true;
}

void Writer::open(std::string_view mark) {
  raw(mark);
  comma_ = false;
}

void Writer::close(std::string_view mark) {
  comma_ = false;
  raw(mark);
}

void Writer::text(std::string_view text) {
  constexpr std::string_view hex = "0123456789abcdef";
  open("\"");
  for (const char c : text) {
    const auto byte = static_cast<unsigned char>(c);
    if (c == '"' || c == '\\') {
      out_ += '\\';
      out_ += c;
    } else if (c == '\n') {
      out_ += "\\n";
    } else if (byte < ' ') {
      out_ += "\\u00";
      out_ += hex[byte / 16];
      out_ += hex[byte % 16];
    } else {
      out_ += c;
    }
  }
  close("\"");
}

void Writer::kind(std::string_view name) {
  text("kind");
  out_ += ':';
  comma_ = false;
  text(name);
}

// How to write values

void write::raw(Writer& to, const std::string& json) { to.raw(json); }
void write::flag(Writer& to, bool flag) { to.raw(flag ? "true" : "false"); }
void write::number(Writer& to, std::int64_t number) { to.raw(std::to_string(number)); }
void write::text(Writer& to, const std::string& text) { to.text(text); }

}  // namespace decorum
