# Generated from core/ by `lake exe render`. Don't edit it.

alias DecorumAI.Core.Data
alias DecorumAI.Core.Locale
alias DecorumAI.Core.Text
alias DecorumAI.Core.Values
alias DecorumAI.Prelude

defmodule DecorumAI.Core.Values.Kinds do
  @moduledoc """
  # Kinds: how the model writes a value

  Each kind has a hint for the model, checks what the model has written, and gives the text that is said for it.
  """

  @typedoc """
  The kind of value that a question accepts.
  """
  # Any text. This is the default.
  @type kind ::
          :text
          # A number, such as `1250.5`.
          | :number
          # A whole number.
          | :integer
          | :yes_no
          # A yes or no with its own words for both, such as "it is faulty" and "it is not faulty".
          | {:yes_no_as, %{yes: Values.Languages.phrase(), no: Values.Languages.phrase()}}
          # A code with this many digits. The value is a text, because it can start with a zero. It's said digit by digit.
          | {:digits, non_neg_integer()}
          # A calendar day, like `2027-01-14`. With a locale, it's always said the way it's done there.
          | {:date, String.t() | nil}
          # A time of day in 24 hours, like `18:30`.
          | {:time, String.t() | nil}
          # A phone number with its country code. `home` is the country code of most users, like `+1`, for numbers without one.
          | {:phone, String.t() | nil}
          | :email
          # One of a few fixed values.
          | {:one_of, [String.t()]}
          # A kind whose code runs in the application.
          | {:custom, String.t()}

  @typedoc """
  What became of something that the model wrote.
  """
  # `data` is the value as JSON text, and `text` is said for it.
  @type read ::
          {:value, %{data: String.t(), text: String.t()}}
          # What's wrong, for the model.
          | {:problem, String.t()}
          # It doesn't fit, and the model is told the hint again.
          | :unfit
          # The code of the application has to read it. See `Values.Kinds.read_of_answer`.
          | :outside

  @spec quoted_value(String.t(), String.t()) :: read()
  defp quoted_value(value, text), do: {:value, %{data: Prelude.quoted(value), text: text}}

  # `text` as often as `times` says.
  @spec repeated(String.t(), non_neg_integer()) :: String.t()
  defp repeated(_text, 0), do: ""
  defp repeated(text, times), do: "#{text}#{repeated(text, times - 1)}"

  @doc """
  Tells the model how to write the value.
  """
  @spec kind_hint(kind()) :: String.t()
  def kind_hint(:text), do: ""
  def kind_hint(:number), do: "a number in digits"
  def kind_hint(:integer), do: "a whole number in digits"
  def kind_hint(:yes_no), do: "true or false"
  def kind_hint({:yes_no_as, _}), do: "true or false"

  def kind_hint({:digits, count}) do
    "#{count} digits, like " <> Prelude.take(count, repeated("1234567890", div(count, 10) + 1))
  end

  def kind_hint({:date, _}), do: "a day as YYYY-MM-DD"
  def kind_hint({:time, _}), do: "a time as HH:MM in 24 hours"

  def kind_hint({:phone, nil}) do
    "a phone number with its country code, like +13125550100. If the country is clear, do not ask them for the code"
  end

  def kind_hint({:phone, home}) when not is_nil(home) do
    "a phone number in digits, only those that they have given. Without a country code it is one of #{home}" <>
      ", so do not ask them for that one"
  end

  def kind_hint(:email), do: "an email address"
  def kind_hint({:one_of, values}), do: "one of: " <> Enum.join(values, ", ")
  def kind_hint({:custom, hint}), do: hint

  # The parts of a number that is written like `-1,250.50`, or `nil`.
  @spec number_parts(String.t()) :: {boolean(), {[String.t()], String.t()}} | nil
  defp number_parts(written) do
    negative = Prelude.take(1, written) == "-"

    case String.split(if(negative, do: Prelude.drop(1, written), else: written), ".") do
      [whole] -> {negative, {String.split(whole, ","), "0"}}
      [whole, part] -> {negative, {String.split(whole, ","), part}}
      _ -> nil
    end
  end

  # Whether the commas are only between thousands.
  @spec in_thousands?([String.t()]) :: boolean()
  defp in_thousands?([first | rest]) do
    rest == [] or (Prelude.size(first) <= 3 and Enum.all?(rest, &(Prelude.size(&1) == 3)))
  end

  defp in_thousands?([]), do: false

  # Reads a number. `1,250.50` is fine, but `1,5` is refused, because the comma could mean two things.
  @spec read_number(String.t()) :: read()
  defp read_number(written) do
    case number_parts(written) do
      nil ->
        :unfit

      {negative, {groups, part}} ->
        cond do
          not Enum.all?(groups, &Data.Numeral.only_digits?(&1)) or
              not Data.Numeral.only_digits?(part) ->
            :unfit

          in_thousands?(groups) ->
            n = Data.Numeral.numeral_of(negative, Enum.join(groups), part, 0, 0)

            if 15 < max(Prelude.size(n.digits), n.up) do
              {:problem, "it has more than 15 digits, which is too many for a number"}
            else
              {:value, %{data: Data.Numeral.numeral_text(n), text: Data.Numeral.numeral_text(n)}}
            end

          length(groups) == 2 and not String.contains?(written, ".") ->
            {:problem,
             "the comma could mean two things, so write a point before decimals and nothing between thousands"}

          true ->
            :unfit
        end
    end
  end

  # Reads a whole number.
  @spec read_integer(String.t()) :: read()
  defp read_integer(written) do
    value = read_number(written)

    case value do
      {:value, %{data: data, text: text}} ->
        if String.contains?(data, ".") or String.contains?(data, "e") do
          {:problem, "it has to be a whole number, without decimals"}
        else
          {:value, %{data: data, text: text}}
        end

      _ ->
        value
    end
  end

  # Without the spaces and those characters that are only there to make it easier to read.
  @spec without_marks(String.t(), String.t()) :: String.t()
  defp without_marks(written, marks) do
    String.codepoints(written)
    |> Enum.reject(fn c -> Prelude.has?(marks, c) or Text.Tables.blank?(Prelude.code(c)) end)
    |> Enum.join()
  end

  # Reads exactly `count` digits, such as those of a PIN.
  @spec read_digits(non_neg_integer(), String.t()) :: read()
  defp read_digits(count, written) do
    value = without_marks(written, "-")

    cond do
      not Data.Numeral.only_digits?(value) ->
        :unfit

      Prelude.size(value) != count ->
        {:problem, "it has #{Prelude.size(value)} digits, not #{count}"}

      true ->
        quoted_value(value, Enum.join(String.codepoints(value), " "))
    end
  end

  # Reads `true` or `false`. `yes` and `no` are what's said for them.
  @spec read_yes_no(String.t(), String.t(), String.t()) :: read()
  defp read_yes_no(yes, no, written) do
    word = String.downcase(written, :ascii)

    cond do
      word == "true" -> {:value, %{data: "true", text: yes}}
      word == "false" -> {:value, %{data: "false", text: no}}
      true -> :unfit
    end
  end

  # Reads one of `values`. Capital and small letters are the same here.
  @spec read_one_of([String.t()], String.t()) :: read()
  defp read_one_of(values, written) do
    case Enum.find(values, fn value ->
           Text.Tables.lower(Text.Tables.strip(value)) == Text.Tables.lower(written)
         end) do
      nil -> :unfit
      value -> quoted_value(value, value)
    end
  end

  # Reads `2027-01-14`, `Thu 2027-01-14` or `Thursday, 2027-01-14`.
  @spec read_date(Locale.t(), String.t()) :: read()
  defp read_date(l, written) do
    size = Prelude.size(written)
    name = Prelude.take(max(size - 10, 0), written)
    value = Prelude.drop(max(size - 10, 0), written)
    named = String.downcase(name, :ascii)

    letters =
      String.codepoints(named)
      |> Enum.take_while(fn c -> Values.Locale.locale_ascii_letter?(Prelude.code(c)) end)
      |> Enum.join()

    case Values.Day.day_read(value) do
      nil ->
        :unfit

      day ->
        cond do
          not (name == "" or
                   (3 <= Prelude.size(letters) and
                      Prelude.drop(Prelude.size(letters), named) in [" ", ". ", ", ", "., "])) ->
            :unfit

          Values.Day.day_exists?(day) ->
            right = Values.Day.day_weekday_name(day)

            case if name == "",
                   do: right,
                   else:
                     Enum.find(Values.Day.weekdays(), fn w ->
                       Prelude.take(Prelude.size(letters), String.downcase(w, :ascii)) == letters
                     end) do
              nil ->
                :unfit

              weekday ->
                if weekday == right do
                  quoted_value(value, Values.Locale.locale_day_text(l, day))
                else
                  {:problem, "#{value} is a #{right}, not a #{weekday}"}
                end
            end

          true ->
            {:problem, "there is no #{value} in the calendar"}
        end
    end
  end

  # Reads a time of day such as `19:00` or `7:30`.
  @spec read_time(Locale.t(), String.t()) :: read()
  defp read_time(l, written) do
    value = if Prelude.take(1, Prelude.drop(1, written)) == ":", do: "0#{written}", else: written

    case Values.Day.minute_in(value) do
      nil ->
        :unfit

      minute ->
        quoted_value(
          value,
          Enum.map_join(String.codepoints(Values.Locale.locale_time_text(l, minute)), "", fn c ->
            if Text.Tables.blank?(Prelude.code(c)), do: " ", else: c
          end)
        )
    end
  end

  # The digits without the first one that is only dialed within the country. In Italy, it's a part of the number.
  @spec without_trunk(String.t(), String.t()) :: String.t()
  defp without_trunk(home, digits) do
    first = Prelude.take(1, digits)

    cond do
      home == "+1" ->
        if first == "1" and Prelude.size(digits) == 11, do: Prelude.drop(1, digits), else: digits

      home != "+39" and first == "0" ->
        Prelude.drop(1, digits)

      true ->
        digits
    end
  end

  # `home` is a country code like `+1`, or empty. `quote` has the words of the user that the number was taken from.
  @spec read_phone(String.t(), String.t(), String.t()) :: read()
  defp read_phone(home, written, quote) do
    bare = without_marks(written, "().-")
    given = if Prelude.take(2, bare) == "00", do: "+#{Prelude.drop(2, bare)}", else: bare

    value =
      if home == "" or not Data.Numeral.only_digits?(given) do
        given
      else
        "#{home}#{without_trunk(home, given)}"
      end

    size = Prelude.size(value)

    said =
      without_trunk(
        home,
        String.codepoints(quote)
        |> Enum.filter(&Data.Numeral.digit?(Prelude.code(&1)))
        |> Enum.join()
      )

    ends =
      Prelude.size(said) <= size and
        Prelude.drop(max(size - Prelude.size(said), 0), value) == said

    added =
      if 7 <= Prelude.size(said) and ends do
        max(max(size - 1, 0) - Prelude.size(said), 0)
      else
        0
      end

    is_number =
      Prelude.take(1, value) == "+" and Data.Numeral.only_digits?(Prelude.drop(1, value))

    cond do
      if(home == "", do: 3, else: max(Prelude.size(home) - 1, 0)) < added ->
        {:problem,
         "they have only said #{said}" <>
           ", so ask them for the rest, like the area code. Add no digit that they have not said"}

      not is_number ->
        :unfit

      Prelude.take(2, value) == "+1" and size != 12 ->
        {:problem,
         "it has #{max(size - 2, 0)} digits, not 10" <>
           if(size == 9, do: ". The area code is missing, so ask them for it", else: "")}

      size < 9 or 16 < size ->
        {:problem,
         "it has #{max(size - 1, 0)} digits, and with its country code a phone number has 8 to 15"}

      Prelude.take(2, value) == "+0" ->
        :unfit

      true ->
        national = Prelude.drop(2, value)

        quoted_value(
          value,
          if(Prelude.take(2, value) == "+1",
            do:
              "#{Prelude.take(3, national)}-#{Prelude.take(3, Prelude.drop(3, national))}-#{Prelude.drop(6, national)}",
            else: value
          )
        )
    end
  end

  # One `@` with something in front, and at least two parts with points between them behind it.
  @spec read_email(String.t()) :: read()
  defp read_email(written) do
    case String.split(written, "@") do
      [name, host] ->
        parts = String.split(host, ".")

        if Prelude.size(written) <= 254 and name != "" and
             not Enum.any?(Text.Tables.codes(written), &Text.Tables.blank?(&1)) and
             1 < length(parts) and Enum.all?(parts, &(&1 != "")) do
          quoted_value(written, written)
        else
          :unfit
        end

      _ ->
        :unfit
    end
  end

  @doc """
  Turns what the model wrote into a value and the text for it. `language` is the one that the user speaks, or empty if the agent has none. `quote` has the user's
  words that the model took the value from, as `Text.Words.plain` gives them.
  """
  @spec kind_read(kind(), String.t(), String.t(), String.t()) :: read()
  def kind_read(kind, language, written, quote) do
    value = Text.Tables.strip(written)

    locale = fn own ->
      Values.Locale.locale_of(own || if(language == "", do: "en-US", else: language))
    end

    case kind do
      :text ->
        if value == "", do: :unfit, else: quoted_value(value, value)

      :number ->
        read_number(value)

      :integer ->
        read_integer(value)

      :yes_no ->
        read_yes_no("yes", "no", value)

      {:yes_no_as, %{yes: yes, no: no}} ->
        read_yes_no(
          Values.Languages.phrase_text_in(yes, language),
          Values.Languages.phrase_text_in(no, language),
          value
        )

      {:digits, count} ->
        read_digits(count, value)

      {:date, own} ->
        read_date(locale.(own), value)

      {:time, own} ->
        read_time(locale.(own), value)

      {:phone, home} ->
        read_phone(home || "", value, quote)

      :email ->
        read_email(value)

      {:one_of, values} ->
        read_one_of(values, value)

      {:custom, _} ->
        :outside
    end
  end

  @doc """
  What the code of a custom kind has answered: `{ "value": …, "text": "…" }`, `{ "problem": "…" }`, or `null` if it doesn't fit. Anything else counts as `null`.
  """
  @spec read_of_answer(Data.Json.json()) :: read()
  def read_of_answer(answer) do
    value = Data.Json.json_get(answer, "problem")
    value2 = Data.Json.json_get(answer, "value")
    value3 = Prelude.map_some(Data.Json.json_get(answer, "text"), &Data.Json.json_as_text/1)

    case {value, value2, value3} do
      {{:str, why}, _, _} ->
        {:problem, why}

      {_, found, text} when not is_nil(found) and not is_nil(text) ->
        {:value, %{data: Data.Json.json_text(found), text: text}}

      {_, _, _} ->
        :unfit
    end
  end

  @doc """
  What the value of a kind looks like, in a message to the author of an agent.
  """
  @spec kind_form(kind()) :: String.t()
  def kind_form(:text), do: "text"
  def kind_form(:number), do: "a number"
  def kind_form(:integer), do: "a whole number"
  def kind_form(:yes_no), do: "true or false"
  def kind_form({:yes_no_as, _}), do: "true or false"
  def kind_form({:date, _}), do: "a day like 2026-12-26"
  def kind_form({:time, _}), do: "a time like 18:30"
  def kind_form({:phone, _}), do: "a phone number like +13125550100"
  def kind_form(:email), do: "an email address"

  def kind_form({:one_of, values}) do
    Text.Lines.either(Enum.map(values, &Prelude.quoted(&1)))
  end

  def kind_form(kind), do: kind_hint(kind)

  @doc """
  Whether a fact of this kind can have exactly this value. The values of custom kinds aren't checked.
  """
  @spec kind_accepts?(kind(), Data.Json.json()) :: boolean()
  def kind_accepts?({:custom, _}, _value), do: true
  def kind_accepts?(:yes_no, {:bool, _}), do: true
  def kind_accepts?({:yes_no_as, _}, {:bool, _}), do: true
  def kind_accepts?(:number, {:num, _}), do: true
  def kind_accepts?(:integer, {:num, _} = value), do: Data.Json.json_as_int(value) != nil
  def kind_accepts?(:yes_no, _value), do: false
  def kind_accepts?({:yes_no_as, _}, _value), do: false
  def kind_accepts?(:number, _value), do: false
  def kind_accepts?(:integer, _value), do: false
  def kind_accepts?({:one_of, values}, {:str, written}), do: written in values

  def kind_accepts?(kind, {:str, written} = value) do
    case kind_read(kind, "", written, "") do
      {:value, %{data: data}} -> data == Data.Json.json_text(value)
      _ -> false
    end
  end

  def kind_accepts?(_kind, _value), do: false

  @doc """
  The locale of a date or a time that is always said the same way.
  """
  @spec kind_locale(kind()) :: String.t() | nil
  def kind_locale({:date, locale}), do: locale
  def kind_locale({:time, locale}), do: locale
  def kind_locale(_kind), do: nil

  @doc """
  What's wrong with a kind, or `nil`.
  """
  @spec kind_fault(kind()) :: String.t() | nil
  def kind_fault({:phone, home}) when not is_nil(home) do
    digits = Prelude.drop(1, home)

    if Prelude.take(1, home) == "+" and Data.Numeral.only_digits?(digits) and
         Prelude.size(digits) <= 3 and Prelude.take(1, digits) != "0" do
      nil
    else
      ~s(a country code looks like "+1" or "+44", but this one is "#{home}")
    end
  end

  def kind_fault(kind) do
    if locale = kind_locale(kind) do
      if Values.Locale.locale_known?(locale),
        do: nil,
        else: "there's no locale #{Prelude.quoted(locale)}. Write it like de-DE"
    end
  end

  @doc """
  Reads a kind the way it's written in an agent: `"date"`, `{ "digits": 6 }`, `{ "oneOf": ["garden", "bar"] }`.
  """
  @spec kind_of_json(Data.Json.json()) :: kind() | nil
  def kind_of_json({:str, "text"}), do: :text
  def kind_of_json({:str, "number"}), do: :number
  def kind_of_json({:str, "integer"}), do: :integer
  def kind_of_json({:str, "yesNo"}), do: :yes_no
  def kind_of_json({:str, "date"}), do: {:date, nil}
  def kind_of_json({:str, "time"}), do: {:time, nil}
  def kind_of_json({:str, "phone"}), do: {:phone, nil}
  def kind_of_json({:str, "email"}), do: :email

  def kind_of_json({:obj, [{"digits", {:num, count}}]}) do
    if Data.Numeral.only_digits?(count) and Prelude.size(count) <= 3 and count != "0" do
      {:digits, Data.Numeral.digits_of(count)}
    end
  end

  def kind_of_json({:obj, [{"date", {:str, locale}}]}), do: {:date, locale}
  def kind_of_json({:obj, [{"time", {:str, locale}}]}), do: {:time, locale}
  def kind_of_json({:obj, [{"phone", {:str, home}}]}), do: {:phone, home}

  def kind_of_json({:obj, [{"yesNo", {:list, [yes, no]}}]}) do
    if yes2 = Values.Languages.phrase_of_json(yes) do
      if no2 = Values.Languages.phrase_of_json(no), do: {:yes_no_as, %{yes: yes2, no: no2}}
    end
  end

  def kind_of_json({:obj, [{"oneOf", {:list, values}}]}) do
    texts = values |> Enum.map(&Data.Json.json_as_text/1) |> Enum.reject(&is_nil/1)
    if length(texts) == length(values), do: {:one_of, texts}
  end

  def kind_of_json({:obj, [{"custom", {:str, hint}}]}), do: {:custom, hint}
  def kind_of_json(_json), do: nil

  @doc """
  The same, the other way round.
  """
  @spec kind_json(kind()) :: Data.Json.json()
  def kind_json(:text), do: {:str, "text"}
  def kind_json(:number), do: {:str, "number"}
  def kind_json(:integer), do: {:str, "integer"}
  def kind_json(:yes_no), do: {:str, "yesNo"}

  def kind_json({:yes_no_as, %{yes: yes, no: no}}) do
    {:obj,
     [{"yesNo", {:list, [Values.Languages.phrase_json(yes), Values.Languages.phrase_json(no)]}}]}
  end

  def kind_json({:digits, count}), do: {:obj, [{"digits", {:num, Integer.to_string(count)}}]}
  def kind_json({:date, locale}), do: kind_json_with("date", locale)
  def kind_json({:time, locale}), do: kind_json_with("time", locale)
  def kind_json({:phone, home}), do: kind_json_with("phone", home)
  def kind_json(:email), do: {:str, "email"}

  def kind_json({:one_of, values}) do
    {:obj, [{"oneOf", {:list, Enum.map(values, &{:str, &1})}}]}
  end

  def kind_json({:custom, hint}), do: {:obj, [{"custom", {:str, hint}}]}

  @spec kind_json_with(String.t(), String.t() | nil) :: Data.Json.json()
  defp kind_json_with(name, more) do
    if more, do: {:obj, [{name, {:str, more}}]}, else: {:str, name}
  end
end
