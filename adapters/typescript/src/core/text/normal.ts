// Generated from core/ by `lake exe render`. Don't edit it.

/*
 * # One way to write each character (NFKC)
 *
 * The same text can be written in several ways: `é` as one code point or as two, digits in full width, ligatures. Before texts are compared,
 * they're brought into one form.
 */

import { charOf, div, mapSome, mod, takeWhile, toList, unreachable, withDefaults } from "../../prelude.ts";
import type { Init } from "../../prelude.ts";
import { textGrowingAdd, textGrowingText } from "../text/growing.ts";
import type { TextGrowing } from "../text/growing.ts";
import { textDigitAt, textCodes, textWordRows, textWordClass, textDecomposed, textPaired, textOrder, textMappingGet } from "../text/tables.ts";

/** The parts of a code point. Those of Korean syllables are computed. */
function textPartsOf(c: number): readonly number[] {
  if (44032 <= c && c <= 55203) {
    const i = Math.max(0, c - 44032);
    const start: readonly number[] = [4352 + div(i, 588), 4449 + div(mod(i, 588), 28)];
    return mod(i, 28) === 0 ? start : [...start, 4519 + mod(i, 28)];
  }
  const parts = textMappingGet(textDecomposed, c);
  if (parts.length === 0) return [c];
  return parts;
}

/** Finds `b` in a list of pairs, and returns what stands behind it. */
function textBehind(b: number, pairs: readonly number[]): number | null {
  return pairs.reduce<readonly [number | null, number | null]>(
    (found, x): readonly [number | null, number | null] => {
      if (found[1] === null) {
        const result = found[0];
        return [result, x];
      }
      if (found[1] !== null) {
        const result = found[0];
        const second = found[1]!;
        return [second === b ? x : result, null];
      }
      return unreachable();
    },
    [null, null]
  )[0];
}

/** The code point that two of them combine to. */
function textCombined(a: number, b: number): number | null {
  if (4352 <= a && a <= 4370 && 4449 <= b && b <= 4469)
    return 44032 + (Math.max(0, a - 4352) * 21 + Math.max(0, b - 4449)) * 28;
  if (44032 <= a && a <= 55203 && mod(Math.max(0, a - 44032), 28) === 0 && 4520 <= b && b <= 4546)
    return a + Math.max(0, b - 4519);
  return textBehind(b, textMappingGet(textPaired, a));
}

/** A mark, such as an accent, and its place among the marks of a character. */
export interface TextMark {
  readonly code: number;
  readonly order: number;
}

/** A text that is being normalized. The last character is still open, because more marks can follow. */
export interface TextNormal {
  readonly done: TextGrowing;
  readonly base: number | null;
  /** In their canonical order. */
  readonly marks: readonly TextMark[];
}

/** Builds TextNormal, with the defaults of the core for the fields that are left out. */
export function makeTextNormal(init: Init<TextNormal, "done" | "base" | "marks">): TextNormal {
  return withDefaults<TextNormal, "done" | "base" | "marks">({
    done: { full: [], blocks: [], recent: [] },
    base: null,
    marks: []
  }, init);
}

/** Combines the base with those marks for which there's a code point. A mark behind another one of the same order stays as it is. */
function textNormalCombine(n: TextNormal): TextNormal {
  return n.marks.reduce<TextNormal>(
    (n2, mark): TextNormal => {
      const b: number | null = n2.marks.some((x) => x.order === mark.order)
        ? null
        : mapSome(n2.base, (b2) => textCombined(b2, mark.code));
      if (b !== null) return { ...n2, base: b };
      return { ...n2, marks: [...n2.marks, mark] };
    },
    { ...n, marks: [] }
  );
}

/** The text so far, with the open character. */
function textNormalClosed(n: TextNormal): TextGrowing {
  const n2 = textNormalCombine(n);
  return textGrowingAdd(
    n2.done,
    [...toList(n2.base), ...n2.marks.map((m) => m.code)].map((c) => charOf(c)).join("")
  );
}

/**
 * Real characters have a few marks at most. Behind 30 of them, the next one starts again, because putting thousands in order would
 * take minutes. Unicode has the same limit for texts that are read bit by bit (UAX 15).
 */
const textMostMarks: number = 30;

function textNormalAdd(n: TextNormal, c: number): TextNormal {
  const order = (textMappingGet(textOrder, c)[0] ?? null) ?? 0;
  if (order === 0) {
    const last = textNormalCombine(n);
    const b: number | null = last.marks.length === 0 ? mapSome(last.base, (b2) => textCombined(b2, c)) : null;
    if (b !== null) return { ...last, base: b };
    return { done: textNormalClosed(n), base: c, marks: [] };
  }
  if (textMostMarks <= n.marks.length)
    return { done: textNormalClosed(n), base: null, marks: [{ code: c, order }] };
  const before = takeWhile(n.marks, (x) => x.order <= order);
  return { ...n, marks: [...before, { code: c, order }, ...n.marks.slice(before.length)] };
}

/** The text in the form NFKC of Unicode 17. */
export function textNormal(text: string): string {
  const all = textCodes(text);
  if (all.some((c) => 160 <= c && textDigitAt(textWordRows, textWordClass(c) + 2) === 1))
    return textGrowingText(
      textNormalClosed(
        all.flatMap(textPartsOf).reduce<TextNormal>(
          textNormalAdd,
          { done: { full: [], blocks: [], recent: [] }, base: null, marks: [] }
        )
      )
    );
  return text;
}
