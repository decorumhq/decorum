// Generated from core/ by `lake exe render`. Don't edit it.

// The code follows the Lean source, also where Rust has a shorter way.
#![allow(clippy::borrow_deref_ref, clippy::if_same_then_else, clippy::manual_filter, clippy::manual_range_contains)]
#![allow(clippy::manual_try_fold, clippy::redundant_closure)]

mod operations;
use operations::*;
mod texts;
use decorum::core::*;
use decorum::json::{Error, Place, Wire, to_text};
use decorum::prelude::{List, Str};
use std::sync::Arc;
use texts::*;

/// Reads a value, does something with it, and writes the result.
pub type Call = fn(&Place) -> Result<String, Error>;

/// Every function that a recording can call. The place is the list of arguments.
pub const CALLS: &[(&str, Call)] = &[
    ("Text.codes", |at| Ok(to_text(&text_codes(&at.item::<Str>(0)?)))),
    ("Text.wordBlocks", |_| Ok(to_text(&Str::from(TEXT_WORD_BLOCKS)))),
    ("Text.wordKinds", |_| Ok(to_text(&Str::from(TEXT_WORD_KINDS)))),
    ("Text.breakBlocks", |_| Ok(to_text(&Str::from(TEXT_BREAK_BLOCKS)))),
    ("Text.breakKinds", |_| Ok(to_text(&Str::from(TEXT_BREAK_KINDS)))),
    ("Text.decomposedTable", |_| Ok(to_text(&Str::from(TEXT_DECOMPOSED_TABLE)))),
    ("Text.decomposedParts", |_| Ok(to_text(&Str::from(TEXT_DECOMPOSED_PARTS)))),
    ("Text.pairedTable", |_| Ok(to_text(&Str::from(TEXT_PAIRED_TABLE)))),
    ("Text.pairedParts", |_| Ok(to_text(&Str::from(TEXT_PAIRED_PARTS)))),
    ("Text.smallTable", |_| Ok(to_text(&Str::from(TEXT_SMALL_TABLE)))),
    ("Text.orderTable", |_| Ok(to_text(&Str::from(TEXT_ORDER_TABLE)))),
    ("Text.lower", |at| Ok(to_text(&text_lower(&at.item::<Str>(0)?)))),
    ("Text.strip", |at| Ok(to_text(&text_strip(&at.item::<Str>(0)?)))),
    ("Text.oneLine", |at| Ok(to_text(&text_one_line(&at.item::<Str>(0)?)))),
    ("Text.normal", |at| Ok(to_text(&text_normal(&at.item::<Str>(0)?)))),
    ("Text.plain", |at| Ok(to_text(&text_plain(&at.item::<Str>(0)?)))),
    ("Text.characters", |at| Ok(to_text(&text_characters(&at.item::<Str>(0)?)))),
    ("Text.upTo", |at| Ok(to_text(&text_up_to(&at.item::<Str>(0)?, &at.item::<Str>(1)?)))),
    ("Text.isName", |at| Ok(to_text(&text_is_name(&at.item::<Str>(0)?)))),
    ("Text.either", |at| Ok(to_text(&text_either(&at.item::<List<Str>>(0)?)))),
    ("Text.spacedOnce", |at| Ok(to_text(&text_spaced_once(&at.item::<Str>(0)?)))),
    ("Text.oneWord", |at| Ok(to_text(&text_one_word(&at.item::<Str>(0)?)))),
    ("digitsOf", |at| Ok(to_text(&digits_of(&at.item::<Str>(0)?)))),
    ("Json.text", |at| Ok(to_text(&json_text(&at.item::<Json>(0)?)))),
    ("Json.sorted", |at| Ok(to_text(&json_sorted(&at.item::<Json>(0)?)))),
    ("Json.same", |at| Ok(to_text(&json_same(&at.item::<Json>(0)?, &at.item::<Json>(1)?)))),
    ("Json.fields", |at| Ok(to_text(&json_fields(&at.item::<Json>(0)?)))),
    ("Json.get", |at| Ok(to_text(&json_get(&at.item::<Json>(0)?, &at.item::<Str>(1)?)))),
    ("Json.items", |at| Ok(to_text(&json_items(&at.item::<Json>(0)?)))),
    ("Json.isList", |at| Ok(to_text(&json_is_list(&at.item::<Json>(0)?)))),
    ("Json.isObject", |at| Ok(to_text(&json_is_object(&at.item::<Json>(0)?)))),
    ("Json.asText", |at| Ok(to_text(&json_as_text(&at.item::<Json>(0)?)))),
    ("Json.asBool", |at| Ok(to_text(&json_as_bool(&at.item::<Json>(0)?)))),
    ("Json.fixed", |at| Ok(to_text(&json_fixed(&at.item::<Json>(0)?)))),
    ("Json.asInt", |at| Ok(to_text(&json_as_int(&at.item::<Json>(0)?)))),
    ("Json.number", |at| Ok(to_text(&json_number(&at.item::<Str>(0)?)))),
    ("Json.ofInt", |at| Ok(to_text(&json_of_int(at.item::<i64>(0)?)))),
    ("Json.twice", |at| Ok(to_text(&json_twice(&at.item::<Json>(0)?)))),
    ("Json.fits", |at| Ok(to_text(&json_fits(&at.item::<Json>(0)?, &at.item::<Option<Json>>(1)?)))),
    ("Moment.fault", |at| Ok(to_text(&moment_fault(&at.item::<Str>(0)?)))),
    ("Locale.localeTable", |_| Ok(to_text(&Str::from(LOCALE_LOCALE_TABLE)))),
    ("Locale.weekdayTable", |_| Ok(to_text(&Str::from(LOCALE_WEEKDAY_TABLE)))),
    ("Locale.monthTable", |_| Ok(to_text(&Str::from(LOCALE_MONTH_TABLE)))),
    ("Locale.patternTable", |_| Ok(to_text(&Str::from(LOCALE_PATTERN_TABLE)))),
    ("Locale.aliasTable", |_| Ok(to_text(&Str::from(LOCALE_ALIAS_TABLE)))),
    ("Locale.nameTable", |_| Ok(to_text(&Str::from(LOCALE_NAME_TABLE)))),
    ("Locale.usual", |at| Ok(to_text(&locale_usual(&at.item::<Str>(0)?)))),
    ("Locale.isKnown", |at| Ok(to_text(&locale_is_known(&at.item::<Str>(0)?)))),
    ("Locale.placeTable", |_| Ok(to_text(&Str::from(LOCALE_PLACE_TABLE)))),
    ("languageName", |at| Ok(to_text(&language_name(&at.item::<Str>(0)?)))),
    ("among", |at| Ok(to_text(&among(&at.item::<List<Str>>(0)?, &at.item::<Str>(1)?)))),
    ("Item.textIn", |at| Ok(to_text(&item_text_in(&at.item::<Item>(0)?, &at.item::<Option<Str>>(1)?)))),
    ("Value.textIn", |at| Ok(to_text(&value_text_in(&at.item::<Value>(0)?, &at.item::<Option<Str>>(1)?)))),
    ("Value.nothing", |at| Ok(to_text(&value_nothing(&at.item::<Str>(0)?)))),
    ("Value.isNothing", |at| Ok(to_text(&value_is_nothing(&at.item::<Value>(0)?)))),
    ("Trust.covers", |at| Ok(to_text(&trust_covers(at.item::<Trust>(0)?, at.item::<Trust>(1)?)))),
    ("Test.passes", |at| Ok(to_text(&test_passes(&at.item::<Test>(0)?, &at.item::<Value>(1)?)))),
    ("Agent.find", |at| Ok(to_text(&agent_find(&at.item::<Agent>(0)?, &at.item::<Str>(1)?)))),
    ("Fact.allNeeds", |at| Ok(to_text(&fact_all_needs(&at.item::<Fact>(0)?)))),
    ("Fact.needed", |at| Ok(to_text(&fact_needed(&at.item::<Fact>(0)?)))),
    ("Fact.work", |at| Ok(to_text(&fact_work(&at.item::<Fact>(0)?)))),
    ("Fact.acts", |at| Ok(to_text(&fact_acts(&at.item::<Fact>(0)?)))),
    ("Fact.away", |at| Ok(to_text(&fact_away(&at.item::<Fact>(0)?)))),
    ("Fact.confirms", |at| Ok(to_text(&fact_confirms(&at.item::<Fact>(0)?)))),
    ("Fact.button", |at| Ok(to_text(&fact_button(&at.item::<Fact>(0)?)))),
    ("Fact.open", |at| Ok(to_text(&fact_open(&at.item::<Fact>(0)?)))),
    ("Fact.watched", |at| Ok(to_text(&fact_watched(&at.item::<Fact>(0)?)))),
    ("Agent.isAct", |at| Ok(to_text(&agent_is_act(&at.item::<Agent>(0)?, &at.item::<Str>(1)?)))),
    ("Agent.isAway", |at| Ok(to_text(&agent_is_away(&at.item::<Agent>(0)?, &at.item::<Str>(1)?)))),
    ("Agent.isConfirm", |at| Ok(to_text(&agent_is_confirm(&at.item::<Agent>(0)?, &at.item::<Str>(1)?)))),
    ("Agent.wantsButton", |at| Ok(to_text(&agent_wants_button(&at.item::<Agent>(0)?, &at.item::<Str>(1)?)))),
    ("Agent.isSecret", |at| Ok(to_text(&agent_is_secret(&at.item::<Agent>(0)?, &at.item::<Str>(1)?)))),
    ("Turn.answers", |at| Ok(to_text(&turn_answers(&at.item::<Turn>(0)?, at.item::<u64>(1)?)))),
    ("look", |at| Ok(to_text(&look(&at.item::<List<Known>>(0)?, &at.item::<Str>(1)?)))),
    ("Agent.spoken", |at| Ok(to_text(&agent_spoken(&at.item::<Agent>(0)?, &at.item::<List<Known>>(1)?)))),
    ("current", |at| Ok(to_text(&current(&at.item::<List<Input>>(0)?, &at.item::<List<Known>>(1)?)))),
    ("Need.holds", |at| Ok(to_text(&need_holds(&at.item::<Need>(0)?, &at.item::<List<Known>>(1)?)))),
    ("Fact.ready", |at| Ok(to_text(&fact_ready(&at.item::<Fact>(0)?, &at.item::<List<Known>>(1)?)))),
    ("Need.metBy", |at| Ok(to_text(&need_met_by(&at.item::<Need>(0)?, &at.item::<List<Input>>(1)?)))),
    ("fill", |at| Ok(to_text(&fill(&at.item::<Option<Str>>(0)?, &at.item::<Line>(1)?, &at.item::<List<Input>>(2)?)))),
    ("missing", |at| Ok(to_text(&missing(&at.item::<Agent>(0)?, &at.item::<State>(1)?)))),
    ("mark", |_| Ok(to_text(&Str::from(MARK)))),
    ("Agent.system", |at| Ok(to_text(&agent_system(&at.item::<Agent>(0)?)))),
    ("audible", |at| Ok(to_text(&audible(&at.item::<State>(0)?)))),
    ("settled", |at| Ok(to_text(&settled(&at.item::<State>(0)?)))),
    ("unheard", |at| Ok(to_text(&unheard(&at.item::<State>(0)?)))),
    ("urgent", |at| Ok(to_text(&urgent(&at.item::<Agent>(0)?, &at.item::<Str>(1)?)))),
    ("pending", |at| Ok(to_text(&pending(&at.item::<Agent>(0)?, &at.item::<State>(1)?)))),
    ("pause", |_| Ok(to_text(&PAUSE))),
    ("Run.due", |at| Ok(to_text(&run_due(&at.item::<Run>(0)?, &at.item::<Agent>(1)?)))),
    ("coming", |at| Ok(to_text(&coming(&at.item::<Agent>(0)?, &at.item::<State>(1)?)))),
    ("owing", |at| Ok(to_text(&owing(&at.item::<Agent>(0)?, &at.item::<State>(1)?)))),
    ("step", |at| {
        Ok(to_text(&step(&at.item::<Agent>(0)?, at.item::<Time>(1)?, &at.item::<Event>(2)?, at.item::<State>(3)?)))
    }),
    ("Agent.problems", |at| Ok(to_text(&agent_problems(&at.item::<Agent>(0)?)))),
    ("Agent.allProblems", |at| Ok(to_text(&agent_all_problems(&at.item::<Agent>(0)?)))),
    ("Operations.not", |at| Ok(to_text(&operations_not(at.item::<bool>(0)?)))),
    ("Operations.and", |at| Ok(to_text(&operations_and(at.item::<bool>(0)?, at.item::<bool>(1)?)))),
    ("Operations.or", |at| Ok(to_text(&operations_or(at.item::<bool>(0)?, at.item::<bool>(1)?)))),
    ("Operations.eq", |at| Ok(to_text(&operations_eq(at.item::<u64>(0)?, at.item::<u64>(1)?)))),
    ("Operations.eqInt", |at| Ok(to_text(&operations_eq_int(at.item::<i64>(0)?, at.item::<i64>(1)?)))),
    ("Operations.eqText", |at| Ok(to_text(&operations_eq_text(&at.item::<Str>(0)?, &at.item::<Str>(1)?)))),
    ("Operations.eqEnum", |at| Ok(to_text(&operations_eq_enum(at.item::<Trust>(0)?, at.item::<Trust>(1)?)))),
    ("Operations.eqOption", |at| {
        Ok(to_text(&operations_eq_option(&at.item::<Option<Str>>(0)?, &at.item::<Option<Str>>(1)?)))
    }),
    ("Operations.eqList", |at| Ok(to_text(&operations_eq_list(&at.item::<List<Str>>(0)?, &at.item::<List<Str>>(1)?)))),
    ("Operations.eqPair", |at| {
        Ok(to_text(&operations_eq_pair(&at.item::<(Str, Option<u64>)>(0)?, &at.item::<(Str, Option<u64>)>(1)?)))
    }),
    ("Operations.eqUnion", |at| Ok(to_text(&operations_eq_union(&at.item::<Test>(0)?, &at.item::<Test>(1)?)))),
    ("Operations.eqStructure", |at| Ok(to_text(&operations_eq_structure(&at.item::<Need>(0)?, &at.item::<Need>(1)?)))),
    ("Operations.ne", |at| Ok(to_text(&operations_ne(at.item::<u64>(0)?, at.item::<u64>(1)?)))),
    ("Operations.neText", |at| Ok(to_text(&operations_ne_text(&at.item::<Str>(0)?, &at.item::<Str>(1)?)))),
    ("Operations.neOption", |at| {
        Ok(to_text(&operations_ne_option(&at.item::<Option<Need>>(0)?, &at.item::<Option<Need>>(1)?)))
    }),
    ("Operations.neList", |at| {
        Ok(to_text(&operations_ne_list(&at.item::<List<Option<i64>>>(0)?, &at.item::<List<Option<i64>>>(1)?)))
    }),
    ("Operations.lt", |at| Ok(to_text(&operations_lt(at.item::<u64>(0)?, at.item::<u64>(1)?)))),
    ("Operations.ltInt", |at| Ok(to_text(&operations_lt_int(at.item::<i64>(0)?, at.item::<i64>(1)?)))),
    ("Operations.le", |at| Ok(to_text(&operations_le(at.item::<u64>(0)?, at.item::<u64>(1)?)))),
    ("Operations.leInt", |at| Ok(to_text(&operations_le_int(at.item::<i64>(0)?, at.item::<i64>(1)?)))),
    ("Operations.add", |at| Ok(to_text(&operations_add(at.item::<u64>(0)?, at.item::<u64>(1)?)))),
    ("Operations.addInt", |at| Ok(to_text(&operations_add_int(at.item::<i64>(0)?, at.item::<i64>(1)?)))),
    ("Operations.mul", |at| Ok(to_text(&operations_mul(at.item::<u64>(0)?, at.item::<u64>(1)?)))),
    ("Operations.mulInt", |at| Ok(to_text(&operations_mul_int(at.item::<i64>(0)?, at.item::<i64>(1)?)))),
    ("Operations.min", |at| Ok(to_text(&operations_min(at.item::<u64>(0)?, at.item::<u64>(1)?)))),
    ("Operations.minInt", |at| Ok(to_text(&operations_min_int(at.item::<i64>(0)?, at.item::<i64>(1)?)))),
    ("Operations.max", |at| Ok(to_text(&operations_max(at.item::<u64>(0)?, at.item::<u64>(1)?)))),
    ("Operations.maxInt", |at| Ok(to_text(&operations_max_int(at.item::<i64>(0)?, at.item::<i64>(1)?)))),
    ("Operations.sub", |at| Ok(to_text(&operations_sub(at.item::<u64>(0)?, at.item::<u64>(1)?)))),
    ("Operations.div", |at| Ok(to_text(&operations_div(at.item::<u64>(0)?, at.item::<u64>(1)?)))),
    ("Operations.mod", |at| Ok(to_text(&operations_mod(at.item::<u64>(0)?, at.item::<u64>(1)?)))),
    ("Operations.intSub", |at| Ok(to_text(&operations_int_sub(at.item::<i64>(0)?, at.item::<i64>(1)?)))),
    ("Operations.intNeg", |at| Ok(to_text(&operations_int_neg(at.item::<i64>(0)?)))),
    ("Operations.natToInt", |at| Ok(to_text(&operations_nat_to_int(at.item::<u64>(0)?, at.item::<u64>(1)?)))),
    ("Operations.largest", |_| Ok(to_text(&OPERATIONS_LARGEST))),
    ("Operations.strAppend", |at| Ok(to_text(&operations_str_append(&at.item::<Str>(0)?, &at.item::<Str>(1)?)))),
    ("Operations.strIsEmpty", |at| Ok(to_text(&operations_str_is_empty(&at.item::<Str>(0)?)))),
    ("Operations.strJoin", |at| Ok(to_text(&operations_str_join(&at.item::<List<Str>>(0)?, &at.item::<Str>(1)?)))),
    ("Operations.strSplit", |at| Ok(to_text(&operations_str_split(&at.item::<Str>(0)?, &at.item::<Str>(1)?)))),
    ("Operations.strContains", |at| Ok(to_text(&operations_str_contains(&at.item::<Str>(0)?, &at.item::<Str>(1)?)))),
    ("Operations.strLower", |at| Ok(to_text(&operations_str_lower(&at.item::<Str>(0)?)))),
    ("Operations.strTrim", |at| Ok(to_text(&operations_str_trim(&at.item::<Str>(0)?)))),
    ("Operations.strChars", |at| Ok(to_text(&operations_str_chars(&at.item::<Str>(0)?)))),
    ("Operations.strCode", |at| Ok(to_text(&operations_str_code(&at.item::<Str>(0)?)))),
    ("Operations.strOfCode", |at| Ok(to_text(&operations_str_of_code(at.item::<u64>(0)?)))),
    ("Operations.strCodes", |at| Ok(to_text(&operations_str_codes(&at.item::<Str>(0)?)))),
    ("Operations.strLength", |at| Ok(to_text(&operations_str_length(&at.item::<Str>(0)?)))),
    ("Operations.strParts", |at| Ok(to_text(&operations_str_parts(&at.item::<Str>(0)?)))),
    ("Operations.strPieces", |at| Ok(to_text(&operations_str_pieces(&at.item::<Str>(0)?, &at.item::<Str>(1)?)))),
    ("Operations.strTokens", |at| Ok(to_text(&operations_str_tokens(&at.item::<Str>(0)?)))),
    ("Operations.strQuote", |at| Ok(to_text(&operations_str_quote(&at.item::<Str>(0)?)))),
    ("Operations.strByte", |at| Ok(to_text(&operations_str_byte(&at.item::<Str>(0)?, at.item::<u64>(1)?)))),
    ("Operations.strSorted", |at| Ok(to_text(&operations_str_sorted(&at.item::<List<Str>>(0)?)))),
    ("Operations.strOfNat", |at| Ok(to_text(&operations_str_of_nat(at.item::<u64>(0)?)))),
    ("Operations.strOfInt", |at| Ok(to_text(&operations_str_of_int(at.item::<i64>(0)?)))),
    ("Operations.strange", |_| Ok(to_text(&Str::from(OPERATIONS_STRANGE)))),
    ("Operations.listAppend", |at| {
        Ok(to_text(&operations_list_append(&at.item::<List<u64>>(0)?, &at.item::<List<u64>>(1)?)))
    }),
    ("Operations.listAppends", |at| {
        Ok(to_text(&operations_list_appends(&at.item::<List<u64>>(0)?, &at.item::<List<u64>>(1)?, at.item::<u64>(2)?)))
    }),
    ("Operations.listIsEmpty", |at| Ok(to_text(&operations_list_is_empty(&at.item::<List<u64>>(0)?)))),
    ("Operations.listLength", |at| Ok(to_text(&operations_list_length(&at.item::<List<Str>>(0)?)))),
    ("Operations.listMap", |at| Ok(to_text(&operations_list_map(&at.item::<List<Str>>(0)?)))),
    ("Operations.listFilter", |at| Ok(to_text(&operations_list_filter(&at.item::<List<u64>>(0)?, at.item::<u64>(1)?)))),
    ("Operations.listFilterMap", |at| Ok(to_text(&operations_list_filter_map(&at.item::<List<Option<u64>>>(0)?)))),
    ("Operations.listFlatMap", |at| Ok(to_text(&operations_list_flat_map(&at.item::<List<List<u64>>>(0)?)))),
    ("Operations.listAny", |at| Ok(to_text(&operations_list_any(&at.item::<List<u64>>(0)?, at.item::<u64>(1)?)))),
    ("Operations.listAll", |at| Ok(to_text(&operations_list_all(&at.item::<List<u64>>(0)?, at.item::<u64>(1)?)))),
    ("Operations.listFind", |at| Ok(to_text(&operations_list_find(&at.item::<List<u64>>(0)?, at.item::<u64>(1)?)))),
    ("Operations.listFindSome", |at| {
        Ok(to_text(&operations_list_find_some(&at.item::<List<Option<u64>>>(0)?, at.item::<u64>(1)?)))
    }),
    ("Operations.listTakeWhile", |at| {
        Ok(to_text(&operations_list_take_while(&at.item::<List<u64>>(0)?, at.item::<u64>(1)?)))
    }),
    ("Operations.listContains", |at| {
        Ok(to_text(&operations_list_contains(&at.item::<List<u64>>(0)?, at.item::<u64>(1)?)))
    }),
    ("Operations.listContainsText", |at| {
        Ok(to_text(&operations_list_contains_text(&at.item::<List<Str>>(0)?, &at.item::<Str>(1)?)))
    }),
    ("Operations.listContainsStructure", |at| {
        Ok(to_text(&operations_list_contains_structure(&at.item::<List<Need>>(0)?, &at.item::<Need>(1)?)))
    }),
    ("Operations.listContainsOption", |at| {
        Ok(to_text(&operations_list_contains_option(&at.item::<List<Option<u64>>>(0)?, at.item::<Option<u64>>(1)?)))
    }),
    ("Operations.listFoldl", |at| Ok(to_text(&operations_list_foldl(&at.item::<List<Str>>(0)?)))),
    ("Operations.listReverse", |at| Ok(to_text(&operations_list_reverse(&at.item::<List<u64>>(0)?)))),
    ("Operations.listHead", |at| Ok(to_text(&operations_list_head(&at.item::<List<u64>>(0)?)))),
    ("Operations.listLast", |at| Ok(to_text(&operations_list_last(&at.item::<List<u64>>(0)?)))),
    ("Operations.listTake", |at| Ok(to_text(&operations_list_take(&at.item::<List<u64>>(0)?, at.item::<u64>(1)?)))),
    ("Operations.listDrop", |at| Ok(to_text(&operations_list_drop(&at.item::<List<u64>>(0)?, at.item::<u64>(1)?)))),
    ("Operations.listZip", |at| {
        Ok(to_text(&operations_list_zip(&at.item::<List<u64>>(0)?, &at.item::<List<Str>>(1)?)))
    }),
    ("Operations.eqPart", |at| Ok(to_text(&operations_eq_part(&at.item::<List<u64>>(0)?, at.item::<u64>(1)?)))),
    ("Operations.optIsSome", |at| Ok(to_text(&operations_opt_is_some(at.item::<Option<u64>>(0)?)))),
    ("Operations.optIsNone", |at| Ok(to_text(&operations_opt_is_none(&at.item::<Option<Str>>(0)?)))),
    ("Operations.optGetD", |at| Ok(to_text(&operations_opt_get_d(at.item::<Option<u64>>(0)?, at.item::<u64>(1)?)))),
    ("Operations.optMap", |at| Ok(to_text(&operations_opt_map(at.item::<Option<u64>>(0)?)))),
    ("Operations.optBind", |at| Ok(to_text(&operations_opt_bind(at.item::<Option<u64>>(0)?)))),
    ("Operations.optOr", |at| Ok(to_text(&operations_opt_or(at.item::<Option<u64>>(0)?, at.item::<Option<u64>>(1)?)))),
    ("Operations.optToList", |at| Ok(to_text(&operations_opt_to_list(&at.item::<Option<Str>>(0)?)))),
    ("Operations.fst", |at| Ok(to_text(&operations_fst(&at.item::<(Str, u64)>(0)?)))),
    ("Operations.snd", |at| Ok(to_text(&operations_snd(&at.item::<(Str, u64)>(0)?)))),
    ("Operations.weight", |at| {
        Ok(to_text(&operations_weight(at.item::<u64>(0)?, &at.item::<Arc<OperationsTree>>(1)?)))
    }),
    ("Operations.sameTree", |at| {
        Ok(to_text(&operations_same_tree(&at.item::<Arc<OperationsTree>>(0)?, &at.item::<Arc<OperationsTree>>(1)?)))
    }),
    ("Operations.visits", |at| {
        Ok(to_text(&operations_visits(&at.item::<Arc<OperationsBranch>>(0)?, &at.item::<Str>(1)?)))
    }),
    ("Operations.sameBranch", |at| {
        Ok(to_text(&operations_same_branch(
            &at.item::<Arc<OperationsBranch>>(0)?,
            &at.item::<Arc<OperationsBranch>>(1)?,
        )))
    }),
    ("Operations.dataOf", |at| Ok(to_text(&operations_data_of(&at.item::<OperationsAnswered>(0)?)))),
    ("Operations.places", |at| Ok(to_text(&operations_places(&at.item::<List<Option<u64>>>(0)?)))),
    ("Operations.both", |at| {
        Ok(to_text(&operations_both(&at.item::<Option<Test>>(0)?, &at.item::<(Trust, List<Str>)>(1)?)))
    }),
    ("Operations.later", |at| Ok(to_text(&operations_later(&at.item::<Option<Test>>(0)?, at.item::<u64>(1)?)))),
    ("Operations.updates", |at| Ok(to_text(&operations_updates(&at.item::<List<Need>>(0)?, &at.item::<Str>(1)?)))),
    ("Operations.nested", |at| Ok(to_text(&operations_nested(&at.item::<List<Option<u64>>>(0)?, &at.item::<Str>(1)?)))),
    ("Operations.words", |at| {
        Ok(to_text(&operations_words(
            &at.item::<Str>(0)?,
            at.item::<u64>(1)?,
            at.item::<Option<u64>>(2)?,
            &at.item::<List<u64>>(3)?,
        )))
    }),
    ("Operations.rounds", |at| Ok(to_text(&operations_rounds(at.item::<u64>(0)?)))),
    ("Operations.fibonacci", |at| Ok(to_text(&operations_fibonacci(at.item::<u64>(0)?)))),
    ("Operations.swap", |at| {
        Ok(to_text(&operations_swap(at.item::<u64>(0)?, at.item::<Need>(1)?, at.item::<Need>(2)?)))
    }),
    ("Operations.isRising", |at| Ok(to_text(&operations_is_rising(&at.item::<List<u64>>(0)?, at.item::<u64>(1)?)))),
    ("Operations.countsTo", |at| Ok(to_text(&operations_counts_to(at.item::<u64>(0)?, at.item::<u64>(1)?)))),
    ("Operations.collected", |at| {
        Ok(to_text(&operations_collected(&at.item::<Need>(0)?, at.item::<u64>(1)?, &at.item::<List<u64>>(2)?)))
    }),
    ("Operations.leftmost", |at| {
        Ok(to_text(&operations_leftmost(at.item::<u64>(0)?, at.item::<Arc<OperationsTree>>(1)?)))
    }),
    ("Operations.texts", |at| {
        Ok(to_text(&operations_texts(&at.item::<Arc<OperationsBranch>>(0)?, &at.item::<Str>(1)?)))
    }),
    ("Operations.strLong", |at| Ok(to_text(&operations_str_long(at.item::<bool>(0)?)))),
    ("Operations.leadsTo", |at| Ok(to_text(&operations_leads_to(&at.item::<Str>(0)?, &at.item::<Str>(1)?)))),
    ("Texts.answer", |at| Ok(to_text(&texts_answer(&at.item::<Str>(0)?)))),
];

/// Every type that a recording can read, and write again.
pub const TYPES: &[(&str, Call)] = &[
    ("Json", |at| Ok(to_text(&Json::read(at)?))),
    ("Rendering", |at| Ok(to_text(&Rendering::read(at)?))),
    ("Item", |at| Ok(to_text(&Item::read(at)?))),
    ("Value", |at| Ok(to_text(&Value::read(at)?))),
    ("Trust", |at| Ok(to_text(&Trust::read(at)?))),
    ("Test", |at| Ok(to_text(&Test::read(at)?))),
    ("Need", |at| Ok(to_text(&Need::read(at)?))),
    ("Piece", |at| Ok(to_text(&Piece::read(at)?))),
    ("Work", |at| Ok(to_text(&Work::read(at)?))),
    ("How", |at| Ok(to_text(&How::read(at)?))),
    ("Fact", |at| Ok(to_text(&Fact::read(at)?))),
    ("Pace", |at| Ok(to_text(&Pace::read(at)?))),
    ("Wording", |at| Ok(to_text(&Wording::read(at)?))),
    ("Tongue", |at| Ok(to_text(&Tongue::read(at)?))),
    ("Agent", |at| Ok(to_text(&Agent::read(at)?))),
    ("Input", |at| Ok(to_text(&Input::read(at)?))),
    ("Known", |at| Ok(to_text(&Known::read(at)?))),
    ("Run", |at| Ok(to_text(&Run::read(at)?))),
    ("Failure", |at| Ok(to_text(&Failure::read(at)?))),
    ("Deed", |at| Ok(to_text(&Deed::read(at)?))),
    ("Speaker", |at| Ok(to_text(&Speaker::read(at)?))),
    ("Hearing", |at| Ok(to_text(&Hearing::read(at)?))),
    ("Turn", |at| Ok(to_text(&Turn::read(at)?))),
    ("Question", |at| Ok(to_text(&Question::read(at)?))),
    ("Note", |at| Ok(to_text(&Note::read(at)?))),
    ("Reading", |at| Ok(to_text(&Reading::read(at)?))),
    ("Omission", |at| Ok(to_text(&Omission::read(at)?))),
    ("Exchange", |at| Ok(to_text(&Exchange::read(at)?))),
    ("Suppose", |at| Ok(to_text(&Suppose::read(at)?))),
    ("Notes", |at| Ok(to_text(&Notes::read(at)?))),
    ("Thought", |at| Ok(to_text(&Thought::read(at)?))),
    ("Lookout", |at| Ok(to_text(&Lookout::read(at)?))),
    ("Message", |at| Ok(to_text(&Message::read(at)?))),
    ("Prompt", |at| Ok(to_text(&Prompt::read(at)?))),
    ("Effect", |at| Ok(to_text(&Effect::read(at)?))),
    ("Aside", |at| Ok(to_text(&Aside::read(at)?))),
    ("Admission", |at| Ok(to_text(&Admission::read(at)?))),
    ("Repeat", |at| Ok(to_text(&Repeat::read(at)?))),
    ("State", |at| Ok(to_text(&State::read(at)?))),
    ("Outcome", |at| Ok(to_text(&Outcome::read(at)?))),
    ("Event", |at| Ok(to_text(&Event::read(at)?))),
    ("Operations.Tree", |at| Ok(to_text(&OperationsTree::read(at)?))),
    ("Operations.Branch", |at| Ok(to_text(&OperationsBranch::read(at)?))),
    ("Operations.Answered", |at| Ok(to_text(&OperationsAnswered::read(at)?))),
];
