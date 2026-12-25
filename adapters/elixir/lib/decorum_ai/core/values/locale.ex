# Generated from core/ by `lake exe render`. Don't edit it.

alias DecorumAI.Core.Data
alias DecorumAI.Core.Day
alias DecorumAI.Core.Locale
alias DecorumAI.Core.Moment
alias DecorumAI.Core.Text
alias DecorumAI.Core.Values
alias DecorumAI.Prelude

defmodule DecorumAI.Core.Locale do
  @moduledoc """
  How a locale writes dates and times. In the patterns, names in braces stand for the parts, such as `{E}, {M} {d}, {y}`.
  """

  defstruct weekdays: [],
            months: [],
            date: "",
            both: "",
            time: "",
            periods: [],
            zero: 48,
            calendar: ""

  @type t :: %__MODULE__{
          weekdays: [String.t()],
          months: [String.t()],
          date: String.t(),
          # A date `{1}` with a time `{0}`.
          both: String.t(),
          time: String.t(),
          # What `{a}` stands for: the two halves of the day, or each hour of it.
          periods: [String.t()],
          # The code point of the digit 0. The other digits follow it.
          zero: non_neg_integer(),
          calendar: String.t()
        }
end

defmodule DecorumAI.Core.Values.Locale do
  @moduledoc """
  # How dates and times are said in each language

  The names and patterns are from CLDR. `Tables/make.ts` writes them into the tables. A locale that isn't in them is refused, because
  otherwise a typing mistake would make an agent say dates in another language.
  """

  @locale_locale_table_file Path.join(__DIR__, "../tables/locale_locale_table.txt")
  @external_resource @locale_locale_table_file
  @locale_locale_table File.read!(@locale_locale_table_file)

  @doc """
  A line for each locale that differs from the one above it: the lines of its names and patterns, its digit for 0, and its calendar.
  """
  @spec locale_locale_table() :: String.t()
  def locale_locale_table(), do: @locale_locale_table

  @locale_weekday_table_file Path.join(__DIR__, "../tables/locale_weekday_table.txt")
  @external_resource @locale_weekday_table_file
  @locale_weekday_table File.read!(@locale_weekday_table_file)

  @spec locale_weekday_table() :: String.t()
  def locale_weekday_table(), do: @locale_weekday_table

  @locale_month_table_file Path.join(__DIR__, "../tables/locale_month_table.txt")
  @external_resource @locale_month_table_file
  @locale_month_table File.read!(@locale_month_table_file)

  @spec locale_month_table() :: String.t()
  def locale_month_table(), do: @locale_month_table

  @locale_pattern_table_file Path.join(__DIR__, "../tables/locale_pattern_table.txt")
  @external_resource @locale_pattern_table_file
  @locale_pattern_table File.read!(@locale_pattern_table_file)

  @spec locale_pattern_table() :: String.t()
  def locale_pattern_table(), do: @locale_pattern_table

  @locale_alias_table_file Path.join(__DIR__, "../tables/locale_alias_table.txt")
  @external_resource @locale_alias_table_file
  @locale_alias_table File.read!(@locale_alias_table_file)

  @spec locale_alias_table() :: String.t()
  def locale_alias_table(), do: @locale_alias_table

  @locale_name_table_file Path.join(__DIR__, "../tables/locale_name_table.txt")
  @external_resource @locale_name_table_file
  @locale_name_table File.read!(@locale_name_table_file)

  @doc """
  A line like `es=Spanish=español` for each language, and for those tags that have a name of their own. It also has languages for which we don't
  know how to say a date, such as Haitian Creole.
  """
  @spec locale_name_table() :: String.t()
  def locale_name_table(), do: @locale_name_table

  @doc """
  What a line of a table has behind `name` and `mark`.
  """
  @spec line_for(String.t(), String.t(), String.t()) :: String.t() | nil
  def line_for(table, name, mark) do
    case Prelude.split("\n#{table}", "\n#{name}#{mark}") do
      [_, rest | _] -> List.first(String.split(rest, "\n"))
      _ -> nil
    end
  end

  # A line by its number.
  @spec line_at(String.t(), String.t()) :: String.t()
  defp line_at(table, n) do
    String.split(table, "\n") |> Enum.drop(Data.Numeral.digits_of(n)) |> List.first() || ""
  end

  @spec locale_ascii_letter?(non_neg_integer()) :: boolean()
  def locale_ascii_letter?(c), do: (65 <= c and c <= 90) or (97 <= c and c <= 122)

  @spec locale_only_letters?(String.t(), non_neg_integer()) :: boolean()
  def locale_only_letters?(text, length) do
    Prelude.size(text) == length and Enum.all?(Text.Tables.codes(text), &locale_ascii_letter?/1)
  end

  @spec locale_upper(String.t()) :: String.t()
  defp locale_upper(text) do
    Enum.map_join(Text.Tables.codes(text), "", fn c ->
      Prelude.of_code(if 97 <= c and c <= 122, do: max(c - 32, 0), else: c)
    end)
  end

  @spec locale_aliased(String.t()) :: String.t()
  defp locale_aliased(name), do: line_for(locale_alias_table(), name, "=") || name

  @doc """
  A language tag in its usual form: `EN-us` is `en-US`, and `iw` is `he`. Returns `nil` for anything that has more than a language, a
  script and a region, and for languages that aren't in the tables.
  """
  @spec locale_usual(String.t()) :: String.t() | nil
  def locale_usual(written) do
    case String.split(written, "-") do
      [] ->
        nil

      [language | rest] ->
        if locale_only_letters?(language, 2) or locale_only_letters?(language, 3) do
          is_script = &locale_only_letters?(&1, 4)

          is_region = fn part ->
            locale_only_letters?(part, 2) or
              (Prelude.size(part) == 3 and Data.Numeral.only_digits?(part))
          end

          script =
            if(part = List.first(rest),
              do:
                if(is_script.(part),
                  do:
                    "#{locale_upper(Prelude.take(1, part))}#{String.downcase(Prelude.drop(1, part), :ascii)}"
                )
            ) || ""

          rest = if script == "", do: rest, else: Enum.drop(rest, 1)

          region =
            if(part = List.first(rest),
              do: if(is_region.(part), do: locale_aliased(locale_upper(part)))
            ) || ""

          if if(region == "", do: rest, else: Enum.drop(rest, 1)) == [] do
            known = String.split(locale_aliased(String.downcase(language, :ascii)), "-")
            language = List.first(known) || ""

            script =
              if script == "", do: known |> Enum.drop(1) |> List.first() || "", else: script

            tag = [language, script, region] |> Enum.reject(&(&1 == "")) |> Enum.join("-")
            if line_for(locale_name_table(), language, "="), do: tag
          end
        end
    end
  end

  @doc """
  The same, under the name that it has in the tables: `zh-TW` is `zh-Hant-TW` there.
  """
  @spec locale_tag_of(String.t()) :: String.t() | nil
  def locale_tag_of(written) do
    if tag = locale_usual(written), do: line_for(locale_alias_table(), tag, ">") || tag
  end

  @doc """
  A tag and the ones above it, the longest first: `zh-Hant-TW`, `zh-Hant`, `zh`.
  """
  @spec locale_above(String.t()) :: [String.t()]
  def locale_above(tag) do
    value = String.split(tag, "-")

    case value do
      [a, b, c] -> ["#{a}-#{b}-#{c}", "#{a}-#{b}", a]
      [a, b] -> ["#{a}-#{b}", a]
      _ -> value
    end
  end

  # The locale for a language tag, such as `en`, `de-CH` or `zh-Hant-TW`, or `nil` if there's no such locale. A region that has no
  # data of its own gets that of the language.
  @spec locale_find(String.t()) :: Locale.t() | nil
  defp locale_find(tag) do
    case locale_tag_of(tag) do
      nil ->
        nil

      tag2 ->
        case Enum.find_value(locale_above(tag2), &line_for(locale_locale_table(), &1, " ")) do
          nil ->
            nil

          line ->
            case String.split(line, " ") do
              [days, months, date, both, time, periods, zero, calendar] ->
                %Locale{
                  weekdays: String.split(line_at(locale_weekday_table(), days), "|"),
                  months: String.split(line_at(locale_month_table(), months), "|"),
                  date: line_at(locale_pattern_table(), date),
                  both: line_at(locale_pattern_table(), both),
                  time: line_at(locale_pattern_table(), time),
                  periods: String.split(line_at(locale_pattern_table(), periods), "|"),
                  zero: Data.Numeral.digits_of(zero),
                  calendar: calendar
                }

              _ ->
                nil
            end
        end
    end
  end

  @doc """
  Whether there is such a locale, so that dates and times can be said in it.
  """
  @spec locale_known?(String.t()) :: boolean()
  def locale_known?(tag), do: locale_find(tag) != nil

  @doc """
  The locale for a tag that has been checked. For others, it's American English.
  """
  @spec locale_of(String.t()) :: Locale.t()
  def locale_of(tag), do: locale_find(tag) || (locale_find("en-US") || %Locale{})

  # The number of the first day of a year in the calendar of Iran and Afghanistan, as in `Values.Day.day_number`. The leap years repeat after 33 years.
  @spec locale_persian_year(non_neg_integer()) :: non_neg_integer()
  defp locale_persian_year(year), do: 227_200 + 365 * max(year - 1, 0) + div(8 * year + 21, 33)

  # The year, the month and the day in the calendar of the locale.
  @spec locale_in_calendar(Locale.t(), Day.t()) :: Day.t()
  defp locale_in_calendar(l, d) do
    cond do
      l.calendar == "buddhist" ->
        %{d | year: d.year + 543}

      l.calendar != "persian" or d.year < 623 ->
        d

      true ->
        number = Values.Day.day_number(d)
        guess = max(d.year - 621, 0)
        year = if locale_persian_year(guess) <= number, do: guess, else: max(guess - 1, 0)
        n = max(number - locale_persian_year(year), 0)

        if n < 186 do
          %Day{year: year, month: div(n, 31) + 1, day: rem(n, 31) + 1}
        else
          %Day{year: year, month: div(max(n - 186, 0), 30) + 7, day: rem(max(n - 186, 0), 30) + 1}
        end
    end
  end

  # A number in the digits of the locale.
  @spec locale_number(Locale.t(), String.t()) :: String.t()
  defp locale_number(l, text) do
    Enum.map_join(Text.Tables.codes(text), "", &Prelude.of_code(max(&1 - 48, 0) + l.zero))
  end

  @spec locale_fill(String.t(), [{String.t(), String.t()}]) :: String.t()
  defp locale_fill(pattern, values) do
    Enum.reduce(values, pattern, fn x, text ->
      case x do
        {name, value} -> Enum.join(Prelude.split(text, "{#{name}}"), value)
      end
    end)
  end

  @spec locale_nth([String.t()], non_neg_integer()) :: String.t()
  defp locale_nth(texts, n), do: texts |> Enum.drop(n) |> List.first() || ""

  @doc """
  A day in words: `Thursday, January 14, 2027`.
  """
  @spec locale_day_text(Locale.t(), Day.t()) :: String.t()
  def locale_day_text(l, d) do
    there = locale_in_calendar(l, d)

    locale_fill(l.date, [
      {"E", locale_nth(l.weekdays, Values.Day.day_weekday(d))},
      {"M", locale_nth(l.months, max(there.month - 1, 0))},
      {"y", locale_number(l, Integer.to_string(there.year))},
      {"d", locale_number(l, Integer.to_string(there.day))},
      {"dd", locale_number(l, Values.Day.padded(2, there.day))}
    ])
  end

  @doc """
  A time of day: `6:05 PM`. `minute` counts from midnight.
  """
  @spec locale_time_text(Locale.t(), non_neg_integer()) :: String.t()
  def locale_time_text(l, minute) do
    hour = div(minute, 60)
    short = if rem(hour, 12) == 0, do: 12, else: rem(hour, 12)
    minute = rem(minute, 60)

    locale_fill(l.time, [
      {"a", locale_nth(l.periods, if(length(l.periods) == 24, do: hour, else: div(hour, 12)))},
      {"h", locale_number(l, Integer.to_string(short))},
      {"hh", locale_number(l, Values.Day.padded(2, short))},
      {"H", locale_number(l, Integer.to_string(hour))},
      {"HH", locale_number(l, Values.Day.padded(2, hour))},
      {"m", locale_number(l, Integer.to_string(minute))},
      {"mm", locale_number(l, Values.Day.padded(2, minute))}
    ])
  end

  @doc """
  A day, with the time if there is one: `Thursday, January 14, 2027 at 6:05 PM`.
  """
  @spec locale_moment_text(Locale.t(), Moment.t()) :: String.t()
  def locale_moment_text(l, m) do
    case m.minute do
      nil ->
        locale_day_text(l, m.day)

      minute ->
        locale_fill(l.both, [{"1", locale_day_text(l, m.day)}, {"0", locale_time_text(l, minute)}])
    end
  end
end
