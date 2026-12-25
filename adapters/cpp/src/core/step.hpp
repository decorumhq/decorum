// Generated from core/ by `lake exe render`. Don't edit it.

// # The engine
//
// `step` takes the agent, the time, an event and the state, and returns the next state. The `out` field of that
// state lists what the host has to do. The host is the code around the core, such as
// `adapters/typescript/src/conversation.ts`. It plays the words, calls the models, runs the application code, and reports
// the results as more events. `step` itself is a pure function.
//
// Every step has three parts:
//
// 1. `absorb` writes down what has happened: what was said, heard, noted or returned.
// 2. `drive` does everything that doesn't need a model.
// 3. `rest` calls the model if there is still something to say, or waits.
//
// Application code is only started in `launch`, exact words are only said in `utter`, and the words of the model
// are only passed on in `voice`. That makes it possible to prove something about them.
#pragma once

#include "core/values_kinds.hpp"
#include "core/agent.hpp"
#include "core/state.hpp"
#include "prelude.hpp"

namespace decorum::core {

/// What application code returned.
struct Outcome {
  struct Ok {
    Value value;

    bool operator==(const Ok&) const = default;
  };

  /// A clear no: not found, not allowed, not available. The user is told `tell` in exactly these words,
  /// unless it's empty. The facts in `stale` are out of date, like the list of free tables when one was just
  /// taken. With `free`, this doesn't count as an attempt.
  struct No {
    std::string reason;
    std::string tell;
    List<std::string> stale;
    bool free;

    bool operator==(const No&) const = default;
  };

  /// It threw an error, or never returned.
  struct Broke {
    std::string reason;

    bool operator==(const Broke&) const = default;
  };

  std::variant<Ok, No, Broke> value;

  bool operator==(const Outcome&) const = default;
};

struct Event {
  struct Begin {
    bool operator==(const Begin&) const = default;
  };

  /// The user started to talk.
  struct Speaking {
    bool operator==(const Speaking&) const = default;
  };

  /// The user has probably finished. This is what they've said so far.
  struct Maybe {
    std::string text;
    std::string plain;

    bool operator==(const Maybe&) const = default;
  };

  /// The user has finished. `plain` is `text` in lower case and without punctuation. It's empty if there was
  /// only noise. `seen` is the last turn that the user had seen when they started, if the host knows.
  struct Said {
    std::string text;
    std::string plain;
    std::optional<std::int64_t> seen;

    bool operator==(const Said&) const = default;
  };

  /// The user pressed a button to answer the question in turn `turn`.
  struct Pressed {
    bool yes;
    std::int64_t turn;

    bool operator==(const Pressed&) const = default;
  };

  /// Everything that there is of this turn so far has been played or shown.
  struct Heard {
    std::int64_t id;

    bool operator==(const Heard&) const = default;
  };

  /// This turn was interrupted. `text` is what the user heard of it.
  struct Cut {
    std::int64_t id;
    std::string text;

    bool operator==(const Cut&) const = default;
  };

  /// The next words of the model.
  struct Spoke {
    std::int64_t call;
    std::string text;

    bool operator==(const Spoke&) const = default;
  };

  /// How the reply to the question of this call was read.
  struct Read {
    std::int64_t call;
    Reading reading;

    bool operator==(const Read&) const = default;
  };

  struct Noted {
    std::int64_t call;
    Notes notes;

    bool operator==(const Noted&) const = default;
  };

  /// The check for `watch` facts is done, and this is what it found.
  struct Sensed {
    std::int64_t lookout;
    List<Note> found;

    bool operator==(const Sensed&) const = default;
  };

  /// The model call is over.
  struct Thought {
    std::int64_t call;

    bool operator==(const Thought&) const = default;
  };

  /// The model call failed. If the model `declined` to answer, there is no point in asking the same thing
  /// again.
  struct Lost {
    std::int64_t call;
    bool declined;

    bool operator==(const Lost&) const = default;
  };

  struct Ran {
    std::int64_t run;
    Outcome outcome;

    bool operator==(const Ran&) const = default;
  };

  /// The application supplies the value of a `given` fact, or takes it back.
  struct Told {
    std::string fact;
    std::optional<Value> value;

    bool operator==(const Told&) const = default;
  };

  /// The application ends the conversation with these words.
  struct Finish {
    std::string text;

    bool operator==(const Finish&) const = default;
  };

  /// The user has left. Nothing more is said, but the engine still works on what they said last, for up to 30
  /// seconds. With `at_once` it stops right away, and only application code that is already running may finish.
  struct Gone {
    bool at_once;

    bool operator==(const Gone&) const = default;
  };

  /// The conversation continues after the engine wasn't running for a while. The time limits of everything
  /// that was running start again, and the model is called again.
  struct Resumed {
    bool operator==(const Resumed&) const = default;
  };

  struct Tick {
    bool operator==(const Tick&) const = default;
  };

  std::variant<
    Begin,
    Speaking,
    Maybe,
    Said,
    Pressed,
    Heard,
    Cut,
    Spoke,
    Read,
    Noted,
    Sensed,
    Thought,
    Lost,
    Ran,
    Told,
    Finish,
    Gone,
    Resumed,
    Tick
  > value;

  bool operator==(const Event&) const = default;
};

/// Whether something the agent says is still being played.
bool audible(const State& s);

struct Move {
  struct Start {
    std::string fact;

    bool operator==(const Start&) const = default;
  };

  struct Tell {
    std::string fact;

    bool operator==(const Tell&) const = default;
  };

  /// Continue without this fact.
  struct Skip {
    std::string fact;

    bool operator==(const Skip&) const = default;
  };

  /// Tell the user about a result.
  struct Report {
    Turn news;

    bool operator==(const Report&) const = default;
  };

  /// Remove this request, because it's done.
  struct Close {
    std::string want;

    bool operator==(const Close&) const = default;
  };

  std::variant<Start, Tell, Skip, Report, Close> value;

  bool operator==(const Move&) const = default;
};

/// Whether the model isn't in the middle of an answer: no words are held back, and no more are coming.
bool settled(const State& s);

/// Whether the agent was cut off three times in a row although the user said nothing. Repeating it doesn't
/// help then, so the engine waits until the user says something.
bool unheard(const State& s);

/// Whether this is in `always`, depends on a `watch` fact and needs nothing from the user. It then doesn't
/// have to wait until the rest of what the user said has been understood.
bool urgent(const Agent& a, const std::string& fact);

/// Whether the conversation is waiting for application code.
bool pending(const Agent& a, const State& s);

/// How long the engine waits before it calls the model again after two failed calls, once the user has
/// left.
const std::int64_t& pause();

/// The time at which the engine stops waiting for this run.
std::int64_t run_due(const Run& r, const Agent& a);

/// Whether there are still results to come about what the user said, so that it's too early to answer.
bool coming(const Agent& a, const State& s);

/// Whether the user is waiting for an answer. They aren't if they asked for a moment or if it's their turn to
/// answer.
bool owing(const Agent& a, const State& s);

State step(const Agent& a, std::int64_t now, const Event& e, const State& s);

}  // namespace decorum::core
