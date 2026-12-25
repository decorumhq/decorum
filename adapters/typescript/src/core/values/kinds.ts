// Generated from core/ by `lake exe render`. Don't edit it.

/*
 * # Kinds: how the model writes a value
 *
 * Each kind has a hint for the model, checks what the model has written, and gives the text that is said for it.
 */

import { chars, codeOf, div, filterMap, has, lower, mapSome, split, takeWhile, textDrop, textLength, textQuote, textTake, unreachable } from "../../prelude.ts";
import { textCodes, textIsBlank, textLower, textStrip } from "../text/tables.ts";
import { textEither } from "../text/lines.ts";
import { digitsOf, isDigit, onlyDigits, numeralOf, numeralText } from "../data/numeral.ts";
import { jsonText, jsonGet, jsonAsText, jsonAsInt } from "../data/json.ts";
import type { Json } from "../data/json.ts";
import { dayExists, weekdays, dayWeekdayName, dayRead, minuteIn } from "../values/day.ts";
import { localeIsAsciiLetter, localeIsKnown, localeOf, localeDayText, localeTimeText } from "../values/locale.ts";
import type { Locale } from "../values/locale.ts";
import { phraseTextIn, phraseOfJson, phraseJson } from "../values/languages.ts";
import type { Phrase } from "../values/languages.ts";

/** The kind of value that a question accepts. */
export type Kind =
  /** Any text. This is the default. */
  | { readonly kind: "text" }
  /** A number, such as `1250.5`. */
  | { readonly kind: "number" }
  /** A whole number. */
  | { readonly kind: "integer" }
  | { readonly kind: "yesNo" }
  /** A yes or no with its own words for both, such as "it is faulty" and "it is not faulty". */
  | { readonly kind: "yesNoAs"; readonly yes: Phrase; readonly no: Phrase }
  /** A code with this many digits. The value is a text, because it can start with a zero. It's said digit by digit. */
  | { readonly kind: "digits"; readonly count: number }
  /** A calendar day, like `2027-01-14`. With a locale, it's always said the way it's done there. */
  | { readonly kind: "date"; readonly locale: string | null }
  /** A time of day in 24 hours, like `18:30`. */
  | { readonly kind: "time"; readonly locale: string | null }
  /** A phone number with its country code. `home` is the country code of most users, like `+1`, for numbers without one. */
  | { readonly kind: "phone"; readonly home: string | null }
  | { readonly kind: "email" }
  /** One of a few fixed values. */
  | { readonly kind: "oneOf"; readonly values: readonly string[] }
  /** A kind whose code runs in the application. */
  | { readonly kind: "custom"; readonly hint: string };

/** What became of something that the model wrote. */
export type Read =
  /** `data` is the value as JSON text, and `text` is said for it. */
  | { readonly kind: "value"; readonly data: string; readonly text: string }
  /** What's wrong, for the model. */
  | { readonly kind: "problem"; readonly why: string }
  /** It doesn't fit, and the model is told the hint again. */
  | { readonly kind: "unfit" }
  /** The code of the application has to read it. See `readOfAnswer`. */
  | { readonly kind: "outside" };

function quotedValue(value: string, text: string): Read {
  return { kind: "value", data: textQuote(value), text };
}

/** `text` as often as `times` says. */
function repeated(text: string, n: number): string {
  if (n === 0) return "";
  const times_ = n - 1;
  return `${text}${repeated(text, times_)}`;
}

/** Tells the model how to write the value. */
export function kindHint(kind: Kind): string {
  if (kind.kind === "text") return "";
  if (kind.kind === "number") return "a number in digits";
  if (kind.kind === "integer") return "a whole number in digits";
  if (kind.kind === "yesNo") return "true or false";
  if (kind.kind === "yesNoAs") return "true or false";
  if (kind.kind === "digits") {
    const count = kind.count;
    return `${count} digits, like ${textTake(count, repeated("1234567890", div(count, 10) + 1))}`;
  }
  if (kind.kind === "date") return "a day as YYYY-MM-DD";
  if (kind.kind === "time") return "a time as HH:MM in 24 hours";
  if (kind.kind === "phone" && kind.home === null)
    return "a phone number with its country code, like +13125550100. If the country is clear, do not ask them for the code";
  if (kind.kind === "phone" && kind.home !== null) {
    const home = kind.home;
    return `a phone number in digits, only those that they have given. Without a country code it is one of ${home}, so do not ask them for that one`;
  }
  if (kind.kind === "email") return "an email address";
  if (kind.kind === "oneOf") {
    const values = kind.values;
    return `one of: ${values.join(", ")}`;
  }
  if (kind.kind === "custom") {
    const hint = kind.hint;
    return hint;
  }
  return unreachable();
}

/** The parts of a number that is written like `-1,250.50`, or `null`. */
function numberParts(written: string): readonly [boolean, readonly [readonly string[], string]] | null {
  const negative = textTake(1, written) === "-";
  const parts = split(negative ? textDrop(1, written) : written, ".");
  if (parts.length > 0 && parts.slice(1).length === 0) {
    const whole = parts[0]!;
    return [negative, [split(whole, ","), "0"]];
  }
  if (parts.length > 0 && parts.slice(1).length > 0 && parts.slice(1).slice(1).length === 0) {
    const whole = parts[0]!;
    const part = parts.slice(1)[0]!;
    return [negative, [split(whole, ","), part]];
  }
  return null;
}

/** Whether the commas are only between thousands. */
function inThousands(groups: readonly string[]): boolean {
  if (groups.length > 0) {
    const first = groups[0]!;
    const rest = groups.slice(1);
    return rest.length === 0 || textLength(first) <= 3 && rest.every((group) => textLength(group) === 3);
  }
  return false;
}

/** Reads a number. `1,250.50` is fine, but `1,5` is refused, because the comma could mean two things. */
function readNumber(written: string): Read {
  const value = numberParts(written);
  if (value === null) return { kind: "unfit" };
  if (value !== null) {
    const negative = value[0];
    const groups = value[1][0];
    const part = value[1][1];
    if (!groups.every((group) => onlyDigits(group)) || !onlyDigits(part)) return { kind: "unfit" };
    if (!inThousands(groups))
      return groups.length === 2 && !has(written, ".")
        ? {
          kind: "problem",
          why: "the comma could mean two things, so write a point before decimals and nothing between thousands"
        }
        : { kind: "unfit" };
    const n = numeralOf(negative, groups.join(""), part, 0, 0);
    return 15 < Math.max(textLength(n.digits), n.up)
      ? { kind: "problem", why: "it has more than 15 digits, which is too many for a number" }
      : { kind: "value", data: numeralText(n), text: numeralText(n) };
  }
  return unreachable();
}

/** Reads a whole number. */
function readInteger(written: string): Read {
  const other = readNumber(written);
  if (other.kind === "value") {
    const { data, text } = other;
    return has(data, ".") || has(data, "e")
      ? { kind: "problem", why: "it has to be a whole number, without decimals" }
      : { kind: "value", data, text };
  }
  return other;
}

/** Without the spaces and those characters that are only there to make it easier to read. */
function withoutMarks(written: string, marks: string): string {
  return chars(written).filter((c) => !(has(marks, c) || textIsBlank(codeOf(c)))).join("");
}

/** Reads exactly `count` digits, such as those of a PIN. */
function readDigits(count: number, written: string): Read {
  const value = withoutMarks(written, "-");
  if (!onlyDigits(value)) return { kind: "unfit" };
  return textLength(value) !== count
    ? { kind: "problem", why: `it has ${textLength(value)} digits, not ${count}` }
    : quotedValue(value, chars(value).join(" "));
}

/** Reads `true` or `false`. `yes` and `no` are what's said for them. */
function readYesNo(yes: string, no: string, written: string): Read {
  const word = lower(written);
  return word === "true"
    ? { kind: "value", data: "true", text: yes }
    : word === "false" ? { kind: "value", data: "false", text: no } : { kind: "unfit" };
}

/** Reads one of `values`. Capital and small letters are the same here. */
function readOneOf(values: readonly string[], written: string): Read {
  const value = values.find((value2) => textLower(textStrip(value2)) === textLower(written)) ?? null;
  if (value !== null) return quotedValue(value, value);
  return { kind: "unfit" };
}

/** Reads `2027-01-14`, `Thu 2027-01-14` or `Thursday, 2027-01-14`. */
function readDate(l: Locale, written: string): Read {
  const size = textLength(written);
  const name = textTake(Math.max(0, size - 10), written);
  const value = textDrop(Math.max(0, size - 10), written);
  const named = lower(name);
  const letters = takeWhile(chars(named), (c) => localeIsAsciiLetter(codeOf(c))).join("");
  const day = dayRead(value);
  if (day === null) return { kind: "unfit" };
  if (!(name === "" ||
  3 <= textLength(letters) && [" ", ". ", ", ", "., "].includes(textDrop(textLength(letters), named))))
    return { kind: "unfit" };
  if (!dayExists(day)) return { kind: "problem", why: `there is no ${value} in the calendar` };
  const right = dayWeekdayName(day);
  const weekday: string | null = name === ""
    ? right
    : weekdays.find((w) => textTake(textLength(letters), lower(w)) === letters) ?? null;
  if (weekday === null) return { kind: "unfit" };
  return weekday === right
    ? quotedValue(value, localeDayText(l, day))
    : { kind: "problem", why: `${value} is a ${right}, not a ${weekday}` };
}

/** Reads a time of day such as `19:00` or `7:30`. */
function readTime(l: Locale, written: string): Read {
  const value: string = textTake(1, textDrop(1, written)) === ":" ? `0${written}` : written;
  const minute = minuteIn(value);
  if (minute === null) return { kind: "unfit" };
  return quotedValue(
    value,
    chars(localeTimeText(l, minute)).map((c) => textIsBlank(codeOf(c)) ? " " : c).join("")
  );
}

/** The digits without the first one that is only dialed within the country. In Italy, it's a part of the number. */
function withoutTrunk(home: string, digits: string): string {
  const first = textTake(1, digits);
  if (home === "+1") return first === "1" && textLength(digits) === 11 ? textDrop(1, digits) : digits;
  return home !== "+39" && first === "0" ? textDrop(1, digits) : digits;
}

/** `home` is a country code like `+1`, or empty. `quote` has the words of the user that the number was taken from. */
function readPhone(home: string, written: string, quote: string): Read {
  const bare = withoutMarks(written, "().-");
  const given: string = textTake(2, bare) === "00" ? `+${textDrop(2, bare)}` : bare;
  const value: string = home === "" || !onlyDigits(given) ? given : `${home}${withoutTrunk(home, given)}`;
  const size = textLength(value);
  const said = withoutTrunk(home, chars(quote).filter((c) => isDigit(codeOf(c))).join(""));
  const ends = textLength(said) <= size && textDrop(Math.max(0, size - textLength(said)), value) === said;
  const added: number = 7 <= textLength(said) && ends
    ? Math.max(0, Math.max(0, size - 1) - textLength(said))
    : 0;
  const isNumber = textTake(1, value) === "+" && onlyDigits(textDrop(1, value));
  if ((home === "" ? 3 : Math.max(0, textLength(home) - 1)) < added)
    return {
      kind: "problem",
      why: `they have only said ${said}, so ask them for the rest, like the area code. Add no digit that they have not said`
    };
  if (!isNumber) return { kind: "unfit" };
  if (textTake(2, value) === "+1" && size !== 12)
    return {
      kind: "problem",
      why: `it has ${Math.max(0, size - 2)} digits, not 10${size === 9
        ? ". The area code is missing, so ask them for it"
        : ""}`
    };
  if (size < 9 || 16 < size)
    return {
      kind: "problem",
      why: `it has ${Math.max(0, size - 1)} digits, and with its country code a phone number has 8 to 15`
    };
  if (textTake(2, value) === "+0") return { kind: "unfit" };
  const national = textDrop(2, value);
  return quotedValue(
    value,
    textTake(2, value) === "+1"
      ? `${textTake(3, national)}-${textTake(3, textDrop(3, national))}-${textDrop(6, national)}`
      : value
  );
}

/** One `@` with something in front, and at least two parts with points between them behind it. */
function readEmail(written: string): Read {
  const value = split(written, "@");
  if (value.length > 0 && value.slice(1).length > 0 && value.slice(1).slice(1).length === 0) {
    const name = value[0]!;
    const host = value.slice(1)[0]!;
    const parts = split(host, ".");
    if (textLength(written) <= 254 && !(name === "") && !textCodes(written).some((c) => textIsBlank(c)) &&
        1 < parts.length &&
        parts.every((part) => !(part === "")))
      return quotedValue(written, written);
    return { kind: "unfit" };
  }
  return { kind: "unfit" };
}

/**
 * Turns what the model wrote into a value and the text for it. `language` is the one that the user speaks, or empty if the agent has none. `quote` has the user's
 * words that the model took the value from, as `textPlain` gives them.
 */
export function kindRead(kind: Kind, language: string, written: string, quote: string): Read {
  const value = textStrip(written);
  const locale: (a0: string | null) => Locale = (own): Locale => localeOf(
    own ?? (language === "" ? "en-US" : language)
  );
  switch (kind.kind) {
    case "text": return value === "" ? { kind: "unfit" } : quotedValue(value, value);
    case "number": return readNumber(value);
    case "integer": return readInteger(value);
    case "yesNo": return readYesNo("yes", "no", value);
    case "yesNoAs": {
      const { yes, no } = kind;
      return readYesNo(phraseTextIn(yes, language), phraseTextIn(no, language), value);
    }
    case "digits": {
      const count = kind.count;
      return readDigits(count, value);
    }
    case "date": {
      const own = kind.locale;
      return readDate(locale(own), value);
    }
    case "time": {
      const own = kind.locale;
      return readTime(locale(own), value);
    }
    case "phone": {
      const home = kind.home;
      return readPhone(home ?? "", value, quote);
    }
    case "email": return readEmail(value);
    case "oneOf": {
      const values = kind.values;
      return readOneOf(values, value);
    }
    case "custom": return { kind: "outside" };
  }
}

/** What the code of a custom kind has answered: `{ "value": …, "text": "…" }`, `{ "problem": "…" }`, or `null` if it doesn't fit. Anything else counts as `null`. */
export function readOfAnswer(answer: Json): Read {
  const value = jsonGet(answer, "problem");
  const found = jsonGet(answer, "value");
  const text = mapSome(jsonGet(answer, "text"), jsonAsText);
  if (value !== null && value.kind === "str") {
    const why = value.text;
    return { kind: "problem", why };
  }
  if (found !== null && text !== null) return { kind: "value", data: jsonText(found), text };
  return { kind: "unfit" };
}

/** What the value of a kind looks like, in a message to the author of an agent. */
export function kindForm(kind: Kind): string {
  switch (kind.kind) {
    case "text": return "text";
    case "number": return "a number";
    case "integer": return "a whole number";
    case "yesNo":
    case "yesNoAs": return "true or false";
    case "date": return "a day like 2026-12-26";
    case "time": return "a time like 18:30";
    case "phone": return "a phone number like +13125550100";
    case "email": return "an email address";
    case "oneOf": {
      const values = kind.values;
      return textEither(values.map((value) => textQuote(value)));
    }
    default: return kindHint(kind);
  }
}

/** Whether a fact of this kind can have exactly this value. The values of custom kinds aren't checked. */
export function kindAccepts(kind: Kind, value: Json): boolean {
  if (kind.kind === "custom") return true;
  if (kind.kind === "yesNo" && value.kind === "bool") return true;
  if (kind.kind === "yesNoAs" && value.kind === "bool") return true;
  if (kind.kind === "number" && value.kind === "num") return true;
  if (kind.kind === "integer" && value.kind === "num") return jsonAsInt(value) !== null;
  if (kind.kind === "yesNo") return false;
  if (kind.kind === "yesNoAs") return false;
  if (kind.kind === "number") return false;
  if (kind.kind === "integer") return false;
  if (kind.kind === "oneOf" && value.kind === "str") {
    const values = kind.values;
    const written = value.text;
    return values.includes(written);
  }
  if (value.kind === "str") {
    const written = value.text;
    const value2 = kindRead(kind, "", written, "");
    if (value2.kind === "value") {
      const data = value2.data;
      return data === jsonText(value);
    }
    return false;
  }
  return false;
}

/** The locale of a date or a time that is always said the same way. */
export function kindLocale(kind: Kind): string | null {
  switch (kind.kind) {
    case "date": {
      const locale = kind.locale;
      return locale;
    }
    case "time": {
      const locale = kind.locale;
      return locale;
    }
    default: return null;
  }
}

/** What's wrong with a kind, or `null`. */
export function kindFault(kind: Kind): string | null {
  if (kind.kind === "phone" && kind.home !== null) {
    const home = kind.home;
    const digits = textDrop(1, home);
    if (textTake(1, home) === "+" && onlyDigits(digits) && textLength(digits) <= 3 &&
        textTake(1, digits) !== "0")
      return null;
    return `a country code looks like "+1" or "+44", but this one is "${home}"`;
  }
  return mapSome(
    kindLocale(kind),
    (locale) => localeIsKnown(locale) ? null : `there's no locale ${textQuote(locale)}. Write it like de-DE`
  );
}

/** Reads a kind the way it's written in an agent: `"date"`, `{ "digits": 6 }`, `{ "oneOf": ["garden", "bar"] }`. */
export function kindOfJson(json: Json): Kind | null {
  if (json.kind === "str" && json.text === "text") return { kind: "text" };
  if (json.kind === "str" && json.text === "number") return { kind: "number" };
  if (json.kind === "str" && json.text === "integer") return { kind: "integer" };
  if (json.kind === "str" && json.text === "yesNo") return { kind: "yesNo" };
  if (json.kind === "str" && json.text === "date") return { kind: "date", locale: null };
  if (json.kind === "str" && json.text === "time") return { kind: "time", locale: null };
  if (json.kind === "str" && json.text === "phone") return { kind: "phone", home: null };
  if (json.kind === "str" && json.text === "email") return { kind: "email" };
  if (json.kind === "obj" && json.fields.length > 0 && json.fields[0]![0] === "digits" &&
      json.fields[0]![1].kind === "num" &&
      json.fields.slice(1).length === 0) {
    const count = json.fields[0]![1].text;
    return onlyDigits(count) && textLength(count) <= 3 && count !== "0"
      ? { kind: "digits", count: digitsOf(count) }
      : null;
  }
  if (json.kind === "obj" && json.fields.length > 0 && json.fields[0]![0] === "date" &&
      json.fields[0]![1].kind === "str" &&
      json.fields.slice(1).length === 0) {
    const locale = json.fields[0]![1].text;
    return { kind: "date", locale };
  }
  if (json.kind === "obj" && json.fields.length > 0 && json.fields[0]![0] === "time" &&
      json.fields[0]![1].kind === "str" &&
      json.fields.slice(1).length === 0) {
    const locale = json.fields[0]![1].text;
    return { kind: "time", locale };
  }
  if (json.kind === "obj" && json.fields.length > 0 && json.fields[0]![0] === "phone" &&
      json.fields[0]![1].kind === "str" &&
      json.fields.slice(1).length === 0) {
    const home = json.fields[0]![1].text;
    return { kind: "phone", home };
  }
  if (json.kind === "obj" && json.fields.length > 0 && json.fields[0]![0] === "yesNo" &&
      json.fields[0]![1].kind === "list" &&
      json.fields[0]![1].items.length > 0 &&
      json.fields[0]![1].items.slice(1).length > 0 &&
      json.fields[0]![1].items.slice(1).slice(1).length === 0 &&
      json.fields.slice(1).length === 0) {
    const yes = json.fields[0]![1].items[0]!;
    const no = json.fields[0]![1].items.slice(1)[0]!;
    return mapSome(
      phraseOfJson(yes),
      (yes2): Kind | null => mapSome(
        phraseOfJson(no),
        (no2): Kind => ({ kind: "yesNoAs", yes: yes2, no: no2 })
      )
    );
  }
  if (json.kind === "obj" && json.fields.length > 0 && json.fields[0]![0] === "oneOf" &&
      json.fields[0]![1].kind === "list" &&
      json.fields.slice(1).length === 0) {
    const values = json.fields[0]![1].items;
    const texts = filterMap(values, jsonAsText);
    return texts.length === values.length ? { kind: "oneOf", values: texts } : null;
  }
  if (json.kind === "obj" && json.fields.length > 0 && json.fields[0]![0] === "custom" &&
      json.fields[0]![1].kind === "str" &&
      json.fields.slice(1).length === 0) {
    const hint = json.fields[0]![1].text;
    return { kind: "custom", hint };
  }
  return null;
}

/** The same, the other way round. */
export function kindJson(kind: Kind): Json {
  switch (kind.kind) {
    case "text": return { kind: "str", text: "text" };
    case "number": return { kind: "str", text: "number" };
    case "integer": return { kind: "str", text: "integer" };
    case "yesNo": return { kind: "str", text: "yesNo" };
    case "yesNoAs": {
      const { yes, no } = kind;
      return { kind: "obj", fields: [["yesNo", { kind: "list", items: [phraseJson(yes), phraseJson(no)] }]] };
    }
    case "digits": {
      const count = kind.count;
      return { kind: "obj", fields: [["digits", { kind: "num", text: String(count) }]] };
    }
    case "date": {
      const locale = kind.locale;
      return kindJsonWith("date", locale);
    }
    case "time": {
      const locale = kind.locale;
      return kindJsonWith("time", locale);
    }
    case "phone": {
      const home = kind.home;
      return kindJsonWith("phone", home);
    }
    case "email": return { kind: "str", text: "email" };
    case "oneOf": {
      const values = kind.values;
      return {
        kind: "obj",
        fields: [
          ["oneOf", { kind: "list", items: values.map((value): Json => ({ kind: "str", text: value })) }]
        ]
      };
    }
    case "custom": {
      const hint = kind.hint;
      return { kind: "obj", fields: [["custom", { kind: "str", text: hint }]] };
    }
  }
}

function kindJsonWith(name: string, more: string | null): Json {
  return mapSome(more, (x): Json => ({ kind: "obj", fields: [[name, { kind: "str", text: x }]] })) ??
  { kind: "str", text: name };
}
