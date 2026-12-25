// Generated from core/ by `lake exe render`. Don't edit it.

// Reads the types of the core from JSON and writes them. Whatever doesn't fit is an error that says where it is.
#pragma once

#include "core/data_json.hpp"
#include "core/agent.hpp"
#include "core/state.hpp"
#include "core/step.hpp"
#include "place.hpp"
#include "prelude.hpp"

namespace decorum::core {

Json_ read_json(const Place& at);
void write_json(Writer& to, const Json_& x);

Rendering read_rendering(const Place& at);
void write_rendering(Writer& to, const Rendering& x);

Item read_item(const Place& at);
void write_item(Writer& to, const Item& x);

Value read_value(const Place& at);
void write_value(Writer& to, const Value& x);

Trust read_trust(const Place& at);
void write_trust(Writer& to, Trust x);

Test read_test(const Place& at);
void write_test(Writer& to, const Test& x);

Need read_need(const Place& at);
void write_need(Writer& to, const Need& x);

Piece read_piece(const Place& at);
void write_piece(Writer& to, const Piece& x);

Work read_work(const Place& at);
void write_work(Writer& to, const Work& x);

How read_how(const Place& at);
void write_how(Writer& to, const How& x);

Fact read_fact(const Place& at);
void write_fact(Writer& to, const Fact& x);

Pace read_pace(const Place& at);
void write_pace(Writer& to, const Pace& x);

Wording read_wording(const Place& at);
void write_wording(Writer& to, const Wording& x);

Tongue read_tongue(const Place& at);
void write_tongue(Writer& to, const Tongue& x);

Agent read_agent(const Place& at);
void write_agent(Writer& to, const Agent& x);

Input read_input(const Place& at);
void write_input(Writer& to, const Input& x);

Known read_known(const Place& at);
void write_known(Writer& to, const Known& x);

Run read_run(const Place& at);
void write_run(Writer& to, const Run& x);

Failure read_failure(const Place& at);
void write_failure(Writer& to, const Failure& x);

Deed read_deed(const Place& at);
void write_deed(Writer& to, const Deed& x);

Speaker read_speaker(const Place& at);
void write_speaker(Writer& to, Speaker x);

Hearing read_hearing(const Place& at);
void write_hearing(Writer& to, Hearing x);

Turn read_turn(const Place& at);
void write_turn(Writer& to, const Turn& x);

Question read_question(const Place& at);
void write_question(Writer& to, const Question& x);

Note read_note(const Place& at);
void write_note(Writer& to, const Note& x);

Reading read_reading(const Place& at);
void write_reading(Writer& to, Reading x);

Omission read_omission(const Place& at);
void write_omission(Writer& to, const Omission& x);

Exchange read_exchange(const Place& at);
void write_exchange(Writer& to, const Exchange& x);

Suppose read_suppose(const Place& at);
void write_suppose(Writer& to, const Suppose& x);

Notes read_notes(const Place& at);
void write_notes(Writer& to, const Notes& x);

Thought read_thought(const Place& at);
void write_thought(Writer& to, const Thought& x);

Lookout read_lookout(const Place& at);
void write_lookout(Writer& to, const Lookout& x);

Message read_message(const Place& at);
void write_message(Writer& to, const Message& x);

Prompt read_prompt(const Place& at);
void write_prompt(Writer& to, const Prompt& x);

Effect read_effect(const Place& at);
void write_effect(Writer& to, const Effect& x);

Aside read_aside(const Place& at);
void write_aside(Writer& to, const Aside& x);

Admission read_admission(const Place& at);
void write_admission(Writer& to, const Admission& x);

Repeat read_repeat(const Place& at);
void write_repeat(Writer& to, const Repeat& x);

State read_state(const Place& at);
void write_state(Writer& to, const State& x);

Outcome read_outcome(const Place& at);
void write_outcome(Writer& to, const Outcome& x);

Event read_event(const Place& at);
void write_event(Writer& to, const Event& x);

}  // namespace decorum::core
