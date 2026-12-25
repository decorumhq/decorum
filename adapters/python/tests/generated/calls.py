# Generated from core/ by `lake exe render`. Don't edit it.

from __future__ import annotations

from collections.abc import Callable

from decorum_ai._place import Place, flag, integer, items, natural, option, pair, text
from decorum_ai._prelude import map_some
from decorum_ai._core.text.tables import (
    TEXT_BREAK_BLOCKS,
    TEXT_BREAK_KINDS,
    TEXT_DECOMPOSED_PARTS,
    TEXT_DECOMPOSED_TABLE,
    TEXT_ORDER_TABLE,
    TEXT_PAIRED_PARTS,
    TEXT_PAIRED_TABLE,
    TEXT_SMALL_TABLE,
    TEXT_WORD_BLOCKS,
    TEXT_WORD_KINDS,
    text_codes,
    text_lower,
    text_one_line,
    text_strip,
)
from decorum_ai._core.text.normal import text_normal
from decorum_ai._core.text.words import text_plain
from decorum_ai._core.text.characters import text_characters, text_up_to
from decorum_ai._core.text.lines import text_either, text_is_name, text_one_word, text_spaced_once
from decorum_ai._core.data.numeral import digits_of
from decorum_ai._core.data.json import (
    json_as_bool,
    json_as_int,
    json_as_text,
    json_fields,
    json_fixed,
    json_get,
    json_is_list,
    json_is_object,
    json_items,
    json_number,
    json_of_int,
    json_same,
    json_sorted,
    json_text,
    json_twice,
)
from decorum_ai._core.data.compare import json_fits
from decorum_ai._core.values.day import moment_fault
from decorum_ai._core.values.locale import (
    LOCALE_ALIAS_TABLE,
    LOCALE_LOCALE_TABLE,
    LOCALE_MONTH_TABLE,
    LOCALE_NAME_TABLE,
    LOCALE_PATTERN_TABLE,
    LOCALE_WEEKDAY_TABLE,
    locale_is_known,
    locale_usual,
)
from decorum_ai._core.values.languages import LOCALE_PLACE_TABLE, among, language_name
from decorum_ai._core.agent import (
    agent_find,
    agent_is_act,
    agent_is_away,
    agent_is_confirm,
    agent_is_secret,
    agent_wants_button,
    fact_acts,
    fact_all_needs,
    fact_away,
    fact_button,
    fact_confirms,
    fact_needed,
    fact_open,
    fact_watched,
    fact_work,
    item_text_in,
    test_passes,
    trust_covers,
    value_is_nothing,
    value_nothing,
    value_text_in,
)
from decorum_ai._core.state import (
    agent_spoken,
    current,
    fact_ready,
    fill,
    look,
    need_holds,
    need_met_by,
    turn_answers,
)
from decorum_ai._core.plan import missing
from decorum_ai._core.brief import MARK, agent_system
from decorum_ai._core.step import (
    PAUSE,
    audible,
    coming,
    owing,
    pending,
    run_due,
    settled,
    step,
    unheard,
    urgent,
)
from decorum_ai._core.check import agent_all_problems, agent_problems
from decorum_ai._core.wire import (
    read_admission,
    read_agent,
    read_aside,
    read_deed,
    read_effect,
    read_event,
    read_exchange,
    read_fact,
    read_failure,
    read_hearing,
    read_how,
    read_input,
    read_item,
    read_json,
    read_known,
    read_lookout,
    read_message,
    read_need,
    read_note,
    read_notes,
    read_omission,
    read_outcome,
    read_pace,
    read_piece,
    read_prompt,
    read_question,
    read_reading,
    read_rendering,
    read_repeat,
    read_run,
    read_speaker,
    read_state,
    read_suppose,
    read_test,
    read_thought,
    read_tongue,
    read_trust,
    read_turn,
    read_value,
    read_wording,
    read_work,
    write_admission,
    write_agent,
    write_aside,
    write_deed,
    write_effect,
    write_event,
    write_exchange,
    write_fact,
    write_failure,
    write_how,
    write_input,
    write_item,
    write_json,
    write_known,
    write_lookout,
    write_message,
    write_need,
    write_note,
    write_notes,
    write_omission,
    write_outcome,
    write_pace,
    write_piece,
    write_prompt,
    write_question,
    write_rendering,
    write_repeat,
    write_run,
    write_state,
    write_suppose,
    write_test,
    write_thought,
    write_tongue,
    write_turn,
    write_value,
    write_wording,
    write_work,
)
from .operations import (
    OPERATIONS_LARGEST,
    OPERATIONS_STRANGE,
    operations_add,
    operations_add_int,
    operations_and,
    operations_both,
    operations_collected,
    operations_counts_to,
    operations_data_of,
    operations_div,
    operations_eq,
    operations_eq_enum,
    operations_eq_int,
    operations_eq_list,
    operations_eq_option,
    operations_eq_pair,
    operations_eq_part,
    operations_eq_structure,
    operations_eq_text,
    operations_eq_union,
    operations_fibonacci,
    operations_fst,
    operations_int_neg,
    operations_int_sub,
    operations_is_rising,
    operations_later,
    operations_le,
    operations_le_int,
    operations_leads_to,
    operations_leftmost,
    operations_list_all,
    operations_list_any,
    operations_list_append,
    operations_list_appends,
    operations_list_contains,
    operations_list_contains_option,
    operations_list_contains_structure,
    operations_list_contains_text,
    operations_list_drop,
    operations_list_filter,
    operations_list_filter_map,
    operations_list_find,
    operations_list_find_some,
    operations_list_flat_map,
    operations_list_foldl,
    operations_list_head,
    operations_list_is_empty,
    operations_list_last,
    operations_list_length,
    operations_list_map,
    operations_list_reverse,
    operations_list_take,
    operations_list_take_while,
    operations_list_zip,
    operations_lt,
    operations_lt_int,
    operations_max,
    operations_max_int,
    operations_min,
    operations_min_int,
    operations_mod,
    operations_mul,
    operations_mul_int,
    operations_nat_to_int,
    operations_ne,
    operations_ne_list,
    operations_ne_option,
    operations_ne_text,
    operations_nested,
    operations_not,
    operations_opt_bind,
    operations_opt_get_d,
    operations_opt_is_none,
    operations_opt_is_some,
    operations_opt_map,
    operations_opt_or,
    operations_opt_to_list,
    operations_or,
    operations_places,
    operations_rounds,
    operations_same_branch,
    operations_same_tree,
    operations_snd,
    operations_str_append,
    operations_str_byte,
    operations_str_chars,
    operations_str_code,
    operations_str_codes,
    operations_str_contains,
    operations_str_is_empty,
    operations_str_join,
    operations_str_length,
    operations_str_long,
    operations_str_lower,
    operations_str_of_code,
    operations_str_of_int,
    operations_str_of_nat,
    operations_str_parts,
    operations_str_pieces,
    operations_str_quote,
    operations_str_sorted,
    operations_str_split,
    operations_str_tokens,
    operations_str_trim,
    operations_sub,
    operations_swap,
    operations_texts,
    operations_updates,
    operations_visits,
    operations_weight,
    operations_words,
    read_operations_answered,
    read_operations_branch,
    read_operations_tree,
    write_operations_answered,
    write_operations_branch,
    write_operations_tree,
)
from .texts import texts_answer


# Every function that a recording can call. The place is the list of arguments.
CALLS: dict[str, Callable[[Place], object]] = {
    "Text.codes": lambda at: list(text_codes(at.item(0, text))),
    "Text.wordBlocks": lambda at: TEXT_WORD_BLOCKS,
    "Text.wordKinds": lambda at: TEXT_WORD_KINDS,
    "Text.breakBlocks": lambda at: TEXT_BREAK_BLOCKS,
    "Text.breakKinds": lambda at: TEXT_BREAK_KINDS,
    "Text.decomposedTable": lambda at: TEXT_DECOMPOSED_TABLE,
    "Text.decomposedParts": lambda at: TEXT_DECOMPOSED_PARTS,
    "Text.pairedTable": lambda at: TEXT_PAIRED_TABLE,
    "Text.pairedParts": lambda at: TEXT_PAIRED_PARTS,
    "Text.smallTable": lambda at: TEXT_SMALL_TABLE,
    "Text.orderTable": lambda at: TEXT_ORDER_TABLE,
    "Text.lower": lambda at: text_lower(at.item(0, text)),
    "Text.strip": lambda at: text_strip(at.item(0, text)),
    "Text.oneLine": lambda at: text_one_line(at.item(0, text)),
    "Text.normal": lambda at: text_normal(at.item(0, text)),
    "Text.plain": lambda at: text_plain(at.item(0, text)),
    "Text.characters": lambda at: list(text_characters(at.item(0, text))),
    "Text.upTo": lambda at: text_up_to(at.item(0, text), at.item(1, text)),
    "Text.isName": lambda at: text_is_name(at.item(0, text)),
    "Text.either": lambda at: text_either(at.item(0, items(text))),
    "Text.spacedOnce": lambda at: text_spaced_once(at.item(0, text)),
    "Text.oneWord": lambda at: text_one_word(at.item(0, text)),
    "digitsOf": lambda at: digits_of(at.item(0, text)),
    "Json.text": lambda at: json_text(at.item(0, read_json)),
    "Json.sorted": lambda at: json_sorted(at.item(0, read_json)),
    "Json.same": lambda at: json_same(at.item(0, read_json), at.item(1, read_json)),
    "Json.fields": lambda at: [
        [x[0], write_json(x[1])] for x in json_fields(at.item(0, read_json))
    ],
    "Json.get": lambda at: None
    if (x := json_get(at.item(0, read_json), at.item(1, text))) is None
    else write_json(x),
    "Json.items": lambda at: [write_json(x) for x in json_items(at.item(0, read_json))],
    "Json.isList": lambda at: json_is_list(at.item(0, read_json)),
    "Json.isObject": lambda at: json_is_object(at.item(0, read_json)),
    "Json.asText": lambda at: json_as_text(at.item(0, read_json)),
    "Json.asBool": lambda at: json_as_bool(at.item(0, read_json)),
    "Json.fixed": lambda at: json_fixed(at.item(0, read_json)),
    "Json.asInt": lambda at: json_as_int(at.item(0, read_json)),
    "Json.number": lambda at: json_number(at.item(0, text)),
    "Json.ofInt": lambda at: write_json(json_of_int(at.item(0, integer))),
    "Json.twice": lambda at: json_twice(at.item(0, read_json)),
    "Json.fits": lambda at: json_fits(at.item(0, read_json), at.item(1, option(read_json))),
    "Moment.fault": lambda at: moment_fault(at.item(0, text)),
    "Locale.localeTable": lambda at: LOCALE_LOCALE_TABLE,
    "Locale.weekdayTable": lambda at: LOCALE_WEEKDAY_TABLE,
    "Locale.monthTable": lambda at: LOCALE_MONTH_TABLE,
    "Locale.patternTable": lambda at: LOCALE_PATTERN_TABLE,
    "Locale.aliasTable": lambda at: LOCALE_ALIAS_TABLE,
    "Locale.nameTable": lambda at: LOCALE_NAME_TABLE,
    "Locale.usual": lambda at: locale_usual(at.item(0, text)),
    "Locale.isKnown": lambda at: locale_is_known(at.item(0, text)),
    "Locale.placeTable": lambda at: LOCALE_PLACE_TABLE,
    "languageName": lambda at: language_name(at.item(0, text)),
    "among": lambda at: among(at.item(0, items(text)), at.item(1, text)),
    "Item.textIn": lambda at: item_text_in(at.item(0, read_item), at.item(1, option(text))),
    "Value.textIn": lambda at: value_text_in(at.item(0, read_value), at.item(1, option(text))),
    "Value.nothing": lambda at: write_value(value_nothing(at.item(0, text))),
    "Value.isNothing": lambda at: value_is_nothing(at.item(0, read_value)),
    "Trust.covers": lambda at: trust_covers(at.item(0, read_trust), at.item(1, read_trust)),
    "Test.passes": lambda at: test_passes(at.item(0, read_test), at.item(1, read_value)),
    "Agent.find": lambda at: map_some(
        agent_find(at.item(0, read_agent), at.item(1, text)), lambda x: write_fact(x)
    ),
    "Fact.allNeeds": lambda at: [
        [[write_need(x3) for x3 in x2] for x2 in x] for x in fact_all_needs(at.item(0, read_fact))
    ],
    "Fact.needed": lambda at: list(fact_needed(at.item(0, read_fact))),
    "Fact.work": lambda at: map_some(fact_work(at.item(0, read_fact)), lambda x: write_work(x)),
    "Fact.acts": lambda at: fact_acts(at.item(0, read_fact)),
    "Fact.away": lambda at: fact_away(at.item(0, read_fact)),
    "Fact.confirms": lambda at: fact_confirms(at.item(0, read_fact)),
    "Fact.button": lambda at: fact_button(at.item(0, read_fact)),
    "Fact.open": lambda at: fact_open(at.item(0, read_fact)),
    "Fact.watched": lambda at: fact_watched(at.item(0, read_fact)),
    "Agent.isAct": lambda at: agent_is_act(at.item(0, read_agent), at.item(1, text)),
    "Agent.isAway": lambda at: agent_is_away(at.item(0, read_agent), at.item(1, text)),
    "Agent.isConfirm": lambda at: agent_is_confirm(at.item(0, read_agent), at.item(1, text)),
    "Agent.wantsButton": lambda at: agent_wants_button(at.item(0, read_agent), at.item(1, text)),
    "Agent.isSecret": lambda at: agent_is_secret(at.item(0, read_agent), at.item(1, text)),
    "Turn.answers": lambda at: turn_answers(at.item(0, read_turn), at.item(1, natural)),
    "look": lambda at: map_some(
        look(at.item(0, items(read_known)), at.item(1, text)), lambda x: write_known(x)
    ),
    "Agent.spoken": lambda at: agent_spoken(at.item(0, read_agent), at.item(1, items(read_known))),
    "current": lambda at: current(at.item(0, items(read_input)), at.item(1, items(read_known))),
    "Need.holds": lambda at: need_holds(at.item(0, read_need), at.item(1, items(read_known))),
    "Fact.ready": lambda at: fact_ready(at.item(0, read_fact), at.item(1, items(read_known))),
    "Need.metBy": lambda at: need_met_by(at.item(0, read_need), at.item(1, items(read_input))),
    "fill": lambda at: fill(
        at.item(0, option(text)), at.item(1, items(read_piece)), at.item(2, items(read_input))
    ),
    "missing": lambda at: list(missing(at.item(0, read_agent), at.item(1, read_state))),
    "mark": lambda at: MARK,
    "Agent.system": lambda at: agent_system(at.item(0, read_agent)),
    "audible": lambda at: audible(at.item(0, read_state)),
    "settled": lambda at: settled(at.item(0, read_state)),
    "unheard": lambda at: unheard(at.item(0, read_state)),
    "urgent": lambda at: urgent(at.item(0, read_agent), at.item(1, text)),
    "pending": lambda at: pending(at.item(0, read_agent), at.item(1, read_state)),
    "pause": lambda at: PAUSE,
    "Run.due": lambda at: run_due(at.item(0, read_run), at.item(1, read_agent)),
    "coming": lambda at: coming(at.item(0, read_agent), at.item(1, read_state)),
    "owing": lambda at: owing(at.item(0, read_agent), at.item(1, read_state)),
    "step": lambda at: write_state(
        step(
            at.item(0, read_agent),
            at.item(1, natural),
            at.item(2, read_event),
            at.item(3, read_state),
        )
    ),
    "Agent.problems": lambda at: list(agent_problems(at.item(0, read_agent))),
    "Agent.allProblems": lambda at: list(agent_all_problems(at.item(0, read_agent))),
    "Operations.not": lambda at: operations_not(at.item(0, flag)),
    "Operations.and": lambda at: operations_and(at.item(0, flag), at.item(1, flag)),
    "Operations.or": lambda at: operations_or(at.item(0, flag), at.item(1, flag)),
    "Operations.eq": lambda at: operations_eq(at.item(0, natural), at.item(1, natural)),
    "Operations.eqInt": lambda at: operations_eq_int(at.item(0, integer), at.item(1, integer)),
    "Operations.eqText": lambda at: operations_eq_text(at.item(0, text), at.item(1, text)),
    "Operations.eqEnum": lambda at: operations_eq_enum(
        at.item(0, read_trust), at.item(1, read_trust)
    ),
    "Operations.eqOption": lambda at: operations_eq_option(
        at.item(0, option(text)), at.item(1, option(text))
    ),
    "Operations.eqList": lambda at: operations_eq_list(
        at.item(0, items(text)), at.item(1, items(text))
    ),
    "Operations.eqPair": lambda at: operations_eq_pair(
        at.item(0, pair(text, option(natural))), at.item(1, pair(text, option(natural)))
    ),
    "Operations.eqUnion": lambda at: operations_eq_union(
        at.item(0, read_test), at.item(1, read_test)
    ),
    "Operations.eqStructure": lambda at: operations_eq_structure(
        at.item(0, read_need), at.item(1, read_need)
    ),
    "Operations.ne": lambda at: operations_ne(at.item(0, natural), at.item(1, natural)),
    "Operations.neText": lambda at: operations_ne_text(at.item(0, text), at.item(1, text)),
    "Operations.neOption": lambda at: operations_ne_option(
        at.item(0, option(read_need)), at.item(1, option(read_need))
    ),
    "Operations.neList": lambda at: operations_ne_list(
        at.item(0, items(option(integer))), at.item(1, items(option(integer)))
    ),
    "Operations.lt": lambda at: operations_lt(at.item(0, natural), at.item(1, natural)),
    "Operations.ltInt": lambda at: operations_lt_int(at.item(0, integer), at.item(1, integer)),
    "Operations.le": lambda at: operations_le(at.item(0, natural), at.item(1, natural)),
    "Operations.leInt": lambda at: operations_le_int(at.item(0, integer), at.item(1, integer)),
    "Operations.add": lambda at: operations_add(at.item(0, natural), at.item(1, natural)),
    "Operations.addInt": lambda at: operations_add_int(at.item(0, integer), at.item(1, integer)),
    "Operations.mul": lambda at: operations_mul(at.item(0, natural), at.item(1, natural)),
    "Operations.mulInt": lambda at: operations_mul_int(at.item(0, integer), at.item(1, integer)),
    "Operations.min": lambda at: operations_min(at.item(0, natural), at.item(1, natural)),
    "Operations.minInt": lambda at: operations_min_int(at.item(0, integer), at.item(1, integer)),
    "Operations.max": lambda at: operations_max(at.item(0, natural), at.item(1, natural)),
    "Operations.maxInt": lambda at: operations_max_int(at.item(0, integer), at.item(1, integer)),
    "Operations.sub": lambda at: operations_sub(at.item(0, natural), at.item(1, natural)),
    "Operations.div": lambda at: operations_div(at.item(0, natural), at.item(1, natural)),
    "Operations.mod": lambda at: operations_mod(at.item(0, natural), at.item(1, natural)),
    "Operations.intSub": lambda at: operations_int_sub(at.item(0, integer), at.item(1, integer)),
    "Operations.intNeg": lambda at: operations_int_neg(at.item(0, integer)),
    "Operations.natToInt": lambda at: operations_nat_to_int(
        at.item(0, natural), at.item(1, natural)
    ),
    "Operations.largest": lambda at: OPERATIONS_LARGEST,
    "Operations.strAppend": lambda at: operations_str_append(at.item(0, text), at.item(1, text)),
    "Operations.strIsEmpty": lambda at: operations_str_is_empty(at.item(0, text)),
    "Operations.strJoin": lambda at: operations_str_join(at.item(0, items(text)), at.item(1, text)),
    "Operations.strSplit": lambda at: list(
        operations_str_split(at.item(0, text), at.item(1, text))
    ),
    "Operations.strContains": lambda at: operations_str_contains(
        at.item(0, text), at.item(1, text)
    ),
    "Operations.strLower": lambda at: operations_str_lower(at.item(0, text)),
    "Operations.strTrim": lambda at: operations_str_trim(at.item(0, text)),
    "Operations.strChars": lambda at: list(operations_str_chars(at.item(0, text))),
    "Operations.strCode": lambda at: operations_str_code(at.item(0, text)),
    "Operations.strOfCode": lambda at: operations_str_of_code(at.item(0, natural)),
    "Operations.strCodes": lambda at: operations_str_codes(at.item(0, text)),
    "Operations.strLength": lambda at: operations_str_length(at.item(0, text)),
    "Operations.strParts": lambda at: [
        [x[0], x[1]] for x in operations_str_parts(at.item(0, text))
    ],
    "Operations.strPieces": lambda at: list(
        operations_str_pieces(at.item(0, text), at.item(1, text))
    ),
    "Operations.strTokens": lambda at: list(operations_str_tokens(at.item(0, text))),
    "Operations.strQuote": lambda at: operations_str_quote(at.item(0, text)),
    "Operations.strByte": lambda at: operations_str_byte(at.item(0, text), at.item(1, natural)),
    "Operations.strSorted": lambda at: list(operations_str_sorted(at.item(0, items(text)))),
    "Operations.strOfNat": lambda at: operations_str_of_nat(at.item(0, natural)),
    "Operations.strOfInt": lambda at: operations_str_of_int(at.item(0, integer)),
    "Operations.strange": lambda at: OPERATIONS_STRANGE,
    "Operations.listAppend": lambda at: list(
        operations_list_append(at.item(0, items(natural)), at.item(1, items(natural)))
    ),
    "Operations.listAppends": lambda at: list(
        operations_list_appends(
            at.item(0, items(natural)), at.item(1, items(natural)), at.item(2, natural)
        )
    ),
    "Operations.listIsEmpty": lambda at: operations_list_is_empty(at.item(0, items(natural))),
    "Operations.listLength": lambda at: operations_list_length(at.item(0, items(text))),
    "Operations.listMap": lambda at: list(operations_list_map(at.item(0, items(text)))),
    "Operations.listFilter": lambda at: list(
        operations_list_filter(at.item(0, items(natural)), at.item(1, natural))
    ),
    "Operations.listFilterMap": lambda at: list(
        operations_list_filter_map(at.item(0, items(option(natural))))
    ),
    "Operations.listFlatMap": lambda at: list(
        operations_list_flat_map(at.item(0, items(items(natural))))
    ),
    "Operations.listAny": lambda at: operations_list_any(
        at.item(0, items(natural)), at.item(1, natural)
    ),
    "Operations.listAll": lambda at: operations_list_all(
        at.item(0, items(natural)), at.item(1, natural)
    ),
    "Operations.listFind": lambda at: operations_list_find(
        at.item(0, items(natural)), at.item(1, natural)
    ),
    "Operations.listFindSome": lambda at: operations_list_find_some(
        at.item(0, items(option(natural))), at.item(1, natural)
    ),
    "Operations.listTakeWhile": lambda at: list(
        operations_list_take_while(at.item(0, items(natural)), at.item(1, natural))
    ),
    "Operations.listContains": lambda at: operations_list_contains(
        at.item(0, items(natural)), at.item(1, natural)
    ),
    "Operations.listContainsText": lambda at: operations_list_contains_text(
        at.item(0, items(text)), at.item(1, text)
    ),
    "Operations.listContainsStructure": lambda at: operations_list_contains_structure(
        at.item(0, items(read_need)), at.item(1, read_need)
    ),
    "Operations.listContainsOption": lambda at: operations_list_contains_option(
        at.item(0, items(option(natural))), at.item(1, option(natural))
    ),
    "Operations.listFoldl": lambda at: operations_list_foldl(at.item(0, items(text))),
    "Operations.listReverse": lambda at: list(operations_list_reverse(at.item(0, items(natural)))),
    "Operations.listHead": lambda at: operations_list_head(at.item(0, items(natural))),
    "Operations.listLast": lambda at: operations_list_last(at.item(0, items(natural))),
    "Operations.listTake": lambda at: list(
        operations_list_take(at.item(0, items(natural)), at.item(1, natural))
    ),
    "Operations.listDrop": lambda at: list(
        operations_list_drop(at.item(0, items(natural)), at.item(1, natural))
    ),
    "Operations.listZip": lambda at: [
        [x[0], x[1]]
        for x in operations_list_zip(at.item(0, items(natural)), at.item(1, items(text)))
    ],
    "Operations.eqPart": lambda at: operations_eq_part(
        at.item(0, items(natural)), at.item(1, natural)
    ),
    "Operations.optIsSome": lambda at: operations_opt_is_some(at.item(0, option(natural))),
    "Operations.optIsNone": lambda at: operations_opt_is_none(at.item(0, option(text))),
    "Operations.optGetD": lambda at: operations_opt_get_d(
        at.item(0, option(natural)), at.item(1, natural)
    ),
    "Operations.optMap": lambda at: operations_opt_map(at.item(0, option(natural))),
    "Operations.optBind": lambda at: operations_opt_bind(at.item(0, option(natural))),
    "Operations.optOr": lambda at: operations_opt_or(
        at.item(0, option(natural)), at.item(1, option(natural))
    ),
    "Operations.optToList": lambda at: list(operations_opt_to_list(at.item(0, option(text)))),
    "Operations.fst": lambda at: operations_fst(at.item(0, pair(text, natural))),
    "Operations.snd": lambda at: operations_snd(at.item(0, pair(text, natural))),
    "Operations.weight": lambda at: operations_weight(
        at.item(0, natural), at.item(1, read_operations_tree)
    ),
    "Operations.sameTree": lambda at: operations_same_tree(
        at.item(0, read_operations_tree), at.item(1, read_operations_tree)
    ),
    "Operations.visits": lambda at: list(
        operations_visits(at.item(0, read_operations_branch), at.item(1, text))
    ),
    "Operations.sameBranch": lambda at: operations_same_branch(
        at.item(0, read_operations_branch), at.item(1, read_operations_branch)
    ),
    "Operations.dataOf": lambda at: list(operations_data_of(at.item(0, read_operations_answered))),
    "Operations.places": lambda at: operations_places(at.item(0, items(option(natural)))),
    "Operations.both": lambda at: operations_both(
        at.item(0, option(read_test)), at.item(1, pair(read_trust, items(text)))
    ),
    "Operations.later": lambda at: map_some(
        operations_later(at.item(0, option(read_test)), at.item(1, natural)),
        lambda x: [None if x[0] is None else write_test(x[0]), x[1]],
    ),
    "Operations.updates": lambda at: [
        write_need(x) for x in operations_updates(at.item(0, items(read_need)), at.item(1, text))
    ],
    "Operations.nested": lambda at: list(
        operations_nested(at.item(0, items(option(natural))), at.item(1, text))
    ),
    "Operations.words": lambda at: operations_words(
        at.item(0, text),
        at.item(1, natural),
        at.item(2, option(natural)),
        at.item(3, items(natural)),
    ),
    "Operations.rounds": lambda at: operations_rounds(at.item(0, natural)),
    "Operations.fibonacci": lambda at: list(operations_fibonacci(at.item(0, natural))),
    "Operations.swap": lambda at: [
        write_need(x)
        for x in operations_swap(at.item(0, natural), at.item(1, read_need), at.item(2, read_need))
    ],
    "Operations.isRising": lambda at: operations_is_rising(
        at.item(0, items(natural)), at.item(1, natural)
    ),
    "Operations.countsTo": lambda at: operations_counts_to(
        at.item(0, natural), at.item(1, natural)
    ),
    "Operations.collected": lambda at: [
        write_need(x)
        for x in operations_collected(
            at.item(0, read_need), at.item(1, natural), at.item(2, items(natural))
        )
    ],
    "Operations.leftmost": lambda at: write_operations_tree(
        operations_leftmost(at.item(0, natural), at.item(1, read_operations_tree))
    ),
    "Operations.texts": lambda at: list(
        operations_texts(at.item(0, read_operations_branch), at.item(1, text))
    ),
    "Operations.strLong": lambda at: list(operations_str_long(at.item(0, flag))),
    "Operations.leadsTo": lambda at: list(operations_leads_to(at.item(0, text), at.item(1, text))),
    "Texts.answer": lambda at: texts_answer(at.item(0, text)),
}


# Every type that a recording can read, and write again.
TYPES: dict[str, Callable[[Place], object]] = {
    "Json": lambda at: write_json(read_json(at)),
    "Rendering": lambda at: write_rendering(read_rendering(at)),
    "Item": lambda at: write_item(read_item(at)),
    "Value": lambda at: write_value(read_value(at)),
    "Trust": lambda at: read_trust(at),
    "Test": lambda at: write_test(read_test(at)),
    "Need": lambda at: write_need(read_need(at)),
    "Piece": lambda at: write_piece(read_piece(at)),
    "Work": lambda at: write_work(read_work(at)),
    "How": lambda at: write_how(read_how(at)),
    "Fact": lambda at: write_fact(read_fact(at)),
    "Pace": lambda at: write_pace(read_pace(at)),
    "Wording": lambda at: write_wording(read_wording(at)),
    "Tongue": lambda at: write_tongue(read_tongue(at)),
    "Agent": lambda at: write_agent(read_agent(at)),
    "Input": lambda at: write_input(read_input(at)),
    "Known": lambda at: write_known(read_known(at)),
    "Run": lambda at: write_run(read_run(at)),
    "Failure": lambda at: write_failure(read_failure(at)),
    "Deed": lambda at: write_deed(read_deed(at)),
    "Speaker": lambda at: read_speaker(at),
    "Hearing": lambda at: read_hearing(at),
    "Turn": lambda at: write_turn(read_turn(at)),
    "Question": lambda at: write_question(read_question(at)),
    "Note": lambda at: write_note(read_note(at)),
    "Reading": lambda at: read_reading(at),
    "Omission": lambda at: write_omission(read_omission(at)),
    "Exchange": lambda at: write_exchange(read_exchange(at)),
    "Suppose": lambda at: write_suppose(read_suppose(at)),
    "Notes": lambda at: write_notes(read_notes(at)),
    "Thought": lambda at: write_thought(read_thought(at)),
    "Lookout": lambda at: write_lookout(read_lookout(at)),
    "Message": lambda at: write_message(read_message(at)),
    "Prompt": lambda at: write_prompt(read_prompt(at)),
    "Effect": lambda at: write_effect(read_effect(at)),
    "Aside": lambda at: write_aside(read_aside(at)),
    "Admission": lambda at: write_admission(read_admission(at)),
    "Repeat": lambda at: write_repeat(read_repeat(at)),
    "State": lambda at: write_state(read_state(at)),
    "Outcome": lambda at: write_outcome(read_outcome(at)),
    "Event": lambda at: write_event(read_event(at)),
    "Operations.Tree": lambda at: write_operations_tree(read_operations_tree(at)),
    "Operations.Branch": lambda at: write_operations_branch(read_operations_branch(at)),
    "Operations.Answered": lambda at: write_operations_answered(read_operations_answered(at)),
}
