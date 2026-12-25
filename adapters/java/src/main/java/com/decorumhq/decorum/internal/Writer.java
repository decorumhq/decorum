package com.decorumhq.decorum.internal;

import java.util.List;
import java.util.function.BiConsumer;

/** Builds a JSON text. */
public final class Writer {
  private final StringBuilder out = new StringBuilder();
  /** Whether something has to be separated from what comes next. */
  private boolean comma = false;

  /** Writes a value with one of the generated functions. */
  public static <A> String write(A value, BiConsumer<Writer, A> write) {
    var to = new Writer();
    write.accept(to, value);
    return to.toString();
  }

  /** The text so far. */
  @Override
  public String toString() {
    return out.toString();
  }

  /** Writes something that's JSON already, such as a number. */
  public void raw(String json) {
    if (comma) out.append(',');
    out.append(json);
    comma = true;
  }

  private void start(String mark) {
    raw(mark);
    comma = false;
  }

  private void end(String mark) {
    comma = false;
    raw(mark);
  }

  /** Starts an object, and {@code close} ends it. */
  public void open() {
    start("{");
  }

  public void close() {
    end("}");
  }

  public void none() {
    raw("null");
  }

  public void number(long n) {
    raw(Long.toString(n));
  }

  public void flag(boolean flag) {
    raw(Boolean.toString(flag));
  }

  /** Escapes what JSON doesn't allow in a text, and nothing else. */
  public void text(String text) {
    start("\"");
    for (int i = 0; i < text.length(); i++) {
      char c = text.charAt(i);
      if (c == '"' || c == '\\') out.append('\\').append(c);
      else if (c == '\n') out.append("\\n");
      else if (c < ' ') out.append("\\u00").append(Character.forDigit(c / 16, 16)).append(Character.forDigit(c % 16, 16));
      else out.append(c);
    }
    end("\"");
  }

  public <A> void value(A value, BiConsumer<Writer, A> write) {
    write.accept(this, value);
  }

  public <A> void field(String name, A value, BiConsumer<Writer, A> write) {
    text(name);
    out.append(':');
    comma = false;
    write.accept(this, value);
  }

  /** Writes the kind of a union. */
  public void kind(String name) {
    field("kind", name, Writer::text);
  }

  public <A> void fields(List<Pair<String, A>> fields, BiConsumer<Writer, A> write) {
    open();
    for (var field : fields) field(field.first(), field.second(), write);
    close();
  }

  /** How to write a list. */
  public static <A> BiConsumer<Writer, List<A>> list(BiConsumer<Writer, A> write) {
    return (to, list) -> {
      to.start("[");
      for (var item : list) write.accept(to, item);
      to.end("]");
    };
  }

  /** How to write a value that can be null. */
  public static <A> BiConsumer<Writer, A> option(BiConsumer<Writer, A> write) {
    return (to, value) -> {
      if (value == null) to.none();
      else write.accept(to, value);
    };
  }

  /** How to write a list with two items. */
  public static <A, B> BiConsumer<Writer, Pair<A, B>> pair(BiConsumer<Writer, A> first, BiConsumer<Writer, B> second) {
    return (to, pair) -> {
      to.start("[");
      first.accept(to, pair.first());
      second.accept(to, pair.second());
      to.end("]");
    };
  }
}
