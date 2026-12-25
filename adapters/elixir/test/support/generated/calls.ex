# Generated from core/ by `lake exe render`. Don't edit it.

alias DecorumAI.Conformance.Operations
alias DecorumAI.Conformance.OperationsAnswered
alias DecorumAI.Conformance.OperationsBranch
alias DecorumAI.Conformance.Texts
alias DecorumAI.Core.Agent
alias DecorumAI.Core.Brief
alias DecorumAI.Core.Check
alias DecorumAI.Core.Data
alias DecorumAI.Core.Plan
alias DecorumAI.Core.State
alias DecorumAI.Core.Step
alias DecorumAI.Core.Text
alias DecorumAI.Core.Values
alias DecorumAI.Core.Wire
alias DecorumAI.Place

defmodule DecorumAI.Conformance.Calls do
  @moduledoc false

  @doc "Calls a function by its name. The place is the list of arguments."
  def call("Text.codes", at), do: Text.Tables.codes(Place.item(at, 0, &Place.text/1))
  def call("Text.wordBlocks", _at), do: Text.Tables.word_blocks()
  def call("Text.wordKinds", _at), do: Text.Tables.word_kinds()
  def call("Text.breakBlocks", _at), do: Text.Tables.break_blocks()
  def call("Text.breakKinds", _at), do: Text.Tables.break_kinds()
  def call("Text.decomposedTable", _at), do: Text.Tables.decomposed_table()
  def call("Text.decomposedParts", _at), do: Text.Tables.decomposed_parts()
  def call("Text.pairedTable", _at), do: Text.Tables.paired_table()
  def call("Text.pairedParts", _at), do: Text.Tables.paired_parts()
  def call("Text.smallTable", _at), do: Text.Tables.small_table()
  def call("Text.orderTable", _at), do: Text.Tables.order_table()
  def call("Text.lower", at), do: Text.Tables.lower(Place.item(at, 0, &Place.text/1))
  def call("Text.strip", at), do: Text.Tables.strip(Place.item(at, 0, &Place.text/1))
  def call("Text.oneLine", at), do: Text.Tables.one_line(Place.item(at, 0, &Place.text/1))
  def call("Text.normal", at), do: Text.Normal.normal(Place.item(at, 0, &Place.text/1))
  def call("Text.plain", at), do: Text.Words.plain(Place.item(at, 0, &Place.text/1))

  def call("Text.characters", at),
    do: Text.Characters.characters(Place.item(at, 0, &Place.text/1))

  def call("Text.upTo", at),
    do: Text.Characters.up_to(Place.item(at, 0, &Place.text/1), Place.item(at, 1, &Place.text/1))

  def call("Text.isName", at), do: Text.Lines.name?(Place.item(at, 0, &Place.text/1))

  def call("Text.either", at),
    do: Text.Lines.either(Place.item(at, 0, Place.items(&Place.text/1)))

  def call("Text.spacedOnce", at), do: Text.Lines.spaced_once(Place.item(at, 0, &Place.text/1))
  def call("Text.oneWord", at), do: Text.Lines.one_word(Place.item(at, 0, &Place.text/1))
  def call("digitsOf", at), do: Data.Numeral.digits_of(Place.item(at, 0, &Place.text/1))
  def call("Json.text", at), do: Data.Json.json_text(Place.item(at, 0, &Wire.read_json/1))
  def call("Json.sorted", at), do: Data.Json.json_sorted(Place.item(at, 0, &Wire.read_json/1))

  def call("Json.same", at),
    do:
      Data.Json.json_same?(
        Place.item(at, 0, &Wire.read_json/1),
        Place.item(at, 1, &Wire.read_json/1)
      )

  def call("Json.fields", at),
    do:
      Enum.map(Data.Json.json_fields(Place.item(at, 0, &Wire.read_json/1)), fn x ->
        (fn {x2, x2_} -> [x2, Wire.write_json(x2_)] end).(x)
      end)

  def call("Json.get", at),
    do:
      Place.maybe(
        Data.Json.json_get(
          Place.item(at, 0, &Wire.read_json/1),
          Place.item(at, 1, &Place.text/1)
        ),
        fn x -> Wire.write_json(x) end
      )

  def call("Json.items", at),
    do: Enum.map(Data.Json.json_items(Place.item(at, 0, &Wire.read_json/1)), &Wire.write_json/1)

  def call("Json.isList", at), do: Data.Json.json_list?(Place.item(at, 0, &Wire.read_json/1))
  def call("Json.isObject", at), do: Data.Json.json_object?(Place.item(at, 0, &Wire.read_json/1))
  def call("Json.asText", at), do: Data.Json.json_as_text(Place.item(at, 0, &Wire.read_json/1))
  def call("Json.asBool", at), do: Data.Json.json_as_bool(Place.item(at, 0, &Wire.read_json/1))
  def call("Json.fixed", at), do: Data.Json.json_fixed(Place.item(at, 0, &Wire.read_json/1))
  def call("Json.asInt", at), do: Data.Json.json_as_int(Place.item(at, 0, &Wire.read_json/1))
  def call("Json.number", at), do: Data.Json.json_number(Place.item(at, 0, &Place.text/1))

  def call("Json.ofInt", at),
    do: Wire.write_json(Data.Json.json_of_int(Place.item(at, 0, &Place.integer/1)))

  def call("Json.twice", at), do: Data.Json.json_twice(Place.item(at, 0, &Wire.read_json/1))

  def call("Json.fits", at),
    do:
      Data.Compare.json_fits?(
        Place.item(at, 0, &Wire.read_json/1),
        Place.item(at, 1, Place.option(&Wire.read_json/1))
      )

  def call("Moment.fault", at), do: Values.Day.moment_fault(Place.item(at, 0, &Place.text/1))
  def call("Locale.localeTable", _at), do: Values.Locale.locale_locale_table()
  def call("Locale.weekdayTable", _at), do: Values.Locale.locale_weekday_table()
  def call("Locale.monthTable", _at), do: Values.Locale.locale_month_table()
  def call("Locale.patternTable", _at), do: Values.Locale.locale_pattern_table()
  def call("Locale.aliasTable", _at), do: Values.Locale.locale_alias_table()
  def call("Locale.nameTable", _at), do: Values.Locale.locale_name_table()
  def call("Locale.usual", at), do: Values.Locale.locale_usual(Place.item(at, 0, &Place.text/1))

  def call("Locale.isKnown", at),
    do: Values.Locale.locale_known?(Place.item(at, 0, &Place.text/1))

  def call("Locale.placeTable", _at), do: Values.Languages.locale_place_table()

  def call("languageName", at),
    do: Values.Languages.language_name(Place.item(at, 0, &Place.text/1))

  def call("among", at),
    do:
      Values.Languages.among(
        Place.item(at, 0, Place.items(&Place.text/1)),
        Place.item(at, 1, &Place.text/1)
      )

  def call("Item.textIn", at),
    do:
      Agent.item_text_in(
        Place.item(at, 0, &Wire.read_item/1),
        Place.item(at, 1, Place.option(&Place.text/1))
      )

  def call("Value.textIn", at),
    do:
      Agent.value_text_in(
        Place.item(at, 0, &Wire.read_value/1),
        Place.item(at, 1, Place.option(&Place.text/1))
      )

  def call("Value.nothing", at),
    do: Wire.write_value(Agent.value_nothing(Place.item(at, 0, &Place.text/1)))

  def call("Value.isNothing", at), do: Agent.value_nothing?(Place.item(at, 0, &Wire.read_value/1))

  def call("Trust.covers", at),
    do:
      Agent.trust_covers?(
        Place.item(at, 0, &Wire.read_trust/1),
        Place.item(at, 1, &Wire.read_trust/1)
      )

  def call("Test.passes", at),
    do:
      Agent.test_passes?(
        Place.item(at, 0, &Wire.read_test/1),
        Place.item(at, 1, &Wire.read_value/1)
      )

  def call("Agent.find", at),
    do:
      Place.maybe(
        Agent.find(Place.item(at, 0, &Wire.read_agent/1), Place.item(at, 1, &Place.text/1)),
        fn x -> Wire.write_fact(x) end
      )

  def call("Fact.allNeeds", at),
    do:
      Enum.map(Agent.fact_all_needs(Place.item(at, 0, &Wire.read_fact/1)), fn x ->
        Enum.map(x, fn x2 -> Enum.map(x2, &Wire.write_need/1) end)
      end)

  def call("Fact.needed", at), do: Agent.fact_needed(Place.item(at, 0, &Wire.read_fact/1))

  def call("Fact.work", at),
    do:
      Place.maybe(Agent.fact_work(Place.item(at, 0, &Wire.read_fact/1)), fn x ->
        Wire.write_work(x)
      end)

  def call("Fact.acts", at), do: Agent.fact_acts?(Place.item(at, 0, &Wire.read_fact/1))
  def call("Fact.away", at), do: Agent.fact_away?(Place.item(at, 0, &Wire.read_fact/1))
  def call("Fact.confirms", at), do: Agent.fact_confirms?(Place.item(at, 0, &Wire.read_fact/1))
  def call("Fact.button", at), do: Agent.fact_button?(Place.item(at, 0, &Wire.read_fact/1))
  def call("Fact.open", at), do: Agent.fact_open?(Place.item(at, 0, &Wire.read_fact/1))
  def call("Fact.watched", at), do: Agent.fact_watched?(Place.item(at, 0, &Wire.read_fact/1))

  def call("Agent.isAct", at),
    do: Agent.act?(Place.item(at, 0, &Wire.read_agent/1), Place.item(at, 1, &Place.text/1))

  def call("Agent.isAway", at),
    do: Agent.away?(Place.item(at, 0, &Wire.read_agent/1), Place.item(at, 1, &Place.text/1))

  def call("Agent.isConfirm", at),
    do: Agent.confirm?(Place.item(at, 0, &Wire.read_agent/1), Place.item(at, 1, &Place.text/1))

  def call("Agent.wantsButton", at),
    do:
      Agent.wants_button?(Place.item(at, 0, &Wire.read_agent/1), Place.item(at, 1, &Place.text/1))

  def call("Agent.isSecret", at),
    do: Agent.secret?(Place.item(at, 0, &Wire.read_agent/1), Place.item(at, 1, &Place.text/1))

  def call("Turn.answers", at),
    do:
      State.turn_answers?(
        Place.item(at, 0, &Wire.read_turn/1),
        Place.item(at, 1, &Place.natural/1)
      )

  def call("look", at),
    do:
      Place.maybe(
        State.look(
          Place.item(at, 0, Place.items(&Wire.read_known/1)),
          Place.item(at, 1, &Place.text/1)
        ),
        fn x -> Wire.write_known(x) end
      )

  def call("Agent.spoken", at),
    do:
      State.agent_spoken(
        Place.item(at, 0, &Wire.read_agent/1),
        Place.item(at, 1, Place.items(&Wire.read_known/1))
      )

  def call("current", at),
    do:
      State.current?(
        Place.item(at, 0, Place.items(&Wire.read_input/1)),
        Place.item(at, 1, Place.items(&Wire.read_known/1))
      )

  def call("Need.holds", at),
    do:
      State.need_holds?(
        Place.item(at, 0, &Wire.read_need/1),
        Place.item(at, 1, Place.items(&Wire.read_known/1))
      )

  def call("Fact.ready", at),
    do:
      State.fact_ready?(
        Place.item(at, 0, &Wire.read_fact/1),
        Place.item(at, 1, Place.items(&Wire.read_known/1))
      )

  def call("Need.metBy", at),
    do:
      State.need_met_by?(
        Place.item(at, 0, &Wire.read_need/1),
        Place.item(at, 1, Place.items(&Wire.read_input/1))
      )

  def call("fill", at),
    do:
      State.fill(
        Place.item(at, 0, Place.option(&Place.text/1)),
        Place.item(at, 1, Place.items(&Wire.read_piece/1)),
        Place.item(at, 2, Place.items(&Wire.read_input/1))
      )

  def call("missing", at),
    do: Plan.missing(Place.item(at, 0, &Wire.read_agent/1), Place.item(at, 1, &Wire.read_state/1))

  def call("mark", _at), do: Brief.mark()
  def call("Agent.system", at), do: Brief.agent_system(Place.item(at, 0, &Wire.read_agent/1))
  def call("audible", at), do: Step.audible?(Place.item(at, 0, &Wire.read_state/1))
  def call("settled", at), do: Step.settled?(Place.item(at, 0, &Wire.read_state/1))
  def call("unheard", at), do: Step.unheard?(Place.item(at, 0, &Wire.read_state/1))

  def call("urgent", at),
    do: Step.urgent?(Place.item(at, 0, &Wire.read_agent/1), Place.item(at, 1, &Place.text/1))

  def call("pending", at),
    do:
      Step.pending?(Place.item(at, 0, &Wire.read_agent/1), Place.item(at, 1, &Wire.read_state/1))

  def call("pause", _at), do: Step.pause()

  def call("Run.due", at),
    do: Step.run_due(Place.item(at, 0, &Wire.read_run/1), Place.item(at, 1, &Wire.read_agent/1))

  def call("coming", at),
    do: Step.coming?(Place.item(at, 0, &Wire.read_agent/1), Place.item(at, 1, &Wire.read_state/1))

  def call("owing", at),
    do: Step.owing?(Place.item(at, 0, &Wire.read_agent/1), Place.item(at, 1, &Wire.read_state/1))

  def call("step", at),
    do:
      Wire.write_state(
        Step.step(
          Place.item(at, 0, &Wire.read_agent/1),
          Place.item(at, 1, &Place.natural/1),
          Place.item(at, 2, &Wire.read_event/1),
          Place.item(at, 3, &Wire.read_state/1)
        )
      )

  def call("Agent.problems", at), do: Check.agent_problems(Place.item(at, 0, &Wire.read_agent/1))

  def call("Agent.allProblems", at),
    do: Check.agent_all_problems(Place.item(at, 0, &Wire.read_agent/1))

  def call("Operations.not", at), do: Operations.not?(Place.item(at, 0, &Place.flag/1))

  def call("Operations.and", at),
    do: Operations.and?(Place.item(at, 0, &Place.flag/1), Place.item(at, 1, &Place.flag/1))

  def call("Operations.or", at),
    do: Operations.or?(Place.item(at, 0, &Place.flag/1), Place.item(at, 1, &Place.flag/1))

  def call("Operations.eq", at),
    do: Operations.eq?(Place.item(at, 0, &Place.natural/1), Place.item(at, 1, &Place.natural/1))

  def call("Operations.eqInt", at),
    do:
      Operations.eq_int?(Place.item(at, 0, &Place.integer/1), Place.item(at, 1, &Place.integer/1))

  def call("Operations.eqText", at),
    do: Operations.eq_text?(Place.item(at, 0, &Place.text/1), Place.item(at, 1, &Place.text/1))

  def call("Operations.eqEnum", at),
    do:
      Operations.eq_enum?(
        Place.item(at, 0, &Wire.read_trust/1),
        Place.item(at, 1, &Wire.read_trust/1)
      )

  def call("Operations.eqOption", at),
    do:
      Operations.eq_option?(
        Place.item(at, 0, Place.option(&Place.text/1)),
        Place.item(at, 1, Place.option(&Place.text/1))
      )

  def call("Operations.eqList", at),
    do:
      Operations.eq_list?(
        Place.item(at, 0, Place.items(&Place.text/1)),
        Place.item(at, 1, Place.items(&Place.text/1))
      )

  def call("Operations.eqPair", at),
    do:
      Operations.eq_pair?(
        Place.item(at, 0, Place.pair(&Place.text/1, Place.option(&Place.natural/1))),
        Place.item(at, 1, Place.pair(&Place.text/1, Place.option(&Place.natural/1)))
      )

  def call("Operations.eqUnion", at),
    do:
      Operations.eq_union?(
        Place.item(at, 0, &Wire.read_test/1),
        Place.item(at, 1, &Wire.read_test/1)
      )

  def call("Operations.eqStructure", at),
    do:
      Operations.eq_structure?(
        Place.item(at, 0, &Wire.read_need/1),
        Place.item(at, 1, &Wire.read_need/1)
      )

  def call("Operations.ne", at),
    do: Operations.ne?(Place.item(at, 0, &Place.natural/1), Place.item(at, 1, &Place.natural/1))

  def call("Operations.neText", at),
    do: Operations.ne_text?(Place.item(at, 0, &Place.text/1), Place.item(at, 1, &Place.text/1))

  def call("Operations.neOption", at),
    do:
      Operations.ne_option?(
        Place.item(at, 0, Place.option(&Wire.read_need/1)),
        Place.item(at, 1, Place.option(&Wire.read_need/1))
      )

  def call("Operations.neList", at),
    do:
      Operations.ne_list?(
        Place.item(at, 0, Place.items(Place.option(&Place.integer/1))),
        Place.item(at, 1, Place.items(Place.option(&Place.integer/1)))
      )

  def call("Operations.lt", at),
    do: Operations.lt?(Place.item(at, 0, &Place.natural/1), Place.item(at, 1, &Place.natural/1))

  def call("Operations.ltInt", at),
    do:
      Operations.lt_int?(Place.item(at, 0, &Place.integer/1), Place.item(at, 1, &Place.integer/1))

  def call("Operations.le", at),
    do: Operations.le?(Place.item(at, 0, &Place.natural/1), Place.item(at, 1, &Place.natural/1))

  def call("Operations.leInt", at),
    do:
      Operations.le_int?(Place.item(at, 0, &Place.integer/1), Place.item(at, 1, &Place.integer/1))

  def call("Operations.add", at),
    do: Operations.add(Place.item(at, 0, &Place.natural/1), Place.item(at, 1, &Place.natural/1))

  def call("Operations.addInt", at),
    do:
      Operations.add_int(Place.item(at, 0, &Place.integer/1), Place.item(at, 1, &Place.integer/1))

  def call("Operations.mul", at),
    do: Operations.mul(Place.item(at, 0, &Place.natural/1), Place.item(at, 1, &Place.natural/1))

  def call("Operations.mulInt", at),
    do:
      Operations.mul_int(Place.item(at, 0, &Place.integer/1), Place.item(at, 1, &Place.integer/1))

  def call("Operations.min", at),
    do: Operations.min_(Place.item(at, 0, &Place.natural/1), Place.item(at, 1, &Place.natural/1))

  def call("Operations.minInt", at),
    do:
      Operations.min_int(Place.item(at, 0, &Place.integer/1), Place.item(at, 1, &Place.integer/1))

  def call("Operations.max", at),
    do: Operations.max_(Place.item(at, 0, &Place.natural/1), Place.item(at, 1, &Place.natural/1))

  def call("Operations.maxInt", at),
    do:
      Operations.max_int(Place.item(at, 0, &Place.integer/1), Place.item(at, 1, &Place.integer/1))

  def call("Operations.sub", at),
    do: Operations.sub(Place.item(at, 0, &Place.natural/1), Place.item(at, 1, &Place.natural/1))

  def call("Operations.div", at),
    do: Operations.div_(Place.item(at, 0, &Place.natural/1), Place.item(at, 1, &Place.natural/1))

  def call("Operations.mod", at),
    do: Operations.mod(Place.item(at, 0, &Place.natural/1), Place.item(at, 1, &Place.natural/1))

  def call("Operations.intSub", at),
    do:
      Operations.int_sub(Place.item(at, 0, &Place.integer/1), Place.item(at, 1, &Place.integer/1))

  def call("Operations.intNeg", at), do: Operations.int_neg(Place.item(at, 0, &Place.integer/1))

  def call("Operations.natToInt", at),
    do:
      Operations.nat_to_int(
        Place.item(at, 0, &Place.natural/1),
        Place.item(at, 1, &Place.natural/1)
      )

  def call("Operations.largest", _at), do: Operations.largest()

  def call("Operations.strAppend", at),
    do: Operations.str_append(Place.item(at, 0, &Place.text/1), Place.item(at, 1, &Place.text/1))

  def call("Operations.strIsEmpty", at),
    do: Operations.str_empty?(Place.item(at, 0, &Place.text/1))

  def call("Operations.strJoin", at),
    do:
      Operations.str_join(
        Place.item(at, 0, Place.items(&Place.text/1)),
        Place.item(at, 1, &Place.text/1)
      )

  def call("Operations.strSplit", at),
    do: Operations.str_split(Place.item(at, 0, &Place.text/1), Place.item(at, 1, &Place.text/1))

  def call("Operations.strContains", at),
    do:
      Operations.str_contains?(Place.item(at, 0, &Place.text/1), Place.item(at, 1, &Place.text/1))

  def call("Operations.strLower", at), do: Operations.str_lower(Place.item(at, 0, &Place.text/1))
  def call("Operations.strTrim", at), do: Operations.str_trim(Place.item(at, 0, &Place.text/1))
  def call("Operations.strChars", at), do: Operations.str_chars(Place.item(at, 0, &Place.text/1))
  def call("Operations.strCode", at), do: Operations.str_code(Place.item(at, 0, &Place.text/1))

  def call("Operations.strOfCode", at),
    do: Operations.str_of_code(Place.item(at, 0, &Place.natural/1))

  def call("Operations.strCodes", at), do: Operations.str_codes(Place.item(at, 0, &Place.text/1))

  def call("Operations.strLength", at),
    do: Operations.str_length(Place.item(at, 0, &Place.text/1))

  def call("Operations.strParts", at),
    do:
      Enum.map(Operations.str_parts(Place.item(at, 0, &Place.text/1)), fn x ->
        (fn {x2, x2_} -> [x2, x2_] end).(x)
      end)

  def call("Operations.strPieces", at),
    do: Operations.str_pieces(Place.item(at, 0, &Place.text/1), Place.item(at, 1, &Place.text/1))

  def call("Operations.strTokens", at),
    do: Operations.str_tokens(Place.item(at, 0, &Place.text/1))

  def call("Operations.strQuote", at), do: Operations.str_quote(Place.item(at, 0, &Place.text/1))

  def call("Operations.strByte", at),
    do: Operations.str_byte(Place.item(at, 0, &Place.text/1), Place.item(at, 1, &Place.natural/1))

  def call("Operations.strSorted", at),
    do: Operations.str_sorted(Place.item(at, 0, Place.items(&Place.text/1)))

  def call("Operations.strOfNat", at),
    do: Operations.str_of_nat(Place.item(at, 0, &Place.natural/1))

  def call("Operations.strOfInt", at),
    do: Operations.str_of_int(Place.item(at, 0, &Place.integer/1))

  def call("Operations.strange", _at), do: Operations.strange()

  def call("Operations.listAppend", at),
    do:
      Operations.list_append(
        Place.item(at, 0, Place.items(&Place.natural/1)),
        Place.item(at, 1, Place.items(&Place.natural/1))
      )

  def call("Operations.listAppends", at),
    do:
      Operations.list_appends(
        Place.item(at, 0, Place.items(&Place.natural/1)),
        Place.item(at, 1, Place.items(&Place.natural/1)),
        Place.item(at, 2, &Place.natural/1)
      )

  def call("Operations.listIsEmpty", at),
    do: Operations.list_empty?(Place.item(at, 0, Place.items(&Place.natural/1)))

  def call("Operations.listLength", at),
    do: Operations.list_length(Place.item(at, 0, Place.items(&Place.text/1)))

  def call("Operations.listMap", at),
    do: Operations.list_map(Place.item(at, 0, Place.items(&Place.text/1)))

  def call("Operations.listFilter", at),
    do:
      Operations.list_filter(
        Place.item(at, 0, Place.items(&Place.natural/1)),
        Place.item(at, 1, &Place.natural/1)
      )

  def call("Operations.listFilterMap", at),
    do: Operations.list_filter_map(Place.item(at, 0, Place.items(Place.option(&Place.natural/1))))

  def call("Operations.listFlatMap", at),
    do: Operations.list_flat_map(Place.item(at, 0, Place.items(Place.items(&Place.natural/1))))

  def call("Operations.listAny", at),
    do:
      Operations.list_any?(
        Place.item(at, 0, Place.items(&Place.natural/1)),
        Place.item(at, 1, &Place.natural/1)
      )

  def call("Operations.listAll", at),
    do:
      Operations.list_all?(
        Place.item(at, 0, Place.items(&Place.natural/1)),
        Place.item(at, 1, &Place.natural/1)
      )

  def call("Operations.listFind", at),
    do:
      Operations.list_find(
        Place.item(at, 0, Place.items(&Place.natural/1)),
        Place.item(at, 1, &Place.natural/1)
      )

  def call("Operations.listFindSome", at),
    do:
      Operations.list_find_some(
        Place.item(at, 0, Place.items(Place.option(&Place.natural/1))),
        Place.item(at, 1, &Place.natural/1)
      )

  def call("Operations.listTakeWhile", at),
    do:
      Operations.list_take_while(
        Place.item(at, 0, Place.items(&Place.natural/1)),
        Place.item(at, 1, &Place.natural/1)
      )

  def call("Operations.listContains", at),
    do:
      Operations.list_contains?(
        Place.item(at, 0, Place.items(&Place.natural/1)),
        Place.item(at, 1, &Place.natural/1)
      )

  def call("Operations.listContainsText", at),
    do:
      Operations.list_contains_text?(
        Place.item(at, 0, Place.items(&Place.text/1)),
        Place.item(at, 1, &Place.text/1)
      )

  def call("Operations.listContainsStructure", at),
    do:
      Operations.list_contains_structure?(
        Place.item(at, 0, Place.items(&Wire.read_need/1)),
        Place.item(at, 1, &Wire.read_need/1)
      )

  def call("Operations.listContainsOption", at),
    do:
      Operations.list_contains_option?(
        Place.item(at, 0, Place.items(Place.option(&Place.natural/1))),
        Place.item(at, 1, Place.option(&Place.natural/1))
      )

  def call("Operations.listFoldl", at),
    do: Operations.list_foldl(Place.item(at, 0, Place.items(&Place.text/1)))

  def call("Operations.listReverse", at),
    do: Operations.list_reverse(Place.item(at, 0, Place.items(&Place.natural/1)))

  def call("Operations.listHead", at),
    do: Operations.list_head(Place.item(at, 0, Place.items(&Place.natural/1)))

  def call("Operations.listLast", at),
    do: Operations.list_last(Place.item(at, 0, Place.items(&Place.natural/1)))

  def call("Operations.listTake", at),
    do:
      Operations.list_take(
        Place.item(at, 0, Place.items(&Place.natural/1)),
        Place.item(at, 1, &Place.natural/1)
      )

  def call("Operations.listDrop", at),
    do:
      Operations.list_drop(
        Place.item(at, 0, Place.items(&Place.natural/1)),
        Place.item(at, 1, &Place.natural/1)
      )

  def call("Operations.listZip", at),
    do:
      Enum.map(
        Operations.list_zip(
          Place.item(at, 0, Place.items(&Place.natural/1)),
          Place.item(at, 1, Place.items(&Place.text/1))
        ),
        fn x -> (fn {x2, x2_} -> [x2, x2_] end).(x) end
      )

  def call("Operations.eqPart", at),
    do:
      Operations.eq_part?(
        Place.item(at, 0, Place.items(&Place.natural/1)),
        Place.item(at, 1, &Place.natural/1)
      )

  def call("Operations.optIsSome", at),
    do: Operations.opt_some?(Place.item(at, 0, Place.option(&Place.natural/1)))

  def call("Operations.optIsNone", at),
    do: Operations.opt_none?(Place.item(at, 0, Place.option(&Place.text/1)))

  def call("Operations.optGetD", at),
    do:
      Operations.opt_get_d(
        Place.item(at, 0, Place.option(&Place.natural/1)),
        Place.item(at, 1, &Place.natural/1)
      )

  def call("Operations.optMap", at),
    do: Operations.opt_map(Place.item(at, 0, Place.option(&Place.natural/1)))

  def call("Operations.optBind", at),
    do: Operations.opt_bind(Place.item(at, 0, Place.option(&Place.natural/1)))

  def call("Operations.optOr", at),
    do:
      Operations.opt_or(
        Place.item(at, 0, Place.option(&Place.natural/1)),
        Place.item(at, 1, Place.option(&Place.natural/1))
      )

  def call("Operations.optToList", at),
    do: Operations.opt_to_list(Place.item(at, 0, Place.option(&Place.text/1)))

  def call("Operations.fst", at),
    do: Operations.fst(Place.item(at, 0, Place.pair(&Place.text/1, &Place.natural/1)))

  def call("Operations.snd", at),
    do: Operations.snd(Place.item(at, 0, Place.pair(&Place.text/1, &Place.natural/1)))

  def call("Operations.weight", at),
    do:
      Operations.weight(
        Place.item(at, 0, &Place.natural/1),
        Place.item(at, 1, &read_operations_tree/1)
      )

  def call("Operations.sameTree", at),
    do:
      Operations.same_tree?(
        Place.item(at, 0, &read_operations_tree/1),
        Place.item(at, 1, &read_operations_tree/1)
      )

  def call("Operations.visits", at),
    do:
      Operations.visits(
        Place.item(at, 0, &read_operations_branch/1),
        Place.item(at, 1, &Place.text/1)
      )

  def call("Operations.sameBranch", at),
    do:
      Operations.same_branch?(
        Place.item(at, 0, &read_operations_branch/1),
        Place.item(at, 1, &read_operations_branch/1)
      )

  def call("Operations.dataOf", at),
    do: Operations.data_of(Place.item(at, 0, &read_operations_answered/1))

  def call("Operations.places", at),
    do: Operations.places(Place.item(at, 0, Place.items(Place.option(&Place.natural/1))))

  def call("Operations.both", at),
    do:
      Operations.both(
        Place.item(at, 0, Place.option(&Wire.read_test/1)),
        Place.item(at, 1, Place.pair(&Wire.read_trust/1, Place.items(&Place.text/1)))
      )

  def call("Operations.later", at),
    do:
      (fn {x, x_} -> [Place.maybe(x, fn x2 -> Wire.write_test(x2) end), x_] end).(
        Operations.later(
          Place.item(at, 0, Place.option(&Wire.read_test/1)),
          Place.item(at, 1, &Place.natural/1)
        )
      )

  def call("Operations.updates", at),
    do:
      Enum.map(
        Operations.updates(
          Place.item(at, 0, Place.items(&Wire.read_need/1)),
          Place.item(at, 1, &Place.text/1)
        ),
        &Wire.write_need/1
      )

  def call("Operations.nested", at),
    do:
      Operations.nested(
        Place.item(at, 0, Place.items(Place.option(&Place.natural/1))),
        Place.item(at, 1, &Place.text/1)
      )

  def call("Operations.words", at),
    do:
      Operations.words(
        Place.item(at, 0, &Place.text/1),
        Place.item(at, 1, &Place.natural/1),
        Place.item(at, 2, Place.option(&Place.natural/1)),
        Place.item(at, 3, Place.items(&Place.natural/1))
      )

  def call("Operations.rounds", at), do: Operations.rounds(Place.item(at, 0, &Place.natural/1))

  def call("Operations.fibonacci", at),
    do: Operations.fibonacci(Place.item(at, 0, &Place.natural/1))

  def call("Operations.swap", at),
    do:
      Enum.map(
        Operations.swap(
          Place.item(at, 0, &Place.natural/1),
          Place.item(at, 1, &Wire.read_need/1),
          Place.item(at, 2, &Wire.read_need/1)
        ),
        &Wire.write_need/1
      )

  def call("Operations.isRising", at),
    do:
      Operations.rising?(
        Place.item(at, 0, Place.items(&Place.natural/1)),
        Place.item(at, 1, &Place.natural/1)
      )

  def call("Operations.countsTo", at),
    do:
      Operations.counts_to?(
        Place.item(at, 0, &Place.natural/1),
        Place.item(at, 1, &Place.natural/1)
      )

  def call("Operations.collected", at),
    do:
      Enum.map(
        Operations.collected(
          Place.item(at, 0, &Wire.read_need/1),
          Place.item(at, 1, &Place.natural/1),
          Place.item(at, 2, Place.items(&Place.natural/1))
        ),
        &Wire.write_need/1
      )

  def call("Operations.leftmost", at),
    do:
      write_operations_tree(
        Operations.leftmost(
          Place.item(at, 0, &Place.natural/1),
          Place.item(at, 1, &read_operations_tree/1)
        )
      )

  def call("Operations.texts", at),
    do:
      Operations.texts(
        Place.item(at, 0, &read_operations_branch/1),
        Place.item(at, 1, &Place.text/1)
      )

  def call("Operations.strLong", at), do: Operations.str_long(Place.item(at, 0, &Place.flag/1))

  def call("Operations.leadsTo", at),
    do: Operations.leads_to(Place.item(at, 0, &Place.text/1), Place.item(at, 1, &Place.text/1))

  def call("Texts.answer", at), do: Texts.answer(Place.item(at, 0, &Place.text/1))

  @doc "Reads a type by its name, and writes it again."
  def again("Json", at), do: at |> Wire.read_json() |> Wire.write_json()
  def again("Rendering", at), do: at |> Wire.read_rendering() |> Wire.write_rendering()
  def again("Item", at), do: at |> Wire.read_item() |> Wire.write_item()
  def again("Value", at), do: at |> Wire.read_value() |> Wire.write_value()
  def again("Trust", at), do: at |> Wire.read_trust() |> Wire.write_trust()
  def again("Test", at), do: at |> Wire.read_test() |> Wire.write_test()
  def again("Need", at), do: at |> Wire.read_need() |> Wire.write_need()
  def again("Piece", at), do: at |> Wire.read_piece() |> Wire.write_piece()
  def again("Work", at), do: at |> Wire.read_work() |> Wire.write_work()
  def again("How", at), do: at |> Wire.read_how() |> Wire.write_how()
  def again("Fact", at), do: at |> Wire.read_fact() |> Wire.write_fact()
  def again("Pace", at), do: at |> Wire.read_pace() |> Wire.write_pace()
  def again("Wording", at), do: at |> Wire.read_wording() |> Wire.write_wording()
  def again("Tongue", at), do: at |> Wire.read_tongue() |> Wire.write_tongue()
  def again("Agent", at), do: at |> Wire.read_agent() |> Wire.write_agent()
  def again("Input", at), do: at |> Wire.read_input() |> Wire.write_input()
  def again("Known", at), do: at |> Wire.read_known() |> Wire.write_known()
  def again("Run", at), do: at |> Wire.read_run() |> Wire.write_run()
  def again("Failure", at), do: at |> Wire.read_failure() |> Wire.write_failure()
  def again("Deed", at), do: at |> Wire.read_deed() |> Wire.write_deed()
  def again("Speaker", at), do: at |> Wire.read_speaker() |> Wire.write_speaker()
  def again("Hearing", at), do: at |> Wire.read_hearing() |> Wire.write_hearing()
  def again("Turn", at), do: at |> Wire.read_turn() |> Wire.write_turn()
  def again("Question", at), do: at |> Wire.read_question() |> Wire.write_question()
  def again("Note", at), do: at |> Wire.read_note() |> Wire.write_note()
  def again("Reading", at), do: at |> Wire.read_reading() |> Wire.write_reading()
  def again("Omission", at), do: at |> Wire.read_omission() |> Wire.write_omission()
  def again("Exchange", at), do: at |> Wire.read_exchange() |> Wire.write_exchange()
  def again("Suppose", at), do: at |> Wire.read_suppose() |> Wire.write_suppose()
  def again("Notes", at), do: at |> Wire.read_notes() |> Wire.write_notes()
  def again("Thought", at), do: at |> Wire.read_thought() |> Wire.write_thought()
  def again("Lookout", at), do: at |> Wire.read_lookout() |> Wire.write_lookout()
  def again("Message", at), do: at |> Wire.read_message() |> Wire.write_message()
  def again("Prompt", at), do: at |> Wire.read_prompt() |> Wire.write_prompt()
  def again("Effect", at), do: at |> Wire.read_effect() |> Wire.write_effect()
  def again("Aside", at), do: at |> Wire.read_aside() |> Wire.write_aside()
  def again("Admission", at), do: at |> Wire.read_admission() |> Wire.write_admission()
  def again("Repeat", at), do: at |> Wire.read_repeat() |> Wire.write_repeat()
  def again("State", at), do: at |> Wire.read_state() |> Wire.write_state()
  def again("Outcome", at), do: at |> Wire.read_outcome() |> Wire.write_outcome()
  def again("Event", at), do: at |> Wire.read_event() |> Wire.write_event()
  def again("Operations.Tree", at), do: at |> read_operations_tree() |> write_operations_tree()

  def again("Operations.Branch", at),
    do: at |> read_operations_branch() |> write_operations_branch()

  def again("Operations.Answered", at),
    do: at |> read_operations_answered() |> write_operations_answered()

  @spec read_operations_tree(Place.t()) :: Operations.tree()
  def read_operations_tree(at) do
    case Place.kind(at, ["none", "Tree", "list", "named"]) do
      "none" ->
        [] = Place.fields(at, [], ["kind"])
        :none

      "Tree" ->
        {:tree,
         Map.new(
           Place.fields(
             at,
             [left: {"left", &read_operations_tree/1}, right: {"right", &read_operations_tree/1}],
             ["kind"]
           )
         )}

      "list" ->
        [items: value] =
          Place.fields(at, [items: {"items", Place.items(&read_operations_tree/1)}], ["kind"])

        {:list, value}

      "named" ->
        {:named,
         Map.new(
           Place.fields(
             at,
             [
               type: {"type", &Place.text/1},
               self: {"self", Place.option(&read_operations_tree/1)}
             ],
             ["kind"]
           )
         )}
    end
  end

  @spec write_operations_tree(Operations.tree()) :: term()
  def write_operations_tree(:none), do: %{"kind" => "none"}

  def write_operations_tree({:tree, value}) do
    %{
      "kind" => "Tree",
      "left" => write_operations_tree(value.left),
      "right" => write_operations_tree(value.right)
    }
  end

  def write_operations_tree({:list, value}) do
    %{"kind" => "list", "items" => Enum.map(value, &write_operations_tree/1)}
  end

  def write_operations_tree({:named, value}) do
    %{
      "kind" => "named",
      "type" => value.type,
      "self" => Place.maybe(value.self, fn x -> write_operations_tree(x) end)
    }
  end

  @spec read_operations_branch(Place.t()) :: OperationsBranch.t()
  def read_operations_branch(at) do
    Place.struct(at, OperationsBranch,
      text: {"text", &Place.text/1, :optional},
      twigs: {"twigs", Place.items(&read_operations_branch/1), :optional},
      best: {"best", Place.option(&read_operations_branch/1), :optional}
    )
  end

  @spec write_operations_branch(OperationsBranch.t()) :: term()
  def write_operations_branch(value) do
    %{
      "text" => value.text,
      "twigs" => Enum.map(value.twigs, &write_operations_branch/1),
      "best" => Place.maybe(value.best, fn x -> write_operations_branch(x) end)
    }
  end

  @spec read_operations_answered(Place.t()) :: OperationsAnswered.t()
  def read_operations_answered(at) do
    Place.struct(at, OperationsAnswered,
      data: {"data", &Wire.read_json/1},
      more: {"more", Place.items(&Wire.read_json/1), :optional},
      last: {"last", Place.option(&Wire.read_json/1), :optional}
    )
  end

  @spec write_operations_answered(OperationsAnswered.t()) :: term()
  def write_operations_answered(value) do
    %{
      "data" => Wire.write_json(value.data),
      "more" => Enum.map(value.more, &Wire.write_json/1),
      "last" => Place.maybe(value.last, fn x -> Wire.write_json(x) end)
    }
  end
end
