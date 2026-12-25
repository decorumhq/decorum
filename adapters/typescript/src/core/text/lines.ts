// Generated from core/ by `lake exe render`. Don't edit it.

/*
 * # Taking texts apart
 *
 * Lines with values in them, names, lists for a reader, and the one-word answers of a model.
 */

import { chars, codeOf, mapSome, split, textDrop, textLength, textPieces, textTake, unreachable, withDefaults } from "../../prelude.ts";
import type { Init } from "../../prelude.ts";
import { textGrowingAdd, textGrowingPieces, textGrowingText } from "../text/growing.ts";
import type { TextGrowing } from "../text/growing.ts";
import { textCodes, textIsBlank, textIsLetter, textIsSpelled, textLower, textStrip, textOneLine } from "../text/tables.ts";

/** A part of a line such as `Move {visit}?`. */
export type TextSlot =
  | { readonly kind: "words"; readonly text: string }
  | { readonly kind: "value"; readonly name: string };

/** A line that is being divided. */
export interface TextSlots {
  /** What ends with the name of a value, without the brace behind it. */
  readonly done: TextGrowing;
  /** What comes after that. */
  readonly tail: TextGrowing;
  /** Whether `tail` has an open brace. */
  readonly isOpen: boolean;
}

/** Builds TextSlots, with the defaults of the core for the fields that are left out. */
export function makeTextSlots(init: Init<TextSlots, "done" | "tail" | "isOpen">): TextSlots {
  return withDefaults<TextSlots, "done" | "tail" | "isOpen">({
    done: { full: [], blocks: [], recent: [] },
    tail: { full: [], blocks: [], recent: [] },
    isOpen: false
  }, init);
}

function textSlotsAdd(s: TextSlots, piece: string): TextSlots {
  if (s.isOpen && piece === "}")
    return {
      done: textGrowingAdd(s.done, textGrowingText(s.tail)),
      tail: { full: [], blocks: [], recent: [] },
      isOpen: false
    };
  return { ...s, tail: textGrowingAdd(s.tail, piece), isOpen: s.isOpen || piece === "{" };
}

function textWordsIn(text: string): readonly TextSlot[] {
  return text === "" ? [] : [{ kind: "words", text }];
}

/** Splits a line like `Move {visit}?` into words and the names of values. Braces that don't belong to a pair are words. */
export function textSlots(line: string): readonly TextSlot[] {
  const s = textPieces(line, "{}").reduce<TextSlots>(
    textSlotsAdd,
    { done: { full: [], blocks: [], recent: [] }, tail: { full: [], blocks: [], recent: [] }, isOpen: false }
  );
  return [
    ...textGrowingPieces(s.done).flatMap((part): readonly TextSlot[] => {
      const name = (split(part, "{").at(-1) ?? null) ?? "";
      return [
        ...textWordsIn(textTake(Math.max(0, Math.max(0, textLength(part) - textLength(name)) - 1), part)),
        { kind: "value", name: textStrip(name) }
      ];
    }),
    ...textWordsIn(textGrowingText(s.tail))
  ];
}

/** Whether a text can be the name of a fact: letters, digits and `_`, without a digit at the start. */
export function textIsName(text: string): boolean {
  const all = textCodes(text);
  return (mapSome(all[0] ?? null, (c) => c === 95 || textIsLetter(c)) ?? false) &&
      all.every((c) => c === 95 || textIsSpelled(c));
}

/** A list for people to choose from: `"a"`, `"a" or "b"`, `"a", "b", or "c"`. */
export function textEither(texts: readonly string[]): string {
  const value = texts.toReversed();
  if (value.length === 0) return "";
  if (value.length > 0 && value.slice(1).length === 0) {
    const one = value[0]!;
    return one;
  }
  if (value.length > 0 && value.slice(1).length > 0 && value.slice(1).slice(1).length === 0) {
    const b = value[0]!;
    const a = value.slice(1)[0]!;
    return `${a} or ${b}`;
  }
  if (value.length > 0) {
    const last = value[0]!;
    const before = value.slice(1);
    return `${before.toReversed().join(", ")}, or ${last}`;
  }
  return unreachable();
}

/** A text the way evals compare it: on one line, without extra spaces, and in small letters. */
export function textLoose(text: string): string {
  return textLower(textOneLine(text));
}

/** The text with every run of spaces and line breaks as one space, also at both ends. */
export function textSpacedOnce(text: string): string {
  const all = textCodes(text);
  const side: (a0: number | null) => string = (c) => c !== null && textIsBlank(c) ? " " : "";
  const inner = textOneLine(text);
  return inner === "" ? side(all[0] ?? null) : `${side(all[0] ?? null)}${inner}${side(all.at(-1) ?? null)}`;
}

/** What a model has written behind its thoughts, if it starts with them. */
function textWithoutThoughts(text: string): string {
  const value = split(text, "<think>");
  if (value.length > 0 && value.slice(1).length > 0) {
    const before = value[0]!;
    const rest = textDrop(textLength(before) + 7, text);
    const value2 = split(rest, "</think>");
    if (value2.length > 0 && value2.slice(1).length > 0) {
      const thoughts = value2[0]!;
      return textStrip(before) === "" ? textDrop(textLength(thoughts) + 8, rest) : text;
    }
    return text;
  }
  return text;
}

/** The letters from a to z in an answer that should be one word, such as "yes" for `**Yes.**`. */
export function textOneWord(text: string): string {
  return chars(textLower(textStrip(textWithoutThoughts(text)))).filter(
    (c) => 97 <= codeOf(c) && codeOf(c) <= 122
  ).join("");
}
