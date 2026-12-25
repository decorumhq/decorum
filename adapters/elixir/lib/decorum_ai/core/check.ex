# Generated from core/ by `lake exe render`. Don't edit it.

alias DecorumAI.Core.Agent
alias DecorumAI.Core.Fact
alias DecorumAI.Core.Order
alias DecorumAI.Core.State
alias DecorumAI.Core.Tongue
alias DecorumAI.Core.Work

defmodule DecorumAI.Core.Check do
  @moduledoc """
  # Checking a configuration

  An agent is data, so mistakes in it can be found before anyone talks to it. `Check.agent_problems` lists all of them, in
  words for the developer. An agent with problems isn't started.
  """

  # The facts that need themselves, directly or through others, and the ones that need such a fact.
  @spec agent_circles(Agent.t()) :: [String.t()]
  defp agent_circles(a) do
    left = Order.web_order(Agent.web(a)).left

    a.facts
    |> Enum.map(& &1.name)
    |> Enum.filter(fn name -> Enum.any?(left, &(&1.name == name)) end)
  end

  @spec most_in_row() :: non_neg_integer()
  defp most_in_row(), do: 100

  # For each fact, how many there are in the longest row that ends with it. Facts that need themselves are left
  # out.
  @spec agent_rows(Agent.t()) :: [{String.t(), non_neg_integer()}]
  defp agent_rows(a) do
    Enum.reduce(Order.web_order(Agent.web(a)).names, [], fn name, found ->
      [
        {name,
         1 +
           Enum.reduce(Agent.needed_by(a, name), 0, fn n, most ->
             max(most, if(x = Enum.find(found, &(elem(&1, 0) == n)), do: elem(x, 1), else: 0))
           end)}
        | found
      ]
    end)
  end

  # The check can't call itself for each fact either, so this goes through them in order.
  @spec row_problems(Agent.t()) :: [String.t()]
  defp row_problems(a) do
    case Enum.reduce(agent_rows(a), {"", 0}, fn x, most ->
           if elem(most, 1) < elem(x, 1), do: x, else: most
         end) do
      {name, row} ->
        if row <= most_in_row() do
          []
        else
          [
            "#{name} is the last of #{row} facts in a row that each need the one before. At most #{most_in_row()}" <>
              " in a row are possible"
          ]
        end
    end
  end

  # The highest trust level that this fact can ever have.
  @spec fact_best(Fact.t()) :: Agent.trust()
  defp fact_best(f) do
    case f.how do
      how when how in [:infer, :watch] -> :assumed
      :ask -> :heard
      {:pick, _} -> :heard
      _ -> :verified
    end
  end

  @spec need_problems(Agent.t(), Fact.t()) :: [String.t()]
  defp need_problems(a, f) do
    Enum.flat_map(Agent.fact_all_needs(f), fn group ->
      cond do
        group == [] ->
          ["#{f.name} has an either without alternatives"]

        Enum.any?(group, &(&1 == [])) ->
          ["#{f.name} has an either with an empty alternative"]

        true ->
          Enum.flat_map(group, fn way ->
            way
            |> Enum.map(fn n ->
              case Agent.find(a, n.fact) do
                nil ->
                  "#{f.name} needs #{n.fact}, which doesn't exist"

                g ->
                  case g.how do
                    {:know, _} ->
                      "#{f.name} needs #{n.fact}, but reference text can't be in needs"

                    _ ->
                      if Agent.trust_covers?(fact_best(g), n.trust) do
                        nil
                      else
                        "#{f.name} needs #{n.fact} to have a higher trust level than it can ever have"
                      end
                  end
              end
            end)
            |> Enum.reject(&is_nil/1)
          end)
      end
    end)
  end

  # A hint for a line that should mention `fact` but can't rely on it, because it's only in some of the
  # alternatives of an `either`.
  @spec either_hint(Agent.t(), Fact.t(), String.t()) :: String.t()
  defp either_hint(a, f, fact) do
    groups =
      Enum.filter(Agent.fact_all_needs(f), fn group ->
        1 < length(group) and Enum.any?(group, fn way -> Enum.any?(way, &(&1.fact == fact)) end)
      end)

    cond do
      groups == [] ->
        ""

      Enum.any?(groups, fn group ->
        Enum.any?(group, fn way -> Enum.any?(way, &Agent.secret?(a, &1.fact)) end)
      end) ->
        ". The either that it's in contains a secret, so its name can't be used in a line. Put the either behind a lookup that isn't secret, and use that lookup instead"

      true ->
        ". It's in an either, so use the name of the either instead"
    end
  end

  # Checks a line. It may only use values that are certain to be known when it's said, and no secrets.
  @spec line_problems(Agent.t(), Fact.t(), String.t(), Agent.line(), [String.t()]) :: [String.t()]
  defp line_problems(a, f, what, line, more) do
    Enum.flat_map(line, fn
      {:words, _} ->
        []

      {:value, facts} ->
        sure =
          Enum.any?(facts, &(&1 in more)) or
            Enum.any?(Agent.fact_all_needs(f), fn group ->
              group != [] and Enum.all?(group, fn way -> Enum.any?(way, &(&1.fact in facts)) end)
            end)

        label = "{" <> Enum.join(facts, " or ") <> "}"

        why =
          if Enum.any?(facts, &(&1 in Agent.fact_needed(f))) do
            ", which isn't always known" <>
              Enum.reduce(facts, "", fn x, hint ->
                if hint == "", do: either_hint(a, f, x), else: hint
              end)
          else
            ", which isn't in its needs"
          end

        if(sure, do: [], else: ["the #{what} of #{f.name} uses #{label}#{why}"]) ++
          (facts
           |> Enum.map(fn fact ->
             case Agent.find(a, fact) do
               nil ->
                 if sure, do: "the #{what} of #{f.name} says {#{fact}}, which doesn't exist"

               g ->
                 cond do
                   g.secret ->
                     "the #{what} of #{f.name} says {#{fact}}, which is secret"

                   g.optional == "" ->
                     "the #{what} of #{f.name} says {#{fact}" <>
                       ~s(}, which the user can leave out. Set the text to say in that case: optional: "no #{fact}")

                   true ->
                     nil
                 end
             end
           end)
           |> Enum.reject(&is_nil/1))
    end)
  end

  # Checks that a question mentions what the yes covers: every value that the user said or picked, or that the
  # model worked out, unless it's secret.
  @spec consent_problems(Agent.t(), Fact.t(), Agent.line()) :: [String.t()]
  defp consent_problems(a, f, line) do
    Agent.fact_needed(f)
    |> Enum.map(fn fact ->
      case Agent.find(a, fact) do
        nil ->
          nil

        g ->
          if not Agent.fact_open?(g) or g.secret or fact in State.line_facts(line) do
            nil
          else
            "#{f.name} asks for a yes without mentioning {#{fact}}#{either_hint(a, f, fact)}"
          end
      end
    end)
    |> Enum.reject(&is_nil/1)
  end

  # Checks that the yes covers everything that the act uses.
  @spec cover_problems(Agent.t(), Fact.t()) :: [String.t()]
  defp cover_problems(a, f) do
    Enum.flat_map(
      Agent.fact_needed(f) |> Enum.map(&Agent.find(a, &1)) |> Enum.reject(&is_nil/1),
      fn c ->
        if Agent.fact_confirms?(c) do
          for fact <- Agent.fact_needed(f),
              not (fact == c.name or fact in Agent.fact_needed(c)) do
            "#{f.name} needs #{fact}, but #{c.name} doesn't, so a yes wouldn't cover it"
          end
        else
          []
        end
      end
    )
  end

  @spec work_problems(Agent.t(), Fact.t(), Work.t()) :: [String.t()]
  defp work_problems(a, f, w) do
    line_problems(a, f, "wait line", w.wait, []) ++
      line_problems(a, f, "done line", w.done, [f.name]) ++
      line_problems(a, f, "unsure line", w.unsure, []) ++
      if(w.tries == 0, do: ["tries of #{f.name} must be at least 1"], else: []) ++
      if(w.limit == 0, do: ["limit of #{f.name} must be more than 0"], else: []) ++
      if(w.act or (w.done == [] and w.unsure == []),
        do: [],
        else: ["#{f.name} is a lookup, so it can't have a done or unsure line"]
      ) ++
      cover_problems(a, f) ++
      for x <- w.changes || [], is_nil(Agent.find(a, x)) do
        "#{f.name} changes #{x}, which doesn't exist"
      end
  end

  @spec empty_line(Fact.t(), Agent.line()) :: [String.t()]
  defp empty_line(f, line), do: if(line == [], do: ["the line of #{f.name} is empty"], else: [])

  @spec how_problems(Agent.t(), Fact.t()) :: [String.t()]
  defp how_problems(a, f) do
    case f.how do
      {:run, w} ->
        work_problems(a, f, w)

      {:say, line} ->
        line_problems(a, f, "line", line, []) ++ empty_line(f, line)

      {:confirm, %{line: line}} ->
        line_problems(a, f, "confirm line", line, []) ++
          empty_line(f, line) ++ consent_problems(a, f, line)

      {:pick, list} ->
        case Agent.find(a, list) do
          nil ->
            []

          g ->
            value =
              case g.how do
                {:run, _} -> []
                :given -> []
                _ -> ["#{f.name} picks from #{list}, which isn't a lookup or a given"]
              end

            if(g.secret, do: ["#{f.name} picks from #{list}, which is secret"], else: []) ++ value
        end

      :given ->
        if f.needs == [], do: [], else: ["#{f.name} is a given, so it can't have needs"]

      :watch ->
        if f.needs == [], do: [], else: ["#{f.name} is a watch, so it can't have needs"]

      _ ->
        []
    end
  end

  @spec option_problems(Fact.t()) :: [String.t()]
  defp option_problems(f) do
    if(f.optional != nil and is_nil(Agent.fact_blank(f)),
      do: ["#{f.name} can't be optional. Only an ask or an infer can"],
      else: []
    ) ++
      if f.unasked and is_nil(f.optional),
        do: ["#{f.name} is unasked, so it also has to be optional"],
        else: []
  end

  @spec twice([String.t()]) :: [String.t()]
  defp twice(names) do
    Enum.filter(names, fn n -> 1 < length(Enum.filter(names, &(&1 == n))) end)
  end

  @spec agent_problems(Agent.t()) :: [String.t()]
  def agent_problems(a) do
    names = Enum.map(a.facts, & &1.name)

    Enum.map(twice(names), fn n -> "#{n} is defined more than once" end) ++
      for(n <- a.can ++ a.always, n not in names, do: "#{n} doesn't exist") ++
      if(twice(names) == [],
        do: Enum.map(agent_circles(a), fn n -> "#{n} needs itself" end) ++ row_problems(a),
        else: []
      ) ++
      Enum.flat_map(a.facts, &need_problems(a, &1)) ++
      Enum.flat_map(a.facts, &how_problems(a, &1)) ++
      Enum.flat_map(a.facts, &option_problems/1) ++
      if a.pace.limit == 0, do: ["pace.limit must be more than 0"], else: []
  end

  # The problems in one of the agent's other languages that it doesn't have in its first language.
  @spec tongue_problems(Agent.t(), Tongue.t()) :: [String.t()]
  defp tongue_problems(a, t) do
    for(w <- t.lines, is_nil(Agent.find(a, w.fact)), do: "#{w.fact} doesn't exist") ++
      Enum.reject(agent_problems(Agent.in_tongue(a, t)), &(&1 in agent_problems(a)))
  end

  @spec language_problems(Agent.t()) :: [String.t()]
  defp language_problems(a) do
    case a.language do
      nil ->
        if a.tongues == [] do
          []
        else
          ["the agent has several languages, but no fact says which one the user speaks"]
        end

      l ->
        case Agent.find(a, l) do
          nil ->
            ["#{l} doesn't exist"]

          f ->
            if f.secret do
              ["#{l} says which language the user speaks, so it can't be secret"]
            else
              []
            end
        end
    end
  end

  @doc """
  All problems of the agent, in all of its languages.
  """
  @spec agent_all_problems(Agent.t()) :: [String.t()]
  def agent_all_problems(a) do
    agent_problems(a) ++
      language_problems(a) ++
      for(t <- a.tongues, p <- tongue_problems(a, t), do: "#{t.language}: #{p}")
  end
end
