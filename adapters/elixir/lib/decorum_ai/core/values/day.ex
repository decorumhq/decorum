# Generated from core/ by `lake exe render`. Don't edit it.

alias DecorumAI.Core.Data
alias DecorumAI.Core.Day
alias DecorumAI.Core.Moment
alias DecorumAI.Prelude

defmodule DecorumAI.Core.Day do
  @moduledoc """
  A day in the Gregorian calendar.
  """

  @enforce_keys [:year, :month, :day]
  defstruct [:year, :month, :day]

  @type t :: %__MODULE__{
          year: non_neg_integer(),
          month: non_neg_integer(),
          day: non_neg_integer()
        }
end

defmodule DecorumAI.Core.Moment do
  @moduledoc """
  A day, and perhaps the time in minutes since midnight.
  """

  @enforce_keys [:day]
  defstruct [:day, minute: nil]

  @type t :: %__MODULE__{day: Day.t(), minute: non_neg_integer() | nil}
end

defmodule DecorumAI.Core.Values.Day do
  @moduledoc """
  # Days and times

  A day is a year, a month and a day of the month in our calendar, which is also used for the time before it was introduced. The clock and the
  time zone come from the adapter: it passes the local date and time, or milliseconds with the offset of the time zone.
  """

  @doc """
  A number with at least `width` digits.
  """
  @spec padded(non_neg_integer(), non_neg_integer()) :: String.t()
  def padded(width, n) do
    text = Integer.to_string(n)
    "#{Data.Numeral.zeros(max(width - Prelude.size(text), 0))}#{text}"
  end

  @doc """
  `2027-01-14`
  """
  @spec day_text(Day.t()) :: String.t()
  def day_text(d), do: "#{padded(4, d.year)}-#{padded(2, d.month)}-#{padded(2, d.day)}"

  @doc """
  How many days come before this one, counted from March 1 of the year 0. The year starts in March here, so that February 29 is its last
  day.
  """
  @spec day_number(Day.t()) :: non_neg_integer()
  def day_number(d) do
    year = if d.month <= 2, do: max(d.year - 1, 0), else: d.year
    month = if d.month <= 2, do: d.month + 9, else: max(d.month - 3, 0)

    max(
      max(year * 365 + div(year, 4) - div(year, 100), 0) + div(year, 400) +
        div(month * 153 + 2, 5) + d.day - 1,
      0
    )
  end

  # The day with this number.
  @spec day_of_number(non_neg_integer()) :: Day.t()
  defp day_of_number(n) do
    rest = rem(n, 146_097)

    year =
      div(max(max(rest - div(rest, 1460), 0) + div(rest, 36524) - div(rest, 146_096), 0), 365)

    in_year = max(rest - max(365 * year + div(year, 4) - div(year, 100), 0), 0)
    from_march = div(5 * in_year + 2, 153)
    month = if from_march < 10, do: from_march + 3, else: max(from_march - 9, 0)

    %Day{
      year: div(n, 146_097) * 400 + year + if(month <= 2, do: 1, else: 0),
      month: month,
      day: max(in_year - div(153 * from_march + 2, 5), 0) + 1
    }
  end

  # The day that comes `days` later.
  @spec day_after(Day.t(), non_neg_integer()) :: Day.t()
  defp day_after(d, days), do: day_of_number(day_number(d) + days)

  @doc """
  Whether this day exists. There's no year 0.
  """
  @spec day_exists?(Day.t()) :: boolean()
  def day_exists?(d) do
    d.year > 0 and d.day != 0 and d.month <= 12 and d.month != 0 and
      day_of_number(day_number(d)) == d
  end

  @doc """
  0 for Sunday.
  """
  @spec day_weekday(Day.t()) :: non_neg_integer()
  def day_weekday(d), do: rem(day_number(d) + 3, 7)

  @doc """
  The English names, starting with Sunday.
  """
  @spec weekdays() :: [String.t()]
  def weekdays() do
    ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]
  end

  @doc """
  The English name of the weekday.
  """
  @spec day_weekday_name(Day.t()) :: String.t()
  def day_weekday_name(d), do: weekdays() |> Enum.drop(day_weekday(d)) |> List.first() || ""

  @doc """
  A day the way it's shown to the model, which can also write it like this: `Thu 2027-01-14`.
  """
  @spec day_short(Day.t()) :: String.t()
  def day_short(d), do: "#{Prelude.take(3, day_weekday_name(d))} #{day_text(d)}"

  @doc """
  Reads `2027-01-14`. The day may not exist. Returns `nil` if it's written in another way.
  """
  @spec day_read(String.t()) :: Day.t() | nil
  def day_read(written) do
    case String.split(written, "-") do
      [year, month, day] ->
        if Prelude.size(year) == 4 and Prelude.size(month) == 2 and Prelude.size(day) == 2 and
             Data.Numeral.only_digits?(year) and Data.Numeral.only_digits?(month) and
             Data.Numeral.only_digits?(day) do
          %Day{
            year: Data.Numeral.digits_of(year),
            month: Data.Numeral.digits_of(month),
            day: Data.Numeral.digits_of(day)
          }
        end

      _ ->
        nil
    end
  end

  @doc """
  Reads `18:05` as minutes since midnight.
  """
  @spec minute_in(String.t()) :: non_neg_integer() | nil
  def minute_in(written) do
    case String.split(written, ":") do
      [hour, minute] ->
        if Prelude.size(hour) == 2 and Prelude.size(minute) == 2 and
             Data.Numeral.only_digits?(hour) and Data.Numeral.only_digits?(minute) and
             Data.Numeral.digits_of(hour) < 24 and Data.Numeral.digits_of(minute) < 60 do
          Data.Numeral.digits_of(hour) * 60 + Data.Numeral.digits_of(minute)
        end

      _ ->
        nil
    end
  end

  # `18:05`
  @spec minute_text(non_neg_integer()) :: String.t()
  defp minute_text(minute), do: "#{padded(2, div(minute, 60))}:#{padded(2, rem(minute, 60))}"

  @doc """
  Reads a local date like `2026-12-22`, or a date and time like `2026-12-22T18:00`.
  """
  @spec moment_read(String.t()) :: Moment.t() | nil
  def moment_read(written) do
    day = fn text -> if day = day_read(text), do: if(day_exists?(day), do: day) end

    case String.split(written, "T") do
      [date] ->
        if day2 = day.(date), do: %Moment{day: day2}

      [date, time] ->
        if day2 = day.(date) do
          if minute = minute_in(time), do: %Moment{day: day2, minute: minute}
        end

      _ ->
        nil
    end
  end

  @doc """
  What's wrong with a `today` that `Values.Day.moment_read` refuses.
  """
  @spec moment_fault(String.t()) :: String.t()
  def moment_fault(written) do
    ~s(today must be a date like "2026-12-22" or a date and time like "2026-12-22T18:00", but is "#{written}) <>
      "\""
  end

  @doc """
  `2026-12-22T18:00`, or only the date.
  """
  @spec moment_text(Moment.t()) :: String.t()
  def moment_text(m) do
    "#{day_text(m.day)}" <> if m.minute, do: "T#{minute_text(m.minute)}", else: ""
  end

  @doc """
  The local date and time at `now`, in milliseconds since 1970. `offset` is how many minutes the local time is ahead of UTC, so it's
  negative in America.
  """
  @spec moment_at(non_neg_integer(), integer()) :: Moment.t()
  def moment_at(now, offset) do
    minutes = div(now, 60000)

    size =
      Data.Numeral.digits_of(
        Prelude.drop(if(offset < 0, do: 1, else: 0), Integer.to_string(offset))
      )

    there = if offset < 0, do: max(minutes - size, 0), else: minutes + size

    %Moment{
      day: day_after(%Day{year: 1970, month: 1, day: 1}, div(there, 1440)),
      minute: rem(there, 1440)
    }
  end

  @doc """
  What the model is told about the next two weeks if it has to note dates, because models are bad at counting days.
  """
  @spec coming_days(Day.t()) :: String.t()
  def coming_days(day) do
    days =
      Enum.map([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13], &day_short(day_after(day, &1)))

    "today and the days after it, for your notes: " <>
      Enum.join(days, ", ") <> ". Aloud, say them as people do."
  end
end
