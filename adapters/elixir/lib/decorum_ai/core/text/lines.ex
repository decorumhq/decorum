# Generated from core/ by `lake exe render`. Don't edit it.

alias DecorumAI.Core.Text
alias DecorumAI.Core.TextGrowing
alias DecorumAI.Core.TextSlots
alias DecorumAI.Prelude

defmodule DecorumAI.Core.TextSlots do
  @moduledoc """
  A line that is being divided.
  """

  defstruct done: %TextGrowing{}, tail: %TextGrowing{}, is_open: false

  @type t :: %__MODULE__{
          # What ends with the name of a value, without the brace behind it.
          done: TextGrowing.t(),
          # What comes after that.
          tail: TextGrowing.t(),
          # Whether `tail` has an open brace.
          is_open: boolean()
        }
end

defmodule DecorumAI.Core.Text.Lines do
  @moduledoc """
  # Taking texts apart

  Lines with values in them, names, lists for a reader, and the one-word answers of a model.
  """

  @typedoc """
  A part of a line such as `Move {visit}?`.
  """
  @type slot ::
          {:words, String.t()}
          | {:value, String.t()}

  @spec slots_add(TextSlots.t(), String.t()) :: TextSlots.t()
  defp slots_add(s, piece) do
    if s.is_open and piece == "}" do
      %TextSlots{done: Text.Growing.add(s.done, Text.Growing.text(s.tail))}
    else
      %{s | tail: Text.Growing.add(s.tail, piece), is_open: s.is_open or piece == "{"}
    end
  end

  @spec words_in(String.t()) :: [slot()]
  defp words_in(text), do: if(text == "", do: [], else: [{:words, text}])

  @doc """
  Splits a line like `Move {visit}?` into words and the names of values. Braces that don't belong to a pair are words.
  """
  @spec slots(String.t()) :: [slot()]
  def slots(line) do
    s =
      Enum.reduce(Prelude.pieces(line, "{}"), %TextSlots{}, fn piece, s -> slots_add(s, piece) end)

    Enum.flat_map(Text.Growing.pieces(s.done), fn part ->
      name = List.last(String.split(part, "{")) || ""

      words_in(Prelude.take(max(max(Prelude.size(part) - Prelude.size(name), 0) - 1, 0), part)) ++
        [{:value, Text.Tables.strip(name)}]
    end) ++ words_in(Text.Growing.text(s.tail))
  end

  @doc """
  Whether a text can be the name of a fact: letters, digits and `_`, without a digit at the start.
  """
  @spec name?(String.t()) :: boolean()
  def name?(text) do
    all = Text.Tables.codes(text)

    (c = List.first(all)) != nil and (c == 95 or Text.Tables.letter?(c)) and
      Enum.all?(all, fn c -> c == 95 or Text.Tables.spelled?(c) end)
  end

  @doc """
  A list for people to choose from: `"a"`, `"a" or "b"`, `"a", "b", or "c"`.
  """
  @spec either([String.t()]) :: String.t()
  def either(texts) do
    case Enum.reverse(texts) do
      [] -> ""
      [one] -> one
      [b, a] -> "#{a} or #{b}"
      [last | before] -> (before |> Enum.reverse() |> Enum.join(", ")) <> ", or #{last}"
    end
  end

  @doc """
  A text the way evals compare it: on one line, without extra spaces, and in small letters.
  """
  @spec loose(String.t()) :: String.t()
  def loose(text), do: Text.Tables.lower(Text.Tables.one_line(text))

  @doc """
  The text with every run of spaces and line breaks as one space, also at both ends.
  """
  @spec spaced_once(String.t()) :: String.t()
  def spaced_once(text) do
    all = Text.Tables.codes(text)
    side = fn c -> if c != nil and Text.Tables.blank?(c), do: " ", else: "" end
    inner = Text.Tables.one_line(text)

    if inner == "" do
      side.(List.first(all))
    else
      "#{side.(List.first(all))}#{inner}#{side.(List.last(all))}"
    end
  end

  # What a model has written behind its thoughts, if it starts with them.
  @spec without_thoughts(String.t()) :: String.t()
  defp without_thoughts(text) do
    case String.split(text, "<think>") do
      [before, _ | _] ->
        rest = Prelude.drop(Prelude.size(before) + 7, text)

        case String.split(rest, "</think>") do
          [thoughts, _ | _] ->
            if Text.Tables.strip(before) == "" do
              Prelude.drop(Prelude.size(thoughts) + 8, rest)
            else
              text
            end

          _ ->
            text
        end

      _ ->
        text
    end
  end

  @doc """
  The letters from a to z in an answer that should be one word, such as "yes" for `**Yes.**`.
  """
  @spec one_word(String.t()) :: String.t()
  def one_word(text) do
    String.codepoints(Text.Tables.lower(Text.Tables.strip(without_thoughts(text))))
    |> Enum.filter(fn c -> 97 <= Prelude.code(c) and Prelude.code(c) <= 122 end)
    |> Enum.join()
  end
end
