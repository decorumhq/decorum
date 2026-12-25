// Generated from core/ by `lake exe render`. Don't edit it.

package com.decorumhq.decorum.internal.core;

import static com.decorumhq.decorum.internal.core.TextGrowingCore.*;
import static com.decorumhq.decorum.internal.core.TextTablesCore.*;

import com.decorumhq.decorum.internal.Prelude;
import java.util.List;
import java.util.function.Function;

/*
 * # Taking texts apart
 *
 * Lines with values in them, names, lists for a reader, and the one-word answers of a model.
 */
public final class TextLinesCore {
  private TextLinesCore() {}

  /** A part of a line such as <code>Move {visit}?</code>. */
  public sealed interface TextSlot {
    record Words(String text) implements TextSlot {}
    record Value(String name) implements TextSlot {}
  }

  /**
   * A line that is being divided.
   *
   * @param done What ends with the name of a value, without the brace behind it.
   * @param tail What comes after that.
   * @param isOpen Whether {@code tail} has an open brace.
   */
  public record TextSlots(TextGrowing done, TextGrowing tail, boolean isOpen) {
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
      private TextGrowing tail;
      private boolean isOpen;

      private Builder() {
        done = TextGrowing.builder().build();
        tail = TextGrowing.builder().build();
        isOpen = false;
      }

      private Builder(TextSlots from) {
        done = from.done;
        tail = from.tail;
        isOpen = from.isOpen;
      }

      public Builder done(TextGrowing done) {
        this.done = done;
        return this;
      }

      public Builder tail(TextGrowing tail) {
        this.tail = tail;
        return this;
      }

      public Builder isOpen(boolean isOpen) {
        this.isOpen = isOpen;
        return this;
      }

      public TextSlots build() {
        return new TextSlots(done, tail, isOpen);
      }
    }
  }

  private static TextSlots textSlotsAdd(TextSlots s, String piece) {
    if (s.isOpen() && piece.equals("}")) {
      return TextSlots.builder().done(textGrowingAdd(s.done(), textGrowingText(s.tail()))).build();
    }
    return s.toBuilder().tail(textGrowingAdd(s.tail(), piece)).isOpen(s.isOpen() || piece.equals("{")).build();
  }

  private static List<TextSlot> textWordsIn(String text) {
    return text.isEmpty() ? List.<TextSlot>of() : List.<TextSlot>of(new TextSlot.Words(text));
  }

  /** Splits a line like <code>Move {visit}?</code> into words and the names of values. Braces that don't belong to a pair are words. */
  public static List<TextSlot> textSlots(String line) {
    TextSlots s = Prelude.fold(Prelude.pieces(line, "{}"), TextLinesCore::textSlotsAdd, TextSlots.builder().build());
    return Prelude.append(
      Prelude.flatMap(textGrowingPieces(s.done()), part -> {
        String name = Prelude.or(Prelude.last(Prelude.split(part, "{")), "");
        return Prelude.append(
          textWordsIn(
            Prelude.takeText(Math.max(0, Math.max(0, Prelude.length(part) - Prelude.length(name)) - 1L), part)
          ),
          List.<TextSlot>of(new TextSlot.Value(textStrip(name)))
        );
      }),
      textWordsIn(textGrowingText(s.tail()))
    );
  }

  /** Whether a text can be the name of a fact: letters, digits and {@code _}, without a digit at the start. */
  public static boolean textIsName(String text) {
    List<Long> all = textCodes(text);
    return Prelude.or(Prelude.mapSome(Prelude.first(all), c -> c == 95L || textIsLetter(c)), false) &&
        Prelude.all(all, c -> c == 95L || textIsSpelled(c));
  }

  /** A list for people to choose from: {@code "a"}, {@code "a" or "b"}, {@code "a", "b", or "c"}. */
  public static String textEither(List<String> texts) {
    List<String> value = Prelude.reverse(texts);
    if (value.isEmpty()) {
      return "";
    }
    if (!value.isEmpty() && Prelude.drop(value, 1).isEmpty()) {
      String one = value.getFirst();
      return one;
    }
    if (!value.isEmpty() && !Prelude.drop(value, 1).isEmpty() && Prelude.drop(Prelude.drop(value, 1), 1).isEmpty()) {
      String b = value.getFirst();
      String a = Prelude.drop(value, 1).getFirst();
      return a + " or " + b;
    }
    if (!value.isEmpty()) {
      String last = value.getFirst();
      List<String> before = Prelude.drop(value, 1);
      return String.join(", ", Prelude.reverse(before)) + ", or " + last;
    }
    throw Prelude.unreachable();
  }

  /** A text the way evals compare it: on one line, without extra spaces, and in small letters. */
  static String textLoose(String text) {
    return textLower(textOneLine(text));
  }

  /** The text with every run of spaces and line breaks as one space, also at both ends. */
  public static String textSpacedOnce(String text) {
    List<Long> all = textCodes(text);
    Function<Long, String> side = c -> c != null && textIsBlank(c) ? " " : "";
    String inner = textOneLine(text);
    return inner.isEmpty()
      ? side.apply(Prelude.first(all))
      : side.apply(Prelude.first(all)) + inner + side.apply(Prelude.last(all));
  }

  /** What a model has written behind its thoughts, if it starts with them. */
  private static String textWithoutThoughts(String text) {
    List<String> value = Prelude.split(text, "<think>");
    if (!value.isEmpty() && !Prelude.drop(value, 1).isEmpty()) {
      String before = value.getFirst();
      String rest = Prelude.dropText(Prelude.length(before) + 7L, text);
      List<String> value2 = Prelude.split(rest, "</think>");
      if (!value2.isEmpty() && !Prelude.drop(value2, 1).isEmpty()) {
        String thoughts = value2.getFirst();
        return textStrip(before).isEmpty() ? Prelude.dropText(Prelude.length(thoughts) + 8L, rest) : text;
      }
      return text;
    }
    return text;
  }

  /** The letters from a to z in an answer that should be one word, such as "yes" for <code>**Yes.**</code>. */
  public static String textOneWord(String text) {
    return String.join(
      "",
      Prelude.filter(
        Prelude.chars(textLower(textStrip(textWithoutThoughts(text)))),
        c -> 97L <= Prelude.codeOf(c) && Prelude.codeOf(c) <= 122L
      )
    );
  }
}
