package com.decorumhq.decorum.internal;

import static org.junit.jupiter.api.Assertions.assertThrows;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

class JsonTest {
  @ParameterizedTest
  @ValueSource(strings = {"1 2", "tru", "nulls", "[1,]", "[1 2]", "[1", "{\"a\" 1}", "{\"a\":1,}", "{a:1}", "{\"a\":1", "-", "01", "1.", ".5",
    "1e", "+1", "\"a", "\"\n\"", "\"\\x\"", "\"\\u00fg\"", "\"\\u00", "'a'"})
  void thisIsNotJson(String text) {
    assertThrows(Json.Refused.class, () -> Json.parse(text));
  }

  @Test
  void spacesDoNotMatter() {
    Json.parse(" \t\r\n[ 1 , { \"a\" :\r2 } ]\n");
  }

  @Test
  void tooDeepIsAnError() {
    Json.parse("[".repeat(128) + "]".repeat(128));
    assertThrows(Json.Refused.class, () -> Json.parse("[".repeat(1_000_000)));
    assertThrows(Json.Refused.class, () -> Json.parse("{\"a\":".repeat(1_000_000)));
  }
}
