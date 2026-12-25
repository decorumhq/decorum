// Generated from core/ by `lake exe render`. Don't edit it.

/*
 * # One function for each basic operation
 *
 * They're printed for every language like the core itself, next to its tests. `lake exe operations` calls each of them with all
 * combinations of unusual arguments, and every language has to give the same results. A function that's added here is
 * tested everywhere without another line.
 *
 * The second half is about how the code is written rather than about one operation: patterns, names, and variables that get their
 * value later.
 */

import { list, option, text } from "../../src/place.ts";
import type { Place } from "../../src/place.ts";
import { charOf, chars, codeOf, div, filterMap, findSome, has, includes, lower, mapSome, mod, same, split, takeWhile, textByte, textDrop, textLength, textPieces, textQuote, textSorted, textTake, textTokens, times, toList, trim, unreachable, withDefaults, zip } from "../../src/prelude.ts";
import type { Init } from "../../src/prelude.ts";
import { jsonText, readJson, writeJson } from "../../src/core/index.ts";
import type { Json, Trust, Test, Need } from "../../src/core/index.ts";

export function operationsNot(a: boolean): boolean {
  return !a;
}

export function operationsAnd(a: boolean, b: boolean): boolean {
  return a && b;
}

export function operationsOr(a: boolean, b: boolean): boolean {
  return a || b;
}

export function operationsEq(a: number, b: number): boolean {
  return a === b;
}

export function operationsEqInt(a: number, b: number): boolean {
  return a === b;
}

export function operationsEqText(a: string, b: string): boolean {
  return a === b;
}

export function operationsEqEnum(a: Trust, b: Trust): boolean {
  return a === b;
}

export function operationsEqOption(a: string | null, b: string | null): boolean {
  return a === b;
}

export function operationsEqList(a: readonly string[], b: readonly string[]): boolean {
  return same(a, b);
}

export function operationsEqPair(
  a: readonly [string, number | null],
  b: readonly [string, number | null]
): boolean {
  return same(a, b);
}

export function operationsEqUnion(a: Test, b: Test): boolean {
  return same(a, b);
}

export function operationsEqStructure(a: Need, b: Need): boolean {
  return same(a, b);
}

export function operationsNe(a: number, b: number): boolean {
  return a !== b;
}

export function operationsNeText(a: string, b: string): boolean {
  return a !== b;
}

export function operationsNeOption(a: Need | null, b: Need | null): boolean {
  return !same(a, b);
}

export function operationsNeList(a: readonly (number | null)[], b: readonly (number | null)[]): boolean {
  return !same(a, b);
}

export function operationsLt(a: number, b: number): boolean {
  return a < b;
}

export function operationsLtInt(a: number, b: number): boolean {
  return a < b;
}

export function operationsLe(a: number, b: number): boolean {
  return a <= b;
}

export function operationsLeInt(a: number, b: number): boolean {
  return a <= b;
}

export function operationsAdd(a: number, b: number): number {
  return a + b;
}

export function operationsAddInt(a: number, b: number): number {
  return a + b;
}

export function operationsMul(a: number, b: number): number {
  return a * b;
}

export function operationsMulInt(a: number, b: number): number {
  return times(a, b);
}

export function operationsMin(a: number, b: number): number {
  return Math.min(a, b);
}

export function operationsMinInt(a: number, b: number): number {
  return Math.min(a, b);
}

export function operationsMax(a: number, b: number): number {
  return Math.max(a, b);
}

export function operationsMaxInt(a: number, b: number): number {
  return Math.max(a, b);
}

export function operationsSub(a: number, b: number): number {
  return Math.max(0, a - b);
}

export function operationsDiv(a: number, b: number): number {
  return div(a, b);
}

export function operationsMod(a: number, b: number): number {
  return mod(a, b);
}

export function operationsIntSub(a: number, b: number): number {
  return a - b;
}

export function operationsIntNeg(a: number): number {
  return 0 - a;
}

export function operationsNatToInt(a: number, b: number): number {
  return a - b;
}

export const operationsLargest: number = 9007199254740991;

export function operationsStrAppend(a: string, b: string): string {
  return `${a}-${b}`;
}

export function operationsStrIsEmpty(a: string): boolean {
  return a === "";
}

export function operationsStrJoin(parts: readonly string[], mark: string): string {
  return parts.join(mark);
}

export function operationsStrSplit(text: string, mark: string): readonly string[] {
  return split(text, mark);
}

export function operationsStrContains(text: string, part: string): boolean {
  return has(text, part);
}

export function operationsStrLower(text: string): string {
  return lower(text);
}

export function operationsStrTrim(text: string): string {
  return trim(text);
}

export function operationsStrChars(text: string): readonly string[] {
  return chars(text);
}

export function operationsStrCode(text: string): number {
  return codeOf(text);
}

export function operationsStrOfCode(n: number): string {
  return charOf(n);
}

/** The numbers of all characters that a text can start with, there and back. */
export function operationsStrCodes(text: string): string {
  return chars(text).map((c) => charOf(codeOf(c))).join("");
}

export function operationsStrLength(text: string): number {
  return textLength(text);
}

/** What's in front of a place and behind it. For most texts, the last number is too large. */
export function operationsStrParts(text: string): readonly (readonly [string, string])[] {
  return [0, 1, 2, 3, 4, 5, 9007199254740991].map(
    (n): readonly [string, string] => [textTake(n, text), textDrop(n, text)]
  );
}

export function operationsStrPieces(text: string, marks: string): readonly string[] {
  return textPieces(text, marks);
}

export function operationsStrTokens(json: string): readonly string[] {
  return textTokens(json);
}

export function operationsStrQuote(text: string): string {
  return textQuote(text);
}

/** Only for ASCII, like the operation itself. */
export function operationsStrByte(table: string, i: number): number {
  return chars(table).every((c) => codeOf(c) < 128) ? textByte(table, i) : 0;
}

export function operationsStrSorted(texts: readonly string[]): readonly string[] {
  return textSorted(texts);
}

export function operationsStrOfNat(n: number): string {
  return String(n);
}

export function operationsStrOfInt(n: number): string {
  return String(n);
}

/** The characters that some language would treat in a special way. */
export const operationsStrange: string = "\"'\\/\n\r\t$&${x}#{x}{x}%s`<&>?? é日本😀 ";

export function operationsListAppend(a: readonly number[], b: readonly number[]): readonly number[] {
  return [...a, ...b];
}

/** With single items and more than two lists. */
export function operationsListAppends(
  a: readonly number[],
  b: readonly number[],
  n: number
): readonly number[] {
  return [n, ...a, n, n, ...b];
}

export function operationsListIsEmpty(l: readonly number[]): boolean {
  return l.length === 0;
}

export function operationsListLength(l: readonly string[]): number {
  return l.length;
}

export function operationsListMap(l: readonly string[]): readonly number[] {
  return l.map((s) => textLength(s));
}

export function operationsListFilter(l: readonly number[], n: number): readonly number[] {
  return l.filter((x) => x < n);
}

export function operationsListFilterMap(l: readonly (number | null)[]): readonly number[] {
  return filterMap(l, (x) => x);
}

export function operationsListFlatMap(l: readonly (readonly number[])[]): readonly number[] {
  return l.flatMap((x) => [...x, 0]);
}

export function operationsListAny(l: readonly number[], n: number): boolean {
  return l.some((x) => n < x);
}

export function operationsListAll(l: readonly number[], n: number): boolean {
  return l.every((x) => n < x);
}

export function operationsListFind(l: readonly number[], n: number): number | null {
  return l.find((x) => n < x) ?? null;
}

export function operationsListFindSome(l: readonly (number | null)[], n: number): number | null {
  return findSome(l, (x) => mapSome(x, (y) => n < y ? y : null));
}

export function operationsListTakeWhile(l: readonly number[], n: number): readonly number[] {
  return takeWhile(l, (x) => x < n);
}

export function operationsListContains(l: readonly number[], n: number): boolean {
  return l.includes(n);
}

export function operationsListContainsText(l: readonly string[], text: string): boolean {
  return l.includes(text);
}

export function operationsListContainsStructure(l: readonly Need[], need: Need): boolean {
  return includes(l, need);
}

export function operationsListContainsOption(l: readonly (number | null)[], n: number | null): boolean {
  return l.includes(n);
}

/** The order matters in this one. */
export function operationsListFoldl(l: readonly string[]): string {
  return l.reduce<string>((all, s) => `(${all}${s})`, "");
}

export function operationsListReverse(l: readonly number[]): readonly number[] {
  return l.toReversed();
}

export function operationsListHead(l: readonly number[]): number | null {
  return l[0] ?? null;
}

export function operationsListLast(l: readonly number[]): number | null {
  return l.at(-1) ?? null;
}

export function operationsListTake(l: readonly number[], n: number): readonly number[] {
  return l.slice(0, n);
}

export function operationsListDrop(l: readonly number[], n: number): readonly number[] {
  return l.slice(n);
}

export function operationsListZip(
  a: readonly number[],
  b: readonly string[]
): readonly (readonly [number, string])[] {
  return zip(a, b);
}

/** In some languages, a part of a list is a place in the whole one. */
export function operationsEqPart(l: readonly number[], n: number): boolean {
  return same(l.slice(0, n), l);
}

export function operationsOptIsSome(a: number | null): boolean {
  return a !== null;
}

export function operationsOptIsNone(a: string | null): boolean {
  return a === null;
}

export function operationsOptGetD(a: number | null, n: number): number {
  return a ?? n;
}

export function operationsOptMap(a: number | null): boolean | null {
  return mapSome(a, (n) => n === 0);
}

export function operationsOptBind(a: number | null): string | null {
  return mapSome(a, (n) => n === 0 ? null : String(n));
}

export function operationsOptOr(a: number | null, b: number | null): number | null {
  return a ?? b;
}

export function operationsOptToList(a: string | null): readonly string[] {
  return toList(a);
}

export function operationsFst(a: readonly [string, number]): string {
  return a[0];
}

export function operationsSnd(a: readonly [string, number]): number {
  return a[1];
}

/** A type that contains itself. `null`, `Tree` and `list` are names that some languages use for something else. */
export type OperationsTree =
  | { readonly kind: "none" }
  | { readonly kind: "Tree"; readonly left: OperationsTree; readonly right: OperationsTree }
  | { readonly kind: "list"; readonly items: readonly OperationsTree[] }
  | { readonly kind: "named"; readonly type: string; readonly self: OperationsTree | null };

export function operationsWeight(deep: number, t: OperationsTree): number {
  if (deep === 0) return 0;
  if (t.kind === "none") return 1;
  if (deep > 0 && t.kind === "Tree") {
    const deep2 = deep - 1;
    const { left, right } = t;
    return operationsWeight(deep2, left) + operationsWeight(deep2, right);
  }
  if (deep > 0 && t.kind === "list") {
    const deep2 = deep - 1;
    const items = t.items;
    return items.reduce<number>((n, t2) => n + operationsWeight(deep2, t2), 1);
  }
  if (deep > 0 && t.kind === "named") {
    const deep2 = deep - 1;
    const self = t.self;
    return mapSome(self, (t2) => operationsWeight(deep2, t2)) ?? 2;
  }
  return unreachable();
}

export function operationsSameTree(a: OperationsTree, b: OperationsTree): boolean {
  return same(a, b);
}

/** A structure that contains itself, with a function as an argument of another one. */
export interface OperationsBranch {
  readonly text: string;
  readonly twigs: readonly OperationsBranch[];
  readonly best: OperationsBranch | null;
}

/** Builds OperationsBranch, with the defaults of the core for the fields that are left out. */
export function makeOperationsBranch(
  init: Init<OperationsBranch, "text" | "twigs" | "best">
): OperationsBranch {
  return withDefaults<OperationsBranch, "text" | "twigs" | "best">({
    text: "leaf",
    twigs: [],
    best: null
  }, init);
}

export function operationsVisit(
  deep: number,
  f: (a0: string) => boolean,
  b: OperationsBranch
): readonly string[] {
  if (deep === 0) return [];
  const deep2 = deep - 1;
  return [
    ...f(b.text) ? [b.text] : [],
    ...b.twigs.flatMap((b2) => operationsVisit(deep2, f, b2)),
    ...mapSome(b.best, (b2) => operationsVisit(deep2, f, b2)) ?? []
  ];
}

export function operationsVisits(b: OperationsBranch, text: string): readonly string[] {
  return operationsVisit(5, (t) => t !== text, b);
}

export function operationsSameBranch(a: OperationsBranch, b: OperationsBranch): boolean {
  return same(a, b);
}

/** Values that are JSON themselves, for example the answer of a function. */
export interface OperationsAnswered {
  readonly data: Json;
  readonly more: readonly Json[];
  readonly last: Json | null;
}

/** Builds OperationsAnswered, with the defaults of the core for the fields that are left out. */
export function makeOperationsAnswered(init: Init<OperationsAnswered, "more" | "last">): OperationsAnswered {
  return withDefaults<OperationsAnswered, "more" | "last">({
    more: [{ kind: "obj", fields: [["a", { kind: "num", text: "1" }]] }],
    last: null
  }, init);
}

export function operationsDataOf(a: OperationsAnswered): readonly string[] {
  return [a.data, ...a.more, ...toList(a.last)].map((json) => jsonText(json));
}

/** The first pattern that fits decides, also inside of lists and options. */
export function operationsPlaces(l: readonly (number | null)[]): string {
  if (l.length === 0) return "empty";
  if (l.length > 0 && l[0]! === null && l.slice(1).length === 0) return "one none";
  if (l.length > 0 && l[0]! === null && l.slice(1).length > 0 && l.slice(1)[0]! !== null &&
      l.slice(1)[0]! === 0)
    return "none and zero";
  if (l.length > 0 && l[0]! !== null && l[0]! > 0) {
    const n = l[0]! - 1;
    const rest = l.slice(1);
    return `${n} before ${rest.length}`;
  }
  if (l.length > 0 && l[0]! === null) {
    const rest = l.slice(1);
    return `none before ${rest.length}`;
  }
  if (l.length > 0 && l[0]! !== null && l[0]! === 0) return "zero";
  return unreachable();
}

export function operationsBoth(a: Test | null, b: readonly [Trust, readonly string[]]): string {
  if (a !== null && a.kind === "is" && b[0] === "heard" && b[1].length > 0 && b[1].slice(1).length === 0) {
    const data = a.data;
    const text = b[1][0]!;
    return `${data}${text}`;
  }
  if (a !== null && a.kind === "atMost" && b[1].length > 0) {
    const limit = a.limit;
    return String(limit);
  }
  if (a === null && b[0] === "verified") return "none";
  if (a !== null && a.kind === "holds") {
    const trust = b[0];
    const texts = b[1];
    return trust === "assumed" ? "assumed" : texts.join("");
  }
  const texts = b[1];
  return String(texts.length);
}

/** `chosen` and `size` are assigned in branches, and have the type of a union and of an option. */
export function operationsLater(a: Test | null, n: number): readonly [Test | null, number] {
  let chosen: Test | null;
  if (a !== null && a.kind === "atMost") {
    const limit = a.limit;
    chosen = limit < 0 ? { kind: "is", data: String(limit) } : { kind: "known" };
  } else if (a !== null) {
    const t = a;
    chosen = t;
  } else if (a === null) {
    chosen = n === 0 ? null : { kind: "atLeast", limit: n };
  } else {
    return unreachable();
  }
  let size: number;
  if (chosen !== null && chosen.kind === "is") {
    const data = chosen.data;
    size = textLength(data);
  } else if (chosen !== null && chosen.kind === "isNot") {
    size = n;
  } else if (chosen !== null) {
    size = 1;
  } else if (chosen === null) {
    size = 0;
  } else {
    return unreachable();
  }
  return [chosen, size];
}

/** Changes some fields and keeps the others, inside of an expression. */
export function operationsUpdates(needs: readonly Need[], fact: string): readonly Need[] {
  return needs.map(
    (n): Need => n.fact === fact
      ? { ...n, trust: "verified", test: { kind: "is", data: fact } }
      : { ...n, fact }
  );
}

/** Matches inside of an argument, of a condition and of a function. */
export function operationsNested(l: readonly (number | null)[], text: string): readonly string[] {
  let value: boolean;
  if (l.length > 0 && l[0]! !== null) {
    const n = l[0]!;
    value = n === 0;
  } else {
    value = text === "";
  }
  if (value && l.length < 5)
    return l.map((x2) => {
      if (x2 !== null) {
        const n = x2;
        const double = n + n;
        return double === 0 ? text : `${mod(n, 10)}${text}`;
      }
      return "none";
    });
  let value2: string;
  if (l.length === 0) {
    value2 = "empty";
  } else {
    const rest = l.slice(1);
    value2 = String(rest.length);
  }
  return [`${text}${value2}`];
}

/** Names that are words of some language, or that its library uses. */
export function operationsWords(
  type: string,
  self: number,
  end_: number | null,
  list: readonly number[]
): string {
  const string = `${type}${self}`;
  const range = mod(end_ ?? self, 100);
  const len = list.length;
  const func: (a0: number) => number = (it) => mod(it, 100) + range;
  const match_ = list.map(func).reduce<number>((default_, case_) => default_ + case_, len);
  return `${string}${match_}`;
}

export function operationsRounds(n: number): number {
  return mod(n, 100000);
}

/** Each new value needs the old one of the other. */
function operationsLoopsTurns(n: number, a: number, b: number): readonly number[] {
  while (true) {
    if (n === 0) return [a, b];
    const n2 = n - 1;
    n = n2;
    const nextA = b;
    b = mod(a + b, 1000);
    a = nextA;
  }
}

function operationsLoopsSwaps(n: number, a: Need, b: Need): readonly Need[] {
  while (true) {
    if (n === 0) return [a, b];
    const n2 = n - 1;
    n = n2;
    const nextA = b;
    b = a;
    a = nextA;
  }
}

/** The call is the last half of a condition. */
function operationsLoopsRising(ns: readonly number[], least: number): boolean {
  while (true) {
    if (ns.length === 0) return true;
    const x2 = ns[0]!;
    const rest = ns.slice(1);
    if (least <= x2) {
      ns = rest;
      least = x2 + 1;
      continue;
    }
    return false;
  }
}

function operationsLoopsReaches(n: number, x2: number): boolean {
  while (true) {
    if (n === 0) return false;
    const n2 = n - 1;
    if (n2 === x2) return true;
    n = n2;
  }
}

/** Functions inside the loop use what changes, and `need` stays the same, but ends up in the result. */
function operationsLoopsCollect(
  need: Need,
  n: number,
  nextL: readonly number[],
  found: readonly Need[]
): readonly Need[] {
  while (true) {
    const l = nextL;
    if (n === 0) return l.length === 0 ? [need] : found;
    const n2 = n - 1;
    const next: readonly number[] = l.some((x) => x === n2)
      ? l.map((x) => x + mod(n2, 3) + l.length)
      : [mod(n2, 5), ...l.slice(0, 3)];
    n = n2;
    nextL = next;
    found = found.length < l.length ? [...found, need] : found.filter((x) => !same(x, need) || l.includes(4));
  }
}

/** The new value is a part of the old one. */
function operationsLoopsDown(n: number, t: OperationsTree): OperationsTree {
  while (true) {
    if (n > 0 && t.kind === "Tree") {
      const n2 = n - 1;
      const left = t.left;
      n = n2;
      t = left;
      continue;
    }
    if (n > 0 && t.kind === "named" && t.self !== null) {
      const n2 = n - 1;
      const t2 = t.self;
      n = n2;
      t = t2;
      continue;
    }
    if (n > 0 && t.kind === "list" && t.items.length > 0) {
      const n2 = n - 1;
      const t2 = t.items[0]!;
      if (mod(n2, 2) === 0) {
        n = n2;
        t = t2;
        continue;
      }
      return t2;
    }
    return t;
  }
}

/** A text of `2 ^ n` copies. */
function operationsLoopsCopies(n: number, text: string): string {
  while (true) {
    if (n === 0) return text;
    const n2 = n - 1;
    n = n2;
    text = `${text}${text}`;
  }
}

/** The sum of the characters at every place of an ASCII text. */
function operationsLoopsSum(table: string, n: number, total: number): number {
  while (true) {
    if (n === 0) return total;
    const n2 = n - 1;
    n = n2;
    total = mod(total + textByte(table, n2), 1000003);
  }
}

/** A list of what's left to do, with a function that stays the same. */
function operationsLoopsSearch(
  f: (a0: string) => boolean,
  n: number,
  branchs: readonly OperationsBranch[],
  found: readonly string[]
): readonly string[] {
  while (true) {
    if (n === 0) return found;
    if (branchs.length === 0) return found;
    if (n > 0 && branchs.length > 0) {
      const n2 = n - 1;
      const b = branchs[0]!;
      const rest = branchs.slice(1);
      n = n2;
      branchs = [...b.twigs, ...rest];
      found = f(b.text) ? [...found, b.text] : found;
      continue;
    }
    return unreachable();
  }
}

/** The texts, and everything that they lead to, one level after the other. `seen` is new in each round, and a function uses it. */
function operationsLoopsBelow(
  links: readonly OperationsBranch[],
  n: number,
  seen: readonly string[],
  texts: readonly string[]
): readonly string[] {
  while (true) {
    if (n === 0) return seen;
    const n2 = n - 1;
    if (texts.length === 0) return seen;
    const seen2: readonly string[] = [...seen, ...texts];
    const next = texts.flatMap(
      (text) => links.filter((b) => b.text === text).flatMap((b) => b.twigs.map((b2) => b2.text))
    );
    n = n2;
    seen = seen2;
    texts = next.filter((text) => !seen2.includes(text));
  }
}

export function operationsFibonacci(n: number): readonly number[] {
  return operationsLoopsTurns(operationsRounds(n), 0, 1);
}

export function operationsSwap(n: number, a: Need, b: Need): readonly Need[] {
  return operationsLoopsSwaps(operationsRounds(n), a, b);
}

export function operationsIsRising(l: readonly number[], n: number): boolean {
  return operationsLoopsRising(l, n);
}

export function operationsCountsTo(n: number, x: number): boolean {
  return operationsLoopsReaches(operationsRounds(n), operationsRounds(x));
}

export function operationsCollected(need: Need, n: number, l: readonly number[]): readonly Need[] {
  return operationsLoopsCollect(need, mod(n, 1000), l, []);
}

export function operationsLeftmost(n: number, t: OperationsTree): OperationsTree {
  return operationsLoopsDown(n, t);
}

export function operationsTexts(b: OperationsBranch, text: string): readonly string[] {
  return operationsLoopsSearch((t) => t !== text, 100, [b], []);
}

/** About a million code points. An operation that looks at a text from its start for each of them would need hours here. */
export function operationsStrLong(emoji: boolean): readonly number[] {
  const text = operationsLoopsCopies(17, emoji ? "a😀\\\",[" : "ab\n\"c\\\",");
  const half = div(textLength(text), 2);
  const ascii = operationsLoopsCopies(17, "ab{\\\"}, ");
  return [
    textLength(text),
    textLength(textTake(half, text)),
    codeOf(textDrop(half + 1, text)),
    textPieces(text, ",[").length,
    textTokens(text).length,
    textTokens(`"${operationsLoopsCopies(19, "\\\\")}`).length,
    textLength(textQuote(text)),
    textSorted(textPieces(text, ",[")).length,
    operationsLoopsSum(ascii, textLength(ascii), 0)
  ];
}

export function operationsLeadsTo(text: string, other: string): readonly string[] {
  const links: readonly OperationsBranch[] = [
    {
      text,
      twigs: [{ text: "one", twigs: [], best: null }, { text: "two", twigs: [], best: null }],
      best: null
    },
    { text: "one", twigs: [{ text: other, twigs: [], best: null }], best: null },
    {
      text: other,
      twigs: [
        { text: "two", twigs: [], best: null },
        { text, twigs: [], best: null },
        { text: "three", twigs: [], best: null }
      ],
      best: null
    },
    {
      text: "three",
      twigs: [{ text: "one", twigs: [], best: null }, { text: "end", twigs: [], best: null }],
      best: null
    }
  ];
  return operationsLoopsBelow(links, 1000, [], [text]);
}

export function readOperationsTree(at: Place): OperationsTree {
  const kind = at.field("kind", (at) => at.oneOf("none", "Tree", "list", "named"));
  switch (kind) {
    case "none": {
      at.only("kind");
      return { kind };
    }
    case "Tree": {
      at.only("kind", "left", "right");
      return {
        kind,
        left: at.field("left", readOperationsTree),
        right: at.field("right", readOperationsTree)
      };
    }
    case "list": {
      at.only("kind", "items");
      return { kind, items: at.field("items", list(readOperationsTree)) };
    }
    case "named": {
      at.only("kind", "type", "self");
      return { kind, type: at.field("type", text), self: at.field("self", option(readOperationsTree)) };
    }
  }
}

export function readOperationsBranch(at: Place): OperationsBranch {
  at.only("text", "twigs", "best");
  return makeOperationsBranch({
    text: at.maybe("text", text),
    twigs: at.maybe("twigs", list(readOperationsBranch)),
    best: at.maybe("best", option(readOperationsBranch))
  });
}

export function readOperationsAnswered(at: Place): OperationsAnswered {
  at.only("data", "more", "last");
  return makeOperationsAnswered({
    data: at.field("data", readJson),
    more: at.maybe("more", list(readJson)),
    last: at.maybe("last", option(readJson))
  });
}

export function writeOperationsAnswered(value: OperationsAnswered): unknown {
  return {
    ...value,
    data: writeJson(value.data),
    more: value.more.map((x) => writeJson(x)),
    last: mapSome(value.last, (x) => writeJson(x))
  };
}
