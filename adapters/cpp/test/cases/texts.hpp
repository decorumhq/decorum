// Generated from core/ by `lake exe render`. Don't edit it.

// # Answers calls of the functions about texts, JSON and values
//
// `answer` takes a call as JSON, such as `["plain", "Hello!"]`, and returns the result as JSON. It's printed for every language next to its tests,
// so each of them has to give the same answers.
#pragma once

#include "prelude.hpp"

namespace decorum::core {

/// Answers a line.
std::string texts_answer(const std::string& line);

}  // namespace decorum::core
