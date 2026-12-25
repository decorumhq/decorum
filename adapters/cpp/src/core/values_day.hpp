// Generated from core/ by `lake exe render`. Don't edit it.

// # Days and times
//
// A day is a year, a month and a day of the month in our calendar, which is also used for the time before it was introduced. The clock and the
// time zone come from the adapter: it passes the local date and time, or milliseconds with the offset of the time zone.
#pragma once

#include "prelude.hpp"

namespace decorum::core {

/// A day in the Gregorian calendar.
struct Day {
  std::int64_t year;
  std::int64_t month;
  std::int64_t day;

  bool operator==(const Day&) const = default;
};

/// A number with at least `width` digits.
std::string padded(std::int64_t width, std::int64_t n);

/// `2027-01-14`
std::string day_text(const Day& d);

/// How many days come before this one, counted from March 1 of the year 0. The year starts in March here, so that February 29 is its last
/// day.
std::int64_t day_number(const Day& d);

/// Whether this day exists. There's no year 0.
bool day_exists(const Day& d);

/// 0 for Sunday.
std::int64_t day_weekday(const Day& d);

/// The English names, starting with Sunday.
const List<std::string>& weekdays();

/// The English name of the weekday.
std::string day_weekday_name(const Day& d);

/// A day the way it's shown to the model, which can also write it like this: `Thu 2027-01-14`.
std::string day_short(const Day& d);

/// Reads `2027-01-14`. The day may not exist. Returns `std::nullopt` if it's written in another way.
std::optional<Day> day_read(const std::string& written);

/// A day, and perhaps the time in minutes since midnight.
struct Moment {
  Day day;
  std::optional<std::int64_t> minute = std::nullopt;

  bool operator==(const Moment&) const = default;
};

/// Reads `18:05` as minutes since midnight.
std::optional<std::int64_t> minute_in(const std::string& written);

/// Reads a local date like `2026-12-22`, or a date and time like `2026-12-22T18:00`.
std::optional<Moment> moment_read(const std::string& written);

/// What's wrong with a `today` that `moment_read` refuses.
std::string moment_fault(const std::string& written);

/// `2026-12-22T18:00`, or only the date.
std::string moment_text(const Moment& m);

/// The local date and time at `now`, in milliseconds since 1970. `offset` is how many minutes the local time is ahead of UTC, so it's
/// negative in America.
Moment moment_at(std::int64_t now, std::int64_t offset);

/// What the model is told about the next two weeks if it has to note dates, because models are bad at counting days.
std::string coming_days(const Day& day);

}  // namespace decorum::core
