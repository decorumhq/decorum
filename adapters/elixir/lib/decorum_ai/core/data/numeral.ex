# Generated from core/ by `lake exe render`. Don't edit it.

alias DecorumAI.Core.Numeral
alias DecorumAI.Core.Text
alias DecorumAI.Prelude

defmodule DecorumAI.Core.Numeral do
  @moduledoc """
  `±0.digits × 10^(up - down)`.
  """

  defstruct negative: false, digits: "", up: 0, down: 0

  @type t :: %__MODULE__{
          negative: boolean(),
          # Without zeros at either end. It's empty for zero.
          digits: String.t(),
          up: non_neg_integer(),
          down: non_neg_integer()
        }
end

defmodule DecorumAI.Core.Data.Numeral do
  @moduledoc """
  # Numbers as text

  Values of the application can have decimals, but every language writes and rounds its floating point numbers differently. So here a number is
  the text of its digits. It's always written the way JavaScript writes numbers, but no digit is lost.
  """

  @doc """
  The number that these digits stand for.
  """
  @spec digits_of(String.t()) :: non_neg_integer()
  def digits_of(text) do
    Enum.reduce(Text.Tables.codes(text), 0, fn c, n -> n * 10 + max(c - 48, 0) end)
  end

  @doc """
  Whether a code point is one of the digits from 0 to 9.
  """
  @spec digit?(non_neg_integer()) :: boolean()
  def digit?(c), do: 48 <= c and c <= 57

  @doc """
  Whether a text has only the digits from 0 to 9, and at least one.
  """
  @spec only_digits?(String.t()) :: boolean()
  def only_digits?(text), do: text != "" and Enum.all?(Text.Tables.codes(text), &digit?/1)

  @doc """
  The largest whole number that all languages can hold exactly: 2^53 - 1.
  """
  @spec largest() :: non_neg_integer()
  def largest(), do: 9_007_199_254_740_991

  # How many zeros a text starts with.
  @spec zeros_before([String.t()]) :: non_neg_integer()
  defp zeros_before(digits), do: length(Enum.take_while(digits, &(&1 == "0")))

  @doc """
  The number `whole.part × 10^(up - down)`.
  """
  @spec numeral_of(boolean(), String.t(), String.t(), non_neg_integer(), non_neg_integer()) ::
          Numeral.t()
  def numeral_of(negative, whole, part, up, down) do
    all = "#{whole}#{part}"
    digits = String.codepoints(all)
    front = zeros_before(digits)

    if front == length(digits) do
      %Numeral{}
    else
      back = zeros_before(Enum.reverse(digits))

      %Numeral{
        negative: negative,
        digits:
          Prelude.take(max(max(length(digits) - front, 0) - back, 0), Prelude.drop(front, all)),
        up: max(up + Prelude.size(whole) - min(front, up + Prelude.size(whole)), 0),
        down: down + max(front - (up + Prelude.size(whole)), 0)
      }
    end
  end

  @doc """
  At most 22 zeros.
  """
  @spec zeros(non_neg_integer()) :: String.t()
  def zeros(count), do: Prelude.take(count, "0000000000000000000000")

  @doc """
  The number as JavaScript writes it: `1250.5`, `0.000001`, `1e+21`.
  """
  @spec numeral_text(Numeral.t()) :: String.t()
  def numeral_text(n) do
    count = Prelude.size(n.digits)

    first =
      "#{Prelude.take(1, n.digits)}" <>
        if count == 1, do: "", else: ".#{Prelude.drop(1, n.digits)}"

    size =
      cond do
        count == 0 ->
          "0"

        n.down < n.up ->
          whole = max(n.up - n.down, 0)

          cond do
            21 < whole -> "#{first}e+#{max(whole - 1, 0)}"
            count <= whole -> "#{n.digits}#{zeros(max(whole - count, 0))}"
            true -> "#{Prelude.take(whole, n.digits)}.#{Prelude.drop(whole, n.digits)}"
          end

        true ->
          gap = max(n.down - n.up, 0)
          if 5 < gap, do: "#{first}e-#{gap + 1}", else: "0.#{zeros(gap)}#{n.digits}"
      end

    if n.negative, do: "-#{size}", else: size
  end

  # The number after an `e`. Zeros before it don't count. Everything above 99999999 is the same, because no text has enough digits to make up
  # for it.
  @spec power_of(String.t()) :: non_neg_integer() | nil
  defp power_of(digits) do
    if only_digits?(digits) do
      rest = Prelude.drop(zeros_before(String.codepoints(digits)), digits)
      if Prelude.size(rest) <= 8, do: digits_of(rest), else: 99_999_999
    end
  end

  # What's left of a number from its `e` on, as up and down.
  @spec power_in([String.t()]) :: {non_neg_integer(), non_neg_integer()} | nil
  defp power_in([]), do: {0, 0}
  defp power_in([_, digits]), do: if(n = power_of(digits), do: {n, 0})
  defp power_in([_, "+", digits]), do: if(n = power_of(digits), do: {n, 0})
  defp power_in([_, "-", digits]), do: if(n = power_of(digits), do: {0, n})
  defp power_in(_parts), do: nil

  # Whether other languages can read the number, and not as infinite or as zero. The largest number they have starts with 0.17976931348623157 ×
  # 10^309, and the smallest one is about 0.5 × 10^-323. Some programs write these two for "no limit".
  @spec numeral_common?(Numeral.t()) :: boolean()
  defp numeral_common?(n) do
    ordered = fn a, b -> List.first(Enum.sort([a, b])) == a end

    (n.up < n.down + 309 and n.down < n.up + 323) or
      (n.up == n.down + 309 and ordered.(n.digits, "17976931348623157")) or
      (n.down == n.up + 323 and ordered.("3", n.digits))
  end

  @doc """
  Reads a number as JSON allows it. Returns `nil` for one that isn't common.
  """
  @spec numeral_read(String.t()) :: Numeral.t() | nil
  def numeral_read(text) do
    parts = Prelude.pieces(text, "-+.eE")
    negative = List.first(parts) == "-"

    case if negative, do: Enum.drop(parts, 1), else: parts do
      [] ->
        nil

      [whole | rest] ->
        if not only_digits?(whole) or (Prelude.take(1, whole) == "0" and Prelude.size(whole) != 1) do
          nil
        else
          part =
            if List.first(rest) == ".", do: rest |> Enum.drop(1) |> List.first() || "", else: "0"

          rest = if List.first(rest) == ".", do: Enum.drop(rest, 2), else: rest

          if not only_digits?(part) or
               not ((e = List.first(rest)) == nil or (e == "e" or e == "E")) do
            nil
          else
            read =
              case power_in(rest) do
                nil ->
                  nil

                x ->
                  value =
                    case x do
                      {up, down} -> numeral_of(negative, whole, part, up, down)
                    end

                  value
              end

            if read != nil and numeral_common?(read), do: read
          end
        end
    end
  end

  @doc """
  In ten-thousandths, rounded, or `nil` if it's too large to be compared exactly. Half is rounded up, also below zero.
  """
  @spec numeral_fixed(Numeral.t()) :: integer() | nil
  def numeral_fixed(n) do
    cond do
      n.digits == "" ->
        0

      n.up + 4 < n.down ->
        0

      true ->
        keep = max(n.up + 4 - n.down, 0)

        if 16 < keep do
          nil
        else
          kept =
            digits_of(
              "#{Prelude.take(keep, n.digits)}#{zeros(max(keep - Prelude.size(n.digits), 0))}"
            )

          rest = Prelude.drop(keep, n.digits)
          next = digits_of(Prelude.take(1, rest))
          up = if n.negative and rest == "5", do: false, else: 5 <= next
          size = if up, do: kept + 1, else: kept
          if largest() < size, do: nil, else: if(n.negative, do: -size, else: size)
        end
    end
  end
end
