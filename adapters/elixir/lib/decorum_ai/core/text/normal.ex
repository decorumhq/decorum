# Generated from core/ by `lake exe render`. Don't edit it.

alias DecorumAI.Core.Text
alias DecorumAI.Core.TextGrowing
alias DecorumAI.Core.TextMark
alias DecorumAI.Core.TextNormal
alias DecorumAI.Prelude

defmodule DecorumAI.Core.TextMark do
  @moduledoc """
  A mark, such as an accent, and its place among the marks of a character.
  """

  @enforce_keys [:code, :order]
  defstruct [:code, :order]

  @type t :: %__MODULE__{code: non_neg_integer(), order: non_neg_integer()}
end

defmodule DecorumAI.Core.TextNormal do
  @moduledoc """
  A text that is being normalized. The last character is still open, because more marks can follow.
  """

  defstruct done: %TextGrowing{}, base: nil, marks: []

  @type t :: %__MODULE__{
          done: TextGrowing.t(),
          base: non_neg_integer() | nil,
          # In their canonical order.
          marks: [TextMark.t()]
        }
end

defmodule DecorumAI.Core.Text.Normal do
  @moduledoc """
  # One way to write each character (NFKC)

  The same text can be written in several ways: `é` as one code point or as two, digits in full width, ligatures. Before texts are compared,
  they're brought into one form.
  """

  # The parts of a code point. Those of Korean syllables are computed.
  @spec parts_of(non_neg_integer()) :: [non_neg_integer()]
  defp parts_of(c) do
    if 44032 <= c and c <= 55203 do
      i = max(c - 44032, 0)
      start = [4352 + div(i, 588), 4449 + div(rem(i, 588), 28)]
      if rem(i, 28) == 0, do: start, else: start ++ [4519 + rem(i, 28)]
    else
      value = Text.Tables.mapping_get(Text.Tables.decomposed(), c)

      case value do
        [] -> [c]
        _ -> value
      end
    end
  end

  # Finds `b` in a list of pairs, and returns what stands behind it.
  @spec behind(non_neg_integer(), [non_neg_integer()]) :: non_neg_integer() | nil
  defp behind(b, pairs) do
    elem(
      Enum.reduce(pairs, {nil, nil}, fn x, found ->
        case found do
          {result, nil} -> {result, x}
          {result, second} when not is_nil(second) -> {if(second == b, do: x, else: result), nil}
        end
      end),
      0
    )
  end

  # The code point that two of them combine to.
  @spec combined(non_neg_integer(), non_neg_integer()) :: non_neg_integer() | nil
  defp combined(a, b) do
    cond do
      4352 <= a and a <= 4370 and 4449 <= b and b <= 4469 ->
        44032 + (max(a - 4352, 0) * 21 + max(b - 4449, 0)) * 28

      44032 <= a and a <= 55203 and rem(max(a - 44032, 0), 28) == 0 and 4520 <= b and b <= 4546 ->
        a + max(b - 4519, 0)

      true ->
        behind(b, Text.Tables.mapping_get(Text.Tables.paired(), a))
    end
  end

  # Combines the base with those marks for which there's a code point. A mark behind another one of the same order stays as it is.
  @spec combine(TextNormal.t()) :: TextNormal.t()
  defp combine(n) do
    Enum.reduce(n.marks, %{n | marks: []}, fn mark, n2 ->
      case if Enum.any?(n2.marks, &(&1.order == mark.order)),
             do: nil,
             else: if(n2.base, do: combined(n2.base, mark.code)) do
        nil -> %{n2 | marks: n2.marks ++ [mark]}
        b -> %{n2 | base: b}
      end
    end)
  end

  # The text so far, with the open character.
  @spec closed(TextNormal.t()) :: TextGrowing.t()
  defp closed(n) do
    n = combine(n)

    Text.Growing.add(
      n.done,
      Enum.map_join(List.wrap(n.base) ++ Enum.map(n.marks, & &1.code), "", &Prelude.of_code(&1))
    )
  end

  @spec most_marks() :: non_neg_integer()
  defp most_marks(), do: 30

  @spec add(TextNormal.t(), non_neg_integer()) :: TextNormal.t()
  defp add(n, c) do
    order = List.first(Text.Tables.mapping_get(Text.Tables.order(), c)) || 0

    cond do
      order == 0 ->
        last = combine(n)

        case if last.marks == [], do: if(last.base, do: combined(last.base, c)) do
          nil -> %TextNormal{done: closed(n), base: c}
          b -> %{last | base: b}
        end

      most_marks() <= length(n.marks) ->
        %TextNormal{done: closed(n), marks: [%TextMark{code: c, order: order}]}

      true ->
        before = Enum.take_while(n.marks, &(&1.order <= order))

        %{
          n
          | marks:
              before ++ [%TextMark{code: c, order: order} | Enum.drop(n.marks, length(before))]
        }
    end
  end

  @doc """
  The text in the form NFKC of Unicode 17.
  """
  @spec normal(String.t()) :: String.t()
  def normal(text) do
    all = Text.Tables.codes(text)

    if Enum.any?(all, fn c ->
         160 <= c and
           Text.Tables.digit_at(Text.Tables.word_rows(), Text.Tables.word_class(c) + 2) == 1
       end) do
      Text.Growing.text(
        closed(
          all
          |> Enum.flat_map(&parts_of/1)
          |> Enum.reduce(%TextNormal{}, fn c, n -> add(n, c) end)
        )
      )
    else
      text
    end
  end
end
