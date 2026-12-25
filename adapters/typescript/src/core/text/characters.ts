// Generated from core/ by `lake exe render`. Don't edit it.

/*
 * # The characters of a text, and how much of it was heard
 *
 * A character is what people count as one, such as `é`, 한, a family emoji or a flag, even if it has several code points. The rules are those of
 * Unicode (UAX 29).
 */

import { charOf, codeOf, mod, takeWhile, textLength, textTake, withDefaults, zip } from "../../prelude.ts";
import type { Init } from "../../prelude.ts";
import { textGrowingAdd, textGrowingPieces, textGrowingText, textGrowingIsEmpty } from "../text/growing.ts";
import type { TextGrowing } from "../text/growing.ts";
import { textDigitAt, textCodes, textBreakRows, textBreakClass, textIsBlank, textIsInvisible } from "../text/tables.ts";
import { textNormal } from "../text/normal.ts";

const textCarriageReturn: number = 1;

const textLineFeed: number = 2;

const textJoiner: number = 5;

/** Half of a flag. */
const textRegional: number = 6;

const textPrefixed: number = 7;

const textLeading: number = 9;

const textVowel: number = 10;

const textTrailing: number = 11;

const textSyllable: number = 12;

const textFullSyllable: number = 13;

const textPicture: number = 14;

/** Indian consonants, and the signs that link them. */
const textConsonant: number = 15;

const textLinker: number = 16;

/** The role of a code point. Korean syllables are computed. */
function textCharacterClass(c: number): number {
  return 44032 <= c && c <= 55203
    ? mod(Math.max(0, c - 44032), 28) === 0 ? textSyllable : textFullSyllable
    : textDigitAt(textBreakRows, textBreakClass(c));
}

function textIsControl(k: number): boolean {
  return 1 <= k && k <= 3;
}

/** Marks: 4 and 17 differ in whether they may stand between Indian consonants. */
function textIsMark(k: number): boolean {
  return k === 4 || k === 17 || k === textLinker;
}

/** A text that is being divided into characters. */
export interface TextCharacters {
  readonly done: TextGrowing;
  /** The last character, which can go on. */
  readonly current: TextGrowing;
  readonly last: number;
  /** Whether the last character is half a flag. */
  readonly half: boolean;
  /** 1 behind an emoji, 2 if a joiner follows it. */
  readonly emoji: number;
  /** 1 behind an Indian consonant, 2 if a linker follows it. */
  readonly linked: number;
}

/** Builds TextCharacters, with the defaults of the core for the fields that are left out. */
export function makeTextCharacters(
  init: Init<TextCharacters, "done" | "current" | "last" | "half" | "emoji" | "linked">
): TextCharacters {
  return withDefaults<TextCharacters, "done" | "current" | "last" | "half" | "emoji" | "linked">({
    done: { full: [], blocks: [], recent: [] },
    current: { full: [], blocks: [], recent: [] },
    last: 0,
    half: false,
    emoji: 0,
    linked: 0
  }, init);
}

/** Whether a code point with this role belongs to the last character. */
function textCharactersHolds(s: TextCharacters, k: number): boolean {
  if (s.last === textCarriageReturn) return k === textLineFeed;
  if (textIsControl(s.last) || textIsControl(k)) return false;
  return textIsMark(k) || k === textJoiner || k === 8 || s.last === textPrefixed ||
      s.last === textLeading &&
      (k === textLeading || k === textVowel || k === textSyllable || k === textFullSyllable) ||
      (s.last === textSyllable || s.last === textVowel) && (k === textVowel || k === textTrailing) ||
      (s.last === textFullSyllable || s.last === textTrailing) && k === textTrailing ||
      s.linked === 2 && k === textConsonant ||
      s.emoji === 2 && k === textPicture ||
      s.half && k === textRegional;
}

function textCharactersAdd(s: TextCharacters, c: number): TextCharacters {
  const k = textCharacterClass(c);
  const same_ = !textGrowingIsEmpty(s.current) && textCharactersHolds(s, k);
  return {
    done: same_ || textGrowingIsEmpty(s.current)
      ? s.done
      : textGrowingAdd(s.done, textGrowingText(s.current)),
    current: textGrowingAdd(same_ ? s.current : { full: [], blocks: [], recent: [] }, charOf(c)),
    last: k,
    half: k === textRegional && !(same_ && s.half),
    emoji: k === textPicture || s.emoji === 1 && textIsMark(k)
      ? 1
      : s.emoji === 1 && k === textJoiner ? 2 : 0,
    linked: k === textConsonant
      ? 1
      : s.linked > 0 && k === textLinker ? 2 : k === 4 || k === textJoiner ? s.linked : 0
  };
}

/** The characters of a text, as people count them. */
export function textCharacters(text: string): readonly string[] {
  const s = textCodes(text).reduce<TextCharacters>(
    textCharactersAdd,
    {
      done: { full: [], blocks: [], recent: [] },
      current: { full: [], blocks: [], recent: [] },
      last: 0,
      half: false,
      emoji: 0,
      linked: 0
    }
  );
  return textGrowingIsEmpty(s.current)
    ? []
    : textGrowingPieces(textGrowingAdd(s.done, textGrowingText(s.current)));
}

/** What is heard of a character. It's empty for spaces, emoji and flags. */
function textSound(character: string): string {
  const first = codeOf(character);
  const k = textCharacterClass(first);
  if (textIsBlank(first) || k === textPicture || k === textRegional) return "";
  return textCodes(textNormal(character)).filter((c) => !textIsInvisible(c) && c !== 8419).map(
    (c) => charOf(c)
  ).join("");
}

/**
 * The start of `text` that `heard` covers, exactly as it's written in `text`. The two are compared character by character. Spaces and
 * emoji can differ, but at any other difference the comparison stops. So an output that says "twelve hundred" for "1200" still has
 * to report "1200".
 */
export function textUpTo(text: string, heard: string): string {
  const written = textCharacters(text).map((c): readonly [string, string] => [c, textSound(c)]);
  const loud = written.map((c) => c[1]).filter((s) => !(s === ""));
  const sounds = textCharacters(heard).map(textSound).filter((s) => !(s === ""));
  const same_ = takeWhile(zip(loud, sounds), (x) => {
    const a = x[0];
    const b = x[1];
    return a === b;
  }).length;
  if (same_ === loud.length) return text;
  const value = written.reduce<readonly [number, readonly [number, number]]>(
    (x, x2): readonly [number, readonly [number, number]] => {
      const left = x[0];
      const size = x[1][0];
      const silent = x[1][1];
      const c = x2[0];
      const sound = x2[1];
      if (sound === "") return [left, [size, silent + textLength(c)]];
      return left > 0 ? [Math.max(0, left - 1), [size + silent + textLength(c), 0]] : [left, [size, silent]];
    },
    [same_, [0, 0]]
  );
  const size = value[1][0];
  return textTake(size, text);
}
