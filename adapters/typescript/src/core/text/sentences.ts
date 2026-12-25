// Generated from core/ by `lake exe render`. Don't edit it.

/*
 * # The sentences of a text
 *
 * What the model writes is said sentence by sentence, while the rest is still being written. The rules are those of Unicode (UAX 29).
 */

import { charOf, withDefaults } from "../../prelude.ts";
import type { Init } from "../../prelude.ts";
import { textGrowingAdd, textGrowingPieces, textGrowingText, textGrowingIsEmpty } from "../text/growing.ts";
import type { TextGrowing } from "../text/growing.ts";
import { textDigitAt, textCodes, textBreakRows, textBreakClass, textStrip } from "../text/tables.ts";

const textAttachedMark: number = 4;

const textSpaceBetween: number = 5;

const textSmallLetter: number = 6;

const textCapital: number = 7;

const textOtherLetter: number = 8;

const textNumber: number = 9;

/** A point, which can also belong to an abbreviation. */
const textPoint: number = 10;

/** A comma and the like. */
const textGoingOn: number = 11;

/** A question mark and the like. */
const textEnding: number = 12;

/** Quotes and brackets that close. */
const textClosing: number = 13;

function textIsLineBreak(k: number): boolean {
  return 1 <= k && k <= 3;
}

function textIsEnd(k: number): boolean {
  return k === textPoint || k === textEnding;
}

/** Where in a sentence we are. */
export type TextPlace =
  | "inside"
  /** Behind a mark that can end it, behind the quotes after the mark, and behind the spaces after those. */
  | "mark"
  | "closing"
  | "space"
  /** Behind a point and something that isn't a letter. If a small letter comes next, the sentence goes on. */
  | "unsure";

/** A text that is being divided into sentences. */
export interface TextSentences {
  readonly done: TextGrowing;
  /** The last sentence, which can go on. */
  readonly current: TextGrowing;
  readonly empty: boolean;
  /** What belongs to the next sentence, unless a small letter comes. */
  readonly tail: TextGrowing;
  readonly place: TextPlace;
  /** Whether the last mark was a point. */
  readonly abbreviated: boolean;
  readonly before: number;
  readonly last: number;
}

/** Builds TextSentences, with the defaults of the core for the fields that are left out. */
export function makeTextSentences(
  init: Init<TextSentences, "done" | "current" | "empty" | "tail" | "place" | "abbreviated" | "before" | "last">
): TextSentences {
  return withDefaults<TextSentences, "done" | "current" | "empty" | "tail" | "place" | "abbreviated" | "before" | "last">({
    done: { full: [], blocks: [], recent: [] },
    current: { full: [], blocks: [], recent: [] },
    empty: true,
    tail: { full: [], blocks: [], recent: [] },
    place: "inside",
    abbreviated: false,
    before: 0,
    last: 0
  }, init);
}

/** Adds a character to the last sentence. */
function textSentencesPut(s: TextSentences, k: number, c: string): TextSentences {
  return {
    ...s,
    current: textGrowingAdd(
      textGrowingIsEmpty(s.tail) ? s.current : textGrowingAdd(s.current, textGrowingText(s.tail)),
      c
    ),
    empty: false,
    tail: { full: [], blocks: [], recent: [] },
    place: textIsEnd(k)
      ? "mark"
      : s.place === "inside" || s.place === "unsure"
        ? "inside"
        : k === textClosing ? "closing" : k === textSpaceBetween ? "space" : "inside",
    abbreviated: textIsEnd(k) ? k === textPoint : s.abbreviated,
    before: s.last,
    last: k
  };
}

/** Ends the last sentence. */
function textSentencesCut(s: TextSentences): TextSentences {
  return {
    ...s,
    done: s.empty ? s.done : textGrowingAdd(s.done, textGrowingText(s.current)),
    current: s.tail,
    empty: textGrowingIsEmpty(s.tail),
    tail: { full: [], blocks: [], recent: [] },
    place: "inside"
  };
}

/** Whether the sentence goes on behind a mark, the quotes after it, or spaces. */
function textSentencesContinues(s: TextSentences, k: number): boolean {
  return s.place === "mark" && s.abbreviated &&
      (k === textNumber || k === textCapital && (s.before === textCapital || s.before === textSmallLetter)) ||
      k === textGoingOn ||
      textIsEnd(k) ||
      k === textSpaceBetween ||
      textIsLineBreak(k) ||
      s.place !== "space" && k === textClosing ||
      s.abbreviated && k === textSmallLetter;
}

function textSentencesAdd(s: TextSentences, code: number): TextSentences {
  const k = textDigitAt(textBreakRows, textBreakClass(code) + 1);
  const c = charOf(code);
  if (s.last === 1 && k === 2) return { ...s, current: textGrowingAdd(s.current, c), last: k };
  let s2: TextSentences;
  if (textIsLineBreak(s.last)) {
    const src = textSentencesCut(s);
    s2 = { ...src, before: 0, last: 0 };
  } else {
    s2 = s;
  }
  if (k === textAttachedMark && !s2.empty)
    return textGrowingIsEmpty(s2.tail)
      ? { ...s2, current: textGrowingAdd(s2.current, c) }
      : { ...s2, tail: textGrowingAdd(s2.tail, c) };
  switch (s2.place) {
    case "inside": return textSentencesPut(s2, k, c);
    case "unsure": {
      if (k === textSmallLetter) return textSentencesPut(s2, k, c);
      if (k === textOtherLetter || k === textCapital || textIsLineBreak(k) || textIsEnd(k))
        return textSentencesPut(textSentencesCut(s2), k, c);
      return { ...s2, tail: textGrowingAdd(s2.tail, c), before: s2.last, last: k };
    }
    default: {
      if (textSentencesContinues(s2, k)) return textSentencesPut(s2, k, c);
      if (s2.abbreviated && k !== textOtherLetter && k !== textCapital)
        return {
          ...s2,
          tail: textGrowingAdd({ full: [], blocks: [], recent: [] }, c),
          place: "unsure",
          before: s2.last,
          last: k
        };
      return textSentencesPut(textSentencesCut(s2), k, c);
    }
  }
}

/** Splits a stream of text into sentences, so that each one can be said as soon as it's complete. */
export interface TextStream {
  /** Empty lines before the sentence that is still open. */
  readonly blank: TextGrowing;
  readonly current: TextSentences;
}

/** Builds TextStream, with the defaults of the core for the fields that are left out. */
export function makeTextStream(init: Init<TextStream, "blank" | "current">): TextStream {
  return withDefaults<TextStream, "blank" | "current">({
    blank: { full: [], blocks: [], recent: [] },
    current: {
      done: { full: [], blocks: [], recent: [] },
      current: { full: [], blocks: [], recent: [] },
      empty: true,
      tail: { full: [], blocks: [], recent: [] },
      place: "inside",
      abbreviated: false,
      before: 0,
      last: 0
    }
  }, init);
}

/** Adds empty lines to the sentence that follows them. */
function textWhole(blank: TextGrowing, sentences: readonly string[]): readonly [TextGrowing, TextGrowing] {
  return sentences.reduce<readonly [TextGrowing, TextGrowing]>(
    (x, sentence): readonly [TextGrowing, TextGrowing] => {
      const blank2 = x[0];
      const out = x[1];
      return textStrip(sentence) === ""
        ? [textGrowingAdd(blank2, sentence), out]
        : [
          { full: [], blocks: [], recent: [] },
          textGrowingAdd(out, textGrowingText(textGrowingAdd(blank2, sentence)))
        ];
    },
    [blank, { full: [], blocks: [], recent: [] }]
  );
}

/** Adds text, and returns the sentences that are certain to be complete now. */
export function textStreamPush(s: TextStream, text: string): readonly [TextStream, readonly string[]] {
  const current = textCodes(text).reduce<TextSentences>(textSentencesAdd, s.current);
  const current2: TextSentences = textGrowingIsEmpty(current.tail) ? current : textSentencesCut(current);
  const value = textWhole(s.blank, textGrowingPieces(current2.done));
  const blank = value[0];
  const out = value[1];
  return [
    { blank, current: { ...current2, done: { full: [], blocks: [], recent: [] } } },
    textGrowingPieces(out)
  ];
}

/** What is left at the end of the stream. */
export function textStreamFinish(s: TextStream): readonly string[] {
  const rest = `${textGrowingText(s.blank)}${textGrowingText(s.current.current)}`;
  return textStrip(rest) === "" ? [] : [rest];
}
