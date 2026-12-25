// Generated from core/ by `lake exe render`. Don't edit it.

package com.decorumhq.decorum.internal.core;

import static com.decorumhq.decorum.internal.core.TextGrowingCore.*;
import static com.decorumhq.decorum.internal.core.TextTablesCore.*;
import static com.decorumhq.decorum.internal.core.TextNormalCore.*;

import com.decorumhq.decorum.internal.Pair;
import com.decorumhq.decorum.internal.Prelude;
import java.util.List;

/*
 * # The characters of a text, and how much of it was heard
 *
 * A character is what people count as one, such as `é`, 한, a family emoji or a flag, even if it has several code points. The rules are those of
 * Unicode (UAX 29).
 */
public final class TextCharactersCore {
  private TextCharactersCore() {}

  private static final long TEXT_CARRIAGE_RETURN = 1L;

  private static final long TEXT_LINE_FEED = 2L;

  private static final long TEXT_JOINER = 5L;

  /** Half of a flag. */
  private static final long TEXT_REGIONAL = 6L;

  private static final long TEXT_PREFIXED = 7L;

  private static final long TEXT_LEADING = 9L;

  private static final long TEXT_VOWEL = 10L;

  private static final long TEXT_TRAILING = 11L;

  private static final long TEXT_SYLLABLE = 12L;

  private static final long TEXT_FULL_SYLLABLE = 13L;

  private static final long TEXT_PICTURE = 14L;

  /** Indian consonants, and the signs that link them. */
  private static final long TEXT_CONSONANT = 15L;

  private static final long TEXT_LINKER = 16L;

  /** The role of a code point. Korean syllables are computed. */
  private static long textCharacterClass(long c) {
    return 44032L <= c && c <= 55203L
      ? Prelude.mod(Math.max(0, c - 44032L), 28L) == 0L ? TEXT_SYLLABLE : TEXT_FULL_SYLLABLE
      : textDigitAt(TEXT_BREAK_ROWS, textBreakClass(c));
  }

  private static boolean textIsControl(long k) {
    return 1L <= k && k <= 3L;
  }

  /** Marks: 4 and 17 differ in whether they may stand between Indian consonants. */
  private static boolean textIsMark(long k) {
    return k == 4L || k == 17L || k == TEXT_LINKER;
  }

  /**
   * A text that is being divided into characters.
   *
   * @param current The last character, which can go on.
   * @param half Whether the last character is half a flag.
   * @param emoji 1 behind an emoji, 2 if a joiner follows it.
   * @param linked 1 behind an Indian consonant, 2 if a linker follows it.
   */
  public record TextCharacters(
    TextGrowing done,
    TextGrowing current,
    long last,
    boolean half,
    long emoji,
    long linked
  ) {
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
      private TextGrowing current;
      private long last;
      private boolean half;
      private long emoji;
      private long linked;

      private Builder() {
        done = TextGrowing.builder().build();
        current = TextGrowing.builder().build();
        last = 0L;
        half = false;
        emoji = 0L;
        linked = 0L;
      }

      private Builder(TextCharacters from) {
        done = from.done;
        current = from.current;
        last = from.last;
        half = from.half;
        emoji = from.emoji;
        linked = from.linked;
      }

      public Builder done(TextGrowing done) {
        this.done = done;
        return this;
      }

      public Builder current(TextGrowing current) {
        this.current = current;
        return this;
      }

      public Builder last(long last) {
        this.last = last;
        return this;
      }

      public Builder half(boolean half) {
        this.half = half;
        return this;
      }

      public Builder emoji(long emoji) {
        this.emoji = emoji;
        return this;
      }

      public Builder linked(long linked) {
        this.linked = linked;
        return this;
      }

      public TextCharacters build() {
        return new TextCharacters(done, current, last, half, emoji, linked);
      }
    }
  }

  /** Whether a code point with this role belongs to the last character. */
  private static boolean textCharactersHolds(TextCharacters s, long k) {
    if (s.last() == TEXT_CARRIAGE_RETURN) {
      return k == TEXT_LINE_FEED;
    }
    if (textIsControl(s.last()) || textIsControl(k)) {
      return false;
    }
    return textIsMark(k) || k == TEXT_JOINER || k == 8L || s.last() == TEXT_PREFIXED ||
        s.last() == TEXT_LEADING &&
        (k == TEXT_LEADING || k == TEXT_VOWEL || k == TEXT_SYLLABLE || k == TEXT_FULL_SYLLABLE) ||
        (s.last() == TEXT_SYLLABLE || s.last() == TEXT_VOWEL) && (k == TEXT_VOWEL || k == TEXT_TRAILING) ||
        (s.last() == TEXT_FULL_SYLLABLE || s.last() == TEXT_TRAILING) && k == TEXT_TRAILING ||
        s.linked() == 2L && k == TEXT_CONSONANT ||
        s.emoji() == 2L && k == TEXT_PICTURE ||
        s.half() && k == TEXT_REGIONAL;
  }

  private static TextCharacters textCharactersAdd(TextCharacters s, long c) {
    long k = textCharacterClass(c);
    boolean same = !textGrowingIsEmpty(s.current()) && textCharactersHolds(s, k);
    return new TextCharacters(
      same || textGrowingIsEmpty(s.current()) ? s.done() : textGrowingAdd(s.done(), textGrowingText(s.current())),
      textGrowingAdd(same ? s.current() : TextGrowing.builder().build(), Prelude.charOf(c)),
      k,
      k == TEXT_REGIONAL && !(same && s.half()),
      k == TEXT_PICTURE || s.emoji() == 1L && textIsMark(k) ? 1L : s.emoji() == 1L && k == TEXT_JOINER ? 2L : 0L,
      k == TEXT_CONSONANT
        ? 1L
        : s.linked() > 0L && k == TEXT_LINKER ? 2L : k == 4L || k == TEXT_JOINER ? s.linked() : 0L
    );
  }

  /** The characters of a text, as people count them. */
  public static List<String> textCharacters(String text) {
    TextCharacters s = Prelude.fold(
      textCodes(text),
      TextCharactersCore::textCharactersAdd,
      TextCharacters.builder().build()
    );
    return textGrowingIsEmpty(s.current())
      ? List.<String>of()
      : textGrowingPieces(textGrowingAdd(s.done(), textGrowingText(s.current())));
  }

  /** What is heard of a character. It's empty for spaces, emoji and flags. */
  private static String textSound(String character) {
    long first = Prelude.codeOf(character);
    long k = textCharacterClass(first);
    if (textIsBlank(first) || k == TEXT_PICTURE || k == TEXT_REGIONAL) {
      return "";
    }
    return String.join(
      "",
      Prelude.map(
        Prelude.filter(textCodes(textNormal(character)), c -> !textIsInvisible(c) && c != 8419L),
        c -> Prelude.charOf(c)
      )
    );
  }

  /**
   * The start of {@code text} that {@code heard} covers, exactly as it's written in {@code text}. The two are compared character by character. Spaces and
   * emoji can differ, but at any other difference the comparison stops. So an output that says "twelve hundred" for "1200" still has
   * to report "1200".
   */
  public static String textUpTo(String text, String heard) {
    List<Pair<String, String>> written = Prelude.map(
      textCharacters(text),
      c -> new Pair<String, String>(c, textSound(c))
    );
    List<String> loud = Prelude.filter(Prelude.map(written, c -> c.second()), s -> !s.isEmpty());
    List<String> sounds = Prelude.filter(
      Prelude.map(textCharacters(heard), TextCharactersCore::textSound),
      s -> !s.isEmpty()
    );
    long same = Prelude.size(Prelude.takeWhile(Prelude.zip(loud, sounds), x -> {
      String a = x.first();
      String b = x.second();
      return a.equals(b);
    }));
    if (same == Prelude.size(loud)) {
      return text;
    }
    Pair<Long, Pair<Long, Long>> value = Prelude.fold(
      written,
      (x, x2) -> {
        long left = x.first();
        long size = x.second().first();
        long silent = x.second().second();
        String c = x2.first();
        String sound = x2.second();
        if (sound.isEmpty()) {
          return new Pair<Long, Pair<Long, Long>>(left, new Pair<Long, Long>(size, silent + Prelude.length(c)));
        }
        return left > 0L
          ? new Pair<Long, Pair<Long, Long>>(
            Math.max(0, left - 1L),
            new Pair<Long, Long>(size + silent + Prelude.length(c), 0L)
          )
          : new Pair<Long, Pair<Long, Long>>(left, new Pair<Long, Long>(size, silent));
      },
      new Pair<Long, Pair<Long, Long>>(same, new Pair<Long, Long>(0L, 0L))
    );
    long size = value.second().first();
    return Prelude.takeText(size, text);
  }
}
