# Generated from core/ by `lake exe render`. Don't edit it.

alias DecorumAI.Core.Text
alias DecorumAI.Core.TextGrowing
alias DecorumAI.Core.TextSentences
alias DecorumAI.Core.TextStream
alias DecorumAI.Prelude

defmodule DecorumAI.Core.TextSentences do
  @moduledoc """
  A text that is being divided into sentences.
  """

  defstruct done: %TextGrowing{},
            current: %TextGrowing{},
            empty: true,
            tail: %TextGrowing{},
            place: :inside,
            abbreviated: false,
            before: 0,
            last: 0

  @type t :: %__MODULE__{
          done: TextGrowing.t(),
          # The last sentence, which can go on.
          current: TextGrowing.t(),
          empty: boolean(),
          # What belongs to the next sentence, unless a small letter comes.
          tail: TextGrowing.t(),
          place: Text.Sentences.place(),
          # Whether the last mark was a point.
          abbreviated: boolean(),
          before: non_neg_integer(),
          last: non_neg_integer()
        }
end

defmodule DecorumAI.Core.TextStream do
  @moduledoc """
  Splits a stream of text into sentences, so that each one can be said as soon as it's complete.
  """

  defstruct blank: %TextGrowing{}, current: %TextSentences{}

  @type t :: %__MODULE__{
          # Empty lines before the sentence that is still open.
          blank: TextGrowing.t(),
          current: TextSentences.t()
        }
end

defmodule DecorumAI.Core.Text.Sentences do
  @moduledoc """
  # The sentences of a text

  What the model writes is said sentence by sentence, while the rest is still being written. The rules are those of Unicode (UAX 29).
  """

  @spec attached_mark() :: non_neg_integer()
  defp attached_mark(), do: 4

  @spec space_between() :: non_neg_integer()
  defp space_between(), do: 5

  @spec small_letter() :: non_neg_integer()
  defp small_letter(), do: 6

  @spec capital() :: non_neg_integer()
  defp capital(), do: 7

  @spec other_letter() :: non_neg_integer()
  defp other_letter(), do: 8

  @spec number() :: non_neg_integer()
  defp number(), do: 9

  @spec point() :: non_neg_integer()
  defp point(), do: 10

  @spec going_on() :: non_neg_integer()
  defp going_on(), do: 11

  @spec ending() :: non_neg_integer()
  defp ending(), do: 12

  @spec closing() :: non_neg_integer()
  defp closing(), do: 13

  @spec line_break?(non_neg_integer()) :: boolean()
  defp line_break?(k), do: 1 <= k and k <= 3

  @spec end?(non_neg_integer()) :: boolean()
  defp end?(k), do: k == point() or k == ending()

  @typedoc """
  Where in a sentence we are.
  """
  @type place ::
          :inside
          # Behind a mark that can end it, behind the quotes after the mark, and behind the spaces after those.
          | :mark
          | :closing
          | :space
          # Behind a point and something that isn't a letter. If a small letter comes next, the sentence goes on.
          | :unsure

  # Adds a character to the last sentence.
  @spec put(TextSentences.t(), non_neg_integer(), String.t()) :: TextSentences.t()
  defp put(s, k, c) do
    %{
      s
      | current:
          Text.Growing.add(
            if(Text.Growing.empty?(s.tail),
              do: s.current,
              else: Text.Growing.add(s.current, Text.Growing.text(s.tail))
            ),
            c
          ),
        empty: false,
        tail: %TextGrowing{},
        place:
          if(end?(k),
            do: :mark,
            else:
              if(s.place == :inside or s.place == :unsure,
                do: :inside,
                else:
                  if(k == closing(),
                    do: :closing,
                    else: if(k == space_between(), do: :space, else: :inside)
                  )
              )
          ),
        abbreviated: if(end?(k), do: k == point(), else: s.abbreviated),
        before: s.last,
        last: k
    }
  end

  # Ends the last sentence.
  @spec cut(TextSentences.t()) :: TextSentences.t()
  defp cut(s) do
    %{
      s
      | done:
          if(s.empty, do: s.done, else: Text.Growing.add(s.done, Text.Growing.text(s.current))),
        current: s.tail,
        empty: Text.Growing.empty?(s.tail),
        tail: %TextGrowing{},
        place: :inside
    }
  end

  # Whether the sentence goes on behind a mark, the quotes after it, or spaces.
  @spec continues?(TextSentences.t(), non_neg_integer()) :: boolean()
  defp continues?(s, k) do
    (s.place == :mark and s.abbreviated and
       (k == number() or
          (k == capital() and (s.before == capital() or s.before == small_letter())))) or
      k == going_on() or end?(k) or k == space_between() or line_break?(k) or
      (s.place != :space and k == closing()) or (s.abbreviated and k == small_letter())
  end

  @spec add(TextSentences.t(), non_neg_integer()) :: TextSentences.t()
  defp add(s, code) do
    k = Text.Tables.digit_at(Text.Tables.break_rows(), Text.Tables.break_class(code) + 1)
    c = Prelude.of_code(code)

    if s.last == 1 and k == 2 do
      %{s | current: Text.Growing.add(s.current, c), last: k}
    else
      s =
        if line_break?(s.last) do
          src = cut(s)
          %{src | before: 0, last: 0}
        else
          s
        end

      cond do
        not (k == attached_mark() and not s.empty) ->
          case s.place do
            :inside ->
              put(s, k, c)

            :unsure ->
              cond do
                k == small_letter() ->
                  put(s, k, c)

                k == other_letter() or k == capital() or line_break?(k) or end?(k) ->
                  put(cut(s), k, c)

                true ->
                  %{s | tail: Text.Growing.add(s.tail, c), before: s.last, last: k}
              end

            _ ->
              cond do
                continues?(s, k) ->
                  put(s, k, c)

                s.abbreviated and k != other_letter() and k != capital() ->
                  %{
                    s
                    | tail: Text.Growing.add(%TextGrowing{}, c),
                      place: :unsure,
                      before: s.last,
                      last: k
                  }

                true ->
                  put(cut(s), k, c)
              end
          end

        Text.Growing.empty?(s.tail) ->
          %{s | current: Text.Growing.add(s.current, c)}

        true ->
          %{s | tail: Text.Growing.add(s.tail, c)}
      end
    end
  end

  # Adds empty lines to the sentence that follows them.
  @spec whole(TextGrowing.t(), [String.t()]) :: {TextGrowing.t(), TextGrowing.t()}
  defp whole(blank, sentences) do
    Enum.reduce(sentences, {blank, %TextGrowing{}}, fn sentence, x ->
      case x do
        {blank2, out} ->
          if Text.Tables.strip(sentence) == "" do
            {Text.Growing.add(blank2, sentence), out}
          else
            {%TextGrowing{},
             Text.Growing.add(out, Text.Growing.text(Text.Growing.add(blank2, sentence)))}
          end
      end
    end)
  end

  @doc """
  Adds text, and returns the sentences that are certain to be complete now.
  """
  @spec stream_push(TextStream.t(), String.t()) :: {TextStream.t(), [String.t()]}
  def stream_push(s, text) do
    current = Enum.reduce(Text.Tables.codes(text), s.current, fn code, s -> add(s, code) end)
    current = if Text.Growing.empty?(current.tail), do: current, else: cut(current)

    case whole(s.blank, Text.Growing.pieces(current.done)) do
      {blank, out} ->
        {%TextStream{blank: blank, current: %{current | done: %TextGrowing{}}},
         Text.Growing.pieces(out)}
    end
  end

  @doc """
  What is left at the end of the stream.
  """
  @spec stream_finish(TextStream.t()) :: [String.t()]
  def stream_finish(s) do
    rest = "#{Text.Growing.text(s.blank)}#{Text.Growing.text(s.current.current)}"
    if Text.Tables.strip(rest) == "", do: [], else: [rest]
  end
end
