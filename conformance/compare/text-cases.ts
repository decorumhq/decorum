/** Texts: words, sentences, characters, lines and names. */
import type { Cases } from "./base.ts";
import { corpus } from "./corpus.ts";

/** Letters of languages without spaces between words. */
const together = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}\p{Script=Ahom}\p{Script=Tai_Le}\p{Script=New_Tai_Lue}\p{Script=Tai_Tham}\p{Script=Tai_Viet}゠ー]/u;

/** Letters that are a word of their own now, next to which a _ or an apostrophe isn't a part of the word. Some signs for Katakana have no script. */
const single = "[\\p{Script=Katakana}\u3031-\u3035\u309b\u309c\u30a0\u30fc\\p{Script=Thai}\\p{Script=Lao}\\p{Script=Khmer}\\p{Script=Myanmar}\\p{Script=Ahom}\\p{Script=Tai_Le}\\p{Script=New_Tai_Lue}\\p{Script=Tai_Tham}\\p{Script=Tai_Viet}]";
const mark = "[\\p{M}\\p{Cf}]*";
const beside = new RegExp(`(?<=${single}${mark})(?:[_'.:"״·]${mark})+|(?:[_'.:"״·]${mark})+(?=${single})`, "gu");
/** What has to stay the same if only the division into words changes. Signs that aren't letters or digits don't count in these languages, and
 * neither does what's between a `single` letter and its neighbour. */
const undivided = (text: string): string =>
  text.replaceAll(" ", "").replaceAll(beside, "").replaceAll(/[^\p{L}\p{M}\p{Nd}\p{Nl}][\p{M}\p{Cf}]*/gu, (x) => (together.test([...x][0]!) ? "" : x));

/** Marks for Khitan and for Vietnamese in Chinese signs. */
const rare = /[^\p{L}\p{M}\p{N}_]?[\u{16fe4}\u{16ff0}\u{16ff1}]/gu;

/** Only the letters and the digits. */
const letters = (text: string): string => text.replaceAll(/[^\p{L}\p{Nd}]/gu, "");

const sameSigma = (text: string): string => text.replaceAll("ς", "σ");
/** Each letter by itself, so that it doesn't matter what comes after a sigma. */
const lower = (text: string): string => sameSigma([...text].map((letter) => letter.toLowerCase()).join(""));

export function textCases(c: Cases): void {
  const said = corpus(120, c.random);
  const texts = [...said.map(({ text }) => text), ...c.some(9000, () => c.strange(14)), "", " ", "👍", "?", "\u200b", "ΟΔΟΣ", "don’t"];

  const segmenter = new Intl.Segmenter("en", { granularity: "word" });
  /** One character for each rule about words, in every order. */
  const rules = ["a", "א", "3", "カ", "_", "'", "\"", ":", ".", ",", "\u0301", "\u200d", " ", "한", "ひ", "的", "十", "百", "𘲲", "👍", "?", "\n", "ก"];
  const ordered = rules.flatMap((a) => rules.flatMap((b) => rules.map((d) => a + b + d)));
  const around = (x: string): string => c.one(rules) + x + c.one(rules);
  const every = c.assigned.filter((code) => code % 4 === c.seed % 4).map((code) => String.fromCodePoint(code));
  const mixed = c.some(12000, () => c.some(4 + c.random(6), () => c.one(rules)).join(""));
  for (const text of [...texts, ...ordered, ...mixed, ...every.flatMap((x) => [`b ${x} b`, around(x)])]) {
    const old = c.frozen.text.plain(text);
    c.add(["plain", text], old, (now: string) => {
      if (now === sameSigma(old)) return "greek-sigma";
      const form = text.normalize("NFKC");
      // Every letter and every digit has to be there.
      if (letters(now) !== letters(lower(form))) return undefined;
      const before = undivided(sameSigma(old));
      // A text with nothing but such signs is returned as it is.
      if (together.test(form) && (before === undivided(now) || (before === "" && now === form.trim()))) return "words-without-spaces";
      if (form.search(rare) !== -1 && (before.replaceAll(rare, "") === undivided(now).replaceAll(rare, "") || now === form.trim())) return "lost-words";
      if (old.replaceAll("\u200d", "") === now.replaceAll("\u200d", "")) return "lost-words";
      return [...segmenter.segment(form)].some(({ segment, isWordLike }) => isWordLike !== true && /[\p{Alphabetic}\p{Nd}]|_[^_]*_/u.test(segment)) ? "lost-words" : undefined;
    });
  }
  for (const text of texts) {
    c.add(["normal", text], text.normalize("NFKC"));
    c.add(["oneLine", text], c.frozen.text.oneLine(text));
    c.add(["strip", text], text.trim());
    c.add(["spacedOnce", text], text.replaceAll(/\s+/g, " "));
    c.add(["lower", text], lower(text));
  }
  // Nobody writes more than 30 marks on a letter. With so many, putting them in order would take minutes.
  for (const count of [29, 30, 31, 100]) {
    const text = `a${c.some(count, () => c.one([..."\u0301\u0316\u0345"])).join("")}b`;
    c.add(["normal", text], text.normalize("NFKC"), (now: string) => (count > 30 && now.normalize("NFKC") === text.normalize("NFKC") ? "many-marks" : undefined));
  }
  for (const text of every) {
    c.add(["normal", text], text.normalize("NFKC"));
    c.add(["lower", text], sameSigma(text.toLowerCase()));
    c.add(["isName", text], /^[\p{L}_][\p{L}\p{N}_]*$/u.test(text));
  }

  // Quotes from what was said are found, also where the frozen library misses them, and parts of numbers aren't.
  const inside = (text: string, quote: string, found: boolean): void => {
    c.add(["found", text, quote], ` ${c.frozen.text.plain(text)} `.includes(` ${c.frozen.text.plain(quote)} `), (now: boolean) =>
      now === found && together.test(text) ? "words-without-spaces" : undefined);
  };
  for (const { text, quotes } of said) for (const quote of quotes) inside(text, quote, true);
  for (const [text, quote, found] of [
    ["我要转二百五十块钱", "五十块", false], ["我要转二百五十块钱", "二百五十块", true], ["一千二百五十元", "二百五十元", false], ["十五号", "五号", false],
    ["下午十三点", "三点", false], ["十三時にお願いします", "三時", false], ["二十五日です", "五日", false], ["二〇二七年", "七年", false], ["1万5千円", "5千円", false],
    ["一百万", "百万", false], ["一个星期五十块", "十块", false], ["星期五七点", "星期五", true], ["星期五七点", "七点", true], ["周五十点", "十点", true],
    ["周五十点", "周五", true], ["周五十五号", "十五号", true], ["禮拜三三點", "三點", true], ["星期五7点", "7点", true], ["二三天", "三天", false],
    ["ยี่สิบห้าบาท", "ห้าบาท", false], ["ยี่สิบห้าบาท", "ยี่สิบห้าบาท", true], ["สิบสามนาฬิกา", "สามนาฬิกา", false], ["ห้างสรรพสินค้า", "ห้าง", true], ["สามารถ", "สามารถ", true],
    ["สองร้อยบาท", "ร้อยบาท", false], ["ຊາວຫ້າກີບ", "ຫ້າກີບ", false], ["ສອງຮ້ອຍກີບ", "ສອງຮ້ອຍກີບ", true], ["ម្ភៃប្រាំរៀល", "ប្រាំរៀល", false], ["ប្រាំបីនាក់", "បីនាក់", false],
    ["ប្រាំបីនាក់", "ប្រាំបីនាក់", true], ["နှစ်ဆယ့်ငါးကျပ်", "ငါးကျပ်", false], ["သုံးနှစ်", "သုံး", true], ["ဆယ့်နှစ်ယောက်", "နှစ်ယောက်", false], ["ဆယ်နှစ်", "ဆယ်", true],
    ["チーズバーガーセットをひとつ", "チーズバーガー", true], ["オレンジジュースください", "ジュース", true], ["ホテルニューオータニに泊まります", "ニューオータニ", true],
    ["ﾀﾞﾌﾞﾙﾙｰﾑで", "ダブル", true], ["Tシャツを2枚", "Tシャツ", true],
  ] as const) inside(text, quote, found);

  /** One character for each rule about sentences and about characters. */
  const ends = [..."aA한3.?!,)\" \n\r\u0301\u00ad。\u2028:"];
  const joined = [..."\r\na\u0301\u200d🇩\u0600ा각가각👨क्\u{1f3fd}\u0001\u{10fffd}"];
  const some = (rules: readonly string[], count: number): string[] => c.some(count, () => c.some(1 + c.random(9), () => c.one(rules)).join(""));
  const triples = joined.flatMap((a) => joined.flatMap((b) => joined.map((d) => a + b + d)));

  /** What a phone line or a player reports for a text: a part of it, written a little differently. */
  const heardOf = (text: string): string => {
    const letters = [...text];
    const part = letters.slice(0, c.random(letters.length + 1)).join("");
    return c.one([
      () => part, () => part.normalize("NFD"), () => part.replaceAll(/\s/g, ""), () => part.replaceAll(/\p{Extended_Pictographic}/gu, ""), () => `${part}${c.character()}`,
      () => part.replace(/\p{L}/u, "x"), () => ` ${part}  `, () => part.normalize("NFKC"), () => c.strange(5),
    ])();
  };
  for (const text of [...texts, ...some(ends, 12000), ...some(joined, 6000), ...triples]) {
    const heard = heardOf(text);
    const old = c.frozen.text.upTo(text, heard);
    c.add(["upTo", text, heard], old, (now: string) =>
      now.length > old.length && text.startsWith(now) && (text.normalize("NFKC") !== text.normalize() || heard.normalize("NFKC") !== heard.normalize()) ? "forms-of-characters" : undefined);
    const pieces: string[] = [];
    const letters = [...text];
    while (letters.length > 0) pieces.push(letters.splice(0, 1 + c.random(9)).join(""));
    const stream = new c.frozen.text.Sentences();
    c.add(["stream", pieces], [...pieces.map((piece) => stream.push(piece)), stream.end()]);
    c.add(["characters", text], [...new Intl.Segmenter("en").segment(text)].map(({ segment }) => segment));
  }

  /* Lines, names and lists */

  const pool = [..."ab1_é {}{}{}.\n"];
  for (const line of ["Move {visit}?", "{a}{b}", "{ a }", "{a{b}c}", "}{", "{}", ...c.some(3000, () => c.some(c.random(14), () => c.one(pool)).join(""))]) {
    c.add(["slots", line], line.split(/(\{[^{}]*\})/).filter((part) => part !== "").map((part) => (/^\{[^{}]*\}$/.test(part) ? [part.slice(1, -1).trim()] : part)));
  }
  for (const name of c.some(2000, () => c.one(["", "_", "a"]) + c.strange(3).replaceAll(/\s/g, ""))) c.add(["isName", name], /^[\p{L}_][\p{L}\p{N}_]*$/u.test(name));
  const or = new Intl.ListFormat("en", { type: "disjunction" });
  for (let i = 0; i < 6; i++) c.add(["either", c.some(i, (n) => `"${n}"`)], or.format(c.some(i, (n) => `"${n}"`)));
  for (const answer of ["yes", "No.", "**Yes**", "<think>no</think> yes", " <think>\nno\n</think>\n\nNo", "<think>no", "maybe yes", "a<think>b</think>yes", "<think></think>", "Ｙes", "YES\n", "", "<think>a</think><think>b</think>yes",
    ...c.some(500, () => c.some(c.random(6), () => c.one(["yes", "no", "<think>", "</think>", " ", "\n", "Yes", ".", "é"])).join(""))]) {
    c.add(["reading", answer], c.frozen.model.readingOf(answer));
  }
}
