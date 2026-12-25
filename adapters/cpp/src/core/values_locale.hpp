// Generated from core/ by `lake exe render`. Don't edit it.

// # How dates and times are said in each language
//
// The names and patterns are from CLDR. `Tables/make.ts` writes them into the tables. A locale that isn't in them is refused, because
// otherwise a typing mistake would make an agent say dates in another language.
#pragma once

#include "core/values_day.hpp"
#include "prelude.hpp"

namespace decorum::core {

/// A line for each locale that differs from the one above it: the lines of its names and patterns, its digit for 0, and its calendar.
const std::string& locale_locale_table();

const std::string& locale_weekday_table();

const std::string& locale_month_table();

const std::string& locale_pattern_table();

const std::string& locale_alias_table();

/// A line like `es=Spanish=español` for each language, and for those tags that have a name of their own. It also has languages for which we don't
/// know how to say a date, such as Haitian Creole.
const std::string& locale_name_table();

/// What a line of a table has behind `name` and `mark`.
std::optional<std::string> line_for(
  const std::string& table,
  const std::string& name,
  const std::string& mark
);

/// How a locale writes dates and times. In the patterns, names in braces stand for the parts, such as `{E}, {M} {d}, {y}`.
struct Locale {
  List<std::string> weekdays = {};
  List<std::string> months = {};
  std::string date = "";
  /// A date `{1}` with a time `{0}`.
  std::string both = "";
  std::string time = "";
  /// What `{a}` stands for: the two halves of the day, or each hour of it.
  List<std::string> periods = {};
  /// The code point of the digit 0. The other digits follow it.
  std::int64_t zero = 48;
  std::string calendar = "";

  bool operator==(const Locale&) const = default;
};

bool locale_is_ascii_letter(std::int64_t c);

bool locale_only_letters(const std::string& text, std::int64_t length);

/// A language tag in its usual form: `EN-us` is `en-US`, and `iw` is `he`. Returns `std::nullopt` for anything that has more than a language, a
/// script and a region, and for languages that aren't in the tables.
std::optional<std::string> locale_usual(const std::string& written);

/// The same, under the name that it has in the tables: `zh-TW` is `zh-Hant-TW` there.
std::optional<std::string> locale_tag_of(const std::string& written);

/// A tag and the ones above it, the longest first: `zh-Hant-TW`, `zh-Hant`, `zh`.
List<std::string> locale_above(const std::string& tag);

/// Whether there is such a locale, so that dates and times can be said in it.
bool locale_is_known(const std::string& tag);

/// The locale for a tag that has been checked. For others, it's American English.
Locale locale_of(const std::string& tag);

/// A day in words: `Thursday, January 14, 2027`.
std::string locale_day_text(const Locale& l, const Day& d);

/// A time of day: `6:05 PM`. `minute` counts from midnight.
std::string locale_time_text(const Locale& l, std::int64_t minute);

/// A day, with the time if there is one: `Thursday, January 14, 2027 at 6:05 PM`.
std::string locale_moment_text(const Locale& l, const Moment& m);

}  // namespace decorum::core
