import { readFileSync } from "node:fs";
import { type Case, cases, type Part } from "./lines.ts";
import type { Random } from "./random.ts";

/* What the built-in kinds read from what a model writes, and how the values are said. */

type Read = { value: unknown; text: string } | { problem: string } | undefined;

export const kinds: Part = {
  table: ({ kinds: { dateIn, dayOf, kindOf, timeIn } }) => ({
    "kind.hint": ({ kind }) => kindOf(kind).hint,
    "kind.read": ({ kind, language, written, quotes }) => written.map((one: string, i: number): Read | null => kindOf(kind).read(one, language, quotes?.[i]) ?? null),
    /** Days the way the model sees them. */
    "kind.dayOf": ({ days }) => days.map((day: string) => dayOf(new Date(`${day}T00:00:00Z`))),
    "kind.locale": ({ locale, days, times }) => ({ days: days.map((day: string) => dateIn(locale).read(day).text), times: times.map((time: string) => timeIn(locale).read(time).text) }),
  }),

  cases: (_, r, much) => [
    ...cases("kind.hint", [...plain, ...others, { phone: "US" }, { phone: "+0" }, { phone: "+1234" }].map((kind) => ({ kind }))),
    ...cases("kind.read", readings(r, much)),
    ...cases("kind.dayOf", [{ days: ["2026-12-22", "2026-12-23", "2026-12-24", "2026-12-25", "2026-12-26", "2026-12-27", "2026-12-28", "2028-02-29", "2100-03-01", "1999-01-01"] }]),
    ...cases("kind.locale", locales(much)),
  ],
};

const plain = ["text", "number", "yesNo", "date", "time", "phone", "email"];
const values = ["Garden", "bar", "Straße", "İzmir", "οδός", "ΟΔΟΣ", "École", " two words "];
const others = [
  { digits: 1 }, { digits: 4 }, { digits: 6 }, { digits: 11 }, { digits: 25 }, { digits: 100 }, { date: "de-DE" }, { time: "de-DE" }, { phone: "+1" }, { phone: "+44" }, { phone: "+39" }, { phone: "+49" }, { phone: "+972" },
  { yesNo: ["it is faulty", "it works"] }, { yesNo: [{ en: "it is faulty", es: "está averiado" }, { es: "funciona", en: "it works" }] }, { oneOf: values }, { oneOf: ["small"] }, { oneOf: ["bar", "Bar", "BAR "] },
];

/** What models and people write, right and wrong. The random ones start from here. */
const written: Readonly<Record<string, readonly string[]>> = {
  text: ["", " ", "x", "  a  b  ", "\n\tx\n", "Straße 5", "😀", "\u00a0x\u00a0", "\ufeffx", "\u200bx", "null", "[object Object]", "x".repeat(300), "a\u0301", "\u3000日本\u3000", "\u0085x", "\u2028x\u2029"],
  number: [
    "0", "7", "-5", "1250.5", "1250.50", "1,250.50", "1,5", "12,50", "1,250", "1,250,000", "1,25,000", "12,345,67", "007", "-0", "0.0", "-0.0", ".5", "5.", "1.2.3", "1e5", " 42 ", "١٢", "１２", "0.0000001", "0.000001", "0.00001234567", "123456789012345678", "9007199254740993",
    "999999999999999999999999", "0.1234567890123456789", "1,000.10", "-1,000", "+5", "1 000", "0,5", "0,500", "", "-", "1,,000", "12345678901234567890.5", "1.250,00", "0x10", "ten", "$5", "5%", "5 euros", "100000000000000000000000", "1" + "0".repeat(21), "1" + "0".repeat(308), "1" + "0".repeat(309),
    "0.30000000000000004", "4.35", "1.005", "-1,234,567.891", "1234,567", "12,345", "1,2345", "\u00a05\u00a0", "5\n", "NaN", "Infinity", "2.50", "100", "1000000", "0." + "0".repeat(30) + "1", "179769313486231580793728971405301", "5e-324", "0.1", "1/2", "½", "−5", "1234,567,890", "1234,567.5", "1,2345.5", "1,234,5678", "1,2345,678", "9,99", "1,999", "1,999,999", " 1,5 ", ",5", "5,", " 1,500\n", "9.9", "99",
  ],
  digits: ["123456", "1 2 3 4 5 6", "123-456", "12345", "1234567", "12a456", "", "１２３４５６", "012345", "123 456", "one two three", "1234", "0", "000000", "1234567890123456789012345", "12\u00a034", "12–34", "- -", "1", "9".repeat(40)],
  yesNo: ["true", "false", "True", " FALSE ", "yes", "no", "", "truе", "ＴＲＵＥ", "1", "0", "tru", "true.", "null", "ja", "\ntrue\n"],
  date: [
    "2027-01-14", "Thu 2027-01-14", "Thursday, 2027-01-14", "thurs. 2027-01-14", "THU., 2027-01-14", "Fri 2027-01-14", "Th 2027-01-14", "2027-02-30", "2028-02-29", "2027-02-29", "2027-13-01", "2027-00-10", "2027-1-4", "14.01.2027", "2027-01-14T10:00", "0000-01-01", "0001-01-01", "0099-03-01", "0999-12-31",
    "1582-10-10", "1899-12-31", "9999-12-31", "Donnerstag 2027-01-14", "Thu  2027-01-14", "Thu,2027-01-14", " 2027-01-14\n", "Sun. 2027-01-10", "2100-02-29", "2000-02-29", "1900-02-29", "Mon-2027-01-11", "２０２７-01-14", "Vie 2027-01-15", "tomorrow", "", "Thursday 2027-02-30", "Thursda 2027-01-14", "Thursdayy 2027-01-14",
    "sat 2027-01-16", "tue, 2027-01-12", "T 2027-01-12", "wednesday., 2027-01-13", "2027-12-31", "2026-12-24", "+2027-01-14", "-2027-01-14", "12027-01-14", "2027/01/14", "2027-04-31", "2027-01-32", "K\u017fun 2027-01-10", "\u017fun 2027-01-10",
  ],
  time: ["18:30", "8:05", "08:05", "0:00", "24:00", "23:59", "12:00", "12:5", "7", "6:30 PM", "18.30", " 9:15 ", "018:30", "1８:30", "00:00", "-1:00", "12:60", "1:00", "11:59", "13:00", "19:59", "20:00", "29:00", "18:30:00", "noon", "", "00:30", "6:05\n"],
  phone: [
    "+13125550100", "+1 919 555 0199", "+441234567890123", "+4412345678901234", "+4412345", "+44123456", "(312) 555-0100", "312 555 0100", "1 312 555 0100", "001 312 555 0100", "+1 312 555 010", "5550144", "555-0144", "+49 30 23125123", "030 23125123", "00493023125123", "+390205550", "02 0555010", "+39 02 0555010", "+0123456789", "+1", "+", "+12", "+12345678901234567", "+123456789012345", "+1234567890123456",
    "callerNumber", "", "+44 (0)20 7946 0958", "020 7946 0958", "20 7946 0958", "٠٣١٢٥٥٥٠١٠٠", "312.555.0100", "+1312555010", "+131255501", "+49 171 3920012", "+1 555 555 0144", "312-555-0144", "+13125550144", "06 0555 0100", "0 0 1 3125550100", "00", "0", "3125550100 ext. 5", "+1-312-555-0100", "+44 20 79", "tel:+13125550100", "312\u2011555\u20110100", "+1+3125550100", "13125550100", "11235550100", "+972 50 055 5010", "0500555010",
  ],
  email: [
    "a@b.co", "anna.smith@example.com", " x@y.z ", "a@b", "a b@c.de", "a@@b.c", "a@b..c", "a@.b.c", "@b.c", "a@b.c.", "ü@müller.de", "a@b.c d", `${"x".repeat(249)}@b.co`, `${"x".repeat(250)}@b.co`, `${"é".repeat(249)}@b.co`, "a@b\u00a0.co", "", "anna at example dot com", "a+b@c-d.e_f", "\"a b\"@c.de", "<a@b.co>", "a@b.co, c@d.co", "A@B.CO", "a@b.c\n", "a\u200b@b.co",
  ],
  oneOf: ["Garden", " garden ", "BAR", "bar", "", "Straße", "STRASSE", "straße", "İzmir", "izmir", "i\u0307zmir", "ΟΔΟΣ", "οδος", "οδός", "ΟΔΌΣ", "ÉCOLE", "e\u0301cole", "école", "two words", "Two Words", "two  words", "small", "SMALL ", "Bar", "gard", "\u212Aarden", "ﬁ", "ẞ"],
};
/** Characters to change something with. There are no digits for a phone number, because any change could make it the number of a real person. For the same
 * reason, only numbers from the USA lose digits. */
const pools: Readonly<Record<string, string>> = { text: " ab\n", number: "0123456789,.- ", digits: "0123456789- a", yesNo: "truefalse ", date: "0123456789-Thu ,.", time: "0123456789: ", phone: "+()-. a", email: "ab@. é", oneOf: "gardenbr İI" };
/** The words of a user from which a phone number was taken, without punctuation, like a quote. */
const quotes = [
  "", "555 0144", "my number is 555 0144", "312 555 0144", "1 312 555 0144", "3 1 2 5 5 5 0 1 4 4", "area code 312", "three one two five five five zero one four four", "this number is fine", "0171 3920012", "030 23125123", "555 0100", "312 555 0100", "13125550100", "49 30 23125123", "50 055 5010", "050 055 5010", "20 7946 0958",
  "020 7946 0958", "٠٣١٢٥٥٥٠١٠٠", "2312512", "0", "7 946 0958", "06 0555 0100", "5550100 and 312",
];

const changed = (text: string, pool: string, r: Random): string => {
  const out = [...text];
  for (let left = 1 + r.below(3); left > 0; left--) {
    const i = r.below(out.length + 1);
    const way = r.below(3);
    if (way === 0) out.splice(i, 1);
    else if (way === 1) out.splice(i, 0, r.one([...pool]));
    else if (i < out.length) out[i] = r.one([...pool]);
  }
  return out.join("");
};

function readings(r: Random, much: number): object[] {
  const nameOf = (kind: unknown): string => {
    const name = typeof kind === "string" ? kind : Object.keys(kind as object)[0]!;
    return name;
  };
  const out: object[] = [];
  for (const kind of [...plain, ...others]) {
    const name = nameOf(kind);
    const seeds = written[name]!;
    const languages = name === "date" || name === "time" || name === "yesNo" ? [undefined, "es", "de"] : [undefined];
    for (const language of languages) {
      const digits = (text: string): string => text.replaceAll(/\D/g, "");
      const other = (seed: string): string => {
        const text = changed(seed, pools[name]!, r);
        return name !== "phone" || digits(text) === digits(seed) || /(312|919)555/.test(digits(seed)) ? text : other(seed);
      };
      const some = Array.from({ length: (name === "number" || name === "phone" ? 40 : 15) * much }, () => other(r.one(seeds)));
      const all = [...(language === undefined ? seeds : seeds.slice(0, 5)), ...(language === undefined ? some : some.slice(0, 5 * much))];
      out.push({ kind, ...(language !== undefined && { language }), written: all });
      if (name !== "phone") continue;
      const numbers = seeds.filter((x) => /\d{5}/.test(x));
      const pairs = [...(much > 1 ? numbers : numbers.slice(0, 12)).flatMap((x) => quotes.map((quote) => [x, quote] as const)), ...some.map((x) => [x, r.chance(0.3) ? x.replaceAll(/\D+/g, " ").trim() : r.one(quotes)] as const)];
      out.push({ kind, written: pairs.map(([x]) => x), quotes: pairs.map(([, quote]) => quote) });
    }
  }
  // Every weekday in a message, and a quote that begins with the 0 that isn't part of the number.
  out.push({ kind: "date", written: ["Tue 2027-01-11", "Wed 2027-01-12", "Thu 2027-01-13", "Fri 2027-01-14", "Sat 2027-01-15", "Sun 2027-01-16", "Mon 2027-01-17"] });
  out.push({ kind: { phone: "+49" }, written: ["+49 30 23125123", "+49 30 23125123"], quotes: ["0 2312 5123", "030 2312 5123"] });
  return out;
}

/** The locales that Node 24 has data for. Dates and times are said differently in most of them. */
const tags = readFileSync(new URL("locales.txt", import.meta.url), "utf8").trim().split(/\s+/);
/** Tags that need a rule to find the right data, or that change something. */
const special = ["en", "es", "de", "EN-us", "es-MX", "es-419", "pt", "pt-BR", "sr-Latn-ME", "zh-TW", "zh-HK", "no", "iw", "in", "tl", "sh", "de-Latn-DE", "en-ZZ", "xx", "xx-US", "und", "en-US-u-hc-h23", "de-DE-u-nu-arab", "th-TH-u-ca-gregory", "ar-u-nu-latn", "en-u-ca-buddhist", "ja-JP-u-ca-japanese", "de-1996", "english", "mo", "cmn", "yue-CN"];

const two = (n: number): string => String(n).padStart(2, "0");
/** The day number `i` after January 1, 2028, which is in a leap year. */
const dayOf = (i: number): string => new Date(Date.UTC(2028, 0, 1 + i)).toISOString().slice(0, 10);

/** In the small set, every third locale gets one day and one time, and the main ones get more. In the large one, all of them get the same many. */
function locales(much: number): object[] {
  const every = Array.from({ length: 366 / 6 }, (_, i) => dayOf(i * 6 + (i % 5)));
  const hours = Array.from({ length: 24 }, (_, hour) => [`${two(hour)}:${two((hour * 7) % 60)}`, `${two(hour)}:00`]).flat();
  const older = ["1901-02-03", "0987-06-05", "1582-10-04", "2101-11-30"];
  if (much > 1) return [...tags, ...special].map((locale) => ({ locale, days: [...every, ...older], times: hours }));
  const main = new Set(["en", "es", "de", "fr", "it", "pt", "nl", "pl", "ru", "tr", "ar", "he", "hi", "ja", "ko", "zh", "zh-Hant", "th", "vi", "sv", "uk", "fa"]);
  return [...tags.filter((locale, i) => main.has(locale) || i % 5 === 0).map((locale, i) => main.has(locale) ? { locale, days: [...every.filter((_, k) => k % 5 === 0), older[1]], times: hours.filter((_, k) => k % 5 === 0) } : { locale, days: [dayOf((i * 83) % 366)], times: [hours[(i * 13) % 48]] }),
    ...special.map((locale, i) => ({ locale, days: [dayOf(i * 11), "2026-12-24"], times: ["09:05", "18:30", "00:15"] }))];
}
