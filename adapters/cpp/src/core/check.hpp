// Generated from core/ by `lake exe render`. Don't edit it.

// # Checking a configuration
//
// An agent is data, so mistakes in it can be found before anyone talks to it. `problems` lists all of them, in
// words for the developer. An agent with problems isn't started.
#pragma once

#include "core/agent.hpp"
#include "prelude.hpp"

namespace decorum::core {

List<std::string> agent_problems(const Agent& a);

/// All problems of the agent, in all of its languages.
List<std::string> agent_all_problems(const Agent& a);

}  // namespace decorum::core
