// Generated from core/ by `lake exe render`. Don't edit it.

package com.decorumhq.decorum.internal.core;

import com.decorumhq.decorum.internal.Prelude;
import java.util.List;

/*
 * # Working things out in order
 *
 * Facts need each other, and what is known was made from other things that are known. If two facts both need two
 * others, which both need two more, the number of paths doubles with every level. Definitions like `todo` follow
 * every path, because that is the simplest way to say what they mean. Right after such a definition comes a faster
 * one, with a theorem that both always give the same result. The theorem is marked with `@[csimp]`, so Lean compiles
 * the faster one, and `Render.Extract` translates it.
 *
 * The faster ones first sort the names, so that each comes after everything it needs. Then a single loop is enough, in
 * which every name is worked out once.
 */
public final class OrderCore {
  private OrderCore() {}

  /** A name and the names that it needs. */
  public record Links(String name, List<String> needs) {}

  /**
   * {@code names} are sorted: each comes after everything it needs. {@code left} has the ones that are still missing
   * something.
   */
  public record Order(List<String> names, List<Links> left) {
    /** Starts with the defaults of the core for all other fields. */
    public static Builder builder() {
      return new Builder();
    }

    /** Starts with the values of this one. */
    public Builder toBuilder() {
      return new Builder(this);
    }

    public static final class Builder {
      private List<String> names;
      private List<Links> left;

      private Builder() {
        names = List.<String>of();
        left = List.<Links>of();
      }

      private Builder(Order from) {
        names = from.names;
        left = from.left;
      }

      public Builder names(List<String> names) {
        this.names = names;
        return this;
      }

      public Builder left(List<Links> left) {
        this.left = left;
        return this;
      }

      public Order build() {
        return new Order(names, left);
      }
    }
  }

  /**
   * Goes through everything in {@code left} once. The next time, it goes through the rest in the opposite direction, so
   * it's fast no matter if a list starts or ends with what the others need.
   */
  private static Order orderPass(Order o) {
    return Prelude.fold(
      o.left(),
      (o2, x) -> Prelude.all(x.needs(), n -> o2.names().contains(n))
        ? o2.toBuilder().names(Prelude.append(o2.names(), List.of(x.name()))).build()
        : o2.toBuilder().left(Prelude.append(List.of(x), o2.left())).build(),
      o.toBuilder().left(List.<Links>of()).build()
    );
  }

  /**
   * Sorts the names of {@code web}. The ones in {@code left} need themselves, directly or through others, or they need such a
   * name.
   */
  static Order webOrder(List<Links> web) {
    return Prelude.fold(web, (o, x) -> o.left().isEmpty() ? o : orderPass(o), Order.builder().left(web).build());
  }

  /** {@code names} without the ones in {@code seen} and without repeats. */
  static List<String> unseen(List<String> seen, List<String> names) {
    return Prelude.fold(
      names,
      (all, x) -> seen.contains(x) || all.contains(x) ? all : Prelude.append(all, List.of(x)),
      List.<String>of()
    );
  }
}
