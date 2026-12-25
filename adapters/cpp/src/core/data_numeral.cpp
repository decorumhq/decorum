// Generated from core/ by `lake exe render`. Don't edit it.

#include "core/data_numeral.hpp"

#include "core/text_tables.hpp"

namespace decorum::core {

std::int64_t digits_of(const std::string& text) {
  return prelude::fold<std::int64_t>(
    text_codes(text),
    [&](std::int64_t n, std::int64_t c) -> std::int64_t { return n * 10 + prelude::minus(c, 48); },
    0
  );
}

bool is_digit(std::int64_t c) {
  return 48 <= c && c <= 57;
}

bool only_digits(const std::string& text) {
  return !text.empty() && prelude::all(text_codes(text), is_digit);
}

const std::int64_t& largest() {
  static const std::int64_t it = 9007199254740991;
  return it;
}

/// How many zeros a text starts with.
static std::int64_t zeros_before(const List<std::string>& digits) {
  return prelude::size(prelude::take_while(digits, [&](const std::string& c) { return c == "0"; }));
}

DECORUM_APART Numeral numeral_of(
  bool negative,
  const std::string& whole,
  const std::string& part,
  std::int64_t up,
  std::int64_t down
) {
  std::string all = prelude::cat(whole, part);
  List<std::string> digits = prelude::chars(all);
  std::int64_t front = zeros_before(digits);
  if (front == prelude::size(digits)) {
    return Numeral{};
  }
  std::int64_t back = zeros_before(prelude::reverse(digits));
  return Numeral{
    .negative = negative,
    .digits = prelude::take_text(
      prelude::minus(prelude::minus(prelude::size(digits), front), back),
      prelude::drop_text(front, all)
    ),
    .up = prelude::minus(up + prelude::length(whole), prelude::min(front, up + prelude::length(whole))),
    .down = down + prelude::minus(front, up + prelude::length(whole))
  };
}

std::string zeros(std::int64_t count) {
  return prelude::take_text(count, "0000000000000000000000");
}

std::string numeral_text(const Numeral& n) {
  std::int64_t count = prelude::length(n.digits);
  std::string first = prelude::cat(
    prelude::take_text(1, n.digits),
    count == 1 ? "" : prelude::cat(".", prelude::drop_text(1, n.digits))
  );
  std::string size{};
  if (count == 0) {
    size = "0";
  } else if (n.down < n.up) {
    std::int64_t whole = prelude::minus(n.up, n.down);
    if (21 < whole) {
      size = prelude::cat(first, "e+", prelude::minus(whole, 1));
    } else {
      size = count <= whole
        ? prelude::cat(n.digits, zeros(prelude::minus(whole, count)))
        : prelude::cat(prelude::take_text(whole, n.digits), ".", prelude::drop_text(whole, n.digits));
    }
  } else {
    std::int64_t gap = prelude::minus(n.down, n.up);
    size = 5 < gap ? prelude::cat(first, "e-", gap + 1) : prelude::cat("0.", zeros(gap), n.digits);
  }
  return n.negative ? prelude::cat("-", size) : size;
}

/// The number after an `e`. Zeros before it don't count. Everything above 99999999 is the same, because no text has enough digits to make up
/// for it.
static std::optional<std::int64_t> power_of(const std::string& digits) {
  if (!only_digits(digits)) {
    return std::optional<std::int64_t>();
  }
  std::string rest = prelude::drop_text(zeros_before(prelude::chars(digits)), digits);
  return std::optional<std::int64_t>(prelude::length(rest) <= 8 ? digits_of(rest) : 99999999);
}

/// What's left of a number from its `e` on, as up and down.
static std::optional<std::pair<std::int64_t, std::int64_t>> power_in(const List<std::string>& parts) {
  if (parts.empty()) {
    return std::optional<std::pair<std::int64_t, std::int64_t>>(std::pair<std::int64_t, std::int64_t>{0, 0});
  }
  if (!parts.empty() && !prelude::drop(parts, 1).empty() &&
      prelude::drop(prelude::drop(parts, 1), 1).empty()) {
    std::string digits = prelude::drop(parts, 1).front();
    return prelude::map_some(
      power_of(digits),
      [&](std::int64_t n) -> std::pair<std::int64_t, std::int64_t> {
        return std::pair<std::int64_t, std::int64_t>{n, 0};
      }
    );
  }
  if (!parts.empty() && !prelude::drop(parts, 1).empty() && prelude::drop(parts, 1).front() == "+" &&
      !prelude::drop(prelude::drop(parts, 1), 1).empty() &&
      prelude::drop(prelude::drop(prelude::drop(parts, 1), 1), 1).empty()) {
    std::string digits = prelude::drop(prelude::drop(parts, 1), 1).front();
    return prelude::map_some(
      power_of(digits),
      [&](std::int64_t n) -> std::pair<std::int64_t, std::int64_t> {
        return std::pair<std::int64_t, std::int64_t>{n, 0};
      }
    );
  }
  if (!parts.empty() && !prelude::drop(parts, 1).empty() && prelude::drop(parts, 1).front() == "-" &&
      !prelude::drop(prelude::drop(parts, 1), 1).empty() &&
      prelude::drop(prelude::drop(prelude::drop(parts, 1), 1), 1).empty()) {
    std::string digits = prelude::drop(prelude::drop(parts, 1), 1).front();
    return prelude::map_some(
      power_of(digits),
      [&](std::int64_t n) -> std::pair<std::int64_t, std::int64_t> {
        return std::pair<std::int64_t, std::int64_t>{0, n};
      }
    );
  }
  return std::optional<std::pair<std::int64_t, std::int64_t>>();
}

/// Whether other languages can read the number, and not as infinite or as zero. The largest number they have starts with 0.17976931348623157 ×
/// 10^309, and the smallest one is about 0.5 × 10^-323. Some programs write these two for "no limit".
static bool numeral_is_common(const Numeral& n) {
  const std::function<bool(const std::string&, const std::string&)> ordered = [&](const std::string& a, const std::string& b) {
    return prelude::first(prelude::sorted(List<std::string>{a, b})) == std::optional<std::string>(a);
  };
  return (n.up < n.down + 309 && n.down < n.up + 323) ||
      (n.up == n.down + 309 && ordered(n.digits, "17976931348623157")) ||
      (n.down == n.up + 323 && ordered("3", n.digits));
}

DECORUM_APART std::optional<Numeral> numeral_read(const std::string& text) {
  List<std::string> parts = prelude::pieces(text, "-+.eE");
  bool negative = prelude::first(parts) == std::optional<std::string>("-");
  List<std::string> parts2 = negative ? prelude::drop(parts, 1) : parts;
  if (parts2.empty()) {
    return std::optional<Numeral>();
  }
  const std::string& whole = parts2.front();
  List<std::string> rest = prelude::drop(parts2, 1);
  if (!only_digits(whole) || (prelude::take_text(1, whole) == "0" && prelude::length(whole) != 1)) {
    return std::optional<Numeral>();
  }
  std::string part = prelude::first(rest) == std::optional<std::string>(".")
    ? prelude::first(prelude::drop(rest, 1)).value_or("")
    : "0";
  List<std::string> rest2 = prelude::first(rest) == std::optional<std::string>(".")
    ? prelude::drop(rest, 2)
    : rest;
  if (!only_digits(part) ||
      !prelude::map_some(
        prelude::first(rest2),
        [&](const std::string& e) { return e == "e" || e == "E"; }
      ).value_or(true)) {
    return std::optional<Numeral>();
  }
  std::optional<Numeral> read_ = prelude::map_some(
    power_in(rest2),
    [&](std::pair<std::int64_t, std::int64_t> x) -> Numeral {
      const std::int64_t up = x.first;
      const std::int64_t down = x.second;
      return numeral_of(negative, whole, part, up, down);
    }
  );
  return read_.has_value() && numeral_is_common(*read_) ? read_ : std::optional<Numeral>();
}

std::optional<std::int64_t> numeral_fixed(const Numeral& n) {
  if (n.digits.empty()) {
    return std::optional<std::int64_t>(0);
  }
  if (n.up + 4 < n.down) {
    return std::optional<std::int64_t>(0);
  }
  std::int64_t keep = prelude::minus(n.up + 4, n.down);
  if (16 < keep) {
    return std::optional<std::int64_t>();
  }
  std::int64_t kept = digits_of(
    prelude::cat(prelude::take_text(keep, n.digits), zeros(prelude::minus(keep, prelude::length(n.digits))))
  );
  std::string rest = prelude::drop_text(keep, n.digits);
  std::int64_t next = digits_of(prelude::take_text(1, rest));
  bool up = n.negative && rest == "5" ? false : 5 <= next;
  std::int64_t size = up ? kept + 1 : kept;
  return largest() < size
    ? std::optional<std::int64_t>()
    : std::optional<std::int64_t>(n.negative ? -size : size);
}

}  // namespace decorum::core
