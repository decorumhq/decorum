// Generated from core/ by `lake exe render`. Don't edit it.

// # Kinds: how the model writes a value
//
// Each kind has a hint for the model, checks what the model has written, and gives the text that is said for it.
#pragma once

#include "core/data_json.hpp"
#include "core/values_languages.hpp"
#include "prelude.hpp"

namespace decorum::core {

/// The kind of value that a question accepts.
struct Kind {
  /// Any text. This is the default.
  struct Text {
    bool operator==(const Text&) const = default;
  };

  /// A number, such as `1250.5`.
  struct Number {
    bool operator==(const Number&) const = default;
  };

  /// A whole number.
  struct Integer {
    bool operator==(const Integer&) const = default;
  };

  struct YesNo {
    bool operator==(const YesNo&) const = default;
  };

  /// A yes or no with its own words for both, such as "it is faulty" and "it is not faulty".
  struct YesNoAs {
    Phrase yes;
    Phrase no;

    bool operator==(const YesNoAs&) const = default;
  };

  /// A code with this many digits. The value is a text, because it can start with a zero. It's said digit by digit.
  struct Digits {
    std::int64_t count;

    bool operator==(const Digits&) const = default;
  };

  /// A calendar day, like `2027-01-14`. With a locale, it's always said the way it's done there.
  struct Date {
    std::optional<std::string> locale;

    bool operator==(const Date&) const = default;
  };

  /// A time of day in 24 hours, like `18:30`.
  struct Time {
    std::optional<std::string> locale;

    bool operator==(const Time&) const = default;
  };

  /// A phone number with its country code. `home` is the country code of most users, like `+1`, for numbers without one.
  struct Phone {
    std::optional<std::string> home;

    bool operator==(const Phone&) const = default;
  };

  struct Email {
    bool operator==(const Email&) const = default;
  };

  /// One of a few fixed values.
  struct OneOf {
    List<std::string> values;

    bool operator==(const OneOf&) const = default;
  };

  /// A kind whose code runs in the application.
  struct Custom {
    std::string hint;

    bool operator==(const Custom&) const = default;
  };

  std::variant<Text, Number, Integer, YesNo, YesNoAs, Digits, Date, Time, Phone, Email, OneOf, Custom> value;

  bool operator==(const Kind&) const = default;
};

/// What became of something that the model wrote.
struct Read {
  /// `data` is the value as JSON text, and `text` is said for it.
  struct Value {
    std::string data;
    std::string text;

    bool operator==(const Value&) const = default;
  };

  /// What's wrong, for the model.
  struct Problem {
    std::string why;

    bool operator==(const Problem&) const = default;
  };

  /// It doesn't fit, and the model is told the hint again.
  struct Unfit {
    bool operator==(const Unfit&) const = default;
  };

  /// The code of the application has to read it. See `read_of_answer`.
  struct Outside {
    bool operator==(const Outside&) const = default;
  };

  std::variant<Value, Problem, Unfit, Outside> value;

  bool operator==(const Read&) const = default;
};

/// Tells the model how to write the value.
std::string kind_hint(const Kind& kind);

/// Turns what the model wrote into a value and the text for it. `language` is the one that the user speaks, or empty if the agent has none. `quote` has the user's
/// words that the model took the value from, as `text_plain` gives them.
Read kind_read(
  const Kind& kind,
  const std::string& language,
  const std::string& written,
  const std::string& quote
);

/// What the code of a custom kind has answered: `{ "value": …, "text": "…" }`, `{ "problem": "…" }`, or `null` if it doesn't fit. Anything else counts as `null`.
Read read_of_answer(const Json_& answer);

/// What the value of a kind looks like, in a message to the author of an agent.
std::string kind_form(const Kind& kind);

/// Whether a fact of this kind can have exactly this value. The values of custom kinds aren't checked.
bool kind_accepts(const Kind& kind, const Json_& value);

/// The locale of a date or a time that is always said the same way.
std::optional<std::string> kind_locale(const Kind& kind);

/// What's wrong with a kind, or `std::nullopt`.
std::optional<std::string> kind_fault(const Kind& kind);

/// Reads a kind the way it's written in an agent: `"date"`, `{ "digits": 6 }`, `{ "oneOf": ["garden", "bar"] }`.
std::optional<Kind> kind_of_json(const Json_& json);

/// The same, the other way round.
Json_ kind_json(const Kind& kind);

}  // namespace decorum::core
