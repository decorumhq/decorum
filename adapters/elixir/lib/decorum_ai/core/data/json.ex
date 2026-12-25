# Generated from core/ by `lake exe render`. Don't edit it.

alias DecorumAI.Core.Data
alias DecorumAI.Core.JsonFrame
alias DecorumAI.Core.JsonReader
alias DecorumAI.Core.JsonSpelled
alias DecorumAI.Core.Text
alias DecorumAI.Core.TextGrowing
alias DecorumAI.Prelude

defmodule DecorumAI.Core.JsonFrame do
  @moduledoc """
  A list or an object that is still open. The items of a list have an empty name. They're collected in blocks, like the pieces of a
  `TextGrowing`.
  """

  @enforce_keys [:is_list]
  defstruct [:is_list, full: [], blocks: [], recent: [], name: ""]

  @type t :: %__MODULE__{
          is_list: boolean(),
          full: [[[{String.t(), Data.Json.json()}]]],
          blocks: [[{String.t(), Data.Json.json()}]],
          recent: [{String.t(), Data.Json.json()}],
          # The name of the field that comes next.
          name: String.t()
        }
end

defmodule DecorumAI.Core.JsonReader do
  @moduledoc """
  A JSON text that is read token by token.
  """

  defstruct expects: :value, frames: [], result: :null, wrong: ""

  @type t :: %__MODULE__{
          expects: Data.Json.json_expects(),
          # The lists and objects around this place, the innermost first.
          frames: [JsonFrame.t()],
          result: Data.Json.json(),
          # The first mistake.
          wrong: String.t()
        }
end

defmodule DecorumAI.Core.JsonSpelled do
  @moduledoc """
  A text with backslashes that is read piece by piece.
  """

  defstruct text: %TextGrowing{}, open: false, half: 0, wrong: ""

  @type t :: %__MODULE__{
          text: TextGrowing.t(),
          # Whether the last piece was a backslash that belongs to the next one.
          open: boolean(),
          # The first half of a character that is written as two, such as `\ud83d\ude00`. 0 if there's none.
          half: non_neg_integer(),
          wrong: String.t()
        }
end

defmodule DecorumAI.Core.Data.Json do
  @moduledoc """
  # JSON

  Agents, notes from the model, and values of the application are JSON. It's read and written here, so that every language gets the same
  values and the same messages for mistakes.

  Objects keep the order of the author. Numbers keep all their digits. A name that occurs twice in an object is kept twice, and
  `Data.Json.json_get` finds the last one, as in JavaScript. What can't be read is an error, and nothing is left out.
  """

  @typedoc """
  A JSON value.
  """
  @type json ::
          :null
          | {:bool, boolean()}
          # The number as JavaScript writes it. See `Numeral`.
          | {:num, String.t()}
          | {:str, String.t()}
          | {:list, [json()]}
          | {:obj, [{String.t(), json()}]}

  @doc """
  The JSON text, without spaces, as `JSON.stringify` writes it.
  """
  @spec json_text(json()) :: String.t()
  def json_text(:null), do: "null"
  def json_text({:bool, value}), do: if(value, do: "true", else: "false")
  def json_text({:num, text}), do: text
  def json_text({:str, text}), do: Prelude.quoted(text)
  def json_text({:list, items}), do: "[" <> Enum.map_join(items, ",", &json_text(&1)) <> "]"

  def json_text({:obj, fields}) do
    "{" <>
      Enum.map_join(fields, ",", fn field ->
        "#{Prelude.quoted(elem(field, 0))}:#{json_text(elem(field, 1))}"
      end) <> "}"
  end

  @doc """
  A JSON text that is the same for every order of the fields, for hashes and to compare values.
  """
  @spec json_sorted(json()) :: String.t()
  def json_sorted({:list, items}), do: "[" <> Enum.map_join(items, ",", &json_sorted(&1)) <> "]"

  def json_sorted({:obj, fields}) do
    "{" <>
      Enum.join(
        Enum.sort(
          Enum.map(fields, fn field ->
            "#{Prelude.quoted(elem(field, 0))}:#{json_sorted(elem(field, 1))}"
          end)
        ),
        ","
      ) <> "}"
  end

  def json_sorted(json), do: json_text(json)

  @doc """
  Whether two values are the same. The order of the fields makes no difference.
  """
  @spec json_same?(json(), json()) :: boolean()
  def json_same?(a, b), do: json_sorted(a) == json_sorted(b)

  @doc """
  The fields of an object, or none for anything else.
  """
  @spec json_fields(json()) :: [{String.t(), json()}]
  def json_fields({:obj, fields}), do: fields
  def json_fields(_json), do: []

  @doc """
  The field with this name. If there are several, it's the last one.
  """
  @spec json_get(json(), String.t()) :: json() | nil
  def json_get(json, name) do
    if field = json_fields(json) |> Enum.reverse() |> Enum.find(&(elem(&1, 0) == name)) do
      elem(field, 1)
    end
  end

  @doc """
  The items of a list, or none for anything else.
  """
  @spec json_items(json()) :: [json()]
  def json_items({:list, items}), do: items
  def json_items(_json), do: []

  @doc """
  Whether it's a list.
  """
  @spec json_list?(json()) :: boolean()
  def json_list?(json), do: match?({:list, _}, json)

  @doc """
  Whether it's an object.
  """
  @spec json_object?(json()) :: boolean()
  def json_object?(json), do: match?({:obj, _}, json)

  @doc """
  The text, or `nil` for anything else.
  """
  @spec json_as_text(json()) :: String.t() | nil
  def json_as_text({:str, text}), do: text
  def json_as_text(_json), do: nil

  @doc """
  `true` or `false`, or `nil` for anything else.
  """
  @spec json_as_bool(json()) :: boolean() | nil
  def json_as_bool({:bool, value}), do: value
  def json_as_bool(_json), do: nil

  @doc """
  A number in ten-thousandths, rounded, or `nil` if it isn't a number or too large to be compared exactly.
  """
  @spec json_fixed(json()) :: integer() | nil
  def json_fixed({:num, text}) do
    Prelude.map_some(Data.Numeral.numeral_read(text), &Data.Numeral.numeral_fixed/1)
  end

  def json_fixed(_json), do: nil

  @doc """
  A whole number, or `nil` for anything else.
  """
  @spec json_as_int(json()) :: integer() | nil
  def json_as_int({:num, text}) do
    digits = if Prelude.take(1, text) == "-", do: Prelude.drop(1, text), else: text

    if Data.Numeral.only_digits?(digits) and Prelude.size(digits) <= 16 and
         Data.Numeral.digits_of(digits) <= Data.Numeral.largest() do
      if digits == text, do: Data.Numeral.digits_of(digits), else: -Data.Numeral.digits_of(digits)
    end
  end

  def json_as_int(_json), do: nil

  @doc """
  A number from a JSON text the way it's kept in `:num`. The adapters read some JSON by themselves, and use this for the numbers there.
  """
  @spec json_number(String.t()) :: String.t()
  def json_number(written) do
    Prelude.map_some(Data.Numeral.numeral_read(written), &Data.Numeral.numeral_text/1) || written
  end

  @doc """
  A whole number as JSON.
  """
  @spec json_of_int(integer()) :: json()
  def json_of_int(value), do: {:num, Integer.to_string(value)}

  @doc """
  A name that occurs twice in the same object, here or further inside.
  """
  @spec json_twice(json()) :: String.t() | nil
  def json_twice({:list, items}) do
    List.first(items |> Enum.map(&json_twice(&1)) |> Enum.reject(&is_nil/1))
  end

  def json_twice({:obj, fields}) do
    names = Enum.sort(Enum.map(fields, &elem(&1, 0)))

    found =
      Enum.reduce(names, {nil, nil}, fn name, x ->
        case x do
          {before, found} -> {name, if(before == name, do: name, else: found)}
        end
      end)

    elem(found, 1) ||
      List.first(fields |> Enum.map(&json_twice(elem(&1, 1))) |> Enum.reject(&is_nil/1))
  end

  def json_twice(_json), do: nil

  @typedoc """
  What was read, or why the text isn't JSON.
  """
  @type json_reading ::
          {:value, json()}
          | {:wrong, String.t()}

  @spec json_deepest() :: non_neg_integer()
  defp json_deepest(), do: 100

  @spec json_longest() :: non_neg_integer()
  defp json_longest(), do: 10_000_000

  @typedoc """
  What has to come next.
  """
  @type json_expects ::
          :value
          | :value_or_end
          | :name
          | :name_or_end
          | :colon
          | :comma_or_end
          # Behind the end only spaces can come.
          | :nothing

  @spec json_frame_add(JsonFrame.t(), json()) :: JsonFrame.t()
  def json_frame_add(f, json) do
    cond do
      length(f.recent) < 64 -> %{f | recent: f.recent ++ [{f.name, json}]}
      length(f.blocks) < 64 -> %{f | blocks: f.blocks ++ [f.recent], recent: [{f.name, json}]}
      true -> %{f | full: f.full ++ [f.blocks], blocks: [f.recent], recent: [{f.name, json}]}
    end
  end

  @spec json_frame_fields(JsonFrame.t()) :: [{String.t(), json()}]
  def json_frame_fields(f) do
    Enum.flat_map(Enum.flat_map(f.full, fn blocks -> blocks end) ++ f.blocks, fn block ->
      block
    end) ++ f.recent
  end

  @spec json_reader_stop(JsonReader.t(), String.t()) :: JsonReader.t()
  defp json_reader_stop(r, why), do: %{r | wrong: why}

  # Takes a value that is complete.
  @spec json_reader_take(JsonReader.t(), json()) :: JsonReader.t()
  defp json_reader_take(r, json) do
    case r.frames do
      [] ->
        %{r | expects: :nothing, result: json}

      [frame | outer] ->
        %{r | expects: :comma_or_end, frames: [json_frame_add(frame, json) | outer]}
    end
  end

  # Whether a value can come next.
  @spec json_reader_wants?(JsonReader.t()) :: boolean()
  defp json_reader_wants?(r), do: r.expects == :value or r.expects == :value_or_end

  # Opens a list or an object.
  @spec json_reader_enter(JsonReader.t(), boolean()) :: JsonReader.t()
  defp json_reader_enter(r, is_list) do
    if json_deepest() <= length(r.frames) do
      json_reader_stop(
        r,
        "it has more than #{json_deepest()} lists and objects inside each other"
      )
    else
      %{
        r
        | expects: if(is_list, do: :value_or_end, else: :name_or_end),
          frames: [%JsonFrame{is_list: is_list} | r.frames]
      }
    end
  end

  # The value that a word stands for.
  @spec json_word(String.t()) :: json() | nil
  defp json_word(text) do
    cond do
      text == "true" -> {:bool, true}
      text == "false" -> {:bool, false}
      text == "null" -> :null
      true -> if n = Data.Numeral.numeral_read(text), do: {:num, Data.Numeral.numeral_text(n)}
    end
  end

  # A token in an error message, with its first 40 code points.
  @spec json_shown(String.t()) :: String.t()
  defp json_shown(token), do: Prelude.quoted(Prelude.take(40, token))

  @spec json_misplaced(String.t()) :: String.t()
  defp json_misplaced(token), do: "there's a #{json_shown(token)} where it can't be"

  # The number that four hexadecimal digits stand for, or `nil`.
  @spec json_hex(String.t()) :: non_neg_integer() | nil
  defp json_hex(digits) do
    if Prelude.size(digits) != 4 do
      nil
    else
      Enum.reduce(Text.Tables.codes(digits), 0, fn c, n ->
        if n do
          if Data.Numeral.digit?(c),
            do: n * 16 + max(c - 48, 0),
            else:
              if(65 <= c and c <= 70,
                do: n * 16 + max(c - 55, 0),
                else: if(97 <= c and c <= 102, do: n * 16 + max(c - 87, 0))
              )
        end
      end)
    end
  end

  # Adds what a piece stands for. Half a character on its own becomes U+FFFD.
  @spec json_spelled_write(JsonSpelled.t(), String.t()) :: JsonSpelled.t()
  defp json_spelled_write(s, piece) do
    %{
      s
      | text: Text.Growing.add(s.text, if(s.half == 0, do: piece, else: "�#{piece}")),
        open: false,
        half: 0
    }
  end

  # Reads the piece behind a backslash. Only its start belongs to the backslash.
  @spec json_spelled_escape(JsonSpelled.t(), String.t()) :: JsonSpelled.t()
  defp json_spelled_escape(s, piece) do
    simple = fn c -> json_spelled_write(s, "#{c}#{Prelude.drop(1, piece)}") end
    value = Prelude.take(1, piece)

    case value do
      "\"" ->
        simple.("\"")

      "\\" ->
        simple.("\\")

      "/" ->
        simple.("/")

      "n" ->
        simple.("\n")

      "r" ->
        simple.(Prelude.of_code(13))

      "t" ->
        simple.(Prelude.of_code(9))

      "b" ->
        simple.(Prelude.of_code(8))

      "f" ->
        simple.(Prelude.of_code(12))

      "u" ->
        rest = Prelude.drop(5, piece)

        case json_hex(Prelude.take(4, Prelude.drop(1, piece))) do
          nil ->
            %{s | wrong: "a \\u in a text needs four hexadecimal digits behind it"}

          n ->
            cond do
              55296 <= n and n < 56320 ->
                s = if s.half == 0, do: s, else: json_spelled_write(s, "")

                if rest == "",
                  do: %{s | open: false, half: n},
                  else: json_spelled_write(s, "�#{rest}")

              not (56320 <= n and n < 57344) ->
                json_spelled_write(s, "#{Prelude.of_code(n)}#{rest}")

              s.half == 0 ->
                json_spelled_write(s, "�#{rest}")

              true ->
                json_spelled_write(
                  %{s | half: 0},
                  Prelude.of_code(65536 + max(s.half - 55296, 0) * 1024 + max(n - 56320, 0)) <>
                    "#{rest}"
                )
            end
        end

      _ ->
        %{s | wrong: "a text has a backslash before #{json_shown(value)}, which has no meaning"}
    end
  end

  # Reads the next piece.
  @spec json_spelled_next(JsonSpelled.t(), String.t()) :: JsonSpelled.t()
  defp json_spelled_next(s, piece) do
    cond do
      s.wrong != "" -> s
      s.open -> json_spelled_escape(s, piece)
      piece == "\\" -> %{s | open: true}
      true -> json_spelled_write(s, piece)
    end
  end

  # What a token that starts with a quote stands for, and what's wrong with it. One of them is empty.
  @spec json_spelled(String.t()) :: {String.t(), String.t()}
  defp json_spelled(token) do
    size = Prelude.size(token)
    inner = Prelude.take(max(size - 2, 0), Prelude.drop(1, token))

    open =
      "a text doesn't end, or it has a line break or another control character in it. Write that like \\n"

    cond do
      size < 2 or Prelude.drop(max(size - 1, 0), token) != "\"" ->
        {"", open}

      String.contains?(inner, "\\") ->
        s =
          Enum.reduce(Prelude.pieces(inner, "\\"), %JsonSpelled{}, fn piece, s ->
            json_spelled_next(s, piece)
          end)

        cond do
          s.wrong != "" ->
            {"", s.wrong}

          s.open ->
            {"", open}

          true ->
            {Text.Growing.text(if(s.half == 0, do: s, else: json_spelled_write(s, "")).text), ""}
        end

      true ->
        {inner, ""}
    end
  end

  # Takes a text that is complete, which can be the name of a field.
  @spec json_reader_spell(JsonReader.t(), String.t()) :: JsonReader.t()
  defp json_reader_spell(r, text) do
    if json_reader_wants?(r) do
      json_reader_take(r, {:str, text})
    else
      case r.frames do
        [frame | outer] ->
          if r.expects == :name or r.expects == :name_or_end do
            %{r | expects: :colon, frames: [%{frame | name: text} | outer]}
          else
            json_reader_stop(r, "there's a text where it can't be")
          end

        [] ->
          json_reader_stop(r, "there's a text where it can't be")
      end
    end
  end

  # The end of the innermost list or object. `before` is what else could have come.
  @spec json_reader_leave(JsonReader.t(), boolean(), json_expects(), String.t()) :: JsonReader.t()
  defp json_reader_leave(r, is_list, before, token) do
    case r.frames do
      [frame | outer] ->
        if frame.is_list == is_list and (r.expects == before or r.expects == :comma_or_end) do
          json_reader_take(
            %{r | frames: outer},
            if(is_list,
              do: {:list, Enum.map(json_frame_fields(frame), &elem(&1, 1))},
              else: {:obj, json_frame_fields(frame)}
            )
          )
        else
          json_reader_stop(r, json_misplaced(token))
        end

      [] ->
        json_reader_stop(r, json_misplaced(token))
    end
  end

  # Takes a value that `token` stands for, if one can come here.
  @spec json_reader_value(JsonReader.t(), json(), String.t()) :: JsonReader.t()
  defp json_reader_value(r, json, token) do
    if json_reader_wants?(r) do
      json_reader_take(r, json)
    else
      json_reader_stop(r, json_misplaced(token))
    end
  end

  # Reads the next token.
  @spec json_reader_next(JsonReader.t(), String.t()) :: JsonReader.t()
  defp json_reader_next(r, token) do
    if r.wrong == "" do
      case token do
        ":" ->
          if r.expects == :colon do
            %{r | expects: :value}
          else
            json_reader_stop(r, json_misplaced(token))
          end

        "," ->
          if r.expects == :comma_or_end do
            %{
              r
              | expects:
                  if((f = List.first(r.frames)) != nil and f.is_list, do: :value, else: :name)
            }
          else
            json_reader_stop(r, json_misplaced(token))
          end

        "{" ->
          if json_reader_wants?(r) do
            json_reader_enter(r, false)
          else
            json_reader_stop(r, json_misplaced(token))
          end

        "}" ->
          json_reader_leave(r, false, :name_or_end, token)

        "[" ->
          if json_reader_wants?(r) do
            json_reader_enter(r, true)
          else
            json_reader_stop(r, json_misplaced(token))
          end

        "]" ->
          json_reader_leave(r, true, :value_or_end, token)

        _ ->
          if Prelude.take(1, token) == "\"" do
            case json_spelled(token) do
              {text, wrong} ->
                if wrong == "", do: json_reader_spell(r, text), else: json_reader_stop(r, wrong)
            end
          else
            case json_word(token) do
              nil ->
                trimmed = Prelude.trim(token)

                if trimmed == "" do
                  r
                else
                  case json_word(trimmed) do
                    nil ->
                      first = Prelude.code(trimmed)

                      json_reader_stop(
                        r,
                        "#{json_shown(trimmed)}" <>
                          if(Data.Numeral.digit?(first) or first == 45,
                            do:
                              " isn't written like a number in JSON, or it's too large or too small",
                            else: " isn't a value. Texts and names need double quotes"
                          )
                      )

                    json ->
                      json_reader_value(r, json, trimmed)
                  end
                end

              json ->
                json_reader_value(r, json, token)
            end
          end
      end
    else
      r
    end
  end

  # Where the first mistake is, for a text that has one: `line 3, character 14`.
  @spec json_place(String.t()) :: String.t()
  defp json_place(text) do
    case Enum.reduce(Prelude.tokens(text), {%JsonReader{}, {0, ""}}, fn token, x ->
           case x do
             {r, {before, last}} ->
               if r.wrong == "" do
                 {json_reader_next(r, token), {before + Prelude.size(last), token}}
               else
                 {r, {before, last}}
               end
           end
         end) do
      {_, {before, bad}} ->
        spaces = length(Enum.take_while(String.codepoints(bad), &(Prelude.trim(&1) == "")))
        lines = String.split(Prelude.take(before + spaces, text), "\n")

        "line #{length(lines)}, character " <>
          Integer.to_string(Prelude.size(List.last(lines) || "") + 1)
    end
  end

  @doc """
  Reads a JSON text.
  """
  @spec json_read(String.t()) :: json_reading()
  def json_read(text) do
    if json_longest() < Prelude.size(text) do
      {:wrong, "it has more than #{json_longest()} characters"}
    else
      r =
        Enum.reduce(Prelude.tokens(text), %JsonReader{}, fn token, r ->
          json_reader_next(r, token)
        end)

      cond do
        r.wrong != "" -> {:wrong, "#{r.wrong} (#{json_place(text)})"}
        r.expects == :nothing -> {:value, r.result}
        true -> {:wrong, "it ends too early"}
      end
    end
  end
end
