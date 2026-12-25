// Generated from core/ by `lake exe render`. Don't edit it.

/*
 * # Texts that grow piece by piece
 *
 * In most languages, `text ++ piece` copies the whole text. Done for every character of a long text, that takes minutes. So the
 * pieces are collected in blocks of 64, and those in blocks again, and only the last ones are copied.
 */

import { withDefaults } from "../../prelude.ts";
import type { Init } from "../../prelude.ts";

/** Pieces of a text in the order in which they were added. */
export interface TextGrowing {
  /** Full blocks of blocks. */
  readonly full: readonly (readonly (readonly string[])[])[];
  readonly blocks: readonly (readonly string[])[];
  readonly recent: readonly string[];
}

/** Builds TextGrowing, with the defaults of the core for the fields that are left out. */
export function makeTextGrowing(init: Init<TextGrowing, "full" | "blocks" | "recent">): TextGrowing {
  return withDefaults<TextGrowing, "full" | "blocks" | "recent">({ full: [], blocks: [], recent: [] }, init);
}

/** Adds a piece at the end. */
export function textGrowingAdd(g: TextGrowing, piece: string): TextGrowing {
  if (g.recent.length < 64) return { ...g, recent: [...g.recent, piece] };
  if (g.blocks.length < 64) return { ...g, blocks: [...g.blocks, g.recent], recent: [piece] };
  return { full: [...g.full, g.blocks], blocks: [g.recent], recent: [piece] };
}

/** All pieces in their order. */
export function textGrowingPieces(g: TextGrowing): readonly string[] {
  return [...[...g.full.flatMap((blocks) => blocks), ...g.blocks].flatMap((block) => block), ...g.recent];
}

/** All pieces as one text. */
export function textGrowingText(g: TextGrowing): string {
  return textGrowingPieces(g).join("");
}

/** Whether there are no pieces. The last one is always in `recent`. */
export function textGrowingIsEmpty(g: TextGrowing): boolean {
  return g.recent.length === 0;
}
