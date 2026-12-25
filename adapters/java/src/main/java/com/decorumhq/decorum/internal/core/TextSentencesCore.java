// Generated from core/ by `lake exe render`. Don't edit it.

package com.decorumhq.decorum.internal.core;

import static com.decorumhq.decorum.internal.core.TextGrowingCore.*;
import static com.decorumhq.decorum.internal.core.TextTablesCore.*;

import com.decorumhq.decorum.internal.Pair;
import com.decorumhq.decorum.internal.Prelude;
import java.util.List;

/*
 * # The sentences of a text
 *
 * What the model writes is said sentence by sentence, while the rest is still being written. The rules are those of Unicode (UAX 29).
 */
public final class TextSentencesCore {
  private TextSentencesCore() {}

  private static final long TEXT_ATTACHED_MARK = 4L;

  private static final long TEXT_SPACE_BETWEEN = 5L;

  private static final long TEXT_SMALL_LETTER = 6L;

  private static final long TEXT_CAPITAL = 7L;

  private static final long TEXT_OTHER_LETTER = 8L;

  private static final long TEXT_NUMBER = 9L;

  /** A point, which can also belong to an abbreviation. */
  private static final long TEXT_POINT = 10L;

  /** A comma and the like. */
  private static final long TEXT_GOING_ON = 11L;

  /** A question mark and the like. */
  private static final long TEXT_ENDING = 12L;

  /** Quotes and brackets that close. */
  private static final long TEXT_CLOSING = 13L;

  private static boolean textIsLineBreak(long k) {
    return 1L <= k && k <= 3L;
  }

  private static boolean textIsEnd(long k) {
    return k == TEXT_POINT || k == TEXT_ENDING;
  }

  /** Where in a sentence we are. */
  public enum TextPlace {
    INSIDE,
    /** Behind a mark that can end it, behind the quotes after the mark, and behind the spaces after those. */
    MARK,
    CLOSING,
    SPACE,
    /** Behind a point and something that isn't a letter. If a small letter comes next, the sentence goes on. */
    UNSURE,
  }

  /**
   * A text that is being divided into sentences.
   *
   * @param current The last sentence, which can go on.
   * @param tail What belongs to the next sentence, unless a small letter comes.
   * @param abbreviated Whether the last mark was a point.
   */
  public record TextSentences(
    TextGrowing done,
    TextGrowing current,
    boolean empty,
    TextGrowing tail,
    TextPlace place,
    boolean abbreviated,
    long before,
    long last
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
      private boolean empty;
      private TextGrowing tail;
      private TextPlace place;
      private boolean abbreviated;
      private long before;
      private long last;

      private Builder() {
        done = TextGrowing.builder().build();
        current = TextGrowing.builder().build();
        empty = true;
        tail = TextGrowing.builder().build();
        place = TextPlace.INSIDE;
        abbreviated = false;
        before = 0L;
        last = 0L;
      }

      private Builder(TextSentences from) {
        done = from.done;
        current = from.current;
        empty = from.empty;
        tail = from.tail;
        place = from.place;
        abbreviated = from.abbreviated;
        before = from.before;
        last = from.last;
      }

      public Builder done(TextGrowing done) {
        this.done = done;
        return this;
      }

      public Builder current(TextGrowing current) {
        this.current = current;
        return this;
      }

      public Builder empty(boolean empty) {
        this.empty = empty;
        return this;
      }

      public Builder tail(TextGrowing tail) {
        this.tail = tail;
        return this;
      }

      public Builder place(TextPlace place) {
        this.place = place;
        return this;
      }

      public Builder abbreviated(boolean abbreviated) {
        this.abbreviated = abbreviated;
        return this;
      }

      public Builder before(long before) {
        this.before = before;
        return this;
      }

      public Builder last(long last) {
        this.last = last;
        return this;
      }

      public TextSentences build() {
        return new TextSentences(done, current, empty, tail, place, abbreviated, before, last);
      }
    }
  }

  /** Adds a character to the last sentence. */
  private static TextSentences textSentencesPut(TextSentences s, long k, String c) {
    return s.toBuilder()
        .current(
          textGrowingAdd(
            textGrowingIsEmpty(s.tail()) ? s.current() : textGrowingAdd(s.current(), textGrowingText(s.tail())),
            c
          )
        )
        .empty(false)
        .tail(TextGrowing.builder().build())
        .place(
          textIsEnd(k)
            ? TextPlace.MARK
            : s.place() == TextPlace.INSIDE || s.place() == TextPlace.UNSURE
              ? TextPlace.INSIDE
              : k == TEXT_CLOSING ? TextPlace.CLOSING : k == TEXT_SPACE_BETWEEN ? TextPlace.SPACE : TextPlace.INSIDE
        )
        .abbreviated(textIsEnd(k) ? k == TEXT_POINT : s.abbreviated())
        .before(s.last())
        .last(k)
        .build();
  }

  /** Ends the last sentence. */
  private static TextSentences textSentencesCut(TextSentences s) {
    return s.toBuilder()
        .done(s.empty() ? s.done() : textGrowingAdd(s.done(), textGrowingText(s.current())))
        .current(s.tail())
        .empty(textGrowingIsEmpty(s.tail()))
        .tail(TextGrowing.builder().build())
        .place(TextPlace.INSIDE)
        .build();
  }

  /** Whether the sentence goes on behind a mark, the quotes after it, or spaces. */
  private static boolean textSentencesContinues(TextSentences s, long k) {
    return s.place() == TextPlace.MARK && s.abbreviated() &&
        (k == TEXT_NUMBER || k == TEXT_CAPITAL && (s.before() == TEXT_CAPITAL || s.before() == TEXT_SMALL_LETTER)) ||
        k == TEXT_GOING_ON ||
        textIsEnd(k) ||
        k == TEXT_SPACE_BETWEEN ||
        textIsLineBreak(k) ||
        s.place() != TextPlace.SPACE && k == TEXT_CLOSING ||
        s.abbreviated() && k == TEXT_SMALL_LETTER;
  }

  private static TextSentences textSentencesAdd(TextSentences s, long code) {
    long k = textDigitAt(TEXT_BREAK_ROWS, textBreakClass(code) + 1L);
    String c = Prelude.charOf(code);
    if (s.last() == 1L && k == 2L) {
      return s.toBuilder().current(textGrowingAdd(s.current(), c)).last(k).build();
    }
    TextSentences s2;
    if (textIsLineBreak(s.last())) {
      TextSentences src = textSentencesCut(s);
      s2 = src.toBuilder().before(0L).last(0L).build();
    } else {
      s2 = s;
    }
    if (k == TEXT_ATTACHED_MARK && !s2.empty()) {
      return textGrowingIsEmpty(s2.tail())
        ? s2.toBuilder().current(textGrowingAdd(s2.current(), c)).build()
        : s2.toBuilder().tail(textGrowingAdd(s2.tail(), c)).build();
    }
    switch (s2.place()) {
      case INSIDE -> {
        return textSentencesPut(s2, k, c);
      }
      case UNSURE -> {
        if (k == TEXT_SMALL_LETTER) {
          return textSentencesPut(s2, k, c);
        }
        if (k == TEXT_OTHER_LETTER || k == TEXT_CAPITAL || textIsLineBreak(k) || textIsEnd(k)) {
          return textSentencesPut(textSentencesCut(s2), k, c);
        }
        return s2.toBuilder().tail(textGrowingAdd(s2.tail(), c)).before(s2.last()).last(k).build();
      }
      default -> {
        if (textSentencesContinues(s2, k)) {
          return textSentencesPut(s2, k, c);
        }
        if (s2.abbreviated() && k != TEXT_OTHER_LETTER && k != TEXT_CAPITAL) {
          return s2.toBuilder()
              .tail(textGrowingAdd(TextGrowing.builder().build(), c))
              .place(TextPlace.UNSURE)
              .before(s2.last())
              .last(k)
              .build();
        }
        return textSentencesPut(textSentencesCut(s2), k, c);
      }
    }
  }

  /**
   * Splits a stream of text into sentences, so that each one can be said as soon as it's complete.
   *
   * @param blank Empty lines before the sentence that is still open.
   */
  public record TextStream(TextGrowing blank, TextSentences current) {
    /** Starts with the defaults of the core for all other fields. */
    public static Builder builder() {
      return new Builder();
    }

    /** Starts with the values of this one. */
    public Builder toBuilder() {
      return new Builder(this);
    }

    public static final class Builder {
      private TextGrowing blank;
      private TextSentences current;

      private Builder() {
        blank = TextGrowing.builder().build();
        current = TextSentences.builder().build();
      }

      private Builder(TextStream from) {
        blank = from.blank;
        current = from.current;
      }

      public Builder blank(TextGrowing blank) {
        this.blank = blank;
        return this;
      }

      public Builder current(TextSentences current) {
        this.current = current;
        return this;
      }

      public TextStream build() {
        return new TextStream(blank, current);
      }
    }
  }

  /** Adds empty lines to the sentence that follows them. */
  private static Pair<TextGrowing, TextGrowing> textWhole(TextGrowing blank, List<String> sentences) {
    return Prelude.fold(
      sentences,
      (x, sentence) -> {
        TextGrowing blank2 = x.first();
        TextGrowing out = x.second();
        return textStrip(sentence).isEmpty()
          ? new Pair<TextGrowing, TextGrowing>(textGrowingAdd(blank2, sentence), out)
          : new Pair<TextGrowing, TextGrowing>(
            TextGrowing.builder().build(),
            textGrowingAdd(out, textGrowingText(textGrowingAdd(blank2, sentence)))
          );
      },
      new Pair<TextGrowing, TextGrowing>(blank, TextGrowing.builder().build())
    );
  }

  /** Adds text, and returns the sentences that are certain to be complete now. */
  public static Pair<TextStream, List<String>> textStreamPush(TextStream s, String text) {
    TextSentences current = Prelude.fold(textCodes(text), TextSentencesCore::textSentencesAdd, s.current());
    TextSentences current2 = textGrowingIsEmpty(current.tail()) ? current : textSentencesCut(current);
    Pair<TextGrowing, TextGrowing> value = textWhole(s.blank(), textGrowingPieces(current2.done()));
    TextGrowing blank = value.first();
    TextGrowing out = value.second();
    return new Pair<TextStream, List<String>>(
      new TextStream(blank, current2.toBuilder().done(TextGrowing.builder().build()).build()),
      textGrowingPieces(out)
    );
  }

  /** What is left at the end of the stream. */
  public static List<String> textStreamFinish(TextStream s) {
    String rest = textGrowingText(s.blank()) + textGrowingText(s.current().current());
    return textStrip(rest).isEmpty() ? List.<String>of() : List.of(rest);
  }
}
