// Generated from core/ by `lake exe render`. Don't edit it.

package com.decorumhq.decorum.internal.core;

import static com.decorumhq.decorum.internal.core.TextGrowingCore.*;
import static com.decorumhq.decorum.internal.core.TextTablesCore.*;
import static com.decorumhq.decorum.internal.core.DataNumeralCore.*;

import com.decorumhq.decorum.internal.Pair;
import com.decorumhq.decorum.internal.Prelude;
import java.util.List;
import java.util.Objects;
import java.util.function.Function;

/*
 * # JSON
 *
 * Agents, notes from the model, and values of the application are JSON. It's read and written here, so that every language gets the same
 * values and the same messages for mistakes.
 *
 * Objects keep the order of the author. Numbers keep all their digits. A name that occurs twice in an object is kept twice, and
 * `Json.get` finds the last one, as in JavaScript. What can't be read is an error, and nothing is left out.
 */
public final class DataJsonCore {
  private DataJsonCore() {}

  /** A JSON value. */
  public sealed interface Json_ {
    record Null() implements Json_ {}
    record Bool(boolean value) implements Json_ {}
    /** The number as JavaScript writes it. See {@code Numeral}. */
    record Num(String text) implements Json_ {}
    record Str(String text) implements Json_ {}
    record List(java.util.List<Json_> items) implements Json_ {}
    record Obj(java.util.List<Pair<String, Json_>> fields) implements Json_ {}
  }

  /** The JSON text, without spaces, as {@code JSON.stringify} writes it. */
  public static String jsonText(Json_ json) {
    switch (json) {
      case Json_.Null it -> {
        return "null";
      }
      case Json_.Bool it -> {
        boolean value = it.value();
        return value ? "true" : "false";
      }
      case Json_.Num it -> {
        String text = it.text();
        return text;
      }
      case Json_.Str it -> {
        String text = it.text();
        return Prelude.quote(text);
      }
      case Json_.List it -> {
        List<Json_> items = it.items();
        return "[" + String.join(",", Prelude.map(items, item -> jsonText(item))) + "]";
      }
      case Json_.Obj it -> {
        List<Pair<String, Json_>> fields = it.fields();
        return "{" +
            String.join(
              ",",
              Prelude.map(fields, field -> Prelude.quote(field.first()) + ":" + jsonText(field.second()))
            ) +
            "}";
      }
    }
  }

  /** A JSON text that is the same for every order of the fields, for hashes and to compare values. */
  public static String jsonSorted(Json_ json) {
    switch (json) {
      case Json_.List it -> {
        List<Json_> items = it.items();
        return "[" + String.join(",", Prelude.map(items, item -> jsonSorted(item))) + "]";
      }
      case Json_.Obj it -> {
        List<Pair<String, Json_>> fields = it.fields();
        return "{" +
            String.join(
              ",",
              Prelude.sorted(
                Prelude.map(fields, field -> Prelude.quote(field.first()) + ":" + jsonSorted(field.second()))
              )
            ) +
            "}";
      }
      default -> {
        return jsonText(json);
      }
    }
  }

  /** Whether two values are the same. The order of the fields makes no difference. */
  public static boolean jsonSame(Json_ a, Json_ b) {
    return jsonSorted(a).equals(jsonSorted(b));
  }

  /** The fields of an object, or none for anything else. */
  public static List<Pair<String, Json_>> jsonFields(Json_ json) {
    if (json instanceof Json_.Obj) {
      List<Pair<String, Json_>> fields = ((Json_.Obj) json).fields();
      return fields;
    }
    return List.<Pair<String, Json_>>of();
  }

  /** The field with this name. If there are several, it's the last one. */
  public static Json_ jsonGet(Json_ json, String name) {
    return Prelude.mapSome(
      Prelude.find(Prelude.reverse(jsonFields(json)), field -> field.first().equals(name)),
      field -> field.second()
    );
  }

  /** The items of a list, or none for anything else. */
  public static List<Json_> jsonItems(Json_ json) {
    if (json instanceof Json_.List) {
      List<Json_> items = ((Json_.List) json).items();
      return items;
    }
    return List.<Json_>of();
  }

  /** Whether it's a list. */
  public static boolean jsonIsList(Json_ json) {
    return json instanceof Json_.List;
  }

  /** Whether it's an object. */
  public static boolean jsonIsObject(Json_ json) {
    return json instanceof Json_.Obj;
  }

  /** The text, or {@code null} for anything else. */
  public static String jsonAsText(Json_ json) {
    if (json instanceof Json_.Str) {
      String text = ((Json_.Str) json).text();
      return text;
    }
    return null;
  }

  /** {@code true} or {@code false}, or {@code null} for anything else. */
  public static Boolean jsonAsBool(Json_ json) {
    if (json instanceof Json_.Bool) {
      boolean value = ((Json_.Bool) json).value();
      return Boolean.valueOf(value);
    }
    return null;
  }

  /** A number in ten-thousandths, rounded, or {@code null} if it isn't a number or too large to be compared exactly. */
  public static Long jsonFixed(Json_ json) {
    if (json instanceof Json_.Num) {
      String text = ((Json_.Num) json).text();
      return Prelude.mapSome(numeralRead(text), DataNumeralCore::numeralFixed);
    }
    return null;
  }

  /** A whole number, or {@code null} for anything else. */
  public static Long jsonAsInt(Json_ json) {
    if (json instanceof Json_.Num) {
      String text = ((Json_.Num) json).text();
      String digits = Prelude.takeText(1L, text).equals("-") ? Prelude.dropText(1L, text) : text;
      if (onlyDigits(digits) && Prelude.length(digits) <= 16L && digitsOf(digits) <= LARGEST) {
        return Long.valueOf(digits.equals(text) ? digitsOf(digits) : -digitsOf(digits));
      }
      return null;
    }
    return null;
  }

  /** A number from a JSON text the way it's kept in {@code Json_.Num}. The adapters read some JSON by themselves, and use this for the numbers there. */
  public static String jsonNumber(String written) {
    return Prelude.or(Prelude.mapSome(numeralRead(written), DataNumeralCore::numeralText), written);
  }

  /** A whole number as JSON. */
  public static Json_ jsonOfInt(long value) {
    return new Json_.Num(Long.toString(value));
  }

  /** A name that occurs twice in the same object, here or further inside. */
  public static String jsonTwice(Json_ json) {
    switch (json) {
      case Json_.List it -> {
        List<Json_> items = it.items();
        return Prelude.first(Prelude.filterMap(items, item -> jsonTwice(item)));
      }
      case Json_.Obj it -> {
        List<Pair<String, Json_>> fields = it.fields();
        List<String> names = Prelude.sorted(Prelude.map(fields, field -> field.first()));
        Pair<String, String> found = Prelude.fold(
          names,
          (x, name) -> {
            String before = x.first();
            String found2 = x.second();
            return new Pair<String, String>(name, Objects.equals(before, name) ? name : found2);
          },
          new Pair<String, String>(null, null)
        );
        return Prelude.orGet(
          found.second(),
          () -> Prelude.first(Prelude.filterMap(fields, field -> jsonTwice(field.second())))
        );
      }
      default -> {
        return null;
      }
    }
  }

  /** What was read, or why the text isn't JSON. */
  public sealed interface JsonReading {
    record Value(Json_ json) implements JsonReading {}
    record Wrong(String why) implements JsonReading {}
  }

  /** How deep lists and objects can be inside each other. The stack of some languages is small. */
  private static final long JSON_DEEPEST = 100L;

  /** How many code points a text can have. */
  private static final long JSON_LONGEST = 10000000L;

  /** What has to come next. */
  public enum JsonExpects {
    VALUE,
    VALUE_OR_END,
    NAME,
    NAME_OR_END,
    COLON,
    COMMA_OR_END,
    /** Behind the end only spaces can come. */
    NOTHING,
  }

  /**
   * A list or an object that is still open. The items of a list have an empty name. They're collected in blocks, like the pieces of a
   * {@code TextGrowing}.
   *
   * @param name The name of the field that comes next.
   */
  public record JsonFrame(
    boolean isList,
    List<List<List<Pair<String, Json_>>>> full,
    List<List<Pair<String, Json_>>> blocks,
    List<Pair<String, Json_>> recent,
    String name
  ) {
    /** Starts with the defaults of the core for all other fields. */
    public static Builder builder(boolean isList) {
      return new Builder(isList);
    }

    /** Starts with the values of this one. */
    public Builder toBuilder() {
      return new Builder(this);
    }

    public static final class Builder {
      private boolean isList;
      private List<List<List<Pair<String, Json_>>>> full;
      private List<List<Pair<String, Json_>>> blocks;
      private List<Pair<String, Json_>> recent;
      private String name;

      private Builder(boolean isList) {
        this.isList = isList;
        full = List.<List<List<Pair<String, Json_>>>>of();
        blocks = List.<List<Pair<String, Json_>>>of();
        recent = List.<Pair<String, Json_>>of();
        name = "";
      }

      private Builder(JsonFrame from) {
        isList = from.isList;
        full = from.full;
        blocks = from.blocks;
        recent = from.recent;
        name = from.name;
      }

      public Builder isList(boolean isList) {
        this.isList = isList;
        return this;
      }

      public Builder full(List<List<List<Pair<String, Json_>>>> full) {
        this.full = full;
        return this;
      }

      public Builder blocks(List<List<Pair<String, Json_>>> blocks) {
        this.blocks = blocks;
        return this;
      }

      public Builder recent(List<Pair<String, Json_>> recent) {
        this.recent = recent;
        return this;
      }

      public Builder name(String name) {
        this.name = name;
        return this;
      }

      public JsonFrame build() {
        return new JsonFrame(isList, full, blocks, recent, name);
      }
    }
  }

  public static JsonFrame jsonFrameAdd(JsonFrame f, Json_ json) {
    if (Prelude.size(f.recent()) < 64L) {
      return f.toBuilder()
          .recent(Prelude.append(f.recent(), List.of(new Pair<String, Json_>(f.name(), json))))
          .build();
    }
    if (Prelude.size(f.blocks()) < 64L) {
      return f.toBuilder()
          .blocks(Prelude.append(f.blocks(), List.of(f.recent())))
          .recent(List.of(new Pair<String, Json_>(f.name(), json)))
          .build();
    }
    return f.toBuilder()
        .full(Prelude.append(f.full(), List.of(f.blocks())))
        .blocks(List.of(f.recent()))
        .recent(List.of(new Pair<String, Json_>(f.name(), json)))
        .build();
  }

  public static List<Pair<String, Json_>> jsonFrameFields(JsonFrame f) {
    return Prelude.append(
      Prelude.flatMap(Prelude.append(Prelude.flatMap(f.full(), blocks -> blocks), f.blocks()), block -> block),
      f.recent()
    );
  }

  /**
   * A JSON text that is read token by token.
   *
   * @param frames The lists and objects around this place, the innermost first.
   * @param wrong The first mistake.
   */
  public record JsonReader(JsonExpects expects, List<JsonFrame> frames, Json_ result, String wrong) {
    /** Starts with the defaults of the core for all other fields. */
    public static Builder builder() {
      return new Builder();
    }

    /** Starts with the values of this one. */
    public Builder toBuilder() {
      return new Builder(this);
    }

    public static final class Builder {
      private JsonExpects expects;
      private List<JsonFrame> frames;
      private Json_ result;
      private String wrong;

      private Builder() {
        expects = JsonExpects.VALUE;
        frames = List.<JsonFrame>of();
        result = new Json_.Null();
        wrong = "";
      }

      private Builder(JsonReader from) {
        expects = from.expects;
        frames = from.frames;
        result = from.result;
        wrong = from.wrong;
      }

      public Builder expects(JsonExpects expects) {
        this.expects = expects;
        return this;
      }

      public Builder frames(List<JsonFrame> frames) {
        this.frames = frames;
        return this;
      }

      public Builder result(Json_ result) {
        this.result = result;
        return this;
      }

      public Builder wrong(String wrong) {
        this.wrong = wrong;
        return this;
      }

      public JsonReader build() {
        return new JsonReader(expects, frames, result, wrong);
      }
    }
  }

  private static JsonReader jsonReaderStop(JsonReader r, String why) {
    return r.toBuilder().wrong(why).build();
  }

  /** Takes a value that is complete. */
  private static JsonReader jsonReaderTake(JsonReader r, Json_ json) {
    if (r.frames().isEmpty()) {
      return r.toBuilder().expects(JsonExpects.NOTHING).result(json).build();
    }
    JsonFrame frame = r.frames().getFirst();
    List<JsonFrame> outer = Prelude.drop(r.frames(), 1);
    return r.toBuilder()
        .expects(JsonExpects.COMMA_OR_END)
        .frames(Prelude.append(List.of(jsonFrameAdd(frame, json)), outer))
        .build();
  }

  /** Whether a value can come next. */
  private static boolean jsonReaderWants(JsonReader r) {
    return r.expects() == JsonExpects.VALUE || r.expects() == JsonExpects.VALUE_OR_END;
  }

  /** Opens a list or an object. */
  private static JsonReader jsonReaderEnter(JsonReader r, boolean isList) {
    if (JSON_DEEPEST <= Prelude.size(r.frames())) {
      return jsonReaderStop(
        r,
        "it has more than " + Long.toString(JSON_DEEPEST) + " lists and objects inside each other"
      );
    }
    return r.toBuilder()
        .expects(isList ? JsonExpects.VALUE_OR_END : JsonExpects.NAME_OR_END)
        .frames(Prelude.append(List.of(JsonFrame.builder(isList).build()), r.frames()))
        .build();
  }

  /** The value that a word stands for. */
  private static Json_ jsonWord(String text) {
    if (text.equals("true")) {
      return new Json_.Bool(true);
    }
    return text.equals("false")
      ? new Json_.Bool(false)
      : text.equals("null")
        ? new Json_.Null()
        : Prelude.mapSome(numeralRead(text), n -> new Json_.Num(numeralText(n)));
  }

  /** A token in an error message, with its first 40 code points. */
  private static String jsonShown(String token) {
    return Prelude.quote(Prelude.takeText(40L, token));
  }

  private static String jsonMisplaced(String token) {
    return "there's a " + jsonShown(token) + " where it can't be";
  }

  /** The number that four hexadecimal digits stand for, or {@code null}. */
  private static Long jsonHex(String digits) {
    if (Prelude.length(digits) != 4L) {
      return null;
    }
    return Prelude.<Long, Long>fold(
      textCodes(digits),
      (n, c) -> Prelude.mapSome(
        n,
        n2 -> isDigit(c)
          ? Long.valueOf(n2 * 16L + Math.max(0, c - 48L))
          : 65L <= c && c <= 70L
            ? Long.valueOf(n2 * 16L + Math.max(0, c - 55L))
            : 97L <= c && c <= 102L ? Long.valueOf(n2 * 16L + Math.max(0, c - 87L)) : null
      ),
      Long.valueOf(0L)
    );
  }

  /**
   * A text with backslashes that is read piece by piece.
   *
   * @param open Whether the last piece was a backslash that belongs to the next one.
   * @param half The first half of a character that is written as two, such as <code>&#92;ud83d&#92;ude00</code>. 0 if there's none.
   */
  public record JsonSpelled(TextGrowing text, boolean open, long half, String wrong) {
    /** Starts with the defaults of the core for all other fields. */
    public static Builder builder() {
      return new Builder();
    }

    /** Starts with the values of this one. */
    public Builder toBuilder() {
      return new Builder(this);
    }

    public static final class Builder {
      private TextGrowing text;
      private boolean open;
      private long half;
      private String wrong;

      private Builder() {
        text = TextGrowing.builder().build();
        open = false;
        half = 0L;
        wrong = "";
      }

      private Builder(JsonSpelled from) {
        text = from.text;
        open = from.open;
        half = from.half;
        wrong = from.wrong;
      }

      public Builder text(TextGrowing text) {
        this.text = text;
        return this;
      }

      public Builder open(boolean open) {
        this.open = open;
        return this;
      }

      public Builder half(long half) {
        this.half = half;
        return this;
      }

      public Builder wrong(String wrong) {
        this.wrong = wrong;
        return this;
      }

      public JsonSpelled build() {
        return new JsonSpelled(text, open, half, wrong);
      }
    }
  }

  /** Adds what a piece stands for. Half a character on its own becomes U+FFFD. */
  private static JsonSpelled jsonSpelledWrite(JsonSpelled s, String piece) {
    return s.toBuilder()
        .text(textGrowingAdd(s.text(), s.half() == 0L ? piece : "�" + piece))
        .open(false)
        .half(0L)
        .build();
  }

  /** Reads the piece behind a backslash. Only its start belongs to the backslash. */
  private static JsonSpelled jsonSpelledEscape(JsonSpelled s, String piece) {
    Function<String, JsonSpelled> simple = c -> jsonSpelledWrite(s, c + Prelude.dropText(1L, piece));
    String c = Prelude.takeText(1L, piece);
    if (c.equals("\"")) {
      return simple.apply("\"");
    }
    if (c.equals("\\")) {
      return simple.apply("\\");
    }
    if (c.equals("/")) {
      return simple.apply("/");
    }
    if (c.equals("n")) {
      return simple.apply("\n");
    }
    if (c.equals("r")) {
      return simple.apply(Prelude.charOf(13L));
    }
    if (c.equals("t")) {
      return simple.apply(Prelude.charOf(9L));
    }
    if (c.equals("b")) {
      return simple.apply(Prelude.charOf(8L));
    }
    if (c.equals("f")) {
      return simple.apply(Prelude.charOf(12L));
    }
    if (c.equals("u")) {
      String rest = Prelude.dropText(5L, piece);
      Long n = jsonHex(Prelude.takeText(4L, Prelude.dropText(1L, piece)));
      if (n == null) {
        return s.toBuilder().wrong("a \\u in a text needs four hexadecimal digits behind it").build();
      }
      if (55296L <= n && n < 56320L) {
        JsonSpelled s2 = s.half() == 0L ? s : jsonSpelledWrite(s, "");
        return rest.isEmpty() ? s2.toBuilder().open(false).half(n).build() : jsonSpelledWrite(s2, "�" + rest);
      }
      if (56320L <= n && n < 57344L) {
        if (s.half() == 0L) {
          return jsonSpelledWrite(s, "�" + rest);
        }
        return jsonSpelledWrite(
          s.toBuilder().half(0L).build(),
          Prelude.charOf(65536L + Math.max(0, s.half() - 55296L) * 1024L + Math.max(0, n - 56320L)) + rest
        );
      }
      return jsonSpelledWrite(s, Prelude.charOf(n) + rest);
    }
    return s.toBuilder().wrong("a text has a backslash before " + jsonShown(c) + ", which has no meaning").build();
  }

  /** Reads the next piece. */
  private static JsonSpelled jsonSpelledNext(JsonSpelled s, String piece) {
    return !s.wrong().isEmpty()
      ? s
      : s.open()
        ? jsonSpelledEscape(s, piece)
        : piece.equals("\\") ? s.toBuilder().open(true).build() : jsonSpelledWrite(s, piece);
  }

  /** What a token that starts with a quote stands for, and what's wrong with it. One of them is empty. */
  private static Pair<String, String> jsonSpelled(String token) {
    long size = Prelude.length(token);
    String inner = Prelude.takeText(Math.max(0, size - 2L), Prelude.dropText(1L, token));
    String open = "a text doesn't end, or it has a line break or another control character in it. Write that like \\n";
    if (size < 2L || !Prelude.dropText(Math.max(0, size - 1L), token).equals("\"")) {
      return new Pair<String, String>("", open);
    }
    if (!Prelude.has(inner, "\\")) {
      return new Pair<String, String>(inner, "");
    }
    JsonSpelled s = Prelude.fold(
      Prelude.pieces(inner, "\\"),
      DataJsonCore::jsonSpelledNext,
      JsonSpelled.builder().build()
    );
    if (!s.wrong().isEmpty()) {
      return new Pair<String, String>("", s.wrong());
    }
    return s.open()
      ? new Pair<String, String>("", open)
      : new Pair<String, String>(textGrowingText((s.half() == 0L ? s : jsonSpelledWrite(s, "")).text()), "");
  }

  /** Takes a text that is complete, which can be the name of a field. */
  private static JsonReader jsonReaderSpell(JsonReader r, String text) {
    if (jsonReaderWants(r)) {
      return jsonReaderTake(r, new Json_.Str(text));
    }
    if (!r.frames().isEmpty()) {
      JsonFrame frame = r.frames().getFirst();
      List<JsonFrame> outer = Prelude.drop(r.frames(), 1);
      return r.expects() == JsonExpects.NAME || r.expects() == JsonExpects.NAME_OR_END
        ? r.toBuilder()
            .expects(JsonExpects.COLON)
            .frames(Prelude.append(List.of(frame.toBuilder().name(text).build()), outer))
            .build()
        : jsonReaderStop(r, "there's a text where it can't be");
    }
    return jsonReaderStop(r, "there's a text where it can't be");
  }

  /** The end of the innermost list or object. {@code before} is what else could have come. */
  private static JsonReader jsonReaderLeave(JsonReader r, boolean isList, JsonExpects before, String token) {
    if (!r.frames().isEmpty()) {
      JsonFrame frame = r.frames().getFirst();
      List<JsonFrame> outer = Prelude.drop(r.frames(), 1);
      if (frame.isList() == isList && (r.expects() == before || r.expects() == JsonExpects.COMMA_OR_END)) {
        return jsonReaderTake(
          r.toBuilder().frames(outer).build(),
          isList
            ? new Json_.List(Prelude.map(jsonFrameFields(frame), field -> field.second()))
            : new Json_.Obj(jsonFrameFields(frame))
        );
      }
      return jsonReaderStop(r, jsonMisplaced(token));
    }
    return jsonReaderStop(r, jsonMisplaced(token));
  }

  /** Takes a value that {@code token} stands for, if one can come here. */
  private static JsonReader jsonReaderValue(JsonReader r, Json_ json, String token) {
    return jsonReaderWants(r) ? jsonReaderTake(r, json) : jsonReaderStop(r, jsonMisplaced(token));
  }

  /** Reads the next token. */
  private static JsonReader jsonReaderNext(JsonReader r, String token) {
    if (!r.wrong().isEmpty()) {
      return r;
    }
    if (token.equals(":")) {
      return r.expects() == JsonExpects.COLON
        ? r.toBuilder().expects(JsonExpects.VALUE).build()
        : jsonReaderStop(r, jsonMisplaced(token));
    }
    if (token.equals(",")) {
      return r.expects() == JsonExpects.COMMA_OR_END
        ? r.toBuilder()
            .expects(
              Prelude.or(Prelude.mapSome(Prelude.first(r.frames()), f -> f.isList()), false)
                ? JsonExpects.VALUE
                : JsonExpects.NAME
            )
            .build()
        : jsonReaderStop(r, jsonMisplaced(token));
    }
    if (token.equals("{")) {
      return jsonReaderWants(r) ? jsonReaderEnter(r, false) : jsonReaderStop(r, jsonMisplaced(token));
    }
    if (token.equals("}")) {
      return jsonReaderLeave(r, false, JsonExpects.NAME_OR_END, token);
    }
    if (token.equals("[")) {
      return jsonReaderWants(r) ? jsonReaderEnter(r, true) : jsonReaderStop(r, jsonMisplaced(token));
    }
    if (token.equals("]")) {
      return jsonReaderLeave(r, true, JsonExpects.VALUE_OR_END, token);
    }
    if (Prelude.takeText(1L, token).equals("\"")) {
      Pair<String, String> value = jsonSpelled(token);
      String text = value.first();
      String wrong = value.second();
      return wrong.isEmpty() ? jsonReaderSpell(r, text) : jsonReaderStop(r, wrong);
    }
    Json_ json = jsonWord(token);
    if (json != null) {
      return jsonReaderValue(r, json, token);
    }
    String trimmed = Prelude.trim(token);
    if (trimmed.isEmpty()) {
      return r;
    }
    Json_ json2 = jsonWord(trimmed);
    if (json2 != null) {
      return jsonReaderValue(r, json2, trimmed);
    }
    long first = Prelude.codeOf(trimmed);
    return jsonReaderStop(
      r,
      jsonShown(trimmed) +
      (isDigit(first) || first == 45L
        ? " isn't written like a number in JSON, or it's too large or too small"
        : " isn't a value. Texts and names need double quotes")
    );
  }

  /** Where the first mistake is, for a text that has one: {@code line 3, character 14}. */
  private static String jsonPlace(String text) {
    Pair<JsonReader, Pair<Long, String>> value = Prelude.fold(
      Prelude.tokens(text),
      (x, token) -> {
        JsonReader r = x.first();
        long before = x.second().first();
        String last = x.second().second();
        return r.wrong().isEmpty()
          ? new Pair<JsonReader, Pair<Long, String>>(
            jsonReaderNext(r, token),
            new Pair<Long, String>(before + Prelude.length(last), token)
          )
          : new Pair<JsonReader, Pair<Long, String>>(r, new Pair<Long, String>(before, last));
      },
      new Pair<JsonReader, Pair<Long, String>>(JsonReader.builder().build(), new Pair<Long, String>(0L, ""))
    );
    long before = value.second().first();
    String bad = value.second().second();
    long spaces = Prelude.size(Prelude.takeWhile(Prelude.chars(bad), c -> Prelude.trim(c).isEmpty()));
    List<String> lines = Prelude.split(Prelude.takeText(before + spaces, text), "\n");
    return "line " + Long.toString(Prelude.size(lines)) + ", character " +
        Long.toString(Prelude.length(Prelude.or(Prelude.last(lines), "")) + 1L);
  }

  /** Reads a JSON text. */
  public static JsonReading jsonRead(String text) {
    if (JSON_LONGEST < Prelude.length(text)) {
      return new JsonReading.Wrong("it has more than " + Long.toString(JSON_LONGEST) + " characters");
    }
    JsonReader r = Prelude.fold(Prelude.tokens(text), DataJsonCore::jsonReaderNext, JsonReader.builder().build());
    if (!r.wrong().isEmpty()) {
      return new JsonReading.Wrong(r.wrong() + " (" + jsonPlace(text) + ")");
    }
    return r.expects() == JsonExpects.NOTHING
      ? new JsonReading.Value(r.result())
      : new JsonReading.Wrong("it ends too early");
  }
}
