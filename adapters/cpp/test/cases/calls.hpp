// Generated from core/ by `lake exe render`. Don't edit it.

#pragma once

#include <functional>
#include <map>
#include <string>

#include "place.hpp"

namespace decorum::core {

/// Reads what a function needs, or a value, and writes the result.
using Case = std::function<void(const Place& at, Writer& to)>;

/// Every function that a recording can call. The place is the list of arguments.
const std::map<std::string, Case>& calls();

/// Every type that a recording can read and write again.
const std::map<std::string, Case>& types();

}  // namespace decorum::core
