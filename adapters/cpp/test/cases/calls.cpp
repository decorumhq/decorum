// Generated from core/ by `lake exe render`. Don't edit it.

#include "cases/calls.hpp"

#include "core/text_tables.hpp"
#include "core/text_normal.hpp"
#include "core/text_words.hpp"
#include "core/text_characters.hpp"
#include "core/text_lines.hpp"
#include "core/data_numeral.hpp"
#include "core/data_json.hpp"
#include "core/data_compare.hpp"
#include "core/values_day.hpp"
#include "core/values_locale.hpp"
#include "core/values_languages.hpp"
#include "core/agent.hpp"
#include "core/state.hpp"
#include "core/plan.hpp"
#include "core/brief.hpp"
#include "core/step.hpp"
#include "core/check.hpp"
#include "core/wire.hpp"
#include "cases/operations.hpp"
#include "cases/texts.hpp"

namespace decorum::core {

const std::map<std::string, Case>& calls() {
  static const std::map<std::string, Case> it{
    {"Text.codes", [](const Place& at, Writer& to) { write::list(write::number)(to, text_codes(
      at.item(0, read::text)
    )); }},
    {"Text.wordBlocks", [](const Place&, Writer& to) { write::text(to, text_word_blocks()); }},
    {"Text.wordKinds", [](const Place&, Writer& to) { write::text(to, text_word_kinds()); }},
    {"Text.breakBlocks", [](const Place&, Writer& to) { write::text(to, text_break_blocks()); }},
    {"Text.breakKinds", [](const Place&, Writer& to) { write::text(to, text_break_kinds()); }},
    {"Text.decomposedTable", [](const Place&, Writer& to) { write::text(to, text_decomposed_table()); }},
    {"Text.decomposedParts", [](const Place&, Writer& to) { write::text(to, text_decomposed_parts()); }},
    {"Text.pairedTable", [](const Place&, Writer& to) { write::text(to, text_paired_table()); }},
    {"Text.pairedParts", [](const Place&, Writer& to) { write::text(to, text_paired_parts()); }},
    {"Text.smallTable", [](const Place&, Writer& to) { write::text(to, text_small_table()); }},
    {"Text.orderTable", [](const Place&, Writer& to) { write::text(to, text_order_table()); }},
    {"Text.lower", [](const Place& at, Writer& to) { write::text(to, text_lower(at.item(0, read::text))); }},
    {"Text.strip", [](const Place& at, Writer& to) { write::text(to, text_strip(at.item(0, read::text))); }},
    {"Text.oneLine", [](const Place& at, Writer& to) { write::text(to, text_one_line(
      at.item(0, read::text)
    )); }},
    {"Text.normal", [](const Place& at, Writer& to) { write::text(to, text_normal(
      at.item(0, read::text)
    )); }},
    {"Text.plain", [](const Place& at, Writer& to) { write::text(to, text_plain(at.item(0, read::text))); }},
    {"Text.characters", [](const Place& at, Writer& to) { write::list(write::text)(to, text_characters(
      at.item(0, read::text)
    )); }},
    {"Text.upTo", [](const Place& at, Writer& to) { write::text(to, text_up_to(
      at.item(0, read::text),
      at.item(1, read::text)
    )); }},
    {"Text.isName", [](const Place& at, Writer& to) { write::flag(to, text_is_name(
      at.item(0, read::text)
    )); }},
    {"Text.either", [](const Place& at, Writer& to) { write::text(to, text_either(
      at.item(0, read::list(read::text))
    )); }},
    {"Text.spacedOnce", [](const Place& at, Writer& to) { write::text(to, text_spaced_once(
      at.item(0, read::text)
    )); }},
    {"Text.oneWord", [](const Place& at, Writer& to) { write::text(to, text_one_word(
      at.item(0, read::text)
    )); }},
    {"digitsOf", [](const Place& at, Writer& to) { write::number(to, digits_of(at.item(0, read::text))); }},
    {"Json.text", [](const Place& at, Writer& to) { write::text(to, json_text(at.item(0, read_json))); }},
    {"Json.sorted", [](const Place& at, Writer& to) { write::text(to, json_sorted(at.item(0, read_json))); }},
    {"Json.same", [](const Place& at, Writer& to) { write::flag(to, json_same(
      at.item(0, read_json),
      at.item(1, read_json)
    )); }},
    {"Json.fields", [](const Place& at, Writer& to) { write::list(write::pair(write::text, write_json))(to, json_fields(
      at.item(0, read_json)
    )); }},
    {"Json.get", [](const Place& at, Writer& to) { write::option(write_json)(to, json_get(
      at.item(0, read_json),
      at.item(1, read::text)
    )); }},
    {"Json.items", [](const Place& at, Writer& to) { write::list(write_json)(to, json_items(
      at.item(0, read_json)
    )); }},
    {"Json.isList", [](const Place& at, Writer& to) { write::flag(to, json_is_list(
      at.item(0, read_json)
    )); }},
    {"Json.isObject", [](const Place& at, Writer& to) { write::flag(to, json_is_object(
      at.item(0, read_json)
    )); }},
    {"Json.asText", [](const Place& at, Writer& to) { write::option(write::text)(to, json_as_text(
      at.item(0, read_json)
    )); }},
    {"Json.asBool", [](const Place& at, Writer& to) { write::option(write::flag)(to, json_as_bool(
      at.item(0, read_json)
    )); }},
    {"Json.fixed", [](const Place& at, Writer& to) { write::option(write::number)(to, json_fixed(
      at.item(0, read_json)
    )); }},
    {"Json.asInt", [](const Place& at, Writer& to) { write::option(write::number)(to, json_as_int(
      at.item(0, read_json)
    )); }},
    {"Json.number", [](const Place& at, Writer& to) { write::text(to, json_number(
      at.item(0, read::text)
    )); }},
    {"Json.ofInt", [](const Place& at, Writer& to) { write_json(to, json_of_int(
      at.item(0, read::integer)
    )); }},
    {"Json.twice", [](const Place& at, Writer& to) { write::option(write::text)(to, json_twice(
      at.item(0, read_json)
    )); }},
    {"Json.fits", [](const Place& at, Writer& to) { write::flag(to, json_fits(
      at.item(0, read_json),
      at.item(1, read::option(read_json))
    )); }},
    {"Moment.fault", [](const Place& at, Writer& to) { write::text(to, moment_fault(
      at.item(0, read::text)
    )); }},
    {"Locale.localeTable", [](const Place&, Writer& to) { write::text(to, locale_locale_table()); }},
    {"Locale.weekdayTable", [](const Place&, Writer& to) { write::text(to, locale_weekday_table()); }},
    {"Locale.monthTable", [](const Place&, Writer& to) { write::text(to, locale_month_table()); }},
    {"Locale.patternTable", [](const Place&, Writer& to) { write::text(to, locale_pattern_table()); }},
    {"Locale.aliasTable", [](const Place&, Writer& to) { write::text(to, locale_alias_table()); }},
    {"Locale.nameTable", [](const Place&, Writer& to) { write::text(to, locale_name_table()); }},
    {"Locale.usual", [](const Place& at, Writer& to) { write::option(write::text)(to, locale_usual(
      at.item(0, read::text)
    )); }},
    {"Locale.isKnown", [](const Place& at, Writer& to) { write::flag(to, locale_is_known(
      at.item(0, read::text)
    )); }},
    {"Locale.placeTable", [](const Place&, Writer& to) { write::text(to, locale_place_table()); }},
    {"languageName", [](const Place& at, Writer& to) { write::text(to, language_name(
      at.item(0, read::text)
    )); }},
    {"among", [](const Place& at, Writer& to) { write::option(write::text)(to, among(
      at.item(0, read::list(read::text)),
      at.item(1, read::text)
    )); }},
    {"Item.textIn", [](const Place& at, Writer& to) { write::text(to, item_text_in(
      at.item(0, read_item),
      at.item(1, read::option(read::text))
    )); }},
    {"Value.textIn", [](const Place& at, Writer& to) { write::text(to, value_text_in(
      at.item(0, read_value),
      at.item(1, read::option(read::text))
    )); }},
    {"Value.nothing", [](const Place& at, Writer& to) { write_value(to, value_nothing(
      at.item(0, read::text)
    )); }},
    {"Value.isNothing", [](const Place& at, Writer& to) { write::flag(to, value_is_nothing(
      at.item(0, read_value)
    )); }},
    {"Trust.covers", [](const Place& at, Writer& to) { write::flag(to, trust_covers(
      at.item(0, read_trust),
      at.item(1, read_trust)
    )); }},
    {"Test.passes", [](const Place& at, Writer& to) { write::flag(to, test_passes(
      at.item(0, read_test),
      at.item(1, read_value)
    )); }},
    {"Agent.find", [](const Place& at, Writer& to) { write::option(write_fact)(to, agent_find(
      at.item(0, read_agent),
      at.item(1, read::text)
    )); }},
    {"Fact.allNeeds", [](const Place& at, Writer& to) { write::list(write::list(write::list(write_need)))(to, fact_all_needs(
      at.item(0, read_fact)
    )); }},
    {"Fact.needed", [](const Place& at, Writer& to) { write::list(write::text)(to, fact_needed(
      at.item(0, read_fact)
    )); }},
    {"Fact.work", [](const Place& at, Writer& to) { write::option(write_work)(to, fact_work(
      at.item(0, read_fact)
    )); }},
    {"Fact.acts", [](const Place& at, Writer& to) { write::flag(to, fact_acts(at.item(0, read_fact))); }},
    {"Fact.away", [](const Place& at, Writer& to) { write::flag(to, fact_away(at.item(0, read_fact))); }},
    {"Fact.confirms", [](const Place& at, Writer& to) { write::flag(to, fact_confirms(
      at.item(0, read_fact)
    )); }},
    {"Fact.button", [](const Place& at, Writer& to) { write::flag(to, fact_button(at.item(0, read_fact))); }},
    {"Fact.open", [](const Place& at, Writer& to) { write::flag(to, fact_open(at.item(0, read_fact))); }},
    {"Fact.watched", [](const Place& at, Writer& to) { write::flag(to, fact_watched(
      at.item(0, read_fact)
    )); }},
    {"Agent.isAct", [](const Place& at, Writer& to) { write::flag(to, agent_is_act(
      at.item(0, read_agent),
      at.item(1, read::text)
    )); }},
    {"Agent.isAway", [](const Place& at, Writer& to) { write::flag(to, agent_is_away(
      at.item(0, read_agent),
      at.item(1, read::text)
    )); }},
    {"Agent.isConfirm", [](const Place& at, Writer& to) { write::flag(to, agent_is_confirm(
      at.item(0, read_agent),
      at.item(1, read::text)
    )); }},
    {"Agent.wantsButton", [](const Place& at, Writer& to) { write::flag(to, agent_wants_button(
      at.item(0, read_agent),
      at.item(1, read::text)
    )); }},
    {"Agent.isSecret", [](const Place& at, Writer& to) { write::flag(to, agent_is_secret(
      at.item(0, read_agent),
      at.item(1, read::text)
    )); }},
    {"Turn.answers", [](const Place& at, Writer& to) { write::flag(to, turn_answers(
      at.item(0, read_turn),
      at.item(1, read::nat)
    )); }},
    {"look", [](const Place& at, Writer& to) { write::option(write_known)(to, look(
      at.item(0, read::list(read_known)),
      at.item(1, read::text)
    )); }},
    {"Agent.spoken", [](const Place& at, Writer& to) { write::option(write::text)(to, agent_spoken(
      at.item(0, read_agent),
      at.item(1, read::list(read_known))
    )); }},
    {"current", [](const Place& at, Writer& to) { write::flag(to, current(
      at.item(0, read::list(read_input)),
      at.item(1, read::list(read_known))
    )); }},
    {"Need.holds", [](const Place& at, Writer& to) { write::flag(to, need_holds(
      at.item(0, read_need),
      at.item(1, read::list(read_known))
    )); }},
    {"Fact.ready", [](const Place& at, Writer& to) { write::flag(to, fact_ready(
      at.item(0, read_fact),
      at.item(1, read::list(read_known))
    )); }},
    {"Need.metBy", [](const Place& at, Writer& to) { write::flag(to, need_met_by(
      at.item(0, read_need),
      at.item(1, read::list(read_input))
    )); }},
    {"fill", [](const Place& at, Writer& to) { write::text(to, fill(
      at.item(0, read::option(read::text)),
      at.item(1, read::list(read_piece)),
      at.item(2, read::list(read_input))
    )); }},
    {"missing", [](const Place& at, Writer& to) { write::list(write::text)(to, missing(
      at.item(0, read_agent),
      at.item(1, read_state)
    )); }},
    {"mark", [](const Place&, Writer& to) { write::text(to, mark()); }},
    {"Agent.system", [](const Place& at, Writer& to) { write::text(to, agent_system(
      at.item(0, read_agent)
    )); }},
    {"audible", [](const Place& at, Writer& to) { write::flag(to, audible(at.item(0, read_state))); }},
    {"settled", [](const Place& at, Writer& to) { write::flag(to, settled(at.item(0, read_state))); }},
    {"unheard", [](const Place& at, Writer& to) { write::flag(to, unheard(at.item(0, read_state))); }},
    {"urgent", [](const Place& at, Writer& to) { write::flag(to, urgent(
      at.item(0, read_agent),
      at.item(1, read::text)
    )); }},
    {"pending", [](const Place& at, Writer& to) { write::flag(to, pending(
      at.item(0, read_agent),
      at.item(1, read_state)
    )); }},
    {"pause", [](const Place&, Writer& to) { write::number(to, pause()); }},
    {"Run.due", [](const Place& at, Writer& to) { write::number(to, run_due(
      at.item(0, read_run),
      at.item(1, read_agent)
    )); }},
    {"coming", [](const Place& at, Writer& to) { write::flag(to, coming(
      at.item(0, read_agent),
      at.item(1, read_state)
    )); }},
    {"owing", [](const Place& at, Writer& to) { write::flag(to, owing(
      at.item(0, read_agent),
      at.item(1, read_state)
    )); }},
    {"step", [](const Place& at, Writer& to) { write_state(to, step(
      at.item(0, read_agent),
      at.item(1, read::nat),
      at.item(2, read_event),
      at.item(3, read_state)
    )); }},
    {"Agent.problems", [](const Place& at, Writer& to) { write::list(write::text)(to, agent_problems(
      at.item(0, read_agent)
    )); }},
    {"Agent.allProblems", [](const Place& at, Writer& to) { write::list(write::text)(to, agent_all_problems(
      at.item(0, read_agent)
    )); }},
    {"Operations.not", [](const Place& at, Writer& to) { write::flag(to, operations_not(
      at.item(0, read::flag)
    )); }},
    {"Operations.and", [](const Place& at, Writer& to) { write::flag(to, operations_and(
      at.item(0, read::flag),
      at.item(1, read::flag)
    )); }},
    {"Operations.or", [](const Place& at, Writer& to) { write::flag(to, operations_or(
      at.item(0, read::flag),
      at.item(1, read::flag)
    )); }},
    {"Operations.eq", [](const Place& at, Writer& to) { write::flag(to, operations_eq(
      at.item(0, read::nat),
      at.item(1, read::nat)
    )); }},
    {"Operations.eqInt", [](const Place& at, Writer& to) { write::flag(to, operations_eq_int(
      at.item(0, read::integer),
      at.item(1, read::integer)
    )); }},
    {"Operations.eqText", [](const Place& at, Writer& to) { write::flag(to, operations_eq_text(
      at.item(0, read::text),
      at.item(1, read::text)
    )); }},
    {"Operations.eqEnum", [](const Place& at, Writer& to) { write::flag(to, operations_eq_enum(
      at.item(0, read_trust),
      at.item(1, read_trust)
    )); }},
    {"Operations.eqOption", [](const Place& at, Writer& to) { write::flag(to, operations_eq_option(
      at.item(0, read::option(read::text)),
      at.item(1, read::option(read::text))
    )); }},
    {"Operations.eqList", [](const Place& at, Writer& to) { write::flag(to, operations_eq_list(
      at.item(0, read::list(read::text)),
      at.item(1, read::list(read::text))
    )); }},
    {"Operations.eqPair", [](const Place& at, Writer& to) { write::flag(to, operations_eq_pair(
      at.item(0, read::pair(read::text, read::option(read::nat))),
      at.item(1, read::pair(read::text, read::option(read::nat)))
    )); }},
    {"Operations.eqUnion", [](const Place& at, Writer& to) { write::flag(to, operations_eq_union(
      at.item(0, read_test),
      at.item(1, read_test)
    )); }},
    {"Operations.eqStructure", [](const Place& at, Writer& to) { write::flag(to, operations_eq_structure(
      at.item(0, read_need),
      at.item(1, read_need)
    )); }},
    {"Operations.ne", [](const Place& at, Writer& to) { write::flag(to, operations_ne(
      at.item(0, read::nat),
      at.item(1, read::nat)
    )); }},
    {"Operations.neText", [](const Place& at, Writer& to) { write::flag(to, operations_ne_text(
      at.item(0, read::text),
      at.item(1, read::text)
    )); }},
    {"Operations.neOption", [](const Place& at, Writer& to) { write::flag(to, operations_ne_option(
      at.item(0, read::option(read_need)),
      at.item(1, read::option(read_need))
    )); }},
    {"Operations.neList", [](const Place& at, Writer& to) { write::flag(to, operations_ne_list(
      at.item(0, read::list(read::option(read::integer))),
      at.item(1, read::list(read::option(read::integer)))
    )); }},
    {"Operations.lt", [](const Place& at, Writer& to) { write::flag(to, operations_lt(
      at.item(0, read::nat),
      at.item(1, read::nat)
    )); }},
    {"Operations.ltInt", [](const Place& at, Writer& to) { write::flag(to, operations_lt_int(
      at.item(0, read::integer),
      at.item(1, read::integer)
    )); }},
    {"Operations.le", [](const Place& at, Writer& to) { write::flag(to, operations_le(
      at.item(0, read::nat),
      at.item(1, read::nat)
    )); }},
    {"Operations.leInt", [](const Place& at, Writer& to) { write::flag(to, operations_le_int(
      at.item(0, read::integer),
      at.item(1, read::integer)
    )); }},
    {"Operations.add", [](const Place& at, Writer& to) { write::number(to, operations_add(
      at.item(0, read::nat),
      at.item(1, read::nat)
    )); }},
    {"Operations.addInt", [](const Place& at, Writer& to) { write::number(to, operations_add_int(
      at.item(0, read::integer),
      at.item(1, read::integer)
    )); }},
    {"Operations.mul", [](const Place& at, Writer& to) { write::number(to, operations_mul(
      at.item(0, read::nat),
      at.item(1, read::nat)
    )); }},
    {"Operations.mulInt", [](const Place& at, Writer& to) { write::number(to, operations_mul_int(
      at.item(0, read::integer),
      at.item(1, read::integer)
    )); }},
    {"Operations.min", [](const Place& at, Writer& to) { write::number(to, operations_min(
      at.item(0, read::nat),
      at.item(1, read::nat)
    )); }},
    {"Operations.minInt", [](const Place& at, Writer& to) { write::number(to, operations_min_int(
      at.item(0, read::integer),
      at.item(1, read::integer)
    )); }},
    {"Operations.max", [](const Place& at, Writer& to) { write::number(to, operations_max(
      at.item(0, read::nat),
      at.item(1, read::nat)
    )); }},
    {"Operations.maxInt", [](const Place& at, Writer& to) { write::number(to, operations_max_int(
      at.item(0, read::integer),
      at.item(1, read::integer)
    )); }},
    {"Operations.sub", [](const Place& at, Writer& to) { write::number(to, operations_sub(
      at.item(0, read::nat),
      at.item(1, read::nat)
    )); }},
    {"Operations.div", [](const Place& at, Writer& to) { write::number(to, operations_div(
      at.item(0, read::nat),
      at.item(1, read::nat)
    )); }},
    {"Operations.mod", [](const Place& at, Writer& to) { write::number(to, operations_mod(
      at.item(0, read::nat),
      at.item(1, read::nat)
    )); }},
    {"Operations.intSub", [](const Place& at, Writer& to) { write::number(to, operations_int_sub(
      at.item(0, read::integer),
      at.item(1, read::integer)
    )); }},
    {"Operations.intNeg", [](const Place& at, Writer& to) { write::number(to, operations_int_neg(
      at.item(0, read::integer)
    )); }},
    {"Operations.natToInt", [](const Place& at, Writer& to) { write::number(to, operations_nat_to_int(
      at.item(0, read::nat),
      at.item(1, read::nat)
    )); }},
    {"Operations.largest", [](const Place&, Writer& to) { write::number(to, operations_largest()); }},
    {"Operations.strAppend", [](const Place& at, Writer& to) { write::text(to, operations_str_append(
      at.item(0, read::text),
      at.item(1, read::text)
    )); }},
    {"Operations.strIsEmpty", [](const Place& at, Writer& to) { write::flag(to, operations_str_is_empty(
      at.item(0, read::text)
    )); }},
    {"Operations.strJoin", [](const Place& at, Writer& to) { write::text(to, operations_str_join(
      at.item(0, read::list(read::text)),
      at.item(1, read::text)
    )); }},
    {"Operations.strSplit", [](const Place& at, Writer& to) { write::list(write::text)(to, operations_str_split(
      at.item(0, read::text),
      at.item(1, read::text)
    )); }},
    {"Operations.strContains", [](const Place& at, Writer& to) { write::flag(to, operations_str_contains(
      at.item(0, read::text),
      at.item(1, read::text)
    )); }},
    {"Operations.strLower", [](const Place& at, Writer& to) { write::text(to, operations_str_lower(
      at.item(0, read::text)
    )); }},
    {"Operations.strTrim", [](const Place& at, Writer& to) { write::text(to, operations_str_trim(
      at.item(0, read::text)
    )); }},
    {"Operations.strChars", [](const Place& at, Writer& to) { write::list(write::text)(to, operations_str_chars(
      at.item(0, read::text)
    )); }},
    {"Operations.strCode", [](const Place& at, Writer& to) { write::number(to, operations_str_code(
      at.item(0, read::text)
    )); }},
    {"Operations.strOfCode", [](const Place& at, Writer& to) { write::text(to, operations_str_of_code(
      at.item(0, read::nat)
    )); }},
    {"Operations.strCodes", [](const Place& at, Writer& to) { write::text(to, operations_str_codes(
      at.item(0, read::text)
    )); }},
    {"Operations.strLength", [](const Place& at, Writer& to) { write::number(to, operations_str_length(
      at.item(0, read::text)
    )); }},
    {"Operations.strParts", [](const Place& at, Writer& to) { write::list(write::pair(write::text, write::text))(to, operations_str_parts(
      at.item(0, read::text)
    )); }},
    {"Operations.strPieces", [](const Place& at, Writer& to) { write::list(write::text)(to, operations_str_pieces(
      at.item(0, read::text),
      at.item(1, read::text)
    )); }},
    {"Operations.strTokens", [](const Place& at, Writer& to) { write::list(write::text)(to, operations_str_tokens(
      at.item(0, read::text)
    )); }},
    {"Operations.strQuote", [](const Place& at, Writer& to) { write::text(to, operations_str_quote(
      at.item(0, read::text)
    )); }},
    {"Operations.strByte", [](const Place& at, Writer& to) { write::number(to, operations_str_byte(
      at.item(0, read::text),
      at.item(1, read::nat)
    )); }},
    {"Operations.strSorted", [](const Place& at, Writer& to) { write::list(write::text)(to, operations_str_sorted(
      at.item(0, read::list(read::text))
    )); }},
    {"Operations.strOfNat", [](const Place& at, Writer& to) { write::text(to, operations_str_of_nat(
      at.item(0, read::nat)
    )); }},
    {"Operations.strOfInt", [](const Place& at, Writer& to) { write::text(to, operations_str_of_int(
      at.item(0, read::integer)
    )); }},
    {"Operations.strange", [](const Place&, Writer& to) { write::text(to, operations_strange()); }},
    {"Operations.listAppend", [](const Place& at, Writer& to) { write::list(write::number)(to, operations_list_append(
      at.item(0, read::list(read::nat)),
      at.item(1, read::list(read::nat))
    )); }},
    {"Operations.listAppends", [](const Place& at, Writer& to) { write::list(write::number)(to, operations_list_appends(
      at.item(0, read::list(read::nat)),
      at.item(1, read::list(read::nat)),
      at.item(2, read::nat)
    )); }},
    {"Operations.listIsEmpty", [](const Place& at, Writer& to) { write::flag(to, operations_list_is_empty(
      at.item(0, read::list(read::nat))
    )); }},
    {"Operations.listLength", [](const Place& at, Writer& to) { write::number(to, operations_list_length(
      at.item(0, read::list(read::text))
    )); }},
    {"Operations.listMap", [](const Place& at, Writer& to) { write::list(write::number)(to, operations_list_map(
      at.item(0, read::list(read::text))
    )); }},
    {"Operations.listFilter", [](const Place& at, Writer& to) { write::list(write::number)(to, operations_list_filter(
      at.item(0, read::list(read::nat)),
      at.item(1, read::nat)
    )); }},
    {"Operations.listFilterMap", [](const Place& at, Writer& to) { write::list(write::number)(to, operations_list_filter_map(
      at.item(0, read::list(read::option(read::nat)))
    )); }},
    {"Operations.listFlatMap", [](const Place& at, Writer& to) { write::list(write::number)(to, operations_list_flat_map(
      at.item(0, read::list(read::list(read::nat)))
    )); }},
    {"Operations.listAny", [](const Place& at, Writer& to) { write::flag(to, operations_list_any(
      at.item(0, read::list(read::nat)),
      at.item(1, read::nat)
    )); }},
    {"Operations.listAll", [](const Place& at, Writer& to) { write::flag(to, operations_list_all(
      at.item(0, read::list(read::nat)),
      at.item(1, read::nat)
    )); }},
    {"Operations.listFind", [](const Place& at, Writer& to) { write::option(write::number)(to, operations_list_find(
      at.item(0, read::list(read::nat)),
      at.item(1, read::nat)
    )); }},
    {"Operations.listFindSome", [](const Place& at, Writer& to) { write::option(write::number)(to, operations_list_find_some(
      at.item(0, read::list(read::option(read::nat))),
      at.item(1, read::nat)
    )); }},
    {"Operations.listTakeWhile", [](const Place& at, Writer& to) { write::list(write::number)(to, operations_list_take_while(
      at.item(0, read::list(read::nat)),
      at.item(1, read::nat)
    )); }},
    {"Operations.listContains", [](const Place& at, Writer& to) { write::flag(to, operations_list_contains(
      at.item(0, read::list(read::nat)),
      at.item(1, read::nat)
    )); }},
    {"Operations.listContainsText", [](const Place& at, Writer& to) { write::flag(to, operations_list_contains_text(
      at.item(0, read::list(read::text)),
      at.item(1, read::text)
    )); }},
    {"Operations.listContainsStructure", [](const Place& at, Writer& to) { write::flag(to, operations_list_contains_structure(
      at.item(0, read::list(read_need)),
      at.item(1, read_need)
    )); }},
    {"Operations.listContainsOption", [](const Place& at, Writer& to) { write::flag(to, operations_list_contains_option(
      at.item(0, read::list(read::option(read::nat))),
      at.item(1, read::option(read::nat))
    )); }},
    {"Operations.listFoldl", [](const Place& at, Writer& to) { write::text(to, operations_list_foldl(
      at.item(0, read::list(read::text))
    )); }},
    {"Operations.listReverse", [](const Place& at, Writer& to) { write::list(write::number)(to, operations_list_reverse(
      at.item(0, read::list(read::nat))
    )); }},
    {"Operations.listHead", [](const Place& at, Writer& to) { write::option(write::number)(to, operations_list_head(
      at.item(0, read::list(read::nat))
    )); }},
    {"Operations.listLast", [](const Place& at, Writer& to) { write::option(write::number)(to, operations_list_last(
      at.item(0, read::list(read::nat))
    )); }},
    {"Operations.listTake", [](const Place& at, Writer& to) { write::list(write::number)(to, operations_list_take(
      at.item(0, read::list(read::nat)),
      at.item(1, read::nat)
    )); }},
    {"Operations.listDrop", [](const Place& at, Writer& to) { write::list(write::number)(to, operations_list_drop(
      at.item(0, read::list(read::nat)),
      at.item(1, read::nat)
    )); }},
    {"Operations.listZip", [](const Place& at, Writer& to) { write::list(write::pair(write::number, write::text))(to, operations_list_zip(
      at.item(0, read::list(read::nat)),
      at.item(1, read::list(read::text))
    )); }},
    {"Operations.eqPart", [](const Place& at, Writer& to) { write::flag(to, operations_eq_part(
      at.item(0, read::list(read::nat)),
      at.item(1, read::nat)
    )); }},
    {"Operations.optIsSome", [](const Place& at, Writer& to) { write::flag(to, operations_opt_is_some(
      at.item(0, read::option(read::nat))
    )); }},
    {"Operations.optIsNone", [](const Place& at, Writer& to) { write::flag(to, operations_opt_is_none(
      at.item(0, read::option(read::text))
    )); }},
    {"Operations.optGetD", [](const Place& at, Writer& to) { write::number(to, operations_opt_get_d(
      at.item(0, read::option(read::nat)),
      at.item(1, read::nat)
    )); }},
    {"Operations.optMap", [](const Place& at, Writer& to) { write::option(write::flag)(to, operations_opt_map(
      at.item(0, read::option(read::nat))
    )); }},
    {"Operations.optBind", [](const Place& at, Writer& to) { write::option(write::text)(to, operations_opt_bind(
      at.item(0, read::option(read::nat))
    )); }},
    {"Operations.optOr", [](const Place& at, Writer& to) { write::option(write::number)(to, operations_opt_or(
      at.item(0, read::option(read::nat)),
      at.item(1, read::option(read::nat))
    )); }},
    {"Operations.optToList", [](const Place& at, Writer& to) { write::list(write::text)(to, operations_opt_to_list(
      at.item(0, read::option(read::text))
    )); }},
    {"Operations.fst", [](const Place& at, Writer& to) { write::text(to, operations_fst(
      at.item(0, read::pair(read::text, read::nat))
    )); }},
    {"Operations.snd", [](const Place& at, Writer& to) { write::number(to, operations_snd(
      at.item(0, read::pair(read::text, read::nat))
    )); }},
    {"Operations.weight", [](const Place& at, Writer& to) { write::number(to, operations_weight(
      at.item(0, read::nat),
      at.item(1, read_operations_tree)
    )); }},
    {"Operations.sameTree", [](const Place& at, Writer& to) { write::flag(to, operations_same_tree(
      at.item(0, read_operations_tree),
      at.item(1, read_operations_tree)
    )); }},
    {"Operations.visits", [](const Place& at, Writer& to) { write::list(write::text)(to, operations_visits(
      at.item(0, read_operations_branch),
      at.item(1, read::text)
    )); }},
    {"Operations.sameBranch", [](const Place& at, Writer& to) { write::flag(to, operations_same_branch(
      at.item(0, read_operations_branch),
      at.item(1, read_operations_branch)
    )); }},
    {"Operations.dataOf", [](const Place& at, Writer& to) { write::list(write::text)(to, operations_data_of(
      at.item(0, read_operations_answered)
    )); }},
    {"Operations.places", [](const Place& at, Writer& to) { write::text(to, operations_places(
      at.item(0, read::list(read::option(read::nat)))
    )); }},
    {"Operations.both", [](const Place& at, Writer& to) { write::text(to, operations_both(
      at.item(0, read::option(read_test)),
      at.item(1, read::pair(read_trust, read::list(read::text)))
    )); }},
    {"Operations.later", [](const Place& at, Writer& to) { write::pair(write::option(write_test), write::number)(to, operations_later(
      at.item(0, read::option(read_test)),
      at.item(1, read::nat)
    )); }},
    {"Operations.updates", [](const Place& at, Writer& to) { write::list(write_need)(to, operations_updates(
      at.item(0, read::list(read_need)),
      at.item(1, read::text)
    )); }},
    {"Operations.nested", [](const Place& at, Writer& to) { write::list(write::text)(to, operations_nested(
      at.item(0, read::list(read::option(read::nat))),
      at.item(1, read::text)
    )); }},
    {"Operations.words", [](const Place& at, Writer& to) { write::text(to, operations_words(
      at.item(0, read::text),
      at.item(1, read::nat),
      at.item(2, read::option(read::nat)),
      at.item(3, read::list(read::nat))
    )); }},
    {"Operations.rounds", [](const Place& at, Writer& to) { write::number(to, operations_rounds(
      at.item(0, read::nat)
    )); }},
    {"Operations.fibonacci", [](const Place& at, Writer& to) { write::list(write::number)(to, operations_fibonacci(
      at.item(0, read::nat)
    )); }},
    {"Operations.swap", [](const Place& at, Writer& to) { write::list(write_need)(to, operations_swap(
      at.item(0, read::nat),
      at.item(1, read_need),
      at.item(2, read_need)
    )); }},
    {"Operations.isRising", [](const Place& at, Writer& to) { write::flag(to, operations_is_rising(
      at.item(0, read::list(read::nat)),
      at.item(1, read::nat)
    )); }},
    {"Operations.countsTo", [](const Place& at, Writer& to) { write::flag(to, operations_counts_to(
      at.item(0, read::nat),
      at.item(1, read::nat)
    )); }},
    {"Operations.collected", [](const Place& at, Writer& to) { write::list(write_need)(to, operations_collected(
      at.item(0, read_need),
      at.item(1, read::nat),
      at.item(2, read::list(read::nat))
    )); }},
    {"Operations.leftmost", [](const Place& at, Writer& to) { write_operations_tree(to, operations_leftmost(
      at.item(0, read::nat),
      at.item(1, read_operations_tree)
    )); }},
    {"Operations.texts", [](const Place& at, Writer& to) { write::list(write::text)(to, operations_texts(
      at.item(0, read_operations_branch),
      at.item(1, read::text)
    )); }},
    {"Operations.strLong", [](const Place& at, Writer& to) { write::list(write::number)(to, operations_str_long(
      at.item(0, read::flag)
    )); }},
    {"Operations.leadsTo", [](const Place& at, Writer& to) { write::list(write::text)(to, operations_leads_to(
      at.item(0, read::text),
      at.item(1, read::text)
    )); }},
    {"Texts.answer", [](const Place& at, Writer& to) { write::text(to, texts_answer(
      at.item(0, read::text)
    )); }},
  };
  return it;
}

const std::map<std::string, Case>& types() {
  static const std::map<std::string, Case> it{
    {"Json", [](const Place& at, Writer& to) { write_json(to, read_json(at)); }},
    {"Rendering", [](const Place& at, Writer& to) { write_rendering(to, read_rendering(at)); }},
    {"Item", [](const Place& at, Writer& to) { write_item(to, read_item(at)); }},
    {"Value", [](const Place& at, Writer& to) { write_value(to, read_value(at)); }},
    {"Trust", [](const Place& at, Writer& to) { write_trust(to, read_trust(at)); }},
    {"Test", [](const Place& at, Writer& to) { write_test(to, read_test(at)); }},
    {"Need", [](const Place& at, Writer& to) { write_need(to, read_need(at)); }},
    {"Piece", [](const Place& at, Writer& to) { write_piece(to, read_piece(at)); }},
    {"Work", [](const Place& at, Writer& to) { write_work(to, read_work(at)); }},
    {"How", [](const Place& at, Writer& to) { write_how(to, read_how(at)); }},
    {"Fact", [](const Place& at, Writer& to) { write_fact(to, read_fact(at)); }},
    {"Pace", [](const Place& at, Writer& to) { write_pace(to, read_pace(at)); }},
    {"Wording", [](const Place& at, Writer& to) { write_wording(to, read_wording(at)); }},
    {"Tongue", [](const Place& at, Writer& to) { write_tongue(to, read_tongue(at)); }},
    {"Agent", [](const Place& at, Writer& to) { write_agent(to, read_agent(at)); }},
    {"Input", [](const Place& at, Writer& to) { write_input(to, read_input(at)); }},
    {"Known", [](const Place& at, Writer& to) { write_known(to, read_known(at)); }},
    {"Run", [](const Place& at, Writer& to) { write_run(to, read_run(at)); }},
    {"Failure", [](const Place& at, Writer& to) { write_failure(to, read_failure(at)); }},
    {"Deed", [](const Place& at, Writer& to) { write_deed(to, read_deed(at)); }},
    {"Speaker", [](const Place& at, Writer& to) { write_speaker(to, read_speaker(at)); }},
    {"Hearing", [](const Place& at, Writer& to) { write_hearing(to, read_hearing(at)); }},
    {"Turn", [](const Place& at, Writer& to) { write_turn(to, read_turn(at)); }},
    {"Question", [](const Place& at, Writer& to) { write_question(to, read_question(at)); }},
    {"Note", [](const Place& at, Writer& to) { write_note(to, read_note(at)); }},
    {"Reading", [](const Place& at, Writer& to) { write_reading(to, read_reading(at)); }},
    {"Omission", [](const Place& at, Writer& to) { write_omission(to, read_omission(at)); }},
    {"Exchange", [](const Place& at, Writer& to) { write_exchange(to, read_exchange(at)); }},
    {"Suppose", [](const Place& at, Writer& to) { write_suppose(to, read_suppose(at)); }},
    {"Notes", [](const Place& at, Writer& to) { write_notes(to, read_notes(at)); }},
    {"Thought", [](const Place& at, Writer& to) { write_thought(to, read_thought(at)); }},
    {"Lookout", [](const Place& at, Writer& to) { write_lookout(to, read_lookout(at)); }},
    {"Message", [](const Place& at, Writer& to) { write_message(to, read_message(at)); }},
    {"Prompt", [](const Place& at, Writer& to) { write_prompt(to, read_prompt(at)); }},
    {"Effect", [](const Place& at, Writer& to) { write_effect(to, read_effect(at)); }},
    {"Aside", [](const Place& at, Writer& to) { write_aside(to, read_aside(at)); }},
    {"Admission", [](const Place& at, Writer& to) { write_admission(to, read_admission(at)); }},
    {"Repeat", [](const Place& at, Writer& to) { write_repeat(to, read_repeat(at)); }},
    {"State", [](const Place& at, Writer& to) { write_state(to, read_state(at)); }},
    {"Outcome", [](const Place& at, Writer& to) { write_outcome(to, read_outcome(at)); }},
    {"Event", [](const Place& at, Writer& to) { write_event(to, read_event(at)); }},
    {"Operations.Tree", [](const Place& at, Writer& to) { write_operations_tree(to, read_operations_tree(at)); }},
    {"Operations.Branch", [](const Place& at, Writer& to) { write_operations_branch(to, read_operations_branch(at)); }},
    {"Operations.Answered", [](const Place& at, Writer& to) { write_operations_answered(to, read_operations_answered(at)); }},
  };
  return it;
}

}  // namespace decorum::core
