// Generated from core/ by `lake exe render`. Don't edit it.

package com.decorumhq.decorum.internal.core;

import static com.decorumhq.decorum.internal.core.TextLinesCore.*;
import static com.decorumhq.decorum.internal.core.DataJsonCore.*;

import com.decorumhq.decorum.internal.Pair;
import com.decorumhq.decorum.internal.Prelude;
import java.util.List;

/*
 * # Comparing a value with the one that an eval expects
 */
public final class DataCompareCore {
  private DataCompareCore() {}

  /** A value as people would write it, without quotes. Lists have commas between their items. */
  private static String jsonWords(Json_ json) {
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
        return text;
      }
      case Json_.List it -> {
        List<Json_> items = it.items();
        return String.join(",", Prelude.map(items, item -> item instanceof Json_.Null ? "" : jsonWords(item)));
      }
      case Json_.Obj it -> {
        return "[object Object]";
      }
    }
  }

  /**
   * Whether a value is the expected one. An object can have more fields than expected. Texts are compared without their case and extra spaces, and a
   * number is equal to its text. {@code null} is a field that's missing.
   */
  public static boolean jsonFits(Json_ expected, Json_ actual) {
    switch (expected) {
      case Json_.List it -> {
        List<Json_> items = it.items();
        if (actual != null && actual instanceof Json_.List) {
          List<Json_> there = ((Json_.List) actual).items();
          return Prelude.size(items) == Prelude.size(there) &&
              Prelude.all(Prelude.zip(items, there), pair -> jsonFits(pair.first(), pair.second()));
        }
        return false;
      }
      case Json_.Obj it -> {
        List<Pair<String, Json_>> fields = it.fields();
        if (actual != null && actual instanceof Json_.Obj) {
          List<Pair<String, Json_>> there = ((Json_.Obj) actual).fields();
          return Prelude.all(fields, field -> jsonFits(field.second(), jsonGet(new Json_.Obj(there), field.first())));
        }
        if (actual != null && actual instanceof Json_.List) {
          return fields.isEmpty();
        }
        return false;
      }
      default -> {
        return textLoose(jsonWords(expected)).equals(
          textLoose(Prelude.or(Prelude.mapSome(actual, json -> jsonWords(json)), "undefined"))
        );
      }
    }
  }
}
