// Generated from core/ by `lake exe render`. Don't edit it.

package com.decorumhq.decorum.internal.core;

import static com.decorumhq.decorum.internal.core.TextGrowingCore.*;
import static com.decorumhq.decorum.internal.core.TextTablesCore.*;

import com.decorumhq.decorum.internal.Pair;
import com.decorumhq.decorum.internal.Prelude;
import java.util.List;
import java.util.Objects;

/*
 * # One way to write each character (NFKC)
 *
 * The same text can be written in several ways: `é` as one code point or as two, digits in full width, ligatures. Before texts are compared,
 * they're brought into one form.
 */
public final class TextNormalCore {
  private TextNormalCore() {}

  /** The parts of a code point. Those of Korean syllables are computed. */
  private static List<Long> textPartsOf(long c) {
    if (44032L <= c && c <= 55203L) {
      long i = Math.max(0, c - 44032L);
      List<Long> start = List.of(4352L + Prelude.div(i, 588L), 4449L + Prelude.div(Prelude.mod(i, 588L), 28L));
      return Prelude.mod(i, 28L) == 0L ? start : Prelude.append(start, List.of(4519L + Prelude.mod(i, 28L)));
    }
    List<Long> parts = textMappingGet(TEXT_DECOMPOSED, c);
    if (parts.isEmpty()) {
      return List.of(c);
    }
    return parts;
  }

  /** Finds {@code b} in a list of pairs, and returns what stands behind it. */
  private static Long textBehind(long b, List<Long> pairs) {
    return Prelude.fold(
      pairs,
      (found, x) -> {
        if (found.second() == null) {
          Long result = found.first();
          return new Pair<Long, Long>(result, Long.valueOf(x));
        }
        if (found.second() != null) {
          Long result = found.first();
          long second = found.second();
          return new Pair<Long, Long>(Objects.equals(second, b) ? Long.valueOf(x) : result, null);
        }
        throw Prelude.unreachable();
      },
      new Pair<Long, Long>(null, null)
    ).first();
  }

  /** The code point that two of them combine to. */
  private static Long textCombined(long a, long b) {
    if (4352L <= a && a <= 4370L && 4449L <= b && b <= 4469L) {
      return Long.valueOf(44032L + (Math.max(0, a - 4352L) * 21L + Math.max(0, b - 4449L)) * 28L);
    }
    if (44032L <= a && a <= 55203L && Prelude.mod(Math.max(0, a - 44032L), 28L) == 0L && 4520L <= b && b <= 4546L) {
      return Long.valueOf(a + Math.max(0, b - 4519L));
    }
    return textBehind(b, textMappingGet(TEXT_PAIRED, a));
  }

  /** A mark, such as an accent, and its place among the marks of a character. */
  public record TextMark(long code, long order) {}

  /**
   * A text that is being normalized. The last character is still open, because more marks can follow.
   *
   * @param base can be {@code null}
   * @param marks In their canonical order.
   */
  public record TextNormal(TextGrowing done, Long base, List<TextMark> marks) {
    /** Starts with the defaults of the core for all other fields. */
    public static Builder builder() {
      return new Builder();
    }

    /** Starts with the values of this one. */
    public Builder toBuilder() {
      return new Builder(this);
    }

    public static final class Builder {
      private TextGrowing done;
      private Long base;
      private List<TextMark> marks;

      private Builder() {
        done = TextGrowing.builder().build();
        base = null;
        marks = List.<TextMark>of();
      }

      private Builder(TextNormal from) {
        done = from.done;
        base = from.base;
        marks = from.marks;
      }

      public Builder done(TextGrowing done) {
        this.done = done;
        return this;
      }

      public Builder base(Long base) {
        this.base = base;
        return this;
      }

      public Builder marks(List<TextMark> marks) {
        this.marks = marks;
        return this;
      }

      public TextNormal build() {
        return new TextNormal(done, base, marks);
      }
    }
  }

  /** Combines the base with those marks for which there's a code point. A mark behind another one of the same order stays as it is. */
  private static TextNormal textNormalCombine(TextNormal n) {
    return Prelude.fold(
      n.marks(),
      (n2, mark) -> {
        Long b = Prelude.any(n2.marks(), x -> x.order() == mark.order())
          ? null
          : Prelude.mapSome(n2.base(), b2 -> textCombined(b2, mark.code()));
        if (b != null) {
          return n2.toBuilder().base(Long.valueOf(b)).build();
        }
        return n2.toBuilder().marks(Prelude.append(n2.marks(), List.of(mark))).build();
      },
      n.toBuilder().marks(List.<TextMark>of()).build()
    );
  }

  /** The text so far, with the open character. */
  private static TextGrowing textNormalClosed(TextNormal n) {
    TextNormal n2 = textNormalCombine(n);
    return textGrowingAdd(
      n2.done(),
      String.join(
        "",
        Prelude.map(
          Prelude.append(Prelude.listOf(n2.base()), Prelude.map(n2.marks(), m -> m.code())),
          c -> Prelude.charOf(c)
        )
      )
    );
  }

  /**
   * Real characters have a few marks at most. Behind 30 of them, the next one starts again, because putting thousands in order would
   * take minutes. Unicode has the same limit for texts that are read bit by bit (UAX 15).
   */
  private static final long TEXT_MOST_MARKS = 30L;

  private static TextNormal textNormalAdd(TextNormal n, long c) {
    long order = Prelude.or(Prelude.first(textMappingGet(TEXT_ORDER, c)), 0L);
    if (order == 0L) {
      TextNormal last = textNormalCombine(n);
      Long b = last.marks().isEmpty() ? Prelude.mapSome(last.base(), b2 -> textCombined(b2, c)) : null;
      if (b != null) {
        return last.toBuilder().base(Long.valueOf(b)).build();
      }
      return TextNormal.builder().done(textNormalClosed(n)).base(Long.valueOf(c)).build();
    }
    if (TEXT_MOST_MARKS <= Prelude.size(n.marks())) {
      return TextNormal.builder().done(textNormalClosed(n)).marks(List.of(new TextMark(c, order))).build();
    }
    List<TextMark> before = Prelude.takeWhile(n.marks(), x -> x.order() <= order);
    return n.toBuilder()
        .marks(Prelude.append(before, List.of(new TextMark(c, order)), Prelude.drop(n.marks(), Prelude.size(before))))
        .build();
  }

  /** The text in the form NFKC of Unicode 17. */
  public static String textNormal(String text) {
    List<Long> all = textCodes(text);
    if (Prelude.any(all, c -> 160L <= c && textDigitAt(TEXT_WORD_ROWS, textWordClass(c) + 2L) == 1L)) {
      return textGrowingText(
        textNormalClosed(
          Prelude.fold(
            Prelude.flatMap(all, TextNormalCore::textPartsOf),
            TextNormalCore::textNormalAdd,
            TextNormal.builder().build()
          )
        )
      );
    }
    return text;
  }
}
