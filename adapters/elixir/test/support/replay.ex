defmodule DecorumAI.Conformance.Replay do
  @moduledoc """
  Replays what Lean has recorded, and stops at the first difference. conformance/README.steps.md describes the lines.

      MIX_ENV=test mix compile
      lake exe traces 7 400 80 | elixir -pa _build/test/lib/decorum_ai/ebin -e DecorumAI.Conformance.Replay.main
  """

  alias DecorumAI.Conformance.Calls
  alias DecorumAI.Core.{Agent, Check, Plan, State, Step, Wire}
  alias DecorumAI.Place

  defmodule Different do
    defexception [:message]
  end

  @type tally :: %{steps: integer(), calls: integer(), reads: integer()}

  def main do
    # `IO.stream/2` would take a minute for a hundred megabytes.
    case replay(File.stream!("/dev/stdin")) do
      {:ok, %{steps: 0, calls: 0, reads: 0}} ->
        stop("the input is empty")

      {:ok, done} ->
        IO.puts(
          "#{done.steps} steps, #{done.calls} calls and #{done.reads} readings, all the same"
        )

      {:error, why} ->
        stop(why)
    end
  end

  defp stop(why) do
    IO.puts(:stderr, why)
    System.halt(1)
  end

  @doc """
  `lines` may only be split at line feeds. Each conversation starts with an agent, so they don't need each other, and several are replayed at
  the same time.
  """
  @spec replay(Enumerable.t()) :: {:ok, tally()} | {:error, String.t()}
  def replay(lines) do
    lines
    |> Stream.with_index(1)
    |> Stream.chunk_while([], &gather/2, &{:cont, Enum.reverse(&1), []})
    |> Task.async_stream(&conversation/1, timeout: :infinity)
    |> Enum.reduce_while({:ok, %{steps: 0, calls: 0, reads: 0}}, fn
      {:ok, {:ok, done}}, {:ok, all} ->
        {:cont, {:ok, Map.merge(all, done, fn _, a, b -> a + b end)}}

      {:ok, error}, _ ->
        {:halt, error}
    end)
  end

  defp gather({line, _} = numbered, lines) do
    if line =~ ~s("kind":"agent"),
      do: {:cont, Enum.reverse(lines), [numbered]},
      else: {:cont, [numbered | lines]}
  end

  defp conversation(lines) do
    start = {%{steps: 0, calls: 0, reads: 0}, nil, %State{}}

    lines
    |> Enum.reduce_while({:ok, start}, fn {line, number}, {:ok, now} ->
      if String.trim(line) == "", do: {:cont, {:ok, now}}, else: line(line, number, now)
    end)
    |> case do
      {:ok, {done, _, _}} -> {:ok, done}
      error -> error
    end
  end

  defp line(line, number, now) do
    {:cont, {:ok, line |> parse() |> check(now)}}
  rescue
    error in Different -> stopped(line, number, error.message)
    error -> stopped(line, number, Exception.format(:error, error, __STACKTRACE__))
  end

  defp stopped(line, number, why),
    do: {:halt, {:error, "line #{number}: #{why}\nin #{String.slice(line, 0, 3000)}"}}

  defp check(%{"kind" => "call", "name" => name} = entry, {done, agent, state}) do
    same(entry, "value", read(entry["args"], name, &Calls.call(name, &1)))
    {count(done, :calls), agent, state}
  end

  defp check(%{"kind" => "read", "type" => name} = entry, {done, agent, state}) do
    case Place.read(value(entry["json"]), name, &Calls.again(name, &1)) do
      {:ok, value} when not is_map_key(entry, "error") -> same(entry, "value", value)
      {:ok, _} -> raise Different, "there's no error\n    Lean:   #{entry["error"]}"
      {:error, why} -> if why != entry["error"], do: different("the error", entry["error"], why)
    end

    {count(done, :reads), agent, state}
  end

  defp check(%{"kind" => "broken"} = entry, {done, agent, state}) do
    if match?({:ok, _}, Place.parse(entry["json"])),
      do: raise(Different, "this isn't JSON, but it was read")

    {count(done, :reads), agent, state}
  end

  defp check(%{"kind" => "agent"} = entry, {done, _, _}) do
    agent = read(entry["agent"], "agent", &Wire.read_agent/1)
    same(entry, "problems", Check.agent_all_problems(agent))
    {done, agent, %State{}}
  end

  defp check(%{"kind" => "resume"} = entry, {done, _, state}),
    do: {done, read(entry["agent"], "agent", &Wire.read_agent/1), state}

  defp check(%{"kind" => "step"} = entry, {done, %Agent{} = agent, state}) do
    event = read(entry["event"], "event", &Wire.read_event/1)
    state = Step.step(agent, read(entry["now"], "now", &Place.natural/1), event, state)
    same(entry, "state", Wire.write_state(state))
    same(entry, "missing", Plan.missing(agent, state))
    same(entry, "pending", Step.pending?(agent, state))
    # Reading a state and writing it again changes nothing.
    same(entry, "state", Wire.write_state(read(entry["state"], "state", &Wire.read_state/1)))
    {count(done, :steps), agent, state}
  end

  defp check(entry, _now), do: raise(Different, "the kind #{entry["kind"]} is unknown")

  defp count(done, what), do: Map.update!(done, what, &(&1 + 1))

  defp value(text) do
    case Place.parse(text) do
      {:ok, value} -> value
      {:error, why} -> raise Different, why
    end
  end

  # The fields of one line. What's in them stays as it is.
  defp parse(line) do
    {:object, fields} = value(line)
    Map.new(fields)
  end

  defp read(value, name, read) do
    case Place.read(value, name, read) do
      {:ok, value} -> value
      {:error, why} -> raise Different, why
    end
  end

  # Goes through a text, so that only real JSON is the same.
  defp same(entry, name, ours), do: compare(entry[name], value(JSON.encode!(ours)), name)

  defp compare({:object, lean}, {:object, ours}, at) do
    {lean, ours} = {Map.new(lean), Map.new(ours)}
    if Map.keys(lean) != Map.keys(ours), do: different(at, Map.keys(lean), Map.keys(ours))
    for {name, value} <- lean, do: compare(value, ours[name], "#{at}.#{name}")
  end

  defp compare(lean, ours, at)
       when is_list(lean) and is_list(ours) and length(lean) == length(ours) do
    for {{one, other}, index} <- Enum.with_index(Enum.zip(lean, ours)),
        do: compare(one, other, "#{at}[#{index}]")
  end

  defp compare(same, same, _at), do: :ok
  defp compare(lean, ours, at), do: different(at, lean, ours)

  defp different(at, lean, ours),
    do: raise(Different, "#{at}\n    Lean:   #{inspect(lean)}\n    Elixir: #{inspect(ours)}")
end
