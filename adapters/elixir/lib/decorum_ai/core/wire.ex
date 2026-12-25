# Generated from core/ by `lake exe render`. Don't edit it.

alias DecorumAI.Core.Admission
alias DecorumAI.Core.Agent
alias DecorumAI.Core.Aside
alias DecorumAI.Core.Data
alias DecorumAI.Core.Deed
alias DecorumAI.Core.Exchange
alias DecorumAI.Core.Fact
alias DecorumAI.Core.Failure
alias DecorumAI.Core.Input
alias DecorumAI.Core.Item
alias DecorumAI.Core.Known
alias DecorumAI.Core.Lookout
alias DecorumAI.Core.Message
alias DecorumAI.Core.Need
alias DecorumAI.Core.Note
alias DecorumAI.Core.Notes
alias DecorumAI.Core.Omission
alias DecorumAI.Core.Pace
alias DecorumAI.Core.Prompt
alias DecorumAI.Core.Question
alias DecorumAI.Core.Rendering
alias DecorumAI.Core.Repeat
alias DecorumAI.Core.Run
alias DecorumAI.Core.State
alias DecorumAI.Core.Step
alias DecorumAI.Core.Suppose
alias DecorumAI.Core.Thought
alias DecorumAI.Core.Tongue
alias DecorumAI.Core.Turn
alias DecorumAI.Core.Value
alias DecorumAI.Core.Wording
alias DecorumAI.Core.Work
alias DecorumAI.Place

defmodule DecorumAI.Core.Wire do
  @moduledoc """
  Reads the types of the core from JSON and writes them. Whatever doesn't fit is an error that says where it is.
  """

  @spec read_json(Place.t()) :: Data.Json.json()
  def read_json(%Place{value: value} = at) do
    case value do
      nil -> :null
      value when is_boolean(value) -> {:bool, value}
      value when is_number(value) -> {:num, Data.Json.json_number(Place.digits(value))}
      value when is_binary(value) -> {:str, value}
      value when is_list(value) -> {:list, Place.items(&read_json/1).(at)}
      _ -> {:obj, Place.entries(at, &read_json/1)}
    end
  end

  @spec write_json(Data.Json.json()) :: term()
  def write_json(:null), do: nil
  def write_json({:bool, value}), do: value
  def write_json({:num, value}), do: Place.number(value)
  def write_json({:str, value}), do: value
  def write_json({:list, items}), do: Enum.map(items, &write_json/1)

  def write_json({:obj, fields}),
    do: Map.new(fields, fn {name, item} -> {name, write_json(item)} end)

  @spec read_rendering(Place.t()) :: Rendering.t()
  def read_rendering(at) do
    Place.struct(at, Rendering,
      language: {"language", &Place.text/1},
      text: {"text", &Place.text/1}
    )
  end

  @spec write_rendering(Rendering.t()) :: term()
  def write_rendering(value) do
    %{"language" => value.language, "text" => value.text}
  end

  @spec read_item(Place.t()) :: Item.t()
  def read_item(at) do
    Place.struct(at, Item,
      data: {"data", &Place.text/1},
      text: {"text", &Place.text/1},
      number: {"number", Place.option(&Place.integer/1), :optional},
      also: {"also", Place.items(&read_rendering/1), :optional}
    )
  end

  @spec write_item(Item.t()) :: term()
  def write_item(value) do
    %{
      "data" => value.data,
      "text" => value.text,
      "number" => value.number,
      "also" => Enum.map(value.also, &write_rendering/1)
    }
  end

  @spec read_value(Place.t()) :: Value.t()
  def read_value(at) do
    Place.struct(at, Value,
      data: {"data", &Place.text/1},
      text: {"text", &Place.text/1},
      number: {"number", Place.option(&Place.integer/1), :optional},
      items: {"items", Place.items(&read_item/1), :optional},
      note: {"note", &Place.text/1, :optional},
      also: {"also", Place.items(&read_rendering/1), :optional}
    )
  end

  @spec write_value(Value.t()) :: term()
  def write_value(value) do
    %{
      "data" => value.data,
      "text" => value.text,
      "number" => value.number,
      "items" => Enum.map(value.items, &write_item/1),
      "note" => value.note,
      "also" => Enum.map(value.also, &write_rendering/1)
    }
  end

  @spec read_trust(Place.t()) :: Agent.trust()
  def read_trust(at),
    do: Place.one_of(at, [{"assumed", :assumed}, {"heard", :heard}, {"verified", :verified}])

  @spec write_trust(Agent.trust()) :: term()
  def write_trust(:assumed), do: "assumed"
  def write_trust(:heard), do: "heard"
  def write_trust(:verified), do: "verified"

  @spec read_test(Place.t()) :: Agent.test()
  def read_test(at) do
    case Place.kind(at, ["holds", "known", "is", "isNot", "atMost", "atLeast"]) do
      "holds" ->
        [] = Place.fields(at, [], ["kind"])
        :holds

      "known" ->
        [] = Place.fields(at, [], ["kind"])
        :known

      "is" ->
        [data: value] = Place.fields(at, [data: {"data", &Place.text/1}], ["kind"])
        {:is, value}

      "isNot" ->
        [data: value] = Place.fields(at, [data: {"data", &Place.text/1}], ["kind"])
        {:is_not, value}

      "atMost" ->
        [limit: value] = Place.fields(at, [limit: {"limit", &Place.integer/1}], ["kind"])
        {:at_most, value}

      "atLeast" ->
        [limit: value] = Place.fields(at, [limit: {"limit", &Place.integer/1}], ["kind"])
        {:at_least, value}
    end
  end

  @spec write_test(Agent.test()) :: term()
  def write_test(:holds), do: %{"kind" => "holds"}
  def write_test(:known), do: %{"kind" => "known"}

  def write_test({:is, value}) do
    %{"kind" => "is", "data" => value}
  end

  def write_test({:is_not, value}) do
    %{"kind" => "isNot", "data" => value}
  end

  def write_test({:at_most, value}) do
    %{"kind" => "atMost", "limit" => value}
  end

  def write_test({:at_least, value}) do
    %{"kind" => "atLeast", "limit" => value}
  end

  @spec read_need(Place.t()) :: Need.t()
  def read_need(at) do
    Place.struct(at, Need,
      fact: {"fact", &Place.text/1},
      trust: {"trust", &read_trust/1, :optional},
      test: {"test", &read_test/1, :optional}
    )
  end

  @spec write_need(Need.t()) :: term()
  def write_need(value) do
    %{"fact" => value.fact, "trust" => write_trust(value.trust), "test" => write_test(value.test)}
  end

  @spec read_piece(Place.t()) :: Agent.piece()
  def read_piece(at) do
    case Place.kind(at, ["words", "value"]) do
      "words" ->
        [text: value] = Place.fields(at, [text: {"text", &Place.text/1}], ["kind"])
        {:words, value}

      "value" ->
        [facts: value] =
          Place.fields(at, [facts: {"facts", Place.items(&Place.text/1)}], ["kind"])

        {:value, value}
    end
  end

  @spec write_piece(Agent.piece()) :: term()
  def write_piece({:words, value}) do
    %{"kind" => "words", "text" => value}
  end

  def write_piece({:value, value}) do
    %{"kind" => "value", "facts" => value}
  end

  @spec read_work(Place.t()) :: Work.t()
  def read_work(at) do
    Place.struct(at, Work,
      act: {"act", &Place.flag/1, :optional},
      wait: {"wait", Place.items(&read_piece/1), :optional},
      done: {"done", Place.items(&read_piece/1), :optional},
      unsure: {"unsure", Place.items(&read_piece/1), :optional},
      tries: {"tries", Place.option(&Place.natural/1), :optional},
      changes: {"changes", Place.option(Place.items(&Place.text/1)), :optional},
      limit: {"limit", Place.option(&Place.natural/1), :optional},
      away: {"away", &Place.flag/1, :optional},
      what_if: {"whatIf", &Place.flag/1, :optional}
    )
  end

  @spec write_work(Work.t()) :: term()
  def write_work(value) do
    %{
      "act" => value.act,
      "wait" => Enum.map(value.wait, &write_piece/1),
      "done" => Enum.map(value.done, &write_piece/1),
      "unsure" => Enum.map(value.unsure, &write_piece/1),
      "tries" => value.tries,
      "changes" => value.changes,
      "limit" => value.limit,
      "away" => value.away,
      "whatIf" => value.what_if
    }
  end

  @spec read_how(Place.t()) :: Agent.how()
  def read_how(at) do
    case Place.kind(at, [
           "ask",
           "infer",
           "pick",
           "run",
           "say",
           "confirm",
           "know",
           "given",
           "watch"
         ]) do
      "ask" ->
        [] = Place.fields(at, [], ["kind"])
        :ask

      "infer" ->
        [] = Place.fields(at, [], ["kind"])
        :infer

      "pick" ->
        [list: value] = Place.fields(at, [list: {"list", &Place.text/1}], ["kind"])
        {:pick, value}

      "run" ->
        [work: value] = Place.fields(at, [work: {"work", &read_work/1}], ["kind"])
        {:run, value}

      "say" ->
        [line: value] = Place.fields(at, [line: {"line", Place.items(&read_piece/1)}], ["kind"])
        {:say, value}

      "confirm" ->
        {:confirm,
         Map.new(
           Place.fields(
             at,
             [line: {"line", Place.items(&read_piece/1)}, button: {"button", &Place.flag/1}],
             ["kind"]
           )
         )}

      "know" ->
        [text: value] = Place.fields(at, [text: {"text", &Place.text/1}], ["kind"])
        {:know, value}

      "given" ->
        [] = Place.fields(at, [], ["kind"])
        :given

      "watch" ->
        [] = Place.fields(at, [], ["kind"])
        :watch
    end
  end

  @spec write_how(Agent.how()) :: term()
  def write_how(:ask), do: %{"kind" => "ask"}
  def write_how(:infer), do: %{"kind" => "infer"}

  def write_how({:pick, value}) do
    %{"kind" => "pick", "list" => value}
  end

  def write_how({:run, value}) do
    %{"kind" => "run", "work" => write_work(value)}
  end

  def write_how({:say, value}) do
    %{"kind" => "say", "line" => Enum.map(value, &write_piece/1)}
  end

  def write_how({:confirm, value}) do
    %{
      "kind" => "confirm",
      "line" => Enum.map(value.line, &write_piece/1),
      "button" => value.button
    }
  end

  def write_how({:know, value}) do
    %{"kind" => "know", "text" => value}
  end

  def write_how(:given), do: %{"kind" => "given"}
  def write_how(:watch), do: %{"kind" => "watch"}

  @spec read_fact(Place.t()) :: Fact.t()
  def read_fact(at) do
    Place.struct(at, Fact,
      name: {"name", &Place.text/1},
      about: {"about", &Place.text/1},
      how: {"how", &read_how/1},
      needs: {"needs", Place.items(Place.items(Place.items(&read_need/1))), :optional},
      lasts: {"lasts", Place.option(&Place.natural/1), :optional},
      secret: {"secret", &Place.flag/1, :optional},
      chosen: {"chosen", &Place.flag/1, :optional},
      optional: {"optional", Place.option(&Place.text/1), :optional},
      unasked: {"unasked", &Place.flag/1, :optional},
      slow: {"slow", &Place.flag/1, :optional}
    )
  end

  @spec write_fact(Fact.t()) :: term()
  def write_fact(value) do
    %{
      "name" => value.name,
      "about" => value.about,
      "how" => write_how(value.how),
      "needs" =>
        Enum.map(value.needs, fn x -> Enum.map(x, fn x2 -> Enum.map(x2, &write_need/1) end) end),
      "lasts" => value.lasts,
      "secret" => value.secret,
      "chosen" => value.chosen,
      "optional" => value.optional,
      "unasked" => value.unasked,
      "slow" => value.slow
    }
  end

  @spec read_pace(Place.t()) :: Pace.t()
  def read_pace(at) do
    Place.struct(at, Pace,
      first: {"first", &Place.natural/1, :optional},
      again: {"again", &Place.natural/1, :optional},
      limit: {"limit", &Place.natural/1, :optional},
      quiet: {"quiet", &Place.natural/1, :optional},
      nudges: {"nudges", &Place.natural/1, :optional},
      watch: {"watch", &Place.natural/1, :optional}
    )
  end

  @spec write_pace(Pace.t()) :: term()
  def write_pace(value) do
    %{
      "first" => value.first,
      "again" => value.again,
      "limit" => value.limit,
      "quiet" => value.quiet,
      "nudges" => value.nudges,
      "watch" => value.watch
    }
  end

  @spec read_wording(Place.t()) :: Wording.t()
  def read_wording(at) do
    Place.struct(at, Wording,
      fact: {"fact", &Place.text/1},
      line: {"line", Place.items(&read_piece/1), :optional},
      wait: {"wait", Place.items(&read_piece/1), :optional},
      done: {"done", Place.items(&read_piece/1), :optional},
      unsure: {"unsure", Place.items(&read_piece/1), :optional},
      blank: {"blank", Place.option(&Place.text/1), :optional}
    )
  end

  @spec write_wording(Wording.t()) :: term()
  def write_wording(value) do
    %{
      "fact" => value.fact,
      "line" => Enum.map(value.line, &write_piece/1),
      "wait" => Enum.map(value.wait, &write_piece/1),
      "done" => Enum.map(value.done, &write_piece/1),
      "unsure" => Enum.map(value.unsure, &write_piece/1),
      "blank" => value.blank
    }
  end

  @spec read_tongue(Place.t()) :: Tongue.t()
  def read_tongue(at) do
    Place.struct(at, Tongue,
      language: {"language", &Place.text/1},
      opening: {"opening", &Place.text/1, :optional},
      fillers: {"fillers", Place.items(&Place.text/1), :optional},
      fallback: {"fallback", &Place.text/1, :optional},
      lines: {"lines", Place.items(&read_wording/1), :optional}
    )
  end

  @spec write_tongue(Tongue.t()) :: term()
  def write_tongue(value) do
    %{
      "language" => value.language,
      "opening" => value.opening,
      "fillers" => value.fillers,
      "fallback" => value.fallback,
      "lines" => Enum.map(value.lines, &write_wording/1)
    }
  end

  @spec read_agent(Place.t()) :: Agent.t()
  def read_agent(at) do
    Place.struct(at, Agent,
      role: {"role", &Place.text/1},
      opening: {"opening", &Place.text/1, :optional},
      facts: {"facts", Place.items(&read_fact/1)},
      can: {"can", Place.items(&Place.text/1), :optional},
      always: {"always", Place.items(&Place.text/1), :optional},
      guidance: {"guidance", Place.items(&Place.text/1), :optional},
      human: {"human", &Place.flag/1, :optional},
      bare: {"bare", &Place.flag/1, :optional},
      pace: {"pace", &read_pace/1, :optional},
      fillers: {"fillers", Place.items(&Place.text/1), :optional},
      fallback: {"fallback", &Place.text/1, :optional},
      language: {"language", Place.option(&Place.text/1), :optional},
      tongues: {"tongues", Place.items(&read_tongue/1), :optional}
    )
  end

  @spec write_agent(Agent.t()) :: term()
  def write_agent(value) do
    %{
      "role" => value.role,
      "opening" => value.opening,
      "facts" => Enum.map(value.facts, &write_fact/1),
      "can" => value.can,
      "always" => value.always,
      "guidance" => value.guidance,
      "human" => value.human,
      "bare" => value.bare,
      "pace" => write_pace(value.pace),
      "fillers" => value.fillers,
      "fallback" => value.fallback,
      "language" => value.language,
      "tongues" => Enum.map(value.tongues, &write_tongue/1)
    }
  end

  @spec read_input(Place.t()) :: Input.t()
  def read_input(at) do
    Place.struct(at, Input,
      fact: {"fact", &Place.text/1},
      value: {"value", &read_value/1},
      trust: {"trust", &read_trust/1}
    )
  end

  @spec write_input(Input.t()) :: term()
  def write_input(value) do
    %{
      "fact" => value.fact,
      "value" => write_value(value.value),
      "trust" => write_trust(value.trust)
    }
  end

  @spec read_known(Place.t()) :: Known.t()
  def read_known(at) do
    Place.struct(at, Known,
      fact: {"fact", &Place.text/1},
      value: {"value", &read_value/1},
      trust: {"trust", &read_trust/1},
      inputs: {"inputs", Place.items(&read_input/1), :optional},
      since: {"since", &Place.natural/1},
      firm: {"firm", &Place.flag/1, :optional},
      spent: {"spent", &Place.flag/1, :optional},
      turn: {"turn", &Place.natural/1, :optional}
    )
  end

  @spec write_known(Known.t()) :: term()
  def write_known(value) do
    %{
      "fact" => value.fact,
      "value" => write_value(value.value),
      "trust" => write_trust(value.trust),
      "inputs" => Enum.map(value.inputs, &write_input/1),
      "since" => value.since,
      "firm" => value.firm,
      "spent" => value.spent,
      "turn" => value.turn
    }
  end

  @spec read_run(Place.t()) :: Run.t()
  def read_run(at) do
    Place.struct(at, Run,
      id: {"id", &Place.natural/1},
      fact: {"fact", &Place.text/1},
      inputs: {"inputs", Place.items(&read_input/1)},
      roots: {"roots", Place.items(&read_input/1), :optional},
      since: {"since", &Place.natural/1},
      told: {"told", &Place.flag/1, :optional},
      late: {"late", &Place.flag/1, :optional},
      aside: {"aside", &Place.flag/1, :optional},
      again: {"again", &Place.flag/1, :optional},
      past: {"past", &Place.flag/1, :optional}
    )
  end

  @spec write_run(Run.t()) :: term()
  def write_run(value) do
    %{
      "id" => value.id,
      "fact" => value.fact,
      "inputs" => Enum.map(value.inputs, &write_input/1),
      "roots" => Enum.map(value.roots, &write_input/1),
      "since" => value.since,
      "told" => value.told,
      "late" => value.late,
      "aside" => value.aside,
      "again" => value.again,
      "past" => value.past
    }
  end

  @spec read_failure(Place.t()) :: Failure.t()
  def read_failure(at) do
    Place.struct(at, Failure,
      id: {"id", &Place.natural/1},
      fact: {"fact", &Place.text/1},
      inputs: {"inputs", Place.items(&read_input/1)},
      roots: {"roots", Place.items(&read_input/1), :optional},
      reason: {"reason", &Place.text/1},
      broke: {"broke", &Place.flag/1, :optional},
      again: {"again", &Place.flag/1, :optional},
      aside: {"aside", &Place.flag/1, :optional},
      free: {"free", &Place.flag/1, :optional},
      worded: {"worded", &Place.flag/1, :optional},
      stale: {"stale", Place.items(&Place.text/1), :optional}
    )
  end

  @spec write_failure(Failure.t()) :: term()
  def write_failure(value) do
    %{
      "id" => value.id,
      "fact" => value.fact,
      "inputs" => Enum.map(value.inputs, &write_input/1),
      "roots" => Enum.map(value.roots, &write_input/1),
      "reason" => value.reason,
      "broke" => value.broke,
      "again" => value.again,
      "aside" => value.aside,
      "free" => value.free,
      "worded" => value.worded,
      "stale" => value.stale
    }
  end

  @spec read_deed(Place.t()) :: Deed.t()
  def read_deed(at) do
    Place.struct(at, Deed,
      fact: {"fact", &Place.text/1},
      inputs: {"inputs", Place.items(&read_input/1)},
      value: {"value", &read_value/1},
      since: {"since", &Place.natural/1}
    )
  end

  @spec write_deed(Deed.t()) :: term()
  def write_deed(value) do
    %{
      "fact" => value.fact,
      "inputs" => Enum.map(value.inputs, &write_input/1),
      "value" => write_value(value.value),
      "since" => value.since
    }
  end

  @spec read_speaker(Place.t()) :: State.speaker()
  def read_speaker(at), do: Place.one_of(at, [{"person", :person}, {"agent", :agent}])

  @spec write_speaker(State.speaker()) :: term()
  def write_speaker(:person), do: "person"
  def write_speaker(:agent), do: "agent"

  @spec read_hearing(Place.t()) :: State.hearing()
  def read_hearing(at),
    do: Place.one_of(at, [{"saying", :saying}, {"heard", :heard}, {"cut", :cut}])

  @spec write_hearing(State.hearing()) :: term()
  def write_hearing(:saying), do: "saying"
  def write_hearing(:heard), do: "heard"
  def write_hearing(:cut), do: "cut"

  @spec read_turn(Place.t()) :: Turn.t()
  def read_turn(at) do
    Place.struct(at, Turn,
      id: {"id", &Place.natural/1, :optional},
      who: {"who", &read_speaker/1, :optional},
      text: {"text", &Place.text/1},
      plain: {"plain", &Place.text/1, :optional},
      hearing: {"hearing", &read_hearing/1, :optional},
      own: {"own", &Place.flag/1, :optional},
      line: {"line", Place.option(&Place.text/1), :optional},
      inputs: {"inputs", Place.items(&read_input/1), :optional},
      roots: {"roots", Place.items(&read_input/1), :optional},
      core: {"core", &Place.text/1, :optional},
      receipt: {"receipt", &Place.flag/1, :optional},
      seen: {"seen", Place.option(&Place.natural/1), :optional}
    )
  end

  @spec write_turn(Turn.t()) :: term()
  def write_turn(value) do
    %{
      "id" => value.id,
      "who" => write_speaker(value.who),
      "text" => value.text,
      "plain" => value.plain,
      "hearing" => write_hearing(value.hearing),
      "own" => value.own,
      "line" => value.line,
      "inputs" => Enum.map(value.inputs, &write_input/1),
      "roots" => Enum.map(value.roots, &write_input/1),
      "core" => value.core,
      "receipt" => value.receipt,
      "seen" => value.seen
    }
  end

  @spec read_question(Place.t()) :: Question.t()
  def read_question(at) do
    Place.struct(at, Question,
      turn: {"turn", &Place.natural/1},
      text: {"text", &Place.text/1},
      fact: {"fact", &Place.text/1},
      inputs: {"inputs", Place.items(&read_input/1)},
      roots: {"roots", Place.items(&read_input/1), :optional}
    )
  end

  @spec write_question(Question.t()) :: term()
  def write_question(value) do
    %{
      "turn" => value.turn,
      "text" => value.text,
      "fact" => value.fact,
      "inputs" => Enum.map(value.inputs, &write_input/1),
      "roots" => Enum.map(value.roots, &write_input/1)
    }
  end

  @spec read_note(Place.t()) :: Note.t()
  def read_note(at) do
    Place.struct(at, Note,
      fact: {"fact", &Place.text/1},
      value: {"value", &read_value/1},
      quote: {"quote", &Place.text/1, :optional}
    )
  end

  @spec write_note(Note.t()) :: term()
  def write_note(value) do
    %{"fact" => value.fact, "value" => write_value(value.value), "quote" => value.quote}
  end

  @spec read_reading(Place.t()) :: State.reading()
  def read_reading(at), do: Place.one_of(at, [{"yes", :yes}, {"no", :no}, {"other", :other}])

  @spec write_reading(State.reading()) :: term()
  def write_reading(:yes), do: "yes"
  def write_reading(:no), do: "no"
  def write_reading(:other), do: "other"

  @spec read_omission(Place.t()) :: Omission.t()
  def read_omission(at) do
    Place.struct(at, Omission,
      fact: {"fact", &Place.text/1},
      quote: {"quote", &Place.text/1, :optional}
    )
  end

  @spec write_omission(Omission.t()) :: term()
  def write_omission(value) do
    %{"fact" => value.fact, "quote" => value.quote}
  end

  @spec read_exchange(Place.t()) :: Exchange.t()
  def read_exchange(at) do
    Place.struct(at, Exchange,
      question: {"question", &Place.text/1},
      reply: {"reply", &Place.text/1},
      without: {"without", Place.items(&Place.text/1), :optional}
    )
  end

  @spec write_exchange(Exchange.t()) :: term()
  def write_exchange(value) do
    %{"question" => value.question, "reply" => value.reply, "without" => value.without}
  end

  @spec read_suppose(Place.t()) :: Suppose.t()
  def read_suppose(at) do
    Place.struct(at, Suppose,
      fact: {"fact", &Place.text/1},
      given: {"given", Place.items(&read_note/1)}
    )
  end

  @spec write_suppose(Suppose.t()) :: term()
  def write_suppose(value) do
    %{"fact" => value.fact, "given" => Enum.map(value.given, &write_note/1)}
  end

  @spec read_notes(Place.t()) :: Notes.t()
  def read_notes(at) do
    Place.struct(at, Notes,
      facts: {"facts", Place.items(&read_note/1), :optional},
      want: {"want", Place.items(&Place.text/1), :optional},
      drop: {"drop", Place.items(&Place.text/1), :optional},
      asked: {"asked", Place.items(&Place.text/1), :optional},
      without: {"without", Place.items(&read_omission/1), :optional},
      suppose: {"suppose", Place.items(&read_suppose/1), :optional},
      wait: {"wait", &Place.flag/1, :optional},
      human: {"human", &Place.flag/1, :optional},
      bye: {"bye", Place.option(&Place.text/1), :optional},
      faults: {"faults", Place.items(&Place.text/1), :optional}
    )
  end

  @spec write_notes(Notes.t()) :: term()
  def write_notes(value) do
    %{
      "facts" => Enum.map(value.facts, &write_note/1),
      "want" => value.want,
      "drop" => value.drop,
      "asked" => value.asked,
      "without" => Enum.map(value.without, &write_omission/1),
      "suppose" => Enum.map(value.suppose, &write_suppose/1),
      "wait" => value.wait,
      "human" => value.human,
      "bye" => value.bye,
      "faults" => value.faults
    }
  end

  @spec read_thought(Place.t()) :: Thought.t()
  def read_thought(at) do
    Place.struct(at, Thought,
      id: {"id", &Place.natural/1},
      since: {"since", &Place.natural/1},
      guess: {"guess", Place.option(&Place.text/1), :optional},
      draft: {"draft", &Place.text/1, :optional},
      question: {"question", Place.option(&read_question/1), :optional},
      reading: {"reading", Place.option(&read_reading/1), :optional},
      words: {"words", &Place.text/1, :optional},
      muted: {"muted", &Place.flag/1, :optional},
      mending: {"mending", &Place.flag/1, :optional},
      shown: {"shown", Place.items(&Place.text/1), :optional},
      asked: {"asked", Place.items(&Place.text/1), :optional},
      wants: {"wants", Place.items(&Place.text/1), :optional},
      asides: {"asides", Place.items(&Place.text/1), :optional},
      failed: {"failed", Place.items(&Place.natural/1), :optional},
      due: {"due", &Place.flag/1, :optional},
      parting: {"parting", &Place.flag/1, :optional},
      vital: {"vital", &Place.flag/1, :optional},
      noted: {"noted", &Place.flag/1, :optional},
      notes: {"notes", Place.option(&read_notes/1), :optional},
      finished: {"finished", &Place.flag/1, :optional}
    )
  end

  @spec write_thought(Thought.t()) :: term()
  def write_thought(value) do
    %{
      "id" => value.id,
      "since" => value.since,
      "guess" => value.guess,
      "draft" => value.draft,
      "question" => Place.maybe(value.question, fn x -> write_question(x) end),
      "reading" => Place.maybe(value.reading, fn x -> write_reading(x) end),
      "words" => value.words,
      "muted" => value.muted,
      "mending" => value.mending,
      "shown" => value.shown,
      "asked" => value.asked,
      "wants" => value.wants,
      "asides" => value.asides,
      "failed" => value.failed,
      "due" => value.due,
      "parting" => value.parting,
      "vital" => value.vital,
      "noted" => value.noted,
      "notes" => Place.maybe(value.notes, fn x -> write_notes(x) end),
      "finished" => value.finished
    }
  end

  @spec read_lookout(Place.t()) :: Lookout.t()
  def read_lookout(at) do
    Place.struct(at, Lookout,
      id: {"id", &Place.natural/1},
      since: {"since", &Place.natural/1},
      guess: {"guess", Place.option(&Place.text/1), :optional},
      late: {"late", &Place.flag/1, :optional},
      found: {"found", Place.option(Place.items(&read_note/1)), :optional}
    )
  end

  @spec write_lookout(Lookout.t()) :: term()
  def write_lookout(value) do
    %{
      "id" => value.id,
      "since" => value.since,
      "guess" => value.guess,
      "late" => value.late,
      "found" => Place.maybe(value.found, fn x -> Enum.map(x, &write_note/1) end)
    }
  end

  @spec read_message(Place.t()) :: Message.t()
  def read_message(at) do
    Place.struct(at, Message, who: {"who", &read_speaker/1}, text: {"text", &Place.text/1})
  end

  @spec write_message(Message.t()) :: term()
  def write_message(value) do
    %{"who" => write_speaker(value.who), "text" => value.text}
  end

  @spec read_prompt(Place.t()) :: Prompt.t()
  def read_prompt(at) do
    Place.struct(at, Prompt,
      system: {"system", &Place.text/1},
      messages: {"messages", Place.items(&read_message/1)},
      situation: {"situation", &Place.text/1}
    )
  end

  @spec write_prompt(Prompt.t()) :: term()
  def write_prompt(value) do
    %{
      "system" => value.system,
      "messages" => Enum.map(value.messages, &write_message/1),
      "situation" => value.situation
    }
  end

  @spec read_effect(Place.t()) :: State.effect()
  def read_effect(at) do
    case Place.kind(at, [
           "think",
           "watch",
           "missed",
           "forget",
           "say",
           "close",
           "hush",
           "run",
           "wake",
           "handoff",
           "leave"
         ]) do
      "think" ->
        {:think,
         Map.new(
           Place.fields(
             at,
             [
               id: {"id", &Place.natural/1},
               prompt: {"prompt", &read_prompt/1},
               exchange: {"exchange", Place.option(&read_exchange/1)}
             ],
             ["kind"]
           )
         )}

      "watch" ->
        {:watch,
         Map.new(
           Place.fields(
             at,
             [id: {"id", &Place.natural/1}, exchange: {"exchange", &read_exchange/1}],
             ["kind"]
           )
         )}

      "missed" ->
        [id: value] = Place.fields(at, [id: {"id", &Place.natural/1}], ["kind"])
        {:missed, value}

      "forget" ->
        [id: value] = Place.fields(at, [id: {"id", &Place.natural/1}], ["kind"])
        {:forget, value}

      "say" ->
        {:say,
         Map.new(
           Place.fields(at, [id: {"id", &Place.natural/1}, text: {"text", &Place.text/1}], [
             "kind"
           ])
         )}

      "close" ->
        [id: value] = Place.fields(at, [id: {"id", &Place.natural/1}], ["kind"])
        {:close, value}

      "hush" ->
        [] = Place.fields(at, [], ["kind"])
        :hush

      "run" ->
        {:run,
         Map.new(
           Place.fields(
             at,
             [
               id: {"id", &Place.natural/1},
               fact: {"fact", &Place.text/1},
               inputs: {"inputs", Place.items(&read_input/1)}
             ],
             ["kind"]
           )
         )}

      "wake" ->
        [time: value] = Place.fields(at, [time: {"time", &Place.natural/1}], ["kind"])
        {:wake, value}

      "handoff" ->
        [reason: value] = Place.fields(at, [reason: {"reason", &Place.text/1}], ["kind"])
        {:handoff, value}

      "leave" ->
        [] = Place.fields(at, [], ["kind"])
        :leave
    end
  end

  @spec write_effect(State.effect()) :: term()
  def write_effect({:think, value}) do
    %{
      "kind" => "think",
      "id" => value.id,
      "prompt" => write_prompt(value.prompt),
      "exchange" => Place.maybe(value.exchange, fn x -> write_exchange(x) end)
    }
  end

  def write_effect({:watch, value}) do
    %{"kind" => "watch", "id" => value.id, "exchange" => write_exchange(value.exchange)}
  end

  def write_effect({:missed, value}) do
    %{"kind" => "missed", "id" => value}
  end

  def write_effect({:forget, value}) do
    %{"kind" => "forget", "id" => value}
  end

  def write_effect({:say, value}) do
    %{"kind" => "say", "id" => value.id, "text" => value.text}
  end

  def write_effect({:close, value}) do
    %{"kind" => "close", "id" => value}
  end

  def write_effect(:hush), do: %{"kind" => "hush"}

  def write_effect({:run, value}) do
    %{
      "kind" => "run",
      "id" => value.id,
      "fact" => value.fact,
      "inputs" => Enum.map(value.inputs, &write_input/1)
    }
  end

  def write_effect({:wake, value}) do
    %{"kind" => "wake", "time" => value}
  end

  def write_effect({:handoff, value}) do
    %{"kind" => "handoff", "reason" => value}
  end

  def write_effect(:leave), do: %{"kind" => "leave"}

  @spec read_aside(Place.t()) :: Aside.t()
  def read_aside(at) do
    Place.struct(at, Aside,
      fact: {"fact", &Place.text/1},
      inputs: {"inputs", Place.items(&read_input/1)},
      text: {"text", &Place.text/1},
      turn: {"turn", Place.option(&Place.natural/1), :optional}
    )
  end

  @spec write_aside(Aside.t()) :: term()
  def write_aside(value) do
    %{
      "fact" => value.fact,
      "inputs" => Enum.map(value.inputs, &write_input/1),
      "text" => value.text,
      "turn" => value.turn
    }
  end

  @spec read_admission(Place.t()) :: Admission.t()
  def read_admission(at) do
    Place.struct(at, Admission, run: {"run", &Place.natural/1}, turn: {"turn", &Place.natural/1})
  end

  @spec write_admission(Admission.t()) :: term()
  def write_admission(value) do
    %{"run" => value.run, "turn" => value.turn}
  end

  @spec read_repeat(Place.t()) :: Repeat.t()
  def read_repeat(at) do
    Place.struct(at, Repeat, fact: {"fact", &Place.text/1}, since: {"since", &Place.natural/1})
  end

  @spec write_repeat(Repeat.t()) :: term()
  def write_repeat(value) do
    %{"fact" => value.fact, "since" => value.since}
  end

  @spec read_state(Place.t()) :: State.t()
  def read_state(at) do
    Place.struct(at, State,
      known: {"known", Place.items(&read_known/1), :optional},
      wants: {"wants", Place.items(&Place.text/1), :optional},
      leaning: {"leaning", Place.items(&Place.text/1), :optional},
      runs: {"runs", Place.items(&read_run/1), :optional},
      failures: {"failures", Place.items(&read_failure/1), :optional},
      admitted: {"admitted", Place.items(&read_admission/1), :optional},
      deeds: {"deeds", Place.items(&read_deed/1), :optional},
      asides: {"asides", Place.items(&read_aside/1), :optional},
      talk: {"talk", Place.items(&read_turn/1), :optional},
      hidden: {"hidden", Place.items(&Place.natural/1), :optional},
      receipts: {"receipts", Place.items(&read_turn/1), :optional},
      question: {"question", Place.option(&read_question/1), :optional},
      asked: {"asked", Place.items(&read_question/1), :optional},
      declined: {"declined", Place.items(&read_question/1), :optional},
      thought: {"thought", Place.option(&read_thought/1), :optional},
      lookouts: {"lookouts", Place.items(&read_lookout/1), :optional},
      news: {"news", &Place.flag/1, :optional},
      unread: {"unread", &Place.flag/1, :optional},
      settled: {"settled", &Place.flag/1, :optional},
      offered: {"offered", Place.items(&Place.text/1), :optional},
      latest: {"latest", &Place.natural/1, :optional},
      due: {"due", &Place.flag/1, :optional},
      refused: {"refused", Place.items(&Place.text/1), :optional},
      extra: {"extra", &Place.natural/1, :optional},
      calls: {"calls", &Place.natural/1, :optional},
      lost: {"lost", &Place.natural/1, :optional},
      person: {"person", &Place.flag/1, :optional},
      owed: {"owed", Place.option(&Place.natural/1), :optional},
      unanswered: {"unanswered", &Place.flag/1, :optional},
      urged: {"urged", &Place.flag/1, :optional},
      agreed: {"agreed", Place.option(&Place.text/1), :optional},
      vain: {"vain", &Place.flag/1, :optional},
      fillers: {"fillers", &Place.natural/1, :optional},
      filled: {"filled", &Place.natural/1, :optional},
      missed: {"missed", &Place.natural/1, :optional},
      quiet: {"quiet", Place.option(&Place.natural/1), :optional},
      patient: {"patient", &Place.flag/1, :optional},
      recheck: {"recheck", Place.items(&read_input/1), :optional},
      sought: {"sought", Place.items(&Place.text/1), :optional},
      begged: {"begged", Place.items(&Place.text/1), :optional},
      waived: {"waived", Place.items(&Place.text/1), :optional},
      hints: {"hints", Place.items(&read_note/1), :optional},
      repeats: {"repeats", Place.items(&read_repeat/1), :optional},
      rechecks: {"rechecks", &Place.natural/1, :optional},
      lacked: {"lacked", Place.items(&Place.text/1), :optional},
      nudged: {"nudged", &Place.natural/1, :optional},
      lull: {"lull", &Place.flag/1, :optional},
      leaving: {"leaving", &Place.flag/1, :optional},
      gone: {"gone", Place.option(&Place.natural/1), :optional},
      over: {"over", &Place.flag/1, :optional},
      next_id: {"nextId", &Place.natural/1, :optional},
      out: {"out", Place.items(&read_effect/1), :optional}
    )
  end

  @spec write_state(State.t()) :: term()
  def write_state(value) do
    %{
      "known" => Enum.map(value.known, &write_known/1),
      "wants" => value.wants,
      "leaning" => value.leaning,
      "runs" => Enum.map(value.runs, &write_run/1),
      "failures" => Enum.map(value.failures, &write_failure/1),
      "admitted" => Enum.map(value.admitted, &write_admission/1),
      "deeds" => Enum.map(value.deeds, &write_deed/1),
      "asides" => Enum.map(value.asides, &write_aside/1),
      "talk" => Enum.map(value.talk, &write_turn/1),
      "hidden" => value.hidden,
      "receipts" => Enum.map(value.receipts, &write_turn/1),
      "question" => Place.maybe(value.question, fn x -> write_question(x) end),
      "asked" => Enum.map(value.asked, &write_question/1),
      "declined" => Enum.map(value.declined, &write_question/1),
      "thought" => Place.maybe(value.thought, fn x -> write_thought(x) end),
      "lookouts" => Enum.map(value.lookouts, &write_lookout/1),
      "news" => value.news,
      "unread" => value.unread,
      "settled" => value.settled,
      "offered" => value.offered,
      "latest" => value.latest,
      "due" => value.due,
      "refused" => value.refused,
      "extra" => value.extra,
      "calls" => value.calls,
      "lost" => value.lost,
      "person" => value.person,
      "owed" => value.owed,
      "unanswered" => value.unanswered,
      "urged" => value.urged,
      "agreed" => value.agreed,
      "vain" => value.vain,
      "fillers" => value.fillers,
      "filled" => value.filled,
      "missed" => value.missed,
      "quiet" => value.quiet,
      "patient" => value.patient,
      "recheck" => Enum.map(value.recheck, &write_input/1),
      "sought" => value.sought,
      "begged" => value.begged,
      "waived" => value.waived,
      "hints" => Enum.map(value.hints, &write_note/1),
      "repeats" => Enum.map(value.repeats, &write_repeat/1),
      "rechecks" => value.rechecks,
      "lacked" => value.lacked,
      "nudged" => value.nudged,
      "lull" => value.lull,
      "leaving" => value.leaving,
      "gone" => value.gone,
      "over" => value.over,
      "nextId" => value.next_id,
      "out" => Enum.map(value.out, &write_effect/1)
    }
  end

  @spec read_outcome(Place.t()) :: Step.outcome()
  def read_outcome(at) do
    case Place.kind(at, ["ok", "no", "broke"]) do
      "ok" ->
        [value: value] = Place.fields(at, [value: {"value", &read_value/1}], ["kind"])
        {:ok, value}

      "no" ->
        {:no,
         Map.new(
           Place.fields(
             at,
             [
               reason: {"reason", &Place.text/1},
               tell: {"tell", &Place.text/1},
               stale: {"stale", Place.items(&Place.text/1)},
               free: {"free", &Place.flag/1}
             ],
             ["kind"]
           )
         )}

      "broke" ->
        [reason: value] = Place.fields(at, [reason: {"reason", &Place.text/1}], ["kind"])
        {:broke, value}
    end
  end

  @spec write_outcome(Step.outcome()) :: term()
  def write_outcome({:ok, value}) do
    %{"kind" => "ok", "value" => write_value(value)}
  end

  def write_outcome({:no, value}) do
    %{
      "kind" => "no",
      "reason" => value.reason,
      "tell" => value.tell,
      "stale" => value.stale,
      "free" => value.free
    }
  end

  def write_outcome({:broke, value}) do
    %{"kind" => "broke", "reason" => value}
  end

  @spec read_event(Place.t()) :: Step.event()
  def read_event(at) do
    case Place.kind(at, [
           "begin",
           "speaking",
           "maybe",
           "said",
           "pressed",
           "heard",
           "cut",
           "spoke",
           "read",
           "noted",
           "sensed",
           "thought",
           "lost",
           "ran",
           "told",
           "finish",
           "gone",
           "resumed",
           "tick"
         ]) do
      "begin" ->
        [] = Place.fields(at, [], ["kind"])
        :begin

      "speaking" ->
        [] = Place.fields(at, [], ["kind"])
        :speaking

      "maybe" ->
        {:maybe,
         Map.new(
           Place.fields(at, [text: {"text", &Place.text/1}, plain: {"plain", &Place.text/1}], [
             "kind"
           ])
         )}

      "said" ->
        {:said,
         Map.new(
           Place.fields(
             at,
             [
               text: {"text", &Place.text/1},
               plain: {"plain", &Place.text/1},
               seen: {"seen", Place.option(&Place.natural/1)}
             ],
             ["kind"]
           )
         )}

      "pressed" ->
        {:pressed,
         Map.new(
           Place.fields(at, [yes: {"yes", &Place.flag/1}, turn: {"turn", &Place.natural/1}], [
             "kind"
           ])
         )}

      "heard" ->
        [id: value] = Place.fields(at, [id: {"id", &Place.natural/1}], ["kind"])
        {:heard, value}

      "cut" ->
        {:cut,
         Map.new(
           Place.fields(at, [id: {"id", &Place.natural/1}, text: {"text", &Place.text/1}], [
             "kind"
           ])
         )}

      "spoke" ->
        {:spoke,
         Map.new(
           Place.fields(at, [call: {"call", &Place.natural/1}, text: {"text", &Place.text/1}], [
             "kind"
           ])
         )}

      "read" ->
        {:read,
         Map.new(
           Place.fields(
             at,
             [call: {"call", &Place.natural/1}, reading: {"reading", &read_reading/1}],
             ["kind"]
           )
         )}

      "noted" ->
        {:noted,
         Map.new(
           Place.fields(at, [call: {"call", &Place.natural/1}, notes: {"notes", &read_notes/1}], [
             "kind"
           ])
         )}

      "sensed" ->
        {:sensed,
         Map.new(
           Place.fields(
             at,
             [
               lookout: {"lookout", &Place.natural/1},
               found: {"found", Place.items(&read_note/1)}
             ],
             ["kind"]
           )
         )}

      "thought" ->
        [call: value] = Place.fields(at, [call: {"call", &Place.natural/1}], ["kind"])
        {:thought, value}

      "lost" ->
        {:lost,
         Map.new(
           Place.fields(
             at,
             [call: {"call", &Place.natural/1}, declined: {"declined", &Place.flag/1}],
             ["kind"]
           )
         )}

      "ran" ->
        {:ran,
         Map.new(
           Place.fields(
             at,
             [run: {"run", &Place.natural/1}, outcome: {"outcome", &read_outcome/1}],
             ["kind"]
           )
         )}

      "told" ->
        {:told,
         Map.new(
           Place.fields(
             at,
             [fact: {"fact", &Place.text/1}, value: {"value", Place.option(&read_value/1)}],
             ["kind"]
           )
         )}

      "finish" ->
        [text: value] = Place.fields(at, [text: {"text", &Place.text/1}], ["kind"])
        {:finish, value}

      "gone" ->
        [at_once: value] = Place.fields(at, [at_once: {"atOnce", &Place.flag/1}], ["kind"])
        {:gone, value}

      "resumed" ->
        [] = Place.fields(at, [], ["kind"])
        :resumed

      "tick" ->
        [] = Place.fields(at, [], ["kind"])
        :tick
    end
  end

  @spec write_event(Step.event()) :: term()
  def write_event(:begin), do: %{"kind" => "begin"}
  def write_event(:speaking), do: %{"kind" => "speaking"}

  def write_event({:maybe, value}) do
    %{"kind" => "maybe", "text" => value.text, "plain" => value.plain}
  end

  def write_event({:said, value}) do
    %{"kind" => "said", "text" => value.text, "plain" => value.plain, "seen" => value.seen}
  end

  def write_event({:pressed, value}) do
    %{"kind" => "pressed", "yes" => value.yes, "turn" => value.turn}
  end

  def write_event({:heard, value}) do
    %{"kind" => "heard", "id" => value}
  end

  def write_event({:cut, value}) do
    %{"kind" => "cut", "id" => value.id, "text" => value.text}
  end

  def write_event({:spoke, value}) do
    %{"kind" => "spoke", "call" => value.call, "text" => value.text}
  end

  def write_event({:read, value}) do
    %{"kind" => "read", "call" => value.call, "reading" => write_reading(value.reading)}
  end

  def write_event({:noted, value}) do
    %{"kind" => "noted", "call" => value.call, "notes" => write_notes(value.notes)}
  end

  def write_event({:sensed, value}) do
    %{
      "kind" => "sensed",
      "lookout" => value.lookout,
      "found" => Enum.map(value.found, &write_note/1)
    }
  end

  def write_event({:thought, value}) do
    %{"kind" => "thought", "call" => value}
  end

  def write_event({:lost, value}) do
    %{"kind" => "lost", "call" => value.call, "declined" => value.declined}
  end

  def write_event({:ran, value}) do
    %{"kind" => "ran", "run" => value.run, "outcome" => write_outcome(value.outcome)}
  end

  def write_event({:told, value}) do
    %{
      "kind" => "told",
      "fact" => value.fact,
      "value" => Place.maybe(value.value, fn x -> write_value(x) end)
    }
  end

  def write_event({:finish, value}) do
    %{"kind" => "finish", "text" => value}
  end

  def write_event({:gone, value}) do
    %{"kind" => "gone", "atOnce" => value}
  end

  def write_event(:resumed), do: %{"kind" => "resumed"}
  def write_event(:tick), do: %{"kind" => "tick"}
end
