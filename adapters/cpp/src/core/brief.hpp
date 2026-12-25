// Generated from core/ by `lake exe render`. Don't edit it.

// # What the model is told
//
// The prompt has three parts. `system` never changes during a conversation, `messages` only grows, and
// `situation` comes last. Providers can therefore cache nearly all of it from one call to the next. That saves
// most of the time to the first word.
//
// Nothing here can show the model a secret value, or a text whose needs aren't met.
#pragma once

#include "core/agent.hpp"
#include "core/state.hpp"
#include "prelude.hpp"

namespace decorum::core {

/// Separates the words of the model from its note. Nothing after it is said.
const std::string& mark();

/// Everything that the user may have to be asked for before they get this, however many steps are in
/// between.
List<std::string> agent_takes(const Agent& a, const std::string& name);

std::string agent_system(const Agent& a);

/// Whether the user has said yes and it can't go ahead: something else came up at the same moment, a lookup
/// now says something else, or what they had chosen is gone. If the question only has to be asked again, this is
/// false, because the question itself tells the user.
bool balked(const Agent& a, const State& s);

/// Whether the model has said something to the user since they last spoke.
bool spoke(const State& s);

/// Whether it's the user's turn: the model has asked back about something, has asked for something that is
/// still missing, or has offered something, and nothing stands in the way that the user doesn't know about. The
/// model then only has something to say if there is something new.
bool their_turn(const Agent& a, const State& s);

/// What the model is told when the user hasn't said the words that it quotes for `bye`.
std::string not_theirs(const std::string& words);

/// What the model is told when it says goodbye too early.
const std::string& too_early();

/// Whether the model is called only to correct its note. That's the case if it's the user's turn to answer
/// and there is nothing new to tell them, but something in the note was rejected.
bool mends(const Agent& a, const State& s);

/// The question that the user's last words may be the answer to, unless it needs a button.
std::optional<Question> answered(const Agent& a, const State& s);

/// The question and what the user has said since, for the separate call that reads the reply.
Exchange question_exchange(const Question& q, const Agent& a, const State& s);

Prompt brief(const Agent& a, const State& s);

}  // namespace decorum::core
