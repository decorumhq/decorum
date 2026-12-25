// Generated from core/ by `lake exe render`. Don't edit it.

/*
 * # Numbers as text
 *
 * Values of the application can have decimals, but every language writes and rounds its floating point numbers differently. So here a number is
 * the text of its digits. It's always written the way JavaScript writes numbers, but no digit is lost.
 */

import { chars, mapSome, takeWhile, textDrop, textLength, textPieces, textSorted, textTake, withDefaults } from "../../prelude.ts";
import type { Init } from "../../prelude.ts";
import { textCodes } from "../text/tables.ts";

/** The number that these digits stand for. */
export function digitsOf(text: string): number {
  return textCodes(text).reduce<number>((n, c) => n * 10 + Math.max(0, c - 48), 0);
}

/** Whether a code point is one of the digits from 0 to 9. */
export function isDigit(c: number): boolean {
  return 48 <= c && c <= 57;
}

/** Whether a text has only the digits from 0 to 9, and at least one. */
export function onlyDigits(text: string): boolean {
  return !(text === "") && textCodes(text).every(isDigit);
}

/** The largest whole number that all languages can hold exactly: 2^53 - 1. */
export const largest: number = 9007199254740991;

/** `±0.digits × 10^(up - down)`. */
export interface Numeral {
  readonly negative: boolean;
  /** Without zeros at either end. It's empty for zero. */
  readonly digits: string;
  readonly up: number;
  readonly down: number;
}

/** Builds Numeral, with the defaults of the core for the fields that are left out. */
export function makeNumeral(init: Init<Numeral, "negative" | "digits" | "up" | "down">): Numeral {
  return withDefaults<Numeral, "negative" | "digits" | "up" | "down">({
    negative: false,
    digits: "",
    up: 0,
    down: 0
  }, init);
}

/** How many zeros a text starts with. */
function zerosBefore(digits: readonly string[]): number {
  return takeWhile(digits, (c) => c === "0").length;
}

/** The number `whole.part × 10^(up - down)`. */
export function numeralOf(negative: boolean, whole: string, part: string, up: number, down: number): Numeral {
  const all = `${whole}${part}`;
  const digits = chars(all);
  const front = zerosBefore(digits);
  if (front === digits.length) return { negative: false, digits: "", up: 0, down: 0 };
  const back = zerosBefore(digits.toReversed());
  return {
    negative,
    digits: textTake(Math.max(0, Math.max(0, digits.length - front) - back), textDrop(front, all)),
    up: Math.max(0, up + textLength(whole) - Math.min(front, up + textLength(whole))),
    down: down + Math.max(0, front - (up + textLength(whole)))
  };
}

/** At most 22 zeros. */
export function zeros(count: number): string {
  return textTake(count, "0000000000000000000000");
}

/** The number as JavaScript writes it: `1250.5`, `0.000001`, `1e+21`. */
export function numeralText(n: Numeral): string {
  const count = textLength(n.digits);
  const first = `${textTake(1, n.digits)}${count === 1 ? "" : `.${textDrop(1, n.digits)}`}`;
  let size: string;
  if (count === 0) {
    size = "0";
  } else if (n.down < n.up) {
    const whole = Math.max(0, n.up - n.down);
    if (21 < whole) {
      size = `${first}e+${Math.max(0, whole - 1)}`;
    } else {
      size = count <= whole
        ? `${n.digits}${zeros(Math.max(0, whole - count))}`
        : `${textTake(whole, n.digits)}.${textDrop(whole, n.digits)}`;
    }
  } else {
    const gap = Math.max(0, n.down - n.up);
    size = 5 < gap ? `${first}e-${gap + 1}` : `0.${zeros(gap)}${n.digits}`;
  }
  return n.negative ? `-${size}` : size;
}

/**
 * The number after an `e`. Zeros before it don't count. Everything above 99999999 is the same, because no text has enough digits to make up
 * for it.
 */
function powerOf(digits: string): number | null {
  if (!onlyDigits(digits)) return null;
  const rest = textDrop(zerosBefore(chars(digits)), digits);
  return textLength(rest) <= 8 ? digitsOf(rest) : 99999999;
}

/** What's left of a number from its `e` on, as up and down. */
function powerIn(parts: readonly string[]): readonly [number, number] | null {
  if (parts.length === 0) return [0, 0];
  if (parts.length > 0 && parts.slice(1).length > 0 && parts.slice(1).slice(1).length === 0) {
    const digits = parts.slice(1)[0]!;
    return mapSome(powerOf(digits), (n): readonly [number, number] => [n, 0]);
  }
  if (parts.length > 0 && parts.slice(1).length > 0 && parts.slice(1)[0]! === "+" &&
      parts.slice(1).slice(1).length > 0 &&
      parts.slice(1).slice(1).slice(1).length === 0) {
    const digits = parts.slice(1).slice(1)[0]!;
    return mapSome(powerOf(digits), (n): readonly [number, number] => [n, 0]);
  }
  if (parts.length > 0 && parts.slice(1).length > 0 && parts.slice(1)[0]! === "-" &&
      parts.slice(1).slice(1).length > 0 &&
      parts.slice(1).slice(1).slice(1).length === 0) {
    const digits = parts.slice(1).slice(1)[0]!;
    return mapSome(powerOf(digits), (n): readonly [number, number] => [0, n]);
  }
  return null;
}

/**
 * Whether other languages can read the number, and not as infinite or as zero. The largest number they have starts with 0.17976931348623157 ×
 * 10^309, and the smallest one is about 0.5 × 10^-323. Some programs write these two for "no limit".
 */
function numeralIsCommon(n: Numeral): boolean {
  const ordered: (a0: string, a1: string) => boolean = (a, b) => (textSorted([a, b])[0] ?? null) === a;
  return n.up < n.down + 309 && n.down < n.up + 323 ||
      n.up === n.down + 309 && ordered(n.digits, "17976931348623157") ||
      n.down === n.up + 323 && ordered("3", n.digits);
}

/** Reads a number as JSON allows it. Returns `null` for one that isn't common. */
export function numeralRead(text: string): Numeral | null {
  const parts = textPieces(text, "-+.eE");
  const negative = (parts[0] ?? null) === "-";
  const parts2: readonly string[] = negative ? parts.slice(1) : parts;
  if (parts2.length === 0) return null;
  const whole = parts2[0]!;
  const rest = parts2.slice(1);
  if (!onlyDigits(whole) || textTake(1, whole) === "0" && textLength(whole) !== 1) return null;
  const part: string = (rest[0] ?? null) === "." ? (rest.slice(1)[0] ?? null) ?? "" : "0";
  const rest2: readonly string[] = (rest[0] ?? null) === "." ? rest.slice(2) : rest;
  if (!onlyDigits(part) || !(mapSome(rest2[0] ?? null, (e) => e === "e" || e === "E") ?? true)) return null;
  const read = mapSome(powerIn(rest2), (x): Numeral => {
    const up = x[0];
    const down = x[1];
    return numeralOf(negative, whole, part, up, down);
  });
  return read !== null && numeralIsCommon(read) ? read : null;
}

/** In ten-thousandths, rounded, or `null` if it's too large to be compared exactly. Half is rounded up, also below zero. */
export function numeralFixed(n: Numeral): number | null {
  if (n.digits === "") return 0;
  if (n.up + 4 < n.down) return 0;
  const keep = Math.max(0, n.up + 4 - n.down);
  if (16 < keep) return null;
  const kept = digitsOf(`${textTake(keep, n.digits)}${zeros(Math.max(0, keep - textLength(n.digits)))}`);
  const rest = textDrop(keep, n.digits);
  const next = digitsOf(textTake(1, rest));
  const up: boolean = n.negative && rest === "5" ? false : 5 <= next;
  const size: number = up ? kept + 1 : kept;
  return largest < size ? null : n.negative ? 0 - size : size;
}
