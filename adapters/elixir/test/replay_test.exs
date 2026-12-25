defmodule DecorumAI.ReplayTest do
  use ExUnit.Case, async: true

  alias DecorumAI.Conformance.Replay
  alias DecorumAI.Place

  @recordings Path.expand("../../../conformance", __DIR__)

  defp stored(name), do: @recordings |> Path.join(name) |> File.read!() |> :zlib.gunzip()

  defp replay(text), do: text |> String.split("\n") |> Replay.replay()

  test "the basic operations, and reading JSON" do
    assert {:ok, done} = replay(stored("operations.jsonl.gz"))
    assert done.calls > 5000 and done.reads > 5000
  end

  test "the stored traces" do
    assert {:ok, done} = replay(stored("traces.jsonl.gz"))
    assert done.steps > 1000
  end

  test "texts, JSON, days, languages and kinds of values" do
    assert {:ok, done} = replay(stored("texts.jsonl.gz"))
    assert done.calls > 5000
  end

  test "a long run of spaces in the middle of a text doesn't slow down trim" do
    text = "a" <> String.duplicate(" ", 200_000) <> "a"
    {time, result} = :timer.tc(fn -> DecorumAI.Prelude.trim(" " <> text <> "\r\n") end)
    assert result == text
    assert time < 1_000_000
  end

  test "what isn't JSON" do
    for text <- ["NaN", "[1, -Infinity]", "1e400", "", "[1] 2", "[1]\u00a0"] do
      assert {:error, _} = Place.parse(text)
    end

    assert {:ok, [1, 1000, 0.001, {:object, [{"a", 2}]}]} =
             Place.parse(~s([1.0, 1e3, 1E-3, {"a": 1, "a": 2}] ))
  end

  # No type of the core has a pair, and the recordings only have a few numbers that aren't whole.
  test "pairs, and numbers as texts" do
    pair = Place.pair(&Place.text/1, &Place.natural/1)
    assert Place.read(["a", 1], "x", pair) == {:ok, {"a", 1}}

    assert Place.read(["a", "b"], "x", pair) ==
             {:error, "x[1]: expected a whole number from 0 to 9007199254740991"}

    for value <- [["a"], ["a", 1, 2], "a"],
        do: assert(Place.read(value, "x", pair) == {:error, "x: expected a list with two items"})

    assert Enum.map(["12", "-0.5", "1e3", "1e+21"], &Place.number/1) == [12, -0.5, 1000, 10 ** 21]
    assert Enum.map([12, -0.5], &Place.digits/1) == ["12", "-0.5"]
  end

  # If the replay didn't notice differences, the tests above would be worth nothing.
  for {name, right, wrong, where} <- [
        {"traces", ~s("pending":false), ~s("pending":true), "pending"},
        {"traces", ~s("missing":[]), ~s("missing":["day"]), "missing"},
        {"traces", ~s("problems":[]), ~s("problems":["a problem"]), "problems"},
        {"traces", ~s("over":false), ~s("over":true), "state.over"},
        {"operations", ~s("value":true), ~s("value":false), "value"},
        {"operations", ~s(is missing"), ~s(is there"), "the error"}
      ] do
    test "#{wrong} in the #{name} is noticed" do
      text = stored("#{unquote(name)}.jsonl.gz")
      assert text =~ unquote(right)

      assert {:error, why} =
               replay(String.replace(text, unquote(right), unquote(wrong), global: false))

      assert why =~ unquote(where)
    end
  end
end
