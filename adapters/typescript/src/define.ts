import * as core from "./core.ts";
import { configOfKind, type Kind, type KindConfig, text as anything, yesNo } from "./kinds.ts";
import { languageName, type Words, wordsIn } from "./languages.ts";
import { oneLine } from "./text.ts";

/*
 * The functions you define an agent with. Everything an agent can know or do is a fact, and each fact is made by one
 * of them. `needs` says what has to be known first, and its keys are the names of the facts.
 */

type May<T> = T | Promise<T>;

declare const type: unique symbol;

/** Something the agent can know or do, made by `ask`, `lookup`, `act` and so on. `T` is the type of the value that your
 * code receives. */
export interface Fact<T> {
  readonly [type]?: T;
  readonly about: string;
}

/** A fact together with a test it has to pass, made by `is`, `atMost` and so on. */
export interface Condition<T> {
  readonly [type]?: T;
  readonly fact: Fact<T>;
  readonly test: core.Test;
}

/** A fact, a condition, or a list of conditions on the same fact. All conditions in a list have to be met. */
export type Need = Fact<any> | Condition<any> | readonly Condition<any>[];

type Way = Readonly<Record<string, Need>>;

/** Several ways to meet a need, made by `either`. One of them is enough. */
export interface Either<W extends readonly Way[] = readonly Way[]> {
  readonly ways: W;
}

/** What has to be known first. Each key is the name of the fact, or the name you choose for an `either`. */
export type Needs = Readonly<Record<string, Need | Either>>;

type ValueOf<N> = N extends Fact<infer T>
  ? T
  : N extends Condition<infer T>
    ? T
    : N extends readonly Condition<infer T>[]
      ? T
      : N extends Either<infer W>
        ? Some<W[number]>
        : never;

type KeysOf<W> = W extends unknown ? keyof W : never;
type At<W, K> = W extends unknown ? (K extends keyof W ? ValueOf<W[K]> : never) : never;
type Some<W> = { readonly [K in KeysOf<W>]?: At<W, K> };

/** What `do` receives: the value of every fact in `needs`, under the same name. For an `either`, it's an object with
 * the facts of every alternative that is met. */
export type Values<N extends Needs> = { readonly [K in keyof N]: ValueOf<N[K]> };

/** The type of a value after it was stored as JSON. A `Date`, for example, becomes a string. */
export type Plain<T> = 0 extends 1 & T
  ? T
  : T extends string | number | boolean | null | undefined
    ? T
    : T extends Choices<infer I>
      ? Choices<Plain<I>>
      : T extends { toJSON(): infer J }
        ? Plain<J>
        : T extends (...args: never[]) => unknown
          ? never
          : T extends object
            ? { readonly [K in keyof T]: Plain<T[K]> }
            : T;

/* An application can end up with two copies of this package. Each copy has its own classes, so `instanceof` would fail
for an object from the other one. That's why these objects have a mark that is the same in all copies. */
const mark: unique symbol = Symbol.for("decorum-ai.mark");
const marked = (x: unknown, as: string): boolean =>
  typeof x === "object" && x !== null && mark in x && x[mark] === as;

/** @internal */
export const isNo = (x: unknown): x is No => marked(x, "no");
/** @internal */
export const isChoices = (x: unknown): x is Choices<unknown> => marked(x, "choices");

/** @internal */
export class No {
  readonly [mark] = "no";
  readonly reason: string;
  readonly more: NoOptions;
  constructor(reason: string, more: NoOptions = {}) {
    this.reason = reason;
    this.more = more;
  }
}

/** The options of `no`. */
export interface NoOptions {
  /** The user hears exactly these words before the model says anything else. */
  readonly say?: string;
  /** Facts that are out of date because of this, or their names. Lookups run again, for example the free tables if
   * someone else has just taken one. If the user said or picked it, the agent asks again. `given` facts aren't
   * affected. */
  readonly stale?: readonly (Fact<any> | string)[];
  /** This no doesn't count toward `tries`. Use it when it wasn't the user's fault. */
  readonly free?: boolean;
}

/** Turns a request down, with a reason that the model explains to the user:
 * `find(phone) ?? no("no customer has that number")`. It throws, so your function ends there. If your code throws
 * anything else, that's an error: a lookup is tried again, and with an act nobody can tell whether it was done. */
export const no = (reason: string, more?: NoOptions): never => {
  throw new No(reason, more);
};

/** A list to pick from. Use `choices` to make one. */
export class Choices<T> {
  /** @internal */
  readonly [mark] = "choices";
  readonly items: readonly { readonly value: T; readonly text: Words }[];
  /** A remark for the model. */
  readonly note: string;
  constructor(items: readonly { readonly value: T; readonly text: Words }[], note = "") {
    this.items = items;
    this.note = oneLine(note);
  }
}

/** Makes a list for `pick`. `text` returns the text for an item, which is said aloud and shown to the model, or one
 * text for each language of the agent. No two items can have the same text, so add something that tells them apart,
 * like the last digits of an account. `note` is a remark for the model, such as "there are more on other days". It
 * isn't read out. */
export const choices = <T>(items: readonly T[], text: (item: T) => Words, { note }: { readonly note?: string } = {}): Choices<T> =>
  new Choices(items.map((value) => ({ value, text: text(value) })), note);

/** @internal See `worded`. */
export class Worded {
  readonly [mark] = "worded";
  readonly value: unknown;
  readonly text: Words;
  constructor(value: unknown, text: Words) {
    this.value = value;
    this.text = text;
  }
}

/** A value together with the words for it. Use it where you can't use the `text` option: in the functions you pass to
 * `fromConfig`, and for values you provide with `given` or `tell`. If the agent has several languages, write one text
 * for each: `worded(45, { en: "45 dollars", es: "45 dólares" })`. */
export const worded = <T>(value: T, text: Words): T => new Worded(value, text) as T;

/** @internal */
export const isWorded = (x: unknown): x is Worded => marked(x, "worded");

/** The second argument of `do`. */
export interface Call {
  /** A string that's different each time an act or a lookup is started. Pass it on as an idempotency key to the system
   * that does the work, so that a retry on your side doesn't do it twice. */
  readonly key: string;
  /** For a lookup, this is aborted when the conversation ends. For an act it isn't, because acts are allowed to
   * finish. */
  readonly signal: AbortSignal;
  /** The language the user is speaking, if the agent has several. */
  readonly language?: string;
  /** The user's own words for each value, by the name of the fact, in lower case and without punctuation. */
  readonly said?: Readonly<Record<string, string>>;
  /** The yes that this act was waiting for. Store it if you may have to show later what the user agreed to. */
  readonly consent?: Consent;
  /** Behind `serve`, everything else that came with the request, such as the `conversation` and the `agent`. */
  readonly about?: Readonly<Record<string, unknown>>;
}

/** How the user agreed to an act. */
export interface Consent {
  /** The part of the question that the user had heard. */
  readonly question: string;
  /** What the user replied. Missing if they used a button or a key. */
  readonly reply?: string;
  readonly by: "words" | "button";
  /** When the user agreed, such as `2026-12-22T15:04:11.482Z`. */
  readonly at: string;
}

interface Limits<N extends Needs> {
  /** What has to be known first, by name. If one of these values changes later, this fact no longer counts. */
  readonly needs?: N;
  /** How long it stays valid, in milliseconds. After that it no longer counts, so the user has to say or hear it again,
   * for example. By default, it doesn't expire. */
  readonly lasts?: number;
  /** The model is told that the value is known, but not what it is. Your code still gets it, but your lines can't use
   * it. */
  readonly secret?: boolean;
}

/** The options for a value that the user can leave out. */
export interface Optional {
  /** The user can leave it out, and then your code gets `null`. The agent asks for it at most twice. If you write a
   * text instead of `true`, your lines can use the fact, too, and say that text in its place:
   * `optional: "no message"`. */
  readonly optional: true | Words;
  /** The agent doesn't ask for it, but notes it if the user mentions it. */
  readonly unasked?: boolean;
}

interface Asked<N extends Needs> extends Limits<N> {
  /** Set this if the user needs a while to answer, for example to find a code in their email. The agent then waits four
   * times as long before it checks in. */
  readonly slow?: boolean;
}

interface Work<N extends Needs, T> {
  /** What has to be known before `do` is called, by name. A fact by itself has to be known and can't be `false`. For
   * anything else, use a condition such as `answered`, `is` or `atMost`. */
  readonly needs?: N;
  /** The model is told that the result is known, but not what it is. Your code still gets it, but your lines can't use
   * it. */
  readonly secret?: boolean;
  /** Your code. It gets the values of `needs`. It can be async, and the conversation continues while it's running. If
   * the answer is no, call `no("…")`. A lookup that returns `undefined` or `null` counts as a no, too, and so does an
   * act that returns `false` or `null`. */
  do(values: Values<N>, call: Call): May<T | void | null | undefined>;
  /** Turns the result into the words that are said aloud and shown to the model. It's called once for each language of
   * the agent. Without it, an object is shown as JSON, even in your lines. */
  readonly text?: (value: NoInfer<T>, language: string | undefined) => string;
  /** Said while your code is running. For a lookup, it's only said if there would otherwise be a long silence. For an
   * act that the user is waiting for, it's said as soon as the act starts. */
  readonly wait?: Words;
  /** The timeout, in milliseconds. After that, a lookup has failed, and with an act nobody can tell whether it was
   * done. The default is the `limit` of the agent's `pace`, or 3 hours for an act with `away`. */
  readonly limit?: number;
  /** How many failed attempts are allowed. After that, it isn't tried again in this conversation. Set it wherever
   * someone could guess, such as a PIN. Every `no` then counts as a failed attempt, unless it's `free`. By default,
   * only errors count, and three are allowed. An act is never tried again after an error, whatever you set. */
  readonly tries?: number;
}

type Made =
  | { readonly how: "ask"; readonly kind: Kind<any>; readonly guess: boolean }
  | { readonly how: "pick"; readonly list: string }
  | {
    readonly how: "run";
    readonly act: boolean;
    readonly work: Work<any, any> & { readonly again?: boolean };
    readonly done: Words;
    readonly unsure: Words;
    readonly changes: readonly Fact<any>[] | undefined;
    readonly away: boolean;
    /** Whether it can be looked up for a what-if. */
    readonly suppose: boolean;
  }
  | { readonly how: "say"; readonly line: Words }
  | { readonly how: "confirm"; readonly line: Words; readonly button: boolean }
  | { readonly how: "know"; readonly text: string }
  | { readonly how: "watch" }
  | { readonly how: "given"; readonly chosen: boolean };

interface Maker extends Fact<any> {
  readonly made: Made;
  readonly needs: Needs;
  readonly lasts?: number | undefined;
  readonly secret?: boolean | undefined;
  readonly optional?: true | Words | undefined;
  readonly unasked?: boolean | undefined;
  readonly slow?: boolean | undefined;
}

const fact = <T>(about: string, made: Made, limits: Asked<any> & Partial<Optional> = {}): Fact<T> => {
  const { needs = {}, lasts, secret, optional, unasked, slow } = limits;
  const maker: Maker = { about, made, needs, lasts, secret, optional, unasked, slow };
  return maker;
};

/** Something the user says, like `ask("the phone number that we have on file")`. The model reads this description and
 * asks the user in its own words. To note the answer, it has to quote them, and the engine checks that they really said
 * it. */
export function ask(about: string): Fact<string>;
/** Something the user says, as a `date`, a `number` or another kind of value. They can leave it out, and then your code
 * gets `null`. */
export function ask<T, N extends Needs = {}>(
  about: string,
  options: Asked<N> & Optional & { readonly as: Kind<T> },
): Fact<Plain<T> | null>;
/** Something the user says, as text. They can leave it out, and then your code gets `null`. */
export function ask<N extends Needs = {}>(about: string, options: Asked<N> & Optional): Fact<string | null>;
/** Something the user says, as a `date`, a `number` or another kind of value. To note it, the model has to quote the
 * user, and the engine checks that they really said it. */
export function ask<T, N extends Needs = {}>(
  about: string,
  options: Asked<N> & { readonly as: Kind<T> },
): Fact<Plain<T>>;
/** Something the user says, as text. To note it, the model has to quote the user, and the engine checks that they
 * really said it. */
export function ask<N extends Needs = {}>(about: string, options: Asked<N>): Fact<string>;
export function ask(about: string, options: Asked<any> & Partial<Optional> & { as?: Kind<unknown> } = {}): Fact<any> {
  return fact(about, { how: "ask", kind: options.as ?? anything, guess: false }, options);
}

/** Something the model works out by itself, like a search query or a summary. It doesn't need a quote from the user, so
 * whatever needs this fact relies on the model's judgment. */
export function infer(about: string): Fact<string>;
/** Something the model works out by itself, as `oneOf(…)`, a `number` or another kind of value. It can be left out, and
 * then your code gets `null`. */
export function infer<T, N extends Needs = {}>(
  about: string,
  options: Limits<N> & Pick<Optional, "optional"> & { readonly as: Kind<T> },
): Fact<Plain<T> | null>;
/** Something the model works out by itself, as text. It can be left out, and then your code gets `null`. */
export function infer<N extends Needs = {}>(about: string, options: Limits<N> & Pick<Optional, "optional">): Fact<string | null>;
/** Something the model works out by itself, as `oneOf(…)`, a `number` or another kind of value. Whatever needs this
 * fact relies on the model's judgment. */
export function infer<T, N extends Needs = {}>(
  about: string,
  options: Limits<N> & { readonly as: Kind<T> },
): Fact<Plain<T>>;
/** Something the model works out by itself, as text. Whatever needs this fact relies on the model's judgment. */
export function infer<N extends Needs = {}>(about: string, options: Limits<N>): Fact<string>;
export function infer(about: string, options: Limits<any> & Partial<Optional> & { as?: Kind<unknown> } = {}): Fact<any> {
  return fact(about, { how: "ask", kind: options.as ?? anything, guess: true }, options);
}

/** Something urgent to look for in everything the user says, such as an emergency. A separate model call checks each
 * message while the reply is being prepared, and the reply waits for it, but no longer than `pace.watch`. The fact is
 * `false` until it's found. If something in `always` can run then, the prepared reply is dropped before the user hears
 * it, and that runs first. Anything that shouldn't continue in the meantime needs `is(danger, false)`. */
export function watch(about: string): Fact<boolean> {
  return fact(about, { how: "watch" }, {});
}

/** Something the user picks from a list: `pick("which visit", { visits })`. The list is a lookup or a `given` fact
 * whose value was made with `choices`. */
export function pick<T, N extends Needs = {}>(
  about: string,
  from: Readonly<Record<string, Fact<Choices<T>>>>,
  options: Limits<N> = {},
): Fact<T> {
  const [list, ...more] = Object.keys(from);
  if (list === undefined || more.length > 0) {
    throw new Error(`decorum: pick("${about}") needs exactly one list, like pick("…", { visits })`);
  }
  // The list itself is all that counts under its name.
  if (options.needs !== undefined && Object.hasOwn(options.needs, list) && options.needs[list] !== from[list]) throw new Error(`decorum: pick("${about}") picks from ${list}, so ${list} can't have a condition in its needs`);
  return fact(about, { how: "pick", list }, { ...options, needs: { ...options.needs, ...from } });
}

/** Something your code looks up. The engine calls `do` as soon as the result is needed and all `needs` are met, and
 * calls it again if one of the values it used changes. Since it can run more than once, it shouldn't change
 * anything. */
export function lookup<T, N extends Needs = {}>(
  about: string,
  work: Work<N, T> & {
    /** How long the result stays valid, in milliseconds. After that, it's looked up again the next time it's needed. By
     * default, it doesn't expire. */
    readonly refresh?: number;
    /** Whether it can also be looked up for a what-if, with other values than the ones the user wants, as in "And what
     * would you have for eight people?" The default is `true`. Use `false` if your code shouldn't be called for that,
     * for example because it counts attempts. A `secret` lookup is never used for a what-if. */
    readonly suppose?: boolean;
  },
): Fact<Plain<T>> {
  const { needs = {}, secret, refresh, suppose = true } = work;
  const made: Made = { how: "run", act: false, work, done: "", unsure: "", changes: undefined, away: false, suppose };
  return fact(about, made, { needs, ...(secret && { secret }), ...(refresh !== undefined && { lasts: refresh }) });
}

/** Something your code does, such as booking a table. The engine calls `do` once, when all `needs` are met and the user
 * has said yes to the `confirm` line. It isn't done again with the same values, unless the user asks for it again and
 * says yes again. */
export function act<T = true, N extends Needs = {}>(
  about: string,
  work: Work<N, T> & {
    /** The question the user has to say yes to first, with the values filled in: `"Move {visit} to {time}?"`. It has to
     * mention every value that the user said or picked or that the model worked out, except secret ones. If a value
     * changes before the act has started, the question is asked again. With `false`, the act is done without asking. */
    readonly confirm: Words | false;
    /** Only a button or a key press counts as a yes, and nothing that the user says or writes. */
    readonly button?: boolean;
    /** Said when it's done. It can use the result, under the name of the act, like `{reschedule}`. */
    readonly done?: Words;
    /** Said if your code failed or timed out, so that nobody can tell whether it was done. Without it, the model finds
     * its own words. */
    readonly unsure?: Words;
    /** What is out of date once it's done. These lookups run again when they're needed, and if the act used something
     * the user picked from one of them, the user has to pick again. The default is all lookups that aren't secret. Use
     * `[]` if the act doesn't affect any. */
    readonly changes?: readonly Fact<any>[];
    /** Set this if your code can be called again with the same `key` without doing the work twice. If the server goes
     * down while it's running, it's then called again when the conversation is resumed. Otherwise nobody can tell
     * whether it was done, and the agent says so. */
    readonly again?: boolean;
    /** Set this if the user leaves the conversation for it, as in a call transfer. The `wait` line is played to the
     * end, and then the agent says nothing until your code is done. If the result is a `no`, the conversation
     * continues. The default `limit` is 3 hours. */
    readonly away?: boolean;
  },
): Fact<Plain<T>> {
  const { confirm, button = false, done = "", unsure = "", changes, needs = {}, secret, away = false } = work;
  const made: Made = { how: "run", act: true, work, done, unsure, changes, away, suppose: false };
  const limits = secret ? { secret } : {};
  if (confirm === false) return fact(about, made, { ...limits, needs });
  const agreed = fact<true>(about, { how: "confirm", line: confirm, button }, { needs });
  return fact(about, made, { ...limits, needs: { ...needs, [consent]: agreed } });
}

/** A line the user has to hear in full, word for word, such as a legal notice. If they interrupt it, it's said again.
 * It's only said if another fact needs it, or if it's in `always` or `can`. */
export function say<N extends Needs = {}>(line: Words, options: Omit<Limits<N>, "secret"> = {}): Fact<true> {
  return fact(typeof line === "string" ? line : Object.values(line)[0] ?? "", { how: "say", line }, options);
}

/** Reference text for the model. With `needs`, the model doesn't see it until they're met. */
export function know<N extends Needs = {}>(
  about: string,
  text: string,
  options: Pick<Limits<N>, "needs"> = {},
): Fact<any> {
  return fact(about, { how: "know", text }, options);
}

/** Something your app provides, like the customer who is signed in. Pass the value as `given` when you start the
 * conversation, or later with `tell`. */
export function given<T>(
  about: string,
  options: Pick<Limits<{}>, "lasts" | "secret"> & {
    /** Set this if the user chooses the value in your app, like the bike they have open. An act that was done for one
     * value then doesn't count as done for another. Without it, nothing is done again because of a new value, since the
     * act itself may have caused the change, like a balance after a payment. */
    readonly chosen?: boolean;
  } = {},
): Fact<Plain<T>> {
  const { chosen = false, ...limits } = options;
  return fact(about, { how: "given", chosen }, limits);
}

/** The language the user is speaking. Every agent with `languages` has this fact. If the result of a lookup is
 * different in each language, like the link to a form, add `needs: { language }`, and it runs again when the user
 * switches. If only the words are different, `text` is enough. */
export const language: Fact<string> = given<string>("which language they speak now");

/*
 * Conditions. A need without one means that the fact is known and isn't `false`. There's no condition for "not
 * known", so a missing value can never meet a need.
 */

const when = <T>(fact: Fact<T>, test: core.Test): Condition<T> => ({ fact, test });

/** The fact is known, even if its value is `false`. */
export const answered = <T>(fact: Fact<T>): Condition<T> => when(fact, { kind: "known" });
/** The fact is known and has this value. */
export const is = <T>(fact: Fact<T>, value: NoInfer<T>): Condition<T> =>
  when(fact, { kind: "is", data: encode(value) });
/** The fact is known and has a different value. */
export const isNot = <T>(fact: Fact<T>, value: NoInfer<T>): Condition<T> =>
  when(fact, { kind: "isNot", data: encode(value) });
/** The fact is a number, and `limit` or lower. This isn't met if the user left it out. The limit can have up to four
 * decimals. */
export const atMost = (fact: Fact<number | null>, limit: number): Condition<number> =>
  when(fact as Fact<number>, { kind: "atMost", limit: limitOf(limit) });
/** The fact is a number, and `limit` or higher. This isn't met if the user left it out. The limit can have up to four
 * decimals. */
export const atLeast = (fact: Fact<number | null>, limit: number): Condition<number> =>
  when(fact as Fact<number>, { kind: "atLeast", limit: limitOf(limit) });

/** Several alternatives, of which one is enough: `either({ approval }, { discount: atMost(discount, 10) })`. Everything
 * inside an alternative has to be met. If none is met yet, the engine continues with the one that the model last asked
 * about or noted something for, or else with the first one that's still open. Alternatives that have to wait for your
 * app, or where the user would have to take something back, are only used if there's no other. */
export const either = <W extends readonly Way[]>(...ways: W): Either<W> => ({ ways });

/** The options of `agent`. */
export interface AgentOptions {
  /** Who the agent is, in the second person: "You are Robin, the AI receptionist at Elm Dental." */
  readonly role: string;
  /** The languages the agent speaks, such as `["en", "es"]`. It starts in the first one. You can then write every line
   * that the engine says in each of them: `confirm: { en: "Book {time}?", es: "¿Reservo {time}?" }`. The model notes
   * when the user switches. Without this option, the model decides which languages it speaks, and your lines are in one
   * language. */
  readonly languages?: readonly string[];
  /** The first thing the agent says. Mention here that it's an AI. */
  readonly opening?: Words;
  /** What users can ask for, by name. */
  readonly can?: Readonly<Record<string, Fact<any>>>;
  /** Reference text, by name: a string, or `know(…)` if the model shouldn't see it until its `needs` are met. */
  readonly knows?: Readonly<Record<string, Fact<any> | string>>;
  /** What the agent notes, looks up, says or does without being asked, as soon as that's possible. */
  readonly always?: Readonly<Record<string, Fact<any>>>;
  /** Advice for the model, which follows it most of the time. Put anything that must always be true in `needs`. */
  readonly guidance?: readonly string[];
  /** Whether the model can hand the conversation over to a person. Your output then needs a `handoff`. */
  readonly human?: boolean;
  /** How long silences and work can last. What you leave out comes from the output, such as `voicePace` for a `Voice`,
   * or else from `chatPace`. */
  readonly pace?: Partial<core.Pace>;
  /** Said to break a silence when there's nothing better to say yet. The defaults are "One moment.", "Let me see." and
   * "Just a second." If you write your own, make sure they're true no matter what comes next. */
  readonly fillers?: readonly string[] | Readonly<Record<string, readonly string[]>>;
  /** Said if the model can't be reached or has nothing to say. The default is "Sorry, I missed that. Could you say it
   * again?" */
  readonly fallback?: Words;
  /** Leaves out the built-in advice on how to talk. */
  readonly bare?: boolean;
}

/** An agent that has been checked and can be used in conversations. */
export interface Agent {
  /** The form the engine works with. To store or send an agent, use `toConfig`. */
  readonly spec: core.Agent;
  /** @internal */
  readonly makers: ReadonlyMap<string, Maker>;
  /** @internal What was passed to `agent`. */
  readonly options: AgentOptions;
}

/** Thrown if an agent can't start. `problems` has one message for each thing that's wrong. */
export class AgentError extends Error {
  readonly problems: readonly string[];
  constructor(problems: readonly string[]) {
    super(`decorum: this agent can't start:\n- ${problems.join("\n- ")}`);
    this.name = "AgentError";
    this.problems = problems;
  }
}

/** @internal The key under which an act needs its confirmation. It's the same in every copy of this library, so the
 * confirmation isn't lost if the act was made with a different copy than the agent. */
export const consent = Symbol.for("decorum.consent") as unknown as string;

/** The default pace, which suits a chat, where a silence doesn't mean anything. For voice, there's `voicePace`. */
export const chatPace: core.Pace = { first: 4000, again: 10_000, limit: 30_000, quiet: 0, nudges: 2, watch: 3000 };

/** What the engine says if the options of the agent don't set it. */
const ours = {
  fillers: ["One moment.", "Let me see.", "Just a second."],
  fallback: "Sorry, I missed that. Could you say it again?",
};

/** Checks the options and makes an agent. If something is wrong, it throws an `AgentError` with all the problems it
 * found. */
export function agent(options: AgentOptions): Agent {
  const { languages = [] } = options;
  const [main] = languages;
  const makers = new Map<string, Maker>();
  const names = new Map<Maker, string>();
  const facts: (() => core.Fact)[] = [];
  const problems: string[] = [];
  const agreements = new Map<string, string>();
  /** For each fact with text in several languages, a function that returns its lines in one of them. */
  const wordings = new Map<string, (language: string) => core.Wording>();

  /** The text for a language, or `none`. It also reports languages that are missing or that the agent doesn't speak. */
  const inLanguage = <T extends string | readonly string[]>(where: string, words: T | Readonly<Record<string, T>> | undefined, language: string | undefined, none: T): T => {
    if (words === undefined) return none;
    if (typeof words === "string" || Array.isArray(words)) return words as T;
    const all = words as Readonly<Record<string, T>>;
    if (main === undefined) problems.push(`${where} is written in several languages, so list the ones the agent speaks: languages: ${JSON.stringify(Object.keys(all))}`);
    const strange = main === undefined ? [] : Object.keys(all).filter((l) => !languages.includes(l));
    for (const l of strange) problems.push(`${where} is written in ${l}, which isn't one of the agent's languages`);
    if (language !== undefined && !Object.hasOwn(all, language)) problems.push(`${where} is missing in ${language}`);
    return all[language ?? ""] ?? none;
  };

  /** Optional yes-or-no questions where a no would block whatever needs them. That's hardly ever intended. */
  const doubtful = new Set<string>();

  /** The conditions for a need of `by`. All of them have to be met. */
  const needsOf = (by: string, name: string, need: Need): core.Need[] => {
    if ("ways" in need) {
      problems.push(`${name} is an either inside another either. Put the inner one behind a lookup`);
      return [];
    }
    const conditions = conditionsOf(need);
    if (conditions.length === 0) problems.push(`${name} has an empty list of conditions`);
    for (const x of conditions) {
      const maker = makerOf(x);
      add(name, maker);
      const wrong = "test" in x ? misfit(x.test, maker.made) : undefined;
      if (wrong !== undefined) problems.push(`${agreements.get(by) ?? by} checks whether ${name} is ${wrong}`);
      if (!("test" in x) && maker.optional !== undefined && isYesNo(maker.made)) doubtful.add(name);
    }
    return coreNeeds(name, need);
  };

  /** Adds a fact after everything it needs, so that the list is in a useful order. */
  const add = (name: string, maker: Maker): void => {
    const known = names.get(maker);
    if (known !== undefined) {
      if (known !== name) problems.push(`"${maker.about}" is called both ${known} and ${name}. Use one name`);
      return;
    }
    if (makers.has(name)) {
      problems.push(name === "today"
        ? "today is already the name of the current date and time, so give your fact another name"
        : `${name} is used as the name of two different facts`);
      return;
    }
    if (maker === language && main === undefined) problems.push(`something needs the language, so list the ones the agent speaks: languages: ["en", "es"]`);
    if (!/^[\p{L}_][\p{L}\p{N}_]*$/u.test(name)) problems.push(`"${name}" can't be used as a name`);
    const locale = localeOf(maker.made);
    if (locale !== undefined && !isLocale(locale)) problems.push(`${name} has the locale ${JSON.stringify(locale)}, which doesn't exist. Write it like de-DE`);
    names.set(maker, name);
    makers.set(name, maker);
    const needs: core.Way[][] = [];
    for (const key of Reflect.ownKeys(maker.needs) as string[]) {
      const need = maker.needs[key]!;
      if (key === consent) {
        agreements.set(`${name}Agreed`, name);
        needs.push([needsOf(name, `${name}Agreed`, need as Fact<true>)]);
      } else if ("ways" in need) {
        needs.push(need.ways.map((way) => Object.entries(way).flatMap(([n, x]) => needsOf(name, n, x))));
      } else if (maker.made.how === "pick" && key === maker.made.list) {
        needsOf(name, key, need); // The core adds the list to the needs of a `pick` itself.
      } else {
        needs.push([needsOf(name, key, need)]);
      }
    }
    const written = [maker.optional, ...wordsOf(maker.made)];
    if (written.some((words) => typeof words === "object")) wordings.set(name, (language) => wordingOf(name, maker, language));
    facts.push(() => ({
      name,
      about: aboutOf(maker),
      how: howOf(name, maker, main),
      needs,
      lasts: maker.lasts ?? null,
      secret: maker.secret ?? false,
      chosen: maker.made.how === "given" && maker.made.chosen,
      optional: maker.optional === undefined ? null : maker.optional === true ? "" : inLanguage(`optional of ${name}`, maker.optional, main, ""),
      unasked: maker.unasked ?? false,
      slow: maker.slow ?? false,
    }));
  };

  const aboutOf = (maker: Maker): string => {
    const { about, made } = maker;
    if (maker === language) return `${about}, out of those that you can speak: ${languages.map((l) => `"${l}" for ${languageName(l)}`).join(", ")}`;
    if (made.how === "say" && typeof made.line === "object") return made.line[main ?? ""] ?? about;
    return made.how === "ask" && made.kind.hint !== "" ? `${about}, as ${made.kind.hint}` : about;
  };

  /** The lines of a fact in another language. A line that was written as a single text is the same in all of them. */
  const wordingOf = (name: string, maker: Maker, language: string): core.Wording => {
    const how = howOf(name, maker, language);
    const { optional } = maker;
    const blank = typeof optional === "object" ? inLanguage(`optional of ${name}`, optional, language, "") : null;
    if (how.kind === "run") return core.makeWording({ fact: name, wait: how.work.wait, done: how.work.done, unsure: how.work.unsure });
    return core.makeWording({ fact: name, blank, ...((how.kind === "say" || how.kind === "confirm") && { line: how.line }) });
  };

  const howOf = (name: string, { made, needs }: Maker, language: string | undefined): core.How => {
    const line = (words: Words | undefined, what?: string) =>
      lineOf(inLanguage(what === undefined ? name : `${what} of ${name}`, words, language, ""), needs);
    switch (made.how) {
      case "ask":
        // Lines can contain the words for yes and no, so these can't be missing in a language either.
        for (const words of yesNoOf(made)) inLanguage(`yes or no of ${name}`, words, language, "");
        return { kind: made.guess ? "infer" : "ask" };
      case "pick":
        return { kind: "pick", list: made.list };
      case "say":
        return { kind: "say", line: line(made.line) };
      case "confirm":
        return { kind: "confirm", line: line(made.line), button: made.button };
      case "know":
        return { kind: "know", text: made.text };
      case "watch":
        return { kind: "watch" };
      case "given":
        return { kind: "given" };
      case "run":
        return {
          kind: "run",
          work: {
            act: made.act,
            wait: line(made.work.wait, "wait"),
            done: line(made.done, "done"),
            unsure: line(made.unsure, "unsure"),
            tries: made.work.tries ?? null,
            changes: made.changes === undefined ? null : made.changes.map((f) => nameOf(name, f)),
            limit: made.work.limit ?? (made.away ? 3 * 60 * 60_000 : null),
            away: made.away,
            whatIf: made.act || made.suppose,
          },
        };
    }
  };

  const nameOf = (by: string, f: Fact<any>): string => {
    const name = names.get(f as Maker);
    if (name === undefined) problems.push(`${by} changes "${f.about}", which nothing uses`);
    return name ?? "";
  };

  add("today", given<string>("the current date and time") as Maker);
  if (main !== undefined) {
    if (new Set(languages).size < languages.length) problems.push("a language is listed twice");
    for (const l of languages) if (!isLocale(l)) problems.push(`languages contains ${JSON.stringify(l)}, which isn't a language tag. Write it like en or es-MX`);
    add("language", language as Maker);
  }
  for (const [name, f] of Object.entries(options.always ?? {})) add(name, f as Maker);
  for (const [name, f] of Object.entries(options.can ?? {})) add(name, f as Maker);
  for (const [name, f] of Object.entries(options.knows ?? {})) {
    const maker = (typeof f === "string" ? know(name, f) : f) as Maker;
    if (maker.made.how !== "know") problems.push(`${name} isn't reference text, so it can't be in knows. Put it in needs, can or always instead`);
    add(name, maker);
  }

  /** The lines that don't belong to a fact. Our defaults are in English, so any other language needs its own. */
  const itself = (language: string | undefined) => {
    const english = language === undefined || /^en\b/i.test(language);
    if (!english && options.fillers === undefined) problems.push(`fillers are missing in ${language}. Use an empty list if the agent shouldn't fill silences`);
    if (!english && options.fallback === undefined) problems.push(`fallback is missing in ${language}`);
    return {
      opening: inLanguage("opening", options.opening, language, ""),
      fillers: inLanguage<readonly string[]>("fillers", options.fillers, language, ours.fillers),
      fallback: inLanguage("fallback", options.fallback, language, ours.fallback),
    };
  };

  const spec: core.Agent = {
    role: options.role,
    ...itself(main),
    facts: facts.map((make) => make()),
    can: Object.keys(options.can ?? {}),
    always: Object.keys(options.always ?? {}),
    guidance: options.guidance ?? [],
    human: options.human ?? false,
    bare: options.bare ?? false,
    pace: { ...chatPace, ...options.pace },
    language: main === undefined ? null : "language",
    tongues: languages.slice(1).map((language) => ({
      language: encode(language), ...itself(language), lines: [...wordings.values()].map((wording) => wording(language)),
    })),
  };
  for (const name of doubtful) {
    problems.push(`${name} is optional, but a no would block whatever needs it. Write answered(${name}) if any answer is fine, or is(${name}, true) if it must be a yes`);
  }
  if (problems.length === 0) problems.push(...tangled(spec));
  // `payAgreed` is our internal name for the confirm line of `pay`, so the messages say `pay` instead.
  const found = () => core.agentAllProblems(spec).map((problem) =>
    problem.replace(/^"([\w-]+)": /, "in $1: ").replaceAll(/[\p{L}\p{N}_]+/gu, (word) => agreements.get(word) ?? word),
  );
  // If there are problems already, such as a wrong name, the core isn't asked, because it would report the wrong facts.
  const all = [...new Set(problems.length > 0 ? problems : found())];
  if (all.length > 0) throw new AgentError(all);
  return { spec, makers, options };
}

/** The maximum number of paths from what users can ask for, and from your texts, down to what they need. Every step of a conversation goes
 * through all of them, which takes about 20 ms for this many. */
const mostWays = 5000;

/** Reports an agent with too many paths through its needs. When facts share needs on several levels, the number of
 * paths grows very quickly. */
function tangled({ facts, can, always }: core.Agent): string[] {
  const needsOf = new Map(facts.map((fact) => [fact.name, core.factNeeded(fact)]));
  const ways = new Map<string, number>();
  const count = (name: string): number => {
    const before = ways.get(name);
    if (before !== undefined) return before;
    ways.set(name, 0); // If it needs itself, that is reported elsewhere.
    const all = (needsOf.get(name) ?? []).reduce((sum, need) => sum + count(need), 1);
    ways.set(name, all);
    return all;
  };
  const top = [...new Set([...can, ...always, ...facts.filter(({ how }) => how.kind === "know").map(({ name }) => name)])];
  const total = top.reduce((sum, name) => sum + count(name), 0);
  if (total <= mostWays) return [];
  const [worst] = top.toSorted((a, b) => count(b) - count(a));
  return [`there are ${total} paths through the needs of your facts, and more than ${mostWays} make every step too slow. Most of them lead to ${worst}. Give it fewer needs that depend on the same facts`];
}

const wordsOf = (made: Made): readonly (Words | undefined)[] => {
  if (made.how === "run") return [made.work.wait, made.done, made.unsure];
  if (made.how === "ask") return yesNoOf(made);
  return made.how === "say" || made.how === "confirm" ? [made.line] : [];
};

/** The words for yes and no, if they were set with `yesNoAs`. */
const yesNoOf = ({ kind: { config } }: Made & { readonly how: "ask" }): readonly Words[] =>
  typeof config === "object" && "yesNo" in config ? config.yesNo : [];

const isYesNo = (made: Made): boolean => made.how === "ask" && (made.kind.config === "yesNo" || (typeof made.kind.config === "object" && "yesNo" in made.kind.config));

/** The locale of a `dateIn` or a `timeIn`. */
const localeOf = (made: Made): string | undefined => {
  const config = made.how === "ask" ? made.kind.config : undefined;
  return typeof config !== "object" ? undefined : "date" in config ? config.date : "time" in config ? config.time : undefined;
};

const isLocale = (tag: string): boolean => {
  try {
    return Intl.getCanonicalLocales(tag).length > 0;
  } catch {
    return false;
  }
};

/** Describes a condition that makes no sense for the kind of the fact, such as `is(member, "yes")` for a `yesNo`, whose
 * value is `true` or `false`. TypeScript finds this in code, but not in plain data. What your own code returns, and
 * your own kinds, aren't checked. */
function misfit(test: core.Test, made: Made): string | undefined {
  const kind: Kind<unknown> | undefined = made.how === "watch" ? yesNo : made.how === "ask" ? made.kind : undefined;
  const config = kind && configOfKind(kind);
  if (kind === undefined || config === undefined || test.kind === "known" || test.kind === "holds") return undefined;
  if (test.kind === "atMost" || test.kind === "atLeast") {
    return config === "number" ? undefined : `${test.kind === "atMost" ? "at most" : "at least"} ${test.limit / 10_000}, but it isn't a number`;
  }
  const value: unknown = JSON.parse(test.data);
  if (value === null) return undefined; // The user has left it out.
  const name = typeof config === "string" ? config : Object.keys(config)[0] as Exclude<KindConfig, object>;
  const values = typeof config === "object" && "oneOf" in config ? config.oneOf : undefined;
  const fits = name === "yesNo" ? typeof value === "boolean" : name === "number" ? typeof value === "number"
    : typeof value === "string" && (values?.includes(value) ?? isRead(value, kind));
  return fits ? undefined : `${test.data}, but it can only be ${values !== undefined ? among(values.map((v) => JSON.stringify(v))) : forms[name] ?? kind.hint}`;
}

/** What the values of a kind look like. */
const forms: Readonly<Partial<Record<Exclude<KindConfig, object>, string>>> = {
  text: "text", number: "a number", yesNo: "true or false", date: "a day like 2026-12-26", time: "a time like 18:30", phone: "a phone number like +13125550100",
  email: "an email address",
};

/** Whether a fact of this kind can have exactly this value. */
function isRead(value: string, kind: Kind<unknown>): boolean {
  const read = kind.read(value);
  return read !== undefined && "value" in read && read.value === value;
}

const among = (list: readonly string[]): string => new Intl.ListFormat("en", { type: "disjunction" }).format(list);

/** The trust that a need requires. For `infer` and `watch`, the model's judgment is enough. A confirm line with
 * `button` requires a button. Everything else has to come from the user's own words at least. */
const trustOf = (made: Made): core.Trust => {
  if ((made.how === "ask" && made.guess) || made.how === "watch") return "assumed";
  return made.how === "confirm" && made.button ? "verified" : "heard";
};

/** Splits a line like `"Move {visit}?"` into words and values. The name of an `either` stands for all of its facts. */
function lineOf(template: string, needs: Needs): core.Line {
  return template
    .split(/(\{[^{}]*\})/)
    .filter((part) => part !== "")
    .map((part): core.Piece => {
      if (!part.startsWith("{")) return { kind: "words", text: part };
      const name = part.slice(1, -1).trim();
      const need = needs[name];
      const facts = need !== undefined && "ways" in need ? need.ways.flatMap((way) => Object.keys(way)) : [name];
      return { kind: "value", facts: [...new Set(facts)] };
    });
}

/* Turning application values into core values and back. */

export const encode = (value: unknown): string => {
  if (typeof value === "number" && !Number.isFinite(value)) throw new Error(`${value} can't be used as a value`);
  return JSON.stringify(value) ?? "null";
};

/** A number in ten-thousandths. Numbers are compared to four decimals, so that 0.1 + 0.2 works as expected. If a number
 * is too large for that, this returns `null`, and it doesn't meet any limit. */
const fixed = (value: unknown): number | null => {
  if (typeof value !== "number") return null;
  const scaled = Math.round(value * 10_000);
  return Number.isSafeInteger(scaled) ? scaled : null;
};

/** @internal What to do about a limit that numbers can't be compared with exactly, or `undefined` if they can. */
export const limitFault = (limit: number): string | undefined => {
  const scaled = fixed(limit);
  if (scaled === null) return "Limits can go up to 900 billion";
  return scaled / 10_000 === limit ? undefined : "Use at most four decimals";
};

/** @internal A limit in ten-thousandths, like the numbers that are compared with it. */
export const limitOf = (limit: number): number => {
  const fault = limitFault(limit);
  if (fault !== undefined) throw new Error(`decorum: ${limit} can't be used as a limit. ${fault}`);
  return fixed(limit)!;
};

const spoken = (value: unknown): string => {
  if (typeof value === "string") return value;
  if (value === true) return "yes";
  if (value === false) return "no";
  return encode(value);
};

/** Marks a stored list of choices, so that an empty one is still recognized as such. */
const listed = "decorum:choices";

/** @internal A text in each of the languages. `also` only has the languages where it's different from the first one. */
export function textsIn(languages: readonly string[], textIn: (language: string | undefined) => string): Pick<core.Value, "text" | "also"> {
  const [first, ...others] = languages;
  const text = textIn(first);
  return { text, also: others.map((l) => ({ language: encode(l), text: textIn(l) })).filter((other) => other.text !== text) };
}

/** @internal A value in the form the core uses, with its text in each language of the agent. */
export function valueOf(value: unknown, languages: readonly string[] = [], text?: Work<any, any>["text"]): core.Value {
  if (isWorded(value)) return valueOf(value.value, languages, (_, language) => oneLine(wordsIn(value.text, language)));
  if (value === null) return core.valueNothing("");
  if (isChoices(value)) {
    const items = value.items.map((i) => ({ data: encode(i.value), ...textsIn(languages, (l) => oneLine(wordsIn(i.text, l))), number: fixed(i.value) }));
    const all = textsIn(languages, (l) => {
      const texts = value.items.map((i) => oneLine(wordsIn(i.text, l)));
      if (texts.includes("")) throw new Error("a choice has no text, so it can't be picked");
      const twice = texts.find((x, i) => texts.indexOf(x) < i);
      if (twice !== undefined) throw new Error(`two choices have the same text, "${twice}". Add something that tells them apart`);
      return text ? text(value, l) : texts.join(", ") || "none";
    });
    return { data: encode({ [listed]: value.items }), ...all, number: null, items, note: value.note };
  }
  return { data: encode(value), ...textsIn(languages, (l) => (text ?? spoken)(value, l)), number: fixed(value), items: [], note: "" };
}

/** @internal What the core is told about the result of `do`. */
export function outcomeOf(result: unknown, act: boolean, languages?: readonly string[], text?: Work<any, any>["text"]): core.Outcome {
  if (act && result === undefined) return { kind: "ok", value: valueOf(true) };
  const value = isWorded(result) ? result.value : result; // A tool on another server can return a value with its text.
  if (act && (value === null || value === false)) return refusal(new No("it did not work"));
  if (result === undefined || result === null) return refusal(new No("nothing was found"));
  return { kind: "ok", value: valueOf(result, languages, text) };
}

/** @internal */
export function refusal({ reason, more: { say = "", stale = [], free = false } }: No, makers?: Agent["makers"]): core.Outcome {
  return { kind: "no", reason, tell: oneLine(say), stale: stale.flatMap((x) => namesOf(x, makers)), free };
}

/** @internal */
export const namesOf = (x: Fact<any> | string, makers: Agent["makers"] = new Map()): string[] =>
  typeof x === "string" ? [x] : [...makers].flatMap(([name, maker]) => (maker === x ? [name] : []));

/** @internal */
export const decode = (data: string): unknown => {
  const value: unknown = JSON.parse(data);
  return typeof value === "object" && value !== null && listed in value ? new Choices(value[listed] as []) : value;
};

const conditionsOf = (need: Need): readonly (Fact<any> | Condition<any>)[] =>
  Array.isArray(need) ? (need as Condition<any>[]) : [need as Fact<any> | Condition<any>];

const makerOf = (x: Fact<any> | Condition<any>): Maker => ("test" in x ? x.fact : x) as Maker;

/** What the core has to check for one need. */
const coreNeeds = (name: string, need: Need): core.Need[] =>
  conditionsOf(need).map((x) => ({
    fact: name,
    trust: trustOf(makerOf(x).made),
    test: "test" in x ? x.test : { kind: "holds" },
  }));

/** @internal The first argument of `do`, made from the values that the core has checked. */
export function valuesOf(needs: Needs, inputs: readonly core.Input[]): Record<string, unknown> {
  const known = new Map(inputs.map((i) => [i.fact, i.value.data]));
  const pickOut = (names: readonly string[]): Record<string, unknown> =>
    Object.fromEntries(names.flatMap((n) => (known.has(n) ? [[n, decode(known.get(n)!)]] : [])));
  const holds = (way: Way): boolean =>
    Object.entries(way).every(([name, x]) => coreNeeds(name, x).every((n) => core.needMetBy(n, inputs)));
  const labels = Object.entries(needs).flatMap(([name, need]) =>
    "ways" in need ? [[name, pickOut(need.ways.filter(holds).flatMap((way) => Object.keys(way)))]] : [],
  );
  return { ...pickOut(Object.keys(needs)), ...Object.fromEntries(labels) };
}

/** @internal */
export type { Maker, Work };
