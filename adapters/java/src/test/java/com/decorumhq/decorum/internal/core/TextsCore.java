// Generated from core/ by `lake exe render`. Don't edit it.

package com.decorumhq.decorum.internal.core;

import static com.decorumhq.decorum.internal.core.TextTablesCore.*;
import static com.decorumhq.decorum.internal.core.TextNormalCore.*;
import static com.decorumhq.decorum.internal.core.TextWordsCore.*;
import static com.decorumhq.decorum.internal.core.TextCharactersCore.*;
import static com.decorumhq.decorum.internal.core.TextSentencesCore.*;
import static com.decorumhq.decorum.internal.core.TextLinesCore.*;
import static com.decorumhq.decorum.internal.core.DataNumeralCore.*;
import static com.decorumhq.decorum.internal.core.DataJsonCore.*;
import static com.decorumhq.decorum.internal.core.DataCompareCore.*;
import static com.decorumhq.decorum.internal.core.ValuesDayCore.*;
import static com.decorumhq.decorum.internal.core.ValuesLocaleCore.*;
import static com.decorumhq.decorum.internal.core.ValuesLanguagesCore.*;
import static com.decorumhq.decorum.internal.core.ValuesKindsCore.*;

import com.decorumhq.decorum.internal.Pair;
import com.decorumhq.decorum.internal.Prelude;
import java.util.List;
import java.util.function.Function;

/*
 * # Answers calls of the functions about texts, JSON and values
 *
 * `answer` takes a call as JSON, such as `["plain", "Hello!"]`, and returns the result as JSON. It's printed for every language next to its tests,
 * so each of them has to give the same answers.
 */
public final class TextsCore {
  private TextsCore() {}

  private static Json_ textsTexts(List<String> items) {
    return new Json_.List(Prelude.map(items, text -> new Json_.Str(text)));
  }

  private static Json_ textsMaybe(Json_ json) {
    return Prelude.or(json, new Json_.Null());
  }

  private static String textsText(Json_ json) {
    return Prelude.or(Prelude.mapSome(json, DataJsonCore::jsonAsText), "");
  }

  private static Kind textsKindIn(Json_ json) {
    return Prelude.orGet(kindOfJson(json), () -> new Kind.Custom("not a kind"));
  }

  private static Json_ textsReadJson(Read read) {
    switch (read) {
      case Read.Value it -> {
        String data = it.data();
        String text = it.text();
        JsonReading value = jsonRead(data);
        Json_ value2;
        if (value instanceof JsonReading.Value) {
          Json_ value3 = ((JsonReading.Value) value).json();
          value2 = value3;
        } else if (value instanceof JsonReading.Wrong) {
          String why = ((JsonReading.Wrong) value).why();
          value2 = new Json_.Str(why);
        } else {
          throw Prelude.unreachable();
        }
        return new Json_.Obj(
          List.of(new Pair<String, Json_>("value", value2), new Pair<String, Json_>("text", new Json_.Str(text)))
        );
      }
      case Read.Problem it -> {
        String why = it.why();
        return new Json_.Obj(List.of(new Pair<String, Json_>("problem", new Json_.Str(why))));
      }
      case Read.Unfit it -> {
        return new Json_.Null();
      }
      case Read.Outside it -> {
        return new Json_.Str("outside");
      }
    }
  }

  private static Json_ textsSlot(TextSlot slot) {
    if (slot instanceof TextSlot.Words) {
      String text = ((TextSlot.Words) slot).text();
      return new Json_.Str(text);
    }
    if (slot instanceof TextSlot.Value) {
      String name = ((TextSlot.Value) slot).name();
      return new Json_.List(List.<Json_>of(new Json_.Str(name)));
    }
    throw Prelude.unreachable();
  }

  /** The sentences after each piece of a stream, and what is left at the end. */
  private static Json_ textsStream(List<String> pieces) {
    Pair<TextStream, JsonFrame> all = Prelude.fold(
      pieces,
      (all2, piece) -> {
        Pair<TextStream, List<String>> next = textStreamPush(all2.first(), piece);
        return new Pair<TextStream, JsonFrame>(next.first(), jsonFrameAdd(all2.second(), textsTexts(next.second())));
      },
      new Pair<TextStream, JsonFrame>(TextStream.builder().build(), JsonFrame.builder(true).build())
    );
    return new Json_.List(
      Prelude.map(
        jsonFrameFields(jsonFrameAdd(all.second(), textsTexts(textStreamFinish(all.first())))),
        field -> field.second()
      )
    );
  }

  /** What reading a JSON text with {@code n} characters gives, for the largest numbers that are allowed. Such a text is too long for a recording. */
  private static Json_ textsLong(long n) {
    String more = Prelude.fold(
      Prelude.chars("1234567"),
      (all, x) -> String.join("", List.of(all, all, all, all, all, all, all, all, all, all)),
      "é"
    );
    JsonReading value = jsonRead(Prelude.quote(Prelude.takeText(Math.max(0, n - 2L), more)));
    if (value instanceof JsonReading.Value) {
      Json_ json = ((JsonReading.Value) value).json();
      return jsonOfInt(Prelude.length(textsText(json)));
    }
    if (value instanceof JsonReading.Wrong) {
      String why = ((JsonReading.Wrong) value).why();
      return new Json_.Str(why);
    }
    throw Prelude.unreachable();
  }

  /** A number that changes with each character. */
  private static long textsSum(String text) {
    return Prelude.fold(textCodes(text), (n, c) -> Prelude.mod(n * 31L + c, 1000003L), 0L);
  }

  /**
   * {@code lake exe render} refuses to go on if one is missing. A wrong character in a table only matters for a few texts, and no other test
   * would get to all of them.
   */
  private static final List<String> TEXTS_TABLES = List.of(
    TEXT_WORD_BLOCKS,
    TEXT_WORD_KINDS,
    TEXT_BREAK_BLOCKS,
    TEXT_BREAK_KINDS,
    TEXT_DECOMPOSED_TABLE,
    TEXT_DECOMPOSED_PARTS,
    TEXT_PAIRED_TABLE,
    TEXT_PAIRED_PARTS,
    TEXT_SMALL_TABLE,
    TEXT_ORDER_TABLE,
    LOCALE_LOCALE_TABLE,
    LOCALE_WEEKDAY_TABLE,
    LOCALE_MONTH_TABLE,
    LOCALE_PATTERN_TABLE,
    LOCALE_ALIAS_TABLE,
    LOCALE_NAME_TABLE,
    LOCALE_PLACE_TABLE
  );

  private static Json_ textsCall(String f, List<Json_> args) {
    Function<Long, Json_> arg = i -> Prelude.or(Prelude.first(Prelude.drop(args, i)), new Json_.Null());
    Function<Long, String> str = i -> textsText(Prelude.first(Prelude.drop(args, i)));
    if (f.equals("normal")) {
      return new Json_.Str(textNormal(str.apply(0L)));
    }
    if (f.equals("plain")) {
      return new Json_.Str(textPlain(str.apply(0L)));
    }
    if (f.equals("lower")) {
      return new Json_.Str(textLower(str.apply(0L)));
    }
    if (f.equals("strip")) {
      return new Json_.Str(textStrip(str.apply(0L)));
    }
    if (f.equals("oneLine")) {
      return new Json_.Str(textOneLine(str.apply(0L)));
    }
    if (f.equals("spacedOnce")) {
      return new Json_.Str(textSpacedOnce(str.apply(0L)));
    }
    if (f.equals("reading")) {
      return new Json_.Str(
        List.of("yes", "no").contains(textOneWord(str.apply(0L))) ? textOneWord(str.apply(0L)) : "other"
      );
    }
    if (f.equals("found")) {
      return new Json_.Bool(Prelude.has(" " + textPlain(str.apply(0L)) + " ", " " + textPlain(str.apply(1L)) + " "));
    }
    if (f.equals("characters")) {
      return textsTexts(textCharacters(str.apply(0L)));
    }
    if (f.equals("upTo")) {
      return new Json_.Str(textUpTo(str.apply(0L), str.apply(1L)));
    }
    if (f.equals("stream")) {
      return textsStream(Prelude.filterMap(jsonItems(arg.apply(0L)), DataJsonCore::jsonAsText));
    }
    if (f.equals("slots")) {
      return new Json_.List(Prelude.map(textSlots(str.apply(0L)), TextsCore::textsSlot));
    }
    if (f.equals("isName")) {
      return new Json_.Bool(textIsName(str.apply(0L)));
    }
    if (f.equals("either")) {
      return new Json_.Str(textEither(Prelude.filterMap(jsonItems(arg.apply(0L)), DataJsonCore::jsonAsText)));
    }
    if (f.equals("read")) {
      JsonReading value = jsonRead(str.apply(0L));
      if (value instanceof JsonReading.Value) {
        Json_ json = ((JsonReading.Value) value).json();
        return new Json_.List(List.<Json_>of(new Json_.Str(jsonText(json)), new Json_.Str(jsonSorted(json))));
      }
      if (value instanceof JsonReading.Wrong) {
        String why = ((JsonReading.Wrong) value).why();
        return new Json_.Str(why);
      }
      throw Prelude.unreachable();
    }
    if (f.equals("long")) {
      return textsLong(digitsOf(jsonText(arg.apply(0L))));
    }
    if (f.equals("tables")) {
      return new Json_.List(Prelude.map(TEXTS_TABLES, table -> jsonOfInt(textsSum(table))));
    }
    if (f.equals("same")) {
      return new Json_.Bool(jsonSame(arg.apply(0L), arg.apply(1L)));
    }
    if (f.equals("fits")) {
      return new Json_.Bool(jsonFits(arg.apply(0L), arg.apply(1L)));
    }
    if (f.equals("fixed")) {
      return textsMaybe(Prelude.mapSome(jsonFixed(arg.apply(0L)), DataJsonCore::jsonOfInt));
    }
    if (f.equals("types")) {
      return new Json_.List(
        List.<Json_>of(
          new Json_.Bool(jsonIsList(arg.apply(0L))),
          new Json_.Bool(jsonIsObject(arg.apply(0L))),
          textsMaybe(Prelude.mapSome(jsonAsBool(arg.apply(0L)), value -> new Json_.Bool(value))),
          textsMaybe(Prelude.mapSome(jsonAsInt(arg.apply(0L)), DataJsonCore::jsonOfInt))
        )
      );
    }
    if (f.equals("fields")) {
      JsonReading value = jsonRead(str.apply(0L));
      Json_ json;
      if (value instanceof JsonReading.Value) {
        Json_ json2 = ((JsonReading.Value) value).json();
        json = json2;
      } else if (value instanceof JsonReading.Wrong) {
        json = new Json_.Null();
      } else {
        throw Prelude.unreachable();
      }
      return new Json_.List(
        List.<Json_>of(
          textsTexts(Prelude.map(jsonFields(json), field -> field.first())),
          textsMaybe(jsonGet(json, str.apply(1L))),
          textsMaybe(Prelude.mapSome(jsonTwice(json), text -> new Json_.Str(text)))
        )
      );
    }
    if (f.equals("number")) {
      return new Json_.Str(jsonNumber(str.apply(0L)));
    }
    if (f.equals("phrase")) {
      return textsMaybe(
        Prelude.mapSome(
          phraseOfJson(arg.apply(0L)),
          phrase -> new Json_.List(
            List.<Json_>of(phraseJson(phrase), new Json_.Str(phraseTextIn(phrase, str.apply(1L))))
          )
        )
      );
    }
    if (f.equals("hint")) {
      return new Json_.Str(kindHint(textsKindIn(arg.apply(0L))));
    }
    if (f.equals("kind")) {
      return kindJson(textsKindIn(arg.apply(0L)));
    }
    if (f.equals("form")) {
      return new Json_.Str(kindForm(textsKindIn(arg.apply(0L))));
    }
    if (f.equals("accepts")) {
      return new Json_.Bool(kindAccepts(textsKindIn(arg.apply(0L)), arg.apply(1L)));
    }
    if (f.equals("locale")) {
      return textsMaybe(Prelude.mapSome(kindLocale(textsKindIn(arg.apply(0L))), text -> new Json_.Str(text)));
    }
    if (f.equals("fault")) {
      return textsMaybe(Prelude.mapSome(kindFault(textsKindIn(arg.apply(0L))), text -> new Json_.Str(text)));
    }
    if (f.equals("value")) {
      return textsReadJson(kindRead(textsKindIn(arg.apply(0L)), str.apply(1L), str.apply(2L), str.apply(3L)));
    }
    if (f.equals("answer")) {
      return textsReadJson(readOfAnswer(arg.apply(0L)));
    }
    if (f.equals("languageName")) {
      return new Json_.Str(languageName(str.apply(0L)));
    }
    if (f.equals("among")) {
      return textsMaybe(
        Prelude.mapSome(
          among(Prelude.filterMap(jsonItems(arg.apply(0L)), DataJsonCore::jsonAsText), str.apply(1L)),
          text -> new Json_.Str(text)
        )
      );
    }
    if (f.equals("tag")) {
      return textsMaybe(Prelude.mapSome(localeUsual(str.apply(0L)), text -> new Json_.Str(text)));
    }
    if (f.equals("isKnown")) {
      return new Json_.Bool(localeIsKnown(str.apply(0L)));
    }
    if (f.equals("parts")) {
      Locale l = localeOf(str.apply(0L));
      return textsMaybe(
        Prelude.mapSome(
          momentRead(str.apply(1L)),
          m -> new Json_.List(
            List.<Json_>of(
              new Json_.Str(localeDayText(l, m.day())),
              new Json_.Str(localeTimeText(l, Prelude.or(m.minute(), 0L))),
              new Json_.Str(dayShort(m.day()))
            )
          )
        )
      );
    }
    if (f.equals("moments")) {
      Locale l = localeOf(str.apply(0L));
      return textsTexts(
        Prelude.map(
          jsonItems(arg.apply(1L)),
          moment -> Prelude.or(Prelude.mapSome(momentRead(textsText(moment)), m -> localeMomentText(l, m)), "")
        )
      );
    }
    if (f.equals("moment")) {
      return new Json_.Str(
        Prelude.orGet(
          Prelude.mapSome(momentRead(str.apply(0L)), ValuesDayCore::momentText),
          () -> momentFault(str.apply(0L))
        )
      );
    }
    if (f.equals("at")) {
      return new Json_.Str(
        momentText(momentAt(digitsOf(jsonText(arg.apply(0L))), Prelude.or(jsonAsInt(arg.apply(1L)), 0L)))
      );
    }
    if (f.equals("coming")) {
      return textsMaybe(Prelude.mapSome(dayRead(str.apply(0L)), day -> new Json_.Str(comingDays(day))));
    }
    return new Json_.Str("there's no function " + f);
  }

  /**
   * Calls a function with a text of many lines: a start, and any two of the characters in the last argument, one for each rule. The answer would
   * be too long for a recording, so this is a number that depends on all of it.
   */
  private static String textsNeighbours(List<Json_> args) {
    Function<Long, String> str = i -> textsText(Prelude.first(Prelude.drop(args, i)));
    List<String> roles = Prelude.chars(str.apply(2L));
    Json_ lines = new Json_.Str(
      String.join("\n", Prelude.flatMap(roles, a -> Prelude.map(roles, b -> str.apply(1L) + a + b)))
    );
    return Long.toString(
      textsSum(
        jsonText(
          textsCall(
            str.apply(0L),
            List.<Json_>of(str.apply(0L).equals("stream") ? new Json_.List(List.<Json_>of(lines)) : lines)
          )
        )
      )
    );
  }

  /** Answers a line. */
  public static String textsAnswer(String line) {
    JsonReading value = jsonRead(line);
    if (value instanceof JsonReading.Value && ((JsonReading.Value) value).json() instanceof Json_.List &&
        !((Json_.List) ((JsonReading.Value) value).json()).items().isEmpty() &&
        ((Json_.List) ((JsonReading.Value) value).json()).items().getFirst() instanceof Json_.Str) {
      String f = ((Json_.Str) ((Json_.List) ((JsonReading.Value) value).json()).items().getFirst()).text();
      List<Json_> args = Prelude.drop(((Json_.List) ((JsonReading.Value) value).json()).items(), 1);
      return f.equals("neighbours") ? textsNeighbours(args) : jsonText(textsCall(f, args));
    }
    if (value instanceof JsonReading.Value) {
      return "a line has to be a list that starts with the name of a function";
    }
    if (value instanceof JsonReading.Wrong) {
      String why = ((JsonReading.Wrong) value).why();
      return why;
    }
    throw Prelude.unreachable();
  }
}
