// Generated from core/ by `lake exe render`. Don't edit it.

package com.decorumhq.decorum.internal.core;

import static com.decorumhq.decorum.internal.core.DataNumeralCore.*;

import com.decorumhq.decorum.internal.Prelude;
import java.util.List;
import java.util.function.Function;

/*
 * # Days and times
 *
 * A day is a year, a month and a day of the month in our calendar, which is also used for the time before it was introduced. The clock and the
 * time zone come from the adapter: it passes the local date and time, or milliseconds with the offset of the time zone.
 */
public final class ValuesDayCore {
  private ValuesDayCore() {}

  /** A day in the Gregorian calendar. */
  public record Day(long year, long month, long day) {
    /** Starts with the values of this one. */
    public Builder toBuilder() {
      return new Builder(this);
    }

    public static final class Builder {
      private long year;
      private long month;
      private long day;

      private Builder(Day from) {
        year = from.year;
        month = from.month;
        day = from.day;
      }

      public Builder year(long year) {
        this.year = year;
        return this;
      }

      public Builder month(long month) {
        this.month = month;
        return this;
      }

      public Builder day(long day) {
        this.day = day;
        return this;
      }

      public Day build() {
        return new Day(year, month, day);
      }
    }
  }

  /** A number with at least {@code width} digits. */
  static String padded(long width, long n) {
    String text = Long.toString(n);
    return zeros(Math.max(0, width - Prelude.length(text))) + text;
  }

  /** {@code 2027-01-14} */
  public static String dayText(Day d) {
    return padded(4L, d.year()) + "-" + padded(2L, d.month()) + "-" + padded(2L, d.day());
  }

  /**
   * How many days come before this one, counted from March 1 of the year 0. The year starts in March here, so that February 29 is its last
   * day.
   */
  static long dayNumber(Day d) {
    long year = d.month() <= 2L ? Math.max(0, d.year() - 1L) : d.year();
    long month = d.month() <= 2L ? d.month() + 9L : Math.max(0, d.month() - 3L);
    return Math.max(
      0,
      Math.max(0, year * 365L + Prelude.div(year, 4L) - Prelude.div(year, 100L)) + Prelude.div(year, 400L) +
      Prelude.div(month * 153L + 2L, 5L) +
      d.day() -
      1L
    );
  }

  /** The day with this number. */
  private static Day dayOfNumber(long n) {
    long rest = Prelude.mod(n, 146097L);
    long year = Prelude.div(
      Math.max(
        0,
        Math.max(0, rest - Prelude.div(rest, 1460L)) + Prelude.div(rest, 36524L) - Prelude.div(rest, 146096L)
      ),
      365L
    );
    long inYear = Math.max(0, rest - Math.max(0, 365L * year + Prelude.div(year, 4L) - Prelude.div(year, 100L)));
    long fromMarch = Prelude.div(5L * inYear + 2L, 153L);
    long month = fromMarch < 10L ? fromMarch + 3L : Math.max(0, fromMarch - 9L);
    return new Day(
      Prelude.div(n, 146097L) * 400L + year + (month <= 2L ? 1L : 0L),
      month,
      Math.max(0, inYear - Prelude.div(153L * fromMarch + 2L, 5L)) + 1L
    );
  }

  /** The day that comes {@code days} later. */
  private static Day dayAfter(Day d, long days) {
    return dayOfNumber(dayNumber(d) + days);
  }

  /** Whether this day exists. There's no year 0. */
  static boolean dayExists(Day d) {
    return d.year() > 0L && d.day() != 0L && d.month() <= 12L && d.month() != 0L &&
        dayOfNumber(dayNumber(d)).equals(d);
  }

  /** 0 for Sunday. */
  static long dayWeekday(Day d) {
    return Prelude.mod(dayNumber(d) + 3L, 7L);
  }

  /** The English names, starting with Sunday. */
  static final List<String> WEEKDAYS = List.of(
    "Sunday",
    "Monday",
    "Tuesday",
    "Wednesday",
    "Thursday",
    "Friday",
    "Saturday"
  );

  /** The English name of the weekday. */
  static String dayWeekdayName(Day d) {
    return Prelude.or(Prelude.first(Prelude.drop(WEEKDAYS, dayWeekday(d))), "");
  }

  /** A day the way it's shown to the model, which can also write it like this: {@code Thu 2027-01-14}. */
  public static String dayShort(Day d) {
    return Prelude.takeText(3L, dayWeekdayName(d)) + " " + dayText(d);
  }

  /** Reads {@code 2027-01-14}. The day may not exist. Returns {@code null} if it's written in another way. */
  public static Day dayRead(String written) {
    List<String> value = Prelude.split(written, "-");
    if (!value.isEmpty() && !Prelude.drop(value, 1).isEmpty() && !Prelude.drop(Prelude.drop(value, 1), 1).isEmpty() &&
        Prelude.drop(Prelude.drop(Prelude.drop(value, 1), 1), 1).isEmpty()) {
      String year = value.getFirst();
      String month = Prelude.drop(value, 1).getFirst();
      String day = Prelude.drop(Prelude.drop(value, 1), 1).getFirst();
      if (Prelude.length(year) == 4L && Prelude.length(month) == 2L && Prelude.length(day) == 2L &&
          onlyDigits(year) &&
          onlyDigits(month) &&
          onlyDigits(day)) {
        return new Day(digitsOf(year), digitsOf(month), digitsOf(day));
      }
      return null;
    }
    return null;
  }

  /**
   * A day, and perhaps the time in minutes since midnight.
   *
   * @param minute can be {@code null}
   */
  public record Moment(Day day, Long minute) {
    /** Starts with the defaults of the core for all other fields. */
    public static Builder builder(Day day) {
      return new Builder(day);
    }

    /** Starts with the values of this one. */
    public Builder toBuilder() {
      return new Builder(this);
    }

    public static final class Builder {
      private Day day;
      private Long minute;

      private Builder(Day day) {
        this.day = day;
        minute = null;
      }

      private Builder(Moment from) {
        day = from.day;
        minute = from.minute;
      }

      public Builder day(Day day) {
        this.day = day;
        return this;
      }

      public Builder minute(Long minute) {
        this.minute = minute;
        return this;
      }

      public Moment build() {
        return new Moment(day, minute);
      }
    }
  }

  /** Reads {@code 18:05} as minutes since midnight. */
  static Long minuteIn(String written) {
    List<String> value = Prelude.split(written, ":");
    if (!value.isEmpty() && !Prelude.drop(value, 1).isEmpty() && Prelude.drop(Prelude.drop(value, 1), 1).isEmpty()) {
      String hour = value.getFirst();
      String minute = Prelude.drop(value, 1).getFirst();
      if (Prelude.length(hour) == 2L && Prelude.length(minute) == 2L && onlyDigits(hour) && onlyDigits(minute) &&
          digitsOf(hour) < 24L &&
          digitsOf(minute) < 60L) {
        return Long.valueOf(digitsOf(hour) * 60L + digitsOf(minute));
      }
      return null;
    }
    return null;
  }

  /** {@code 18:05} */
  private static String minuteText(long minute) {
    return padded(2L, Prelude.div(minute, 60L)) + ":" + padded(2L, Prelude.mod(minute, 60L));
  }

  /** Reads a local date like {@code 2026-12-22}, or a date and time like {@code 2026-12-22T18:00}. */
  public static Moment momentRead(String written) {
    Function<String, Day> day = text -> Prelude.mapSome(dayRead(text), day2 -> dayExists(day2) ? day2 : null);
    List<String> value = Prelude.split(written, "T");
    if (!value.isEmpty() && Prelude.drop(value, 1).isEmpty()) {
      String date = value.getFirst();
      return Prelude.mapSome(day.apply(date), day2 -> Moment.builder(day2).build());
    }
    if (!value.isEmpty() && !Prelude.drop(value, 1).isEmpty() && Prelude.drop(Prelude.drop(value, 1), 1).isEmpty()) {
      String date = value.getFirst();
      String time = Prelude.drop(value, 1).getFirst();
      return Prelude.mapSome(
        day.apply(date),
        day2 -> Prelude.mapSome(minuteIn(time), minute -> new Moment(day2, Long.valueOf(minute)))
      );
    }
    return null;
  }

  /** What's wrong with a {@code today} that {@code momentRead} refuses. */
  public static String momentFault(String written) {
    return "today must be a date like \"2026-12-22\" or a date and time like \"2026-12-22T18:00\", but is \"" +
        written +
        "\"";
  }

  /** {@code 2026-12-22T18:00}, or only the date. */
  public static String momentText(Moment m) {
    return dayText(m.day()) + Prelude.or(Prelude.mapSome(m.minute(), minute -> "T" + minuteText(minute)), "");
  }

  /**
   * The local date and time at {@code now}, in milliseconds since 1970. {@code offset} is how many minutes the local time is ahead of UTC, so it's
   * negative in America.
   */
  public static Moment momentAt(long now, long offset) {
    long minutes = Prelude.div(now, 60000L);
    long size = digitsOf(Prelude.dropText(offset < 0L ? 1L : 0L, Long.toString(offset)));
    long there = offset < 0L ? Math.max(0, minutes - size) : minutes + size;
    return new Moment(
      dayAfter(new Day(1970L, 1L, 1L), Prelude.div(there, 1440L)),
      Long.valueOf(Prelude.mod(there, 1440L))
    );
  }

  /** What the model is told about the next two weeks if it has to note dates, because models are bad at counting days. */
  public static String comingDays(Day day) {
    List<String> days = Prelude.map(
      List.of(0L, 1L, 2L, 3L, 4L, 5L, 6L, 7L, 8L, 9L, 10L, 11L, 12L, 13L),
      n -> dayShort(dayAfter(day, n))
    );
    return "today and the days after it, for your notes: " + String.join(", ", days) +
        ". Aloud, say them as people do.";
  }
}
