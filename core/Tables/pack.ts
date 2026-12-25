/** Ways to write data as text that every language can look things up in quickly. The Lean side is `core/Decorum/Text/Tables.lean`. */

/** One digit to the base of 91, as a character from `#` to `~` without the backslash, which would have to be escaped. */
const digit = (n: number): string => String.fromCharCode(n < 57 ? n + 35 : n + 36);

export function number(n: number, digits: number): string {
  if (n < 0 || n >= 91 ** digits) throw new Error(`${n} doesn't fit into ${digits} digits`);
  return Array.from({ length: digits }, (_, i) => digit(Math.floor(n / 91 ** (digits - 1 - i)) % 91)).join("");
}

/** Code points above this have no properties, apart from the invisible ones that start at `invisible`. */
export const top = 0x40000;
export const invisible = 0xe0000;
const block = 64;

/** A class for each code point. Many blocks of 64 are equal, so each is stored once, and `blocks` has their numbers. */
export function classes(rowOf: (code: number) => readonly number[]): { blocks: string; kinds: string; rows: string } {
  const rows = new Map<string, number>();
  const known = new Map<string, number>();
  let blocks = "";
  const codes = [...Array(top).keys(), ...Array.from({ length: 0x1000 }, (_, i) => invisible + i)];
  for (let from = 0; from < codes.length; from += block) {
    const text = codes.slice(from, from + block).map((code) => {
      const row = rowOf(code).map((n) => number(n, 1)).join("");
      if (!rows.has(row)) rows.set(row, rows.size);
      return number(rows.get(row)!, 1);
    }).join("");
    if (!known.has(text)) known.set(text, known.size);
    blocks += number(known.get(text)!, 2);
  }
  return { blocks, kinds: [...known.keys()].join(""), rows: [...rows.keys()].join("") };
}

/** What code points are mapped to. An entry has the first code point, how many follow it, a rule and a number:
 *
 * - `0`: all of them are mapped to this number,
 * - `1`: to this number and the ones that follow it,
 * - `2`: the same, but only every other one is mapped,
 * - `3` and up: to one or more code points each, `rule - 2` of them. The number is their place in `parts`. */
export function mapping(all: ReadonlyMap<number, readonly number[]>, constant = false): { entries: string; parts: string } {
  type Run = { first: number; last: number; rule: number; to: number[] };
  const runs: Run[] = [];
  for (const [code, to] of [...all].sort(([a], [b]) => a - b)) {
    const run = runs.at(-1);
    const [value] = to as [number];
    if (run && to.length === 1 && constant && run.last === code - 1 && run.to[0] === value) run.last = code;
    else if (run?.rule === 1 && !constant && to.length === 1 && run.last === code - 1 && value === run.to[0]! + code - run.first) run.last = code;
    else if (run && !constant && to.length === 1 && run.to.length === 1 && run.last === code - 2 && (run.rule === 2 || run.first === run.last) && value === run.to[0]! + code - run.first) {
      Object.assign(run, { last: code, rule: 2 });
    } else runs.push({ first: code, last: code, rule: constant ? 0 : to.length === 1 ? 1 : to.length + 2, to: [...to] });
  }
  // Short runs next to each other take less space as one list.
  const merged: Run[] = [];
  const listed = (run: Run): Run => run.rule !== 1 ? run : { ...run, rule: 3, to: Array.from({ length: run.last - run.first + 1 }, (_, i) => run.to[0]! + i) };
  for (const run of runs) {
    const before = merged.at(-1);
    const [a, b] = [before && listed(before), listed(run)];
    const short = (x: Run): boolean => x.rule > 2 || x.last - x.first < 3;
    if (before && !constant && before.last === run.first - 1 && short(before) && short(run) && a!.rule > 2 && a!.rule === b.rule && run.last - a!.first < 8000) {
      merged[merged.length - 1] = { ...a!, last: run.last, to: [...a!.to, ...b.to] };
    } else merged.push(run);
  }
  let parts = "";
  const entries = merged.map(({ first, last, rule, to }) => {
    let place = to[0]!;
    if (rule > 2) {
      const text = to.map((code) => number(code, 3)).join("");
      place = parts.indexOf(text);
      while (place > 0 && place % 3 > 0) place = parts.indexOf(text, place + 1);
      if (place === -1) [place, parts] = [parts.length, parts + text];
    }
    return number(first, 3) + number(last - first, 2) + number(rule, 1) + number(place, 3);
  }).join("");
  return { entries, parts };
}
