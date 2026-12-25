import type * as core from "./core/index.ts";
import {
  act, type Agent, agent, AgentError, ask, type Call, type Condition, consent, either, type Either, type Fact, given,
  infer, know, language, limitFault, limitOf, lookup, type Maker, type Need, type Needs, pick, say, watch,
} from "./define.ts";
import { configOfKind, type KindConfig, kindOf } from "./kinds.ts";
import type { Words } from "./languages.ts";
import { agentSchema, faults } from "./schema.ts";

/*
 * An agent as plain data, which you can store, send or write by hand in JSON. It can contain everything that the
 * functions in define.ts can, except for your code. A `lookup` or an `act` calls the tool with the same name instead.
 */

/** The name of a fact, or a fact with conditions. */
type FactNeed =
  | string
  | {
    readonly fact: string;
    readonly answered?: true;
    readonly is?: unknown;
    readonly isNot?: unknown;
    readonly atMost?: number;
    readonly atLeast?: number;
  };

/** One need: the name of a fact, a fact with conditions, or an `either` with a name. */
export type NeedConfig = FactNeed | { readonly either: readonly (readonly FactNeed[])[]; readonly as: string };

interface Limited {
  readonly needs?: readonly NeedConfig[];
  readonly lasts?: number;
  readonly secret?: boolean;
}

interface Worked extends Omit<Limited, "lasts"> {
  readonly wait?: Words;
  readonly limit?: number;
  readonly tries?: number;
}

/** Reference text that can have needs, like `know`. */
export type KnowConfig = { readonly know: string; readonly text: string; readonly needs?: readonly NeedConfig[] };

/** One fact. The first field says how it's made, and the others are the options of the function with that name. */
export type FactConfig =
  | (Limited & { readonly ask: string; readonly as?: KindConfig; readonly optional?: true | Words; readonly unasked?: boolean; readonly slow?: boolean })
  | (Limited & { readonly infer: string; readonly as?: KindConfig; readonly optional?: true | Words })
  | (Limited & { readonly pick: string; readonly from: string })
  | (Worked & { readonly lookup: string; readonly refresh?: number; readonly suppose?: boolean })
  | (Worked & {
    readonly act: string;
    readonly confirm: Words | false;
    readonly button?: boolean;
    readonly done?: Words;
    readonly unsure?: Words;
    readonly changes?: readonly string[];
    readonly again?: boolean;
    readonly away?: boolean;
  })
  | (Omit<Limited, "secret"> & { readonly say: Words })
  | { readonly watch: string }
  | KnowConfig
  | (Omit<Limited, "needs"> & { readonly given: string; readonly chosen?: boolean });

/** An agent as plain data. The fields are the options of `agent`, plus `facts`, which has every fact under its name.
 * `can` and `always` only list names. */
export interface AgentConfig {
  /** The URL of the schema, for editors that check the file. Decorum ignores it. */
  readonly $schema?: string;
  readonly role: string;
  readonly languages?: readonly string[];
  readonly opening?: Words;
  readonly facts: Readonly<Record<string, FactConfig>>;
  readonly can?: readonly string[];
  readonly always?: readonly string[];
  readonly knows?: Readonly<Record<string, string | KnowConfig>>;
  readonly guidance?: readonly string[];
  readonly human?: boolean;
  readonly pace?: Partial<core.Pace>;
  readonly fillers?: readonly string[] | Readonly<Record<string, readonly string[]>>;
  readonly fallback?: Words;
  readonly bare?: boolean;
}

/** The code for a lookup or an act. It gets the same arguments as `do`. */
export type Tool = (values: any, call: Call) => unknown;

/** Your functions, each under the name of its fact, or one function that gets the name as its first argument. */
export type Tools = Readonly<Record<string, Tool>> | ((name: string, values: Record<string, unknown>, call: Call) => unknown);

/** Makes an agent from plain data. If something is wrong, it throws an `AgentError` with all the problems it found. */
export function fromConfig(config: AgentConfig, tools: Tools): Agent {
  const wrong = faults(agentSchema, config);
  if (wrong.length > 0) throw new AgentError(wrong);
  const { $schema: _, facts, can = [], always = [], knows = {}, ...rest } = config;
  const made = new Map<string, Fact<any>>();
  const making = new Set<string>();
  const problems = new Set<string>();

  const factOf = (name: string, by: string): Fact<any> => {
    const before = made.get(name);
    if (before !== undefined) return before;
    if (name === "language" && config.languages !== undefined && !Object.hasOwn(facts, name) && !Object.hasOwn(knows, name)) return language;
    const known = Object.hasOwn(facts, name) ? facts[name] : Object.hasOwn(knows, name) ? knowOf(name) : undefined;
    if (known === undefined) problems.add(`${by} refers to ${name}, which doesn't exist`);
    if (making.has(name)) problems.add(`${name} needs itself`);
    if (known === undefined || making.has(name)) return ask(name);
    making.add(name);
    const fact = make(name, known);
    making.delete(name);
    made.set(name, fact);
    return fact;
  };

  const knowOf = (name: string): KnowConfig => {
    const text = knows[name]!;
    return typeof text === "string" ? { know: name, text } : text;
  };

  const conditionsOf = (name: string, need: NeedConfig & { fact: string }, fact: Fact<any>): Condition<any>[] =>
    Object.entries(need).flatMap(([kind, x]): Condition<any>[] => {
      if (kind === "fact") return [];
      if (kind === "answered") return [{ fact, test: { kind: "known" } }];
      if (typeof x === "number" && !Number.isFinite(x)) {
        problems.add(`${name} compares ${need.fact} with ${x}, which can't be used as a value`);
        return [];
      }
      if (kind === "is" || kind === "isNot") return [{ fact, test: { kind, data: JSON.stringify(x) } }];
      const fault = limitFault(x as number);
      if (fault !== undefined) problems.add(`${name} compares ${need.fact} with ${x as number}, which can't be used as a limit. ${fault}`);
      return fault !== undefined ? [] : [{ fact, test: { kind: kind as "atMost" | "atLeast", limit: limitOf(x as number) } }];
    });

  const needsOf = (name: string, list: readonly NeedConfig[] = []): Needs => {
    const needs = new Map<string, Set<Fact<any> | Condition<any>> | Either>();
    const twice = (key: string) => problems.add(`${name} has two needs called ${key}`);
    for (const need of list) {
      if (typeof need === "object" && "either" in need) {
        if (needs.has(need.as)) twice(need.as);
        needs.set(need.as, either(...need.either.map((way) => needsOf(name, way) as Record<string, Need>)));
        continue;
      }
      const wanted = typeof need === "string" ? { fact: need } : need;
      const fact = factOf(wanted.fact, name);
      const conditions = conditionsOf(name, wanted, fact);
      const all = needs.get(wanted.fact) ?? new Set();
      if ("ways" in all) {
        twice(wanted.fact);
        continue;
      }
      // Only the name means that a no isn't enough, whatever else the list says about the fact.
      for (const x of conditions.length > 0 ? conditions : [fact]) all.add(x);
      needs.set(wanted.fact, all);
    }
    return Object.fromEntries([...needs].map(([key, x]) => [key, "ways" in x ? x : x.size === 1 ? [...x][0]! : [...x] as Condition<any>[]]));
  };

  const make = (name: string, x: FactConfig): Fact<any> => {
    const needs = { needs: needsOf(name, "needs" in x ? x.needs : []) };
    const run: Tool = (values, call) => {
      if (typeof tools === "function") return tools(name, values, call);
      return tools[name]!(values, call);
    };
    const work = <T extends Worked>({ needs: _, ...others }: T) => ({ ...others, ...needs, do: run });
    if ("ask" in x || "infer" in x) {
      const { as = "text", ...others } = x;
      const limits = { ...others, ...needs, as: kindOf(as) };
      return "ask" in x ? ask(x.ask, limits) : infer(x.infer, limits);
    }
    if ("watch" in x) return watch(x.watch);
    if ("pick" in x) {
      const list = factOf(x.from, name);
      if (Object.hasOwn(needs.needs, x.from) && needs.needs[x.from] !== list) {
        problems.add(`${name} picks from ${x.from}, so ${x.from} can't have a condition in its needs`);
        return ask(name);
      }
      return pick(x.pick, { [x.from]: list }, { ...x, ...needs });
    }
    if ("say" in x) return say(x.say, { ...x, ...needs });
    if ("know" in x) return know(x.know, x.text, needs);
    if ("given" in x) return given(x.given, x);
    if (typeof tools === "object" && !Object.hasOwn(tools, name)) problems.add(`${name} has no tool`);
    if ("lookup" in x) return lookup(x.lookup, work(x));
    const { changes, ...others } = work(x);
    return act(x.act, { ...others, ...(changes && { changes: changes.map((c) => factOf(c, name)) }) });
  };

  const all = (names: readonly string[], by: string) => Object.fromEntries(names.map((name) => [name, factOf(name, by)]));
  const top = { can: all(can, "can"), always: all(always, "always") };
  for (const name of Object.keys(knows)) if (typeof knows[name] === "object") factOf(name, "knows");
  // A text that something else has used by now is the same fact.
  const texts = Object.fromEntries(Object.entries(knows).map(([name, x]) => [name, made.get(name) ?? x as string]));
  const options = { ...rest, ...top, knows: texts };
  for (const name of Object.keys(facts)) {
    if (Object.hasOwn(knows, name)) problems.add(`${name} is used for both a fact and a text`);
    if (!made.has(name)) problems.add(`nothing uses ${name}`);
  }
  if (problems.size > 0) throw new AgentError([...problems]);
  return agent(options);
}

/** Turns an agent into plain data, without your functions. It throws an `AgentError` if something only works in code, such
 * as a kind of your own. */
export function toConfig({ options, makers, spec }: Agent): AgentConfig {
  const { can, always, knows = {}, pace, languages = [], ...rest } = options;
  const nameOf = new Map([...makers].map(([name, maker]) => [maker as Fact<any>, name]));
  const problems: string[] = [];

  const needOf = ([name, need]: [string, Need | Either]): NeedConfig[] =>
    "ways" in need ? [{ either: need.ways.map((way) => Object.entries(way).flatMap(factNeed)), as: name }] : factNeed([name, need]);

  const factNeed = ([name, need]: [string, Need]): FactNeed[] => {
    const conditions = (Array.isArray(need) ? need : [need]) as readonly (Fact<any> | Condition<any>)[];
    return conditions.reduce<FactNeed[]>((all, x) => {
      if (!("test" in x)) return [...all, name];
      const { kind, ...more } = x.test as core.Test & { data?: string; limit?: number };
      const value = kind === "known" ? true : more.data !== undefined ? JSON.parse(more.data) as unknown : more.limit! / 10_000;
      const key = kind === "known" ? "answered" : kind;
      const last = all.at(-1);
      // Different conditions on one fact share an entry. Two of the same kind, such as two `isNot`, don't fit into one.
      if (typeof last === "object" && !(key in last)) return [...all.slice(0, -1), { ...last, [key]: value } as FactNeed];
      return [...all, { fact: name, [key]: value } as FactNeed];
    }, []);
  };

  const configOf = (name: string, { about, made, needs, lasts, secret, optional, unasked, slow }: Maker): FactConfig => {
    const entries = Object.entries(needs).filter(([key]) => !(made.how === "pick" && key === made.list));
    const limits = {
      ...(entries.length > 0 && { needs: entries.flatMap(needOf) }),
      ...(lasts !== undefined && { lasts }),
      ...(secret && { secret }),
    };
    switch (made.how) {
      case "ask": {
        const config = configOfKind(made.kind);
        if (config === undefined) problems.push(`${name} has a custom kind, which only works in code. Use one of the built-in kinds`);
        return {
          [made.guess ? "infer" : "ask"]: about, ...(config !== "text" && { as: config }), ...limits,
          ...(optional !== undefined && { optional }), ...(unasked && { unasked }), ...(slow && { slow }),
        } as FactConfig;
      }
      case "pick":
        return { pick: about, from: made.list, ...limits };
      case "say":
        return { say: made.line, ...limits };
      case "know":
        return { know: about, text: made.text, ...limits };
      case "watch":
        return { watch: about };
      case "given":
        return { given: about, ...limits, ...(made.chosen && { chosen: true }) };
      case "confirm":
        throw new Error("the confirm line of an act has no entry of its own");
      case "run": {
        const { wait, limit, tries } = made.work;
        const { lasts: refresh, ...others } = limits;
        const work = { ...others, ...(wait && { wait }), ...(limit !== undefined && { limit }), ...(tries !== undefined && { tries }) };
        if (!made.act) return { lookup: about, ...work, ...(refresh !== undefined && { refresh }), ...(!made.suppose && { suppose: false }) };
        const yes = (needs[consent] as Maker | undefined)?.made;
        const asked = yes?.how === "confirm" ? yes : undefined;
        return {
          act: about, ...work, confirm: asked?.line ?? false, ...(asked?.button && { button: true }),
          ...(made.done !== "" && { done: made.done }), ...(made.unsure !== "" && { unsure: made.unsure }), ...(made.work.again && { again: true }), ...(made.away && { away: true }),
          ...(made.changes && { changes: made.changes.map((f) => nameOf.get(f)!) }),
        };
      }
    }
  };

  const texts = new Set(Object.keys(knows));
  const facts = Object.fromEntries([...makers].flatMap(([name, maker]) =>
    name === "today" || (name === "language" && languages.length > 0) || texts.has(name) || maker.made.how === "confirm" ? [] : [[name, configOf(name, maker)]]));
  if (problems.length > 0) throw new AgentError(problems);
  const config: AgentConfig = {
    ...rest,
    ...(languages.length > 0 && { languages }),
    facts,
    ...(spec.can.length > 0 && { can: spec.can }),
    ...(spec.always.length > 0 && { always: spec.always }),
    ...(texts.size > 0 && {
      knows: Object.fromEntries(Object.entries(knows).map(([name, x]) =>
        [name, typeof x === "string" ? x : configOf(name, x as Maker) as KnowConfig])),
    }),
    ...(pace && { pace }),
  };
  // Code can do a few things that plain data can't, such as a limit of Infinity.
  fromConfig(JSON.parse(JSON.stringify(config)) as AgentConfig, () => undefined);
  return config;
}
