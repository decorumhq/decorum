import { type Words, wordsIn } from "./languages.ts";

/** How a kind is written in an agent that is plain data. See `toConfig`. */
export type KindConfig =
  | "text" | "number" | "yesNo" | "date" | "time" | "phone" | "email"
  | { readonly digits: number }
  | { readonly date: string }
  | { readonly time: string }
  | { readonly phone: string }
  | { readonly yesNo: readonly [yes: Words, no: Words] }
  | { readonly oneOf: readonly string[] };

/** The kind of value that an `ask` or an `infer` accepts, passed as `as`. You can write your own. */
export interface Kind<T> {
  /** Tells the model how to write the value. */
  readonly hint: string;
  /** Turns what the model wrote into a `value` for your code and a `text` to say for it. If it doesn't fit, return a
   * `problem` that tells the model what's wrong, or `undefined`, and the model is told the `hint` again. In an agent
   * with several languages, this is called once for each `language`, and your code gets the value from the call for the
   * one that the user is speaking. `quote` has the user's words that the model took the value from, in lower case and
   * without punctuation, or it's empty. */
  read(written: string, language?: string, quote?: string): { readonly value: T; readonly text: string } | { readonly problem: string } | undefined;
  /** How the kind is written in an agent that is plain data. Leave this out for your own kinds. An agent that uses one
   * can't be turned into plain data, so it only runs in your program. */
  readonly config?: KindConfig;
}

/** Marks the kinds that are made here. The mark isn't copied by `{ ...number, read }`, because that's a kind of your own.
 * It's the same in another copy of this library. */
const mark = Symbol.for("decorum-ai.kind");
const builtIn = <T>(kind: Kind<T>): Kind<T> => Object.defineProperty(kind, mark, { value: true });

/** @internal How a kind is written in plain data, or `undefined` if it's one of your own. */
export const configOfKind = (kind: Kind<unknown>): KindConfig | undefined => (Object.hasOwn(kind, mark) ? kind.config : undefined);

/** Any text. This is the default. */
export const text: Kind<string> = builtIn({
  hint: "",
  config: "text",
  read(written) {
    const value = written.trim();
    return value === "" ? undefined : { value, text: value };
  },
});

/** A number, such as `1250.5`. */
export const number: Kind<number> = builtIn({
  hint: "a number in digits",
  config: "number",
  read(written) {
    // "1,250.50" is fine. "1,5" is refused, because the comma could mean two things.
    if (/^-?\d+,\d+$/.test(written.trim()) && !/^-?\d{1,3}(,\d{3})+$/.test(written.trim())) {
      return { problem: "the comma could mean two things, so write a point before decimals and nothing between thousands" };
    }
    if (!/^-?(\d+|\d{1,3}(,\d{3})+)(\.\d+)?$/.test(written.trim())) return undefined;
    const value = Number(written.replaceAll(",", ""));
    return Number.isFinite(value) ? { value, text: String(value) } : undefined;
  },
});

/** A code with this many digits, like one from a text message. The value is a string, because it can start with a zero.
 * It's said digit by digit. */
export const digits = (count: number): Kind<string> => builtIn({
  hint: `${count} digits, like ${"1234567890".repeat(Math.ceil(count / 10)).slice(0, count)}`,
  config: { digits: count },
  read(written) {
    const value = written.replaceAll(/[\s-]/g, "");
    if (!/^\d+$/.test(value)) return undefined;
    // Models are bad at counting digits.
    return value.length === count ? { value, text: [...value].join(" ") } : { problem: `it has ${value.length} digits, not ${count}` };
  },
});

/** A yes or no with your own words for both, which your lines then use: `yesNoAs("it is faulty", "it is not faulty")`.
 * Each of them can have one text per language: `{ en: "it is faulty", es: "está averiado" }`. */
export const yesNoAs = (yes: Words, no: Words): Kind<boolean> => builtIn({
  hint: "true or false",
  config: { yesNo: [yes, no] },
  read(written, language) {
    const word = written.trim().toLowerCase();
    return word === "true" || word === "false" ? { value: word === "true", text: wordsIn(word === "true" ? yes : no, language) } : undefined;
  },
});

/** A yes or no. The value is `true` or `false`. If something needs this fact, only a yes meets the need. If a no is
 * fine, too, use `answered`. */
export const yesNo: Kind<boolean> = builtIn({ ...yesNoAs("yes", "no"), config: "yesNo" });

const weekdays = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** @internal A day the way it's shown to the model, which can also write it like this: `Thu 2027-01-14`. */
export const dayOf = (day: Date): string => `${weekdays[day.getUTCDay()]!.slice(0, 3)} ${day.toISOString().slice(0, 10)}`;

/** @internal Midnight of a day that is written as `YYYY-MM-DD`, or `undefined` if that day doesn't exist. */
export function midnight(written: string): Date | undefined {
  const day = new Date(`${written}T00:00:00Z`);
  // Some JavaScript engines parse `2027-02-30` as a day in March.
  return Number.isNaN(day.getTime()) || day.toISOString().slice(0, 10) !== written ? undefined : day;
}

const dateFor = (locale?: string): Kind<string> => builtIn({
  // This has no example date, because models copy it. It also doesn't mention the weekday, because then models ask
  // users for the weekday they were born on.
  hint: "a day as YYYY-MM-DD",
  config: locale === undefined ? "date" : { date: locale },
  read(written, language) {
    const [, name, value] = /^(?:([a-z]{3,})\.?,? )?(\d{4}-\d{2}-\d{2})$/i.exec(written.trim()) ?? [];
    if (value === undefined) return undefined;
    const day = midnight(value);
    if (day === undefined) return { problem: `there is no ${value} in the calendar` };
    const right = weekdays[day.getUTCDay()]!;
    const weekday = name === undefined ? right : weekdays.find((w) => w.toLowerCase().startsWith(name.toLowerCase()));
    if (weekday === undefined) return undefined;
    // If the weekday doesn't match the date, either the model or the user got it wrong.
    if (weekday !== right) return { problem: `${value} is a ${right}, not a ${weekday}` };
    return { value, text: day.toLocaleDateString(locale ?? language ?? "en-US", { dateStyle: "full", timeZone: "UTC" }) };
  },
});

/** A calendar day. The value is like `2027-01-14`, and it's said like "Thursday, January 14, 2027". If the agent has
 * several languages, it's said in the one the user is speaking. */
export const date: Kind<string> = dateFor();
/** Like `date`, but it's always said in the format of this locale, such as `de-DE`. */
export const dateIn = (locale: string): Kind<string> => dateFor(locale);

const timeFor = (locale?: string): Kind<string> => builtIn({
  hint: "a time as HH:MM in 24 hours",
  config: locale === undefined ? "time" : { time: locale },
  read(written, language) {
    const value = written.trim().replace(/^(?=\d:)/, "0");
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) return undefined;
    const time = new Date(`2000-01-01T${value}:00Z`).toLocaleTimeString(locale ?? language ?? "en-US", { timeStyle: "short", timeZone: "UTC" });
    return { value, text: time.replaceAll(/\s/g, " ") }; // Some locales put a narrow space before "PM".
  },
});

/** A time of day. The value is in 24 hours, like `18:30`, and it's said like "6:30 PM". If the agent has several
 * languages, it's said in the one the user is speaking. */
export const time: Kind<string> = timeFor();
/** Like `time`, but it's always said in the format of this locale, such as `de-DE`. */
export const timeIn = (locale: string): Kind<string> => timeFor(locale);

const phoneFor = (home?: string): Kind<string> => builtIn({
  hint: home === undefined ? "a phone number with its country code, like +13125550100. If the country is clear, do not ask them for the code"
    : `a phone number in digits, only those that they have given. Without a country code it is one of ${home}, so do not ask them for that one`,
  config: home === undefined ? "phone" : { phone: home },
  read(written, _, quote = "") {
    const given = written.replaceAll(/[\s().-]/g, "").replace(/^00/, "+");
    // The first digit that is only dialed within the country isn't part of the number, except in Italy.
    const within = home === "+1" ? /^1(?=\d{10}$)/ : home === "+39" ? /^$/ : /^0/;
    const value = home === undefined || !/^\d+$/.test(given) ? given : home + given.replace(within, "");
    // When a model is told that a number is too short, it tends to add an area code that the user hasn't said.
    const said = quote.replaceAll(/\D/g, "").replace(within, "");
    const added = said.length >= 7 && value.endsWith(said) ? value.length - 1 - said.length : 0;
    if (added > (home === undefined ? 3 : home.length - 1)) {
      return { problem: `they have only said ${said}, so ask them for the rest, like the area code. Add no digit that they have not said` };
    }
    if (/^\+1\d*$/.test(value) && value.length !== 12) {
      return { problem: `it has ${value.length - 2} digits, not 10${value.length === 9 ? ". The area code is missing, so ask them for it" : ""}` };
    }
    if (/^\+\d+$/.test(value) && (value.length < 9 || value.length > 16)) {
      return { problem: `it has ${value.length - 1} digits, and with its country code a phone number has 8 to 15` };
    }
    if (!/^\+[1-9]\d{7,14}$/.test(value)) return undefined;
    const national = /^\+1(\d{3})(\d{3})(\d{4})$/.exec(value);
    return { value, text: national ? national.slice(1).join("-") : value };
  },
});

/** A phone number. The value includes the country code, like `+13125550100`. Numbers with +1 are said like
 * `312-555-0100`, and all others like the value. If most of your users are in one country, use `phoneIn`, so that they
 * aren't asked for the country code. */
export const phone: Kind<string> = phoneFor();
/** Like `phone`, for users who are mostly in one country: `phoneIn("+1")`. A number without a country code, like
 * `(312) 555-0100`, gets this one. */
export const phoneIn = (countryCode: string): Kind<string> => {
  if (!/^\+[1-9]\d{0,2}$/.test(countryCode)) throw new Error(`decorum: a country code looks like "+1" or "+44", but this one is "${countryCode}"`);
  return phoneFor(countryCode);
};

export const email: Kind<string> = builtIn({
  hint: "an email address",
  config: "email",
  read(written) {
    const value = written.trim();
    return value.length <= 254 && /^[^@\s]+@[^@\s.]+(\.[^@\s.]+)+$/.test(value) ? { value, text: value } : undefined;
  },
});

/** One of a few fixed values: `oneOf("garden", "bar")`. If your code produces the list, use `pick`. */
export const oneOf = <const T extends readonly string[]>(...values: T): Kind<T[number]> => builtIn({
  hint: `one of: ${values.join(", ")}`,
  config: { oneOf: values },
  read(written) {
    const value = values.find((v) => v.trim().toLowerCase() === written.trim().toLowerCase());
    return value === undefined ? undefined : { value, text: value };
  },
});

/** The kind for its form in plain data. */
export function kindOf(config: KindConfig): Kind<any> {
  if (typeof config === "string") return { text, number, yesNo, date, time, phone, email }[config];
  if ("digits" in config) return digits(config.digits);
  if ("date" in config) return dateIn(config.date);
  if ("time" in config) return timeIn(config.time);
  if ("phone" in config) return phoneIn(config.phone);
  if ("yesNo" in config) return yesNoAs(...config.yesNo);
  return oneOf(...config.oneOf);
}
