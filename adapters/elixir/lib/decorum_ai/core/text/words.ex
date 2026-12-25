# Generated from core/ by `lake exe render`. Don't edit it.

alias DecorumAI.Core.Text
alias DecorumAI.Core.TextGrowing
alias DecorumAI.Core.TextWords
alias DecorumAI.Prelude

defmodule DecorumAI.Core.TextWords do
  @moduledoc """
  A text that is being divided into words.
  """

  defstruct done: %TextGrowing{},
            inside: false,
            held: %TextGrowing{},
            mid: 0,
            last: 0,
            southeast: false

  @type t :: %__MODULE__{
          # The words so far, each with a space in front.
          done: TextGrowing.t(),
          # Whether the last word can go on.
          inside: boolean(),
          # What only belongs to a word if the right thing follows.
          held: TextGrowing.t(),
          mid: non_neg_integer(),
          last: non_neg_integer(),
          # Whether there are letters whose numbers have to be found with `Text.Words.join_numbers`.
          southeast: boolean()
        }
end

defmodule DecorumAI.Core.Text.Words do
  @moduledoc """
  # The words of a text, to find quotes in it

  The rules are those of Unicode (UAX 29), without dictionaries. In Chinese and Japanese, every character is a word, and in Thai, Lao, Khmer and
  Burmese every letter with its marks. A dictionary would divide the same words differently, depending on what's around them, and then some
  quotes wouldn't be found. Unicode keeps Katakana together, but then nobody could quote チーズバーガー from チーズバーガーセット.

  Numbers are the exception, because "fifty" isn't a quote from "two hundred and fifty": the characters of 二百五十 are one word, and so are
  those of ยี่สิบห้า.
  """

  @spec a_letter() :: non_neg_integer()
  defp a_letter(), do: 1

  @spec hebrew() :: non_neg_integer()
  defp hebrew(), do: 2

  @spec digit() :: non_neg_integer()
  defp digit(), do: 3

  @spec connector() :: non_neg_integer()
  defp connector(), do: 5

  @spec mid_letter() :: non_neg_integer()
  defp mid_letter(), do: 6

  @spec mid_number() :: non_neg_integer()
  defp mid_number(), do: 7

  @spec mid_both() :: non_neg_integer()
  defp mid_both(), do: 8

  @spec apostrophe() :: non_neg_integer()
  defp apostrophe(), do: 9

  @spec quotes() :: non_neg_integer()
  defp quotes(), do: 10

  @spec attached() :: non_neg_integer()
  defp attached(), do: 11

  @spec hangul() :: non_neg_integer()
  defp hangul(), do: 13

  @spec han_digit() :: non_neg_integer()
  defp han_digit(), do: 14

  @spec han_ten() :: non_neg_integer()
  defp han_ten(), do: 15

  @spec before_weekday() :: non_neg_integer()
  defp before_weekday(), do: 16

  @spec after_clock() :: non_neg_integer()
  defp after_clock(), do: 17

  @spec southeast() :: non_neg_integer()
  defp southeast(), do: 18

  @spec han_hundred() :: non_neg_integer()
  defp han_hundred(), do: 19

  @spec weekday() :: non_neg_integer()
  defp weekday(), do: 20

  @spec western?(non_neg_integer()) :: boolean()
  defp western?(k), do: k == a_letter() or k == hebrew()

  @spec han?(non_neg_integer()) :: boolean()
  defp han?(k), do: k == han_digit() or k == han_ten() or k == han_hundred()

  @spec spoken?(non_neg_integer()) :: boolean()
  defp spoken?(k), do: (1 <= k and k <= 3) or 12 <= k

  # Whether two neighbours are in the same word.
  @spec joins?(non_neg_integer(), non_neg_integer()) :: boolean()
  defp joins?(a, b) do
    cond do
      b == connector() -> a == digit() or a == connector() or western?(a)
      western?(a) -> western?(b) or b == digit()
      a == digit() -> western?(b) or b == digit() or b == han_ten() or b == han_hundred()
      a == connector() -> western?(b) or b == digit()
      a == han_hundred() -> han?(b) or b == digit()
      true -> (han?(a) and han?(b)) or (a == hangul() and b == hangul())
    end
  end

  # Whether `mid` may stand inside a word behind `a`, like the point in "3.5" and the apostrophe in "don't". It depends on what comes
  # next.
  @spec may_hold?(non_neg_integer(), non_neg_integer()) :: boolean()
  defp may_hold?(a, mid) do
    (western?(a) and (mid == mid_letter() or mid == mid_both() or mid == apostrophe())) or
      (a == hebrew() and mid == quotes()) or
      (a == digit() and (mid == mid_number() or mid == mid_both() or mid == apostrophe())) or
      (a == weekday() and (mid == han_ten() or mid == han_hundred()))
  end

  # Whether the word goes on with `b` behind `mid`.
  @spec resolves?(non_neg_integer(), non_neg_integer(), non_neg_integer()) :: boolean()
  defp resolves?(a, mid, b) do
    cond do
      a == digit() -> b == digit()
      mid == quotes() -> b == hebrew()
      true -> western?(b)
    end
  end

  # Starts again with a character that doesn't belong to what comes before it.
  @spec start(TextWords.t(), non_neg_integer(), String.t()) :: TextWords.t()
  defp start(w, k, c) do
    %TextWords{
      done: if(spoken?(k), do: Text.Growing.add(w.done, " #{c}"), else: w.done),
      inside: spoken?(k),
      held: if(k == connector(), do: Text.Growing.add(%TextGrowing{}, c), else: %TextGrowing{}),
      mid: k,
      last: if(k == han_digit() and w.last == before_weekday(), do: weekday(), else: k),
      southeast: w.southeast or k == southeast()
    }
  end

  # Adds a character while nothing is held.
  @spec go(TextWords.t(), non_neg_integer(), String.t()) :: TextWords.t()
  defp go(w, k, c) do
    cond do
      w.inside and joins?(w.last, k) ->
        %{w | done: Text.Growing.add(w.done, c), last: k}

      w.inside and may_hold?(w.last, k) ->
        %{w | held: Text.Growing.add(%TextGrowing{}, c), mid: k}

      true ->
        start(w, k, c)
    end
  end

  # Decides that what is held belongs to the word.
  @spec keep(TextWords.t(), non_neg_integer()) :: TextWords.t()
  defp keep(w, last) do
    %{
      w
      | done: Text.Growing.add(w.done, Text.Growing.text(w.held)),
        held: %TextGrowing{},
        last: last
    }
  end

  # Adds a code point.
  @spec add(TextWords.t(), non_neg_integer()) :: TextWords.t()
  defp add(w, code) do
    k = Text.Tables.digit_at(Text.Tables.word_rows(), Text.Tables.word_class(code))
    c = if code == 8217, do: "'", else: Text.Tables.small_text(code)

    cond do
      k == attached() ->
        cond do
          not Text.Growing.empty?(w.held) -> %{w | held: Text.Growing.add(w.held, c)}
          w.inside -> %{w | done: Text.Growing.add(w.done, c)}
          true -> w
        end

      Text.Growing.empty?(w.held) ->
        go(w, k, c)

      w.inside ->
        cond do
          w.last == weekday() ->
            cond do
              han?(k) ->
                %{w | held: Text.Growing.add(w.held, c)}

              k == after_clock() ->
                start(
                  %{w | done: Text.Growing.add(w.done, " #{Text.Growing.text(w.held)}")},
                  k,
                  c
                )

              true ->
                go(keep(w, w.mid), k, c)
            end

          resolves?(w.last, w.mid, k) ->
            src = keep(w, k)
            %{src | done: Text.Growing.add(keep(w, k).done, c)}

          w.last == hebrew() and w.mid == apostrophe() ->
            start(keep(w, k), k, c)

          true ->
            start(w, k, c)
        end

      joins?(connector(), k) ->
        %{
          w
          | done: Text.Growing.add(w.done, " #{Text.Growing.text(w.held)}#{c}"),
            inside: true,
            held: %TextGrowing{},
            last: k
        }

      true ->
        start(w, k, c)
    end
  end

  # The words so far, each with a space in front.
  @spec text(TextWords.t()) :: String.t()
  defp text(w) do
    if w.inside and ((w.last == hebrew() and w.mid == apostrophe()) or w.last == weekday()) do
      Text.Growing.text(keep(w, 0).done)
    else
      Text.Growing.text(w.done)
    end
  end

  @spec number_words() :: String.t()
  defp number_words() do
    "1ศูนย์1 1หนึ่ง1 1สอง1 1สาม1 1สี่1 1ห้า1 1หก1 1เจ็ด1 1แปด1 1เก้า1 1เอ็ด1 1ยี่1 2สิบ2 2ร้อย2 2พัน2 2หมื่น2 2แสน2 2ล้าน2 " <>
      "1ສູນ1 1ໜຶ່ງ1 1ນຶ່ງ1 1ສອງ1 1ສາມ1 1ສີ່1 1ຫ້າ1 1ຫົກ1 1ເຈັດ1 1ແປດ1 1ເກົ້າ1 1ເອັດ1 2ສິບ2 2ຊາວ2 2ຮ້ອຍ2 2ພັນ2 2ໝື່ນ2 2ແສນ2 2ລ້ານ2 " <>
      "1សូន្យ1 1ប្រាំមួយ1 1ប្រាំពីរ1 1ប្រាំបី1 1ប្រាំបួន1 1មួយ1 1ពីរ1 1បី1 1បួន1 1ប្រាំ1 2ដប់2 2ម្ភៃ2 2សាមសិប2 2សែសិប2 2ហាសិប2 2ហុកសិប2 2ចិតសិប2 " <>
      "2ប៉ែតសិប2 2កៅសិប2 2រយ2 2ពាន់2 2ម៉ឺន2 2សែន2 2លាន2 2កោដិ2 " <>
      "1သုည1 1တစ်1 1သုံး1 1လေး1 1ငါး1 1ခြောက်1 1ခုနှစ်1 1ခုနစ်1 1ရှစ်1 1ကိုး1 3နှစ်1 2ဆယ့်4 2ဆယ်2 2ရာ့4 2ရာ2 2ထောင့်4 2ထောင်2 2သောင်း2 2သိန်း2 2သန်း2 2ကုဋေ2"
  end

  # Words with a space in front, but now each with one on both sides, so that a word can be replaced without looking at its neighbours.
  @spec spaced(String.t()) :: String.t()
  defp spaced(words), do: Prelude.drop(1, Enum.join(String.split(words, " "), "  ")) <> " "

  # The signs that take the places of the digits in `Text.Words.number_words` while a text is worked on. They're never in a word.
  @spec sign_of(String.t()) :: String.t()
  defp sign_of(digit), do: Prelude.of_code(max(Prelude.code(digit) - 48, 0))

  @spec numbers() :: [{String.t(), String.t()}]
  defp numbers() do
    Prelude.once({__MODULE__, :numbers}, fn ->
      Enum.map(String.split(number_words(), " "), fn entry ->
        word = Prelude.take(max(Prelude.size(entry) - 2, 0), Prelude.drop(1, entry))
        word = Text.Normal.normal(word)

        {spaced(
           text(
             Enum.reduce(Text.Tables.codes(word), %TextWords{}, fn code, w -> add(w, code) end)
           )
         ),
         "#{sign_of(Prelude.take(1, entry))}#{word}" <>
           sign_of(Prelude.drop(max(Prelude.size(entry) - 1, 0), entry))}
      end)
    end)
  end

  # Makes one word out of the words of each number.
  @spec join_numbers(String.t()) :: String.t()
  defp join_numbers(words) do
    marked =
      Enum.reduce(numbers(), spaced(words), fn x, text ->
        case x do
          {word, sign} -> Enum.join(Prelude.split(text, word), sign)
        end
      end)

    joined =
      Enum.reduce(["12", "32", "21", "22", "41", "43"], marked, fn pair, text ->
        Enum.join(
          Prelude.split(
            text,
            "#{sign_of(Prelude.take(1, pair))}#{sign_of(Prelude.drop(1, pair))}"
          )
        )
      end)

    Enum.reduce(["1", "2", "3", "4"], joined, fn sign, text ->
      Enum.join(Prelude.split(text, sign_of(sign)), " ")
    end)
  end

  @doc """
  The words of a text in small letters and without punctuation, so that quotes can be found in it. A text without words, such as "👍" or
  "?", is returned as it is, because it also says something. The result is only empty if the text was.
  """
  @spec plain(String.t()) :: String.t()
  def plain(text) do
    normal = Text.Tables.strip(Text.Normal.normal(text))
    words = Enum.reduce(Text.Tables.codes(normal), %TextWords{}, fn code, w -> add(w, code) end)
    found = if words.southeast, do: join_numbers(text(words)), else: text(words)
    found = String.split(found, " ") |> Enum.reject(&(&1 == "")) |> Enum.join(" ")
    if found == "", do: normal, else: found
  end
end
