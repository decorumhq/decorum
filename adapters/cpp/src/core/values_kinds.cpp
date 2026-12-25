// Generated from core/ by `lake exe render`. Don't edit it.

#include "core/values_kinds.hpp"

#include "core/text_tables.hpp"
#include "core/text_lines.hpp"
#include "core/data_numeral.hpp"
#include "core/data_json.hpp"
#include "core/values_day.hpp"
#include "core/values_locale.hpp"
#include "core/values_languages.hpp"

namespace decorum::core {

static Json_ kind_json_with(const std::string& name, const std::optional<std::string>& more);

DECORUM_APART static Read quoted_value(const std::string& value, const std::string& text) {
  return Read{Read::Value{.data = prelude::quote(value), .text = text}};
}

/// `text` as often as `times` says.
static std::string repeated(const std::string& text, std::int64_t n) {
  if (n == 0) {
    return "";
  }
  std::int64_t times = n - 1;
  return prelude::cat(text, repeated(text, times));
}

std::string kind_hint(const Kind& kind) {
  if (prelude::is<Kind::Text>(kind)) {
    return "";
  }
  if (prelude::is<Kind::Number>(kind)) {
    return "a number in digits";
  }
  if (prelude::is<Kind::Integer>(kind)) {
    return "a whole number in digits";
  }
  if (prelude::is<Kind::YesNo>(kind)) {
    return "true or false";
  }
  if (prelude::is<Kind::YesNoAs>(kind)) {
    return "true or false";
  }
  if (prelude::is<Kind::Digits>(kind)) {
    const std::int64_t count = prelude::as<Kind::Digits>(kind).count;
    return prelude::cat(
      count,
      " digits, like ",
      prelude::take_text(count, repeated("1234567890", prelude::div(count, 10) + 1))
    );
  }
  if (prelude::is<Kind::Date>(kind)) {
    return "a day as YYYY-MM-DD";
  }
  if (prelude::is<Kind::Time>(kind)) {
    return "a time as HH:MM in 24 hours";
  }
  if (prelude::is<Kind::Phone>(kind) && !prelude::as<Kind::Phone>(kind).home.has_value()) {
    return "a phone number with its country code, like +13125550100. If the country is clear, do not ask them for the code";
  }
  if (prelude::is<Kind::Phone>(kind) && prelude::as<Kind::Phone>(kind).home.has_value()) {
    const std::string& home = *prelude::as<Kind::Phone>(kind).home;
    return prelude::cat(
      "a phone number in digits, only those that they have given. Without a country code it is one of ",
      home,
      ", so do not ask them for that one"
    );
  }
  if (prelude::is<Kind::Email>(kind)) {
    return "an email address";
  }
  if (prelude::is<Kind::OneOf>(kind)) {
    const List<std::string>& values = prelude::as<Kind::OneOf>(kind).values;
    return prelude::cat("one of: ", prelude::join(values, ", "));
  }
  if (prelude::is<Kind::Custom>(kind)) {
    const std::string& hint = prelude::as<Kind::Custom>(kind).hint;
    return hint;
  }
  prelude::unreachable();
}

/// The parts of a number that is written like `-1,250.50`, or `std::nullopt`.
DECORUM_APART static std::optional<std::pair<bool, std::pair<List<std::string>, std::string>>> number_parts(
  const std::string& written
) {
  bool negative = prelude::take_text(1, written) == "-";
  List<std::string> parts = prelude::split(negative ? prelude::drop_text(1, written) : written, ".");
  if (!parts.empty() && prelude::drop(parts, 1).empty()) {
    const std::string& whole = parts.front();
    return std::optional<std::pair<bool, std::pair<List<std::string>, std::string>>>(
      std::pair<bool, std::pair<List<std::string>, std::string>>{
        negative,
        std::pair<List<std::string>, std::string>{prelude::split(whole, ","), "0"}
      }
    );
  }
  if (!parts.empty() && !prelude::drop(parts, 1).empty() &&
      prelude::drop(prelude::drop(parts, 1), 1).empty()) {
    const std::string& whole = parts.front();
    std::string part = prelude::drop(parts, 1).front();
    return std::optional<std::pair<bool, std::pair<List<std::string>, std::string>>>(
      std::pair<bool, std::pair<List<std::string>, std::string>>{
        negative,
        std::pair<List<std::string>, std::string>{prelude::split(whole, ","), part}
      }
    );
  }
  return std::optional<std::pair<bool, std::pair<List<std::string>, std::string>>>();
}

/// Whether the commas are only between thousands.
static bool in_thousands(const List<std::string>& groups) {
  if (!groups.empty()) {
    const std::string& first = groups.front();
    List<std::string> rest = prelude::drop(groups, 1);
    return rest.empty() ||
        (prelude::length(first) <= 3 &&
        prelude::all(rest, [&](const std::string& group) { return prelude::length(group) == 3; }));
  }
  return false;
}

/// Reads a number. `1,250.50` is fine, but `1,5` is refused, because the comma could mean two things.
DECORUM_APART static Read read_number(const std::string& written) {
  std::optional<std::pair<bool, std::pair<List<std::string>, std::string>>> value = number_parts(written);
  if (!value.has_value()) {
    return Read{Read::Unfit{}};
  }
  if (value.has_value()) {
    const bool negative = value->first;
    const List<std::string>& groups = value->second.first;
    const std::string& part = value->second.second;
    if (!prelude::all(groups, [&](const std::string& group) { return only_digits(group); }) ||
        !only_digits(part)) {
      return Read{Read::Unfit{}};
    }
    if (!in_thousands(groups)) {
      return prelude::size(groups) == 2 && !prelude::has(written, ".")
        ? Read{Read::Problem{
          .why = "the comma could mean two things, so write a point before decimals and nothing between thousands"
        }}
        : Read{Read::Unfit{}};
    }
    Numeral n = numeral_of(negative, prelude::join(groups, ""), part, 0, 0);
    return 15 < prelude::max(prelude::length(n.digits), n.up)
      ? Read{Read::Problem{.why = "it has more than 15 digits, which is too many for a number"}}
      : Read{Read::Value{.data = numeral_text(n), .text = numeral_text(n)}};
  }
  prelude::unreachable();
}

/// Reads a whole number.
DECORUM_APART static Read read_integer(const std::string& written) {
  Read value = read_number(written);
  if (prelude::is<Read::Value>(value)) {
    const std::string& data = prelude::as<Read::Value>(value).data;
    const std::string& text = prelude::as<Read::Value>(value).text;
    return prelude::has(data, ".") || prelude::has(data, "e")
      ? Read{Read::Problem{.why = "it has to be a whole number, without decimals"}}
      : Read{Read::Value{.data = data, .text = text}};
  }
  return value;
}

/// Without the spaces and those characters that are only there to make it easier to read.
static std::string without_marks(const std::string& written, const std::string& marks) {
  return prelude::join(
    prelude::filter(
      prelude::chars(written),
      [&](const std::string& c) { return !(prelude::has(marks, c) || text_is_blank(prelude::code_of(c))); }
    ),
    ""
  );
}

/// Reads exactly `count` digits, such as those of a PIN.
DECORUM_APART static Read read_digits(std::int64_t count, const std::string& written) {
  std::string value = without_marks(written, "-");
  if (!only_digits(value)) {
    return Read{Read::Unfit{}};
  }
  return prelude::length(value) != count
    ? Read{Read::Problem{.why = prelude::cat("it has ", prelude::length(value), " digits, not ", count)}}
    : quoted_value(value, prelude::join(prelude::chars(value), " "));
}

/// Reads `true` or `false`. `yes` and `no` are what's said for them.
DECORUM_APART static Read read_yes_no(
  const std::string& yes,
  const std::string& no,
  const std::string& written
) {
  std::string word = prelude::lower(written);
  return word == "true"
    ? Read{Read::Value{.data = "true", .text = yes}}
    : word == "false" ? Read{Read::Value{.data = "false", .text = no}} : Read{Read::Unfit{}};
}

/// Reads one of `values`. Capital and small letters are the same here.
DECORUM_APART static Read read_one_of(const List<std::string>& values, const std::string& written) {
  std::optional<std::string> found = prelude::find(
    values,
    [&](const std::string& value) { return text_lower(text_strip(value)) == text_lower(written); }
  );
  if (found.has_value()) {
    const std::string& value = *found;
    return quoted_value(value, value);
  }
  return Read{Read::Unfit{}};
}

/// Reads `2027-01-14`, `Thu 2027-01-14` or `Thursday, 2027-01-14`.
DECORUM_APART static Read read_date(const Locale& l, const std::string& written) {
  std::int64_t size = prelude::length(written);
  std::string name = prelude::take_text(prelude::minus(size, 10), written);
  std::string value = prelude::drop_text(prelude::minus(size, 10), written);
  std::string named = prelude::lower(name);
  std::string letters = prelude::join(
    prelude::take_while(
      prelude::chars(named),
      [&](const std::string& c) { return locale_is_ascii_letter(prelude::code_of(c)); }
    ),
    ""
  );
  std::optional<Day> value2 = day_read(value);
  if (!value2.has_value()) {
    return Read{Read::Unfit{}};
  }
  const Day& day = *value2;
  if (!(name.empty() ||
  (3 <= prelude::length(letters) &&
  prelude::contains(
    List<std::string>{" ", ". ", ", ", "., "},
    prelude::drop_text(prelude::length(letters), named)
  )))) {
    return Read{Read::Unfit{}};
  }
  if (!day_exists(day)) {
    return Read{Read::Problem{.why = prelude::cat("there is no ", value, " in the calendar")}};
  }
  std::string right = day_weekday_name(day);
  std::optional<std::string> value3 = name.empty()
    ? std::optional<std::string>(right)
    : prelude::find(
      weekdays(),
      [&](const std::string& w) {
        return prelude::take_text(prelude::length(letters), prelude::lower(w)) == letters;
      }
    );
  if (!value3.has_value()) {
    return Read{Read::Unfit{}};
  }
  const std::string& weekday = *value3;
  return weekday == right
    ? quoted_value(value, locale_day_text(l, day))
    : Read{Read::Problem{.why = prelude::cat(value, " is a ", right, ", not a ", weekday)}};
}

/// Reads a time of day such as `19:00` or `7:30`.
DECORUM_APART static Read read_time(const Locale& l, const std::string& written) {
  std::string value = prelude::take_text(1, prelude::drop_text(1, written)) == ":"
    ? prelude::cat("0", written)
    : written;
  std::optional<std::int64_t> value2 = minute_in(value);
  if (!value2.has_value()) {
    return Read{Read::Unfit{}};
  }
  const std::int64_t minute = *value2;
  return quoted_value(
    value,
    prelude::join(
      prelude::map(
        prelude::chars(locale_time_text(l, minute)),
        [&](const std::string& c) -> std::string { return text_is_blank(prelude::code_of(c)) ? " " : c; }
      ),
      ""
    )
  );
}

/// The digits without the first one that is only dialed within the country. In Italy, it's a part of the number.
static std::string without_trunk(const std::string& home, const std::string& digits) {
  std::string first = prelude::take_text(1, digits);
  if (home == "+1") {
    return first == "1" && prelude::length(digits) == 11 ? prelude::drop_text(1, digits) : digits;
  }
  return home != "+39" && first == "0" ? prelude::drop_text(1, digits) : digits;
}

/// `home` is a country code like `+1`, or empty. `quote` has the words of the user that the number was taken from.
DECORUM_APART static Read read_phone(
  const std::string& home,
  const std::string& written,
  const std::string& quote
) {
  std::string bare = without_marks(written, "().-");
  std::string given = prelude::take_text(2, bare) == "00"
    ? prelude::cat("+", prelude::drop_text(2, bare))
    : bare;
  std::string value = home.empty() || !only_digits(given)
    ? given
    : prelude::cat(home, without_trunk(home, given));
  std::int64_t size = prelude::length(value);
  std::string said = without_trunk(
    home,
    prelude::join(
      prelude::filter(
        prelude::chars(quote),
        [&](const std::string& c) { return is_digit(prelude::code_of(c)); }
      ),
      ""
    )
  );
  bool ends = prelude::length(said) <= size &&
  prelude::drop_text(prelude::minus(size, prelude::length(said)), value) == said;
  std::int64_t added = 7 <= prelude::length(said) && ends
    ? prelude::minus(prelude::minus(size, 1), prelude::length(said))
    : 0;
  bool is_number = prelude::take_text(1, value) == "+" && only_digits(prelude::drop_text(1, value));
  if ((home.empty() ? 3 : prelude::minus(prelude::length(home), 1)) < added) {
    return Read{Read::Problem{
      .why = prelude::cat(
        "they have only said ",
        said,
        ", so ask them for the rest, like the area code. Add no digit that they have not said"
      )
    }};
  }
  if (!is_number) {
    return Read{Read::Unfit{}};
  }
  if (prelude::take_text(2, value) == "+1" && size != 12) {
    return Read{Read::Problem{
      .why = prelude::cat(
        "it has ",
        prelude::minus(size, 2),
        " digits, not 10",
        size == 9 ? ". The area code is missing, so ask them for it" : ""
      )
    }};
  }
  if (size < 9 || 16 < size) {
    return Read{Read::Problem{
      .why = prelude::cat(
        "it has ",
        prelude::minus(size, 1),
        " digits, and with its country code a phone number has 8 to 15"
      )
    }};
  }
  if (prelude::take_text(2, value) == "+0") {
    return Read{Read::Unfit{}};
  }
  std::string national = prelude::drop_text(2, value);
  return quoted_value(
    value,
    prelude::take_text(2, value) == "+1"
      ? prelude::cat(
        prelude::take_text(3, national),
        "-",
        prelude::take_text(3, prelude::drop_text(3, national)),
        "-",
        prelude::drop_text(6, national)
      )
      : value
  );
}

/// One `@` with something in front, and at least two parts with points between them behind it.
DECORUM_APART static Read read_email(const std::string& written) {
  List<std::string> value = prelude::split(written, "@");
  if (!value.empty() && !prelude::drop(value, 1).empty() &&
      prelude::drop(prelude::drop(value, 1), 1).empty()) {
    const std::string& name = value.front();
    std::string host = prelude::drop(value, 1).front();
    List<std::string> parts = prelude::split(host, ".");
    if (prelude::length(written) <= 254 && !name.empty() &&
        !prelude::any(text_codes(written), [&](std::int64_t c) { return text_is_blank(c); }) &&
        1 < prelude::size(parts) &&
        prelude::all(parts, [&](const std::string& part) { return !part.empty(); })) {
      return quoted_value(written, written);
    }
    return Read{Read::Unfit{}};
  }
  return Read{Read::Unfit{}};
}

DECORUM_APART Read kind_read(
  const Kind& kind,
  const std::string& language,
  const std::string& written,
  const std::string& quote
) {
  std::string value = text_strip(written);
  const std::function<Locale(const std::optional<std::string>&)> locale = [&](const std::optional<std::string>& own) -> Locale {
    return locale_of(prelude::value_or(own, [&] { return language.empty() ? "en-US" : language; }));
  };
  if (prelude::is<Kind::Text>(kind)) {
    return value.empty() ? Read{Read::Unfit{}} : quoted_value(value, value);
  } else if (prelude::is<Kind::Number>(kind)) {
    return read_number(value);
  } else if (prelude::is<Kind::Integer>(kind)) {
    return read_integer(value);
  } else if (prelude::is<Kind::YesNo>(kind)) {
    return read_yes_no("yes", "no", value);
  } else if (const auto* it = prelude::get<Kind::YesNoAs>(kind)) {
    const Phrase& yes = it->yes;
    const Phrase& no = it->no;
    return read_yes_no(phrase_text_in(yes, language), phrase_text_in(no, language), value);
  } else if (const auto* it = prelude::get<Kind::Digits>(kind)) {
    const std::int64_t count = it->count;
    return read_digits(count, value);
  } else if (const auto* it = prelude::get<Kind::Date>(kind)) {
    const std::optional<std::string>& own = it->locale;
    return read_date(locale(own), value);
  } else if (const auto* it = prelude::get<Kind::Time>(kind)) {
    const std::optional<std::string>& own = it->locale;
    return read_time(locale(own), value);
  } else if (const auto* it = prelude::get<Kind::Phone>(kind)) {
    const std::optional<std::string>& home = it->home;
    return read_phone(home.value_or(""), value, quote);
  } else if (prelude::is<Kind::Email>(kind)) {
    return read_email(value);
  } else if (const auto* it = prelude::get<Kind::OneOf>(kind)) {
    const List<std::string>& values = it->values;
    return read_one_of(values, value);
  } else if (prelude::is<Kind::Custom>(kind)) {
    return Read{Read::Outside{}};
  } else {
    prelude::unreachable();
  }
}

DECORUM_APART Read read_of_answer(const Json_& answer) {
  std::optional<Json_> value = json_get(answer, "problem");
  std::optional<Json_> value2 = json_get(answer, "value");
  std::optional<std::string> value3 = prelude::and_then(json_get(answer, "text"), json_as_text);
  if (value.has_value() && prelude::is<Json_::Str>(*value)) {
    const std::string& why = prelude::as<Json_::Str>(*value).text;
    return Read{Read::Problem{.why = why}};
  }
  if (value2.has_value() && value3.has_value()) {
    const Json_& found = *value2;
    const std::string& text = *value3;
    return Read{Read::Value{.data = json_text(found), .text = text}};
  }
  return Read{Read::Unfit{}};
}

std::string kind_form(const Kind& kind) {
  if (prelude::is<Kind::Text>(kind)) {
    return "text";
  } else if (prelude::is<Kind::Number>(kind)) {
    return "a number";
  } else if (prelude::is<Kind::Integer>(kind)) {
    return "a whole number";
  } else if (prelude::is<Kind::YesNo>(kind) ||
      prelude::is<Kind::YesNoAs>(kind)) {
    return "true or false";
  } else if (prelude::is<Kind::Date>(kind)) {
    return "a day like 2026-12-26";
  } else if (prelude::is<Kind::Time>(kind)) {
    return "a time like 18:30";
  } else if (prelude::is<Kind::Phone>(kind)) {
    return "a phone number like +13125550100";
  } else if (prelude::is<Kind::Email>(kind)) {
    return "an email address";
  } else if (const auto* it = prelude::get<Kind::OneOf>(kind)) {
    const List<std::string>& values = it->values;
    return text_either(
      prelude::map(values, [&](const std::string& value) -> std::string { return prelude::quote(value); })
    );
  } else {
    return kind_hint(kind);
  }
}

bool kind_accepts(const Kind& kind, const Json_& value) {
  if (prelude::is<Kind::Custom>(kind)) {
    return true;
  }
  if (prelude::is<Kind::YesNo>(kind) && prelude::is<Json_::Bool>(value)) {
    return true;
  }
  if (prelude::is<Kind::YesNoAs>(kind) && prelude::is<Json_::Bool>(value)) {
    return true;
  }
  if (prelude::is<Kind::Number>(kind) && prelude::is<Json_::Num>(value)) {
    return true;
  }
  if (prelude::is<Kind::Integer>(kind) && prelude::is<Json_::Num>(value)) {
    return json_as_int(value).has_value();
  }
  if (prelude::is<Kind::YesNo>(kind)) {
    return false;
  }
  if (prelude::is<Kind::YesNoAs>(kind)) {
    return false;
  }
  if (prelude::is<Kind::Number>(kind)) {
    return false;
  }
  if (prelude::is<Kind::Integer>(kind)) {
    return false;
  }
  if (prelude::is<Kind::OneOf>(kind) && prelude::is<Json_::Str>(value)) {
    const List<std::string>& values = prelude::as<Kind::OneOf>(kind).values;
    const std::string& written = prelude::as<Json_::Str>(value).text;
    return prelude::contains(values, written);
  }
  if (prelude::is<Json_::Str>(value)) {
    const std::string& written = prelude::as<Json_::Str>(value).text;
    Read value2 = kind_read(kind, "", written, "");
    if (prelude::is<Read::Value>(value2)) {
      const std::string& data = prelude::as<Read::Value>(value2).data;
      return data == json_text(value);
    }
    return false;
  }
  return false;
}

DECORUM_APART std::optional<std::string> kind_locale(const Kind& kind) {
  if (const auto* it = prelude::get<Kind::Date>(kind)) {
    const std::optional<std::string>& locale = it->locale;
    return locale;
  } else if (const auto* it = prelude::get<Kind::Time>(kind)) {
    const std::optional<std::string>& locale = it->locale;
    return locale;
  } else {
    return std::optional<std::string>();
  }
}

DECORUM_APART std::optional<std::string> kind_fault(const Kind& kind) {
  if (prelude::is<Kind::Phone>(kind) && prelude::as<Kind::Phone>(kind).home.has_value()) {
    const std::string& home = *prelude::as<Kind::Phone>(kind).home;
    std::string digits = prelude::drop_text(1, home);
    if (prelude::take_text(1, home) == "+" && only_digits(digits) && prelude::length(digits) <= 3 &&
        prelude::take_text(1, digits) != "0") {
      return std::optional<std::string>();
    }
    return std::optional<std::string>(
      prelude::cat("a country code looks like \"+1\" or \"+44\", but this one is \"", home, "\"")
    );
  }
  return prelude::and_then(
    kind_locale(kind),
    [&](const std::string& locale) -> std::optional<std::string> {
      return locale_is_known(locale)
        ? std::optional<std::string>()
        : std::optional<std::string>(
          prelude::cat("there's no locale ", prelude::quote(locale), ". Write it like de-DE")
        );
    }
  );
}

DECORUM_APART std::optional<Kind> kind_of_json(const Json_& json) {
  if (prelude::is<Json_::Str>(json) && prelude::as<Json_::Str>(json).text == "text") {
    return std::optional<Kind>(Kind{Kind::Text{}});
  }
  if (prelude::is<Json_::Str>(json) && prelude::as<Json_::Str>(json).text == "number") {
    return std::optional<Kind>(Kind{Kind::Number{}});
  }
  if (prelude::is<Json_::Str>(json) && prelude::as<Json_::Str>(json).text == "integer") {
    return std::optional<Kind>(Kind{Kind::Integer{}});
  }
  if (prelude::is<Json_::Str>(json) && prelude::as<Json_::Str>(json).text == "yesNo") {
    return std::optional<Kind>(Kind{Kind::YesNo{}});
  }
  if (prelude::is<Json_::Str>(json) && prelude::as<Json_::Str>(json).text == "date") {
    return std::optional<Kind>(Kind{Kind::Date{.locale = std::optional<std::string>()}});
  }
  if (prelude::is<Json_::Str>(json) && prelude::as<Json_::Str>(json).text == "time") {
    return std::optional<Kind>(Kind{Kind::Time{.locale = std::optional<std::string>()}});
  }
  if (prelude::is<Json_::Str>(json) && prelude::as<Json_::Str>(json).text == "phone") {
    return std::optional<Kind>(Kind{Kind::Phone{.home = std::optional<std::string>()}});
  }
  if (prelude::is<Json_::Str>(json) && prelude::as<Json_::Str>(json).text == "email") {
    return std::optional<Kind>(Kind{Kind::Email{}});
  }
  if (prelude::is<Json_::Obj>(json) && !prelude::as<Json_::Obj>(json).fields.empty() &&
      prelude::as<Json_::Obj>(json).fields.front().first == "digits" &&
      prelude::is<Json_::Num>(prelude::as<Json_::Obj>(json).fields.front().second) &&
      prelude::drop(prelude::as<Json_::Obj>(json).fields, 1).empty()) {
    const std::string& count = prelude::as<Json_::Num>(
      prelude::as<Json_::Obj>(json).fields.front().second
    ).text;
    return only_digits(count) && prelude::length(count) <= 3 && count != "0"
      ? std::optional<Kind>(Kind{Kind::Digits{.count = digits_of(count)}})
      : std::optional<Kind>();
  }
  if (prelude::is<Json_::Obj>(json) && !prelude::as<Json_::Obj>(json).fields.empty() &&
      prelude::as<Json_::Obj>(json).fields.front().first == "date" &&
      prelude::is<Json_::Str>(prelude::as<Json_::Obj>(json).fields.front().second) &&
      prelude::drop(prelude::as<Json_::Obj>(json).fields, 1).empty()) {
    const std::string& locale = prelude::as<Json_::Str>(
      prelude::as<Json_::Obj>(json).fields.front().second
    ).text;
    return std::optional<Kind>(Kind{Kind::Date{.locale = std::optional<std::string>(locale)}});
  }
  if (prelude::is<Json_::Obj>(json) && !prelude::as<Json_::Obj>(json).fields.empty() &&
      prelude::as<Json_::Obj>(json).fields.front().first == "time" &&
      prelude::is<Json_::Str>(prelude::as<Json_::Obj>(json).fields.front().second) &&
      prelude::drop(prelude::as<Json_::Obj>(json).fields, 1).empty()) {
    const std::string& locale = prelude::as<Json_::Str>(
      prelude::as<Json_::Obj>(json).fields.front().second
    ).text;
    return std::optional<Kind>(Kind{Kind::Time{.locale = std::optional<std::string>(locale)}});
  }
  if (prelude::is<Json_::Obj>(json) && !prelude::as<Json_::Obj>(json).fields.empty() &&
      prelude::as<Json_::Obj>(json).fields.front().first == "phone" &&
      prelude::is<Json_::Str>(prelude::as<Json_::Obj>(json).fields.front().second) &&
      prelude::drop(prelude::as<Json_::Obj>(json).fields, 1).empty()) {
    const std::string& home = prelude::as<Json_::Str>(
      prelude::as<Json_::Obj>(json).fields.front().second
    ).text;
    return std::optional<Kind>(Kind{Kind::Phone{.home = std::optional<std::string>(home)}});
  }
  if (prelude::is<Json_::Obj>(json) && !prelude::as<Json_::Obj>(json).fields.empty() &&
      prelude::as<Json_::Obj>(json).fields.front().first == "yesNo" &&
      prelude::is<Json_::List>(prelude::as<Json_::Obj>(json).fields.front().second) &&
      !prelude::as<Json_::List>(prelude::as<Json_::Obj>(json).fields.front().second).items.empty() &&
      !prelude::drop(
        prelude::as<Json_::List>(prelude::as<Json_::Obj>(json).fields.front().second).items,
        1
      ).empty() &&
      prelude::drop(
        prelude::drop(prelude::as<Json_::List>(prelude::as<Json_::Obj>(json).fields.front().second).items, 1),
        1
      ).empty() &&
      prelude::drop(prelude::as<Json_::Obj>(json).fields, 1).empty()) {
    const Json_& yes = prelude::as<Json_::List>(
      prelude::as<Json_::Obj>(json).fields.front().second
    ).items.front();
    Json_ no = prelude::drop(
      prelude::as<Json_::List>(prelude::as<Json_::Obj>(json).fields.front().second).items,
      1
    ).front();
    return prelude::and_then(
      phrase_of_json(yes),
      [&](const Phrase& yes2) -> std::optional<Kind> {
        return prelude::map_some(
          phrase_of_json(no),
          [&](const Phrase& no2) -> Kind { return Kind{Kind::YesNoAs{.yes = yes2, .no = no2}}; }
        );
      }
    );
  }
  if (prelude::is<Json_::Obj>(json) && !prelude::as<Json_::Obj>(json).fields.empty() &&
      prelude::as<Json_::Obj>(json).fields.front().first == "oneOf" &&
      prelude::is<Json_::List>(prelude::as<Json_::Obj>(json).fields.front().second) &&
      prelude::drop(prelude::as<Json_::Obj>(json).fields, 1).empty()) {
    const List<Json_>& values = prelude::as<Json_::List>(
      prelude::as<Json_::Obj>(json).fields.front().second
    ).items;
    List<std::string> texts = prelude::filter_map(values, json_as_text);
    return prelude::size(texts) == prelude::size(values)
      ? std::optional<Kind>(Kind{Kind::OneOf{.values = texts}})
      : std::optional<Kind>();
  }
  if (prelude::is<Json_::Obj>(json) && !prelude::as<Json_::Obj>(json).fields.empty() &&
      prelude::as<Json_::Obj>(json).fields.front().first == "custom" &&
      prelude::is<Json_::Str>(prelude::as<Json_::Obj>(json).fields.front().second) &&
      prelude::drop(prelude::as<Json_::Obj>(json).fields, 1).empty()) {
    const std::string& hint = prelude::as<Json_::Str>(
      prelude::as<Json_::Obj>(json).fields.front().second
    ).text;
    return std::optional<Kind>(Kind{Kind::Custom{.hint = hint}});
  }
  return std::optional<Kind>();
}

DECORUM_APART Json_ kind_json(const Kind& kind) {
  if (prelude::is<Kind::Text>(kind)) {
    return Json_{Json_::Str{.text = "text"}};
  } else if (prelude::is<Kind::Number>(kind)) {
    return Json_{Json_::Str{.text = "number"}};
  } else if (prelude::is<Kind::Integer>(kind)) {
    return Json_{Json_::Str{.text = "integer"}};
  } else if (prelude::is<Kind::YesNo>(kind)) {
    return Json_{Json_::Str{.text = "yesNo"}};
  } else if (const auto* it = prelude::get<Kind::YesNoAs>(kind)) {
    const Phrase& yes = it->yes;
    const Phrase& no = it->no;
    return Json_{Json_::Obj{
      .fields = List<std::pair<std::string, Json_>>{
        std::pair<std::string, Json_>{
          "yesNo",
          Json_{Json_::List{.items = List<Json_>{phrase_json(yes), phrase_json(no)}}}
        }
      }
    }};
  } else if (const auto* it = prelude::get<Kind::Digits>(kind)) {
    const std::int64_t count = it->count;
    return Json_{Json_::Obj{
      .fields = List<std::pair<std::string, Json_>>{
        std::pair<std::string, Json_>{"digits", Json_{Json_::Num{.text = std::to_string(count)}}}
      }
    }};
  } else if (const auto* it = prelude::get<Kind::Date>(kind)) {
    const std::optional<std::string>& locale = it->locale;
    return kind_json_with("date", locale);
  } else if (const auto* it = prelude::get<Kind::Time>(kind)) {
    const std::optional<std::string>& locale = it->locale;
    return kind_json_with("time", locale);
  } else if (const auto* it = prelude::get<Kind::Phone>(kind)) {
    const std::optional<std::string>& home = it->home;
    return kind_json_with("phone", home);
  } else if (prelude::is<Kind::Email>(kind)) {
    return Json_{Json_::Str{.text = "email"}};
  } else if (const auto* it = prelude::get<Kind::OneOf>(kind)) {
    const List<std::string>& values = it->values;
    return Json_{Json_::Obj{
      .fields = List<std::pair<std::string, Json_>>{
        std::pair<std::string, Json_>{
          "oneOf",
          Json_{Json_::List{
            .items = prelude::map(
              values,
              [&](const std::string& value) -> Json_ { return Json_{Json_::Str{.text = value}}; }
            )
          }}
        }
      }
    }};
  } else if (const auto* it = prelude::get<Kind::Custom>(kind)) {
    const std::string& hint = it->hint;
    return Json_{Json_::Obj{
      .fields = List<std::pair<std::string, Json_>>{
        std::pair<std::string, Json_>{"custom", Json_{Json_::Str{.text = hint}}}
      }
    }};
  } else {
    prelude::unreachable();
  }
}

DECORUM_APART static Json_ kind_json_with(const std::string& name, const std::optional<std::string>& more) {
  return prelude::value_or(
    prelude::map_some(
      more,
      [&](const std::string& x) -> Json_ {
        return Json_{Json_::Obj{
          .fields = List<std::pair<std::string, Json_>>{
            std::pair<std::string, Json_>{name, Json_{Json_::Str{.text = x}}}
          }
        }};
      }
    ),
    [&] { return Json_{Json_::Str{.text = name}}; }
  );
}

}  // namespace decorum::core
