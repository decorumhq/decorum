// Generated from core/ by `lake exe render`. Don't edit it.

#include "core/data_compare.hpp"

#include "core/text_lines.hpp"
#include "core/data_json.hpp"

namespace decorum::core {

/// A value as people would write it, without quotes. Lists have commas between their items.
static std::string json_words(const Json_& json) {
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
    return text;
  } else if (const auto* it = prelude::get<Json_::List>(json)) {
    const List<Json_>& items = it->items;
    return prelude::join(
      prelude::map(
        items,
        [&](const Json_& item) -> std::string {
          return prelude::is<Json_::Null>(item) ? "" : json_words(item);
        }
      ),
      ","
    );
  } else if (prelude::is<Json_::Obj>(json)) {
    return "[object Object]";
  } else {
    prelude::unreachable();
  }
}

bool json_fits(const Json_& expected, const std::optional<Json_>& actual) {
  if (const auto* it = prelude::get<Json_::List>(expected)) {
    const List<Json_>& items = it->items;
    if (actual.has_value() && prelude::is<Json_::List>(*actual)) {
      const List<Json_>& there = prelude::as<Json_::List>(*actual).items;
      return prelude::size(items) == prelude::size(there) &&
          prelude::all(
            prelude::zip(items, there),
            [&](const std::pair<Json_, Json_>& pair) {
              return json_fits(pair.first, std::optional<Json_>(pair.second));
            }
          );
    }
    return false;
  } else if (const auto* it = prelude::get<Json_::Obj>(expected)) {
    const List<std::pair<std::string, Json_>>& fields = it->fields;
    if (actual.has_value() && prelude::is<Json_::Obj>(*actual)) {
      const List<std::pair<std::string, Json_>>& there = prelude::as<Json_::Obj>(*actual).fields;
      return prelude::all(
        fields,
        [&](const std::pair<std::string, Json_>& field) {
          return json_fits(field.second, json_get(Json_{Json_::Obj{.fields = there}}, field.first));
        }
      );
    }
    if (actual.has_value() && prelude::is<Json_::List>(*actual)) {
      return fields.empty();
    }
    return false;
  } else {
    return text_loose(json_words(expected)) ==
        text_loose(
          prelude::map_some(
            actual,
            [&](const Json_& json) -> std::string { return json_words(json); }
          ).value_or("undefined")
        );
  }
}

}  // namespace decorum::core
