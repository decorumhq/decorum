// Generated from core/ by `lake exe render`. Don't edit it.

/*
 * # The words of a text, to find quotes in it
 *
 * The rules are those of Unicode (UAX 29), without dictionaries. In Chinese and Japanese, every character is a word, and in Thai, Lao, Khmer and
 * Burmese every letter with its marks. A dictionary would divide the same words differently, depending on what's around them, and then some
 * quotes wouldn't be found. Unicode keeps Katakana together, but then nobody could quote チーズバーガー from チーズバーガーセット.
 *
 * Numbers are the exception, because "fifty" isn't a quote from "two hundred and fifty": the characters of 二百五十 are one word, and so are
 * those of ยี่สิบห้า.
 */

import { charOf, codeOf, split, textDrop, textLength, textTake, withDefaults } from "../../prelude.ts";
import type { Init } from "../../prelude.ts";
import { textGrowingAdd, textGrowingText, textGrowingIsEmpty } from "../text/growing.ts";
import type { TextGrowing } from "../text/growing.ts";
import { textDigitAt, textCodes, textWordRows, textWordClass, textSmallText, textStrip } from "../text/tables.ts";
import { textNormal } from "../text/normal.ts";

const textALetter: number = 1;

const textHebrew: number = 2;

const textDigit: number = 3;

const textConnector: number = 5;

const textMidLetter: number = 6;

const textMidNumber: number = 7;

const textMidBoth: number = 8;

const textApostrophe: number = 9;

const textQuotes: number = 10;

/** Marks and invisible characters. They belong to what comes before them. */
const textAttached: number = 11;

const textHangul: number = 13;

/** Chinese digits like 五, and the signs for tens like 十. */
const textHanDigit: number = 14;

const textHanTen: number = 15;

/** 期 as in 星期五, before the number of a weekday. */
const textBeforeWeekday: number = 16;

/** 点 and 号, behind the number in a time or a date. */
const textAfterClock: number = 17;

/** The letters of Thai, Lao, Khmer and Burmese. */
const textSoutheast: number = 18;

/** The signs for larger units, such as 百 and 万. */
const textHanHundred: number = 19;

/** Not in the table: a Chinese digit behind `textBeforeWeekday`. */
const textWeekday: number = 20;

function textIsWestern(k: number): boolean {
  return k === textALetter || k === textHebrew;
}

function textIsHan(k: number): boolean {
  return k === textHanDigit || k === textHanTen || k === textHanHundred;
}

function textIsSpoken(k: number): boolean {
  return 1 <= k && k <= 3 || 12 <= k;
}

/** Whether two neighbours are in the same word. */
function textJoins(a: number, b: number): boolean {
  if (b === textConnector) return a === textDigit || a === textConnector || textIsWestern(a);
  if (textIsWestern(a)) return textIsWestern(b) || b === textDigit;
  if (a === textDigit) return textIsWestern(b) || b === textDigit || b === textHanTen || b === textHanHundred;
  if (a === textConnector) return textIsWestern(b) || b === textDigit;
  return a === textHanHundred
    ? textIsHan(b) || b === textDigit
    : textIsHan(a) && textIsHan(b) || a === textHangul && b === textHangul;
}

/**
 * Whether `mid` may stand inside a word behind `a`, like the point in "3.5" and the apostrophe in "don't". It depends on what comes
 * next.
 */
function textMayHold(a: number, mid: number): boolean {
  return textIsWestern(a) && (mid === textMidLetter || mid === textMidBoth || mid === textApostrophe) ||
      a === textHebrew && mid === textQuotes ||
      a === textDigit && (mid === textMidNumber || mid === textMidBoth || mid === textApostrophe) ||
      a === textWeekday && (mid === textHanTen || mid === textHanHundred);
}

/** Whether the word goes on with `b` behind `mid`. */
function textResolves(a: number, mid: number, b: number): boolean {
  return a === textDigit ? b === textDigit : mid === textQuotes ? b === textHebrew : textIsWestern(b);
}

/** A text that is being divided into words. */
export interface TextWords {
  /** The words so far, each with a space in front. */
  readonly done: TextGrowing;
  /** Whether the last word can go on. */
  readonly inside: boolean;
  /** What only belongs to a word if the right thing follows. */
  readonly held: TextGrowing;
  readonly mid: number;
  readonly last: number;
  /** Whether there are letters whose numbers have to be found with `textJoinNumbers`. */
  readonly southeast: boolean;
}

/** Builds TextWords, with the defaults of the core for the fields that are left out. */
export function makeTextWords(
  init: Init<TextWords, "done" | "inside" | "held" | "mid" | "last" | "southeast">
): TextWords {
  return withDefaults<TextWords, "done" | "inside" | "held" | "mid" | "last" | "southeast">({
    done: { full: [], blocks: [], recent: [] },
    inside: false,
    held: { full: [], blocks: [], recent: [] },
    mid: 0,
    last: 0,
    southeast: false
  }, init);
}

/** Starts again with a character that doesn't belong to what comes before it. */
function textWordsStart(w: TextWords, k: number, c: string): TextWords {
  return {
    done: textIsSpoken(k) ? textGrowingAdd(w.done, ` ${c}`) : w.done,
    inside: textIsSpoken(k),
    held: k === textConnector
      ? textGrowingAdd({ full: [], blocks: [], recent: [] }, c)
      : { full: [], blocks: [], recent: [] },
    mid: k,
    last: k === textHanDigit && w.last === textBeforeWeekday ? textWeekday : k,
    southeast: w.southeast || k === textSoutheast
  };
}

/** Adds a character while nothing is held. */
function textWordsGo(w: TextWords, k: number, c: string): TextWords {
  if (w.inside && textJoins(w.last, k)) return { ...w, done: textGrowingAdd(w.done, c), last: k };
  return w.inside && textMayHold(w.last, k)
    ? { ...w, held: textGrowingAdd({ full: [], blocks: [], recent: [] }, c), mid: k }
    : textWordsStart(w, k, c);
}

/** Decides that what is held belongs to the word. */
function textWordsKeep(w: TextWords, last: number): TextWords {
  return {
    ...w,
    done: textGrowingAdd(w.done, textGrowingText(w.held)),
    held: { full: [], blocks: [], recent: [] },
    last
  };
}

/** Adds a code point. */
function textWordsAdd(w: TextWords, code: number): TextWords {
  const k = textDigitAt(textWordRows, textWordClass(code));
  const c: string = code === 8217 ? "'" : textSmallText(code);
  if (k === textAttached)
    return !textGrowingIsEmpty(w.held)
      ? { ...w, held: textGrowingAdd(w.held, c) }
      : w.inside ? { ...w, done: textGrowingAdd(w.done, c) } : w;
  if (textGrowingIsEmpty(w.held)) return textWordsGo(w, k, c);
  if (!w.inside) {
    if (textJoins(textConnector, k))
      return {
        ...w,
        done: textGrowingAdd(w.done, ` ${textGrowingText(w.held)}${c}`),
        inside: true,
        held: { full: [], blocks: [], recent: [] },
        last: k
      };
    return textWordsStart(w, k, c);
  }
  if (w.last === textWeekday) {
    if (textIsHan(k)) return { ...w, held: textGrowingAdd(w.held, c) };
    return k === textAfterClock
      ? textWordsStart({ ...w, done: textGrowingAdd(w.done, ` ${textGrowingText(w.held)}`) }, k, c)
      : textWordsGo(textWordsKeep(w, w.mid), k, c);
  }
  if (textResolves(w.last, w.mid, k)) {
    const src = textWordsKeep(w, k);
    return { ...src, done: textGrowingAdd(textWordsKeep(w, k).done, c) };
  }
  return w.last === textHebrew && w.mid === textApostrophe
    ? textWordsStart(textWordsKeep(w, k), k, c)
    : textWordsStart(w, k, c);
}

/** The words so far, each with a space in front. */
function textWordsText(w: TextWords): string {
  if (w.inside && (w.last === textHebrew && w.mid === textApostrophe || w.last === textWeekday))
    return textGrowingText(textWordsKeep(w, 0).done);
  return textGrowingText(w.done);
}

/**
 * Words for numbers, as in CLDR's rules for spelling them out, apart from the large ones in Lao, which CLDR has in Thai. In front and behind,
 * they have a digit that says what they join with: 1 is for a digit, 2 for ten, a hundred and so on. Longer words come before their parts.
 *
 * In Burmese, the word for two also means year, and 10 years are written like 12. So it has a 3 in front and doesn't join with a ten before it, unless
 * that has the ending for it, a 4.
 */
const textNumberWords: string = `1ศูนย์1 1หนึ่ง1 1สอง1 1สาม1 1สี่1 1ห้า1 1หก1 1เจ็ด1 1แปด1 1เก้า1 1เอ็ด1 1ยี่1 2สิบ2 2ร้อย2 2พัน2 2หมื่น2 2แสน2 2ล้าน2 1ສູນ1 1ໜຶ່ງ1 1ນຶ່ງ1 1ສອງ1 1ສາມ1 1ສີ່1 1ຫ້າ1 1ຫົກ1 1ເຈັດ1 1ແປດ1 1ເກົ້າ1 1ເອັດ1 2ສິບ2 2ຊາວ2 2ຮ້ອຍ2 2ພັນ2 2ໝື່ນ2 2ແສນ2 2ລ້ານ2 1សូន្យ1 1ប្រាំមួយ1 1ប្រាំពីរ1 1ប្រាំបី1 1ប្រាំបួន1 1មួយ1 1ពីរ1 1បី1 1បួន1 1ប្រាំ1 2ដប់2 2ម្ភៃ2 2សាមសិប2 2សែសិប2 2ហាសិប2 2ហុកសិប2 2ចិតសិប2 2ប៉ែតសិប2 2កៅសិប2 2រយ2 2ពាន់2 2ម៉ឺន2 2សែន2 2លាន2 2កោដិ2 1သုည1 1တစ်1 1သုံး1 1လေး1 1ငါး1 1ခြောက်1 1ခုနှစ်1 1ခုနစ်1 1ရှစ်1 1ကိုး1 3နှစ်1 2ဆယ့်4 2ဆယ်2 2ရာ့4 2ရာ2 2ထောင့်4 2ထောင်2 2သောင်း2 2သိန်း2 2သန်း2 2ကုဋေ2`;

/** Words with a space in front, but now each with one on both sides, so that a word can be replaced without looking at its neighbours. */
function textSpaced(words: string): string {
  return `${textDrop(1, split(words, " ").join("  "))} `;
}

/** The signs that take the places of the digits in `textNumberWords` while a text is worked on. They're never in a word. */
function textSignOf(digit: string): string {
  return charOf(Math.max(0, codeOf(digit) - 48));
}

/** How each number is divided into words, and what it's replaced with. */
const textNumbers: readonly (readonly [string, string])[] = split(
  textNumberWords,
  " "
).map((entry): readonly [string, string] => {
  const word = textTake(Math.max(0, textLength(entry) - 2), textDrop(1, entry));
  const word2 = textNormal(word);
  return [
    textSpaced(
      textWordsText(
        textCodes(word2).reduce<TextWords>(
          textWordsAdd,
          {
            done: { full: [], blocks: [], recent: [] },
            inside: false,
            held: { full: [], blocks: [], recent: [] },
            mid: 0,
            last: 0,
            southeast: false
          }
        )
      )
    ),
    `${textSignOf(textTake(1, entry))}${word2}${textSignOf(
      textDrop(Math.max(0, textLength(entry) - 1), entry)
    )}`
  ];
});

/** Makes one word out of the words of each number. */
function textJoinNumbers(words: string): string {
  const marked = textNumbers.reduce<string>(
    (text, x) => {
      const word = x[0];
      const sign = x[1];
      return split(text, word).join(sign);
    },
    textSpaced(words)
  );
  const joined = ["12", "32", "21", "22", "41", "43"].reduce<string>(
    (text, pair) => split(text, `${textSignOf(textTake(1, pair))}${textSignOf(textDrop(1, pair))}`).join(""),
    marked
  );
  return ["1", "2", "3", "4"].reduce<string>((text, sign) => split(text, textSignOf(sign)).join(" "), joined);
}

/**
 * The words of a text in small letters and without punctuation, so that quotes can be found in it. A text without words, such as "👍" or
 * "?", is returned as it is, because it also says something. The result is only empty if the text was.
 */
export function textPlain(text: string): string {
  const normal = textStrip(textNormal(text));
  const words = textCodes(normal).reduce<TextWords>(
    textWordsAdd,
    {
      done: { full: [], blocks: [], recent: [] },
      inside: false,
      held: { full: [], blocks: [], recent: [] },
      mid: 0,
      last: 0,
      southeast: false
    }
  );
  const found: string = words.southeast ? textJoinNumbers(textWordsText(words)) : textWordsText(words);
  const found2 = split(found, " ").filter((word) => !(word === "")).join(" ");
  return found2 === "" ? normal : found2;
}
