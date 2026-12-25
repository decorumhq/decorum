/** JSON: reading, writing and comparing. */
import type { Cases } from "./base.ts";

export function jsonCases(c: Cases): void {
  const word = (): string => c.one(["a", "b", "name", "é", "", "a b", "😀", "\n", "\"", "\\", "\u2028", "\u0001", "x:y,z", "[", "\u007f", "10", "ﬁ"]);
  const numeral = (): string => c.one([
    () => String(c.random(1000)), () => String(-c.random(1000)), () => `${c.random(1000)}.${c.random(100000)}`, () => `${c.random(100)}e${c.random(30) - 15}`, () => `${c.random(100)}.${c.random(1000)}E+${c.random(20)}`, () => "0", () => "-0", () => "1.0",
    () => `${1 + c.random(9)}${c.some(c.random(14), () => c.random(10)).join("")}`, () => `0.${"0".repeat(c.random(9))}${1 + c.random(99)}`, () => `-1.${c.random(9)}00`,
  ])();
  const space = (): string => (c.random(6) > 0 ? "" : c.one([" ", "\n", "\t", "\r\n", "  "]));
  const written = (text: string): string => `"${[...text].map((letter) => (c.random(8) === 0 ? [...Array(letter.length).keys()].map((i) => `\\u${letter.charCodeAt(i).toString(16).padStart(4, "0")}`).join("") : JSON.stringify(letter).slice(1, -1))).join("")}"`;
  const json = (depth: number): string => space() + c.one([
    () => numeral(), () => written(word()), () => written(c.strange(6)), () => c.one(["true", "false", "null"]),
    ...(depth === 0 ? [] : [
      () => `[${c.some(c.random(4), () => json(depth - 1)).join(",")}${space()}]`,
      () => `{${c.some(c.random(4), (i) => `${space()}${written(`${word()}${"xyzw"[i]}`)}${space()}:${json(depth - 1)}`).join(",")}${space()}}`,
      () => `[${c.some(c.random(4), () => json(depth - 1)).join(",")}${space()}]`,
    ]),
  ])() + space();
  const inOrder = (value: unknown): unknown => (Array.isArray(value) ? value.map(inOrder) : value instanceof Object ? Object.fromEntries(Object.entries(value).map(([k, v]) => [k, inOrder(v)] as const).sort(([a], [b]) => (a < b ? -1 : 1))) : value);
  const parsed = (text: string): { readonly value: unknown } | undefined => {
    try {
      return { value: JSON.parse(text) };
    } catch {
      return undefined;
    }
  };
  /** Whether JavaScript reads a number as infinite or as zero, although it isn't. */
  const extreme = (text: string): boolean =>
    [...text.matchAll(/\d[\d.]*[eE][-+]?\d+/g)].some(([n]) => /[1-9].*[eE]/.test(n) && [0, Infinity].includes(Number(n)));
  /** Without halves of surrogate pairs, because a text can't have them in most languages. */
  const wellFormed = (value: unknown): unknown => JSON.parse(JSON.stringify(value).replaceAll(/\\\\|\\ud[89a-f][0-9a-f]{2}/g, (x) => (x === "\\\\" ? x : "\ufffd")));
  const token = /"(?:[^"\\]|\\.)*"|[^"{}[\]:,]+|[{}[\]:,]/g;
  /** Whether a number is written the way JavaScript writes it. It only keeps about 15 digits, and fewer of the smallest numbers. */
  const asWritten = (x: string): boolean =>
    !/^[-\d]/.test(x) || x === String(Number(x)) || Math.abs(Number(x)) < 2.3e-308 || x.replace(/e.*/, "").replaceAll(/[-.]|^-?0\.0*|0+$/g, "").length > 15;
  /** Whether both texts say what JavaScript has read, and the second one has its fields in order. */
  const readCase = (text: string): void => {
    const old = parsed(text);
    const value = old && wellFormed(old.value);
    c.check(["read", text], old && JSON.stringify(value), (now: string | [string, string]) => {
      if (old === undefined || typeof now === "string") return old === undefined && typeof now === "string" && now.length > 0;
      // The library had to read the text again, so what counts is what comes out then. Names like "10" would move to the front.
      return now[0].match(token)!.every(asWritten) && JSON.stringify(JSON.parse(now[0])) === JSON.stringify(value) && JSON.stringify(inOrder(JSON.parse(now[1]))) === JSON.stringify(inOrder(value));
    }, (now) => (typeof now === "string" && (extreme(text) || text.split(/[[{]/).length > 101) ? "json-limits" : undefined));
  };
  const values = c.some(6000, () => json(3));
  for (const text of values) {
    readCase(text);
    // The same text with a mistake.
    const letters = [...text];
    letters.splice(c.random(letters.length + 1), c.random(3), ...c.some(c.random(3), () => c.one([..."{}[]:,\"\\ue0 1-+.truefalsnl\n"])));
    readCase(letters.join(""));
  }
  for (const text of ["", " ", "nul", "[1,]", "{\"a\":1,}", "[1 2]", "01", "1.", ".5", "+1", "1e", "--1", "\"\\x\"", "\"\\u12g4\"", "\"\n\"", "\"a", "[", "]", "{\"a\"}", "{a:1}", "'a'", "[1]]", "NaN", "\u00a01", "\ufeff1",
    "\"\\ud83d\\ude00\"", "\"\\ud83d\"", "\"\\ude00\\ud83d\"", "\"\\ud83dx\"", "\"\\ud83d\\ud83d\\ude00\"", "\"\\/\\b\\f\"", "1e21", "1e20", "123456789012345680000", "1e-6", "1e-7", "0.000001", "-0", "-0.0", "0e5", "1E400",
    "1e0005", "1e-0005", "0e999", "-0.0e-999", "0.0001e310", "12345e-310", "1e-400", "1e99999", "0.0e1000016", "0e-99999999999999999999", "1e99999999999999999999", "1e308", "1e-307",
    "1.7976931348623157e308", "17976931348623157e292", "1.7976931348623159e308", "-1.8e308", "9e308", "5e-324", "4.9E-324", "-0.0003e-320", "2e-324", "1e-324",
    "[".repeat(100) + "]".repeat(100), "[".repeat(101) + "]".repeat(101), "{\"a\":".repeat(100) + "1" + "}".repeat(100), "[{\"a\":".repeat(51) + "1" + "}]".repeat(51),
    "{\"a\":1,\"b\":2,\"a\":3}", "{\"10\":1,\"a\":2,\"9\":3}"]) readCase(text);

  // The message says where the mistake is.
  for (const [text, message] of [
    ["{\n  \"a\": nul\n}", "\"nul\" isn't a value. Texts and names need double quotes (line 2, character 8)"],
    ["{\n  \"a\": [\"é😀\",],\r\n}", "there's a \"]\" where it can't be (line 2, character 14)"],
    ["[1]]", "there's a \"]\" where it can't be (line 1, character 4)"],
    ["{\"a\": 1", "it ends too early"],
  ] as const) c.add(["read", text], message);

  /** Objects and lists that differ in one place, or only in the order of the fields. */
  const other = (value: unknown): unknown => {
    if (Array.isArray(value)) return c.random(4) === 0 ? value.toReversed() : value.map(other);
    if (value instanceof Object) return Object.fromEntries(Object.entries(value).toReversed().map(([k, v]) => [k, other(v)] as const).filter(() => c.random(12) > 0));
    return c.random(12) === 0 ? c.one(["A ", "a", 1, "1", true, "true", null, 0]) : typeof value === "string" && c.random(6) === 0 ? ` ${value.toUpperCase()}\n` : value;
  };
  for (const text of values) {
    const value = wellFormed(JSON.parse(text));
    const changed = other(value);
    const order = (x: unknown): string => JSON.stringify(inOrder(x));
    c.add(["same", value, changed], order(value) === order(changed));
    c.add(["fits", value, changed], c.frozen.claims.matches(value, changed), () => {
      const folded = (x: unknown): unknown => JSON.parse(JSON.stringify(x).replaceAll(/[Σσς]/g, "s"));
      return c.frozen.claims.matches(folded(value), folded(changed)) !== c.frozen.claims.matches(value, changed) ? "greek-sigma" : undefined;
    });
  }
  for (const [number, expected] of [["1250.5", 12505000], ["-3", -30000], ["0.00005", 1], ["0.00004", 0], ["-0.00005", 0], ["-0.00006", -1], ["900000000000", 9000000000000000], ["9e11", 9000000000000000], ["1e300", null], ["1.005", 10050]] as const) {
    c.add(["fixed", JSON.parse(number)], expected);
  }
}
