/**
 * Calls that the frozen library has no answer for, and rules that no other case reaches. They're only here for the recording, which every
 * language compares with Lean.
 */
import type { Cases } from "./base.ts";

export function moreCases(c: Cases): void {
  const long = 64 * 64 + 70;
  const values = [null, true, 0, -12, 1.5, "né", [], [1, [2]], {}, { b: 1, a: { c: [null] } }];
  for (const value of values) {
    c.also(["types", value]);
    c.also(["accepts", "integer", value]);
    c.also(["phrase", value, "es"]);
  }
  for (const phrase of [{ en: "One moment.", es: "Un momento." }, { de: "Moment." }, { en: 1 }, { en: "a", es: null }]) for (const language of ["en", "es", ""]) c.also(["phrase", phrase, language]);
  // An object with the same name twice can't be made in JavaScript, so these are texts.
  for (const text of [
    '{"a":1,"b":2,"a":3}', '[{"x":{"b":1,"b":2}},{"a":1,"a":1}]', '{"b":[{"c":1,"c":2}],"a":{"d":1,"d":1}}', '{"a":1,"A":2,"é":3,"\\u00e9":4}', '{"":1}', "[]", "1",
  ]) c.also(["fields", text, "a"]);
  for (const text of ["1.50", "-0", "1e3", "1E+2", "0.10e-3", "1e21", "123456789012345678901234567890", "x", ""]) c.also(["number", text]);
  for (const kind of ["text", "number", "integer", "yesNo", "date", "time", "phone", "email", { digits: 4 }, { date: "de-DE" }, { time: "fr" }, { phone: "+49" }, { yesNo: ["on", "off"] },
    { yesNo: [{ en: "on", es: "sí" }, "off"] }, { oneOf: ["bar", "garden"] }, { oneOf: [] }, { custom: "a colour" }, { digits: 0 }, { digits: "4" }, { oneOf: [1] }, { yesNo: ["on"] }, { yesNo: [{}, "off"] }, "phones", {}, null, { date: "de", time: "de" }]) {
    for (const f of ["kind", "form", "hint", "fault", "locale"]) c.also([f, kind]);
  }
  for (const tag of ["de-DE", "en", "es-MX", "fa", "xx", "de_de", "", "zh-Hant-HK", "e", "en-1", "en-Latn-US-x", "de-DE-DE", "1-2"]) for (const f of ["tag", "isKnown", "languageName"]) c.also([f, tag]);
  for (const [tag, moment] of [["de-DE", "2026-05-01T09:05"], ["en-US", "2026-05-01T00:30"], ["ar-EG", "2026-05-01T21:00"], ["xx", "2026-05-01"]]) c.also(["parts", tag, moment]);

  // The tables, and the longest JSON text. Then the borders of days, years and months, also in the Persian calendar.
  c.also(["tables"]);
  for (const n of [10_000_000, 10_000_001]) c.also(["long", n]);
  for (const day of ["0000-01-01", "0000-12-31", "0001-01-01", "1900-02-29", "2000-02-29", "2100-02-29", "2400-02-29", "2000-13-01", "2000-00-01", "2000-01-00", "2000-04-31", "9999-12-31"]) c.also(["moment", day]);
  for (const day of ["1999-12-25", "2000-02-20", "2100-02-20", "2399-02-27", "2400-02-25", "9999-12-25"]) c.also(["coming", day]);
  const borders = [2024, 2025, 2026].flatMap((year) => c.some(12, (month) => c.some(7, (day) => `${year}-${String(month + 1).padStart(2, "0")}-${day + 18}`)).flat());
  c.also(["moments", "fa", ["0621-12-31", "0622-01-01", "0622-03-21", "0622-03-22", "0622-12-31", "0623-01-01", "0623-03-21", ...borders]]);

  for (const n of [0, 1e-9, 5e-5, -5e-5, 900719925474.0991, 900719925474.0993, 1e13, 1e300]) c.also(["fixed", n]);

  // Every four neighbours that the rules about words and characters could be about, and every two behind the places in a sentence.
  const [words, characters] = ["aש1_:,.'\"\u0301ア한五十期点ก百!", "a\u200d🇩\u0600각가각👍क\u094d\u0301\u0903\u200b\r"];
  for (const a of words) for (const b of words) c.also(["neighbours", "plain", a + b, words]);
  for (const a of characters) for (const b of characters) c.also(["neighbours", "characters", a + b, characters]);
  for (const start of ["", "a", "a.", "B.", "1.", "a?", "a. ", "a.)", "a.) ", "a. -", "a. -1", "あ.", "a.\u0301"]) c.also(["neighbours", "stream", start, "a\r\u0301 Bあ1.,?)-"]);

  // Texts and objects with more parts than one block of blocks.
  for (const f of ["normal", "plain", "characters"]) c.also([f, "é ".repeat(long / 2)]);
  c.also(["stream", ["Hi. ".repeat(long / 4), "So.", " Bye"]]);
  c.also(["read", `{${'"":0,'.repeat(long)}"a":1}`]);
  c.also(["read", `${"[".repeat(100)}${"]".repeat(100)}`]);
  c.also(["read", `${"[".repeat(101)}${"]".repeat(101)}`]);
  c.also(["normal", `a${"\u0301\u0316".repeat(40)}b`]);
  c.also(["upTo", "Hi there. ".repeat(500), "hi there ".repeat(499)]);
  c.also(["fits", c.some(500, (i) => i), c.some(500, (i) => String(i))]);
  c.also(["slots", "{a} b {{c}} } {".repeat(100)]);
  // The first mistake counts, and the other rules for it are the same at every depth.
  for (const [open, close] of [["[", "]"], ['{"a":', "}"]] as const) for (const end of ["1[", "1{", '1"\\x"', '"\\x"', "1x", "[", "{", "x", "}", "]", '"\\x', "1 1"]) {
    for (const deep of [1, 99, 100]) c.also(["read", `${open.repeat(deep)}${end}${close.repeat(deep)}`]);
  }

  for (const text of [
    '"\\b\\f\\/\\n\\r\\t\\"\\\\"', '"\\ud83d"', '"\\ud83dx"', '"\\ud83d\\n"', '"\\ud83d\\ud83d\\ude00"', '"\\ude00"', '"\\ud83d\\u0041"', '"\\uABCD\\uabcd"', '"\\u12g4"', '"\\u12"', '"\\ud7ff\\ue000"', '"\\ud800\\udc00\\udbff\\udfff"', '"\\udbff"',
    '"\\udc00\\udfff"', '"\\x"', '"\\x\\n\\y"', '"a" "b"', "[1", '{"a":', "",
    " \n", "1e", "1e+", "1.7976931348623157e308", "1.7976931348623158e308", "1.8e308", "3e-324", "2e-324", "0e999", '"\ud83d\ude00\\ud83d\\ude00"', "[1,\n  x]", '{"a":1,\n "b" 2}', "\ufeff1",
  ]) c.also(["read", text]);
  for (const [expected, actual] of [[null, null], [null, ""], ["", null], [["a", null], ["a", null]], [["Anna Smith"], ["anna  smith"]], [{ a: 1 }, { a: 1, b: 2 }], ["5", 5], [5, "5.0"], [["a", null, "b"], "a,,b"], ["a,", ["a", null]]] as const) {
    c.also(["fits", expected, actual]);
  }
  for (const text of [
    "a\r\nb", "He said \"Hi.\" Then he left.", "He said (Hi.) then left.", "Mr. smith", "e.g. this", "Wait... what?", "No! no.", "3.5 or 3. 5", "a.b. c", "ש\"ח", "ש\"a", "星期五七点", "星期五点", "星期五,", "星期十五", "周五十块", "禮拜三3點", "5十", "3百5", "1万5千", "十5", "十.5", "星期五'a", "周五十点", "周五十五号",
    "禮拜三三點", "a. - b", "a. (\u0301b", "a. (b", "a. (B", "a. -\u0301 - b", "a. -\u0301 B", "a. 5 b", "a. 5 B", "a. - \n B",
  ]) {
    c.also(["plain", text]);
    c.also(["stream", [text]]);
    c.also(["stream", [...text]]);
  }
  for (const [kind, texts] of Object.entries({
    number: ["1,5", "1,250.5", "1,2,3", "1..2", "1.2.3", "1234567890123456", "123456789012345", "1e5", "-1,000", "-"], integer: ["5.5", "5.0", "7", "x", "1234567890123456", "100000000000000000"],
    date: ["Fri 2027-01-14", "Donnerstag 2027-01-14", "Do. 2027-01-14", "Xyz 2027-01-14", "2027-02-30"], phone: ["+013125550100", "312 555 0100", "030 1234567"],
  })) for (const text of texts) for (const language of ["", "de"]) c.also(["value", kind, language, text, ""]);
  for (const [home, text, quote] of [
    ["+1", "3125550100", "555 0100"], ["+1", "5550100", "555 0100"], ["+49", "030 1234567", "1234567"], ["+1", "+13125550100", "five five five"], ["+1", "+1555010012", "5550100"], ["+49", "301234567", "030 1234567"],
    ["+1", "+15550100", "555 0100"], ["+1", "+1 555 0100", "5550100"], ["+44", "+44 0 20 7946 0000", ""],
  ]) c.also(["value", { phone: home }, "", text, quote]);
  c.also(["value", { custom: "a colour" }, "", "red", ""]);
}
