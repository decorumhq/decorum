# Generated from core/ by `lake exe render`. Don't edit it.

alias DecorumAI.Core.TextMapping
alias DecorumAI.Prelude

defmodule DecorumAI.Core.TextMapping do
  @moduledoc """
  What code points are mapped to. Each entry has 9 digits: the first code point, how many follow it, a rule, and a number. The
  rules are in `Tables/pack.ts`.
  """

  @enforce_keys [:entries, :parts, :size]
  defstruct [:entries, :parts, :size]

  @type t :: %__MODULE__{
          entries: String.t(),
          parts: String.t(),
          # How many entries there are.
          size: non_neg_integer()
        }
end

defmodule DecorumAI.Core.Text.Tables do
  @moduledoc """
  # Looking things up in the Unicode tables

  `Tables/make.ts` writes the tables from the files of Unicode 17. They're texts of ASCII characters, so that every language can include them
  as they are, without reading them first. Each character is a digit to the base of 91: `#` is 0, and there's no backslash.
  """

  @doc """
  The digit at a place of a table.
  """
  @spec digit_at(String.t(), non_neg_integer()) :: non_neg_integer()
  def digit_at(table, i) do
    b = Prelude.byte(table, i)
    if b < 92, do: max(b - 35, 0), else: max(b - 36, 0)
  end

  # A number with two digits.
  @spec short_at(String.t(), non_neg_integer()) :: non_neg_integer()
  defp short_at(table, i), do: digit_at(table, i) * 91 + digit_at(table, i + 1)

  # A number with three digits.
  @spec number_at(String.t(), non_neg_integer()) :: non_neg_integer()
  defp number_at(table, i), do: short_at(table, i) * 91 + digit_at(table, i + 2)

  @doc """
  The code points of a text.
  """
  @spec codes(String.t()) :: [non_neg_integer()]
  def codes(text), do: Enum.map(String.codepoints(text), &Prelude.code(&1))

  # A class for each code point. `blocks` has the number of a block for every 64 code points, and `kinds` has the blocks.
  @spec class_at(String.t(), String.t(), non_neg_integer()) :: non_neg_integer()
  defp class_at(blocks, kinds, code) do
    place =
      cond do
        code < 262_144 -> code
        917_504 <= code and code < 921_600 -> max(code - 655_360, 0)
        true -> 888
      end

    digit_at(kinds, short_at(blocks, div(place, 64) * 2) * 64 + rem(place, 64))
  end

  @word_blocks_file Path.join(__DIR__, "../tables/text_word_blocks.txt")
  @external_resource @word_blocks_file
  @word_blocks File.read!(@word_blocks_file)

  @spec word_blocks() :: String.t()
  def word_blocks(), do: @word_blocks

  @word_kinds_file Path.join(__DIR__, "../tables/text_word_kinds.txt")
  @external_resource @word_kinds_file
  @word_kinds File.read!(@word_kinds_file)

  @spec word_kinds() :: String.t()
  def word_kinds(), do: @word_kinds

  @doc """
  Four digits for each class: its role in a word, whether it's hidden, whether normalization can change it, and what it spells.
  """
  @spec word_rows() :: String.t()
  def word_rows() do
    "#####%##-###,###*###+###&##%)###$##$(####%$###$#$#$$.$####$%$#$#$###.#$#*#$#)#$#.###%##$&######%5##$5#$$$$#$$##%#$##+#$#(%$#$#$%/##$1##%/##%/#$%/#$$$$$$1##$6##$2##$4##$3##$0##$%#$$(#$#&#$%.#$$"
  end

  @break_blocks_file Path.join(__DIR__, "../tables/text_break_blocks.txt")
  @external_resource @break_blocks_file
  @break_blocks File.read!(@break_blocks_file)

  @spec break_blocks() :: String.t()
  def break_blocks(), do: @break_blocks

  @break_kinds_file Path.join(__DIR__, "../tables/text_break_kinds.txt")
  @external_resource @break_kinds_file
  @break_kinds File.read!(@break_kinds_file)

  @spec break_kinds() :: String.t()
  def break_kinds(), do: @break_kinds

  @doc """
  Two digits for each class: its role in a character and in a sentence.
  """
  @spec break_rows() :: String.t()
  def break_rows() do
    "&#&(%%$$#(#/#0###.#-#,#*#)&&1#&'#+''*,*'+'2+3'*+++#',+-+.+4'('1/1)1*)#'#"
  end

  @spec word_class(non_neg_integer()) :: non_neg_integer()
  def word_class(code), do: class_at(word_blocks(), word_kinds(), code) * 4

  @spec break_class(non_neg_integer()) :: non_neg_integer()
  def break_class(code), do: class_at(break_blocks(), break_kinds(), code) * 2

  @doc """
  Whether it's a space, a tab or a line break. These are the ones that JavaScript takes for spaces.
  """
  @spec blank?(non_neg_integer()) :: boolean()
  def blank?(code) do
    if code < 128 do
      code == 32 or (9 <= code and code <= 13)
    else
      code == 65279 or (code != 133 and digit_at(word_rows(), word_class(code) + 1) == 2)
    end
  end

  @doc """
  Whether it's invisible, like a joiner or a mark for the direction of a text.
  """
  @spec invisible?(non_neg_integer()) :: boolean()
  def invisible?(code), do: digit_at(word_rows(), word_class(code) + 1) == 1

  @spec letter?(non_neg_integer()) :: boolean()
  def letter?(code), do: digit_at(word_rows(), word_class(code) + 3) == 1

  @doc """
  Whether it's a letter or a digit in any script.
  """
  @spec spelled?(non_neg_integer()) :: boolean()
  def spelled?(code), do: digit_at(word_rows(), word_class(code) + 3) != 0

  @spec mapping(String.t(), String.t()) :: TextMapping.t()
  defp mapping(entries, parts) do
    %TextMapping{entries: entries, parts: parts, size: div(Prelude.size(entries), 9)}
  end

  @decomposed_table_file Path.join(__DIR__, "../tables/text_decomposed_table.txt")
  @external_resource @decomposed_table_file
  @decomposed_table File.read!(@decomposed_table_file)

  @spec decomposed_table() :: String.t()
  def decomposed_table(), do: @decomposed_table

  @decomposed_parts_file Path.join(__DIR__, "../tables/text_decomposed_parts.txt")
  @external_resource @decomposed_parts_file
  @decomposed_parts File.read!(@decomposed_parts_file)

  @spec decomposed_parts() :: String.t()
  def decomposed_parts(), do: @decomposed_parts

  @paired_table_file Path.join(__DIR__, "../tables/text_paired_table.txt")
  @external_resource @paired_table_file
  @paired_table File.read!(@paired_table_file)

  @spec paired_table() :: String.t()
  def paired_table(), do: @paired_table

  @paired_parts_file Path.join(__DIR__, "../tables/text_paired_parts.txt")
  @external_resource @paired_parts_file
  @paired_parts File.read!(@paired_parts_file)

  @spec paired_parts() :: String.t()
  def paired_parts(), do: @paired_parts

  @small_table_file Path.join(__DIR__, "../tables/text_small_table.txt")
  @external_resource @small_table_file
  @small_table File.read!(@small_table_file)

  @spec small_table() :: String.t()
  def small_table(), do: @small_table

  @spec small_parts() :: String.t()
  defp small_parts() do
    "#$1#+R#)U#'?#)W#)X#'C#(9#)Z#)]#'I#)b#)e#)k#)j#'P#)q#)t#*&#'`#*.#'h#*8#'q#'~#'~#(%#(%#'L#'w$Du#)=#'Q$Dv#'7#*/#*2#.,#.5#}0#}1#|K#|L#}3#}P#}Q#|Q#|R#}a#}b#|U#|V#}f#|S#|T#|W#|X#}t#$3#%R#)m#v{#*##)R#)s#)Q#)S#)h#)^#)c#)n#)l#*D#*-#*C(=|(3J#*(#w0"
  end

  @order_table_file Path.join(__DIR__, "../tables/text_order_table.txt")
  @external_resource @order_table_file
  @order_table File.read!(@order_table_file)

  @spec order_table() :: String.t()
  def order_table(), do: @order_table

  @spec decomposed() :: TextMapping.t()
  def decomposed() do
    Prelude.once({__MODULE__, :decomposed}, fn ->
      mapping(decomposed_table(), decomposed_parts())
    end)
  end

  @spec paired() :: TextMapping.t()
  def paired() do
    Prelude.once({__MODULE__, :paired}, fn ->
      mapping(paired_table(), paired_parts())
    end)
  end

  @spec small() :: TextMapping.t()
  defp small() do
    Prelude.once({__MODULE__, :small}, fn ->
      mapping(small_table(), small_parts())
    end)
  end

  @spec order() :: TextMapping.t()
  def order() do
    Prelude.once({__MODULE__, :order}, fn ->
      mapping(order_table(), "")
    end)
  end

  # The place of the entry that may have this code point: the last one that doesn't start behind it. The search halves the part between `low`
  # and `high` each time, so 12 steps are enough for 4,096 entries.
  @spec mapping_search(
          TextMapping.t(),
          non_neg_integer(),
          non_neg_integer(),
          non_neg_integer(),
          non_neg_integer()
        ) :: non_neg_integer()
  defp mapping_search(_m, _code, 0, low, _high), do: low * 9

  defp mapping_search(m, code, steps, low, high) do
    if high <= low + 1 do
      low * 9
    else
      mid = div(low + high, 2)

      if number_at(m.entries, mid * 9) <= code do
        mapping_search(m, code, steps - 1, mid, high)
      else
        mapping_search(m, code, steps - 1, low, mid)
      end
    end
  end

  # `count` code points from the parts.
  @spec mapping_listed(TextMapping.t(), non_neg_integer(), non_neg_integer()) :: [
          non_neg_integer()
        ]
  defp mapping_listed(_m, 0, _place), do: []

  defp mapping_listed(m, count, place) do
    [number_at(m.parts, place) | mapping_listed(m, count - 1, place + 3)]
  end

  @doc """
  What a code point is mapped to, or nothing.
  """
  @spec mapping_get(TextMapping.t(), non_neg_integer()) :: [non_neg_integer()]
  def mapping_get(m, code) do
    entry = mapping_search(m, code, 12, 0, m.size)
    first = number_at(m.entries, entry)
    offset = max(code - first, 0)

    if code < first or short_at(m.entries, entry + 3) < offset do
      []
    else
      rule = digit_at(m.entries, entry + 5)
      value = number_at(m.entries, entry + 6)

      cond do
        rule == 0 -> [value]
        rule == 1 -> [value + offset]
        rule != 2 -> mapping_listed(m, max(rule - 2, 0), value + offset * max(rule - 2, 0) * 3)
        rem(offset, 2) == 0 -> [value + offset]
        true -> []
      end
    end
  end

  # A code point as a small letter, which can be more than one code point.
  @spec small_of(non_neg_integer()) :: [non_neg_integer()]
  defp small_of(code) do
    if code < 128 do
      [if(65 <= code and code <= 90, do: code + 32, else: code)]
    else
      value = mapping_get(small(), code)

      case value do
        [] -> [code]
        _ -> value
      end
    end
  end

  @doc """
  A code point as a text in small letters.
  """
  @spec small_text(non_neg_integer()) :: String.t()
  def small_text(code), do: Enum.map_join(small_of(code), "", &Prelude.of_code(&1))

  @doc """
  A text in small letters. The Greek ς at the end of a word becomes σ, so that a word is the same wherever it stands.
  """
  @spec lower(String.t()) :: String.t()
  def lower(text), do: Enum.map_join(codes(text), "", &small_text/1)

  @doc """
  Without spaces and line breaks of any kind at both ends.
  """
  @spec strip(String.t()) :: String.t()
  def strip(text) do
    all = codes(text)
    front = length(Enum.take_while(all, &blank?/1))

    if front == length(all) do
      ""
    else
      Prelude.take(
        max(
          max(length(all) - front, 0) -
            length(all |> Enum.reverse() |> Enum.take_while(&blank?/1)),
          0
        ),
        Prelude.drop(front, text)
      )
    end
  end

  @doc """
  The text on one line and without extra spaces, for lines that are said aloud.
  """
  @spec one_line(String.t()) :: String.t()
  def one_line(text) do
    spaced =
      Enum.map_join(String.codepoints(text), "", fn c ->
        if blank?(Prelude.code(c)), do: " ", else: c
      end)

    String.split(spaced, " ") |> Enum.reject(&(&1 == "")) |> Enum.join(" ")
  end
end
