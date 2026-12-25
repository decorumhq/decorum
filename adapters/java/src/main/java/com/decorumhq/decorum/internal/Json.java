package com.decorumhq.decorum.internal;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** A JSON value. */
public sealed interface Json {
  record Null() implements Json {}

  record Flag(boolean value) implements Json {}

  /** The number as it was written. */
  record Number(String text) implements Json {}

  record Text(String text) implements Json {}

  record Items(List<Json> items) implements Json {}

  /** In the order in which they were written. If there are two with one name, the last one counts. */
  record Fields(Map<String, Json> fields) implements Json {}

  /** What's wrong with a JSON text or with a value in it. */
  final class Refused extends RuntimeException {
    private static final long serialVersionUID = 1;

    public Refused(String message) {
      super(message);
    }
  }

  /** Reads one JSON value. Halves of surrogate pairs become U+FFFD. */
  static Json parse(String text) {
    return new Parser(text).whole();
  }
}

final class Parser {
  /** How many lists and objects can be inside of each other, so that nobody can use up the stack. */
  private static final int DEEPEST = 128;

  private final String text;
  private int at = 0;

  Parser(String text) {
    this.text = text;
  }

  Json whole() {
    var value = value(0);
    space();
    if (at < text.length()) throw refused("there's something after the JSON value");
    return value;
  }

  private Json.Refused refused(String why) {
    return new Json.Refused(why + ", at character " + at);
  }

  /** The next character, or 0 at the end. */
  private char peek() {
    return at < text.length() ? text.charAt(at) : 0;
  }

  private void space() {
    while (peek() == ' ' || peek() == '\n' || peek() == '\r' || peek() == '\t') at++;
  }

  private boolean eat(char mark) {
    space();
    if (peek() != mark) return false;
    at++;
    return true;
  }

  private Json word(String word, Json value) {
    if (!text.startsWith(word, at)) throw refused("this isn't JSON");
    at += word.length();
    return value;
  }

  private Json value(int deep) {
    if (deep > DEEPEST) throw refused("there are too many lists and objects inside of each other");
    space();
    return switch (peek()) {
      case 'n' -> word("null", new Json.Null());
      case 't' -> word("true", new Json.Flag(true));
      case 'f' -> word("false", new Json.Flag(false));
      case '"' -> new Json.Text(string());
      case '[' -> {
        at++;
        var items = new ArrayList<Json>();
        if (!eat(']')) {
          do items.add(value(deep + 1)); while (more(']'));
        }
        yield new Json.Items(items);
      }
      case '{' -> {
        at++;
        var fields = new LinkedHashMap<String, Json>();
        if (!eat('}')) {
          do {
            space();
            if (peek() != '"') throw refused("a field needs a name");
            var name = string();
            if (!eat(':')) throw refused("expected a colon");
            fields.put(name, value(deep + 1));
          } while (more('}'));
        }
        yield new Json.Fields(fields);
      }
      default -> number();
    };
  }

  /** Whether there's another item, after a comma. */
  private boolean more(char end) {
    if (eat(end)) return false;
    if (!eat(',')) throw refused("expected a comma");
    return true;
  }

  private int digits() {
    int start = at;
    while ('0' <= peek() && peek() <= '9') at++;
    return at - start;
  }

  private Json number() {
    int start = at;
    if (peek() == '-') at++;
    boolean zero = peek() == '0';
    int digits = digits();
    boolean fits = digits > 0 && !(zero && digits > 1);
    if (peek() == '.') {
      at++;
      fits &= digits() > 0;
    }
    if (peek() == 'e' || peek() == 'E') {
      at++;
      if (peek() == '+' || peek() == '-') at++;
      fits &= digits() > 0;
    }
    if (!fits) throw refused("this isn't JSON");
    return new Json.Number(text.substring(start, at));
  }

  private String string() {
    at++;
    var out = new StringBuilder();
    while (true) {
      int start = at;
      while (peek() >= ' ' && peek() != '"' && peek() != '\\') at++;
      out.append(text, start, at);
      char mark = peek();
      if (mark < ' ') throw refused("this text has no end");
      at++;
      if (mark == '"') return wellFormed(out);
      out.append(escaped());
    }
  }

  private char escaped() {
    char mark = peek();
    at++;
    return switch (mark) {
      case '"', '\\', '/' -> mark;
      case 'b' -> '\b';
      case 'f' -> '\f';
      case 'n' -> '\n';
      case 'r' -> '\r';
      case 't' -> '\t';
      case 'u' -> {
        int n = 0;
        for (int i = 0; i < 4; i++, at++) {
          int digit = peek() < 128 ? Character.digit(peek(), 16) : -1;
          if (digit < 0) throw refused("expected four digits");
          n = n * 16 + digit;
        }
        yield (char) n;
      }
      default -> throw refused("unknown escape");
    };
  }

  private static String wellFormed(StringBuilder text) {
    for (int i = 0; i < text.length(); i++) {
      if (!Character.isSurrogate(text.charAt(i))) continue;
      if (Character.isSurrogate((char) text.codePointAt(i)) && Character.charCount(text.codePointAt(i)) == 1) text.setCharAt(i, '\ufffd');
      else i++;
    }
    return text.toString();
  }
}
