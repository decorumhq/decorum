// Generated from core/ by `lake exe render`. Don't edit it.

#include "cases/texts.hpp"

#include "core/text_tables.hpp"
#include "core/text_normal.hpp"
#include "core/text_words.hpp"
#include "core/text_characters.hpp"
#include "core/text_sentences.hpp"
#include "core/text_lines.hpp"
#include "core/data_numeral.hpp"
#include "core/data_json.hpp"
#include "core/data_compare.hpp"
#include "core/values_day.hpp"
#include "core/values_locale.hpp"
#include "core/values_languages.hpp"
#include "core/values_kinds.hpp"

namespace decorum::core {

DECORUM_APART static Json_ texts_texts(const List<std::string>& items) {
  return Json_{Json_::List{
    .items = prelude::map(
      items,
      [&](const std::string& text) -> Json_ { return Json_{Json_::Str{.text = text}}; }
    )
  }};
}

DECORUM_APART static Json_ texts_maybe(const std::optional<Json_>& json) {
  return json.value_or(Json_{Json_::Null{}});
}

static std::string texts_text(const std::optional<Json_>& json) {
  return prelude::and_then(json, json_as_text).value_or("");
}

DECORUM_APART static Kind texts_kind_in(const Json_& json) {
  return prelude::value_or(kind_of_json(json), [&] { return Kind{Kind::Custom{.hint = "not a kind"}}; });
}

DECORUM_APART static Json_ texts_read_json(const Read& read_) {
  if (const auto* it = prelude::get<Read::Value>(read_)) {
    const std::string& data = it->data;
    const std::string& text = it->text;
    JsonReading value = json_read(data);
    Json_ value2{};
    if (prelude::is<JsonReading::Value>(value)) {
      const Json_& value3 = prelude::as<JsonReading::Value>(value).json;
      value2 = value3;
    } else if (prelude::is<JsonReading::Wrong>(value)) {
      const std::string& why = prelude::as<JsonReading::Wrong>(value).why;
      value2 = Json_{Json_::Str{.text = why}};
    } else {
      prelude::unreachable();
    }
    return Json_{Json_::Obj{
      .fields = List<std::pair<std::string, Json_>>{
        std::pair<std::string, Json_>{"value", value2},
        std::pair<std::string, Json_>{"text", Json_{Json_::Str{.text = text}}}
      }
    }};
  } else if (const auto* it = prelude::get<Read::Problem>(read_)) {
    const std::string& why = it->why;
    return Json_{Json_::Obj{
      .fields = List<std::pair<std::string, Json_>>{
        std::pair<std::string, Json_>{"problem", Json_{Json_::Str{.text = why}}}
      }
    }};
  } else if (prelude::is<Read::Unfit>(read_)) {
    return Json_{Json_::Null{}};
  } else if (prelude::is<Read::Outside>(read_)) {
    return Json_{Json_::Str{.text = "outside"}};
  } else {
    prelude::unreachable();
  }
}

DECORUM_APART static Json_ texts_slot(const TextSlot& slot) {
  if (prelude::is<TextSlot::Words>(slot)) {
    const std::string& text = prelude::as<TextSlot::Words>(slot).text;
    return Json_{Json_::Str{.text = text}};
  }
  if (prelude::is<TextSlot::Value>(slot)) {
    const std::string& name = prelude::as<TextSlot::Value>(slot).name;
    return Json_{Json_::List{.items = List<Json_>{Json_{Json_::Str{.text = name}}}}};
  }
  prelude::unreachable();
}

/// The sentences after each piece of a stream, and what is left at the end.
DECORUM_APART static Json_ texts_stream(const List<std::string>& pieces) {
  std::pair<TextStream, JsonFrame> all = prelude::fold<std::pair<TextStream, JsonFrame>>(
    pieces,
    [&](const std::pair<TextStream, JsonFrame>& all2, const std::string& piece) -> std::pair<TextStream, JsonFrame> {
      std::pair<TextStream, List<std::string>> next = text_stream_push(all2.first, piece);
      return std::pair<TextStream, JsonFrame>{
        next.first,
        json_frame_add(all2.second, texts_texts(next.second))
      };
    },
    std::pair<TextStream, JsonFrame>{TextStream{}, JsonFrame{.is_list = true}}
  );
  return Json_{Json_::List{
    .items = prelude::map(
      json_frame_fields(json_frame_add(all.second, texts_texts(text_stream_finish(all.first)))),
      [&](const std::pair<std::string, Json_>& field) -> Json_ { return field.second; }
    )
  }};
}

/// What reading a JSON text with `n` characters gives, for the largest numbers that are allowed. Such a text is too long for a recording.
DECORUM_APART static Json_ texts_long(std::int64_t n) {
  std::string more = prelude::fold<std::string>(
    prelude::chars("1234567"),
    [&](const std::string& all, const std::string&) -> std::string {
      return prelude::join(List<std::string>{all, all, all, all, all, all, all, all, all, all}, "");
    },
    "é"
  );
  JsonReading value = json_read(prelude::quote(prelude::take_text(prelude::minus(n, 2), more)));
  if (prelude::is<JsonReading::Value>(value)) {
    const Json_& json = prelude::as<JsonReading::Value>(value).json;
    return json_of_int(prelude::length(texts_text(std::optional<Json_>(json))));
  }
  if (prelude::is<JsonReading::Wrong>(value)) {
    const std::string& why = prelude::as<JsonReading::Wrong>(value).why;
    return Json_{Json_::Str{.text = why}};
  }
  prelude::unreachable();
}

/// A number that changes with each character.
static std::int64_t texts_sum(const std::string& text) {
  return prelude::fold<std::int64_t>(
    text_codes(text),
    [&](std::int64_t n, std::int64_t c) -> std::int64_t { return prelude::mod(n * 31 + c, 1000003); },
    0
  );
}

/// `lake exe render` refuses to go on if one is missing. A wrong character in a table only matters for a few texts, and no other test
/// would get to all of them.
static const List<std::string>& texts_tables() {
  static const List<std::string> it = List<std::string>{
    text_word_blocks(),
    text_word_kinds(),
    text_break_blocks(),
    text_break_kinds(),
    text_decomposed_table(),
    text_decomposed_parts(),
    text_paired_table(),
    text_paired_parts(),
    text_small_table(),
    text_order_table(),
    locale_locale_table(),
    locale_weekday_table(),
    locale_month_table(),
    locale_pattern_table(),
    locale_alias_table(),
    locale_name_table(),
    locale_place_table()
  };
  return it;
}

DECORUM_APART static Json_ texts_call(const std::string& f, const List<Json_>& args) {
  const std::function<Json_(std::int64_t)> arg = [&](std::int64_t i) -> Json_ {
    return prelude::first(prelude::drop(args, i)).value_or(Json_{Json_::Null{}});
  };
  const std::function<std::string(std::int64_t)> str = [&](std::int64_t i) -> std::string {
    return texts_text(prelude::first(prelude::drop(args, i)));
  };
  if (f == "normal") {
    return Json_{Json_::Str{.text = text_normal(str(0))}};
  }
  if (f == "plain") {
    return Json_{Json_::Str{.text = text_plain(str(0))}};
  }
  if (f == "lower") {
    return Json_{Json_::Str{.text = text_lower(str(0))}};
  }
  if (f == "strip") {
    return Json_{Json_::Str{.text = text_strip(str(0))}};
  }
  if (f == "oneLine") {
    return Json_{Json_::Str{.text = text_one_line(str(0))}};
  }
  if (f == "spacedOnce") {
    return Json_{Json_::Str{.text = text_spaced_once(str(0))}};
  }
  if (f == "reading") {
    return Json_{Json_::Str{
      .text = prelude::contains(List<std::string>{"yes", "no"}, text_one_word(str(0)))
        ? text_one_word(str(0))
        : "other"
    }};
  }
  if (f == "found") {
    return Json_{Json_::Bool{
      .value = prelude::has(
        prelude::cat(" ", text_plain(str(0)), " "),
        prelude::cat(" ", text_plain(str(1)), " ")
      )
    }};
  }
  if (f == "characters") {
    return texts_texts(text_characters(str(0)));
  }
  if (f == "upTo") {
    return Json_{Json_::Str{.text = text_up_to(str(0), str(1))}};
  }
  if (f == "stream") {
    return texts_stream(prelude::filter_map(json_items(arg(0)), json_as_text));
  }
  if (f == "slots") {
    return Json_{Json_::List{.items = prelude::map(text_slots(str(0)), texts_slot)}};
  }
  if (f == "isName") {
    return Json_{Json_::Bool{.value = text_is_name(str(0))}};
  }
  if (f == "either") {
    return Json_{Json_::Str{.text = text_either(prelude::filter_map(json_items(arg(0)), json_as_text))}};
  }
  if (f == "read") {
    JsonReading value = json_read(str(0));
    if (prelude::is<JsonReading::Value>(value)) {
      const Json_& json = prelude::as<JsonReading::Value>(value).json;
      return Json_{Json_::List{
        .items = List<Json_>{
          Json_{Json_::Str{.text = json_text(json)}},
          Json_{Json_::Str{.text = json_sorted(json)}}
        }
      }};
    }
    if (prelude::is<JsonReading::Wrong>(value)) {
      const std::string& why = prelude::as<JsonReading::Wrong>(value).why;
      return Json_{Json_::Str{.text = why}};
    }
    prelude::unreachable();
  }
  if (f == "long") {
    return texts_long(digits_of(json_text(arg(0))));
  }
  if (f == "tables") {
    return Json_{Json_::List{
      .items = prelude::map(
        texts_tables(),
        [&](const std::string& table) -> Json_ { return json_of_int(texts_sum(table)); }
      )
    }};
  }
  if (f == "same") {
    return Json_{Json_::Bool{.value = json_same(arg(0), arg(1))}};
  }
  if (f == "fits") {
    return Json_{Json_::Bool{.value = json_fits(arg(0), std::optional<Json_>(arg(1)))}};
  }
  if (f == "fixed") {
    return texts_maybe(prelude::map_some(json_fixed(arg(0)), json_of_int));
  }
  if (f == "types") {
    return Json_{Json_::List{
      .items = List<Json_>{
        Json_{Json_::Bool{.value = json_is_list(arg(0))}},
        Json_{Json_::Bool{.value = json_is_object(arg(0))}},
        texts_maybe(
          prelude::map_some(
            json_as_bool(arg(0)),
            [&](bool value) -> Json_ { return Json_{Json_::Bool{.value = value}}; }
          )
        ),
        texts_maybe(prelude::map_some(json_as_int(arg(0)), json_of_int))
      }
    }};
  }
  if (f == "fields") {
    JsonReading value = json_read(str(0));
    Json_ json{};
    if (prelude::is<JsonReading::Value>(value)) {
      const Json_& json2 = prelude::as<JsonReading::Value>(value).json;
      json = json2;
    } else if (prelude::is<JsonReading::Wrong>(value)) {
      json = Json_{Json_::Null{}};
    } else {
      prelude::unreachable();
    }
    return Json_{Json_::List{
      .items = List<Json_>{
        texts_texts(
          prelude::map(
            json_fields(json),
            [&](const std::pair<std::string, Json_>& field) -> std::string { return field.first; }
          )
        ),
        texts_maybe(json_get(json, str(1))),
        texts_maybe(
          prelude::map_some(
            json_twice(json),
            [&](const std::string& text) -> Json_ { return Json_{Json_::Str{.text = text}}; }
          )
        )
      }
    }};
  }
  if (f == "number") {
    return Json_{Json_::Str{.text = json_number(str(0))}};
  }
  if (f == "phrase") {
    return texts_maybe(
      prelude::map_some(
        phrase_of_json(arg(0)),
        [&](const Phrase& phrase) -> Json_ {
          return Json_{Json_::List{
            .items = List<Json_>{
              phrase_json(phrase),
              Json_{Json_::Str{.text = phrase_text_in(phrase, str(1))}}
            }
          }};
        }
      )
    );
  }
  if (f == "hint") {
    return Json_{Json_::Str{.text = kind_hint(texts_kind_in(arg(0)))}};
  }
  if (f == "kind") {
    return kind_json(texts_kind_in(arg(0)));
  }
  if (f == "form") {
    return Json_{Json_::Str{.text = kind_form(texts_kind_in(arg(0)))}};
  }
  if (f == "accepts") {
    return Json_{Json_::Bool{.value = kind_accepts(texts_kind_in(arg(0)), arg(1))}};
  }
  if (f == "locale") {
    return texts_maybe(
      prelude::map_some(
        kind_locale(texts_kind_in(arg(0))),
        [&](const std::string& text) -> Json_ { return Json_{Json_::Str{.text = text}}; }
      )
    );
  }
  if (f == "fault") {
    return texts_maybe(
      prelude::map_some(
        kind_fault(texts_kind_in(arg(0))),
        [&](const std::string& text) -> Json_ { return Json_{Json_::Str{.text = text}}; }
      )
    );
  }
  if (f == "value") {
    return texts_read_json(kind_read(texts_kind_in(arg(0)), str(1), str(2), str(3)));
  }
  if (f == "answer") {
    return texts_read_json(read_of_answer(arg(0)));
  }
  if (f == "languageName") {
    return Json_{Json_::Str{.text = language_name(str(0))}};
  }
  if (f == "among") {
    return texts_maybe(
      prelude::map_some(
        among(prelude::filter_map(json_items(arg(0)), json_as_text), str(1)),
        [&](const std::string& text) -> Json_ { return Json_{Json_::Str{.text = text}}; }
      )
    );
  }
  if (f == "tag") {
    return texts_maybe(
      prelude::map_some(
        locale_usual(str(0)),
        [&](const std::string& text) -> Json_ { return Json_{Json_::Str{.text = text}}; }
      )
    );
  }
  if (f == "isKnown") {
    return Json_{Json_::Bool{.value = locale_is_known(str(0))}};
  }
  if (f == "parts") {
    Locale l = locale_of(str(0));
    return texts_maybe(
      prelude::map_some(
        moment_read(str(1)),
        [&](const Moment& m) -> Json_ {
          return Json_{Json_::List{
            .items = List<Json_>{
              Json_{Json_::Str{.text = locale_day_text(l, m.day)}},
              Json_{Json_::Str{.text = locale_time_text(l, m.minute.value_or(0))}},
              Json_{Json_::Str{.text = day_short(m.day)}}
            }
          }};
        }
      )
    );
  }
  if (f == "moments") {
    Locale l = locale_of(str(0));
    return texts_texts(
      prelude::map(
        json_items(arg(1)),
        [&](const Json_& moment) -> std::string {
          return prelude::map_some(
            moment_read(texts_text(std::optional<Json_>(moment))),
            [&](const Moment& m) -> std::string { return locale_moment_text(l, m); }
          ).value_or("");
        }
      )
    );
  }
  if (f == "moment") {
    return Json_{Json_::Str{
      .text = prelude::value_or(
        prelude::map_some(moment_read(str(0)), moment_text),
        [&] { return moment_fault(str(0)); }
      )
    }};
  }
  if (f == "at") {
    return Json_{Json_::Str{
      .text = moment_text(moment_at(digits_of(json_text(arg(0))), json_as_int(arg(1)).value_or(0)))
    }};
  }
  if (f == "coming") {
    return texts_maybe(
      prelude::map_some(
        day_read(str(0)),
        [&](const Day& day) -> Json_ { return Json_{Json_::Str{.text = coming_days(day)}}; }
      )
    );
  }
  return Json_{Json_::Str{.text = prelude::cat("there's no function ", f)}};
}

/// Calls a function with a text of many lines: a start, and any two of the characters in the last argument, one for each rule. The answer would
/// be too long for a recording, so this is a number that depends on all of it.
static std::string texts_neighbours(const List<Json_>& args) {
  const std::function<std::string(std::int64_t)> str = [&](std::int64_t i) -> std::string {
    return texts_text(prelude::first(prelude::drop(args, i)));
  };
  List<std::string> roles = prelude::chars(str(2));
  Json_ lines = Json_{Json_::Str{
    .text = prelude::join(
      prelude::flat_map(
        roles,
        [&](const std::string& a) -> List<std::string> {
          return prelude::map(
            roles,
            [&](const std::string& b) -> std::string { return prelude::cat(str(1), a, b); }
          );
        }
      ),
      "\n"
    )
  }};
  return std::to_string(
    texts_sum(
      json_text(
        texts_call(
          str(0),
          List<Json_>{str(0) == "stream" ? Json_{Json_::List{.items = List<Json_>{lines}}} : lines}
        )
      )
    )
  );
}

std::string texts_answer(const std::string& line) {
  JsonReading value = json_read(line);
  if (prelude::is<JsonReading::Value>(value) &&
      prelude::is<Json_::List>(prelude::as<JsonReading::Value>(value).json) &&
      !prelude::as<Json_::List>(prelude::as<JsonReading::Value>(value).json).items.empty() &&
      prelude::is<Json_::Str>(
        prelude::as<Json_::List>(prelude::as<JsonReading::Value>(value).json).items.front()
      )) {
    const std::string& f = prelude::as<Json_::Str>(
      prelude::as<Json_::List>(prelude::as<JsonReading::Value>(value).json).items.front()
    ).text;
    List<Json_> args = prelude::drop(
      prelude::as<Json_::List>(prelude::as<JsonReading::Value>(value).json).items,
      1
    );
    return f == "neighbours" ? texts_neighbours(args) : json_text(texts_call(f, args));
  }
  if (prelude::is<JsonReading::Value>(value)) {
    return "a line has to be a list that starts with the name of a function";
  }
  if (prelude::is<JsonReading::Wrong>(value)) {
    const std::string& why = prelude::as<JsonReading::Wrong>(value).why;
    return why;
  }
  prelude::unreachable();
}

}  // namespace decorum::core
