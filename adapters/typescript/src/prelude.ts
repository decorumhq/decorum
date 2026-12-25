/**
 * The few operations of the core where Lean gives a different result than the obvious JavaScript operator. They are
 * written by hand and not proved. `lake exe operations` checks them against the results from Lean, with unusual arguments.
 */

/** Natural number division. It rounds down, and dividing by zero gives zero. */
export const div = (a: number, b: number): number => (b === 0 ? 0 : Math.floor(a / b));

/** Natural number remainder. With zero as the divisor, it's the number itself. */
export const mod = (a: number, b: number): number => (b === 0 ? a : a % b);

/** The product of two integers. `0 * -1` would be `-0`. */
export const times = (a: number, b: number): number => a * b + 0;

/** Lower-cases ASCII letters only, as Lean's `String.toLower` does. */
export const lower = (s: string): string => s.replace(/[A-Z]/g, (c) => c.toLowerCase());

/** Whether `hay` contains `needle`. Unlike `includes`, this is `false` for an empty needle. */
export const has = (hay: string, needle: string): boolean => needle !== "" && hay.includes(needle);

/** Splits a text at every `mark`. With an empty mark, the text isn't split. */
export const split = (text: string, mark: string): readonly string[] =>
  mark === "" ? [text] : text.split(mark);

/** Without spaces, tabs, line feeds and carriage returns at both ends. `trim` would remove many other characters as well. */
export function trim(s: string): string {
  // A regular expression for the end takes quadratic time if there are many spaces in the middle.
  let from = 0;
  let to = s.length;
  while (from < to && " \t\n\r".includes(s.charAt(from))) from += 1;
  while (from < to && " \t\n\r".includes(s.charAt(to - 1))) to -= 1;
  return s.slice(from, to);
}

/** The code points of a text, each as a text of its own. */
export const chars = (s: string): readonly string[] => Array.from(s);

/** The number of the first code point, or 0 for an empty text. */
export const codeOf = (s: string): number => s.codePointAt(0) ?? 0;

/** The code point with this number. If there's none, as for halves of surrogate pairs, it's U+0000. */
export const charOf = (n: number): string =>
  String.fromCodePoint(n > 0x10ffff || (n >= 0xd800 && n <= 0xdfff) ? 0 : n);

/** Whether a text has code points that JavaScript counts as two characters. */
const hasPairs = (s: string): boolean => /[\ud800-\udfff]/.test(s);

/** How many code points a text has. */
export const textLength = (s: string): number => {
  if (!hasPairs(s)) return s.length;
  let n = 0;
  for (const _ of s) n += 1;
  return n;
};

/** Where the code point number `n` starts, or the length of the text if it has fewer. */
function placeOf(n: number, s: string): number {
  if (!hasPairs(s.slice(0, n))) return Math.min(n, s.length);
  let at = 0;
  for (let i = 0; i < n && at < s.length; i += 1) at += s.codePointAt(at)! > 0xffff ? 2 : 1;
  return at;
}

/** The first `n` code points. */
export const textTake = (n: number, s: string): string => s.slice(0, placeOf(n, s));

/** What comes after the first `n` code points. */
export const textDrop = (n: number, s: string): string => s.slice(placeOf(n, s));

/** Cuts a text before and after each code point that is in `marks`. */
export function textPieces(s: string, marks: string): readonly string[] {
  const out: string[] = [];
  let from = 0;
  let at = 0;
  for (const c of s) {
    if (marks.includes(c)) {
      if (from < at) out.push(s.slice(from, at));
      out.push(c);
      from = at + c.length;
    }
    at += c.length;
  }
  if (from < at) out.push(s.slice(from));
  return out;
}

/** Cuts a JSON text into texts with their quotes, the marks `{}[]:,`, and whatever is between them. */
export function textTokens(json: string): readonly string[] {
  // A regular expression would run out of memory if a text has millions of backslashes.
  const out: string[] = [];
  const size = json.length;
  const quoted = 34;
  const backslash = 92;
  const isMark = (c: number): boolean => c === 44 || c === 58 || c === 91 || c === 93 || c === 123 || c === 125;
  for (let from = 0, at = 0; from < size; from = at) {
    let c = json.charCodeAt(at);
    at += 1;
    if (c === quoted) {
      // It ends behind the next quote, or in front of a control character.
      while (at < size && (c = json.charCodeAt(at)) !== quoted && c >= 32) at += c === backslash && json.charCodeAt(at + 1) >= 32 ? 2 : 1;
      if (at < size && c === quoted) at += 1;
    } else if (!isMark(c)) {
      while (at < size && (c = json.charCodeAt(at)) !== quoted && !isMark(c)) at += 1;
    }
    out.push(json.slice(from, at));
  }
  return out;
}

/** The text as a JSON string with its quotes. */
export const textQuote = (s: string): string => JSON.stringify(s);

/** The number of the character at a place of an ASCII text, or 0 behind the end. */
export const textByte = (table: string, i: number): number => (i < table.length ? table.charCodeAt(i) : 0);

/** The texts in the order of their code points. JavaScript's own order has an emoji in front of U+FFFD. */
export function textSorted(texts: readonly string[]): readonly string[] {
  const rank = (unit: number): number => (unit < 0xd800 ? unit : unit < 0xe000 ? unit + 0x2000 : unit - 0x800);
  return texts.toSorted((a, b) => {
    const size = Math.min(a.length, b.length);
    let at = 0;
    while (at < size && a.charCodeAt(at) === b.charCodeAt(at)) at += 1;
    return at === size ? a.length - b.length : rank(a.charCodeAt(at)) - rank(b.charCodeAt(at));
  });
}

export const mapSome = <A, B>(a: A | null, f: (a: A) => B | null): B | null =>
  a === null ? null : f(a);

export const toList = <A>(a: A | null): readonly A[] => (a === null ? [] : [a]);

export function findSome<A, B>(as: readonly A[], f: (a: A) => B | null): B | null {
  for (const a of as) {
    const b = f(a);
    if (b !== null) return b;
  }
  return null;
}

/** The items at the same places of two lists, up to the end of the shorter one. */
export function zip<A, B>(as: readonly A[], bs: readonly B[]): readonly (readonly [A, B])[] {
  return as.slice(0, bs.length).map((a, i) => [a, bs[i]!]);
}

export function filterMap<A, B>(as: readonly A[], f: (a: A) => B | null): readonly B[] {
  const out: B[] = [];
  for (const a of as) {
    const b = f(a);
    if (b !== null) out.push(b);
  }
  return out;
}

/** The items before the first one that fails the test. */
export function takeWhile<A>(as: readonly A[], f: (a: A) => boolean): readonly A[] {
  const end = as.findIndex((a) => !f(a));
  return end < 0 ? as : as.slice(0, end);
}

/** Structural equality on core values: plain JSON data without `undefined`. */
export function same(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== "object" || typeof b !== "object" || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const ka = Object.keys(a);
  const kb = Object.keys(b);
  return (
    ka.length === kb.length &&
    ka.every(
      (k) =>
        Object.hasOwn(b, k) &&
        same((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]),
    )
  );
}

/** Whether an item is equal to `value`, by structure. */
export const includes = <A>(as: readonly A[], value: A): boolean => as.some((a) => same(a, value));

/** Marks a branch that Lean has proved cannot be reached. */
export function unreachable(): never {
  throw new Error("decorum: unreachable branch reached; a value did not match its type");
}

/** A record where the fields with a default can be left out. */
export type Init<T, K extends keyof T> = Omit<T, K> & { readonly [P in K]?: T[P] | undefined };

export function withDefaults<T, K extends keyof T>(defaults: Pick<T, K>, init: Init<T, K>): T {
  const given = Object.entries(init).filter(([, value]) => value !== undefined);
  return { ...defaults, ...Object.fromEntries(given) } as T;
}
