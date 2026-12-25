// Generated from core/ by `lake exe render`. Don't edit it.

// # Working backwards
//
// `todo` starts from a fact that is wanted and finds the steps that have to happen first. There is no other
// planner: asking for a phone number, looking up a customer, reading out a legal notice and getting a yes are
// all handled as the next thing that is missing.
#pragma once

#include "core/agent.hpp"
#include "core/state.hpp"
#include "prelude.hpp"

namespace decorum::core {

/// A step that has to happen next.
struct Todo {
  /// The model has to get this from the user or work it out.
  struct Ask {
    std::string fact;

    bool operator==(const Ask&) const = default;
  };

  /// This is left out, so continue without it.
  struct Skip {
    std::string fact;

    bool operator==(const Skip&) const = default;
  };

  /// Only the application can supply this, perhaps after the user has done something.
  struct Outside {
    std::string fact;

    bool operator==(const Outside&) const = default;
  };

  /// Everything this lookup or act needs is known, so it can start.
  struct Start {
    std::string fact;

    bool operator==(const Start&) const = default;
  };

  /// This line can be said now.
  struct Tell {
    std::string fact;

    bool operator==(const Tell&) const = default;
  };

  /// This is already running or being said.
  struct Busy {
    std::string fact;

    bool operator==(const Busy&) const = default;
  };

  /// This didn't work with the current values, but it may work with others.
  struct Fix {
    std::string fact;
    std::string reason;

    bool operator==(const Fix&) const = default;
  };

  /// This can't be done, at least for now. The model says why and doesn't ask for anything else that it
  /// needs.
  struct Stuck {
    std::string fact;
    std::string reason;

    bool operator==(const Stuck&) const = default;
  };

  std::variant<Ask, Skip, Outside, Start, Tell, Busy, Fix, Stuck> value;

  bool operator==(const Todo&) const = default;
};

bool todo_is_stuck(const Todo& todo2);

/// Whether the engine can do this without the user.
bool todo_is_ready(const Todo& todo2);

/// Whether this is something that didn't work with the current values.
bool todo_is_fix(const Todo& todo2);

/// Whether the fact is known or, for reference text, may be used.
bool fact_holds(const Fact& f, const State& s);

/// Removes values that can change without the user wanting something else. A change in one of those is no
/// reason to do something again, or to ask for it again.
List<Input> lasting(const Agent& a, const List<Input>& roots);

/// Whether the user has said no to this question. If only a lookup or the application says something else
/// now, it's still the same question.
bool refused_line(const Agent& a, const Fact& f, const State& s);

/// Whether the user has already been asked this three times.
bool worn_line(const Agent& a, const Fact& f, const State& s);

/// Whether this is running. A lookup that was started with values that have changed since doesn't count.
bool running(const Fact& f, const State& s);

/// The number of attempts that count against the limit. If the agent sets `tries`, a "no" counts too, and so
/// does a run that hasn't returned yet, because several at once could otherwise get around the limit. Without
/// `tries`, only errors and timeouts count, and those of a what-if only count against other what-ifs
/// (`aside`).
std::int64_t attempts(const Fact& f, const Work& w, bool aside, const State& s);

std::int64_t work_limit_of_tries(const Work& w);

/// The steps from `todo`, each of them once.
List<Todo> plan(const Agent& a, const State& s, const std::string& name);

/// Everything that is missing for the user's requests, except for a yes. Only the user can give that,
/// whatever the application supplies.
List<std::string> lacking(const Agent& a, const State& s);

/// The facts that were missing before the application supplied something and are no longer missing.
List<std::string> arrived(const Agent& a, const State& s);

/// The steps for the current request. This is the latest one that isn't stuck.
List<Todo> focus(const Agent& a, const State& s);

/// The facts that the model should get from the user.
List<std::string> missing(const Agent& a, const State& s);

/// Whether one of the user's requests is waiting for this.
bool awaited(const Agent& a, const State& s, const std::string& fact);

/// The questions that keep this request from going ahead, because the user has said no or was asked three
/// times without a clear answer. This doesn't wait until everything else is known, because some of it may be out
/// of date by now.
List<std::string> refused(const Agent& a, const State& s, const std::string& want);

}  // namespace decorum::core
