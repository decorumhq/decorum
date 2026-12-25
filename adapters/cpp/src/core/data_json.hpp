// Generated from core/ by `lake exe render`. Don't edit it.

// # JSON
//
// Agents, notes from the model, and values of the application are JSON. It's read and written here, so that every language gets the same
// values and the same messages for mistakes.
//
// Objects keep the order of the author. Numbers keep all their digits. A name that occurs twice in an object is kept twice, and
// `Json.get` finds the last one, as in JavaScript. What can't be read is an error, and nothing is left out.
#pragma once

#include "core/text_growing.hpp"
#include "prelude.hpp"

namespace decorum::core {

/// A JSON value.
struct Json_ {
  struct Null;
  struct Bool;
  struct Num;
  struct Str;
  struct List;
  struct Obj;

  Far<std::variant<Null, Bool, Num, Str, List, Obj>> value;

  bool operator==(const Json_& x) const;
};

struct Json_::Null {
  bool operator==(const Null&) const = default;
};

struct Json_::Bool {
  bool value;

  bool operator==(const Bool&) const = default;
};

/// The number as JavaScript writes it. See `Numeral`.
struct Json_::Num {
  std::string text;

  bool operator==(const Num&) const = default;
};

struct Json_::Str {
  std::string text;

  bool operator==(const Str&) const = default;
};

struct Json_::List {
  decorum::List<Json_> items;

  bool operator==(const List&) const = default;
};

struct Json_::Obj {
  decorum::List<std::pair<std::string, Json_>> fields;

  bool operator==(const Obj&) const = default;
};

inline bool Json_::operator==(const Json_& x) const {
  return value == x.value;
}

/// The JSON text, without spaces, as `JSON.stringify` writes it.
std::string json_text(const Json_& json);

/// A JSON text that is the same for every order of the fields, for hashes and to compare values.
std::string json_sorted(const Json_& json);

/// Whether two values are the same. The order of the fields makes no difference.
bool json_same(const Json_& a, const Json_& b);

/// The fields of an object, or none for anything else.
List<std::pair<std::string, Json_>> json_fields(const Json_& json);

/// The field with this name. If there are several, it's the last one.
std::optional<Json_> json_get(const Json_& json, const std::string& name);

/// The items of a list, or none for anything else.
List<Json_> json_items(const Json_& json);

/// Whether it's a list.
bool json_is_list(const Json_& json);

/// Whether it's an object.
bool json_is_object(const Json_& json);

/// The text, or `std::nullopt` for anything else.
std::optional<std::string> json_as_text(const Json_& json);

/// `true` or `false`, or `std::nullopt` for anything else.
std::optional<bool> json_as_bool(const Json_& json);

/// A number in ten-thousandths, rounded, or `std::nullopt` if it isn't a number or too large to be compared exactly.
std::optional<std::int64_t> json_fixed(const Json_& json);

/// A whole number, or `std::nullopt` for anything else.
std::optional<std::int64_t> json_as_int(const Json_& json);

/// A number from a JSON text the way it's kept in `Json_::Num`. The adapters read some JSON by themselves, and use this for the numbers there.
std::string json_number(const std::string& written);

/// A whole number as JSON.
Json_ json_of_int(std::int64_t value);

/// A name that occurs twice in the same object, here or further inside.
std::optional<std::string> json_twice(const Json_& json);

/// What was read, or why the text isn't JSON.
struct JsonReading {
  struct Value {
    Json_ json;

    bool operator==(const Value&) const = default;
  };

  struct Wrong {
    std::string why;

    bool operator==(const Wrong&) const = default;
  };

  std::variant<Value, Wrong> value;

  bool operator==(const JsonReading&) const = default;
};

/// What has to come next.
enum class JsonExpects {
  value,
  value_or_end,
  name,
  name_or_end,
  colon,
  comma_or_end,
  /// Behind the end only spaces can come.
  nothing,
};

/// A list or an object that is still open. The items of a list have an empty name. They're collected in blocks, like the pieces of a
/// `TextGrowing`.
struct JsonFrame {
  bool is_list;
  List<List<List<std::pair<std::string, Json_>>>> full = {};
  List<List<std::pair<std::string, Json_>>> blocks = {};
  List<std::pair<std::string, Json_>> recent = {};
  /// The name of the field that comes next.
  std::string name = "";

  bool operator==(const JsonFrame&) const = default;
};

JsonFrame json_frame_add(const JsonFrame& f, const Json_& json);

List<std::pair<std::string, Json_>> json_frame_fields(const JsonFrame& f);

/// A JSON text that is read token by token.
struct JsonReader {
  JsonExpects expects = JsonExpects::value;
  /// The lists and objects around this place, the innermost first.
  List<JsonFrame> frames = {};
  Json_ result = Json_{Json_::Null{}};
  /// The first mistake.
  std::string wrong = "";

  bool operator==(const JsonReader&) const = default;
};

/// A text with backslashes that is read piece by piece.
struct JsonSpelled {
  TextGrowing text = TextGrowing{};
  /// Whether the last piece was a backslash that belongs to the next one.
  bool open = false;
  /// The first half of a character that is written as two, such as `\ud83d\ude00`. 0 if there's none.
  std::int64_t half = 0;
  std::string wrong = "";

  bool operator==(const JsonSpelled&) const = default;
};

/// Reads a JSON text.
JsonReading json_read(const std::string& text);

}  // namespace decorum::core
