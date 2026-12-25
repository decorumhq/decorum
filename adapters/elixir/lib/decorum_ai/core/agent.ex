# Generated from core/ by `lake exe render`. Don't edit it.

alias DecorumAI.Core.Agent
alias DecorumAI.Core.Fact
alias DecorumAI.Core.Item
alias DecorumAI.Core.Links
alias DecorumAI.Core.Need
alias DecorumAI.Core.Order
alias DecorumAI.Core.Pace
alias DecorumAI.Core.Rendering
alias DecorumAI.Core.Tongue
alias DecorumAI.Core.Value
alias DecorumAI.Core.Wording
alias DecorumAI.Core.Work
alias DecorumAI.Prelude

defmodule DecorumAI.Core.Rendering do
  @moduledoc """
  The text of a value in one of the agent's other languages.
  """

  @enforce_keys [:language, :text]
  defstruct [:language, :text]

  @type t :: %__MODULE__{
          # The `data` of the language, as in `Tongue`.
          language: String.t(),
          text: String.t()
        }
end

defmodule DecorumAI.Core.Item do
  @moduledoc """
  An item of a list that the user can choose from. All items of a list have different texts.
  """

  @enforce_keys [:data, :text]
  defstruct [:data, :text, number: nil, also: []]

  @type t :: %__MODULE__{
          # The value that application code receives, as JSON text. The core only compares it for equality and never
          # parses it.
          data: String.t(),
          # The text that is said to the user and shown to the model.
          text: String.t(),
          # The number in ten-thousandths, if the value is one. This makes `atMost` and `atLeast` exact.
          number: integer() | nil,
          # The text in the agent's other languages, where it differs.
          also: [Rendering.t()]
        }
end

defmodule DecorumAI.Core.Value do
  @moduledoc false

  @enforce_keys [:data, :text]
  defstruct [:data, :text, number: nil, items: [], note: "", also: []]

  @type t :: %__MODULE__{
          # The value that application code receives, as JSON text. The core only compares it for equality and never
          # parses it.
          data: String.t(),
          # The text that is said to the user and shown to the model.
          text: String.t(),
          # The number in ten-thousandths, if the value is one. This makes `atMost` and `atLeast` exact.
          number: integer() | nil,
          # The items to choose from, if the value is a list for a `pick`.
          items: [Item.t()],
          # A remark for the model, such as "there are more on other days". The engine never says it.
          note: String.t(),
          # The text in the agent's other languages, where it differs.
          also: [Rendering.t()]
        }
end

defmodule DecorumAI.Core.Need do
  @moduledoc false

  @enforce_keys [:fact]
  defstruct [:fact, trust: :heard, test: :holds]

  @type t :: %__MODULE__{fact: String.t(), trust: Agent.trust(), test: Agent.test()}
end

defmodule DecorumAI.Core.Work do
  @moduledoc """
  A lookup or an act: how the application code for it is run, and what is said about it.
  """

  defstruct act: false,
            wait: [],
            done: [],
            unsure: [],
            tries: nil,
            changes: nil,
            limit: nil,
            away: false,
            what_if: true

  @type t :: %__MODULE__{
          # Whether this is an act, which changes something, or a lookup, which only finds something out.
          act: boolean(),
          # Said when the user has to wait for it.
          wait: Agent.line(),
          # Said when it's done. Only acts have this line.
          done: Agent.line(),
          # Said when it failed with an error or a timeout, so it's unclear whether it was done. Only acts have this
          # line.
          unsure: Agent.line(),
          # After this many failed attempts it isn't started again in this conversation. If this is `nil`, only
          # errors and timeouts count, and the limit is three.
          tries: non_neg_integer() | nil,
          # The facts that are out of date once this is done. If this is `nil`, these are all lookups that aren't
          # secret.
          changes: [String.t()] | nil,
          # How long it may take before the engine continues without it. If this is `nil`, `Pace.limit` applies.
          limit: Agent.time() | nil,
          # The user leaves the conversation when this runs, for example because a call is transferred.
          away: boolean(),
          # Whether the model may ask for this lookup with other values than the user's, to answer a what-if.
          what_if: boolean()
        }
end

defmodule DecorumAI.Core.Fact do
  @moduledoc false

  @enforce_keys [:name, :about, :how]
  defstruct [
    :name,
    :about,
    :how,
    needs: [],
    lasts: nil,
    secret: false,
    chosen: false,
    optional: nil,
    unasked: false,
    slow: false
  ]

  @type t :: %__MODULE__{
          name: String.t(),
          # A short description of the fact, for the model.
          about: String.t(),
          how: Agent.how(),
          # Every group has to be met. A group is met when all needs in at least one of its ways are met.
          needs: [[Agent.way()]],
          # How long the value counts after it was learned. If this is `nil`, it doesn't expire.
          lasts: Agent.time() | nil,
          # Never show the value to the model and never say it. The model is only told that the fact is known.
          secret: boolean(),
          # For a `given` fact: the user chooses the value in the application, like the bike they have open. A new
          # value then means that they want something else, so an act that was done for the old value doesn't count as
          # done for the new one.
          chosen: boolean(),
          # Set if the user can leave this out. Lines then contain this text in its place, and application code gets
          # `null`.
          optional: String.t() | nil,
          # The model doesn't ask for this fact and only notes it if the user mentions it.
          unasked: boolean(),
          # The user needs some time for this, for example to find a code in an email. While it's missing, the
          # engine waits four times as long before it checks in.
          slow: boolean()
        }
end

defmodule DecorumAI.Core.Pace do
  @moduledoc """
  Time limits in milliseconds. The defaults are meant for a phone call. For a chat, where a pause means
  nothing, the host sets a longer `first` and sets `quiet` to 0.
  """

  defstruct first: 800, again: 6000, limit: 15000, quiet: 9000, nudges: 2, watch: 1500

  @type t :: %__MODULE__{
          # The longest silence before the first word of a reply.
          first: Agent.time(),
          # The longest silence after that, while the user is still waiting. It gets longer with each filler.
          again: Agent.time(),
          # How long application code or the model may take before the engine continues without it.
          limit: Agent.time(),
          # How long the user can be silent before the agent checks in. With 0 it never does.
          quiet: Agent.time(),
          # How many times the agent checks in before it says goodbye. The model finds the words.
          nudges: non_neg_integer(),
          # How long a reply waits for the check of the `watch` facts.
          watch: Agent.time()
        }
end

defmodule DecorumAI.Core.Wording do
  @moduledoc """
  The lines of one fact in another language. A line that is empty here is said in the first language.
  """

  @enforce_keys [:fact]
  defstruct [:fact, line: [], wait: [], done: [], unsure: [], blank: nil]

  @type t :: %__MODULE__{
          fact: String.t(),
          # The line of a `say` or a `confirm`.
          line: Agent.line(),
          wait: Agent.line(),
          done: Agent.line(),
          unsure: Agent.line(),
          # The text to use when the user leaves the fact out, as in `Fact.optional`.
          blank: String.t() | nil
        }
end

defmodule DecorumAI.Core.Tongue do
  @moduledoc """
  Everything the engine says itself, in another language.
  """

  @enforce_keys [:language]
  defstruct [:language, opening: "", fillers: [], fallback: "", lines: []]

  @type t :: %__MODULE__{
          # The `data` that the fact `Agent.language` has when the user speaks this language.
          language: String.t(),
          opening: String.t(),
          fillers: [String.t()],
          fallback: String.t(),
          lines: [Wording.t()]
        }
end

defmodule DecorumAI.Core.Agent do
  @moduledoc """
  # What an agent is

  An agent is a list of facts. Each fact says how the engine gets its value and what it `needs` first. There is
  nothing else to configure about the flow of a conversation: the engine starts from what the user wants and
  works backwards through the needs to find the next step, the way `make` works backwards from a target.
  """

  @enforce_keys [:role, :facts]
  defstruct [
    :role,
    :facts,
    opening: "",
    can: [],
    always: [],
    guidance: [],
    human: false,
    bare: false,
    pace: %Pace{},
    fillers: [],
    fallback: "",
    language: nil,
    tongues: []
  ]

  @type t :: %__MODULE__{
          # Who the agent is, in the second person: "You are the AI receptionist at …".
          role: String.t(),
          # The first thing the agent says.
          opening: String.t(),
          facts: [Fact.t()],
          # The facts that the user can ask for.
          can: [String.t()],
          # Facts that the engine takes care of without being asked, such as a legal notice, or a lookup that should
          # run as soon as it can.
          always: [String.t()],
          # Instructions for the model. It follows them most of the time. If something has to be enforced, make it a
          # need.
          guidance: [String.t()],
          # Whether the host can hand the conversation over to a person.
          human: boolean(),
          # Leave the built-in instructions on how to talk out of the prompt.
          bare: boolean(),
          pace: Pace.t(),
          # Said when the silence gets too long and the model hasn't said anything yet. They take turns. They should
          # be true no matter what comes next, like "One moment."
          fillers: [String.t()],
          # Said when there is no answer from the model, like "Sorry, could you say that again?"
          fallback: String.t(),
          # The fact that says which language the user speaks.
          language: String.t() | nil,
          # The agent's other languages. Everything above is written in the first one.
          tongues: [Tongue.t()]
        }

  @typedoc """
  A time or a duration in milliseconds. The core has no clock: the host passes the current time with every
  event.
  """
  @type time :: non_neg_integer()

  # The text for the language `tongue`. `nil` stands for the agent's first language. If there is no text for
  # `tongue`, this returns the one in the first language.
  @spec rendering_pick(String.t() | nil, String.t(), [Rendering.t()]) :: String.t()
  defp rendering_pick(tongue, text, also) do
    if r = if(tongue, do: Enum.find(also, &(&1.language == tongue))), do: r.text, else: text
  end

  @spec item_text_in(Item.t(), String.t() | nil) :: String.t()
  def item_text_in(i, tongue), do: rendering_pick(tongue, i.text, i.also)

  @spec value_text_in(Value.t(), String.t() | nil) :: String.t()
  def value_text_in(v, tongue), do: rendering_pick(tongue, v.text, v.also)

  @doc """
  Whether `text` is the text of this value in any of the languages.
  """
  @spec value_reads?(Value.t(), String.t()) :: boolean()
  def value_reads?(v, text), do: v.text == text or Enum.any?(v.also, &(&1.text == text))

  @doc """
  The value of a fact that the user has left out. Application code gets `null`, and lines contain `text`.
  """
  @spec value_nothing(String.t()) :: Value.t()
  def value_nothing(text), do: %Value{data: "null", text: text}

  @spec value_nothing?(Value.t()) :: boolean()
  def value_nothing?(v), do: v.data == "null"

  @doc """
  The value of a `Step.watch` fact as long as nothing has been found.
  """
  @spec value_unseen() :: Value.t()
  def value_unseen(), do: %Value{data: "false", text: "no"}

  @spec item_value(Item.t()) :: Value.t()
  def item_value(i), do: %Value{data: i.data, text: i.text, number: i.number, also: i.also}

  @typedoc """
  How far a value can be trusted. Nothing the model does can make a value `:verified`.
  """
  # The model concluded it.
  @type trust ::
          :assumed
          # The user said it, and the quote was found in their words. A yes in words also counts as `:heard`, and so
          # does an answer that the user leaves out.
          | :heard
          # It came from application code or from a button, or the user has heard the line.
          | :verified

  @spec trust_covers?(trust(), trust()) :: boolean()
  def trust_covers?(:verified, _need), do: true
  def trust_covers?(:heard, :verified), do: false
  def trust_covers?(:heard, _need), do: true
  def trust_covers?(:assumed, :assumed), do: true
  def trust_covers?(:assumed, _need), do: false

  # The fact is known and isn't `false`, so a check that returns `false` doesn't meet the need.
  @type test ::
          :holds
          # The fact is known, even if it's `false`.
          | :known
          | {:is, String.t()}
          | {:is_not, String.t()}
          | {:at_most, integer()}
          | {:at_least, integer()}

  @spec test_passes?(test(), Value.t()) :: boolean()
  def test_passes?(:holds, v), do: v.data != "false"
  def test_passes?(:known, _v), do: true
  def test_passes?({:is, data}, v), do: v.data == data
  def test_passes?({:is_not, data}, v), do: v.data != data
  def test_passes?({:at_most, limit}, v), do: if(v.number, do: v.number <= limit, else: false)
  def test_passes?({:at_least, limit}, v), do: if(v.number, do: limit <= v.number, else: false)

  @typedoc """
  One way to meet a group of needs: all needs in the list have to be met.
  """
  @type way :: [Need.t()]

  @type piece ::
          {:words, String.t()}
          # The texts of these facts, filled in when the line is said. There is more than one fact only if the
          # placeholder stands for an `either`. In that case the facts that aren't known are skipped.
          | {:value, [String.t()]}

  @typedoc """
  A text that the engine says itself, word for word.
  """
  @type line :: [piece()]

  # The user says it, and the model can quote the words.
  @type how ::
          :ask
          # The model works it out, for example a search query.
          | :infer
          # The user picks one of the items in the value of the fact `list`.
          | {:pick, String.t()}
          # Application code looks it up or does it.
          | {:run, Work.t()}
          # The agent says `line`. The fact is known once the user has heard all of it.
          | {:say, line()}
          # The agent asks `line`, and the fact is known once the user has said yes. A yes is used up by the act it
          # starts, and it no longer counts once the user says something else. With `button`, a yes in words is not
          # enough.
          | {:confirm, %{line: line(), button: boolean()}}
          # Reference text. The model only sees it while the needs are met.
          | {:know, String.t()}
          # The application supplies it, for example the signed-in customer.
          | :given
          # A separate model call looks for it in everything the user says, while the main model prepares the
          # answer.
          | :watch

  @spec line_or(line(), line()) :: line()
  defp line_or(line, other), do: if(line == [], do: other, else: line)

  @spec how_reworded(how(), Wording.t()) :: how()
  defp how_reworded({:run, work}, w) do
    {:run,
     %{
       work
       | wait: line_or(w.wait, work.wait),
         done: line_or(w.done, work.done),
         unsure: line_or(w.unsure, work.unsure)
     }}
  end

  defp how_reworded({:say, line}, w), do: {:say, line_or(w.line, line)}

  defp how_reworded({:confirm, %{line: line, button: button}}, w) do
    {:confirm, %{line: line_or(w.line, line), button: button}}
  end

  defp how_reworded(how, _w), do: how

  @spec fact_reworded(Fact.t(), Wording.t()) :: Fact.t()
  defp fact_reworded(f, w) do
    %{f | how: how_reworded(f.how, w), optional: if(f.optional, do: w.blank || f.optional)}
  end

  @doc """
  The same agent with its lines in another language. Everything else stays the same.
  """
  @spec in_tongue(Agent.t(), Tongue.t()) :: Agent.t()
  def in_tongue(a, t) do
    %{
      a
      | opening: if(t.opening == "", do: a.opening, else: t.opening),
        facts:
          Enum.map(a.facts, fn f ->
            if w = Enum.find(t.lines, &(&1.fact == f.name)), do: fact_reworded(f, w), else: f
          end),
        fillers: if(t.fillers == [], do: a.fillers, else: t.fillers),
        fallback: if(t.fallback == "", do: a.fallback, else: t.fallback)
    }
  end

  @spec find(Agent.t(), String.t()) :: Fact.t() | nil
  def find(a, name), do: Enum.find(a.facts, &(&1.name == name))

  @doc """
  Everything the fact needs, including the list that a `pick` chooses from.
  """
  @spec fact_all_needs(Fact.t()) :: [[way()]]
  def fact_all_needs(f) do
    case f.how do
      {:pick, list} -> [[[%Need{fact: list}]] | f.needs]
      _ -> f.needs
    end
  end

  @doc """
  The names of all facts in its needs, including those in alternatives that aren't used.
  """
  @spec fact_needed(Fact.t()) :: [String.t()]
  def fact_needed(f), do: for(group <- fact_all_needs(f), way <- group, n <- way, do: n.fact)

  @doc """
  The list that a `pick` chooses from.
  """
  @spec fact_list(Fact.t()) :: String.t() | nil
  def fact_list(f) do
    case f.how do
      {:pick, list} -> list
      _ -> nil
    end
  end

  @spec fact_picks_from?(Fact.t(), String.t()) :: boolean()
  def fact_picks_from?(f, fact) do
    case f.how do
      {:pick, list} -> list == fact
      _ -> false
    end
  end

  @doc """
  The settings of a lookup or an act, or `nil` for any other kind of fact.
  """
  @spec fact_work(Fact.t()) :: Work.t() | nil
  def fact_work(f) do
    case f.how do
      {:run, work} -> work
      _ -> nil
    end
  end

  @doc """
  Whether this is an act.
  """
  @spec fact_acts?(Fact.t()) :: boolean()
  def fact_acts?(f) do
    case f.how do
      {:run, work} -> work.act
      _ -> false
    end
  end

  @spec fact_away?(Fact.t()) :: boolean()
  def fact_away?(f) do
    case f.how do
      {:run, w} -> w.away
      _ -> false
    end
  end

  @doc """
  Whether this is a question that needs a yes.
  """
  @spec fact_confirms?(Fact.t()) :: boolean()
  def fact_confirms?(f), do: match?({:confirm, _}, f.how)

  @doc """
  Whether this is a question that only a button can answer.
  """
  @spec fact_button?(Fact.t()) :: boolean()
  def fact_button?(f) do
    case f.how do
      {:confirm, %{button: button}} -> button
      _ -> false
    end
  end

  @doc """
  Whether the user or the model can give another value for this.
  """
  @spec fact_open?(Fact.t()) :: boolean()
  def fact_open?(f), do: f.how in [:ask, :infer] or match?({:pick, _}, f.how)

  @doc """
  The value that is stored when the user leaves this out, or `nil` if they can't. A `pick` can't be left
  out. If the user should be able to skip it, put an item like "no preference" on the list.
  """
  @spec fact_blank(Fact.t()) :: Value.t() | nil
  def fact_blank(f) do
    case f.how do
      how when how in [:ask, :infer] -> if f.optional, do: value_nothing(f.optional)
      _ -> nil
    end
  end

  @doc """
  `Agent.fact_blank` with its text in every language.
  """
  @spec blank(Agent.t(), Fact.t()) :: Value.t() | nil
  def blank(a, f) do
    if v = fact_blank(f) do
      %{
        v
        | also:
            a.tongues
            |> Enum.map(fn t ->
              if text = if(w = Enum.find(t.lines, &(&1.fact == f.name)), do: w.blank) do
                %Rendering{language: t.language, text: text}
              end
            end)
            |> Enum.reject(&is_nil/1)
      }
    end
  end

  @doc """
  Whether the model works this out. Its result can be different each time, even if the user hasn't changed
  their mind.
  """
  @spec fact_guessed?(Fact.t()) :: boolean()
  def fact_guessed?(f), do: f.how == :infer

  @doc """
  Whether only the application can supply this.
  """
  @spec fact_supplied?(Fact.t()) :: boolean()
  def fact_supplied?(f), do: f.how == :given

  @doc """
  Whether this is a `Step.watch` fact.
  """
  @spec fact_watched?(Fact.t()) :: boolean()
  def fact_watched?(f), do: f.how == :watch

  @doc """
  Whether this can change without the user wanting something else, like a balance after a payment.
  """
  @spec fact_drifts?(Fact.t()) :: boolean()
  def fact_drifts?(f), do: fact_supplied?(f) and not f.chosen

  @spec act?(Agent.t(), String.t()) :: boolean()
  def act?(a, fact), do: if(f = find(a, fact), do: fact_acts?(f), else: false)

  @spec away?(Agent.t(), String.t()) :: boolean()
  def away?(a, fact), do: if(f = find(a, fact), do: fact_away?(f), else: false)

  @spec confirm?(Agent.t(), String.t()) :: boolean()
  def confirm?(a, fact), do: if(f = find(a, fact), do: fact_confirms?(f), else: false)

  @spec open?(Agent.t(), String.t()) :: boolean()
  def open?(a, fact), do: if(f = find(a, fact), do: fact_open?(f), else: false)

  # Whether the user picks this from a list.
  @spec fact_pick?(Fact.t()) :: boolean()
  defp fact_pick?(f), do: match?({:pick, _}, f.how)

  @spec pick?(Agent.t(), String.t()) :: boolean()
  def pick?(a, fact), do: if(f = find(a, fact), do: fact_pick?(f), else: false)

  @doc """
  The facts the user can change that the list for this `pick` depends on. If one of them changes, there will
  be other choices.
  """
  @spec sways(Agent.t(), String.t()) :: [String.t()]
  def sways(a, pick) do
    list = if name = Prelude.map_some(find(a, pick), &fact_list/1), do: find(a, name)

    Enum.reduce(if(list, do: fact_needed(list)) || [], [], fn fact, all ->
      if open?(a, fact) and fact not in all, do: all ++ [fact], else: all
    end)
  end

  @spec wants_button?(Agent.t(), String.t()) :: boolean()
  def wants_button?(a, fact), do: if(f = find(a, fact), do: fact_button?(f), else: false)

  @doc """
  Whether `name` is `fact`, or needs it directly or through other facts. `fuel` limits the depth.
  """
  @spec leads?(Agent.t(), non_neg_integer(), String.t(), String.t()) :: boolean()
  def leads?(a, fuel, name, fact), do: fact in below(a, fuel, [], [name])

  @doc """
  The names of the facts that this one needs directly.
  """
  @spec needed_by(Agent.t(), String.t()) :: [String.t()]
  def needed_by(a, name), do: if(f = find(a, name), do: fact_needed(f), else: [])

  @doc """
  `names` and everything that they need, down to `fuel` levels. `seen` has the levels above.
  """
  @spec below(Agent.t(), non_neg_integer(), [String.t()], [String.t()]) :: [String.t()]
  def below(_a, 0, seen, _names), do: seen

  def below(a, fuel, seen, names) do
    if names == [] do
      seen
    else
      seen = seen ++ names
      below(a, fuel - 1, seen, Order.unseen(seen, Enum.flat_map(names, &needed_by(a, &1))))
    end
  end

  @doc """
  A depth that is enough to reach every fact, because `needs` has no cycles.
  """
  @spec depth(Agent.t()) :: non_neg_integer()
  def depth(a), do: length(a.facts) + 1

  @doc """
  What each fact needs. Needs that don't exist are left out.
  """
  @spec web(Agent.t()) :: [Links.t()]
  def web(a) do
    Enum.map(a.facts, fn f ->
      %Links{name: f.name, needs: Enum.filter(needed_by(a, f.name), &(find(a, &1) != nil))}
    end)
  end

  @doc """
  Whether `name` is `fact`, or `fact` is in the list that `found` has for `name`.
  """
  @spec lists?([{String.t(), [String.t()]}], String.t(), String.t()) :: boolean()
  def lists?(found, name, fact) do
    name == fact or
      fact in if x = Enum.find(found, &(elem(&1, 0) == name)), do: elem(x, 1), else: []
  end

  @doc """
  Finds out for every name which of `facts` it leads to. That's faster than calling `Agent.leads?` for each of them.
  """
  @spec reach(Agent.t(), [String.t()]) :: [{String.t(), [String.t()]}]
  def reach(a, facts) do
    order = Order.web_order(web(a))

    if order.left == [] do
      Enum.reduce(order.names, [], fn name, found ->
        needs = needed_by(a, name)

        [
          {name, Enum.filter(facts, fn fact -> Enum.any?(needs, &lists?(found, &1, fact)) end)}
          | found
        ]
      end)
    else
      Enum.map(a.facts, fn f -> {f.name, Enum.filter(facts, &leads?(a, depth(a), f.name, &1))} end)
    end
  end

  @doc """
  Everything in `always` that depends on a `Step.watch` fact.
  """
  @spec alerts(Agent.t()) :: [String.t()]
  def alerts(a) do
    Enum.filter(a.always, fn w ->
      Enum.any?(a.facts, fn f -> fact_watched?(f) and leads?(a, depth(a), w, f.name) end)
    end)
  end

  # The names of all lookups that aren't secret. These are out of date after an act, unless it lists its own
  # `changes`.
  @spec visible(Agent.t()) :: [String.t()]
  defp visible(a) do
    for(f <- a.facts, fact_work(f) != nil and not fact_acts?(f) and not f.secret, do: f.name)
  end

  @doc """
  The facts that are out of date once this is done.
  """
  @spec work_outdates(Work.t(), Agent.t()) :: [String.t()]
  def work_outdates(w, a), do: w.changes || visible(a)

  # Whether this matters to the user: they can ask for it, it's in `always` and isn't an act, or it's
  # reference text that needs something.
  @spec fact_shows?(Fact.t(), Agent.t()) :: boolean()
  defp fact_shows?(f, a) do
    case f.how do
      {:know, _} -> f.needs != []
      _ -> f.name in a.can or (f.name in a.always and not fact_acts?(f))
    end
  end

  @doc """
  Whether `fact` is only used by acts in `always`, which run in the background.
  """
  @spec quiet?(Agent.t(), String.t()) :: boolean()
  def quiet?(a, fact) do
    Enum.any?(a.always, fn w -> act?(a, w) and leads?(a, depth(a), w, fact) end) and
      not Enum.any?(a.facts, fn f -> fact_shows?(f, a) and leads?(a, depth(a), f.name, fact) end)
  end

  @doc """
  Whether the fact is secret. An unknown fact counts as secret, to be safe.
  """
  @spec secret?(Agent.t(), String.t()) :: boolean()
  def secret?(a, fact), do: if(f = find(a, fact), do: f.secret, else: true)
end
