// Generated from core/ by `lake exe render`. Don't edit it.

/*
 * # What an agent is
 *
 * An agent is a list of facts. Each fact says how the engine gets its value and what it `needs` first. There is
 * nothing else to configure about the flow of a conversation: the engine starts from what the user wants and
 * works backwards through the needs to find the next step, the way `make` works backwards from a target.
 */

import { filterMap, mapSome, unreachable, withDefaults } from "../prelude.ts";
import type { Init } from "../prelude.ts";
import { webOrder, unseen } from "./order.ts";
import type { Links } from "./order.ts";

/**
 * A time or a duration in milliseconds. The core has no clock: the host passes the current time with every
 * event.
 */
export type Time = number;

/** The text of a value in one of the agent's other languages. */
export interface Rendering {
  /** The `data` of the language, as in `Tongue`. */
  readonly language: string;
  readonly text: string;
}

/**
 * The text for the language `tongue`. `null` stands for the agent's first language. If there is no text for
 * `tongue`, this returns the one in the first language.
 */
function renderingPick(tongue: string | null, text: string, also: readonly Rendering[]): string {
  return mapSome(
    mapSome(tongue, (l): Rendering | null => also.find((r) => r.language === l) ?? null),
    (r) => r.text
  ) ??
  text;
}

/** An item of a list that the user can choose from. All items of a list have different texts. */
export interface Item {
  /**
   * The value that application code receives, as JSON text. The core only compares it for equality and never
   * parses it.
   */
  readonly data: string;
  /** The text that is said to the user and shown to the model. */
  readonly text: string;
  /** The number in ten-thousandths, if the value is one. This makes `atMost` and `atLeast` exact. */
  readonly number: number | null;
  /** The text in the agent's other languages, where it differs. */
  readonly also: readonly Rendering[];
}

/** Builds Item, with the defaults of the core for the fields that are left out. */
export function makeItem(init: Init<Item, "number" | "also">): Item {
  return withDefaults<Item, "number" | "also">({ number: null, also: [] }, init);
}

export interface Value {
  /**
   * The value that application code receives, as JSON text. The core only compares it for equality and never
   * parses it.
   */
  readonly data: string;
  /** The text that is said to the user and shown to the model. */
  readonly text: string;
  /** The number in ten-thousandths, if the value is one. This makes `atMost` and `atLeast` exact. */
  readonly number: number | null;
  /** The items to choose from, if the value is a list for a `pick`. */
  readonly items: readonly Item[];
  /** A remark for the model, such as "there are more on other days". The engine never says it. */
  readonly note: string;
  /** The text in the agent's other languages, where it differs. */
  readonly also: readonly Rendering[];
}

/** Builds Value, with the defaults of the core for the fields that are left out. */
export function makeValue(init: Init<Value, "number" | "items" | "note" | "also">): Value {
  return withDefaults<Value, "number" | "items" | "note" | "also">({
    number: null,
    items: [],
    note: "",
    also: []
  }, init);
}

export function itemTextIn(i: Item, tongue: string | null): string {
  return renderingPick(tongue, i.text, i.also);
}

export function valueTextIn(v: Value, tongue: string | null): string {
  return renderingPick(tongue, v.text, v.also);
}

/** Whether `text` is the text of this value in any of the languages. */
export function valueReads(v: Value, text: string): boolean {
  return v.text === text || v.also.some((r) => r.text === text);
}

/** The value of a fact that the user has left out. Application code gets `null`, and lines contain `text`. */
export function valueNothing(text: string): Value {
  return { data: "null", text, number: null, items: [], note: "", also: [] };
}

export function valueIsNothing(v: Value): boolean {
  return v.data === "null";
}

/** The value of a `watch` fact as long as nothing has been found. */
export const valueUnseen: Value = { data: "false", text: "no", number: null, items: [], note: "", also: [] };

export function itemValue(i: Item): Value {
  return { data: i.data, text: i.text, number: i.number, items: [], note: "", also: i.also };
}

/** How far a value can be trusted. Nothing the model does can make a value `verified`. */
export type Trust =
  /** The model concluded it. */
  | "assumed"
  /**
   * The user said it, and the quote was found in their words. A yes in words also counts as `heard`, and so
   * does an answer that the user leaves out.
   */
  | "heard"
  /** It came from application code or from a button, or the user has heard the line. */
  | "verified";

export function trustCovers(got: Trust, need: Trust): boolean {
  if (got === "verified") return true;
  if (got === "heard" && need === "verified") return false;
  if (got === "heard") return true;
  if (got === "assumed" && need === "assumed") return true;
  if (got === "assumed") return false;
  return unreachable();
}

export type Test =
  /** The fact is known and isn't `false`, so a check that returns `false` doesn't meet the need. */
  | { readonly kind: "holds" }
  /** The fact is known, even if it's `false`. */
  | { readonly kind: "known" }
  | { readonly kind: "is"; readonly data: string }
  | { readonly kind: "isNot"; readonly data: string }
  | { readonly kind: "atMost"; readonly limit: number }
  | { readonly kind: "atLeast"; readonly limit: number };

export function testPasses(t: Test, v: Value): boolean {
  switch (t.kind) {
    case "holds": return v.data !== "false";
    case "known": return true;
    case "is": {
      const data = t.data;
      return v.data === data;
    }
    case "isNot": {
      const data = t.data;
      return v.data !== data;
    }
    case "atMost": {
      const limit = t.limit;
      return v.number !== null && v.number <= limit;
    }
    case "atLeast": {
      const limit = t.limit;
      return v.number !== null && limit <= v.number;
    }
  }
}

export interface Need {
  readonly fact: string;
  readonly trust: Trust;
  readonly test: Test;
}

/** Builds Need, with the defaults of the core for the fields that are left out. */
export function makeNeed(init: Init<Need, "trust" | "test">): Need {
  return withDefaults<Need, "trust" | "test">({ trust: "heard", test: { kind: "holds" } }, init);
}

/** One way to meet a group of needs: all needs in the list have to be met. */
export type Way = readonly Need[];

export type Piece =
  | { readonly kind: "words"; readonly text: string }
  /**
   * The texts of these facts, filled in when the line is said. There is more than one fact only if the
   * placeholder stands for an `either`. In that case the facts that aren't known are skipped.
   */
  | { readonly kind: "value"; readonly facts: readonly string[] };

/** A text that the engine says itself, word for word. */
export type Line = readonly Piece[];

/** A lookup or an act: how the application code for it is run, and what is said about it. */
export interface Work {
  /** Whether this is an act, which changes something, or a lookup, which only finds something out. */
  readonly act: boolean;
  /** Said when the user has to wait for it. */
  readonly wait: Line;
  /** Said when it's done. Only acts have this line. */
  readonly done: Line;
  /**
   * Said when it failed with an error or a timeout, so it's unclear whether it was done. Only acts have this
   * line.
   */
  readonly unsure: Line;
  /**
   * After this many failed attempts it isn't started again in this conversation. If this is `null`, only
   * errors and timeouts count, and the limit is three.
   */
  readonly tries: number | null;
  /**
   * The facts that are out of date once this is done. If this is `null`, these are all lookups that aren't
   * secret.
   */
  readonly changes: readonly string[] | null;
  /** How long it may take before the engine continues without it. If this is `null`, `Pace.limit` applies. */
  readonly limit: Time | null;
  /** The user leaves the conversation when this runs, for example because a call is transferred. */
  readonly away: boolean;
  /** Whether the model may ask for this lookup with other values than the user's, to answer a what-if. */
  readonly whatIf: boolean;
}

/** Builds Work, with the defaults of the core for the fields that are left out. */
export function makeWork(
  init: Init<Work, "act" | "wait" | "done" | "unsure" | "tries" | "changes" | "limit" | "away" | "whatIf">
): Work {
  return withDefaults<Work, "act" | "wait" | "done" | "unsure" | "tries" | "changes" | "limit" | "away" | "whatIf">({
    act: false,
    wait: [],
    done: [],
    unsure: [],
    tries: null,
    changes: null,
    limit: null,
    away: false,
    whatIf: true
  }, init);
}

export type How =
  /** The user says it, and the model can quote the words. */
  | { readonly kind: "ask" }
  /** The model works it out, for example a search query. */
  | { readonly kind: "infer" }
  /** The user picks one of the items in the value of the fact `list`. */
  | { readonly kind: "pick"; readonly list: string }
  /** Application code looks it up or does it. */
  | { readonly kind: "run"; readonly work: Work }
  /** The agent says `line`. The fact is known once the user has heard all of it. */
  | { readonly kind: "say"; readonly line: Line }
  /**
   * The agent asks `line`, and the fact is known once the user has said yes. A yes is used up by the act it
   * starts, and it no longer counts once the user says something else. With `button`, a yes in words is not
   * enough.
   */
  | { readonly kind: "confirm"; readonly line: Line; readonly button: boolean }
  /** Reference text. The model only sees it while the needs are met. */
  | { readonly kind: "know"; readonly text: string }
  /** The application supplies it, for example the signed-in customer. */
  | { readonly kind: "given" }
  /**
   * A separate model call looks for it in everything the user says, while the main model prepares the
   * answer.
   */
  | { readonly kind: "watch" };

export interface Fact {
  readonly name: string;
  /** A short description of the fact, for the model. */
  readonly about: string;
  readonly how: How;
  /** Every group has to be met. A group is met when all needs in at least one of its ways are met. */
  readonly needs: readonly (readonly Way[])[];
  /** How long the value counts after it was learned. If this is `null`, it doesn't expire. */
  readonly lasts: Time | null;
  /** Never show the value to the model and never say it. The model is only told that the fact is known. */
  readonly secret: boolean;
  /**
   * For a `given` fact: the user chooses the value in the application, like the bike they have open. A new
   * value then means that they want something else, so an act that was done for the old value doesn't count as
   * done for the new one.
   */
  readonly chosen: boolean;
  /**
   * Set if the user can leave this out. Lines then contain this text in its place, and application code gets
   * `null`.
   */
  readonly optional: string | null;
  /** The model doesn't ask for this fact and only notes it if the user mentions it. */
  readonly unasked: boolean;
  /**
   * The user needs some time for this, for example to find a code in an email. While it's missing, the
   * engine waits four times as long before it checks in.
   */
  readonly slow: boolean;
}

/** Builds Fact, with the defaults of the core for the fields that are left out. */
export function makeFact(
  init: Init<Fact, "needs" | "lasts" | "secret" | "chosen" | "optional" | "unasked" | "slow">
): Fact {
  return withDefaults<Fact, "needs" | "lasts" | "secret" | "chosen" | "optional" | "unasked" | "slow">({
    needs: [],
    lasts: null,
    secret: false,
    chosen: false,
    optional: null,
    unasked: false,
    slow: false
  }, init);
}

/**
 * Time limits in milliseconds. The defaults are meant for a phone call. For a chat, where a pause means
 * nothing, the host sets a longer `first` and sets `quiet` to 0.
 */
export interface Pace {
  /** The longest silence before the first word of a reply. */
  readonly first: Time;
  /** The longest silence after that, while the user is still waiting. It gets longer with each filler. */
  readonly again: Time;
  /** How long application code or the model may take before the engine continues without it. */
  readonly limit: Time;
  /** How long the user can be silent before the agent checks in. With 0 it never does. */
  readonly quiet: Time;
  /** How many times the agent checks in before it says goodbye. The model finds the words. */
  readonly nudges: number;
  /** How long a reply waits for the check of the `watch` facts. */
  readonly watch: Time;
}

/** Builds Pace, with the defaults of the core for the fields that are left out. */
export function makePace(init: Init<Pace, "first" | "again" | "limit" | "quiet" | "nudges" | "watch">): Pace {
  return withDefaults<Pace, "first" | "again" | "limit" | "quiet" | "nudges" | "watch">({
    first: 800,
    again: 6000,
    limit: 15000,
    quiet: 9000,
    nudges: 2,
    watch: 1500
  }, init);
}

/** The lines of one fact in another language. A line that is empty here is said in the first language. */
export interface Wording {
  readonly fact: string;
  /** The line of a `say` or a `confirm`. */
  readonly line: Line;
  readonly wait: Line;
  readonly done: Line;
  readonly unsure: Line;
  /** The text to use when the user leaves the fact out, as in `Fact.optional`. */
  readonly blank: string | null;
}

/** Builds Wording, with the defaults of the core for the fields that are left out. */
export function makeWording(init: Init<Wording, "line" | "wait" | "done" | "unsure" | "blank">): Wording {
  return withDefaults<Wording, "line" | "wait" | "done" | "unsure" | "blank">({
    line: [],
    wait: [],
    done: [],
    unsure: [],
    blank: null
  }, init);
}

/** Everything the engine says itself, in another language. */
export interface Tongue {
  /** The `data` that the fact `Agent.language` has when the user speaks this language. */
  readonly language: string;
  readonly opening: string;
  readonly fillers: readonly string[];
  readonly fallback: string;
  readonly lines: readonly Wording[];
}

/** Builds Tongue, with the defaults of the core for the fields that are left out. */
export function makeTongue(init: Init<Tongue, "opening" | "fillers" | "fallback" | "lines">): Tongue {
  return withDefaults<Tongue, "opening" | "fillers" | "fallback" | "lines">({
    opening: "",
    fillers: [],
    fallback: "",
    lines: []
  }, init);
}

export interface Agent {
  /** Who the agent is, in the second person: "You are the AI receptionist at …". */
  readonly role: string;
  /** The first thing the agent says. */
  readonly opening: string;
  readonly facts: readonly Fact[];
  /** The facts that the user can ask for. */
  readonly can: readonly string[];
  /**
   * Facts that the engine takes care of without being asked, such as a legal notice, or a lookup that should
   * run as soon as it can.
   */
  readonly always: readonly string[];
  /**
   * Instructions for the model. It follows them most of the time. If something has to be enforced, make it a
   * need.
   */
  readonly guidance: readonly string[];
  /** Whether the host can hand the conversation over to a person. */
  readonly human: boolean;
  /** Leave the built-in instructions on how to talk out of the prompt. */
  readonly bare: boolean;
  readonly pace: Pace;
  /**
   * Said when the silence gets too long and the model hasn't said anything yet. They take turns. They should
   * be true no matter what comes next, like "One moment."
   */
  readonly fillers: readonly string[];
  /** Said when there is no answer from the model, like "Sorry, could you say that again?" */
  readonly fallback: string;
  /** The fact that says which language the user speaks. */
  readonly language: string | null;
  /** The agent's other languages. Everything above is written in the first one. */
  readonly tongues: readonly Tongue[];
}

/** Builds Agent, with the defaults of the core for the fields that are left out. */
export function makeAgent(
  init: Init<Agent, "opening" | "can" | "always" | "guidance" | "human" | "bare" | "pace" | "fillers" | "fallback" | "language" | "tongues">
): Agent {
  return withDefaults<Agent, "opening" | "can" | "always" | "guidance" | "human" | "bare" | "pace" | "fillers" | "fallback" | "language" | "tongues">({
    opening: "",
    can: [],
    always: [],
    guidance: [],
    human: false,
    bare: false,
    pace: { first: 800, again: 6000, limit: 15000, quiet: 9000, nudges: 2, watch: 1500 },
    fillers: [],
    fallback: "",
    language: null,
    tongues: []
  }, init);
}

function lineOr(line: Line, other: Line): Line {
  return line.length === 0 ? other : line;
}

function howReworded(how: How, w: Wording): How {
  switch (how.kind) {
    case "run": {
      const work = how.work;
      return {
        kind: "run",
        work: {
          ...work,
          wait: lineOr(w.wait, work.wait),
          done: lineOr(w.done, work.done),
          unsure: lineOr(w.unsure, work.unsure)
        }
      };
    }
    case "say": {
      const line = how.line;
      return { kind: "say", line: lineOr(w.line, line) };
    }
    case "confirm": {
      const { line, button } = how;
      return { kind: "confirm", line: lineOr(w.line, line), button };
    }
    default: return how;
  }
}

function factReworded(f: Fact, w: Wording): Fact {
  return { ...f, how: howReworded(f.how, w), optional: mapSome(f.optional, (text) => w.blank ?? text) };
}

/** The same agent with its lines in another language. Everything else stays the same. */
export function agentInTongue(a: Agent, t: Tongue): Agent {
  return {
    ...a,
    opening: t.opening === "" ? a.opening : t.opening,
    facts: a.facts.map(
      (f): Fact => mapSome(t.lines.find((w) => w.fact === f.name) ?? null, (w): Fact => factReworded(f, w)) ??
      f
    ),
    fillers: t.fillers.length === 0 ? a.fillers : t.fillers,
    fallback: t.fallback === "" ? a.fallback : t.fallback
  };
}

export function agentFind(a: Agent, name: string): Fact | null {
  return a.facts.find((f) => f.name === name) ?? null;
}

/** Everything the fact needs, including the list that a `pick` chooses from. */
export function factAllNeeds(f: Fact): readonly (readonly Way[])[] {
  if (f.how.kind === "pick") {
    const list = f.how.list;
    return [[[{ fact: list, trust: "heard", test: { kind: "holds" } }]], ...f.needs];
  }
  return f.needs;
}

/** The names of all facts in its needs, including those in alternatives that aren't used. */
export function factNeeded(f: Fact): readonly string[] {
  return factAllNeeds(f).flatMap((group) => group.flatMap((way) => way.map((n) => n.fact)));
}

/** The list that a `pick` chooses from. */
export function factList(f: Fact): string | null {
  if (f.how.kind === "pick") {
    const list = f.how.list;
    return list;
  }
  return null;
}

export function factPicksFrom(f: Fact, fact: string): boolean {
  if (f.how.kind === "pick") {
    const list = f.how.list;
    return list === fact;
  }
  return false;
}

/** The settings of a lookup or an act, or `null` for any other kind of fact. */
export function factWork(f: Fact): Work | null {
  if (f.how.kind === "run") {
    const work = f.how.work;
    return work;
  }
  return null;
}

/** Whether this is an act. */
export function factActs(f: Fact): boolean {
  if (f.how.kind === "run") {
    const work = f.how.work;
    return work.act;
  }
  return false;
}

export function factAway(f: Fact): boolean {
  if (f.how.kind === "run") {
    const w = f.how.work;
    return w.away;
  }
  return false;
}

/** Whether this is a question that needs a yes. */
export function factConfirms(f: Fact): boolean {
  return f.how.kind === "confirm";
}

/** Whether this is a question that only a button can answer. */
export function factButton(f: Fact): boolean {
  if (f.how.kind === "confirm") {
    const button = f.how.button;
    return button;
  }
  return false;
}

/** Whether the user or the model can give another value for this. */
export function factOpen(f: Fact): boolean {
  return f.how.kind === "ask" || f.how.kind === "infer" || f.how.kind === "pick";
}

/**
 * The value that is stored when the user leaves this out, or `null` if they can't. A `pick` can't be left
 * out. If the user should be able to skip it, put an item like "no preference" on the list.
 */
export function factBlank(f: Fact): Value | null {
  switch (f.how.kind) {
    case "ask":
    case "infer": return mapSome(f.optional, valueNothing);
    default: return null;
  }
}

/** `factBlank` with its text in every language. */
export function agentBlank(a: Agent, f: Fact): Value | null {
  return mapSome(
    factBlank(f),
    (v): Value => ({
      ...v,
      also: filterMap(
        a.tongues,
        (t): Rendering | null => mapSome(
          mapSome(t.lines.find((w) => w.fact === f.name) ?? null, (w) => w.blank),
          (text): Rendering => ({ language: t.language, text })
        )
      )
    })
  );
}

/**
 * Whether the model works this out. Its result can be different each time, even if the user hasn't changed
 * their mind.
 */
export function factGuessed(f: Fact): boolean {
  return f.how.kind === "infer";
}

/** Whether only the application can supply this. */
export function factSupplied(f: Fact): boolean {
  return f.how.kind === "given";
}

/** Whether this is a `watch` fact. */
export function factWatched(f: Fact): boolean {
  return f.how.kind === "watch";
}

/** Whether this can change without the user wanting something else, like a balance after a payment. */
export function factDrifts(f: Fact): boolean {
  return factSupplied(f) && !f.chosen;
}

export function agentIsAct(a: Agent, fact: string): boolean {
  const f = agentFind(a, fact);
  return f !== null && factActs(f);
}

export function agentIsAway(a: Agent, fact: string): boolean {
  const f = agentFind(a, fact);
  return f !== null && factAway(f);
}

export function agentIsConfirm(a: Agent, fact: string): boolean {
  const f = agentFind(a, fact);
  return f !== null && factConfirms(f);
}

export function agentIsOpen(a: Agent, fact: string): boolean {
  const f = agentFind(a, fact);
  return f !== null && factOpen(f);
}

/** Whether the user picks this from a list. */
function factIsPick(f: Fact): boolean {
  return f.how.kind === "pick";
}

export function agentIsPick(a: Agent, fact: string): boolean {
  const f = agentFind(a, fact);
  return f !== null && factIsPick(f);
}

/**
 * The facts the user can change that the list for this `pick` depends on. If one of them changes, there will
 * be other choices.
 */
export function agentSways(a: Agent, pick: string): readonly string[] {
  const list = mapSome(mapSome(agentFind(a, pick), factList), (name): Fact | null => agentFind(a, name));
  return (mapSome(list, factNeeded) ?? []).reduce<readonly string[]>(
    (all, fact) => agentIsOpen(a, fact) && !all.includes(fact) ? [...all, fact] : all,
    []
  );
}

export function agentWantsButton(a: Agent, fact: string): boolean {
  const f = agentFind(a, fact);
  return f !== null && factButton(f);
}

/** Whether `name` is `fact`, or needs it directly or through other facts. `fuel` limits the depth. */
export function agentLeads(a: Agent, fuel: number, name: string, fact: string): boolean {
  return agentBelow(a, fuel, [], [name]).includes(fact);
}

/** The names of the facts that this one needs directly. */
export function agentNeededBy(a: Agent, name: string): readonly string[] {
  return mapSome(agentFind(a, name), (f) => factNeeded(f)) ?? [];
}

/** `names` and everything that they need, down to `fuel` levels. `seen` has the levels above. */
export function agentBelow(
  a: Agent,
  n: number,
  seen: readonly string[],
  names: readonly string[]
): readonly string[] {
  while (true) {
    if (n === 0) return seen;
    const fuel = n - 1;
    if (names.length === 0) return seen;
    const seen2: readonly string[] = [...seen, ...names];
    n = fuel;
    seen = seen2;
    names = unseen(seen2, names.flatMap((n2) => agentNeededBy(a, n2)));
  }
}

/** A depth that is enough to reach every fact, because `needs` has no cycles. */
export function agentDepth(a: Agent): number {
  return a.facts.length + 1;
}

/** What each fact needs. Needs that don't exist are left out. */
export function agentWeb(a: Agent): readonly Links[] {
  return a.facts.map(
    (f): Links => ({ name: f.name, needs: agentNeededBy(a, f.name).filter((n) => agentFind(a, n) !== null) })
  );
}

/** Whether `name` is `fact`, or `fact` is in the list that `found` has for `name`. */
export function lists(
  found: readonly (readonly [string, readonly string[]])[],
  name: string,
  fact: string
): boolean {
  return name === fact ||
      (mapSome(found.find((x) => x[0] === name) ?? null, (x) => x[1]) ?? []).includes(fact);
}

/** Finds out for every name which of `facts` it leads to. That's faster than calling `agentLeads` for each of them. */
export function agentReach(
  a: Agent,
  facts: readonly string[]
): readonly (readonly [string, readonly string[]])[] {
  const order = webOrder(agentWeb(a));
  if (order.left.length === 0)
    return order.names.reduce<readonly (readonly [string, readonly string[]])[]>(
      (found, name): readonly (readonly [string, readonly string[]])[] => {
        const needs = agentNeededBy(a, name);
        return [[name, facts.filter((fact) => needs.some((n) => lists(found, n, fact)))], ...found];
      },
      []
    );
  return a.facts.map(
    (f): readonly [string, readonly string[]] => [
      f.name,
      facts.filter((fact) => agentLeads(a, agentDepth(a), f.name, fact))
    ]
  );
}

/** Everything in `always` that depends on a `watch` fact. */
export function agentAlerts(a: Agent): readonly string[] {
  return a.always.filter(
    (w) => a.facts.some((f) => factWatched(f) && agentLeads(a, agentDepth(a), w, f.name))
  );
}

/**
 * The names of all lookups that aren't secret. These are out of date after an act, unless it lists its own
 * `changes`.
 */
function agentVisible(a: Agent): readonly string[] {
  return a.facts.filter((f) => factWork(f) !== null && !factActs(f) && !f.secret).map((f) => f.name);
}

/** The facts that are out of date once this is done. */
export function workOutdates(w: Work, a: Agent): readonly string[] {
  return w.changes ?? agentVisible(a);
}

/**
 * Whether this matters to the user: they can ask for it, it's in `always` and isn't an act, or it's
 * reference text that needs something.
 */
function factShows(f: Fact, a: Agent): boolean {
  if (f.how.kind === "know") return f.needs.length > 0;
  return a.can.includes(f.name) || a.always.includes(f.name) && !factActs(f);
}

/** Whether `fact` is only used by acts in `always`, which run in the background. */
export function agentQuiet(a: Agent, fact: string): boolean {
  return a.always.some((w) => agentIsAct(a, w) && agentLeads(a, agentDepth(a), w, fact)) &&
      !a.facts.some((f) => factShows(f, a) && agentLeads(a, agentDepth(a), f.name, fact));
}

/** Whether the fact is secret. An unknown fact counts as secret, to be safe. */
export function agentIsSecret(a: Agent, fact: string): boolean {
  const f = agentFind(a, fact);
  return f === null || f.secret;
}
