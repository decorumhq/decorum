// Generated from core/ by `lake exe render`. Don't edit it.

package com.decorumhq.decorum.internal.core;

import static com.decorumhq.decorum.internal.core.TextTablesCore.*;
import static com.decorumhq.decorum.internal.core.TextLinesCore.*;
import static com.decorumhq.decorum.internal.core.DataNumeralCore.*;
import static com.decorumhq.decorum.internal.core.DataJsonCore.*;
import static com.decorumhq.decorum.internal.core.ValuesDayCore.*;
import static com.decorumhq.decorum.internal.core.ValuesLocaleCore.*;
import static com.decorumhq.decorum.internal.core.ValuesLanguagesCore.*;

import com.decorumhq.decorum.internal.Pair;
import com.decorumhq.decorum.internal.Prelude;
import java.util.List;
import java.util.function.Function;

/*
 * # Kinds: how the model writes a value
 *
 * Each kind has a hint for the model, checks what the model has written, and gives the text that is said for it.
 */
public final class ValuesKindsCore {
  private ValuesKindsCore() {}

  /** The kind of value that a question accepts. */
  public sealed interface Kind {
    /** Any text. This is the default. */
    record Text() implements Kind {}
    /** A number, such as {@code 1250.5}. */
    record Number() implements Kind {}
    /** A whole number. */
    record Integer() implements Kind {}
    record YesNo() implements Kind {}
    /** A yes or no with its own words for both, such as "it is faulty" and "it is not faulty". */
    record YesNoAs(Phrase yes, Phrase no) implements Kind {}
    /** A code with this many digits. The value is a text, because it can start with a zero. It's said digit by digit. */
    record Digits(long count) implements Kind {}
    /**
     * A calendar day, like {@code 2027-01-14}. With a locale, it's always said the way it's done there.
     *
     * @param locale can be {@code null}
     */
    record Date(String locale) implements Kind {}
    /**
     * A time of day in 24 hours, like {@code 18:30}.
     *
     * @param locale can be {@code null}
     */
    record Time(String locale) implements Kind {}
    /**
     * A phone number with its country code. {@code home} is the country code of most users, like {@code +1}, for numbers without one.
     *
     * @param home can be {@code null}
     */
    record Phone(String home) implements Kind {}
    record Email() implements Kind {}
    /** One of a few fixed values. */
    record OneOf(List<String> values) implements Kind {}
    /** A kind whose code runs in the application. */
    record Custom(String hint) implements Kind {}
  }

  /** What became of something that the model wrote. */
  public sealed interface Read {
    /** {@code data} is the value as JSON text, and {@code text} is said for it. */
    record Value(String data, String text) implements Read {}
    /** What's wrong, for the model. */
    record Problem(String why) implements Read {}
    /** It doesn't fit, and the model is told the hint again. */
    record Unfit() implements Read {}
    /** The code of the application has to read it. See {@code readOfAnswer}. */
    record Outside() implements Read {}
  }

  private static Read quotedValue(String value, String text) {
    return new Read.Value(Prelude.quote(value), text);
  }

  /** {@code text} as often as {@code times} says. */
  private static String repeated(String text, long n) {
    if (n == 0L) {
      return "";
    }
    long times = n - 1;
    return text + repeated(text, times);
  }

  /** Tells the model how to write the value. */
  public static String kindHint(Kind kind) {
    if (kind instanceof Kind.Text) {
      return "";
    }
    if (kind instanceof Kind.Number) {
      return "a number in digits";
    }
    if (kind instanceof Kind.Integer) {
      return "a whole number in digits";
    }
    if (kind instanceof Kind.YesNo) {
      return "true or false";
    }
    if (kind instanceof Kind.YesNoAs) {
      return "true or false";
    }
    if (kind instanceof Kind.Digits) {
      long count = ((Kind.Digits) kind).count();
      return Long.toString(count) + " digits, like " +
          Prelude.takeText(count, repeated("1234567890", Prelude.div(count, 10L) + 1L));
    }
    if (kind instanceof Kind.Date) {
      return "a day as YYYY-MM-DD";
    }
    if (kind instanceof Kind.Time) {
      return "a time as HH:MM in 24 hours";
    }
    if (kind instanceof Kind.Phone && ((Kind.Phone) kind).home() == null) {
      return "a phone number with its country code, like +13125550100. If the country is clear, do not ask them for the code";
    }
    if (kind instanceof Kind.Phone && ((Kind.Phone) kind).home() != null) {
      String home = ((Kind.Phone) kind).home();
      return "a phone number in digits, only those that they have given. Without a country code it is one of " +
          home +
          ", so do not ask them for that one";
    }
    if (kind instanceof Kind.Email) {
      return "an email address";
    }
    if (kind instanceof Kind.OneOf) {
      List<String> values = ((Kind.OneOf) kind).values();
      return "one of: " + String.join(", ", values);
    }
    if (kind instanceof Kind.Custom) {
      String hint = ((Kind.Custom) kind).hint();
      return hint;
    }
    throw Prelude.unreachable();
  }

  /** The parts of a number that is written like {@code -1,250.50}, or {@code null}. */
  private static Pair<Boolean, Pair<List<String>, String>> numberParts(String written) {
    boolean negative = Prelude.takeText(1L, written).equals("-");
    List<String> parts = Prelude.split(negative ? Prelude.dropText(1L, written) : written, ".");
    if (!parts.isEmpty() && Prelude.drop(parts, 1).isEmpty()) {
      String whole = parts.getFirst();
      return new Pair<Boolean, Pair<List<String>, String>>(
        negative,
        new Pair<List<String>, String>(Prelude.split(whole, ","), "0")
      );
    }
    if (!parts.isEmpty() && !Prelude.drop(parts, 1).isEmpty() && Prelude.drop(Prelude.drop(parts, 1), 1).isEmpty()) {
      String whole = parts.getFirst();
      String part = Prelude.drop(parts, 1).getFirst();
      return new Pair<Boolean, Pair<List<String>, String>>(
        negative,
        new Pair<List<String>, String>(Prelude.split(whole, ","), part)
      );
    }
    return null;
  }

  /** Whether the commas are only between thousands. */
  private static boolean inThousands(List<String> groups) {
    if (!groups.isEmpty()) {
      String first = groups.getFirst();
      List<String> rest = Prelude.drop(groups, 1);
      return rest.isEmpty() || Prelude.length(first) <= 3L && Prelude.all(rest, group -> Prelude.length(group) == 3L);
    }
    return false;
  }

  /** Reads a number. {@code 1,250.50} is fine, but {@code 1,5} is refused, because the comma could mean two things. */
  private static Read readNumber(String written) {
    Pair<Boolean, Pair<List<String>, String>> value = numberParts(written);
    if (value == null) {
      return new Read.Unfit();
    }
    if (value != null) {
      boolean negative = value.first();
      List<String> groups = value.second().first();
      String part = value.second().second();
      if (!Prelude.all(groups, group -> onlyDigits(group)) || !onlyDigits(part)) {
        return new Read.Unfit();
      }
      if (!inThousands(groups)) {
        return Prelude.size(groups) == 2L && !Prelude.has(written, ".")
          ? new Read.Problem(
            "the comma could mean two things, so write a point before decimals and nothing between thousands"
          )
          : new Read.Unfit();
      }
      Numeral n = numeralOf(negative, String.join("", groups), part, 0L, 0L);
      return 15L < Math.max(Prelude.length(n.digits()), n.up())
        ? new Read.Problem("it has more than 15 digits, which is too many for a number")
        : new Read.Value(numeralText(n), numeralText(n));
    }
    throw Prelude.unreachable();
  }

  /** Reads a whole number. */
  private static Read readInteger(String written) {
    Read other = readNumber(written);
    if (other instanceof Read.Value) {
      String data = ((Read.Value) other).data();
      String text = ((Read.Value) other).text();
      return Prelude.has(data, ".") || Prelude.has(data, "e")
        ? new Read.Problem("it has to be a whole number, without decimals")
        : new Read.Value(data, text);
    }
    return other;
  }

  /** Without the spaces and those characters that are only there to make it easier to read. */
  private static String withoutMarks(String written, String marks) {
    return String.join(
      "",
      Prelude.filter(Prelude.chars(written), c -> !(Prelude.has(marks, c) || textIsBlank(Prelude.codeOf(c))))
    );
  }

  /** Reads exactly {@code count} digits, such as those of a PIN. */
  private static Read readDigits(long count, String written) {
    String value = withoutMarks(written, "-");
    if (!onlyDigits(value)) {
      return new Read.Unfit();
    }
    return Prelude.length(value) != count
      ? new Read.Problem("it has " + Long.toString(Prelude.length(value)) + " digits, not " + Long.toString(count))
      : quotedValue(value, String.join(" ", Prelude.chars(value)));
  }

  /** Reads {@code true} or {@code false}. {@code yes} and {@code no} are what's said for them. */
  private static Read readYesNo(String yes, String no, String written) {
    String word = Prelude.lower(written);
    return word.equals("true")
      ? new Read.Value("true", yes)
      : word.equals("false") ? new Read.Value("false", no) : new Read.Unfit();
  }

  /** Reads one of {@code values}. Capital and small letters are the same here. */
  private static Read readOneOf(List<String> values, String written) {
    String value = Prelude.find(values, value2 -> textLower(textStrip(value2)).equals(textLower(written)));
    if (value != null) {
      return quotedValue(value, value);
    }
    return new Read.Unfit();
  }

  /** Reads {@code 2027-01-14}, {@code Thu 2027-01-14} or {@code Thursday, 2027-01-14}. */
  private static Read readDate(Locale l, String written) {
    long size = Prelude.length(written);
    String name = Prelude.takeText(Math.max(0, size - 10L), written);
    String value = Prelude.dropText(Math.max(0, size - 10L), written);
    String named = Prelude.lower(name);
    String letters = String.join(
      "",
      Prelude.takeWhile(Prelude.chars(named), c -> localeIsAsciiLetter(Prelude.codeOf(c)))
    );
    Day day = dayRead(value);
    if (day == null) {
      return new Read.Unfit();
    }
    if (!(name.isEmpty() ||
    3L <= Prelude.length(letters) &&
    List.of(" ", ". ", ", ", "., ").contains(Prelude.dropText(Prelude.length(letters), named)))) {
      return new Read.Unfit();
    }
    if (!dayExists(day)) {
      return new Read.Problem("there is no " + value + " in the calendar");
    }
    String right = dayWeekdayName(day);
    String weekday = name.isEmpty()
      ? right
      : Prelude.find(WEEKDAYS, w -> Prelude.takeText(Prelude.length(letters), Prelude.lower(w)).equals(letters));
    if (weekday == null) {
      return new Read.Unfit();
    }
    return weekday.equals(right)
      ? quotedValue(value, localeDayText(l, day))
      : new Read.Problem(value + " is a " + right + ", not a " + weekday);
  }

  /** Reads a time of day such as {@code 19:00} or {@code 7:30}. */
  private static Read readTime(Locale l, String written) {
    String value = Prelude.takeText(1L, Prelude.dropText(1L, written)).equals(":") ? "0" + written : written;
    Long minute = minuteIn(value);
    if (minute == null) {
      return new Read.Unfit();
    }
    return quotedValue(
      value,
      String.join(
        "",
        Prelude.map(Prelude.chars(localeTimeText(l, minute)), c -> textIsBlank(Prelude.codeOf(c)) ? " " : c)
      )
    );
  }

  /** The digits without the first one that is only dialed within the country. In Italy, it's a part of the number. */
  private static String withoutTrunk(String home, String digits) {
    String first = Prelude.takeText(1L, digits);
    if (home.equals("+1")) {
      return first.equals("1") && Prelude.length(digits) == 11L ? Prelude.dropText(1L, digits) : digits;
    }
    return !home.equals("+39") && first.equals("0") ? Prelude.dropText(1L, digits) : digits;
  }

  /** {@code home} is a country code like {@code +1}, or empty. {@code quote} has the words of the user that the number was taken from. */
  private static Read readPhone(String home, String written, String quote) {
    String bare = withoutMarks(written, "().-");
    String given = Prelude.takeText(2L, bare).equals("00") ? "+" + Prelude.dropText(2L, bare) : bare;
    String value = home.isEmpty() || !onlyDigits(given) ? given : home + withoutTrunk(home, given);
    long size = Prelude.length(value);
    String said = withoutTrunk(
      home,
      String.join("", Prelude.filter(Prelude.chars(quote), c -> isDigit(Prelude.codeOf(c))))
    );
    boolean ends = Prelude.length(said) <= size &&
        Prelude.dropText(Math.max(0, size - Prelude.length(said)), value).equals(said);
    long added = 7L <= Prelude.length(said) && ends ? Math.max(0, Math.max(0, size - 1L) - Prelude.length(said)) : 0L;
    boolean isNumber = Prelude.takeText(1L, value).equals("+") && onlyDigits(Prelude.dropText(1L, value));
    if ((home.isEmpty() ? 3L : Math.max(0, Prelude.length(home) - 1L)) < added) {
      return new Read.Problem(
        "they have only said " + said +
        ", so ask them for the rest, like the area code. Add no digit that they have not said"
      );
    }
    if (!isNumber) {
      return new Read.Unfit();
    }
    if (Prelude.takeText(2L, value).equals("+1") && size != 12L) {
      return new Read.Problem(
        "it has " + Long.toString(Math.max(0, size - 2L)) + " digits, not 10" +
        (size == 9L ? ". The area code is missing, so ask them for it" : "")
      );
    }
    if (size < 9L || 16L < size) {
      return new Read.Problem(
        "it has " + Long.toString(Math.max(0, size - 1L)) +
        " digits, and with its country code a phone number has 8 to 15"
      );
    }
    if (Prelude.takeText(2L, value).equals("+0")) {
      return new Read.Unfit();
    }
    String national = Prelude.dropText(2L, value);
    return quotedValue(
      value,
      Prelude.takeText(2L, value).equals("+1")
        ? Prelude.takeText(3L, national) + "-" + Prelude.takeText(3L, Prelude.dropText(3L, national)) + "-" +
        Prelude.dropText(6L, national)
        : value
    );
  }

  /** One {@code @} with something in front, and at least two parts with points between them behind it. */
  private static Read readEmail(String written) {
    List<String> value = Prelude.split(written, "@");
    if (!value.isEmpty() && !Prelude.drop(value, 1).isEmpty() && Prelude.drop(Prelude.drop(value, 1), 1).isEmpty()) {
      String name = value.getFirst();
      String host = Prelude.drop(value, 1).getFirst();
      List<String> parts = Prelude.split(host, ".");
      if (Prelude.length(written) <= 254L && !name.isEmpty() &&
          !Prelude.any(textCodes(written), c -> textIsBlank(c)) &&
          1L < Prelude.size(parts) &&
          Prelude.all(parts, part -> !part.isEmpty())) {
        return quotedValue(written, written);
      }
      return new Read.Unfit();
    }
    return new Read.Unfit();
  }

  /**
   * Turns what the model wrote into a value and the text for it. {@code language} is the one that the user speaks, or empty if the agent has none. {@code quote} has the user's
   * words that the model took the value from, as {@code textPlain} gives them.
   */
  public static Read kindRead(Kind kind, String language, String written, String quote) {
    String value = textStrip(written);
    Function<String, Locale> locale = own -> localeOf(
      Prelude.orGet(own, () -> language.isEmpty() ? "en-US" : language)
    );
    switch (kind) {
      case Kind.Text it -> {
        return value.isEmpty() ? new Read.Unfit() : quotedValue(value, value);
      }
      case Kind.Number it -> {
        return readNumber(value);
      }
      case Kind.Integer it -> {
        return readInteger(value);
      }
      case Kind.YesNo it -> {
        return readYesNo("yes", "no", value);
      }
      case Kind.YesNoAs it -> {
        Phrase yes = it.yes();
        Phrase no = it.no();
        return readYesNo(phraseTextIn(yes, language), phraseTextIn(no, language), value);
      }
      case Kind.Digits it -> {
        long count = it.count();
        return readDigits(count, value);
      }
      case Kind.Date it -> {
        String own = it.locale();
        return readDate(locale.apply(own), value);
      }
      case Kind.Time it -> {
        String own = it.locale();
        return readTime(locale.apply(own), value);
      }
      case Kind.Phone it -> {
        String home = it.home();
        return readPhone(Prelude.or(home, ""), value, quote);
      }
      case Kind.Email it -> {
        return readEmail(value);
      }
      case Kind.OneOf it -> {
        List<String> values = it.values();
        return readOneOf(values, value);
      }
      case Kind.Custom it -> {
        return new Read.Outside();
      }
    }
  }

  /** What the code of a custom kind has answered: <code>{ "value": …, "text": "…" }</code>, <code>{ "problem": "…" }</code>, or {@code null} if it doesn't fit. Anything else counts as {@code null}. */
  public static Read readOfAnswer(Json_ answer) {
    Json_ value = jsonGet(answer, "problem");
    Json_ found = jsonGet(answer, "value");
    String text = Prelude.mapSome(jsonGet(answer, "text"), DataJsonCore::jsonAsText);
    if (value != null && value instanceof Json_.Str) {
      String why = ((Json_.Str) value).text();
      return new Read.Problem(why);
    }
    if (found != null && text != null) {
      return new Read.Value(jsonText(found), text);
    }
    return new Read.Unfit();
  }

  /** What the value of a kind looks like, in a message to the author of an agent. */
  public static String kindForm(Kind kind) {
    switch (kind) {
      case Kind.Text it -> {
        return "text";
      }
      case Kind.Number it -> {
        return "a number";
      }
      case Kind.Integer it -> {
        return "a whole number";
      }
      case Kind.YesNo it -> {
        return "true or false";
      }
      case Kind.YesNoAs it -> {
        return "true or false";
      }
      case Kind.Date it -> {
        return "a day like 2026-12-26";
      }
      case Kind.Time it -> {
        return "a time like 18:30";
      }
      case Kind.Phone it -> {
        return "a phone number like +13125550100";
      }
      case Kind.Email it -> {
        return "an email address";
      }
      case Kind.OneOf it -> {
        List<String> values = it.values();
        return textEither(Prelude.map(values, value -> Prelude.quote(value)));
      }
      default -> {
        return kindHint(kind);
      }
    }
  }

  /** Whether a fact of this kind can have exactly this value. The values of custom kinds aren't checked. */
  public static boolean kindAccepts(Kind kind, Json_ value) {
    if (kind instanceof Kind.Custom) {
      return true;
    }
    if (kind instanceof Kind.YesNo && value instanceof Json_.Bool) {
      return true;
    }
    if (kind instanceof Kind.YesNoAs && value instanceof Json_.Bool) {
      return true;
    }
    if (kind instanceof Kind.Number && value instanceof Json_.Num) {
      return true;
    }
    if (kind instanceof Kind.Integer && value instanceof Json_.Num) {
      return jsonAsInt(value) != null;
    }
    if (kind instanceof Kind.YesNo) {
      return false;
    }
    if (kind instanceof Kind.YesNoAs) {
      return false;
    }
    if (kind instanceof Kind.Number) {
      return false;
    }
    if (kind instanceof Kind.Integer) {
      return false;
    }
    if (kind instanceof Kind.OneOf && value instanceof Json_.Str) {
      List<String> values = ((Kind.OneOf) kind).values();
      String written = ((Json_.Str) value).text();
      return values.contains(written);
    }
    if (value instanceof Json_.Str) {
      String written = ((Json_.Str) value).text();
      Read value2 = kindRead(kind, "", written, "");
      if (value2 instanceof Read.Value) {
        String data = ((Read.Value) value2).data();
        return data.equals(jsonText(value));
      }
      return false;
    }
    return false;
  }

  /** The locale of a date or a time that is always said the same way. */
  public static String kindLocale(Kind kind) {
    switch (kind) {
      case Kind.Date it -> {
        String locale = it.locale();
        return locale;
      }
      case Kind.Time it -> {
        String locale = it.locale();
        return locale;
      }
      default -> {
        return null;
      }
    }
  }

  /** What's wrong with a kind, or {@code null}. */
  public static String kindFault(Kind kind) {
    if (kind instanceof Kind.Phone && ((Kind.Phone) kind).home() != null) {
      String home = ((Kind.Phone) kind).home();
      String digits = Prelude.dropText(1L, home);
      if (Prelude.takeText(1L, home).equals("+") && onlyDigits(digits) && Prelude.length(digits) <= 3L &&
          !Prelude.takeText(1L, digits).equals("0")) {
        return null;
      }
      return "a country code looks like \"+1\" or \"+44\", but this one is \"" + home + "\"";
    }
    return Prelude.mapSome(
      kindLocale(kind),
      locale -> localeIsKnown(locale) ? null : "there's no locale " + Prelude.quote(locale) + ". Write it like de-DE"
    );
  }

  /** Reads a kind the way it's written in an agent: {@code "date"}, <code>{ "digits": 6 }</code>, <code>{ "oneOf": ["garden", "bar"] }</code>. */
  public static Kind kindOfJson(Json_ json) {
    if (json instanceof Json_.Str && ((Json_.Str) json).text().equals("text")) {
      return new Kind.Text();
    }
    if (json instanceof Json_.Str && ((Json_.Str) json).text().equals("number")) {
      return new Kind.Number();
    }
    if (json instanceof Json_.Str && ((Json_.Str) json).text().equals("integer")) {
      return new Kind.Integer();
    }
    if (json instanceof Json_.Str && ((Json_.Str) json).text().equals("yesNo")) {
      return new Kind.YesNo();
    }
    if (json instanceof Json_.Str && ((Json_.Str) json).text().equals("date")) {
      return new Kind.Date(null);
    }
    if (json instanceof Json_.Str && ((Json_.Str) json).text().equals("time")) {
      return new Kind.Time(null);
    }
    if (json instanceof Json_.Str && ((Json_.Str) json).text().equals("phone")) {
      return new Kind.Phone(null);
    }
    if (json instanceof Json_.Str && ((Json_.Str) json).text().equals("email")) {
      return new Kind.Email();
    }
    if (json instanceof Json_.Obj && !((Json_.Obj) json).fields().isEmpty() &&
        ((Json_.Obj) json).fields().getFirst().first().equals("digits") &&
        ((Json_.Obj) json).fields().getFirst().second() instanceof Json_.Num &&
        Prelude.drop(((Json_.Obj) json).fields(), 1).isEmpty()) {
      String count = ((Json_.Num) ((Json_.Obj) json).fields().getFirst().second()).text();
      return onlyDigits(count) && Prelude.length(count) <= 3L && !count.equals("0")
        ? new Kind.Digits(digitsOf(count))
        : null;
    }
    if (json instanceof Json_.Obj && !((Json_.Obj) json).fields().isEmpty() &&
        ((Json_.Obj) json).fields().getFirst().first().equals("date") &&
        ((Json_.Obj) json).fields().getFirst().second() instanceof Json_.Str &&
        Prelude.drop(((Json_.Obj) json).fields(), 1).isEmpty()) {
      String locale = ((Json_.Str) ((Json_.Obj) json).fields().getFirst().second()).text();
      return new Kind.Date(locale);
    }
    if (json instanceof Json_.Obj && !((Json_.Obj) json).fields().isEmpty() &&
        ((Json_.Obj) json).fields().getFirst().first().equals("time") &&
        ((Json_.Obj) json).fields().getFirst().second() instanceof Json_.Str &&
        Prelude.drop(((Json_.Obj) json).fields(), 1).isEmpty()) {
      String locale = ((Json_.Str) ((Json_.Obj) json).fields().getFirst().second()).text();
      return new Kind.Time(locale);
    }
    if (json instanceof Json_.Obj && !((Json_.Obj) json).fields().isEmpty() &&
        ((Json_.Obj) json).fields().getFirst().first().equals("phone") &&
        ((Json_.Obj) json).fields().getFirst().second() instanceof Json_.Str &&
        Prelude.drop(((Json_.Obj) json).fields(), 1).isEmpty()) {
      String home = ((Json_.Str) ((Json_.Obj) json).fields().getFirst().second()).text();
      return new Kind.Phone(home);
    }
    if (json instanceof Json_.Obj && !((Json_.Obj) json).fields().isEmpty() &&
        ((Json_.Obj) json).fields().getFirst().first().equals("yesNo") &&
        ((Json_.Obj) json).fields().getFirst().second() instanceof Json_.List &&
        !((Json_.List) ((Json_.Obj) json).fields().getFirst().second()).items().isEmpty() &&
        !Prelude.drop(((Json_.List) ((Json_.Obj) json).fields().getFirst().second()).items(), 1).isEmpty() &&
        Prelude.drop(
          Prelude.drop(((Json_.List) ((Json_.Obj) json).fields().getFirst().second()).items(), 1),
          1
        ).isEmpty() &&
        Prelude.drop(((Json_.Obj) json).fields(), 1).isEmpty()) {
      Json_ yes = ((Json_.List) ((Json_.Obj) json).fields().getFirst().second()).items().getFirst();
      Json_ no = Prelude.drop(((Json_.List) ((Json_.Obj) json).fields().getFirst().second()).items(), 1).getFirst();
      return Prelude.mapSome(
        phraseOfJson(yes),
        yes2 -> Prelude.mapSome(phraseOfJson(no), no2 -> new Kind.YesNoAs(yes2, no2))
      );
    }
    if (json instanceof Json_.Obj && !((Json_.Obj) json).fields().isEmpty() &&
        ((Json_.Obj) json).fields().getFirst().first().equals("oneOf") &&
        ((Json_.Obj) json).fields().getFirst().second() instanceof Json_.List &&
        Prelude.drop(((Json_.Obj) json).fields(), 1).isEmpty()) {
      List<Json_> values = ((Json_.List) ((Json_.Obj) json).fields().getFirst().second()).items();
      List<String> texts = Prelude.filterMap(values, DataJsonCore::jsonAsText);
      return Prelude.size(texts) == Prelude.size(values) ? new Kind.OneOf(texts) : null;
    }
    if (json instanceof Json_.Obj && !((Json_.Obj) json).fields().isEmpty() &&
        ((Json_.Obj) json).fields().getFirst().first().equals("custom") &&
        ((Json_.Obj) json).fields().getFirst().second() instanceof Json_.Str &&
        Prelude.drop(((Json_.Obj) json).fields(), 1).isEmpty()) {
      String hint = ((Json_.Str) ((Json_.Obj) json).fields().getFirst().second()).text();
      return new Kind.Custom(hint);
    }
    return null;
  }

  /** The same, the other way round. */
  public static Json_ kindJson(Kind kind) {
    switch (kind) {
      case Kind.Text it -> {
        return new Json_.Str("text");
      }
      case Kind.Number it -> {
        return new Json_.Str("number");
      }
      case Kind.Integer it -> {
        return new Json_.Str("integer");
      }
      case Kind.YesNo it -> {
        return new Json_.Str("yesNo");
      }
      case Kind.YesNoAs it -> {
        Phrase yes = it.yes();
        Phrase no = it.no();
        return new Json_.Obj(
          List.of(new Pair<String, Json_>("yesNo", new Json_.List(List.<Json_>of(phraseJson(yes), phraseJson(no)))))
        );
      }
      case Kind.Digits it -> {
        long count = it.count();
        return new Json_.Obj(List.of(new Pair<String, Json_>("digits", new Json_.Num(Long.toString(count)))));
      }
      case Kind.Date it -> {
        String locale = it.locale();
        return kindJsonWith("date", locale);
      }
      case Kind.Time it -> {
        String locale = it.locale();
        return kindJsonWith("time", locale);
      }
      case Kind.Phone it -> {
        String home = it.home();
        return kindJsonWith("phone", home);
      }
      case Kind.Email it -> {
        return new Json_.Str("email");
      }
      case Kind.OneOf it -> {
        List<String> values = it.values();
        return new Json_.Obj(
          List.of(
            new Pair<String, Json_>("oneOf", new Json_.List(Prelude.map(values, value -> new Json_.Str(value))))
          )
        );
      }
      case Kind.Custom it -> {
        String hint = it.hint();
        return new Json_.Obj(List.of(new Pair<String, Json_>("custom", new Json_.Str(hint))));
      }
    }
  }

  private static Json_ kindJsonWith(String name, String more) {
    return Prelude.orGet(
      Prelude.mapSome(more, x -> new Json_.Obj(List.of(new Pair<String, Json_>(name, new Json_.Str(x))))),
      () -> new Json_.Str(name)
    );
  }
}
