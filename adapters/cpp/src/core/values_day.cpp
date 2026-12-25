// Generated from core/ by `lake exe render`. Don't edit it.

#include "core/values_day.hpp"

#include "core/data_numeral.hpp"

namespace decorum::core {

std::string padded(std::int64_t width, std::int64_t n) {
  std::string text = std::to_string(n);
  return prelude::cat(zeros(prelude::minus(width, prelude::length(text))), text);
}

std::string day_text(const Day& d) {
  return prelude::cat(padded(4, d.year), "-", padded(2, d.month), "-", padded(2, d.day));
}

std::int64_t day_number(const Day& d) {
  std::int64_t year = d.month <= 2 ? prelude::minus(d.year, 1) : d.year;
  std::int64_t month = d.month <= 2 ? d.month + 9 : prelude::minus(d.month, 3);
  return prelude::minus(
    prelude::minus(year * 365 + prelude::div(year, 4), prelude::div(year, 100)) + prelude::div(year, 400) +
    prelude::div(month * 153 + 2, 5) +
    d.day,
    1
  );
}

/// The day with this number.
DECORUM_APART static Day day_of_number(std::int64_t n) {
  std::int64_t rest = prelude::mod(n, 146097);
  std::int64_t year = prelude::div(
    prelude::minus(
      prelude::minus(rest, prelude::div(rest, 1460)) + prelude::div(rest, 36524),
      prelude::div(rest, 146096)
    ),
    365
  );
  std::int64_t in_year = prelude::minus(
    rest,
    prelude::minus(365 * year + prelude::div(year, 4), prelude::div(year, 100))
  );
  std::int64_t from_march = prelude::div(5 * in_year + 2, 153);
  std::int64_t month = from_march < 10 ? from_march + 3 : prelude::minus(from_march, 9);
  return Day{
    .year = prelude::div(n, 146097) * 400 + year + (month <= 2 ? 1 : 0),
    .month = month,
    .day = prelude::minus(in_year, prelude::div(153 * from_march + 2, 5)) + 1
  };
}

/// The day that comes `days` later.
DECORUM_APART static Day day_after(const Day& d, std::int64_t days) {
  return day_of_number(day_number(d) + days);
}

bool day_exists(const Day& d) {
  return d.year > 0 && d.day != 0 && d.month <= 12 && d.month != 0 && day_of_number(day_number(d)) == d;
}

std::int64_t day_weekday(const Day& d) {
  return prelude::mod(day_number(d) + 3, 7);
}

const List<std::string>& weekdays() {
  static const List<std::string> it = List<std::string>{
    "Sunday",
    "Monday",
    "Tuesday",
    "Wednesday",
    "Thursday",
    "Friday",
    "Saturday"
  };
  return it;
}

std::string day_weekday_name(const Day& d) {
  return prelude::first(prelude::drop(weekdays(), day_weekday(d))).value_or("");
}

std::string day_short(const Day& d) {
  return prelude::cat(prelude::take_text(3, day_weekday_name(d)), " ", day_text(d));
}

DECORUM_APART std::optional<Day> day_read(const std::string& written) {
  List<std::string> value = prelude::split(written, "-");
  if (!value.empty() && !prelude::drop(value, 1).empty() &&
      !prelude::drop(prelude::drop(value, 1), 1).empty() &&
      prelude::drop(prelude::drop(prelude::drop(value, 1), 1), 1).empty()) {
    const std::string& year = value.front();
    std::string month = prelude::drop(value, 1).front();
    std::string day = prelude::drop(prelude::drop(value, 1), 1).front();
    if (prelude::length(year) == 4 && prelude::length(month) == 2 && prelude::length(day) == 2 &&
        only_digits(year) &&
        only_digits(month) &&
        only_digits(day)) {
      return std::optional<Day>(
        Day{.year = digits_of(year), .month = digits_of(month), .day = digits_of(day)}
      );
    }
    return std::optional<Day>();
  }
  return std::optional<Day>();
}

std::optional<std::int64_t> minute_in(const std::string& written) {
  List<std::string> value = prelude::split(written, ":");
  if (!value.empty() && !prelude::drop(value, 1).empty() &&
      prelude::drop(prelude::drop(value, 1), 1).empty()) {
    const std::string& hour = value.front();
    std::string minute = prelude::drop(value, 1).front();
    if (prelude::length(hour) == 2 && prelude::length(minute) == 2 && only_digits(hour) &&
        only_digits(minute) &&
        digits_of(hour) < 24 &&
        digits_of(minute) < 60) {
      return std::optional<std::int64_t>(digits_of(hour) * 60 + digits_of(minute));
    }
    return std::optional<std::int64_t>();
  }
  return std::optional<std::int64_t>();
}

/// `18:05`
static std::string minute_text(std::int64_t minute) {
  return prelude::cat(padded(2, prelude::div(minute, 60)), ":", padded(2, prelude::mod(minute, 60)));
}

DECORUM_APART std::optional<Moment> moment_read(const std::string& written) {
  const std::function<std::optional<Day>(const std::string&)> day = [&](const std::string& text) -> std::optional<Day> {
    return prelude::and_then(
      day_read(text),
      [&](const Day& day2) -> std::optional<Day> {
        return day_exists(day2) ? std::optional<Day>(day2) : std::optional<Day>();
      }
    );
  };
  List<std::string> value = prelude::split(written, "T");
  if (!value.empty() && prelude::drop(value, 1).empty()) {
    const std::string& date = value.front();
    return prelude::map_some(day(date), [&](const Day& day2) -> Moment { return Moment{.day = day2}; });
  }
  if (!value.empty() && !prelude::drop(value, 1).empty() &&
      prelude::drop(prelude::drop(value, 1), 1).empty()) {
    const std::string& date = value.front();
    std::string time = prelude::drop(value, 1).front();
    return prelude::and_then(
      day(date),
      [&](const Day& day2) -> std::optional<Moment> {
        return prelude::map_some(
          minute_in(time),
          [&](std::int64_t minute) -> Moment {
            return Moment{.day = day2, .minute = std::optional<std::int64_t>(minute)};
          }
        );
      }
    );
  }
  return std::optional<Moment>();
}

std::string moment_fault(const std::string& written) {
  return prelude::cat(
    "today must be a date like \"2026-12-22\" or a date and time like \"2026-12-22T18:00\", but is \"",
    written,
    "\""
  );
}

std::string moment_text(const Moment& m) {
  return prelude::cat(
    day_text(m.day),
    prelude::map_some(
      m.minute,
      [&](std::int64_t minute) -> std::string { return prelude::cat("T", minute_text(minute)); }
    ).value_or("")
  );
}

DECORUM_APART Moment moment_at(std::int64_t now, std::int64_t offset) {
  std::int64_t minutes = prelude::div(now, 60000);
  std::int64_t size = digits_of(prelude::drop_text(offset < 0 ? 1 : 0, std::to_string(offset)));
  std::int64_t there = offset < 0 ? prelude::minus(minutes, size) : minutes + size;
  return Moment{
    .day = day_after(Day{.year = 1970, .month = 1, .day = 1}, prelude::div(there, 1440)),
    .minute = std::optional<std::int64_t>(prelude::mod(there, 1440))
  };
}

std::string coming_days(const Day& day) {
  List<std::string> days = prelude::map(
    List<std::int64_t>{0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13},
    [&](std::int64_t n) -> std::string { return day_short(day_after(day, n)); }
  );
  return prelude::cat(
    "today and the days after it, for your notes: ",
    prelude::join(days, ", "),
    ". Aloud, say them as people do."
  );
}

}  // namespace decorum::core
