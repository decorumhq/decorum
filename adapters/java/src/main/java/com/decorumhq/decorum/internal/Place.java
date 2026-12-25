package com.decorumhq.decorum.internal;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.function.Function;

/**
 * A JSON value, and where it was. Reading is strict: a field that's missing, unknown, or has the wrong type is an error that says where
 * it is. The generated functions of the core use this for their types. The rules are in conformance/README.steps.md.
 */
public final class Place {
  /** The largest whole number that every language has exactly. */
  private static final long MOST = (1L << 53) - 1;

  private final Json value;
  /** The place that this one is in, or null. */
  private final Place above;
  private final String name;
  private final int index;

  private Place(Json value, Place above, String name, int index) {
    this.value = value;
    this.above = above;
    this.name = name;
    this.index = index;
  }

  /** The name is what errors call the whole value. */
  public Place(Json value, String name) {
    this(value, null, name, 0);
  }

  public Json value() {
    return value;
  }

  private String path() {
    if (above == null) return name;
    return above.path() + (name != null ? "." + name : "[" + index + "]");
  }

  private Json.Refused refused(String why) {
    return new Json.Refused(path() + ": " + why);
  }

  private Json.Fields object() {
    if (value instanceof Json.Fields object) return object;
    throw refused("expected an object");
  }

  /** Allows no other fields than these. */
  public void only(String... names) {
    for (var field : object().fields().keySet()) {
      if (!List.of(names).contains(field)) throw refused("there is no field \"" + field + "\"");
    }
  }

  /** Reads one of these texts. */
  public String oneOf(String... names) {
    if (value instanceof Json.Text text && List.of(names).contains(text.text())) return text.text();
    throw refused("expected \"" + String.join("\" or \"", names) + "\"");
  }

  /** Reads the kind of a union, which is one of these. */
  public String kind(String... names) {
    return field("kind", at -> at.oneOf(names));
  }

  /** Reads this value. */
  public <A> A read(Function<Place, A> read) {
    return read.apply(this);
  }

  /** Reads a field that has to be there. */
  public <A> A field(String name, Function<Place, A> read) {
    var found = object().fields().get(name);
    if (found == null) throw refused("the field \"" + name + "\" is missing");
    return read.apply(new Place(found, this, name, 0));
  }

  /** Reads a field that has a default. */
  public <A> A fieldOr(String name, Function<Place, A> read, A other) {
    return object().fields().containsKey(name) ? field(name, read) : other;
  }

  /** Reads all fields of an object. */
  public <A> List<Pair<String, A>> fields(Function<Place, A> read) {
    var out = new ArrayList<Pair<String, A>>();
    for (var name : object().fields().keySet()) out.add(new Pair<String, A>(name, field(name, read)));
    return Collections.unmodifiableList(out);
  }

  /** Reads an item of a list. */
  public <A> A item(int i, Function<Place, A> read) {
    if (value instanceof Json.Items list && i < list.items().size()) return read.apply(new Place(list.items().get(i), this, null, i));
    throw refused("the item " + i + " is missing");
  }

  private long whole(long least) {
    if (value instanceof Json.Number number) {
      try {
        // "1.0" and "1e3" are whole numbers as well. Comparing first leaves out the ones that would take forever.
        var n = new BigDecimal(number.text());
        boolean fits = n.compareTo(BigDecimal.valueOf(least)) >= 0 && n.compareTo(BigDecimal.valueOf(MOST)) <= 0;
        if (fits && n.stripTrailingZeros().scale() <= 0) return n.longValueExact();
      } catch (NumberFormatException e) {
        // The exponent is too large even for a BigDecimal.
      }
    }
    throw refused("expected a whole number from " + least + " to " + MOST);
  }

  /** Reads a whole number that isn't negative. */
  public long nat() {
    return whole(0);
  }

  /** Reads a whole number. */
  public long integer() {
    return whole(-MOST);
  }

  public boolean flag() {
    if (value instanceof Json.Flag flag) return flag.value();
    throw refused("expected true or false");
  }

  public String text() {
    if (value instanceof Json.Text text) return text.text();
    throw refused("expected a text");
  }

  /** How to read a list. */
  public static <A> Function<Place, List<A>> list(Function<Place, A> read) {
    return at -> {
      if (!(at.value instanceof Json.Items list)) throw at.refused("expected a list");
      var out = new ArrayList<A>(list.items().size());
      for (int i = 0; i < list.items().size(); i++) out.add(at.item(i, read));
      return Collections.unmodifiableList(out);
    };
  }

  /** How to read a value that can be null. */
  public static <A> Function<Place, A> option(Function<Place, A> read) {
    return at -> at.value instanceof Json.Null ? null : read.apply(at);
  }

  /** How to read a list with two items. */
  public static <A, B> Function<Place, Pair<A, B>> pair(Function<Place, A> first, Function<Place, B> second) {
    return at -> {
      if (!(at.value instanceof Json.Items list) || list.items().size() != 2) throw at.refused("expected a list with two items");
      return new Pair<>(at.item(0, first), at.item(1, second));
    };
  }
}
