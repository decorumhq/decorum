// Generated from core/ by `lake exe render`. Don't edit it.

#include "core/data_json.hpp"

#include "core/text_growing.hpp"
#include "core/text_tables.hpp"
#include "core/data_numeral.hpp"

namespace decorum::core {

std::string json_text(const Json_& json) {
  if (prelude::is<Json_::Null>(json)) {
    return "null";
  } else if (const auto* it = prelude::get<Json_::Bool>(json)) {
    const bool value = it->value;
    return value ? "true" : "false";
  } else if (const auto* it = prelude::get<Json_::Num>(json)) {
    const std::string& text = it->text;
    return text;
  } else if (const auto* it = prelude::get<Json_::Str>(json)) {
    const std::string& text = it->text;
    return prelude::quote(text);
  } else if (const auto* it = prelude::get<Json_::List>(json)) {
    const List<Json_>& items = it->items;
    return prelude::cat(
      "[",
      prelude::join(
        prelude::map(items, [&](const Json_& item) -> std::string { return json_text(item); }),
        ","
      ),
      "]"
    );
  } else if (const auto* it = prelude::get<Json_::Obj>(json)) {
    const List<std::pair<std::string, Json_>>& fields = it->fields;
    return prelude::cat(
      "{",
      prelude::join(
        prelude::map(
          fields,
          [&](const std::pair<std::string, Json_>& field) -> std::string {
            return prelude::cat(prelude::quote(field.first), ":", json_text(field.second));
          }
        ),
        ","
      ),
      "}"
    );
  } else {
    prelude::unreachable();
  }
}

std::string json_sorted(const Json_& json) {
  if (const auto* it = prelude::get<Json_::List>(json)) {
    const List<Json_>& items = it->items;
    return prelude::cat(
      "[",
      prelude::join(
        prelude::map(items, [&](const Json_& item) -> std::string { return json_sorted(item); }),
        ","
      ),
      "]"
    );
  } else if (const auto* it = prelude::get<Json_::Obj>(json)) {
    const List<std::pair<std::string, Json_>>& fields = it->fields;
    return prelude::cat(
      "{",
      prelude::join(
        prelude::sorted(
          prelude::map(
            fields,
            [&](const std::pair<std::string, Json_>& field) -> std::string {
              return prelude::cat(prelude::quote(field.first), ":", json_sorted(field.second));
            }
          )
        ),
        ","
      ),
      "}"
    );
  } else {
    return json_text(json);
  }
}

bool json_same(const Json_& a, const Json_& b) {
  return json_sorted(a) == json_sorted(b);
}

DECORUM_APART List<std::pair<std::string, Json_>> json_fields(const Json_& json) {
  if (prelude::is<Json_::Obj>(json)) {
    const List<std::pair<std::string, Json_>>& fields = prelude::as<Json_::Obj>(json).fields;
    return fields;
  }
  return List<std::pair<std::string, Json_>>{};
}

DECORUM_APART std::optional<Json_> json_get(const Json_& json, const std::string& name) {
  return prelude::map_some(
    prelude::find(
      prelude::reverse(json_fields(json)),
      [&](const std::pair<std::string, Json_>& field) { return field.first == name; }
    ),
    [&](const std::pair<std::string, Json_>& field) -> Json_ { return field.second; }
  );
}

DECORUM_APART List<Json_> json_items(const Json_& json) {
  if (prelude::is<Json_::List>(json)) {
    const List<Json_>& items = prelude::as<Json_::List>(json).items;
    return items;
  }
  return List<Json_>{};
}

bool json_is_list(const Json_& json) {
  return prelude::is<Json_::List>(json);
}

bool json_is_object(const Json_& json) {
  return prelude::is<Json_::Obj>(json);
}

DECORUM_APART std::optional<std::string> json_as_text(const Json_& json) {
  if (prelude::is<Json_::Str>(json)) {
    const std::string& text = prelude::as<Json_::Str>(json).text;
    return std::optional<std::string>(text);
  }
  return std::optional<std::string>();
}

std::optional<bool> json_as_bool(const Json_& json) {
  if (prelude::is<Json_::Bool>(json)) {
    const bool value = prelude::as<Json_::Bool>(json).value;
    return std::optional<bool>(value);
  }
  return std::optional<bool>();
}

std::optional<std::int64_t> json_fixed(const Json_& json) {
  if (prelude::is<Json_::Num>(json)) {
    const std::string& text = prelude::as<Json_::Num>(json).text;
    return prelude::and_then(numeral_read(text), numeral_fixed);
  }
  return std::optional<std::int64_t>();
}

std::optional<std::int64_t> json_as_int(const Json_& json) {
  if (prelude::is<Json_::Num>(json)) {
    const std::string& text = prelude::as<Json_::Num>(json).text;
    std::string digits = prelude::take_text(1, text) == "-" ? prelude::drop_text(1, text) : text;
    if (only_digits(digits) && prelude::length(digits) <= 16 && digits_of(digits) <= largest()) {
      return std::optional<std::int64_t>(digits == text ? digits_of(digits) : -digits_of(digits));
    }
    return std::optional<std::int64_t>();
  }
  return std::optional<std::int64_t>();
}

std::string json_number(const std::string& written) {
  return prelude::map_some(numeral_read(written), numeral_text).value_or(written);
}

DECORUM_APART Json_ json_of_int(std::int64_t value) {
  return Json_{Json_::Num{.text = std::to_string(value)}};
}

DECORUM_APART std::optional<std::string> json_twice(const Json_& json) {
  if (const auto* it = prelude::get<Json_::List>(json)) {
    const List<Json_>& items = it->items;
    return prelude::first(
      prelude::filter_map(
        items,
        [&](const Json_& item) -> std::optional<std::string> { return json_twice(item); }
      )
    );
  } else if (const auto* it = prelude::get<Json_::Obj>(json)) {
    const List<std::pair<std::string, Json_>>& fields = it->fields;
    List<std::string> names = prelude::sorted(
      prelude::map(
        fields,
        [&](const std::pair<std::string, Json_>& field) -> std::string { return field.first; }
      )
    );
    std::pair<std::optional<std::string>, std::optional<std::string>> found = prelude::fold<std::pair<std::optional<std::string>, std::optional<std::string>>>(
      names,
      [&](const std::pair<std::optional<std::string>, std::optional<std::string>>& x, const std::string& name) -> std::pair<std::optional<std::string>, std::optional<std::string>> {
        const std::optional<std::string>& before = x.first;
        const std::optional<std::string>& found2 = x.second;
        return std::pair<std::optional<std::string>, std::optional<std::string>>{
          std::optional<std::string>(name),
          before == std::optional<std::string>(name) ? std::optional<std::string>(name) : found2
        };
      },
      std::pair<std::optional<std::string>, std::optional<std::string>>{
        std::optional<std::string>(),
        std::optional<std::string>()
      }
    );
    return prelude::either(
      found.second,
      [&] { return prelude::first(
        prelude::filter_map(
          fields,
          [&](const std::pair<std::string, Json_>& field) -> std::optional<std::string> {
            return json_twice(field.second);
          }
        )
      ); }
    );
  } else {
    return std::optional<std::string>();
  }
}

/// How deep lists and objects can be inside each other. The stack of some languages is small.
static const std::int64_t& json_deepest() {
  static const std::int64_t it = 100;
  return it;
}

/// How many code points a text can have.
static const std::int64_t& json_longest() {
  static const std::int64_t it = 10000000;
  return it;
}

DECORUM_APART JsonFrame json_frame_add(const JsonFrame& f, const Json_& json) {
  if (prelude::size(f.recent) < 64) {
    JsonFrame next = f;
    next.recent = prelude::append<std::pair<std::string, Json_>>(
      f.recent,
      List<std::pair<std::string, Json_>>{std::pair<std::string, Json_>{f.name, json}}
    );
    return next;
  }
  if (prelude::size(f.blocks) < 64) {
    JsonFrame next = f;
    next.blocks = prelude::append<List<std::pair<std::string, Json_>>>(
      f.blocks,
      List<List<std::pair<std::string, Json_>>>{f.recent}
    );
    next.recent = List<std::pair<std::string, Json_>>{std::pair<std::string, Json_>{f.name, json}};
    return next;
  }
  JsonFrame next = f;
  next.full = prelude::append<List<List<std::pair<std::string, Json_>>>>(
    f.full,
    List<List<List<std::pair<std::string, Json_>>>>{f.blocks}
  );
  next.blocks = List<List<std::pair<std::string, Json_>>>{f.recent};
  next.recent = List<std::pair<std::string, Json_>>{std::pair<std::string, Json_>{f.name, json}};
  return next;
}

DECORUM_APART List<std::pair<std::string, Json_>> json_frame_fields(const JsonFrame& f) {
  return prelude::append<std::pair<std::string, Json_>>(
    prelude::flat_map(
      prelude::append<List<std::pair<std::string, Json_>>>(
        prelude::flat_map(
          f.full,
          [&](const List<List<std::pair<std::string, Json_>>>& blocks) -> List<List<std::pair<std::string, Json_>>> {
            return blocks;
          }
        ),
        f.blocks
      ),
      [&](const List<std::pair<std::string, Json_>>& block) -> List<std::pair<std::string, Json_>> {
        return block;
      }
    ),
    f.recent
  );
}

DECORUM_APART static JsonReader json_reader_stop(const JsonReader& r, const std::string& why) {
  JsonReader next = r;
  next.wrong = why;
  return next;
}

/// Takes a value that is complete.
DECORUM_APART static JsonReader json_reader_take(const JsonReader& r, const Json_& json) {
  if (r.frames.empty()) {
    JsonReader next = r;
    next.expects = JsonExpects::nothing;
    next.result = json;
    return next;
  }
  const JsonFrame& frame = r.frames.front();
  List<JsonFrame> outer = prelude::drop(r.frames, 1);
  JsonReader next = r;
  next.expects = JsonExpects::comma_or_end;
  next.frames = prelude::append<JsonFrame>(List<JsonFrame>{json_frame_add(frame, json)}, outer);
  return next;
}

/// Whether a value can come next.
static bool json_reader_wants(const JsonReader& r) {
  return r.expects == JsonExpects::value || r.expects == JsonExpects::value_or_end;
}

/// Opens a list or an object.
DECORUM_APART static JsonReader json_reader_enter(const JsonReader& r, bool is_list) {
  if (json_deepest() <= prelude::size(r.frames)) {
    return json_reader_stop(
      r,
      prelude::cat("it has more than ", json_deepest(), " lists and objects inside each other")
    );
  }
  JsonReader next = r;
  next.expects = is_list ? JsonExpects::value_or_end : JsonExpects::name_or_end;
  next.frames = prelude::append<JsonFrame>(List<JsonFrame>{JsonFrame{.is_list = is_list}}, r.frames);
  return next;
}

/// The value that a word stands for.
DECORUM_APART static std::optional<Json_> json_word(const std::string& text) {
  if (text == "true") {
    return std::optional<Json_>(Json_{Json_::Bool{.value = true}});
  }
  return text == "false"
    ? std::optional<Json_>(Json_{Json_::Bool{.value = false}})
    : text == "null"
      ? std::optional<Json_>(Json_{Json_::Null{}})
      : prelude::map_some(
        numeral_read(text),
        [&](const Numeral& n) -> Json_ { return Json_{Json_::Num{.text = numeral_text(n)}}; }
      );
}

/// A token in an error message, with its first 40 code points.
static std::string json_shown(const std::string& token) {
  return prelude::quote(prelude::take_text(40, token));
}

static std::string json_misplaced(const std::string& token) {
  return prelude::cat("there's a ", json_shown(token), " where it can't be");
}

/// The number that four hexadecimal digits stand for, or `std::nullopt`.
static std::optional<std::int64_t> json_hex(const std::string& digits) {
  if (prelude::length(digits) != 4) {
    return std::optional<std::int64_t>();
  }
  return prelude::fold<std::optional<std::int64_t>>(
    text_codes(digits),
    [&](std::optional<std::int64_t> n, std::int64_t c) -> std::optional<std::int64_t> {
      return prelude::and_then(
        n,
        [&](std::int64_t n2) -> std::optional<std::int64_t> {
          return is_digit(c)
            ? std::optional<std::int64_t>(n2 * 16 + prelude::minus(c, 48))
            : 65 <= c && c <= 70
              ? std::optional<std::int64_t>(n2 * 16 + prelude::minus(c, 55))
              : 97 <= c && c <= 102
                ? std::optional<std::int64_t>(n2 * 16 + prelude::minus(c, 87))
                : std::optional<std::int64_t>();
        }
      );
    },
    std::optional<std::int64_t>(0)
  );
}

/// Adds what a piece stands for. Half a character on its own becomes U+FFFD.
DECORUM_APART static JsonSpelled json_spelled_write(const JsonSpelled& s, const std::string& piece) {
  JsonSpelled next = s;
  next.text = text_growing_add(s.text, s.half == 0 ? piece : prelude::cat("�", piece));
  next.open = false;
  next.half = 0;
  return next;
}

/// Reads the piece behind a backslash. Only its start belongs to the backslash.
DECORUM_APART static JsonSpelled json_spelled_escape(const JsonSpelled& s, const std::string& piece) {
  const std::function<JsonSpelled(const std::string&)> simple = [&](const std::string& c) -> JsonSpelled {
    return json_spelled_write(s, prelude::cat(c, prelude::drop_text(1, piece)));
  };
  std::string value = prelude::take_text(1, piece);
  if (value == "\"") {
    return simple("\"");
  }
  if (value == "\\") {
    return simple("\\");
  }
  if (value == "/") {
    return simple("/");
  }
  if (value == "n") {
    return simple("\n");
  }
  if (value == "r") {
    return simple(prelude::char_of(13));
  }
  if (value == "t") {
    return simple(prelude::char_of(9));
  }
  if (value == "b") {
    return simple(prelude::char_of(8));
  }
  if (value == "f") {
    return simple(prelude::char_of(12));
  }
  if (value == "u") {
    std::string rest = prelude::drop_text(5, piece);
    std::optional<std::int64_t> value2 = json_hex(prelude::take_text(4, prelude::drop_text(1, piece)));
    if (!value2.has_value()) {
      JsonSpelled next = s;
      next.wrong = "a \\u in a text needs four hexadecimal digits behind it";
      return next;
    }
    const std::int64_t n = *value2;
    if (55296 <= n && n < 56320) {
      JsonSpelled s2 = s.half == 0 ? s : json_spelled_write(s, "");
      if (rest.empty()) {
        JsonSpelled next = s2;
        next.open = false;
        next.half = n;
        return next;
      }
      return json_spelled_write(s2, prelude::cat("�", rest));
    }
    if (56320 <= n && n < 57344) {
      if (s.half == 0) {
        return json_spelled_write(s, prelude::cat("�", rest));
      }
      JsonSpelled next = s;
      next.half = 0;
      return json_spelled_write(
        next,
        prelude::cat(
          prelude::char_of(65536 + prelude::minus(s.half, 55296) * 1024 + prelude::minus(n, 56320)),
          rest
        )
      );
    }
    return json_spelled_write(s, prelude::cat(prelude::char_of(n), rest));
  }
  JsonSpelled next = s;
  next.wrong = prelude::cat("a text has a backslash before ", json_shown(value), ", which has no meaning");
  return next;
}

/// Reads the next piece.
DECORUM_APART static JsonSpelled json_spelled_next(const JsonSpelled& s, const std::string& piece) {
  if (!s.wrong.empty()) {
    return s;
  }
  if (s.open) {
    return json_spelled_escape(s, piece);
  }
  if (piece == "\\") {
    JsonSpelled next = s;
    next.open = true;
    return next;
  }
  return json_spelled_write(s, piece);
}

/// What a token that starts with a quote stands for, and what's wrong with it. One of them is empty.
DECORUM_APART static std::pair<std::string, std::string> json_spelled(const std::string& token) {
  std::int64_t size = prelude::length(token);
  std::string inner = prelude::take_text(prelude::minus(size, 2), prelude::drop_text(1, token));
  std::string open = "a text doesn't end, or it has a line break or another control character in it. Write that like \\n";
  if (size < 2 || prelude::drop_text(prelude::minus(size, 1), token) != "\"") {
    return std::pair<std::string, std::string>{"", open};
  }
  if (!prelude::has(inner, "\\")) {
    return std::pair<std::string, std::string>{inner, ""};
  }
  JsonSpelled s = prelude::fold<JsonSpelled>(prelude::pieces(inner, "\\"), json_spelled_next, JsonSpelled{});
  if (!s.wrong.empty()) {
    return std::pair<std::string, std::string>{"", s.wrong};
  }
  return s.open
    ? std::pair<std::string, std::string>{"", open}
    : std::pair<std::string, std::string>{
      text_growing_text((s.half == 0 ? s : json_spelled_write(s, "")).text),
      ""
    };
}

/// Takes a text that is complete, which can be the name of a field.
DECORUM_APART static JsonReader json_reader_spell(const JsonReader& r, const std::string& text) {
  if (json_reader_wants(r)) {
    return json_reader_take(r, Json_{Json_::Str{.text = text}});
  }
  if (!r.frames.empty()) {
    const JsonFrame& frame = r.frames.front();
    List<JsonFrame> outer = prelude::drop(r.frames, 1);
    if (r.expects == JsonExpects::name || r.expects == JsonExpects::name_or_end) {
      JsonFrame next = frame;
      next.name = text;
      JsonReader next2 = r;
      next2.expects = JsonExpects::colon;
      next2.frames = prelude::append<JsonFrame>(List<JsonFrame>{next}, outer);
      return next2;
    }
    return json_reader_stop(r, "there's a text where it can't be");
  }
  return json_reader_stop(r, "there's a text where it can't be");
}

/// The end of the innermost list or object. `before` is what else could have come.
DECORUM_APART static JsonReader json_reader_leave(
  const JsonReader& r,
  bool is_list,
  JsonExpects before,
  const std::string& token
) {
  if (!r.frames.empty()) {
    const JsonFrame& frame = r.frames.front();
    List<JsonFrame> outer = prelude::drop(r.frames, 1);
    if (frame.is_list == is_list && (r.expects == before || r.expects == JsonExpects::comma_or_end)) {
      JsonReader next = r;
      next.frames = outer;
      return json_reader_take(
        next,
        is_list
          ? Json_{Json_::List{
            .items = prelude::map(
              json_frame_fields(frame),
              [&](const std::pair<std::string, Json_>& field) -> Json_ { return field.second; }
            )
          }}
          : Json_{Json_::Obj{.fields = json_frame_fields(frame)}}
      );
    }
    return json_reader_stop(r, json_misplaced(token));
  }
  return json_reader_stop(r, json_misplaced(token));
}

/// Takes a value that `token` stands for, if one can come here.
DECORUM_APART static JsonReader json_reader_value(
  const JsonReader& r,
  const Json_& json,
  const std::string& token
) {
  return json_reader_wants(r) ? json_reader_take(r, json) : json_reader_stop(r, json_misplaced(token));
}

/// Reads the next token.
DECORUM_APART static JsonReader json_reader_next(const JsonReader& r, const std::string& token) {
  if (!r.wrong.empty()) {
    return r;
  }
  if (token == ":") {
    if (r.expects == JsonExpects::colon) {
      JsonReader next = r;
      next.expects = JsonExpects::value;
      return next;
    }
    return json_reader_stop(r, json_misplaced(token));
  }
  if (token == ",") {
    if (r.expects == JsonExpects::comma_or_end) {
      JsonReader next = r;
      next.expects = prelude::map_some(
        prelude::first(r.frames),
        [&](const JsonFrame& f) { return f.is_list; }
      ).value_or(false)
        ? JsonExpects::value
        : JsonExpects::name;
      return next;
    }
    return json_reader_stop(r, json_misplaced(token));
  }
  if (token == "{") {
    return json_reader_wants(r) ? json_reader_enter(r, false) : json_reader_stop(r, json_misplaced(token));
  }
  if (token == "}") {
    return json_reader_leave(r, false, JsonExpects::name_or_end, token);
  }
  if (token == "[") {
    return json_reader_wants(r) ? json_reader_enter(r, true) : json_reader_stop(r, json_misplaced(token));
  }
  if (token == "]") {
    return json_reader_leave(r, true, JsonExpects::value_or_end, token);
  }
  if (prelude::take_text(1, token) == "\"") {
    std::pair<std::string, std::string> value = json_spelled(token);
    const std::string& text = value.first;
    const std::string& wrong = value.second;
    return wrong.empty() ? json_reader_spell(r, text) : json_reader_stop(r, wrong);
  }
  std::optional<Json_> value = json_word(token);
  if (value.has_value()) {
    const Json_& json = *value;
    return json_reader_value(r, json, token);
  }
  std::string trimmed = prelude::trim(token);
  if (trimmed.empty()) {
    return r;
  }
  std::optional<Json_> value2 = json_word(trimmed);
  if (value2.has_value()) {
    const Json_& json = *value2;
    return json_reader_value(r, json, trimmed);
  }
  std::int64_t first = prelude::code_of(trimmed);
  return json_reader_stop(
    r,
    prelude::cat(
      json_shown(trimmed),
      is_digit(first) || first == 45
        ? " isn't written like a number in JSON, or it's too large or too small"
        : " isn't a value. Texts and names need double quotes"
    )
  );
}

/// Where the first mistake is, for a text that has one: `line 3, character 14`.
static std::string json_place(const std::string& text) {
  std::pair<JsonReader, std::pair<std::int64_t, std::string>> value = prelude::fold<std::pair<JsonReader, std::pair<std::int64_t, std::string>>>(
    prelude::tokens(text),
    [&](const std::pair<JsonReader, std::pair<std::int64_t, std::string>>& x, const std::string& token) -> std::pair<JsonReader, std::pair<std::int64_t, std::string>> {
      const JsonReader& r = x.first;
      const std::int64_t before = x.second.first;
      const std::string& last = x.second.second;
      return r.wrong.empty()
        ? std::pair<JsonReader, std::pair<std::int64_t, std::string>>{
          json_reader_next(r, token),
          std::pair<std::int64_t, std::string>{before + prelude::length(last), token}
        }
        : std::pair<JsonReader, std::pair<std::int64_t, std::string>>{
          r,
          std::pair<std::int64_t, std::string>{before, last}
        };
    },
    std::pair<JsonReader, std::pair<std::int64_t, std::string>>{
      JsonReader{},
      std::pair<std::int64_t, std::string>{0, ""}
    }
  );
  const std::int64_t before = value.second.first;
  const std::string& bad = value.second.second;
  std::int64_t spaces = prelude::size(
    prelude::take_while(prelude::chars(bad), [&](const std::string& c) { return prelude::trim(c).empty(); })
  );
  List<std::string> lines = prelude::split(prelude::take_text(before + spaces, text), "\n");
  return prelude::cat(
    "line ",
    prelude::size(lines),
    ", character ",
    prelude::length(prelude::last(lines).value_or("")) + 1
  );
}

DECORUM_APART JsonReading json_read(const std::string& text) {
  if (json_longest() < prelude::length(text)) {
    return JsonReading{JsonReading::Wrong{
      .why = prelude::cat("it has more than ", json_longest(), " characters")
    }};
  }
  JsonReader r = prelude::fold<JsonReader>(prelude::tokens(text), json_reader_next, JsonReader{});
  if (!r.wrong.empty()) {
    return JsonReading{JsonReading::Wrong{.why = prelude::cat(r.wrong, " (", json_place(text), ")")}};
  }
  return r.expects == JsonExpects::nothing
    ? JsonReading{JsonReading::Value{.json = r.result}}
    : JsonReading{JsonReading::Wrong{.why = "it ends too early"}};
}

}  // namespace decorum::core
