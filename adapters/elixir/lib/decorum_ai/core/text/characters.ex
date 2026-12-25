# Generated from core/ by `lake exe render`. Don't edit it.

alias DecorumAI.Core.Text
alias DecorumAI.Core.TextCharacters
alias DecorumAI.Core.TextGrowing
alias DecorumAI.Prelude

defmodule DecorumAI.Core.TextCharacters do
  @moduledoc """
  A text that is being divided into characters.
  """

  defstruct done: %TextGrowing{},
            current: %TextGrowing{},
            last: 0,
            half: false,
            emoji: 0,
            linked: 0

  @type t :: %__MODULE__{
          done: TextGrowing.t(),
          # The last character, which can go on.
          current: TextGrowing.t(),
          last: non_neg_integer(),
          # Whether the last character is half a flag.
          half: boolean(),
          # 1 behind an emoji, 2 if a joiner follows it.
          emoji: non_neg_integer(),
          # 1 behind an Indian consonant, 2 if a linker follows it.
          linked: non_neg_integer()
        }
end

defmodule DecorumAI.Core.Text.Characters do
  @moduledoc """
  # The characters of a text, and how much of it was heard

  A character is what people count as one, such as `é`, 한, a family emoji or a flag, even if it has several code points. The rules are those of
  Unicode (UAX 29).
  """

  @spec carriage_return() :: non_neg_integer()
  defp carriage_return(), do: 1

  @spec line_feed() :: non_neg_integer()
  defp line_feed(), do: 2

  @spec joiner() :: non_neg_integer()
  defp joiner(), do: 5

  @spec regional() :: non_neg_integer()
  defp regional(), do: 6

  @spec prefixed() :: non_neg_integer()
  defp prefixed(), do: 7

  @spec leading() :: non_neg_integer()
  defp leading(), do: 9

  @spec vowel() :: non_neg_integer()
  defp vowel(), do: 10

  @spec trailing() :: non_neg_integer()
  defp trailing(), do: 11

  @spec syllable() :: non_neg_integer()
  defp syllable(), do: 12

  @spec full_syllable() :: non_neg_integer()
  defp full_syllable(), do: 13

  @spec picture() :: non_neg_integer()
  defp picture(), do: 14

  @spec consonant() :: non_neg_integer()
  defp consonant(), do: 15

  @spec linker() :: non_neg_integer()
  defp linker(), do: 16

  # The role of a code point. Korean syllables are computed.
  @spec character_class(non_neg_integer()) :: non_neg_integer()
  defp character_class(c) do
    cond do
      not (44032 <= c and c <= 55203) ->
        Text.Tables.digit_at(Text.Tables.break_rows(), Text.Tables.break_class(c))

      rem(max(c - 44032, 0), 28) == 0 ->
        syllable()

      true ->
        full_syllable()
    end
  end

  @spec control?(non_neg_integer()) :: boolean()
  defp control?(k), do: 1 <= k and k <= 3

  # Marks: 4 and 17 differ in whether they may stand between Indian consonants.
  @spec mark?(non_neg_integer()) :: boolean()
  defp mark?(k), do: k == 4 or k == 17 or k == linker()

  # Whether a code point with this role belongs to the last character.
  @spec holds?(TextCharacters.t(), non_neg_integer()) :: boolean()
  defp holds?(s, k) do
    cond do
      s.last == carriage_return() ->
        k == line_feed()

      control?(s.last) or control?(k) ->
        false

      true ->
        mark?(k) or k == joiner() or k == 8 or s.last == prefixed() or
          (s.last == leading() and
             (k == leading() or k == vowel() or k == syllable() or k == full_syllable())) or
          ((s.last == syllable() or s.last == vowel()) and (k == vowel() or k == trailing())) or
          ((s.last == full_syllable() or s.last == trailing()) and k == trailing()) or
          (s.linked == 2 and k == consonant()) or (s.emoji == 2 and k == picture()) or
          (s.half and k == regional())
    end
  end

  @spec add(TextCharacters.t(), non_neg_integer()) :: TextCharacters.t()
  defp add(s, c) do
    k = character_class(c)
    same = not Text.Growing.empty?(s.current) and holds?(s, k)

    %TextCharacters{
      done:
        if(same or Text.Growing.empty?(s.current),
          do: s.done,
          else: Text.Growing.add(s.done, Text.Growing.text(s.current))
        ),
      current:
        Text.Growing.add(if(same, do: s.current, else: %TextGrowing{}), Prelude.of_code(c)),
      last: k,
      half: k == regional() and not (same and s.half),
      emoji:
        if(k == picture() or (s.emoji == 1 and mark?(k)),
          do: 1,
          else: if(s.emoji == 1 and k == joiner(), do: 2, else: 0)
        ),
      linked:
        if(k == consonant(),
          do: 1,
          else:
            if(s.linked > 0 and k == linker(),
              do: 2,
              else: if(k == 4 or k == joiner(), do: s.linked, else: 0)
            )
        )
    }
  end

  @doc """
  The characters of a text, as people count them.
  """
  @spec characters(String.t()) :: [String.t()]
  def characters(text) do
    s = Enum.reduce(Text.Tables.codes(text), %TextCharacters{}, fn c, s -> add(s, c) end)

    if Text.Growing.empty?(s.current) do
      []
    else
      Text.Growing.pieces(Text.Growing.add(s.done, Text.Growing.text(s.current)))
    end
  end

  # What is heard of a character. It's empty for spaces, emoji and flags.
  @spec sound(String.t()) :: String.t()
  defp sound(character) do
    first = Prelude.code(character)
    k = character_class(first)

    if Text.Tables.blank?(first) or k == picture() or k == regional() do
      ""
    else
      Enum.join(
        for c <- Text.Tables.codes(Text.Normal.normal(character)),
            not Text.Tables.invisible?(c) and c != 8419 do
          Prelude.of_code(c)
        end
      )
    end
  end

  @doc """
  The start of `text` that `heard` covers, exactly as it's written in `text`. The two are compared character by character. Spaces and
  emoji can differ, but at any other difference the comparison stops. So an output that says "twelve hundred" for "1200" still has
  to report "1200".
  """
  @spec up_to(String.t(), String.t()) :: String.t()
  def up_to(text, heard) do
    written = Enum.map(characters(text), fn c -> {c, sound(c)} end)
    loud = written |> Enum.map(&elem(&1, 1)) |> Enum.reject(&(&1 == ""))
    sounds = characters(heard) |> Enum.map(&sound/1) |> Enum.reject(&(&1 == ""))

    same =
      length(
        Enum.take_while(Enum.zip(loud, sounds), fn
          {a, b} -> a == b
        end)
      )

    if same == length(loud) do
      text
    else
      case Enum.reduce(written, {same, {0, 0}}, fn x2, x ->
             case x do
               {left, {size, silent}} ->
                 case x2 do
                   {c, sound} ->
                     cond do
                       sound == "" -> {left, {size, silent + Prelude.size(c)}}
                       left > 0 -> {max(left - 1, 0), {size + silent + Prelude.size(c), 0}}
                       true -> {left, {size, silent}}
                     end
                 end
             end
           end) do
        {_, {size, _}} -> Prelude.take(size, text)
      end
    end
  end
end
