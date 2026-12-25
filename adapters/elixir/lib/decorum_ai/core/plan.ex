# Generated from core/ by `lake exe render`. Don't edit it.

alias DecorumAI.Core.Agent
alias DecorumAI.Core.Fact
alias DecorumAI.Core.Failure
alias DecorumAI.Core.Input
alias DecorumAI.Core.Known
alias DecorumAI.Core.Links
alias DecorumAI.Core.Order
alias DecorumAI.Core.State
alias DecorumAI.Core.Value
alias DecorumAI.Core.Work

defmodule DecorumAI.Core.Plan do
  @moduledoc """
  # Working backwards

  `todo` starts from a fact that is wanted and finds the steps that have to happen first. There is no other
  planner: asking for a phone number, looking up a customer, reading out a legal notice and getting a yes are
  all handled as the next thing that is missing.
  """

  @typedoc """
  A step that has to happen next.
  """
  # The model has to get this from the user or work it out.
  @type todo ::
          {:ask, String.t()}
          # This is left out, so continue without it.
          | {:skip, String.t()}
          # Only the application can supply this, perhaps after the user has done something.
          | {:outside, String.t()}
          # Everything this lookup or act needs is known, so it can start.
          | {:start, String.t()}
          # This line can be said now.
          | {:tell, String.t()}
          # This is already running or being said.
          | {:busy, String.t()}
          # This didn't work with the current values, but it may work with others.
          | {:fix, %{fact: String.t(), reason: String.t()}}
          # This can't be done, at least for now. The model says why and doesn't ask for anything else that it
          # needs.
          | {:stuck, %{fact: String.t(), reason: String.t()}}

  @spec todo_stuck?(todo()) :: boolean()
  def todo_stuck?(todo2), do: match?({:stuck, _}, todo2)

  @doc """
  Whether the engine can do this without the user.
  """
  @spec todo_ready?(todo()) :: boolean()
  def todo_ready?(todo2), do: match?({:start, _}, todo2) or match?({:skip, _}, todo2)

  @doc """
  Whether this is something that didn't work with the current values.
  """
  @spec todo_fix?(todo()) :: boolean()
  def todo_fix?(todo2), do: match?({:fix, _}, todo2)

  # Whether this can only continue if a known value changes or if the application supplies something.
  @spec todo_detour?(todo()) :: boolean()
  defp todo_detour?(todo2), do: match?({:fix, _}, todo2) or match?({:outside, _}, todo2)

  # The fact that the model has to ask for, if this is a step for the model.
  @spec todo_asks(todo()) :: String.t() | nil
  defp todo_asks({:ask, fact}), do: fact
  defp todo_asks({:outside, fact}), do: fact
  defp todo_asks({:fix, %{fact: fact}}), do: fact
  defp todo_asks(_todo2), do: nil

  # The fact that is missing, if the engine can't get it by itself.
  @spec todo_lacks(todo()) :: String.t() | nil
  defp todo_lacks({:ask, fact}), do: fact
  defp todo_lacks({:outside, fact}), do: fact
  defp todo_lacks({:fix, %{fact: fact}}), do: fact
  defp todo_lacks({:stuck, %{fact: fact}}), do: fact
  defp todo_lacks(_todo2), do: nil

  @doc """
  Whether the fact is known or, for reference text, may be used.
  """
  @spec fact_holds?(Fact.t(), State.t()) :: boolean()
  def fact_holds?(f, s) do
    case f.how do
      {:know, _} -> State.fact_ready?(f, s.known)
      _ -> State.look(s.known, f.name) != nil
    end
  end

  @doc """
  Removes values that can change without the user wanting something else. A change in one of those is no
  reason to do something again, or to ask for it again.
  """
  @spec lasting(Agent.t(), [Input.t()]) :: [Input.t()]
  def lasting(a, roots) do
    Enum.reject(roots, fn i ->
      if f = Agent.find(a, i.fact), do: Agent.fact_drifts?(f), else: false
    end)
  end

  # Whether this "no" still applies to the current values. A lookup can have another result as soon as any of
  # its inputs has changed. But an act isn't tried again because a lookup or the application now says something
  # else.
  @spec failure_stands?(Failure.t(), Agent.t(), Work.t(), [Known.t()]) :: boolean()
  defp failure_stands?(x, a, w, known) do
    not x.broke and not x.again and
      State.current?(if(w.act, do: lasting(a, x.roots), else: x.inputs), known)
  end

  # The step for a fact that is known but doesn't meet the need. `text` is its value in the language that the
  # user speaks.
  @spec fact_unfit(Fact.t(), Value.t(), String.t()) :: todo()
  defp fact_unfit(f, v, text) do
    if Agent.fact_open?(f) do
      {:fix,
       %{fact: f.name, reason: if(f.secret, do: "that will not do", else: "it cannot be #{text}")}}
    else
      {:stuck,
       %{
         fact: f.name,
         reason:
           if(f.secret,
             do: "it is not what it has to be",
             else:
               if(not Agent.fact_watched?(f),
                 do: "it is #{text}",
                 else:
                   if(v.data == "false",
                     do: "nothing that they have said shows it",
                     else: "they have said so, and it has to wait as long as that is so"
                   )
               )
           )
       }}
    end
  end

  @doc """
  Whether the user has said no to this question. If only a lookup or the application says something else
  now, it's still the same question.
  """
  @spec refused_line?(Agent.t(), Fact.t(), State.t()) :: boolean()
  def refused_line?(a, f, s) do
    Enum.any?(s.declined, fn q ->
      q.fact == f.name and State.current?(lasting(a, q.roots), s.known)
    end)
  end

  @doc """
  Whether the user has already been asked this three times.
  """
  @spec worn_line?(Agent.t(), Fact.t(), State.t()) :: boolean()
  def worn_line?(a, f, s) do
    3 <=
      length(
        Enum.filter(s.asked, fn q ->
          q.fact == f.name and State.current?(lasting(a, q.roots), s.known)
        end)
      )
  end

  # What still has to happen until the user has heard a line and, if it's a question, has said yes to it.
  @spec todo_line(Agent.t(), Fact.t(), State.t()) :: [todo()]
  defp todo_line(a, f, s) do
    cond do
      Enum.any?(s.talk, fn t -> t.line == f.name and t.hearing == :saying end) ->
        [{:busy, f.name}]

      s.question != nil and
          (s.question.fact == f.name and not State.question_outdated?(a, s.question, s.known)) ->
        [{:busy, f.name}]

      Agent.fact_confirms?(f) and refused_line?(a, f, s) ->
        [{:stuck, %{fact: f.name, reason: "they said no"}}]

      Agent.fact_confirms?(f) and worn_line?(a, f, s) ->
        [{:stuck, %{fact: f.name, reason: "we asked three times and got no clear answer"}}]

      true ->
        [{:tell, f.name}]
    end
  end

  @doc """
  Whether this is running. A lookup that was started with values that have changed since doesn't count.
  """
  @spec running?(Fact.t(), State.t()) :: boolean()
  def running?(f, s) do
    Enum.any?(s.runs, fn r ->
      r.fact == f.name and not r.aside and not r.late and
        (Agent.fact_acts?(f) or State.current?(r.inputs, s.known))
    end)
  end

  @doc """
  The number of attempts that count against the limit. If the agent sets `tries`, a "no" counts too, and so
  does a run that hasn't returned yet, because several at once could otherwise get around the limit. Without
  `tries`, only errors and timeouts count, and those of a what-if only count against other what-ifs
  (`aside`).
  """
  @spec attempts(Fact.t(), Work.t(), boolean(), State.t()) :: non_neg_integer()
  def attempts(f, w, aside, s) do
    failed = Enum.filter(s.failures, fn x -> x.fact == f.name and not x.free end)

    if w.tries do
      length(failed) + length(Enum.filter(s.runs, fn r -> r.fact == f.name and not r.late end))
    else
      length(Enum.filter(failed, fn x -> x.broke and (aside or not x.aside) end))
    end
  end

  @spec work_limit_of_tries(Work.t()) :: non_neg_integer()
  def work_limit_of_tries(w), do: w.tries || 3

  # Why a lookup or an act can't start because of earlier failures. Empty if it can.
  @spec blocked(Agent.t(), Fact.t(), Work.t(), State.t()) :: [todo()]
  defp blocked(a, f, w, s) do
    failed = Enum.filter(s.failures, &(&1.fact == f.name))
    counted = Enum.reject(failed, & &1.free)

    cond do
      w.act and Enum.any?(failed, & &1.broke) ->
        [
          {:stuck,
           %{
             fact: f.name,
             reason:
               "something went wrong while it was being done, and nobody can tell whether it was done or not. " <>
                 if(w.unsure == [], do: "Say exactly that. ", else: "They have been told. ") <>
                 "It must not be done again"
           }}
        ]

      not (work_limit_of_tries(w) <= attempts(f, w, false, s)) ->
        case Enum.find(failed, &failure_stands?(&1, a, w, s.known)) do
          nil -> []
          x -> [{:fix, %{fact: f.name, reason: x.reason}}]
        end

      length(counted) < work_limit_of_tries(w) ->
        [{:busy, f.name}]

      true ->
        [
          {:stuck,
           %{
             fact: f.name,
             reason:
               if(x = List.last(counted),
                 do: "#{x.reason}, and",
                 else: "it did not work out, and"
               ) <> " it cannot be tried again in this conversation"
           }}
        ]
    end
  end

  # Why there's nothing to plan for a lookup or an act: it's running, or it can't be done. Empty if there is
  # something to plan.
  @spec settled_work(Agent.t(), Fact.t(), State.t()) :: [todo()]
  defp settled_work(a, f, s) do
    case f.how do
      {:run, w} -> if running?(f, s), do: [{:busy, f.name}], else: blocked(a, f, w, s)
      _ -> []
    end
  end

  # Whether nothing more will come from the user, because they've left or are about to, and everything they
  # said has been noted.
  @spec silenced?(State.t()) :: boolean()
  defp silenced?(s) do
    (s.gone != nil or s.leaving) and not s.unread and is_nil(s.thought) and s.refused == [] and
      s.hints == []
  end

  # Whether the engine continues without this fact. It has to be optional. Then it's skipped if the model
  # never asks for it, if the user has left it out, if nothing more will come from the user, or if they've been
  # asked for it twice.
  @spec skipped?(Fact.t(), State.t()) :: boolean()
  defp skipped?(f, s) do
    Agent.fact_blank(f) != nil and
      (f.unasked or Agent.fact_guessed?(f) or f.name in s.waived or silenced?(s) or
         (not s.unread and f.name not in s.sought and
            2 <= length(Enum.filter(s.begged, &(&1 == f.name)))))
  end

  # The last step for `f`, once everything it needs is known.
  @spec final_step(Agent.t(), Fact.t(), State.t()) :: [todo()]
  defp final_step(a, f, s) do
    if skipped?(f, s) do
      [{:skip, f.name}]
    else
      case f.how do
        how when how in [:ask, :infer] -> [{:ask, f.name}]
        {:pick, _} -> [{:ask, f.name}]
        {:run, _} -> [{:start, f.name}]
        {:say, _} -> todo_line(a, f, s)
        {:confirm, _} -> todo_line(a, f, s)
        {:know, _} -> []
        :given -> [{:outside, f.name}]
        :watch -> [{:stuck, %{fact: f.name, reason: "nothing that they have said shows it"}}]
      end
    end
  end

  # The steps of the first way that is open. If there is none, these are the steps of the first way that isn't
  # stuck, or else of the first one. This way, the user isn't asked to change what they've said while another way
  # works.
  @spec best_way(String.t(), [[todo()]]) :: [todo()]
  defp best_way(name, ways) do
    case Enum.find(ways, fn way ->
           not Enum.any?(way, fn t -> todo_stuck?(t) or todo_detour?(t) end)
         end) do
      nil ->
        case Enum.find(ways, fn way -> not Enum.any?(way, &todo_stuck?/1) end) do
          nil -> List.first(ways) || [{:stuck, %{fact: name, reason: "it can never be done"}}]
          way -> way
        end

      way ->
        way
    end
  end

  @doc """
  The steps from `todo`, each of them once.
  """
  @spec plan(Agent.t(), State.t(), String.t()) :: [todo()]
  def plan(a, s, name) do
    live = State.counting(s.known)
    order = Order.web_order(agent_open_web(a, live, Agent.depth(a), [], [name]))

    if order.left == [] and length(order.names) <= Agent.depth(a) do
      reach = reach_for(a, s, order.names)

      steps_in(
        Enum.reduce(order.names, [], fn x, found ->
          [{x, distinct_steps(steps_for(a, s, live, reach, found, x))} | found]
        end),
        name
      )
    else
      names =
        Order.unseen([], [
          name | Enum.flat_map(a.facts, fn f -> [f.name | Agent.fact_needed(f)] end)
        ])

      reach = reach_for(a, s, names)

      start =
        Enum.map(names, fn x ->
          {x, [{:stuck, %{fact: x, reason: "its needs go round in circles"}}]}
        end)

      steps_in(
        steps_for_all(
          a,
          s,
          live,
          reach,
          names,
          Enum.reduce(a.facts, start, fn _, found ->
            steps_for_all(a, s, live, reach, names, found)
          end)
        ),
        name
      )
    end
  end

  # `Plan.fact_holds?`, if `live` has everything that is known now.
  @spec fact_holds_in?(Fact.t(), [Known.t()]) :: boolean()
  defp fact_holds_in?(f, live) do
    case f.how do
      {:know, _} ->
        Enum.all?(Agent.fact_all_needs(f), fn group ->
          Enum.any?(group, fn way -> Enum.all?(way, &State.need_holds_in?(&1, live)) end)
        end)

      _ ->
        Enum.any?(live, &(&1.fact == f.name))
    end
  end

  # The facts that `todo` looks at next after `name`, and perhaps some more.
  @spec agent_open_needs(Agent.t(), [Known.t()], String.t()) :: [String.t()]
  defp agent_open_needs(a, live, name) do
    case Agent.find(a, name) do
      nil ->
        []

      f ->
        if fact_holds_in?(f, live) do
          []
        else
          Enum.filter(Agent.fact_needed(f), fn n ->
            not Enum.any?(live, &(&1.fact == n)) or is_nil(Agent.find(a, n))
          end)
        end
    end
  end

  # Everything that has to be worked out for `names`. `web` has what was found on the levels above.
  @spec agent_open_web(Agent.t(), [Known.t()], non_neg_integer(), Order.web(), [String.t()]) ::
          Order.web()
  defp agent_open_web(_a, _live, 0, web, _names), do: web

  defp agent_open_web(a, live, fuel, web, names) do
    if names == [] do
      web
    else
      level =
        Enum.map(names, fn name -> %Links{name: name, needs: agent_open_needs(a, live, name)} end)

      web = level ++ web

      agent_open_web(
        a,
        live,
        fuel - 1,
        web,
        Order.unseen(Enum.map(web, & &1.name), Enum.flat_map(level, & &1.needs))
      )
    end
  end

  # `Agent.covers`, if `reach` says which facts each name leads to.
  @spec covers_by?([{String.t(), [String.t()]}], String.t(), Agent.way()) :: boolean()
  defp covers_by?(reach, fact, way), do: Enum.any?(way, &Agent.lists?(reach, &1.fact, fact))

  # `sorted`, if `reach` says which of the facts in `leaning` each name leads to.
  @spec sorted_by(Agent.t(), Fact.t(), State.t(), [{String.t(), [String.t()]}], [Agent.way()]) ::
          [Agent.way()]
  defp sorted_by(a, f, s, reach, group) do
    if length(group) < 2 do
      group
    else
      ways =
        Agent.fact_all_needs(f)
        |> Enum.flat_map(fn group2 -> group2 end)
        |> Enum.reject(fn way -> Enum.any?(way, &Agent.confirm?(a, &1.fact)) end)

      case Enum.find(s.leaning, fn fact ->
             Enum.any?(group, &covers_by?(reach, fact, &1)) and
               length(Enum.filter(ways, &covers_by?(reach, fact, &1))) == 1
           end) do
        nil ->
          group

        fact ->
          Enum.filter(group, &covers_by?(reach, fact, &1)) ++
            Enum.reject(group, &covers_by?(reach, fact, &1))
      end
    end
  end

  # The steps that were found for `name`.
  @spec steps_in([{String.t(), [todo()]}], String.t()) :: [todo()]
  defp steps_in(found, name) do
    if x = Enum.find(found, &(elem(&1, 0) == name)), do: elem(x, 1), else: []
  end

  # `todo` for a single name, if `found` has the steps for everything it needs.
  @spec steps_for(
          Agent.t(),
          State.t(),
          [Known.t()],
          [{String.t(), [String.t()]}],
          [{String.t(), [todo()]}],
          String.t()
        ) :: [todo()]
  defp steps_for(a, s, live, reach, found, name) do
    case Agent.find(a, name) do
      nil ->
        [{:stuck, %{fact: name, reason: "there is no such fact"}}]

      f ->
        if fact_holds_in?(f, live) do
          []
        else
          stop = settled_work(a, f, s)

          if stop == [] do
            first =
              Enum.flat_map(Agent.fact_all_needs(f), fn group ->
                if Enum.any?(group, fn way -> Enum.all?(way, &State.need_holds_in?(&1, live)) end) do
                  []
                else
                  best_way(
                    name,
                    Enum.map(sorted_by(a, f, s, reach, group), fn way ->
                      Enum.flat_map(way, fn n ->
                        if State.need_holds_in?(n, live) do
                          []
                        else
                          found2 = Enum.find(live, &(&1.fact == n.fact))
                          value = Agent.find(a, n.fact)

                          case {found2, value} do
                            {k, g} when not is_nil(k) and not is_nil(g) ->
                              [
                                fact_unfit(
                                  g,
                                  k.value,
                                  Agent.value_text_in(k.value, State.agent_spoken(a, s.known))
                                )
                              ]

                            {_, _} ->
                              steps_in(found, n.fact)
                          end
                        end
                      end)
                    end)
                  )
                end
              end)

            if first == [], do: final_step(a, f, s), else: first
          else
            stop
          end
        end
    end
  end

  # Each step once.
  @spec distinct_steps([todo()]) :: [todo()]
  defp distinct_steps(steps) do
    Enum.reduce(steps, [], fn t, all ->
      if Enum.any?(all, &(&1 == t)), do: all, else: all ++ [t]
    end)
  end

  # The steps for each of `names`, given the ones that were found before.
  @spec steps_for_all(
          Agent.t(),
          State.t(),
          [Known.t()],
          [{String.t(), [String.t()]}],
          [String.t()],
          [{String.t(), [todo()]}]
        ) :: [{String.t(), [todo()]}]
  defp steps_for_all(a, s, live, reach, names, found) do
    Enum.map(names, fn name ->
      {name, distinct_steps(steps_for(a, s, live, reach, found, name))}
    end)
  end

  # Which of the facts in `leaning` everything leads to, if there's more than one way to any of `names`. Otherwise
  # nobody asks.
  @spec reach_for(Agent.t(), State.t(), [String.t()]) :: [{String.t(), [String.t()]}]
  defp reach_for(a, s, names) do
    cond do
      s.leaning == [] ->
        []

      Enum.any?(names, fn name ->
        Enum.any?(if(f = Agent.find(a, name), do: f.needs, else: []), &(1 < length(&1)))
      end) ->
        Agent.reach(a, s.leaning)

      true ->
        []
    end
  end

  @doc """
  Everything that is missing for the user's requests, except for a yes. Only the user can give that,
  whatever the application supplies.
  """
  @spec lacking(Agent.t(), State.t()) :: [String.t()]
  def lacking(a, s) do
    s.wants
    |> Enum.flat_map(fn w ->
      plan(a, s, w) |> Enum.map(&todo_lacks/1) |> Enum.reject(&is_nil/1)
    end)
    |> Enum.reject(&Agent.confirm?(a, &1))
  end

  @doc """
  The facts that were missing before the application supplied something and are no longer missing.
  """
  @spec arrived(Agent.t(), State.t()) :: [String.t()]
  def arrived(a, s) do
    left = lacking(a, s)
    Enum.reject(s.lacked, &(&1 in left))
  end

  @doc """
  The steps for the current request. This is the latest one that isn't stuck.
  """
  @spec focus(Agent.t(), State.t()) :: [todo()]
  def focus(a, s) do
    Enum.find_value(s.wants, fn w ->
      way = plan(a, s, w)
      if Enum.any?(way, &todo_stuck?/1), do: nil, else: way
    end) || []
  end

  @doc """
  The facts that the model should get from the user.
  """
  @spec missing(Agent.t(), State.t()) :: [String.t()]
  def missing(a, s), do: focus(a, s) |> Enum.map(&todo_asks/1) |> Enum.reject(&is_nil/1)

  @doc """
  Whether one of the user's requests is waiting for this.
  """
  @spec awaited?(Agent.t(), State.t(), String.t()) :: boolean()
  def awaited?(a, s, fact) do
    Enum.any?(s.wants, fn w -> Enum.any?(plan(a, s, w), &(&1 == {:busy, fact})) end)
  end

  @doc """
  The questions that keep this request from going ahead, because the user has said no or was asked three
  times without a clear answer. This doesn't wait until everything else is known, because some of it may be out
  of date by now.
  """
  @spec refused(Agent.t(), State.t(), String.t()) :: [String.t()]
  def refused(a, s, want) do
    own =
      if(f = Agent.find(a, want), do: Agent.fact_needed(f), else: [])
      |> Enum.map(&Agent.find(a, &1))
      |> Enum.reject(&is_nil/1)

    ((own |> Enum.filter(&Agent.fact_confirms?(&1)) |> Enum.flat_map(&todo_line(a, &1, s))) ++
       plan(a, s, want))
    |> Enum.map(fn
      {:stuck, %{fact: fact}} -> if Agent.confirm?(a, fact), do: fact
      _t -> nil
    end)
    |> Enum.reject(&is_nil/1)
  end
end
