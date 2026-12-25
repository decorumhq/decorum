// Generated from core/ by `lake exe render`. Don't edit it.

// # Numbers as text
//
// Values of the application can have decimals, but every language writes and rounds its floating point numbers differently. So here a number is
// the text of its digits. It's always written the way JavaScript writes numbers, but no digit is lost.
#pragma once

#include "prelude.hpp"

namespace decorum::core {

/// The number that these digits stand for.
std::int64_t digits_of(const std::string& text);

/// Whether a code point is one of the digits from 0 to 9.
bool is_digit(std::int64_t c);

/// Whether a text has only the digits from 0 to 9, and at least one.
bool only_digits(const std::string& text);

/// The largest whole number that all languages can hold exactly: 2^53 - 1.
const std::int64_t& largest();

/// `±0.digits × 10^(up - down)`.
struct Numeral {
  bool negative = false;
  /// Without zeros at either end. It's empty for zero.
  std::string digits = "";
  std::int64_t up = 0;
  std::int64_t down = 0;

  bool operator==(const Numeral&) const = default;
};

/// The number `whole.part × 10^(up - down)`.
Numeral numeral_of(
  bool negative,
  const std::string& whole,
  const std::string& part,
  std::int64_t up,
  std::int64_t down
);

/// At most 22 zeros.
std::string zeros(std::int64_t count);

/// The number as JavaScript writes it: `1250.5`, `0.000001`, `1e+21`.
std::string numeral_text(const Numeral& n);

/// Reads a number as JSON allows it. Returns `std::nullopt` for one that isn't common.
std::optional<Numeral> numeral_read(const std::string& text);

/// In ten-thousandths, rounded, or `std::nullopt` if it's too large to be compared exactly. Half is rounded up, also below zero.
std::optional<std::int64_t> numeral_fixed(const Numeral& n);

}  // namespace decorum::core
