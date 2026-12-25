package com.decorumhq.decorum.internal;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Objects;
import java.util.function.BiFunction;
import java.util.function.Function;
import java.util.function.Supplier;

/**
 * The operations of the core that Java doesn't have. They're written by hand and not proved. {@code lake exe operations} checks them
 * against the results from Lean, with unusual arguments. No list is ever changed after it was made.
 */
public final class Prelude {
  private Prelude() {}

  /** For a branch that Lean has proved can't be reached. */
  public static IllegalStateException unreachable() {
    return new IllegalStateException("decorum: unreachable branch reached; a value did not match its type");
  }

  /** Divides natural numbers. It rounds down, and dividing by zero gives zero. */
  public static long div(long a, long b) {
    return b == 0 ? 0 : a / b;
  }

  /** The remainder of {@code div}. With zero as the divisor, it's the number itself. */
  public static long mod(long a, long b) {
    return b == 0 ? a : a % b;
  }

  // Texts. Java counts in UTF-16, so only code points may be looked at, never a single char.

  /** Whether {@code part} occurs in the text. An empty part never does. */
  public static boolean has(String text, String part) {
    return !part.isEmpty() && text.contains(part);
  }

  /** Splits a text at every mark. With an empty mark, the text isn't split. */
  public static List<String> split(String text, String mark) {
    if (mark.isEmpty()) return List.of(text);
    var out = new ArrayList<String>();
    int from = 0;
    for (int at; (at = text.indexOf(mark, from)) >= 0; from = at + mark.length()) out.add(text.substring(from, at));
    out.add(text.substring(from));
    return Collections.unmodifiableList(out);
  }

  /** Only changes the letters from A to Z. */
  public static String lower(String text) {
    var out = new StringBuilder(text);
    for (int i = 0; i < out.length(); i++) {
      char c = out.charAt(i);
      if ('A' <= c && c <= 'Z') out.setCharAt(i, (char) (c + 'a' - 'A'));
    }
    return out.toString();
  }

  /** Without spaces, tabs, line feeds and carriage returns at both ends. */
  public static String trim(String text) {
    int from = 0;
    int to = text.length();
    while (from < to && isBlank(text.charAt(from))) from++;
    while (from < to && isBlank(text.charAt(to - 1))) to--;
    return text.substring(from, to);
  }

  private static boolean isBlank(char c) {
    return c == ' ' || c == '\t' || c == '\n' || c == '\r';
  }

  /** Each code point as a text of its own. */
  public static List<String> chars(String text) {
    var out = new ArrayList<String>(text.length());
    for (int at = 0, next; at < text.length(); at = next) {
      next = text.offsetByCodePoints(at, 1);
      out.add(text.substring(at, next));
    }
    return Collections.unmodifiableList(out);
  }

  /** The number of the first code point, or 0 for an empty text. */
  public static long codeOf(String text) {
    return text.isEmpty() ? 0 : text.codePointAt(0);
  }

  /** The code point with this number. If there's none, as for halves of surrogate pairs, it's U+0000. */
  public static String charOf(long code) {
    boolean exists = code <= Character.MAX_CODE_POINT && !(Character.MIN_SURROGATE <= code && code <= Character.MAX_SURROGATE);
    return Character.toString(exists ? (int) code : 0);
  }

  /** How many code points a text has. */
  public static long length(String text) {
    return text.codePointCount(0, text.length());
  }

  /** Where the code point number {@code n} starts, or the length of the text if it has fewer. */
  private static int place(long n, String text) {
    int at = 0;
    for (long i = 0; i < n && at < text.length(); i++) at += Character.charCount(text.codePointAt(at));
    return at;
  }

  /** The first {@code n} code points. */
  public static String takeText(long n, String text) {
    return text.substring(0, place(n, text));
  }

  /** What comes after the first {@code n} code points. */
  public static String dropText(long n, String text) {
    return text.substring(place(n, text));
  }

  /** Cuts a text before and after each code point that is in {@code marks}. */
  public static List<String> pieces(String text, String marks) {
    var out = new ArrayList<String>();
    int from = 0;
    for (int at = 0, next; at < text.length(); at = next) {
      int code = text.codePointAt(at);
      next = at + Character.charCount(code);
      if (marks.indexOf(code) < 0) continue;
      if (from < at) out.add(text.substring(from, at));
      out.add(text.substring(at, next));
      from = next;
    }
    if (from < text.length()) out.add(text.substring(from));
    return Collections.unmodifiableList(out);
  }

  /** Cuts a JSON text into texts with their quotes, the marks {@code {}[]:,}, and whatever is between them. */
  public static List<String> tokens(String json) {
    var out = new ArrayList<String>();
    int size = json.length();
    for (int from = 0, at; from < size; from = at) {
      char first = json.charAt(from);
      at = from + 1;
      if (first == '"') {
        // It ends behind the next quote, or in front of a control character.
        while (at < size && json.charAt(at) != '"' && json.charAt(at) >= ' ') {
          at += json.charAt(at) == '\\' && at + 1 < size && json.charAt(at + 1) >= ' ' ? 2 : 1;
        }
        if (at < size && json.charAt(at) == '"') at++;
      } else if (!isMark(first)) {
        while (at < size && json.charAt(at) != '"' && !isMark(json.charAt(at))) at++;
      }
      out.add(json.substring(from, at));
    }
    return Collections.unmodifiableList(out);
  }

  private static boolean isMark(char c) {
    return "{}[]:,".indexOf(c) >= 0;
  }

  /** The text as a JSON string with its quotes. */
  public static String quote(String text) {
    var out = new StringBuilder(text.length() + 2).append('"');
    for (int i = 0; i < text.length(); i++) {
      char c = text.charAt(i);
      switch (c) {
        case '"' -> out.append("\\\"");
        case '\\' -> out.append("\\\\");
        case '\n' -> out.append("\\n");
        case '\r' -> out.append("\\r");
        case '\t' -> out.append("\\t");
        case '\b' -> out.append("\\b");
        case '\f' -> out.append("\\f");
        default -> {
          if (c < ' ') out.append("\\u00").append(Character.forDigit(c / 16, 16)).append(Character.forDigit(c % 16, 16));
          else out.append(c);
        }
      }
    }
    return out.append('"').toString();
  }

  /** The number of the character at a place of an ASCII text, or 0 behind the end. */
  public static long byteAt(String table, long i) {
    return i < table.length() ? table.charAt((int) i) : 0;
  }

  /** The texts in the order of their code points. Java's own order has an emoji in front of U+FFFD. */
  public static List<String> sorted(List<String> texts) {
    var out = new ArrayList<String>(texts);
    out.sort((a, b) -> {
      int size = Math.min(a.length(), b.length());
      int at = 0;
      while (at < size && a.charAt(at) == b.charAt(at)) at++;
      return at == size ? a.length() - b.length() : rank(a.charAt(at)) - rank(b.charAt(at));
    });
    return Collections.unmodifiableList(out);
  }

  /** Puts the halves of surrogate pairs behind everything else. */
  private static int rank(char c) {
    return c >= Character.MIN_SURROGATE && c <= Character.MAX_SURROGATE ? c + 0x10000 : c;
  }

  // Lists

  public static long size(List<?> list) {
    return list.size();
  }

  public static <A, B> List<B> map(List<A> list, Function<? super A, ? extends B> f) {
    var out = new ArrayList<B>(list.size());
    for (var item : list) out.add(f.apply(item));
    return Collections.unmodifiableList(out);
  }

  public static <A> List<A> filter(List<A> list, Function<? super A, Boolean> f) {
    var out = new ArrayList<A>();
    for (var item : list) if (f.apply(item)) out.add(item);
    return Collections.unmodifiableList(out);
  }

  /** Keeps the results that aren't null. */
  public static <A, B> List<B> filterMap(List<A> list, Function<? super A, ? extends B> f) {
    var out = new ArrayList<B>();
    for (var item : list) {
      B b = f.apply(item);
      if (b != null) out.add(b);
    }
    return Collections.unmodifiableList(out);
  }

  /** The items at the same places of two lists, up to the end of the shorter one. */
  public static <A, B> List<Pair<A, B>> zip(List<A> a, List<B> b) {
    var out = new ArrayList<Pair<A, B>>();
    for (int i = 0; i < Math.min(a.size(), b.size()); i++) out.add(new Pair<>(a.get(i), b.get(i)));
    return Collections.unmodifiableList(out);
  }

  public static <A, B> List<B> flatMap(List<A> list, Function<? super A, ? extends List<? extends B>> f) {
    var out = new ArrayList<B>();
    for (var item : list) out.addAll(f.apply(item));
    return Collections.unmodifiableList(out);
  }

  public static <A> boolean any(List<A> list, Function<? super A, Boolean> f) {
    for (var item : list) if (f.apply(item)) return true;
    return false;
  }

  public static <A> boolean all(List<A> list, Function<? super A, Boolean> f) {
    for (var item : list) if (!f.apply(item)) return false;
    return true;
  }

  /** The first item that passes, or null. */
  public static <A> A find(List<A> list, Function<? super A, Boolean> f) {
    for (var item : list) if (f.apply(item)) return item;
    return null;
  }

  /** The first result that isn't null. */
  public static <A, B> B findSome(List<A> list, Function<? super A, ? extends B> f) {
    for (var item : list) {
      B b = f.apply(item);
      if (b != null) return b;
    }
    return null;
  }

  /** The items before the first one that doesn't pass. */
  public static <A> List<A> takeWhile(List<A> list, Function<? super A, Boolean> f) {
    int n = 0;
    while (n < list.size() && f.apply(list.get(n))) n++;
    return list.subList(0, n);
  }

  /** The same as {@code list.contains}, which some lists refuse for null. */
  public static <A> boolean contains(List<A> list, A value) {
    for (var item : list) if (Objects.equals(item, value)) return true;
    return false;
  }

  public static <A, B> B fold(List<A> list, BiFunction<? super B, ? super A, ? extends B> f, B start) {
    B out = start;
    for (var item : list) out = f.apply(out, item);
    return out;
  }

  public static <A> List<A> reverse(List<A> list) {
    var out = new ArrayList<A>(list);
    Collections.reverse(out);
    return Collections.unmodifiableList(out);
  }

  /** The first item, or null. */
  public static <A> A first(List<A> list) {
    return list.isEmpty() ? null : list.getFirst();
  }

  /** The last item, or null. */
  public static <A> A last(List<A> list) {
    return list.isEmpty() ? null : list.getLast();
  }

  public static <A> List<A> take(List<A> list, long n) {
    return list.subList(0, (int) Math.min(n, list.size()));
  }

  public static <A> List<A> drop(List<A> list, long n) {
    return list.subList((int) Math.min(n, list.size()), list.size());
  }

  @SafeVarargs
  public static <A> List<A> append(List<? extends A>... parts) {
    var out = new ArrayList<A>();
    for (var part : parts) out.addAll(part);
    return Collections.unmodifiableList(out);
  }

  // Options, where null means none

  public static <A> A or(A option, A other) {
    return option != null ? option : other;
  }

  /** The same, for another value that takes some work. */
  public static <A> A orGet(A option, Supplier<? extends A> other) {
    return option != null ? option : other.get();
  }

  public static <A, B> B mapSome(A option, Function<? super A, ? extends B> f) {
    return option == null ? null : f.apply(option);
  }

  /** A list with the value, or an empty one. */
  public static <A> List<A> listOf(A option) {
    return option == null ? List.of() : List.of(option);
  }
}
