# Generated from core/ by `lake exe render`. Don't edit it.

alias DecorumAI.Core.Data
alias DecorumAI.Core.JsonFrame
alias DecorumAI.Core.Text
alias DecorumAI.Core.TextStream
alias DecorumAI.Core.Values
alias DecorumAI.Prelude

defmodule DecorumAI.Conformance.Texts do
  @moduledoc """
  # Answers calls of the functions about texts, JSON and values

  `Texts.answer` takes a call as JSON, such as `["plain", "Hello!"]`, and returns the result as JSON. It's printed for every language next to its tests,
  so each of them has to give the same answers.
  """

  @spec texts([String.t()]) :: Data.Json.json()
  defp texts(items), do: {:list, Enum.map(items, &{:str, &1})}

  @spec maybe(Data.Json.json() | nil) :: Data.Json.json()
  defp maybe(json), do: json || :null

  @spec text(Data.Json.json() | nil) :: String.t()
  defp text(json), do: if(json, do: Data.Json.json_as_text(json)) || ""

  @spec kind_in(Data.Json.json()) :: Values.Kinds.kind()
  defp kind_in(json), do: Values.Kinds.kind_of_json(json) || {:custom, "not a kind"}

  @spec read_json(Values.Kinds.read()) :: Data.Json.json()
  defp read_json({:value, %{data: data, text: text}}) do
    value = Data.Json.json_read(data)

    value =
      case value do
        {:value, value2} -> value2
        {:wrong, why} -> {:str, why}
      end

    {:obj, [{"value", value}, {"text", {:str, text}}]}
  end

  defp read_json({:problem, why}), do: {:obj, [{"problem", {:str, why}}]}
  defp read_json(:unfit), do: :null
  defp read_json(:outside), do: {:str, "outside"}

  @spec slot(Text.Lines.slot()) :: Data.Json.json()
  defp slot({:words, text}), do: {:str, text}
  defp slot({:value, name}), do: {:list, [{:str, name}]}

  # The sentences after each piece of a stream, and what is left at the end.
  @spec stream([String.t()]) :: Data.Json.json()
  defp stream(pieces) do
    all =
      Enum.reduce(pieces, {%TextStream{}, %JsonFrame{is_list: true}}, fn piece, all ->
        next = Text.Sentences.stream_push(elem(all, 0), piece)
        {elem(next, 0), Data.Json.json_frame_add(elem(all, 1), texts(elem(next, 1)))}
      end)

    {:list,
     Enum.map(
       Data.Json.json_frame_fields(
         Data.Json.json_frame_add(elem(all, 1), texts(Text.Sentences.stream_finish(elem(all, 0))))
       ),
       &elem(&1, 1)
     )}
  end

  # What reading a JSON text with `n` characters gives, for the largest numbers that are allowed. Such a text is too long for a recording.
  @spec long(non_neg_integer()) :: Data.Json.json()
  defp long(n) do
    more =
      Enum.reduce(String.codepoints("1234567"), "é", fn _, all ->
        Enum.join([all, all, all, all, all, all, all, all, all, all])
      end)

    case Data.Json.json_read(Prelude.quoted(Prelude.take(max(n - 2, 0), more))) do
      {:value, json} -> Data.Json.json_of_int(Prelude.size(text(json)))
      {:wrong, why} -> {:str, why}
    end
  end

  # A number that changes with each character.
  @spec sum(String.t()) :: non_neg_integer()
  defp sum(text) do
    Enum.reduce(Text.Tables.codes(text), 0, fn c, n -> rem(n * 31 + c, 1_000_003) end)
  end

  @spec tables() :: [String.t()]
  defp tables() do
    [
      Text.Tables.word_blocks(),
      Text.Tables.word_kinds(),
      Text.Tables.break_blocks(),
      Text.Tables.break_kinds(),
      Text.Tables.decomposed_table(),
      Text.Tables.decomposed_parts(),
      Text.Tables.paired_table(),
      Text.Tables.paired_parts(),
      Text.Tables.small_table(),
      Text.Tables.order_table(),
      Values.Locale.locale_locale_table(),
      Values.Locale.locale_weekday_table(),
      Values.Locale.locale_month_table(),
      Values.Locale.locale_pattern_table(),
      Values.Locale.locale_alias_table(),
      Values.Locale.locale_name_table(),
      Values.Languages.locale_place_table()
    ]
  end

  @spec call(String.t(), [Data.Json.json()]) :: Data.Json.json()
  defp call(f, args) do
    arg = &(args |> Enum.drop(&1) |> List.first() || :null)
    str = &text(args |> Enum.drop(&1) |> List.first())

    case f do
      "normal" ->
        {:str, Text.Normal.normal(str.(0))}

      "plain" ->
        {:str, Text.Words.plain(str.(0))}

      "lower" ->
        {:str, Text.Tables.lower(str.(0))}

      "strip" ->
        {:str, Text.Tables.strip(str.(0))}

      "oneLine" ->
        {:str, Text.Tables.one_line(str.(0))}

      "spacedOnce" ->
        {:str, Text.Lines.spaced_once(str.(0))}

      "reading" ->
        {:str,
         if(Text.Lines.one_word(str.(0)) in ["yes", "no"],
           do: Text.Lines.one_word(str.(0)),
           else: "other"
         )}

      "found" ->
        {:bool, Prelude.has?(" #{Text.Words.plain(str.(0))} ", " #{Text.Words.plain(str.(1))} ")}

      "characters" ->
        texts(Text.Characters.characters(str.(0)))

      "upTo" ->
        {:str, Text.Characters.up_to(str.(0), str.(1))}

      "stream" ->
        stream(
          Data.Json.json_items(arg.(0))
          |> Enum.map(&Data.Json.json_as_text/1)
          |> Enum.reject(&is_nil/1)
        )

      "slots" ->
        {:list, Enum.map(Text.Lines.slots(str.(0)), &slot/1)}

      "isName" ->
        {:bool, Text.Lines.name?(str.(0))}

      "either" ->
        {:str,
         Text.Lines.either(
           Data.Json.json_items(arg.(0))
           |> Enum.map(&Data.Json.json_as_text/1)
           |> Enum.reject(&is_nil/1)
         )}

      "read" ->
        case Data.Json.json_read(str.(0)) do
          {:value, json} ->
            {:list, [{:str, Data.Json.json_text(json)}, {:str, Data.Json.json_sorted(json)}]}

          {:wrong, why} ->
            {:str, why}
        end

      "long" ->
        long(Data.Numeral.digits_of(Data.Json.json_text(arg.(0))))

      "tables" ->
        {:list, Enum.map(tables(), &Data.Json.json_of_int(sum(&1)))}

      "same" ->
        {:bool, Data.Json.json_same?(arg.(0), arg.(1))}

      "fits" ->
        {:bool, Data.Compare.json_fits?(arg.(0), arg.(1))}

      "fixed" ->
        maybe(Prelude.map_some(Data.Json.json_fixed(arg.(0)), &Data.Json.json_of_int/1))

      "types" ->
        json =
          case Data.Json.json_as_bool(arg.(0)) do
            nil -> nil
            value -> {:bool, value}
          end

        {:list,
         [
           {:bool, Data.Json.json_list?(arg.(0))},
           {:bool, Data.Json.json_object?(arg.(0))},
           maybe(json),
           maybe(Prelude.map_some(Data.Json.json_as_int(arg.(0)), &Data.Json.json_of_int/1))
         ]}

      "fields" ->
        value = Data.Json.json_read(str.(0))

        json =
          case value do
            {:value, json} -> json
            {:wrong, _} -> :null
          end

        {:list,
         [
           texts(Enum.map(Data.Json.json_fields(json), &elem(&1, 0))),
           maybe(Data.Json.json_get(json, str.(1))),
           maybe(if text = Data.Json.json_twice(json), do: {:str, text})
         ]}

      "number" ->
        {:str, Data.Json.json_number(str.(0))}

      "phrase" ->
        maybe(
          if phrase = Values.Languages.phrase_of_json(arg.(0)),
            do:
              {:list,
               [
                 Values.Languages.phrase_json(phrase),
                 {:str, Values.Languages.phrase_text_in(phrase, str.(1))}
               ]}
        )

      "hint" ->
        {:str, Values.Kinds.kind_hint(kind_in(arg.(0)))}

      "kind" ->
        Values.Kinds.kind_json(kind_in(arg.(0)))

      "form" ->
        {:str, Values.Kinds.kind_form(kind_in(arg.(0)))}

      "accepts" ->
        {:bool, Values.Kinds.kind_accepts?(kind_in(arg.(0)), arg.(1))}

      "locale" ->
        maybe(if text = Values.Kinds.kind_locale(kind_in(arg.(0))), do: {:str, text})

      "fault" ->
        maybe(if text = Values.Kinds.kind_fault(kind_in(arg.(0))), do: {:str, text})

      "value" ->
        read_json(Values.Kinds.kind_read(kind_in(arg.(0)), str.(1), str.(2), str.(3)))

      "answer" ->
        read_json(Values.Kinds.read_of_answer(arg.(0)))

      "languageName" ->
        {:str, Values.Languages.language_name(str.(0))}

      "among" ->
        maybe(
          if text =
               Values.Languages.among(
                 Data.Json.json_items(arg.(0))
                 |> Enum.map(&Data.Json.json_as_text/1)
                 |> Enum.reject(&is_nil/1),
                 str.(1)
               ),
             do: {:str, text}
        )

      "tag" ->
        maybe(if text = Values.Locale.locale_usual(str.(0)), do: {:str, text})

      "isKnown" ->
        {:bool, Values.Locale.locale_known?(str.(0))}

      "parts" ->
        l = Values.Locale.locale_of(str.(0))

        maybe(
          if m = Values.Day.moment_read(str.(1)),
            do:
              {:list,
               [
                 {:str, Values.Locale.locale_day_text(l, m.day)},
                 {:str, Values.Locale.locale_time_text(l, m.minute || 0)},
                 {:str, Values.Day.day_short(m.day)}
               ]}
        )

      "moments" ->
        l = Values.Locale.locale_of(str.(0))

        texts(
          Enum.map(Data.Json.json_items(arg.(1)), fn moment ->
            if m = Values.Day.moment_read(text(moment)) do
              Values.Locale.locale_moment_text(l, m)
            else
              ""
            end
          end)
        )

      "moment" ->
        {:str,
         Prelude.map_some(Values.Day.moment_read(str.(0)), &Values.Day.moment_text/1) ||
           Values.Day.moment_fault(str.(0))}

      "at" ->
        {:str,
         Values.Day.moment_text(
           Values.Day.moment_at(
             Data.Numeral.digits_of(Data.Json.json_text(arg.(0))),
             Data.Json.json_as_int(arg.(1)) || 0
           )
         )}

      "coming" ->
        maybe(if day = Values.Day.day_read(str.(0)), do: {:str, Values.Day.coming_days(day)})

      _ ->
        {:str, "there's no function #{f}"}
    end
  end

  # Calls a function with a text of many lines: a start, and any two of the characters in the last argument, one for each rule. The answer would
  # be too long for a recording, so this is a number that depends on all of it.
  @spec neighbours([Data.Json.json()]) :: String.t()
  defp neighbours(args) do
    str = &text(args |> Enum.drop(&1) |> List.first())
    roles = String.codepoints(str.(2))
    lines = {:str, Enum.join(for(a <- roles, b <- roles, do: "#{str.(1)}#{a}#{b}"), "\n")}

    Integer.to_string(
      sum(
        Data.Json.json_text(
          call(str.(0), [if(str.(0) == "stream", do: {:list, [lines]}, else: lines)])
        )
      )
    )
  end

  @doc """
  Answers a line.
  """
  @spec answer(String.t()) :: String.t()
  def answer(line) do
    case Data.Json.json_read(line) do
      {:value, {:list, [{:str, f} | args]}} ->
        if f == "neighbours", do: neighbours(args), else: Data.Json.json_text(call(f, args))

      {:value, _} ->
        "a line has to be a list that starts with the name of a function"

      {:wrong, why} ->
        why
    end
  end
end
