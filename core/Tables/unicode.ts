/** The tables for words, sentences, characters and normalization, from the Unicode Character Database. */
import { classes, mapping } from "./pack.ts";
import type { Sources } from "./sources.ts";

const word: Readonly<Record<string, number>> = {
  ALetter: 1, Hebrew_Letter: 2, Numeric: 3, ExtendNumLet: 5, MidLetter: 6, MidNum: 7, MidNumLet: 8, Single_Quote: 9, Double_Quote: 10,
  Extend: 11, Format: 11, ZWJ: 11,
};
const character: Readonly<Record<string, number>> = {
  CR: 1, LF: 2, Control: 3, Extend: 4, ZWJ: 5, Regional_Indicator: 6, Prepend: 7, SpacingMark: 8, L: 9, V: 10, T: 11, LV: 12, LVT: 13,
};
const sentence: Readonly<Record<string, number>> = {
  CR: 1, LF: 2, Sep: 3, Extend: 4, Format: 4, Sp: 5, Lower: 6, Upper: 7, OLetter: 8, Numeric: 9, ATerm: 10, SContinue: 11, STerm: 12, Close: 13,
};

/** Chinese and Japanese digits, and the signs that multiply them. DerivedNumericValues.txt also lists formal and rare ones, which are
 * often parts of ordinary words, such as 参 and 伍. */
const hanDigits = "〇零一二三四五六七八九两兩";
const hanTens = "十廿卅";
const hanHundreds = "百千万萬亿億兆";
/** In Chinese, a number follows the first of these in the name of a weekday, and comes before the others in a time or a date. */
const beforeWeekday = "期拜周週";
const afterClock = "点點时時号號日";

export function unicodeTables(sources: Sources): Readonly<Record<string, string>> {
  const property = (file: string, only?: string): Map<number, string> => {
    const all = new Map<number, string>();
    for (const { first, last, fields } of sources.lines(file)) {
      if (only !== undefined && fields[0] !== only) continue;
      for (let code = first; code <= last; code++) all.set(code, fields.at(-1)!);
    }
    return all;
  };
  const words = property("auxiliary/WordBreakProperty.txt");
  const characters = property("auxiliary/GraphemeBreakProperty.txt");
  const sentences = property("auxiliary/SentenceBreakProperty.txt");
  const conjuncts = property("DerivedCoreProperties.txt", "InCB");
  const ignorable = property("DerivedCoreProperties.txt", "Default_Ignorable_Code_Point");
  const spaces = property("PropList.txt", "White_Space");
  const ideographs = property("PropList.txt", "Ideographic");
  const pictures = property("emoji/emoji-data.txt", "Extended_Pictographic");
  const lines = property("LineBreak.txt");
  const changing = property("DerivedNormalizationProps.txt", "NFKC_QC");

  const category = new Map<number, string>();
  const order = new Map<number, number[]>();
  const parts = new Map<number, number[]>();
  const small = new Map<number, number[]>();
  const canonical = new Map<number, number[]>();
  let start = 0;
  for (const { first: code, fields: [name, kind, combining, , decomposition, , , , , , , , lower] } of sources.lines("UnicodeData.txt")) {
    if (name!.endsWith("First>")) start = code;
    for (let c = name!.endsWith("Last>") ? start : code; c <= code; c++) category.set(c, kind!);
    if (combining !== "0") order.set(code, [Number(combining)]);
    const codes = decomposition!.replace(/^<\w+> /, "").split(" ").filter((x) => x !== "").map((x) => parseInt(x, 16));
    if (codes.length > 0) parts.set(code, codes);
    if (codes.length === 2 && !decomposition!.startsWith("<")) canonical.set(code, codes);
    if (lower !== "") small.set(code, [parseInt(lower!, 16)]);
  }
  small.set(0x130, [0x69, 0x307]); // SpecialCasing.txt. All its other rules for small letters depend on a language or on the end of a word.
  small.set(0x3c2, [0x3c3]); // A Greek word ends in ς or σ, depending on what follows, so a quote could differ from the text only by that.
  const whole = (code: number): number[] => parts.get(code)?.flatMap(whole) ?? [code];
  const excluded = new Set(sources.lines("CompositionExclusions.txt").map(({ first }) => first));
  const pairs = new Map<number, number[]>();
  for (const [code, [a, b]] of [...canonical].sort(([a], [b]) => a - b)) {
    if (!excluded.has(code) && !order.has(code) && !order.has(a!)) pairs.set(a!, [...(pairs.get(a!) ?? []), b!, code]);
  }

  const has = (text: string, code: number): boolean => [...text].some((x) => x.codePointAt(0) === code);
  const wordClass = (code: number): number => {
    if (code >= 0xac00 && code <= 0xd7a3) return 13;
    if (has(hanDigits, code)) return 14;
    if (has(hanTens, code)) return 15;
    if (has(hanHundreds, code)) return 19;
    if (has(beforeWeekday, code)) return 16;
    if (has(afterClock, code)) return 17;
    const known = word[words.get(code) ?? ""];
    if (known !== undefined) return known;
    if (lines.get(code) === "SA" && category.get(code)!.startsWith("L")) return 18;
    return (category.get(code) ?? "").startsWith("L") || (ideographs.has(code) && category.has(code)) ? 12 : 0;
  };
  const characterClass = (code: number): number => {
    if (code >= 0xac00 && code <= 0xd7a3) return 0; // Computed in Lean.
    if (pictures.has(code)) return 14;
    const conjunct = conjuncts.get(code);
    if (conjunct === "Consonant") return 15;
    if (conjunct === "Linker") return 16;
    return characters.get(code) === "Extend" && conjunct !== "Extend" ? 17 : character[characters.get(code) ?? ""] ?? 0;
  };
  const hidden = (code: number): number => (ignorable.has(code) ? 1 : spaces.has(code) ? 2 : 0);
  const spelled = (code: number): number => (category.get(code)?.startsWith("L") ? 1 : category.get(code)?.startsWith("N") ? 2 : 0);

  const w = classes((c) => [wordClass(c), hidden(c), order.has(c) || changing.has(c) ? 1 : 0, spelled(c)]);
  const b = classes((c) => [characterClass(c), sentence[sentences.get(c) ?? ""] ?? 0]);
  const decomposed = mapping(new Map([...parts.keys()].map((c) => [c, whole(c)])));
  const paired = mapping(pairs);
  const lowered = mapping(small);
  return {
    wordBlocks: w.blocks, wordKinds: w.kinds, wordRows: w.rows,
    breakBlocks: b.blocks, breakKinds: b.kinds, breakRows: b.rows,
    decomposed: decomposed.entries, decomposedParts: decomposed.parts,
    paired: paired.entries, pairedParts: paired.parts,
    small: lowered.entries, smallParts: lowered.parts,
    order: mapping(order, true).entries,
  };
}
