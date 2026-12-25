// Generated from core/ by `lake exe render`. Don't edit it.

/*
 * # JSON
 *
 * Agents, notes from the model, and values of the application are JSON. It's read and written here, so that every language gets the same
 * values and the same messages for mistakes.
 *
 * Objects keep the order of the author. Numbers keep all their digits. A name that occurs twice in an object is kept twice, and
 * `Json.get` finds the last one, as in JavaScript. What can't be read is an error, and nothing is left out.
 */

import { charOf, chars, codeOf, filterMap, has, mapSome, split, takeWhile, textDrop, textLength, textPieces, textQuote, textSorted, textTake, textTokens, trim, withDefaults } from "../../prelude.ts";
import type { Init } from "../../prelude.ts";
import { textGrowingAdd, textGrowingText } from "../text/growing.ts";
import type { TextGrowing } from "../text/growing.ts";
import { textCodes } from "../text/tables.ts";
import { digitsOf, isDigit, onlyDigits, largest, numeralText, numeralRead, numeralFixed } from "../data/numeral.ts";

/** A JSON value. */
export type Json =
  | { readonly kind: "null" }
  | { readonly kind: "bool"; readonly value: boolean }
  /** The number as JavaScript writes it. See `Numeral`. */
  | { readonly kind: "num"; readonly text: string }
  | { readonly kind: "str"; readonly text: string }
  | { readonly kind: "list"; readonly items: readonly Json[] }
  | { readonly kind: "obj"; readonly fields: readonly (readonly [string, Json])[] };

/** The JSON text, without spaces, as `JSON.stringify` writes it. */
export function jsonText(json: Json): string {
  switch (json.kind) {
    case "null": return "null";
    case "bool": {
      const value = json.value;
      return value ? "true" : "false";
    }
    case "num": {
      const text = json.text;
      return text;
    }
    case "str": {
      const text = json.text;
      return textQuote(text);
    }
    case "list": {
      const items = json.items;
      return `[${items.map((item) => jsonText(item)).join(",")}]`;
    }
    case "obj": {
      const fields = json.fields;
      return `{${fields.map((field) => `${textQuote(field[0])}:${jsonText(field[1])}`).join(",")}}`;
    }
  }
}

/** A JSON text that is the same for every order of the fields, for hashes and to compare values. */
export function jsonSorted(json: Json): string {
  switch (json.kind) {
    case "list": {
      const items = json.items;
      return `[${items.map((item) => jsonSorted(item)).join(",")}]`;
    }
    case "obj": {
      const fields = json.fields;
      return `{${textSorted(fields.map((field) => `${textQuote(field[0])}:${jsonSorted(field[1])}`)).join(
        ","
      )}}`;
    }
    default: return jsonText(json);
  }
}

/** Whether two values are the same. The order of the fields makes no difference. */
export function jsonSame(a: Json, b: Json): boolean {
  return jsonSorted(a) === jsonSorted(b);
}

/** The fields of an object, or none for anything else. */
export function jsonFields(json: Json): readonly (readonly [string, Json])[] {
  if (json.kind === "obj") {
    const fields = json.fields;
    return fields;
  }
  return [];
}

/** The field with this name. If there are several, it's the last one. */
export function jsonGet(json: Json, name: string): Json | null {
  return mapSome(
    jsonFields(json).toReversed().find((field) => field[0] === name) ?? null,
    (field): Json => field[1]
  );
}

/** The items of a list, or none for anything else. */
export function jsonItems(json: Json): readonly Json[] {
  if (json.kind === "list") {
    const items = json.items;
    return items;
  }
  return [];
}

/** Whether it's a list. */
export function jsonIsList(json: Json): boolean {
  return json.kind === "list";
}

/** Whether it's an object. */
export function jsonIsObject(json: Json): boolean {
  return json.kind === "obj";
}

/** The text, or `null` for anything else. */
export function jsonAsText(json: Json): string | null {
  if (json.kind === "str") {
    const text = json.text;
    return text;
  }
  return null;
}

/** `true` or `false`, or `null` for anything else. */
export function jsonAsBool(json: Json): boolean | null {
  if (json.kind === "bool") {
    const value = json.value;
    return value;
  }
  return null;
}

/** A number in ten-thousandths, rounded, or `null` if it isn't a number or too large to be compared exactly. */
export function jsonFixed(json: Json): number | null {
  if (json.kind === "num") {
    const text = json.text;
    return mapSome(numeralRead(text), numeralFixed);
  }
  return null;
}

/** A whole number, or `null` for anything else. */
export function jsonAsInt(json: Json): number | null {
  if (json.kind === "num") {
    const text = json.text;
    const digits: string = textTake(1, text) === "-" ? textDrop(1, text) : text;
    if (onlyDigits(digits) && textLength(digits) <= 16 && digitsOf(digits) <= largest)
      return digits === text ? digitsOf(digits) : 0 - digitsOf(digits);
    return null;
  }
  return null;
}

/** A number from a JSON text the way it's kept in `num`. The adapters read some JSON by themselves, and use this for the numbers there. */
export function jsonNumber(written: string): string {
  return mapSome(numeralRead(written), numeralText) ?? written;
}

/** A whole number as JSON. */
export function jsonOfInt(value: number): Json {
  return { kind: "num", text: String(value) };
}

/** A name that occurs twice in the same object, here or further inside. */
export function jsonTwice(json: Json): string | null {
  switch (json.kind) {
    case "list": {
      const items = json.items;
      return filterMap(items, (item) => jsonTwice(item))[0] ?? null;
    }
    case "obj": {
      const fields = json.fields;
      const names = textSorted(fields.map((field) => field[0]));
      const found = names.reduce<readonly [string | null, string | null]>(
        (x, name): readonly [string | null, string | null] => {
          const before = x[0];
          const found2 = x[1];
          return [name, before === name ? name : found2];
        },
        [null, null]
      );
      return found[1] ?? (filterMap(fields, (field) => jsonTwice(field[1]))[0] ?? null);
    }
    default: return null;
  }
}

/** What was read, or why the text isn't JSON. */
export type JsonReading =
  | { readonly kind: "value"; readonly json: Json }
  | { readonly kind: "wrong"; readonly why: string };

/** How deep lists and objects can be inside each other. The stack of some languages is small. */
const jsonDeepest: number = 100;

/** How many code points a text can have. */
const jsonLongest: number = 10000000;

/** What has to come next. */
export type JsonExpects =
  | "value"
  | "valueOrEnd"
  | "name"
  | "nameOrEnd"
  | "colon"
  | "commaOrEnd"
  /** Behind the end only spaces can come. */
  | "nothing";

/**
 * A list or an object that is still open. The items of a list have an empty name. They're collected in blocks, like the pieces of a
 * `TextGrowing`.
 */
export interface JsonFrame {
  readonly isList: boolean;
  readonly full: readonly (readonly (readonly (readonly [string, Json])[])[])[];
  readonly blocks: readonly (readonly (readonly [string, Json])[])[];
  readonly recent: readonly (readonly [string, Json])[];
  /** The name of the field that comes next. */
  readonly name: string;
}

/** Builds JsonFrame, with the defaults of the core for the fields that are left out. */
export function makeJsonFrame(init: Init<JsonFrame, "full" | "blocks" | "recent" | "name">): JsonFrame {
  return withDefaults<JsonFrame, "full" | "blocks" | "recent" | "name">({
    full: [],
    blocks: [],
    recent: [],
    name: ""
  }, init);
}

export function jsonFrameAdd(f: JsonFrame, json: Json): JsonFrame {
  if (f.recent.length < 64) return { ...f, recent: [...f.recent, [f.name, json]] };
  if (f.blocks.length < 64) return { ...f, blocks: [...f.blocks, f.recent], recent: [[f.name, json]] };
  return { ...f, full: [...f.full, f.blocks], blocks: [f.recent], recent: [[f.name, json]] };
}

export function jsonFrameFields(f: JsonFrame): readonly (readonly [string, Json])[] {
  return [
    ...[
      ...f.full.flatMap((blocks): readonly (readonly (readonly [string, Json])[])[] => blocks),
      ...f.blocks
    ].flatMap((block): readonly (readonly [string, Json])[] => block),
    ...f.recent
  ];
}

/** A JSON text that is read token by token. */
export interface JsonReader {
  readonly expects: JsonExpects;
  /** The lists and objects around this place, the innermost first. */
  readonly frames: readonly JsonFrame[];
  readonly result: Json;
  /** The first mistake. */
  readonly wrong: string;
}

/** Builds JsonReader, with the defaults of the core for the fields that are left out. */
export function makeJsonReader(
  init: Init<JsonReader, "expects" | "frames" | "result" | "wrong">
): JsonReader {
  return withDefaults<JsonReader, "expects" | "frames" | "result" | "wrong">({
    expects: "value",
    frames: [],
    result: { kind: "null" },
    wrong: ""
  }, init);
}

function jsonReaderStop(r: JsonReader, why: string): JsonReader {
  return { ...r, wrong: why };
}

/** Takes a value that is complete. */
function jsonReaderTake(r: JsonReader, json: Json): JsonReader {
  if (r.frames.length === 0) return { ...r, expects: "nothing", result: json };
  const frame = r.frames[0]!;
  const outer = r.frames.slice(1);
  return { ...r, expects: "commaOrEnd", frames: [jsonFrameAdd(frame, json), ...outer] };
}

/** Whether a value can come next. */
function jsonReaderWants(r: JsonReader): boolean {
  return r.expects === "value" || r.expects === "valueOrEnd";
}

/** Opens a list or an object. */
function jsonReaderEnter(r: JsonReader, isList: boolean): JsonReader {
  if (jsonDeepest <= r.frames.length)
    return jsonReaderStop(r, `it has more than ${jsonDeepest} lists and objects inside each other`);
  return {
    ...r,
    expects: isList ? "valueOrEnd" : "nameOrEnd",
    frames: [{ isList, full: [], blocks: [], recent: [], name: "" }, ...r.frames]
  };
}

/** The value that a word stands for. */
function jsonWord(text: string): Json | null {
  if (text === "true") return { kind: "bool", value: true };
  return text === "false"
    ? { kind: "bool", value: false }
    : text === "null"
      ? { kind: "null" }
      : mapSome(numeralRead(text), (n): Json => ({ kind: "num", text: numeralText(n) }));
}

/** A token in an error message, with its first 40 code points. */
function jsonShown(token: string): string {
  return textQuote(textTake(40, token));
}

function jsonMisplaced(token: string): string {
  return `there's a ${jsonShown(token)} where it can't be`;
}

/** The number that four hexadecimal digits stand for, or `null`. */
function jsonHex(digits: string): number | null {
  if (textLength(digits) !== 4) return null;
  return textCodes(digits).reduce<number | null>(
    (n, c) => mapSome(
      n,
      (n2) => isDigit(c)
        ? n2 * 16 + Math.max(0, c - 48)
        : 65 <= c && c <= 70
          ? n2 * 16 + Math.max(0, c - 55)
          : 97 <= c && c <= 102 ? n2 * 16 + Math.max(0, c - 87) : null
    ),
    0
  );
}

/** A text with backslashes that is read piece by piece. */
export interface JsonSpelled {
  readonly text: TextGrowing;
  /** Whether the last piece was a backslash that belongs to the next one. */
  readonly open_: boolean;
  /** The first half of a character that is written as two, such as `\ud83d\ude00`. 0 if there's none. */
  readonly half: number;
  readonly wrong: string;
}

/** Builds JsonSpelled, with the defaults of the core for the fields that are left out. */
export function makeJsonSpelled(init: Init<JsonSpelled, "text" | "open_" | "half" | "wrong">): JsonSpelled {
  return withDefaults<JsonSpelled, "text" | "open_" | "half" | "wrong">({
    text: { full: [], blocks: [], recent: [] },
    open_: false,
    half: 0,
    wrong: ""
  }, init);
}

/** Adds what a piece stands for. Half a character on its own becomes U+FFFD. */
function jsonSpelledWrite(s: JsonSpelled, piece: string): JsonSpelled {
  return { ...s, text: textGrowingAdd(s.text, s.half === 0 ? piece : `�${piece}`), open_: false, half: 0 };
}

/** Reads the piece behind a backslash. Only its start belongs to the backslash. */
function jsonSpelledEscape(s: JsonSpelled, piece: string): JsonSpelled {
  const simple: (a0: string) => JsonSpelled = (c): JsonSpelled => jsonSpelledWrite(
    s,
    `${c}${textDrop(1, piece)}`
  );
  const c = textTake(1, piece);
  if (c === "\"") return simple("\"");
  if (c === "\\") return simple("\\");
  if (c === "/") return simple("/");
  if (c === "n") return simple("\n");
  if (c === "r") return simple(charOf(13));
  if (c === "t") return simple(charOf(9));
  if (c === "b") return simple(charOf(8));
  if (c === "f") return simple(charOf(12));
  if (c === "u") {
    const rest = textDrop(5, piece);
    const n = jsonHex(textTake(4, textDrop(1, piece)));
    if (n === null) return { ...s, wrong: "a \\u in a text needs four hexadecimal digits behind it" };
    if (55296 <= n && n < 56320) {
      const s2: JsonSpelled = s.half === 0 ? s : jsonSpelledWrite(s, "");
      return rest === "" ? { ...s2, open_: false, half: n } : jsonSpelledWrite(s2, `�${rest}`);
    }
    if (56320 <= n && n < 57344) {
      if (s.half === 0) return jsonSpelledWrite(s, `�${rest}`);
      return jsonSpelledWrite(
        { ...s, half: 0 },
        `${charOf(65536 + Math.max(0, s.half - 55296) * 1024 + Math.max(0, n - 56320))}${rest}`
      );
    }
    return jsonSpelledWrite(s, `${charOf(n)}${rest}`);
  }
  return { ...s, wrong: `a text has a backslash before ${jsonShown(c)}, which has no meaning` };
}

/** Reads the next piece. */
function jsonSpelledNext(s: JsonSpelled, piece: string): JsonSpelled {
  return !(s.wrong === "")
    ? s
    : s.open_
      ? jsonSpelledEscape(s, piece)
      : piece === "\\" ? { ...s, open_: true } : jsonSpelledWrite(s, piece);
}

/** What a token that starts with a quote stands for, and what's wrong with it. One of them is empty. */
function jsonSpelled(token: string): readonly [string, string] {
  const size = textLength(token);
  const inner = textTake(Math.max(0, size - 2), textDrop(1, token));
  const open_ = "a text doesn't end, or it has a line break or another control character in it. Write that like \\n";
  if (size < 2 || textDrop(Math.max(0, size - 1), token) !== "\"") return ["", open_];
  if (!has(inner, "\\")) return [inner, ""];
  const s = textPieces(inner, "\\").reduce<JsonSpelled>(
    jsonSpelledNext,
    { text: { full: [], blocks: [], recent: [] }, open_: false, half: 0, wrong: "" }
  );
  if (!(s.wrong === "")) return ["", s.wrong];
  return s.open_ ? ["", open_] : [textGrowingText((s.half === 0 ? s : jsonSpelledWrite(s, "")).text), ""];
}

/** Takes a text that is complete, which can be the name of a field. */
function jsonReaderSpell(r: JsonReader, text: string): JsonReader {
  if (jsonReaderWants(r)) return jsonReaderTake(r, { kind: "str", text });
  if (r.frames.length > 0) {
    const frame = r.frames[0]!;
    const outer = r.frames.slice(1);
    return r.expects === "name" || r.expects === "nameOrEnd"
      ? { ...r, expects: "colon", frames: [{ ...frame, name: text }, ...outer] }
      : jsonReaderStop(r, "there's a text where it can't be");
  }
  return jsonReaderStop(r, "there's a text where it can't be");
}

/** The end of the innermost list or object. `before` is what else could have come. */
function jsonReaderLeave(r: JsonReader, isList: boolean, before: JsonExpects, token: string): JsonReader {
  if (r.frames.length > 0) {
    const frame = r.frames[0]!;
    const outer = r.frames.slice(1);
    if (frame.isList === isList && (r.expects === before || r.expects === "commaOrEnd"))
      return jsonReaderTake(
        { ...r, frames: outer },
        isList
          ? { kind: "list", items: jsonFrameFields(frame).map((field): Json => field[1]) }
          : { kind: "obj", fields: jsonFrameFields(frame) }
      );
    return jsonReaderStop(r, jsonMisplaced(token));
  }
  return jsonReaderStop(r, jsonMisplaced(token));
}

/** Takes a value that `token` stands for, if one can come here. */
function jsonReaderValue(r: JsonReader, json: Json, token: string): JsonReader {
  return jsonReaderWants(r) ? jsonReaderTake(r, json) : jsonReaderStop(r, jsonMisplaced(token));
}

/** Reads the next token. */
function jsonReaderNext(r: JsonReader, token: string): JsonReader {
  if (!(r.wrong === "")) return r;
  if (token === ":")
    return r.expects === "colon" ? { ...r, expects: "value" } : jsonReaderStop(r, jsonMisplaced(token));
  if (token === ",")
    return r.expects === "commaOrEnd"
      ? { ...r, expects: mapSome(r.frames[0] ?? null, (f) => f.isList) ?? false ? "value" : "name" }
      : jsonReaderStop(r, jsonMisplaced(token));
  if (token === "{")
    return jsonReaderWants(r) ? jsonReaderEnter(r, false) : jsonReaderStop(r, jsonMisplaced(token));
  if (token === "}") return jsonReaderLeave(r, false, "nameOrEnd", token);
  if (token === "[")
    return jsonReaderWants(r) ? jsonReaderEnter(r, true) : jsonReaderStop(r, jsonMisplaced(token));
  if (token === "]") return jsonReaderLeave(r, true, "valueOrEnd", token);
  if (textTake(1, token) === "\"") {
    const value = jsonSpelled(token);
    const text = value[0];
    const wrong = value[1];
    return wrong === "" ? jsonReaderSpell(r, text) : jsonReaderStop(r, wrong);
  }
  const json = jsonWord(token);
  if (json !== null) return jsonReaderValue(r, json, token);
  const trimmed = trim(token);
  if (trimmed === "") return r;
  const json2 = jsonWord(trimmed);
  if (json2 !== null) return jsonReaderValue(r, json2, trimmed);
  const first = codeOf(trimmed);
  return jsonReaderStop(
    r,
    `${jsonShown(trimmed)}${isDigit(first) || first === 45
      ? " isn't written like a number in JSON, or it's too large or too small"
      : " isn't a value. Texts and names need double quotes"}`
  );
}

/** Where the first mistake is, for a text that has one: `line 3, character 14`. */
function jsonPlace(text: string): string {
  const value = textTokens(text).reduce<readonly [JsonReader, readonly [number, string]]>(
    (x, token): readonly [JsonReader, readonly [number, string]] => {
      const r = x[0];
      const before = x[1][0];
      const last = x[1][1];
      return r.wrong === ""
        ? [jsonReaderNext(r, token), [before + textLength(last), token]]
        : [r, [before, last]];
    },
    [{ expects: "value", frames: [], result: { kind: "null" }, wrong: "" }, [0, ""]]
  );
  const before = value[1][0];
  const bad = value[1][1];
  const spaces = takeWhile(chars(bad), (c) => trim(c) === "").length;
  const lines = split(textTake(before + spaces, text), "\n");
  return `line ${lines.length}, character ${textLength((lines.at(-1) ?? null) ?? "") + 1}`;
}

/** Reads a JSON text. */
export function jsonRead(text: string): JsonReading {
  if (jsonLongest < textLength(text))
    return { kind: "wrong", why: `it has more than ${jsonLongest} characters` };
  const r = textTokens(text).reduce<JsonReader>(
    jsonReaderNext,
    { expects: "value", frames: [], result: { kind: "null" }, wrong: "" }
  );
  if (!(r.wrong === "")) return { kind: "wrong", why: `${r.wrong} (${jsonPlace(text)})` };
  return r.expects === "nothing"
    ? { kind: "value", json: r.result }
    : { kind: "wrong", why: "it ends too early" };
}
