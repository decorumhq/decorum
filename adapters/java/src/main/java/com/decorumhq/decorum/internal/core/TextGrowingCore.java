// Generated from core/ by `lake exe render`. Don't edit it.

package com.decorumhq.decorum.internal.core;

import com.decorumhq.decorum.internal.Prelude;
import java.util.List;

/*
 * # Texts that grow piece by piece
 *
 * In most languages, `text ++ piece` copies the whole text. Done for every character of a long text, that takes minutes. So the
 * pieces are collected in blocks of 64, and those in blocks again, and only the last ones are copied.
 */
public final class TextGrowingCore {
  private TextGrowingCore() {}

  /**
   * Pieces of a text in the order in which they were added.
   *
   * @param full Full blocks of blocks.
   */
  public record TextGrowing(List<List<List<String>>> full, List<List<String>> blocks, List<String> recent) {
    /** Starts with the defaults of the core for all other fields. */
    public static Builder builder() {
      return new Builder();
    }

    /** Starts with the values of this one. */
    public Builder toBuilder() {
      return new Builder(this);
    }

    public static final class Builder {
      private List<List<List<String>>> full;
      private List<List<String>> blocks;
      private List<String> recent;

      private Builder() {
        full = List.<List<List<String>>>of();
        blocks = List.<List<String>>of();
        recent = List.<String>of();
      }

      private Builder(TextGrowing from) {
        full = from.full;
        blocks = from.blocks;
        recent = from.recent;
      }

      public Builder full(List<List<List<String>>> full) {
        this.full = full;
        return this;
      }

      public Builder blocks(List<List<String>> blocks) {
        this.blocks = blocks;
        return this;
      }

      public Builder recent(List<String> recent) {
        this.recent = recent;
        return this;
      }

      public TextGrowing build() {
        return new TextGrowing(full, blocks, recent);
      }
    }
  }

  /** Adds a piece at the end. */
  static TextGrowing textGrowingAdd(TextGrowing g, String piece) {
    if (Prelude.size(g.recent()) < 64L) {
      return g.toBuilder().recent(Prelude.append(g.recent(), List.of(piece))).build();
    }
    if (Prelude.size(g.blocks()) < 64L) {
      return g.toBuilder().blocks(Prelude.append(g.blocks(), List.of(g.recent()))).recent(List.of(piece)).build();
    }
    return new TextGrowing(Prelude.append(g.full(), List.of(g.blocks())), List.of(g.recent()), List.of(piece));
  }

  /** All pieces in their order. */
  static List<String> textGrowingPieces(TextGrowing g) {
    return Prelude.append(
      Prelude.flatMap(Prelude.append(Prelude.flatMap(g.full(), blocks -> blocks), g.blocks()), block -> block),
      g.recent()
    );
  }

  /** All pieces as one text. */
  static String textGrowingText(TextGrowing g) {
    return String.join("", textGrowingPieces(g));
  }

  /** Whether there are no pieces. The last one is always in {@code recent}. */
  static boolean textGrowingIsEmpty(TextGrowing g) {
    return g.recent().isEmpty();
  }
}
