// Generated from core/ by `lake exe render`. Don't edit it.

package com.decorumhq.decorum.internal.core;

import static com.decorumhq.decorum.internal.core.TextTablesCore.*;

import com.decorumhq.decorum.internal.Pair;
import com.decorumhq.decorum.internal.Prelude;
import java.util.List;
import java.util.Objects;
import java.util.function.BiFunction;

/*
 * # Numbers as text
 *
 * Values of the application can have decimals, but every language writes and rounds its floating point numbers differently. So here a number is
 * the text of its digits. It's always written the way JavaScript writes numbers, but no digit is lost.
 */
public final class DataNumeralCore {
  private DataNumeralCore() {}

  /** The number that these digits stand for. */
  public static long digitsOf(String text) {
    return Prelude.fold(textCodes(text), (n, c) -> n * 10L + Math.max(0, c - 48L), 0L);
  }

  /** Whether a code point is one of the digits from 0 to 9. */
  static boolean isDigit(long c) {
    return 48L <= c && c <= 57L;
  }

  /** Whether a text has only the digits from 0 to 9, and at least one. */
  static boolean onlyDigits(String text) {
    return !text.isEmpty() && Prelude.all(textCodes(text), DataNumeralCore::isDigit);
  }

  /** The largest whole number that all languages can hold exactly: 2^53 - 1. */
  static final long LARGEST = 9007199254740991L;

  /**
   * {@code ±0.digits × 10^(up - down)}.
   *
   * @param digits Without zeros at either end. It's empty for zero.
   */
  public record Numeral(boolean negative, String digits, long up, long down) {
    /** Starts with the defaults of the core for all other fields. */
    public static Builder builder() {
      return new Builder();
    }

    /** Starts with the values of this one. */
    public Builder toBuilder() {
      return new Builder(this);
    }

    public static final class Builder {
      private boolean negative;
      private String digits;
      private long up;
      private long down;

      private Builder() {
        negative = false;
        digits = "";
        up = 0L;
        down = 0L;
      }

      private Builder(Numeral from) {
        negative = from.negative;
        digits = from.digits;
        up = from.up;
        down = from.down;
      }

      public Builder negative(boolean negative) {
        this.negative = negative;
        return this;
      }

      public Builder digits(String digits) {
        this.digits = digits;
        return this;
      }

      public Builder up(long up) {
        this.up = up;
        return this;
      }

      public Builder down(long down) {
        this.down = down;
        return this;
      }

      public Numeral build() {
        return new Numeral(negative, digits, up, down);
      }
    }
  }

  /** How many zeros a text starts with. */
  private static long zerosBefore(List<String> digits) {
    return Prelude.size(Prelude.takeWhile(digits, c -> c.equals("0")));
  }

  /** The number {@code whole.part × 10^(up - down)}. */
  static Numeral numeralOf(boolean negative, String whole, String part, long up, long down) {
    String all = whole + part;
    List<String> digits = Prelude.chars(all);
    long front = zerosBefore(digits);
    if (front == Prelude.size(digits)) {
      return Numeral.builder().build();
    }
    long back = zerosBefore(Prelude.reverse(digits));
    return new Numeral(
      negative,
      Prelude.takeText(Math.max(0, Math.max(0, Prelude.size(digits) - front) - back), Prelude.dropText(front, all)),
      Math.max(0, up + Prelude.length(whole) - Math.min(front, up + Prelude.length(whole))),
      down + Math.max(0, front - (up + Prelude.length(whole)))
    );
  }

  /** At most 22 zeros. */
  static String zeros(long count) {
    return Prelude.takeText(count, "0000000000000000000000");
  }

  /** The number as JavaScript writes it: {@code 1250.5}, {@code 0.000001}, {@code 1e+21}. */
  static String numeralText(Numeral n) {
    long count = Prelude.length(n.digits());
    String first = Prelude.takeText(1L, n.digits()) + (count == 1L ? "" : "." + Prelude.dropText(1L, n.digits()));
    String size;
    if (count == 0L) {
      size = "0";
    } else if (n.down() < n.up()) {
      long whole = Math.max(0, n.up() - n.down());
      if (21L < whole) {
        size = first + "e+" + Long.toString(Math.max(0, whole - 1L));
      } else {
        size = count <= whole
          ? n.digits() + zeros(Math.max(0, whole - count))
          : Prelude.takeText(whole, n.digits()) + "." + Prelude.dropText(whole, n.digits());
      }
    } else {
      long gap = Math.max(0, n.down() - n.up());
      size = 5L < gap ? first + "e-" + Long.toString(gap + 1L) : "0." + zeros(gap) + n.digits();
    }
    return n.negative() ? "-" + size : size;
  }

  /**
   * The number after an {@code e}. Zeros before it don't count. Everything above 99999999 is the same, because no text has enough digits to make up
   * for it.
   */
  private static Long powerOf(String digits) {
    if (!onlyDigits(digits)) {
      return null;
    }
    String rest = Prelude.dropText(zerosBefore(Prelude.chars(digits)), digits);
    return Long.valueOf(Prelude.length(rest) <= 8L ? digitsOf(rest) : 99999999L);
  }

  /** What's left of a number from its {@code e} on, as up and down. */
  private static Pair<Long, Long> powerIn(List<String> parts) {
    if (parts.isEmpty()) {
      return new Pair<Long, Long>(0L, 0L);
    }
    if (!parts.isEmpty() && !Prelude.drop(parts, 1).isEmpty() && Prelude.drop(Prelude.drop(parts, 1), 1).isEmpty()) {
      String digits = Prelude.drop(parts, 1).getFirst();
      return Prelude.mapSome(powerOf(digits), n -> new Pair<Long, Long>(n, 0L));
    }
    if (!parts.isEmpty() && !Prelude.drop(parts, 1).isEmpty() && Prelude.drop(parts, 1).getFirst().equals("+") &&
        !Prelude.drop(Prelude.drop(parts, 1), 1).isEmpty() &&
        Prelude.drop(Prelude.drop(Prelude.drop(parts, 1), 1), 1).isEmpty()) {
      String digits = Prelude.drop(Prelude.drop(parts, 1), 1).getFirst();
      return Prelude.mapSome(powerOf(digits), n -> new Pair<Long, Long>(n, 0L));
    }
    if (!parts.isEmpty() && !Prelude.drop(parts, 1).isEmpty() && Prelude.drop(parts, 1).getFirst().equals("-") &&
        !Prelude.drop(Prelude.drop(parts, 1), 1).isEmpty() &&
        Prelude.drop(Prelude.drop(Prelude.drop(parts, 1), 1), 1).isEmpty()) {
      String digits = Prelude.drop(Prelude.drop(parts, 1), 1).getFirst();
      return Prelude.mapSome(powerOf(digits), n -> new Pair<Long, Long>(0L, n));
    }
    return null;
  }

  /**
   * Whether other languages can read the number, and not as infinite or as zero. The largest number they have starts with 0.17976931348623157 ×
   * 10^309, and the smallest one is about 0.5 × 10^-323. Some programs write these two for "no limit".
   */
  private static boolean numeralIsCommon(Numeral n) {
    BiFunction<String, String, Boolean> ordered = (a, b) -> Objects.equals(
      Prelude.first(Prelude.sorted(List.of(a, b))),
      a
    );
    return n.up() < n.down() + 309L && n.down() < n.up() + 323L ||
        n.up() == n.down() + 309L && ordered.apply(n.digits(), "17976931348623157") ||
        n.down() == n.up() + 323L && ordered.apply("3", n.digits());
  }

  /** Reads a number as JSON allows it. Returns {@code null} for one that isn't common. */
  static Numeral numeralRead(String text) {
    List<String> parts = Prelude.pieces(text, "-+.eE");
    boolean negative = Objects.equals(Prelude.first(parts), "-");
    List<String> parts2 = negative ? Prelude.drop(parts, 1L) : parts;
    if (parts2.isEmpty()) {
      return null;
    }
    String whole = parts2.getFirst();
    List<String> rest = Prelude.drop(parts2, 1);
    if (!onlyDigits(whole) || Prelude.takeText(1L, whole).equals("0") && Prelude.length(whole) != 1L) {
      return null;
    }
    String part = Objects.equals(Prelude.first(rest), ".")
      ? Prelude.or(Prelude.first(Prelude.drop(rest, 1L)), "")
      : "0";
    List<String> rest2 = Objects.equals(Prelude.first(rest), ".") ? Prelude.drop(rest, 2L) : rest;
    if (!onlyDigits(part) ||
        !Prelude.or(Prelude.mapSome(Prelude.first(rest2), e -> e.equals("e") || e.equals("E")), true)) {
      return null;
    }
    Numeral read = Prelude.mapSome(powerIn(rest2), x -> {
      long up = x.first();
      long down = x.second();
      return numeralOf(negative, whole, part, up, down);
    });
    return read != null && numeralIsCommon(read) ? read : null;
  }

  /** In ten-thousandths, rounded, or {@code null} if it's too large to be compared exactly. Half is rounded up, also below zero. */
  static Long numeralFixed(Numeral n) {
    if (n.digits().isEmpty()) {
      return Long.valueOf(0L);
    }
    if (n.up() + 4L < n.down()) {
      return Long.valueOf(0L);
    }
    long keep = Math.max(0, n.up() + 4L - n.down());
    if (16L < keep) {
      return null;
    }
    long kept = digitsOf(Prelude.takeText(keep, n.digits()) + zeros(Math.max(0, keep - Prelude.length(n.digits()))));
    String rest = Prelude.dropText(keep, n.digits());
    long next = digitsOf(Prelude.takeText(1L, rest));
    boolean up = n.negative() && rest.equals("5") ? false : 5L <= next;
    long size = up ? kept + 1L : kept;
    return LARGEST < size ? null : Long.valueOf(n.negative() ? -size : size);
  }
}
