import type { Frozen } from "./frozen.ts";

/*
 * Agents as drafts, the way builders send them: every fact has a number, and each need is a name with a number. The form is described in
 * README.functions.md. Here a draft is turned into an agent with the functions of the frozen TypeScript, and back.
 */

export type Id = number | "language";
export interface DraftNeed {
  readonly name: string;
  readonly fact?: Id;
  readonly all?: readonly object[];
  readonly either?: readonly (readonly DraftNeed[])[];
}
export type DraftFact = { readonly id: number; readonly needs?: readonly DraftNeed[]; readonly from?: readonly { readonly name: string; readonly fact: Id }[]; readonly changes?: readonly Id[] } & Record<string, any>;
interface Named {
  readonly name: string;
  readonly fact?: Id;
  readonly text?: string;
}
export type Draft = { readonly facts: readonly DraftFact[]; readonly can?: readonly Named[]; readonly always?: readonly Named[]; readonly knows?: readonly Named[] } & Record<string, any>;

const isCustom = (as: unknown): as is { custom: string } => typeof as === "object" && as !== null && "custom" in as;
/** A kind whose code runs in the adapter. Here it reads nothing. */
export const customKind = (hint: string) => ({ hint, read: () => undefined });
const conditionNames = ["answered", "is", "isNot", "atMost", "atLeast"];
const nothing = () => undefined;
const words = () => "";

/** Makes the agent with the functions that a user would call. */
export function fromDraft({ define, kinds }: Frozen, { facts, can, always, knows, ...rest }: Draft): any {
  const drafts = new Map(facts.map((fact) => [fact.id, fact]));
  const made = new Map<number, any>();
  /** Facts that are being made. If one needs itself, it's put in its place at the end, once it exists. */
  const making = new Set<Id>();
  const late: (() => void)[] = [];

  const factOf = (id: Id): any => {
    if (id === "language") return define.language;
    if (!made.has(id)) {
      const draft = drafts.get(id);
      if (draft === undefined) throw new Error(`the draft has no fact ${id}`);
      made.set(id, make(draft));
    }
    return made.get(id);
  };

  /** Puts a fact, or a fact with a condition, into an object or a list. */
  const put = (into: any, key: string | number, { fact: id, ...entry }: Record<string, any>): void => {
    const set = () => {
      const fact = factOf(id as Id);
      const name = conditionNames.find((x) => x in entry);
      into[key] = name === undefined ? fact : name === "answered" ? define.answered(fact) : define[name](fact, entry[name]);
    };
    if (!making.has(id as Id)) return set();
    into[key] = undefined; // The order of the names counts.
    late.push(set);
  };

  const needsOf = (needs: readonly DraftNeed[]): Record<string, any> => {
    const into: Record<string, any> = {};
    for (const need of needs) {
      if (need.either !== undefined) into[need.name] = define.either(...need.either.map(needsOf));
      else if (need.all !== undefined) need.all.forEach((x, i) => put((into[need.name] ??= []), i, x));
      else put(into, need.name, need);
      if (need.all?.length === 0) into[need.name] = [];
    }
    return into;
  };

  const make = (draft: DraftFact): any => {
    const { id, needs: list, as, from, changes: changed, text, ...x } = draft;
    making.add(id);
    const needs = needsOf(list ?? []);
    const lists: Record<string, any> = {};
    for (const one of from ?? []) put(lists, one.name, { fact: one.fact });
    const changes: any[] = [];
    changed?.forEach((fact, i) => put(changes, i, { fact }));
    making.delete(id);
    const options = { ...x, ...(list !== undefined && { needs }), ...(as !== undefined && { as: isCustom(as) ? customKind(as.custom) : kinds.kindOf(as) }) };
    const work = { ...options, do: nothing, ...(text === true && { text: words }), ...(changed !== undefined && { changes }) };
    const maker = makerOf(x, options, work, lists, text);
    // Some functions copy the needs.
    late.push(() => void Object.assign(maker.needs, needs, from && lists));
    return maker;
  };

  const makerOf = (x: Record<string, any>, options: object, work: object, lists: object, text: unknown): any => {
    if ("ask" in x) return define.ask(x["ask"], options);
    if ("infer" in x) return define.infer(x["infer"], options);
    if ("watch" in x) return define.watch(x["watch"]);
    if ("pick" in x) return define.pick(x["pick"], lists, options);
    if ("say" in x) return define.say(x["say"], options);
    if ("know" in x) return define.know(x["know"], text, options);
    if ("given" in x) return define.given(x["given"], options);
    if ("lookup" in x) return define.lookup(x["lookup"], work);
    return define.act(x["act"], work);
  };

  const all = (list: readonly Named[]) => Object.fromEntries(list.map(({ name, fact, text }) => [name, fact === undefined ? text : factOf(fact)]));
  const options = { ...rest, ...(can && { can: all(can) }), ...(always && { always: all(always) }), ...(knows && { knows: all(knows) }) };
  for (const add of late) add();
  return define.agent(options);
}

/** The draft of an agent in code: `options` is what's passed to `agent`. Facts get their numbers in the order in which they're found. */
export function draftOf({ define, kinds }: Frozen, { can, always, knows, ...rest }: Record<string, any>): Draft {
  const ids = new Map<any, number>();
  const facts: DraftFact[] = [];

  const idOf = (maker: any): Id => {
    if (maker === define.language) return "language";
    const before = ids.get(maker);
    if (before !== undefined) return before;
    const id = ids.size + 1;
    ids.set(maker, id);
    const place = facts.push(undefined as never) - 1;
    facts[place] = { id, ...entryOf(maker) };
    return id;
  };

  const conditionOf = (x: any) => {
    if (!("test" in x)) return { fact: idOf(x) };
    const { kind, data, limit } = x.test;
    return { fact: idOf(x.fact), ...(kind === "known" ? { answered: true } : data !== undefined ? { [kind]: JSON.parse(data) } : { [kind]: limit / 10_000 }) };
  };

  const needsOf = (needs: Record<string, any>): DraftNeed[] => Object.entries(needs).map(([name, need]) => {
    if ("ways" in need) return { name, either: need.ways.map(needsOf) };
    return Array.isArray(need) ? { name, all: need.map(conditionOf) } : { name, ...conditionOf(need) };
  });

  const entryOf = ({ about, made, needs, lasts, secret, optional, unasked, slow }: any): Record<string, unknown> => {
    const list = made.how === "pick" ? Object.entries(needs).filter(([name]) => name !== made.list) : Object.entries(needs);
    const limits = {
      ...(list.length > 0 && { needs: needsOf(Object.fromEntries(list) as Record<string, any>) }), ...(lasts !== undefined && { lasts }), ...(secret && { secret }),
    };
    switch (made.how) {
      case "ask": {
        const config = kinds.configOfKind(made.kind) ?? { custom: made.kind.hint };
        return {
          [made.guess ? "infer" : "ask"]: about, ...(config !== "text" && { as: config }), ...limits, ...(optional !== undefined && { optional }),
          ...(unasked && { unasked }), ...(slow && { slow }),
        };
      }
      case "pick": return { pick: about, from: [{ name: made.list, fact: idOf(needs[made.list]) }], ...limits };
      case "say": return { say: made.line, ...limits };
      case "know": return { know: about, text: made.text, ...limits };
      case "watch": return { watch: about };
      case "given": return { given: about, ...limits, ...(made.chosen && { chosen: true }) };
      default: {
        const { wait, limit, tries, refresh, suppose, again, text, confirm, button } = made.work;
        const { lasts: _, ...others } = limits;
        const work = {
          ...others, ...(wait !== undefined && { wait }), ...(limit !== undefined && { limit }), ...(tries !== undefined && { tries }), ...(text && { text: true }),
        };
        if (!made.act) return { lookup: about, ...work, ...(refresh !== undefined && { refresh }), ...(suppose !== undefined && { suppose }) };
        return {
          act: about, ...work, confirm, ...(button && { button }), ...(made.done !== "" && { done: made.done }), ...(made.unsure !== "" && { unsure: made.unsure }),
          ...(again && { again }), ...(made.away && { away: true }), ...(made.changes && { changes: made.changes.map(idOf) }),
        };
      }
    }
  };

  const all = (list: Record<string, any>): Named[] => Object.entries(list).map(([name, x]) => (typeof x === "string" ? { name, text: x } : { name, fact: idOf(x) }));
  // The same order as in `agent`.
  const draft = { ...(always && { always: all(always) }), ...(can && { can: all(can) }), ...(knows && { knows: all(knows) }) };
  return { ...rest, facts, ...draft };
}

/** A built-in kind that takes the place of a custom one for a moment. It has to accept these values, because `fromConfig` checks the conditions
 * on built-in kinds, but not on custom ones. */
const standIn = (values: readonly unknown[]): unknown => {
  if (values.some((x) => typeof x === "number")) return "number";
  if (values.some((x) => typeof x === "boolean")) return "yesNo";
  return { oneOf: ["-", ...values.filter((x) => typeof x === "string" && x.trim() !== "")] };
};

/** The values in the conditions on a fact, anywhere in plain data. */
const comparedWith = (x: unknown, fact: string): unknown[] => {
  if (typeof x !== "object" || x === null) return [];
  const { fact: named, answered: _, ...conditions } = x as Record<string, unknown>;
  return [...(named === fact ? Object.values(conditions) : []), ...Object.values(x).flatMap((y) => comparedWith(y, fact))];
};

const fieldsWithout = (entry: object, names: readonly string[]) => Object.fromEntries(Object.entries(entry).filter(([name]) => !names.includes(name)));

/** Makes an agent from plain data that can have a `custom` kind, and `text: true` where code gives the text of a result. */
export function fromNamed({ config: { fromConfig }, define }: Frozen, config: any, tools?: unknown): any {
  const customs = new Map<string, string>();
  const texts: string[] = [];
  const facts = typeof config?.facts === "object" && config.facts !== null && Object.fromEntries(Object.entries<any>(config.facts).map(([name, x]) => {
    if (isCustom(x?.as) && typeof x.as.custom === "string") {
      customs.set(name, x.as.custom);
      return [name, { ...x, as: standIn(comparedWith(config, name)) }];
    }
    if (x?.text !== true) return [name, x];
    texts.push(name);
    return [name, fieldsWithout(x, ["text"])];
  }));
  const agent = fromConfig(facts ? { ...config, facts } : config, tools ?? nothing);
  if (customs.size === 0 && texts.length === 0) return agent;
  for (const [name, hint] of customs) agent.makers.get(name).made.kind = customKind(hint);
  for (const name of texts) agent.makers.get(name).made.work.text = words;
  return define.agent(agent.options);
}

/** The agent as plain data, with the same additions. */
export function toNamed({ config: { toConfig }, kinds }: Frozen, agent: any): any {
  const customs = new Map<string, string>();
  const texts: string[] = [];
  const back: (() => void)[] = [];
  const makers = [...agent.makers.values()];
  for (const [name, maker] of agent.makers) {
    const { made } = maker;
    if (made.how === "run" && made.work.text) texts.push(name);
    if (made.how !== "ask" || kinds.configOfKind(made.kind) !== undefined) continue;
    const { kind } = made;
    customs.set(name, kind.hint);
    back.push(() => void (made.kind = kind));
    const tests = makers.flatMap(({ needs }: any) => Object.values(needs)).flatMap((need: any) => ("ways" in need ? need.ways.flatMap(Object.values) : need)).flat();
    made.kind = kinds.kindOf(standIn(tests.filter((x) => x.fact === maker && "test" in x).map(({ test }) => (test.data === undefined ? test.limit : JSON.parse(test.data)))));
  }
  try {
    const config = toConfig(agent);
    for (const [name, custom] of customs) config.facts[name].as = { custom };
    for (const name of texts) config.facts[name].text = true;
    return config;
  } finally {
    for (const undo of back) undo();
  }
}

/** What a shell needs besides the compiled agent: how to read values, what to pass to code, and which facts have code of their own. */
export function setupOf({ kinds }: Frozen, agent: any) {
  const makers = [...agent.makers] as [string, any][];
  const runs = makers.filter(([, { made }]) => made.how === "run");
  const labelsOf = ({ needs }: any) => Object.entries<any>(needs).flatMap(([name, need]) => ("ways" in need ? [[name, need.ways.map((way: object) => Object.keys(way))]] : []));
  return {
    kinds: makers.flatMap(([name, { made }]) => (made.how === "ask" ? [[name, kinds.configOfKind(made.kind) ?? { custom: made.kind.hint }, made.kind.hint]] : [])),
    labels: runs.map(([name, maker]) => [name, labelsOf(maker)]).filter(([, labels]) => labels!.length > 0),
    texts: runs.flatMap(([name, { made }]) => (made.work.text ? [name] : [])),
    again: runs.flatMap(([name, { made }]) => (made.work.again ? [name] : [])),
    away: runs.flatMap(([name, { made }]) => (made.away ? [name] : [])),
  };
}
