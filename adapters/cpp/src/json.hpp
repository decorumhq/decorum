// A JSON value, and how to read one.
#pragma once

#include <stdexcept>
#include <string>
#include <string_view>
#include <vector>

namespace decorum {

/// What's wrong with a JSON text or with a value in it.
class Refused : public std::runtime_error {
 public:
  using std::runtime_error::runtime_error;
};

struct Json {
  enum class Kind { none, flag, number, text, items, fields };

  Kind kind = Kind::none;
  bool flag = false;
  /// A text, or a number as it was written.
  std::string text = "";
  /// The items of a list, or the values of an object.
  std::vector<Json> items = {};
  /// The names of the fields of an object. No name occurs twice.
  std::vector<std::string> names = {};

  /// The value of a field, or null.
  const Json* find(std::string_view name) const;

  /// Reads one JSON value. Whatever isn't a code point becomes U+FFFD, such as halves of surrogate pairs.
  static Json parse(std::string_view text);
};

}  // namespace decorum
