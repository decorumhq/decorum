// Generated from core/ by `lake exe render`. Don't edit it.

// # Languages, and texts in several of them
#pragma once

#include "core/data_json.hpp"
#include "prelude.hpp"

namespace decorum::core {

/// A text, or one for each language of the agent: `{ "en": "One moment.", "es": "Un momento." }`.
struct Phrase {
  struct Same {
    std::string text;

    bool operator==(const Same&) const = default;
  };

  struct Each {
    List<std::pair<std::string, std::string>> texts;

    bool operator==(const Each&) const = default;
  };

  std::variant<Same, Each> value;

  bool operator==(const Phrase&) const = default;
};

/// The text for a language. If there is none, it's the first text.
std::string phrase_text_in(const Phrase& p, const std::string& language);

/// Reads a text or an object with texts. Returns `std::nullopt` for anything else, and if there is no text.
std::optional<Phrase> phrase_of_json(const Json_& json);

/// The phrase as it's written in an agent.
Json_ phrase_json(const Phrase& p);

/// The English names of scripts and regions.
const std::string& locale_place_table();

/// The English name of a language, for the model: `Spanish`, `Mexican Spanish`, `Spanish (Argentina)`. For a tag that isn't known, it's the
/// tag.
std::string language_name(const std::string& language);

/// Finds the entry of `languages` for a tag like `es` or `es-MX`, or for the name of a language, in English or in the language itself.
/// Returns `std::nullopt` if there is none.
std::optional<std::string> among(const List<std::string>& languages, const std::string& written);

}  // namespace decorum::core
