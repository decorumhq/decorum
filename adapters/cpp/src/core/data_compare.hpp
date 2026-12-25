// Generated from core/ by `lake exe render`. Don't edit it.

// # Comparing a value with the one that an eval expects
#pragma once

#include "core/data_json.hpp"
#include "prelude.hpp"

namespace decorum::core {

/// Whether a value is the expected one. An object can have more fields than expected. Texts are compared without their case and extra spaces, and a
/// number is equal to its text. `std::nullopt` is a field that's missing.
bool json_fits(const Json_& expected, const std::optional<Json_>& actual);

}  // namespace decorum::core
