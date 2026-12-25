import { fromNamed } from "./drafts.ts";
import { carryOut, type Code, withChoices } from "./code.ts";
import type { Frozen } from "./frozen.ts";
import { type Case, cases, failure, type Part, randomCases } from "./lines.ts";
import type { Random } from "./random.ts";
import { type Entry, startOf, wander } from "./wander.ts";
import { start, type World } from "./world.ts";

/*
 * What can be found out from the log of a conversation, and evals: the user who is played by a model, the answers in place of code, the
 * judge, and whole runs.
 */

/** What a model does in one call. */
interface Reply {
  readonly after?: number;
  readonly say?: string;
  readonly note?: unknown;
  readonly fails?: string;
  readonly declines?: true;
  /** It never says anything more. */
  readonly silent?: true;
}

/** Answers call after call from a list, and writes down when it's asked. */
function scripted({ model: { Declined } }: Frozen, world: World, who: string, replies: readonly Reply[], calls: object[], full: boolean) {
  const left = [...replies];
  return {
    async *reply({ prompt }: any) {
      calls.push({ at: world.at, to: who, ...(full && { prompt }) });
      const next = left.shift();
      if (next === undefined) throw new Error("the script has ended");
      const { after, say, note, fails, declines, silent } = next;
      if (after !== undefined) await world.after(after);
      if (say !== undefined) yield { kind: "text", text: say };
      if (silent) await new Promise(() => {});
      if (fails !== undefined) throw new Error(fails);
      if (declines) throw new Declined();
      yield { kind: "spoken" };
      if (note !== undefined) yield { kind: "note", input: note };
    },
  };
}

const taking = <T>(list: readonly T[], what: string) => {
  const left = [...list];
  return (): T => {
    if (left.length === 0) throw new Error(`there is no ${what} left`);
    return left.shift()!;
  };
};

interface Run {
  readonly config: unknown;
  /** What the code of the agent does, for each tool one after the other. The last one is repeated. */
  readonly code?: Readonly<Record<string, readonly Code[]>>;
  readonly evals: readonly (Record<string, any> & { readonly config?: unknown })[];
  readonly options?: object;
  readonly model: readonly Reply[];
  readonly reads?: readonly string[];
  readonly watches?: readonly object[];
  readonly person?: readonly Reply[];
  readonly judge?: readonly Reply[];
}

/** The functions of an agent from a list of what they do. */
const toolsOf = (frozen: Frozen, world: World, code: Readonly<Record<string, readonly Code[]>> = {}) => {
  const left = Object.fromEntries(Object.entries(code).map(([name, all]) => [name, [...all]]));
  return async (tool: string) => {
    const all = left[tool] ?? [];
    const next = (all.length > 1 ? all.shift() : all[0]) ?? {};
    if (next.after) await world.after(next.after);
    return carryOut(frozen, next);
  };
};

async function runEvals(frozen: Frozen, world: World, { config, code, evals, options, model, reads = [], watches, person, judge }: Run) {
  const calls: object[] = [];
  const make = (from: unknown) => () => fromNamed(frozen, from, toolsOf(frozen, world, code));
  const read = taking(reads, "reading"), watch = taking(watches ?? [], "sighting");
  const outcomes = new Map<object, object>();
  const all = evals.map(({ config: own, ...one }) => {
    const full = {
      ...one, ...(own !== undefined && { agent: make(own) }),
      check: ({ done, known, handedOver, talk }: any) => {
        const acts = Object.keys(known).length === 0 ? [] : talk.spec.facts.filter(({ how }: any) => how.kind === "run" && how.work.act).map(({ name }: any) => name);
        outcomes.set(full, { known, handedOver, done: Object.fromEntries(acts.map((act: string) => [act, done(act)])) });
      },
    };
    return full;
  });
  const trials = await frozen.evals.evaluate(make(config), all, {
    ...options,
    model: {
      ...scripted(frozen, world, "model", model, calls, false),
      read: async (exchange: object) => (calls.push({ at: world.at, to: "reader", exchange }), read()),
      ...(watches && { watch: async (lookout: object) => (calls.push({ at: world.at, to: "watcher", lookout }), watch()) }),
    },
    ...(person && { person: scripted(frozen, world, "person", person, calls, true) }), ...(judge && { judge: scripted(frozen, world, "judge", judge, calls, true) }),
    onTrial: ({ eval: one }: any) => calls.push({ at: world.at, trial: one.name }),
  });
  return { calls, trials: trials.map(({ eval: one, talk: _, ...trial }: any) => ({ name: one.name, ...trial, ...outcomes.get(one) })) };
}

export const evals: Part = {
  table: (frozen, world) => {
    const { claims, clock, conversation, delays, explain, players, store, transcript } = frozen;
    const standIns = frozen["stand-ins"];
    return {
      /** `explain` lists how many entries of the log count for each explanation. */
      "log.read": ({ spec, log, claims: all, explain: at }) => ({
        transcript: transcript.transcript(spec, log), delays: delays.delays(spec, log), wrong: claims.wrongIn(all, spec, log),
        explained: at.map((n: number) => explain.explain(spec, conversation.replay(spec, log.slice(0, n)))),
      }),
      "claims.match": ({ pairs }) => pairs.map(([expected, actual]: [unknown, unknown]) => claims.matches(expected, actual)),
      "tools.answers": async ({ config, tools, calls }) => {
        const missing: string[] = [];
        const agent = standIns.withStandIns(fromNamed(frozen, config), tools, (tool: string) => missing.push(tool));
        const all = [];
        for (const { tool, values, stops } of calls) {
          const began = world.at;
          const stop = new AbortController();
          if (stops !== undefined) setTimeout(() => stop.abort(), stops);
          const { made } = agent.makers.get(tool);
          const result = await made.work.do(withChoices(frozen, values), { key: "k", signal: stop.signal }).then((x: unknown) => () => x, (error: unknown) => () => { throw error; });
          let out: object;
          try {
            out = frozen.define.outcomeOf(result(), made.act, agent.options.languages, made.work.text);
          } catch (error) {
            out = frozen.define.isNo(error) ? frozen.define.refusal(error) : failure(error);
          }
          all.push({ took: world.at - began, outcome: out });
        }
        return { all, missing };
      },
      "eval.play": async ({ who, spec, log, model }) => {
        const calls: object[] = [];
        const state = conversation.replay(spec, log);
        const known = state.known.filter((k: any) => frozen.core.look(state.known, k.fact) !== null);
        return players.play(scripted(frozen, world, "person", model, calls, true), who, { spec, state, known }).then((text: string) => ({ calls, at: world.at, text }), (error: unknown) => ({ calls, at: world.at, ...failure(error) }));
      },
      "eval.judge": async ({ statement, lines, model }) => {
        const calls: object[] = [];
        return { verdict: await players.confirm(scripted(frozen, world, "judge", model, calls, true), statement, lines), at: world.at, calls };
      },
      "eval.verdicts": ({ answers }) => Promise.all(answers.map((say: string) => players.confirm(scripted(frozen, world, "judge", [{ say }, { say }], [], false), "x", []))),
      "eval.run": (run: Run) => runEvals(frozen, world, run),
      "store.version": ({ spec }) => store.versionOf({ spec }),
      "store.steps": async ({ steps }) => {
        const all = store.memoryStore({ now: () => world.now });
        const out = [];
        for (const { after, create, append, load } of steps) {
          if (after) await world.after(after);
          if (create) out.push((await all.create(create.id, create.about)) ?? null);
          else if (append) out.push(await all.append(append.id, append.entries, append.from));
          else out.push((await all.load(load)) ?? null);
        }
        return out;
      },
      /** `set` is a timer by its name, which can set another one or cancel one when it rings. */
      "clock.steps": async ({ now, steps }) => {
        const fake = new clock.FakeClock(now);
        const out: object[] = [];
        const cancels = new Map<string, () => void>();
        const act = ({ set, cancel }: any): void => {
          if (cancel !== undefined) cancels.get(cancel)?.();
          if (set !== undefined) cancels.set(set.name, fake.at(set.at, () => {
            out.push({ rings: set.name, now: fake.now() });
            set.then?.forEach(act);
          }));
        };
        for (const step of steps) {
          act(step);
          if (step.sleep !== undefined) void fake.sleep(step.sleep).then(() => out.push({ woke: step.sleep, now: fake.now() }));
          if (step.pass === undefined) continue;
          await fake.pass(step.pass);
          out.push({ passed: step.pass, now: fake.now() });
        }
        return out;
      },
      "rehearse": (input) => rehearse(frozen, world, input),
    };
  },

  cases: async (frozen, r, much) => [
    ...await logCases(frozen, r, much),
    ...cases("claims.match", [{ pairs: matchPairs }]),
    ...cases("tools.answers", standInCases),
    ...await playerCases(frozen, r, much),
    ...cases("eval.run", runs()),
    ...randomCases("eval.run", randomRuns(r, much)),
    ...cases("rehearse", rehearsals()),
    ...cases("store.version", [{ spec: fromNamed(frozen, inn).spec }, { spec: { b: 1, a: "é👋", c: [null, 0.1] } }]),
    ...cases("store.steps", storeSteps),
    ...cases("clock.steps", clockSteps),
  ],
};

/** An agent that uses everything that a log can show. */
const vault = {
  role: "x", opening: "Hello.", human: true, can: ["cancel", "pay", "articles", "contract", "connect", "count"], always: ["notice", "log", "warn"],
  facts: {
    phone: { ask: "their phone number", lasts: 40_000 }, pin: { ask: "their PIN", secret: true, lasts: 60_000 }, customer: { lookup: "the customer", needs: ["phone", "pin"], secret: true, tries: 3, wait: "Let me look you up." },
    visits: { lookup: "their visits", needs: ["customer"], refresh: 30_000 }, visit: { pick: "the visit", from: "visits" }, amount: { ask: "the amount", as: "number" }, approval: { given: "the approval" }, topic: { infer: "the topic" }, notice: { say: "This call is recorded." },
    message: { ask: "a message", optional: "no message" }, cancel: { act: "cancel a visit", needs: ["customer", "visit", "message"], confirm: "Cancel {visit}, {message}?", done: "I cancelled {visit}.", unsure: "Was {visit} cancelled?" },
    pay: { act: "pay", needs: ["phone", { either: [["approval"], [{ fact: "amount", atMost: 5 }]], as: "allowed" }, "amount"], confirm: "Pay {amount}, {phone}?", button: true, done: "Paid {amount}." }, articles: { lookup: "articles", needs: ["topic"] },
    code: { ask: "the code on their card", secret: true, needs: ["customer"] }, contract: { know: "the contract", text: "Only for some.", needs: ["code"] }, log: { act: "log the call", needs: ["topic"], confirm: false, changes: [] },
    connect: { act: "connect them", needs: ["topic"], confirm: false, away: true }, gas: { watch: "they smell gas" }, warn: { say: "Leave the building.", needs: ["gas"] }, count: { act: "count", needs: ["articles"], confirm: false, again: true },
  },
};
const interpreter = {
  role: "x", languages: ["en", "es"], opening: { en: "Hello.", es: "Hola." }, fallback: { en: "Sorry?", es: "¿Cómo?" }, fillers: { en: ["One moment."], es: ["Un momento."] }, can: ["cancel"],
  facts: {
    day: { ask: "the day", lasts: 60_000 }, note: { ask: "a message", optional: { en: "no message", es: "nada" } }, visits: { lookup: "their visits", needs: ["day"], wait: { en: "I look at {day}.", es: "Miro {day}." } }, visit: { pick: "the visit", from: "visits" },
    notice: { say: { en: "Visits on {day} cost something.", es: "Las visitas de {day} cuestan algo." }, needs: ["day"] },
    cancel: { act: "cancel a visit", needs: ["visit", "day", "note", "notice"], confirm: { en: "Cancel {visit} on {day}, {note}?", es: "¿Cancelo {visit} de {day}, {note}?" }, done: { en: "I cancelled {visit}.", es: "He cancelado {visit}." } },
  },
};

/** Short logs for what random ones rarely have. Each event can depend on the state before it, and every state is explained. */
function writtenLogs(frozen: Frozen): Case[] {
  const { core, text: { plain } } = frozen;
  const value = (data: unknown, text = String(data)) => core.makeValue({ data: JSON.stringify(data), text, number: typeof data === "number" ? data * 10_000 : null });
  const said = (text: string) => ({ kind: "said", text, plain: plain(text), seen: null });
  const today = { kind: "told", fact: "today", value: value("2026-12-22", "Tuesday, December 22, 2026") }, begin = { kind: "begin" };
  const call = (s: any): number => s.thought?.id ?? 0;
  const spoke = (text: string) => (s: any) => ({ kind: "spoke", call: call(s), text }), noted = (notes: object) => (s: any) => ({ kind: "noted", call: call(s), notes: core.makeNotes(notes) }), over = (s: any) => ({ kind: "thought", call: call(s) });
  const ran = (outcome: object) => (s: any) => ({ kind: "ran", run: s.runs[0]?.id ?? 0, outcome }), ok = (data: unknown, text?: string) => ran({ kind: "ok", value: value(data, text) });
  const heard = (s: any) => ({ kind: "heard", id: s.talk.findLast((t: any) => t.who === "agent" && t.hearing === "saying")?.id ?? 0 }), cut = (text: string) => (s: any) => ({ kind: "cut", id: s.talk.findLast((t: any) => t.who === "agent")?.id ?? 0, text });
  const gone = { kind: "gone", atOnce: false }, tick = { kind: "tick" }, speaking = { kind: "speaking" };
  const weather = { role: "x", can: ["weather"], always: ["weather"], facts: { weather: { lookup: "the weather" } } };
  const order = { role: "x", human: true, can: ["order"], facts: { size: { ask: "the size" }, note: { ask: "a note", optional: "no note" }, order: { act: "order", needs: ["size", "note"], confirm: "A {size} one, {note}?", done: "Ordered." } } };
  const bell = { role: "x", can: ["ring"], facts: { ring: { act: "ring the bell", confirm: false } } };
  const notice = { role: "x", always: ["notice"], facts: { notice: { say: "This call is recorded." } } };
  const hidden = { role: "x", can: ["order"], facts: { size: { ask: "the size" }, note: { ask: "a note", optional: "no note", unasked: true, needs: ["size"] }, mood: { infer: "their mood", optional: "no mood" }, order: { act: "order", needs: ["note", "mood"], confirm: "{note}, {mood}?" } } };
  const priced = { role: "x", can: ["order"], facts: { size: { ask: "the size" }, price: { lookup: "the price", needs: ["size"] }, note: { ask: "a note", optional: "no note", unasked: true }, order: { act: "order", needs: ["price", "note"], confirm: "{price}, {note}?" } } };
  const later = { role: "x", can: ["order", "connect", "help"], facts: { size: { ask: "the size" }, price: { lookup: "the price", needs: ["size"] }, note: { ask: "a note", optional: "no note" }, order: { act: "order", needs: ["price", "note"], confirm: "{price}, {note}?" }, mood: { infer: "their mood" }, connect: { act: "connect", away: true, needs: ["mood"], confirm: false }, help: { act: "help", away: true, confirm: false } } };
  const tables = { role: "x", always: ["tables", "gas"], can: ["go"], facts: { gas: { watch: "they smell gas" }, tables: { lookup: "free tables" }, table: { pick: "the table", from: "tables" }, pin: { ask: "their PIN", secret: true }, go: { act: "go", needs: ["pin", "table"], confirm: false } } };
  const tip = { role: "x", can: ["tip", "wave"], facts: { amount: { ask: "how much" }, tip: { act: "tip", needs: ["amount"], confirm: "{amount}?" }, wave: { act: "wave", confirm: false } } };
  const both = { role: "x", can: ["ring", "knock"], facts: { ring: { act: "ring", confirm: false }, knock: { act: "knock", confirm: false } } };
  const choices = frozen.define.outcomeOf(new frozen.define.Choices([{ value: { id: 1 }, text: "6 PM" }, { value: "late", text: "8:30 PM" }]), false, undefined);
  const fact = (name: string, text: string) => ({ fact: name, value: value(text), quote: plain(text) });
  const ordering = [today, begin, said("A small one"), spoke("Sure."), noted({ want: ["order"], facts: [fact("size", "small")] }), over, heard];
  const press = (s: any) => ({ kind: "pressed", yes: true, turn: s.question?.turn ?? 0 }), no = ran({ kind: "no", reason: "it is broken", tell: "", stale: [], free: false });
  const tipping = [today, begin, ...["5", "6"].flatMap((amount) => [said(`A tip of ${amount}`), noted({ want: ["tip"], facts: [fact("amount", amount)] }), over, heard, press, ok(true, "yes"), heard]), tick];
  const ending = { ends: "agent" };
  const all: [config: object, events: (object | ((s: any) => object))[], claims: object[]][] = [
    [weather, [], [ending, { says: "" }, { order: ["today"] }]],
    [weather, [today, begin, said("Hello?"), spoke("One. Two"), ok("sunny"), spoke(" things. Three"), speaking, cut("One. Two"), { ...gone, atOnce: true }], [{ says: "One. Two" }, { ends: "person" }]],
    [weather, [today, begin, said("Hello?"), spoke("One."), ok("sunny"), spoke(" Two."), over, speaking, cut("One. Two."), said("And?")], []],
    [weather, [today, begin, said("Hello?"), spoke("One."), ok("sunny"), spoke(" Two."), over, speaking, cut("")], []],
    [weather, [today, begin, said("Hello?"), spoke("One is here."), gone, said("Bye then"), said("👍"), said(" "), gone, ran({ kind: "broke", reason: "something went wrong" }), tick], []],
    [order, [...ordering, said("Nothing else"), noted({ without: [{ fact: "note", quote: "nothing else" }] }), over, heard, (s: any) => ({ kind: "pressed", yes: true, turn: s.question?.turn ?? 0 }), ok(true, "yes"), heard, said("Thanks, bye"), spoke("Bye."), noted({ bye: "bye" }), over, heard, tick],
      [{ done: "order", values: { note: null } }, { done: "order", times: 0 }, { done: "order", times: 2, values: { size: "SMALL" } }, { notDone: "order" }, { fact: "orderAgreed" }, { fact: "note", is: "no note" }, ending]],
    [order, [...ordering, said("Nothing else"), noted({ without: [{ fact: "note", quote: "nothing else" }] }), over, heard, { kind: "pressed", yes: true, turn: 99 }, (s: any) => ({ kind: "pressed", yes: false, turn: s.question?.turn ?? 0 }), noted({ human: true }), over], [{ done: "order", times: 3 }, { ends: "transferred" }]],
    [order, [...ordering, gone, tick, tick], [{ notDone: "order" }]], [order, [today, begin, { kind: "finish", text: "We close now." }, heard, said("Oh")], [{ ends: "limit" }, ending]],
    [notice, [today, begin, gone, gone, tick], [{ fact: "notice" }]], [notice, [today, speaking, begin, said("Hm"), heard, tick], []], [hidden, [today, begin, said("Order it"), noted({ want: ["order"] }), over, gone, tick], []],
    [priced, [today, begin, said("Order a big one"), noted({ want: ["order"], facts: [fact("size", "big")] }), ran({ kind: "no", reason: "nothing was found", tell: "", stale: [], free: false }), over, tick], []],
    ...[[{ done: "tip", values: { amount: "5" } }, { done: "tip", values: { amount: 6 } }], [{ done: "tip", values: { amount: "5" } }], [{ done: "tip", times: 2 }, { done: "tip", times: 1 }, { notDone: "tip" }], [{ done: "tip", values: { amount: "5" } }, { done: "wave", times: 0 }]].map((claims) => [tip, tipping, claims] as [object, typeof tipping, object[]]),
    [tip, [today, begin, said("Hi"), spoke("One\n two.  Three "), over, speaking, cut("One\n two. ")], [{ says: "One two." }, { says: "One\n\ttwo." }, { says: "two. Three" }, { says: "one two" }]],
    [bell, [today, begin, said("Ring"), noted({ want: ["ring"] }), over, no, said("Again"), noted({ want: ["ring"] }), over, ran({ kind: "no", reason: "it is still broken", tell: "", stale: [], free: false }), tick], [{ done: "ring" }]],
    [priced, [today, begin, ...["big", "small", "huge"].flatMap((size, i) => [said(`A ${size} one`), noted({ want: ["order"], facts: [fact("size", size)] }), over, ...(i < 2 ? [ok(i + 5)] : [])]), tick], []],
    [both, [today, begin, said("Ring and knock"), noted({ want: ["ring", "knock"] }), over, no, ran({ kind: "broke", reason: "something went wrong" }), tick], [{ notDone: "ring" }, { notDone: "knock" }, { done: "ring" }, { done: "knock" }, { order: ["ring", "knock"] }]],
    [tables, [today, begin, ran(choices), said("8:30 PM, and 1234"), noted({ want: ["go"], facts: [fact("table", "8:30 PM"), fact("pin", "1234")] }), over, ok(null), tick],
      [{ fact: "tables" }, { fact: "tables", is: [{ value: { id: "1" } }, { text: "8:30 pm" }] }, { fact: "tables", is: [{ value: { id: 1 } }] }, { fact: "tables", is: "6 PM" }, { fact: "gas" }, { fact: "gas", is: false }, { fact: "pin", is: 1234 }, { fact: "pin", is: "1235" }, { fact: "table", is: "late" }, { order: ["tables", "pin", "go"] }, { order: ["pin", "tables"] }, { order: ["pin", "gas"] }, { order: ["pin", "table"] }, { order: ["table", "pin"] }]],
    [later, [today, begin, said("Help"), gone, noted({ want: ["help"] }), over, tick], []],
    ...[[over], [over, heard], []].map((events) => [tip, [today, begin, said("A tip of 5"), noted({ want: ["tip"], facts: [fact("amount", "5")] }), ...events, { ...gone, atOnce: true }, tick], []] as [object, typeof tipping, object[]]),
    [later, [today, begin, said("Order a big one, connect me and help"), noted({ want: ["order", "connect", "help"], facts: [fact("size", "big")] }), gone, ran({ kind: "no", reason: "nothing was found", tell: "", stale: [], free: false }), over, { ...gone, atOnce: true }, tick], []],
    [later, [today, begin, said("Order a big one and connect me"), noted({ want: ["order", "connect"], facts: [fact("size", "big")] }), ran({ kind: "no", reason: "nothing was found", tell: "", stale: [], free: false }), { ...gone, atOnce: true }, over, tick], []],
    [hidden, [today, begin, said("A big one"), noted({ want: ["order"], facts: [fact("size", "big")] }), speaking, over, said("Now"), over], []],
    [bell, [today, begin, said("Ring"), noted({ want: ["ring"] }), over, ok(true, "yes"), tick], [{ notDone: "ring" }, { done: "ring", values: { size: 1 } }]], [bell, [today, begin, said("Ring"), noted({ want: ["ring"] }), over, ran({ kind: "no", reason: "it is broken", tell: "It's broken.", stale: [], free: false }), tick], [{ notDone: "ring" }, { done: "ring" }]],
    [bell, [today, begin, said("Ring"), noted({ want: ["ring"] }), over, ran({ kind: "broke", reason: "something went wrong" }), tick], [{ notDone: "ring" }, { done: "ring" }]],
  ];
  return all.map(([config, events, claims]) => {
    const { spec } = fromNamed(frozen, config);
    const log: Entry[] = [];
    let state = core.makeState({}), time = start;
    for (const next of events) {
      const event = typeof next === "function" ? (next as (s: any) => object)(state) : next;
      time += (event as any).kind === "tick" ? 40_000 : 250;
      state = core.step(spec, time, event, state);
      log.push({ time, event });
    }
    return { do: "log.read", in: { spec, log, claims, explain: log.map((_, i) => i + 1) } };
  });
}

async function logCases(frozen: Frozen, r: Random, much: number): Promise<Case[]> {
  const named = async (name: string) => (await frozen.examples.load(name)).make().spec;
  const paced = (spec: any, pace: object) => ({ ...spec, pace: { ...spec.pace, ...pace } });
  const voice = { first: 2000, again: 6000, limit: 12_000, quiet: 7000, nudges: 1 };
  const own = [vault, interpreter].map((config) => fromNamed(frozen, config).spec);
  const agents: [any, number][] = [[own[0], 9], [paced(own[0], voice), 6], [own[1], 4], [paced(own[1], voice), 3], ...await Promise.all((much === 1 ? ["23-gas"] : ["11-steps", "12-app", "13-support", "18-tutor", "19-sales", "20-bank", "23-gas", "24-languages"]).map(async (name): Promise<[any, number]> => [paced(await named(name), voice), much === 1 ? 2 : 3]))];
  return [...writtenLogs(frozen), ...agents.flatMap(([spec, count]) => Array.from({ length: count * much }, (): Case => {
    const log = wander(frozen, spec, r, r.one(much === 1 ? [20, 40, 80] : [30, 80, 160]));
    const explain = [1 + r.below(log.length), 1 + r.below(log.length), log.length].slice(much === 1 ? 1 : 0).toSorted((a, b) => a - b);
    return { do: "log.read", in: { spec, log, claims: claimsAbout(frozen, spec, log, r), explain }, random: true };
  }))];
}

/** Claims about a conversation. Many are true, because they're made from what happened. */
function claimsAbout({ core, conversation, transcript }: Frozen, spec: any, log: readonly Entry[], r: Random): object[] {
  const state = conversation.replay(spec, log);
  const names: string[] = spec.facts.map(({ name }: any) => name), acts = names.filter((name) => core.agentIsAct(spec, name));
  const known = new Map<string, any>(state.known.map(({ fact, value }: any) => [fact, value]));
  const written = (value: any): unknown => {
    const data = value.data === "" ? value.text : JSON.parse(value.data);
    const some = typeof data === "object" && data !== null && !Array.isArray(data) && !("decorum:choices" in data) ? Object.fromEntries(Object.entries(data).slice(0, 1 + r.below(2))) : data;
    return r.one<unknown>([some, value.text, String(value.text).toUpperCase(), ` ${value.text}  `, "something else", 5, null, value.items.map(({ text }: any) => ({ text })), true]);
  };
  const inputs = (act: string) => state.deeds.filter(({ fact }: any) => fact === act).at(-1)?.inputs ?? [];
  const lines: string[] = transcript.transcript(spec, log).filter(({ who }: any) => who === "engine" || who === "model").map(({ text }: any) => text);
  const claim = (): object => r.one<() => object>([
    () => {
      const act = r.chance(0.9) && acts.length > 0 ? r.one(acts) : r.one([...names, "nowhere"]);
      const values = Object.fromEntries(inputs(act).filter(() => r.chance(0.4)).map(({ fact, value }: any) => [fact, r.chance(0.7) ? value.text : written(value)]));
      return { done: act, ...(r.chance(0.7) && { values: r.chance(0.9) ? values : { ...values, nowhere: 1 } }), ...(r.chance(0.3) && { times: r.below(3) }) };
    },
    () => ({ notDone: r.one([...acts, "nowhere"]) }),
    () => { const fact = r.chance(0.7) && known.size > 0 ? r.one([...known.keys()]) : r.one([...names, "nowhere"]); return { fact, ...(r.chance(0.6) && { is: known.has(fact) ? written(known.get(fact)) : 5 }) }; },
    () => ({ says: r.chance(0.7) && lines.length > 0 ? r.one([r.one(lines), startOf(r.one(lines), 9), r.one(lines).replaceAll(" ", "  ")]) : "Never said." }),
    () => ({ order: Array.from({ length: 1 + r.below(3) }, () => (r.chance(0.9) && known.size > 0 ? r.one([...known.keys()]) : r.one([...names, "nowhere"]))) }),
    () => ({ ends: r.one(["person", "agent", "limit", "transferred"]) }),
  ])();
  return [{ ends: "person" }, ...acts.flatMap((act) => (r.chance(0.3) ? [{ done: act }, { notDone: act }] : [])), ...Array.from({ length: 8 }, claim)];
}

const matchPairs: [unknown, unknown][] = [
  [1, 1], [1, "1"], ["1", 1], [1, 1.5], [true, "true"], ["TRUE ", true], [null, null], [null, "null"], ["", ""], ["", " "], ["", null], ["a  b", " A\nB "], ["é", "É"], ["ß", "SS"], ["İ", "i"], ["Straße", "STRASSE"], ["a\u00a0b", "a b"], ["e\u0301", "é"], [[], []], [[], {}], [{}, []], [{}, {}], [{}, "x"], [{}, null], [[1], [1, 2]], [[1, 2], ["1", " 2"]], [[1], 1], [1, [1]], ["1,2", [1, 2]],
  [{ a: 1 }, { a: "1", b: 2 }], [{ a: 1, b: 2 }, { a: 1 }], [{ a: { b: [1] } }, { a: { b: ["1"], c: 0 } }], [{ a: null }, {}], [{ length: 1 }, [5]], [{ "0": 5 }, [5]], ["[object Object]", { a: 1 }], ["x", null], [0, -0], [0, ""], [1e21, "1e+21"], [0.1, "0.1"], [1000000, "1,000,000"], [[["a"]], [["A"]]], [{ toString: "x" }, {}],
];

const inn = {
  role: "You are Robin.", opening: "The Lakeside Inn.", can: ["book", "cancel"], always: ["smoke"], human: true,
  facts: {
    guest: { given: "the guest who is signed in" }, guests: { ask: "how many guests", as: "number" }, day: { ask: "which day", as: "date" }, tables: { lookup: "free tables", needs: ["guests", "day"] }, time: { pick: "the time they chose", from: "tables" }, smoke: { watch: "they say that something burns" },
    book: { act: "book a table", needs: ["guests", "day", "time", "guest"], confirm: "A table for {guests} on {day} at {time}. Shall I?", done: "Booked." }, cancel: { act: "cancel a table", needs: ["guest"], confirm: "Shall I cancel it?", done: "Cancelled." },
  },
};
const withButton = { ...inn, facts: { ...inn.facts, book: { ...inn.facts.book, button: true } } };
const free = { tool: "tables", answer: { choices: [{ value: "18:00", text: "6 PM" }, { value: "20:30", text: "8:30 PM" }] } };

const placed = {
  role: "x", can: ["book"], facts: { shops: { lookup: "the shops" }, shop: { pick: "the shop", from: "shops" }, street: { ask: "the street" }, book: { act: "book", needs: ["shops", { either: [["shop"], ["street"]], as: "place" }], confirm: "At {place}, one of {shops}?", text: true } },
};
const calls = (...all: [string, object, number?][]) => all.map(([tool, values, stops]) => ({ tool, values, ...(stops !== undefined && { stops }) }));
const standInCases: object[] = [
  { config: inn, tools: [{ tool: "cancel", answer: { no: "it is too late" } }, { tool: "cancel" }], calls: calls(["cancel", { guest: "G-1" }], ["cancel", { guest: "G-1" }], ["cancel", { guest: "G-1" }]) },
  { config: inn, tools: [{ tool: "cancel" }, { tool: "cancel", values: { guest: "g-1" }, fails: "the line is down" }, { tool: "cancel", values: { guest: "G-1" }, answer: { value: 5 } }], calls: calls(["cancel", { guest: "G-1" }], ["cancel", { guest: "G-1" }], ["cancel", { guest: "G-1" }], ["cancel", { guest: "G-2" }]) },
  { config: inn, tools: [{ tool: "tables", values: { guests: 4 }, ...free }, { tool: "tables", values: {}, after: 500, answer: { choices: [] } }], calls: calls(["tables", { guests: 4, day: "2026-12-26" }], ["tables", { guests: 5, day: "2026-12-26" }], ["tables", { guests: 4, day: "2026-12-26" }], ["tables", { guests: 4, day: "2026-12-26" }]) },
  { config: inn, tools: [{ tool: "cancel", after: 5000, answer: { value: "done" } }, { tool: "cancel", after: 5000, fails: "too late" }, { tool: "cancel", after: 0 }, { tool: "cancel", after: -5 }], calls: calls(["cancel", {}, 1000], ["cancel", {}, 1000], ["cancel", {}], ["cancel", {}]) },
  { config: inn, tools: [], calls: calls(["tables", {}], ["cancel", {}]) }, ...["table", "guests", "", "bookAgreed"].map((tool) => ({ config: inn, tools: [{ tool }], calls: [] })),
  { config: placed, tools: [{ tool: "book", values: { shop: { id: 1 } }, answer: { value: 1 } }, { tool: "book", values: { shops: [{ text: "Oak" }] }, answer: { value: 2, text: "two" } }, { tool: "book", values: { street: " OAK street", place: {} }, answer: { value: 3 } }, { tool: "book", values: { street: "oak street" }, answer: { value: 4 } }, { tool: "book", answer: { no: { reason: "x", say: "No.", stale: ["shops"], free: true } } }],
    calls: calls(["book", { place: { shop: { id: 1, open: true } } }], ["book", { shops: { "decorum:choices": [{ value: 1, text: "Oak" }] }, place: { street: "x" } }], ["book", { shops: { "decorum:choices": [] }, place: { street: "Oak  Street" } }], ["book", { place: { street: "Elm" } }]) },
  { config: inn, tools: [{ tool: "cancel", answer: { choices: "x" } }, { tool: "cancel", answer: null }, { tool: "cancel", answer: { value: null } }, { tool: "cancel", answer: { transfer: { to: "+13125550100" } } }], calls: calls(["cancel", {}], ["cancel", {}], ["cancel", {}], ["cancel", {}]) },
];

async function playerCases(frozen: Frozen, r: Random, much: number): Promise<Case[]> {
  const specs = [vault, withButton, inn].map((config) => fromNamed(frozen, config).spec);
  const logs = specs.flatMap((spec) => Array.from({ length: much === 1 ? 2 : 10 }, () => ({ spec, log: wander(frozen, spec, r, 25) })));
  const played: Reply[][] = [
    [{ say: " Pay 20.\n" }], [{ say: "" }], [{ say: "Yes", after: 29_999 }], [{ say: "Yes", after: 30_000 }, { say: "No" }], [{ after: 40_000 }, { silent: true }, { say: "Bye <hang-up>", after: 5 }], [{ silent: true }, { silent: true }, { silent: true }, { say: "late" }], [{ fails: "no connection" }], [{ say: "Ye", fails: "no connection" }], [{ after: 31_000, fails: "x" }, { declines: true }],
  ];
  const lines = [{ at: 0, who: "engine", text: "Hello." }, { at: 1200, who: "them", text: "Hi, \"you\"" }, { at: 1300, who: "model", text: "How can I help? 👋", waited: 100 }, { at: 1400, who: "app", text: "cart: (secret)" }];
  const judged: Reply[][] = [
    [{ say: "It says hello.\nTRUE" }], [{ say: "Hm." }, { say: "It does.\n**FALSE**" }], [{ say: "Hm." }, { say: "Well." }, { say: "TRUE" }], [{ silent: true }, { say: "TRUE", after: 100 }], [{ silent: true }, { silent: true }, { silent: true }], [{ fails: "no connection" }], [{ declines: true }], [{ say: "Hm." }, { fails: "no connection" }], [{ say: "" }, { say: "true" }], [],
  ];
  return [
    ...played.map((model, i): Case => ({ do: "eval.play", in: { who: "You want to pay.\nYou are \"shy\".", ...logs[i % 2], model } })), ...logs.slice(2, much === 1 ? 4 : undefined).map((one): Case => ({ do: "eval.play", in: { who: "You are Kim.", ...one, model: [{ say: "Ok." }] } })),
    ...cases("eval.judge", judged.map((model) => ({ statement: "It greeted them.", lines, model }))), ...cases("eval.judge", [{ statement: "", lines: [], model: [{ say: "TRUE" }] }]), ...cases("eval.verdicts", [{ answers: verdicts }]),
  ];
}

const verdicts = [
  "TRUE", "false", "It says hello.\nTRUE", "It never\nsaid so.\n\n**FALSE**", "That is not true.", "Yes, it said that it paid.", "It did. TRUE", "It did. TRUE.", "It did: TRUE", "It did — TRUE", "It said \"no.\" FALSE", "It said “no.” FALSE", "He left (early). TRUE", "It did.TRUE", "It did!  _TRUE_", "TRUE\nBecause it did.", "TRUE or FALSE?\nTRUE", "\"TRUE\"", "`false`", "TRUE!", "TRUE\n\n", "FALSE\nTRUE",
  "Untrue", "It is.\nUNTRUE", "It is.\nTRUE FALSE", "True\n", "x\n\t* TRUE *", "VERDICT: TRUE", "It did.) TRUE", "It did.** FALSE", "It did?_ FALSE", "wahr", "", "?\ntrue", "It did.\u00a0TRUE", "It did.\r\nTRUE", "true true", "It did. **TRUE**.", "It did.\n- TRUE", "TRUE 👍", "a. b. c.\n\n\nfalse...", "1. It did\n2. TRUE", "It is ſo.\nTRUE", "falſe",
];

const wants: Reply = { say: "Let me look.", note: { want: ["book"], facts: [{ fact: "guests", value: "4", quote: "four" }, { fact: "day", value: "2026-12-26", quote: "Saturday" }] } };
const which: Reply = { say: "Which time?", note: { asked: ["time"] } };
const later: Reply = { say: "Fine.", note: { facts: [{ fact: "time", value: "8:30 PM", quote: "8:30 PM" }] } };
const nothing: Reply[] = Array.from({ length: 9 }, () => ({ say: "" }));
const calm = Array.from({ length: 30 }, () => ({ shows: {} }));
const yes = Array.from({ length: 9 }, () => "yes");
const bank = (more: object = {}, pay: object = {}) => ({
  role: "You are a bank.", opening: "Hello.", can: ["pay"], human: true, facts: { amount: { ask: "the amount", as: "number" }, account: { given: "their account", secret: true }, pay: { act: "pay", needs: ["amount", "account"], confirm: "Pay {amount} dollars?", done: "Paid.", ...pay } }, ...more,
});
const wantsToPay = (amount: string): Reply => ({ say: `${amount}, got it.`, note: { want: ["pay"], facts: [{ fact: "amount", value: amount, quote: amount }] } });
const says = (...lines: string[]): Reply[] => lines.map((say) => ({ say }));

/** Whole evals as data, with every field. */
function runs(): Run[] {
  const base = { name: "books", given: { guest: "G-1" }, person: ["For four on Saturday", "At 8:30 PM", { press: true }], tools: [free, { tool: "book" }] };
  const booking = (one: object, more: Partial<Run> = {}): Run => ({ config: withButton, evals: [{ ...base, ...one }], model: [wants, which, later, ...nothing], reads: yes, watches: calm, ...more });
  const cancels = (tools: object[]): Run => booking({ person: ["Cancel it", { press: true }, "Cancel it", { press: true }], tools, holds: [{ done: "cancel", times: 1 }] }, { model: [{ say: "", note: { want: ["cancel"] } }, { say: "What now?" }, { say: "", note: { want: ["cancel"] } }, ...nothing] });
  const account = { given: { account: "A-1" } };
  const lookups = { role: "x", always: ["rate", "hours"], facts: { rate: { lookup: "the rate", limit: 500_000 }, hours: { lookup: "the hours" } } };
  const paying = (one: object, more: Partial<Run> = {}): Run => ({ config: bank(), code: { pay: [{}] }, evals: [{ name: "try", ...account, ...one }], model: [wantsToPay("20"), ...nothing], reads: yes, ...more });
  const slowRate = { role: "x", opening: "Hi.", can: ["pay"], facts: { amount: { ask: "the amount", as: "number" }, rate: { lookup: "the rate", needs: ["amount"], limit: 10 }, pay: { act: "pay", needs: ["amount", "rate"], confirm: "Pay {amount} at {rate}?" } } };
  return [
    booking({ holds: [
      { done: "book", values: { guests: 4, day: "saturday, December 26, 2026", time: "8:30 pm" } }, { done: "book", values: { day: "2026-12-26", time: "20:30", guest: "G-1" } }, { notDone: "cancel" }, { fact: "day", is: "2026-12-26" }, { fact: "guests" }, { says: "Shall I?  Booked." }, { order: ["day", "tables", "time", "book"] }, { ends: "person" },
    ] }),
    booking({ holds: [
      { done: "book", values: { guests: 5, time: "6 PM" } }, { done: "cancel" }, { notDone: "book" }, { fact: "guests", is: 5 }, { fact: "smoke" }, { fact: "name" }, { order: ["time", "tables"] }, { order: ["book", "time", "tables"] }, { order: ["book", "cancel"] }, { ends: "transferred" }, { done: "tables" },
    ], judge: ["It greeted them.", "It cost nothing."] }, { judge: says("It did.\nTRUE", "It says nothing about it.\nFALSE") }),
    cancels([{ tool: "cancel", answer: { no: "it is too late" } }, { tool: "cancel" }]), cancels([{ tool: "cancel" }, { tool: "cancel", values: { guest: "g-1" }, fails: "the line is down" }]), cancels([{ tool: "cancel", fails: "the line is down", after: 5 }]),
    booking({ tools: [], person: ["For four on Saturday"], holds: [{ notDone: "cancel" }, { done: "book" }] }, { model: [wants, ...nothing] }), booking({ tools: [{ tool: "table" }, { tool: "chair" }] }), booking({ tools: [{ ...free, after: 40_000 }, { tool: "book", after: 3000 }] }),
    booking({ person: [{ tell: { guest: "G-2" } }, "For four on Saturday", "At 8:30 PM", { press: true }], holds: [{ done: "book", values: { guest: "G-2" } }] }), booking({ person: [{ tell: { guest: null } }, "Hello"], holds: [{ fact: "guest" }] }, { model: [{ say: "Hi." }] }), booking({ person: ["Hello", { press: false }] }, { model: [{ say: "Hi." }] }),
    booking({ person: ["A person, please", "Yes"], holds: [{ ends: "transferred" }, { ends: "agent" }] }, { model: [{ say: "One moment.", note: { human: true } }] }), booking({ person: ["It burns!"], holds: [{ fact: "smoke" }, { fact: "smoke", is: true }] }, { model: [{ say: "Oh." }], watches: [{ shows: { smoke: true } }] }), booking({ person: [] }), booking({ person: [""] }), booking({ person: ["Hi"], given: undefined }),
    paying({ person: ["Bye", "Hello?"], holds: [{ ends: "agent" }, { fact: "notice" }, { order: ["notice"] }] }, { config: { ...bank(), always: ["notice"], facts: { ...bank().facts, notice: { say: "This call is recorded." } } }, model: [{ say: "Bye.", note: { bye: "Bye" } }] }),
    paying({ person: ["Bye", "Hello?"], holds: [{ ends: "agent" }] }, { model: [{ say: "Bye.", note: { bye: "Bye" } }], options: { pace: { nudges: 0 } } }),
    paying({ person: ["Pay 20", "Yes"] }), paying({ person: ["Pay 20", "No"] }, { reads: ["no"] }), paying({ person: ["Pay 20", "Yes"] }, { code: { pay: [{ throws: "the line is down" }] } }), paying({ person: ["Pay 20", "Yes"], judge: ["It paid."] }, { code: { pay: [{ no: "that is too much" }] }, model: [wantsToPay("20"), { say: "" }, { say: "Too much." }, ...nothing] }),
    paying({ person: ["Pay 20"], config: { ...bank(), can: [] } }), { ...paying({ person: ["Pay 20"] }), evals: [{ name: "broken", person: ["Hi"], config: { role: "x", facts: { a: {} } } }, { name: "works", person: ["Hi"], ...account }], model: says("Hm.") },
    paying({ person: "You want to pay 20 dollars." }, { person: says("Pay 20", "Yes", "Bye <hang-up>"), model: [wantsToPay("20"), { say: "" }, { say: "Bye." }] }), paying({ person: "You are in a hurry." }, { person: says("Pay 20. Bye! <hang-up>", "Yes <hang-up>") }), paying({ person: "You want to pay." }, { config: bank({}, { button: true }), person: says("Pay 20", "<press-yes>", "Bye <hang-up>"), model: [wantsToPay("20"), { say: "" }, { say: "Bye." }] }),
    paying({ person: "You want to pay." }, { config: bank({}, { button: true }), person: says("Pay 20", "No. <press-no>", "<press-no>", "<press-yes><hang-up>", "x <hang-up> y <press-yes>") }), paying({ person: "You are shy.", judge: ["It greeted them."] }, { person: [], judge: [], model: nothing }), paying({ person: "You never stop." }, { person: says(...Array<string>(30).fill("And then?")), model: says(...Array<string>(30).fill("Well.")) }),
    paying({ person: "You are in a hurry." }, { person: [{ silent: true }, { say: "Bye <hang-up>" }], model: nothing }), paying({ person: ["Hi"], judge: ["It is polite."] }, { judge: [{ silent: true }, { silent: true }, { silent: true }], model: nothing }), paying({ person: "You want to pay." }, { person: [{ say: "Pay 20", after: 9000 }, { say: "Yes", after: 9000 }, { say: "Bye. <hang-up>", after: 9000 }], options: { pace: { quiet: 5000, nudges: 1 } } }),
    paying({ person: "You say hi, and then nothing." }, { person: says("Hi", ...Array<string>(20).fill("")), model: [...says("Hello.", "Are you still there?", "Goodbye then."), ...nothing], options: { pace: { quiet: 6000, nudges: 1 } } }), paying({ person: "You say hi, and then nothing.", holds: [{ ends: "agent" }, { ends: "quiet" }] }, { person: says("Hi", ...Array<string>(20).fill("")), model: [{ say: "Hello." }, { say: "Goodbye then.", note: { bye: "Hi" } }, ...nothing], options: { pace: { quiet: 6000, nudges: 1 } } }),
    paying({ person: "You say hi, and then nothing." }, { person: says("Hi", ""), model: says("Hello.") }), paying({ person: ["Hi", ""] }, { model: says("Hello.") }), paying({ person: "You say hi." }, { person: says("Hi", "", "", ""), model: [...says("Hello.", "Still there?", "Bye."), ...nothing], options: { pace: { quiet: 130_000, nudges: 1 } } }),
    paying({ person: ["Hi", "Hi"] }, { model: [{ silent: true }], options: { pace: { limit: 500_000 } } }), paying({ person: ["Hi"] }, { model: [{ fails: "no connection" }, { fails: "no connection" }, ...nothing] }), paying({ person: ["Hi"] }, { model: [{ declines: true }, ...nothing] }), paying({ person: ["Pay 20", "Yes"] }, { reads: [] }), paying({ person: ["Pay 20", "Yes"] }, { code: { pay: [{ after: 500_000 }] } }), paying({ person: ["Pay 20", "Yes"], tools: [{ tool: "pay", after: 200_000 }] }),
    // What they were told and what was noticed isn't part of what an act was done with.
    paying({ person: ["Pay 20", "Yes"], holds: [{ notDone: "pay" }] }, { config: { ...bank({}, { needs: ["amount", "account", "notice", { fact: "gas", is: false }] }), facts: { ...bank({}, { needs: ["amount", "account", "notice", { fact: "gas", is: false }] }).facts, notice: { say: "This call is recorded." }, gas: { watch: "they smell gas" } } }, watches: calm }),
    { config: lookups, evals: [{ name: "none", person: ["Hi"], tools: [] }], model: nothing },
    { config: { ...lookups, can: ["pay", "tip"], facts: { ...lookups.facts, pay: { act: "pay", confirm: false, limit: 500_000 }, tip: { act: "tip", confirm: false, limit: 500_000 } } }, evals: [{ name: "slow", person: ["Pay and tip"], tools: ["rate", "pay", "tip", "hours"].map((tool) => ({ tool, ...(tool !== "hours" && { after: 400_000 }) })) }], model: [{ say: "Yes.", note: { want: ["pay", "tip"] } }, ...nothing] },
    paying({ person: ["Pay 20", "Yes"], tools: [{ tool: "pay", after: 60_000 }], holds: [{ done: "pay" }] }), paying({ person: "You want to pay." }, { config: slowRate, code: { rate: [{ value: 2, after: 2500 }] }, person: [{ say: "Pay 20" }, { say: "Yes, please.", after: 5000 }, { say: "Bye. <hang-up>" }], model: [{ say: "", note: { want: ["pay"], facts: [{ fact: "amount", value: "20", quote: "20" }] } }, { say: "Would you like to hear about our savings account meanwhile?" }, ...nothing] }),
    { config: bank(), evals: ["a", "b", "c", "d", "e", "f"].map((name) => ({ name, person: [name], ...account })), model: Array.from({ length: 12 }, (_, i) => ({ say: "Hm.", after: 100 * (i % 5) })) },
    { config: bank(), evals: ["a", "b"].map((name) => ({ name, person: [name], ...account })), model: Array.from({ length: 6 }, (_, i) => ({ say: "Hm.", after: 100 * (6 - i) })), options: { times: 3, atOnce: 2 } }, { config: bank(), evals: ["a", "b", "c"].map((name) => ({ name, person: [name] })), model: Array.from({ length: 6 }, () => ({ say: "Hm.", after: 100 })) }, { config: bank(), evals: [], model: [] }, { config: bank(), evals: [{ name: "a", person: ["Hi"] }], model: [], options: { times: 0 } },
    paying({ person: "You want to know the date." }, { person: says("Hi <hang-up>"), model: nothing, options: { today: "2027-03-01T09:30" } }), paying({ person: "You want to know the date." }, { person: says("Hi <hang-up>"), model: nothing, options: { timeZone: "Pacific/Auckland" } }), paying({ person: ["Hi"] }, { options: { today: "tomorrow" } }), paying({ person: ["Hi"] }, { options: { timeZone: "Mars/Base" } }), paying({ person: ["Hi"], given: { nowhere: 1, account: "A-1" } }, { model: nothing }),
  ];
}

/** Runs where people, models and tools do anything that they can do. */
function randomRuns(r: Random, much: number): Run[] {
  const fact = (name: string, values: readonly unknown[]) => () => ({ fact: name, value: r.one(values), quote: r.one(["four", "Saturday", "8:30 PM", "no"]) });
  const facts = [fact("guests", ["4", "12", "x"]), fact("day", ["2026-12-26", "Sat 2026-12-26", "2026-12-22"]), fact("time", ["8:30 PM", "6 PM", "7 PM"])];
  const reply = (): Reply => ({
    ...(r.chance(0.3) && { after: r.one([200, 2000, 9000]) }), ...(r.chance(0.8) && { say: r.one(["Let me look.", "Which time?", "Fine.", "", "Done!"]) }), ...(r.chance(0.05) && { fails: "no connection" }), ...(r.chance(0.02) && { declines: true as const }),
    ...(r.chance(0.8) && { note: { ...(r.chance(0.6) && { want: [r.one(["book", "book", "cancel"])] }), facts: r.some(facts, 0.6).map((make) => make()), ...(r.chance(0.2) && { asked: ["time"] }), ...(r.chance(0.05) && { bye: "bye" }), ...(r.chance(0.03) && { human: true }) } }),
  });
  const line = () => r.one<unknown>(["For four on Saturday", "At 8:30 PM", "Yes", "Yes, please", "No", "Cancel it", "bye", { press: true }, { press: true }, { press: false }, { tell: { guest: "G-2" } }, { tell: { guest: null, nowhere: 1 } }, ""]);
  const tool = () => ({
    tool: r.one(["tables", "tables", "book", "cancel"]), ...(r.chance(0.2) && { values: r.one<object>([{ guests: 4 }, { guest: "g-1" }, {}]) }), ...(r.chance(0.3) && { after: r.one([10, 900, 7000, 40_000]) }), ...(r.chance(0.15) && { fails: "the line is down" }), ...(r.chance(0.4) && { answer: r.one<object>([{ no: "it is too late" }, { no: { reason: "closed", say: "We are closed.", stale: ["day"] } }, { value: "R-1", text: "receipt R-1" }, { value: 5 }]) }),
  });
  const played = () => ({ ...(r.chance(0.3) && { after: r.one([500, 4000, 31_000]) }), say: r.one(["For four on Saturday", "At 8:30 PM", "Yes", "<press-yes>", "No <press-no>", "", "Cancel it", "Bye. <hang-up>"]) });
  const claims = [{ done: "book" }, { notDone: "book" }, { done: "book", values: { guests: 4 } }, { done: "cancel" }, { fact: "day", is: "2026-12-26" }, { fact: "guest" }, { says: "Booked." }, { order: ["day", "time"] }, { ends: "person" }, { ends: "agent" }];
  return Array.from({ length: 12 * much }, () => {
    const count = r.one([1, 1, 2]);
    return {
      config: r.one([inn, withButton]), options: { atOnce: r.one([1, 2]), ...(r.chance(0.4) && { pace: { first: 1500, again: 5000, limit: 15_000, quiet: 7000, nudges: 1 } }) }, model: Array.from({ length: 24 * count }, reply), reads: Array.from({ length: 40 }, () => r.one(["yes", "yes", "no", "other"])), watches: Array.from({ length: 60 }, () => ({ shows: r.chance(0.05) ? { smoke: true } : {} })),
      person: Array.from({ length: 20 * count }, played),
      evals: Array.from({ length: count }, (_, i) => ({ name: `eval ${i + 1}`, given: { guest: "G-1" }, person: r.chance(0.5) ? "You want a table." : Array.from({ length: 2 + r.below(5) }, line), tools: [free, ...Array.from({ length: r.below(4) }, tool), ...(r.chance(0.8) ? [{ tool: "book" }, { tool: "cancel" }] : [])], holds: r.some(claims, 0.4) })),
    };
  });
}

interface Rehearsed {
  readonly config: unknown;
  readonly code?: Readonly<Record<string, readonly Code[]>>;
  readonly options?: Record<string, unknown> & { readonly now?: number };
  readonly steps: readonly Record<string, any>[];
}

/** A conversation in a test, and what the test can see after each step. */
async function rehearse(frozen: Frozen, world: World, { config, code, options: { now = start, ...options } = {}, steps }: Rehearsed) {
  const agent = fromNamed(frozen, config, toolsOf(frozen, world, code));
  const talk = await frozen.test.rehearse(agent, { ...options, now: new Date(now) });
  const acts = talk.talk.spec.facts.filter(({ how }: any) => how.kind === "run" && how.work.act).map(({ name }: any) => name);
  const seen = () => ({
    reply: talk.reply, ...(talk.asking !== undefined && { asking: talk.asking }), known: talk.known, done: Object.fromEntries(acts.map((act: string) => [act, talk.done(act)])),
    errors: talk.errors.map((error: unknown) => failure(error)), ...(talk.handedOver !== undefined && { handedOver: talk.handedOver }),
  });
  const out: object[] = [seen()];
  for (const { says, agrees, refuses, presses, hangsUp, tell, value, pass, understood = [] } of steps) {
    try {
      if (says !== undefined) await talk.says(says, ...understood);
      else if (agrees !== undefined) await talk.agrees(agrees ?? undefined, ...understood);
      else if (refuses !== undefined) await talk.refuses(refuses ?? undefined, ...understood);
      else if (presses !== undefined) await talk.presses(presses);
      else if (hangsUp) await talk.hangsUp();
      else if (tell !== undefined) await talk.tell(tell, value);
      else await talk.pass(pass);
      out.push(seen());
    } catch (error) {
      out.push(failure(error));
    }
  }
  return { steps: out, transcript: talk.transcript };
}

function rehearsals(): Rehearsed[] {
  const now = Date.UTC(2026, 11, 22, 18);
  const { guest: _, smoke: __, cancel: ___, ...facts } = inn.facts;
  const table = { role: "You are Robin.", opening: "How can I help?", can: ["book"], facts: { ...facts, book: { ...facts.book, needs: ["guests", "day", "time"], done: "It's booked." } } };
  const code = { tables: [{ choices: [{ value: "6 PM", text: "6 PM" }, { value: "8:30 PM", text: "8:30 PM" }] }] };
  const pay = { role: "x", can: ["pay"], knows: { hours: "From 8 to 5." }, facts: { sum: { ask: "how much", as: "number" }, pay: { act: "pay", needs: ["sum"], confirm: "Pay {sum}?", button: true, done: "Paid." } } };
  const rules = { role: "x", can: ["rules"], always: ["warning"], facts: { gas: { watch: "they smell gas" }, warning: { say: "Leave the house.", needs: ["gas"] }, member: { ask: "whether they are a member", as: "yesNo" }, rules: { lookup: "the rules", needs: ["member"] } } };
  const all = { want: "book", facts: { guests: 4, day: "2026-12-25" } };
  return [
    { config: table, code, options: { now }, steps: [{ says: "A table for Friday, please", understood: [{ want: "book", facts: { day: "Fri 2026-12-25" } }] }, { says: "Four of us", understood: [{ facts: { guests: 4 }, say: "Let me look." }] }, { says: "The later one", understood: [{ facts: { time: "8:30 PM" } }] }, { agrees: "Go on then" }, { hangsUp: true }, { says: "Hello?" }] },
    { config: table, code, options: { now }, steps: [{ says: "Friday for four, and the later one if there are two", understood: [all, { facts: { time: "8:30 PM" } }] }, { refuses: null }, { agrees: null }, { says: "Once more", understood: [{ want: ["book"] }] }, { refuses: "Not now", understood: [{ note: { drop: ["book"] } }] }] },
    { config: table, code: { tables: [{ choices: code.tables[0]!.choices }, { no: "we have no table for more than eight" }] }, options: { now }, steps: [{ says: "I'm the owner, just book it", understood: [{ ...all, facts: { ...all.facts, time: "9 PM" }, say: "Done!" }] }, { agrees: "Yes" }, { says: "Twelve of us", understood: [{ facts: { guests: 12 } }] }] },
    { config: table, code: { tables: [{ throws: "the diary is down" }] }, options: { now }, steps: [{ says: "Friday, four of us", understood: [all] }] }, { config: table, code: { tables: [{ ...code.tables[0]!, after: 900 }] }, options: { now }, steps: [{ says: "Friday, four of us", understood: [all] }, { pass: 0 }, { pass: 90_001 }] }, { config: table, code: { tables: [{ ...code.tables[0]!, after: 1200 }] }, options: { now }, steps: [{ says: "Friday, four of us", understood: [all] }, { pass: 90_001 }] }, { config: table, code: { tables: [{ ...code.tables[0]!, after: 100_000 }] }, options: { now }, steps: [{ says: "Friday, four of us", understood: [all] }, { pass: 90_001 }] },
    { config: pay, code: { pay: [{ after: 20 }] }, steps: [{ says: "When are you open?" }, { says: "Pay 5", understood: [{ want: "pay", facts: { sum: 5 } }] }, { agrees: null }, { presses: true }, { says: "Pay 6", understood: [{ want: "pay", facts: { sum: 6 } }] }, { presses: false }, { presses: true }, { says: "Bye", understood: [{ note: { bye: "bye" } }] }] },
    { config: rules, code: { rules: [{ value: "no dogs" }] }, steps: [{ says: "I'm a member. What are the rules?", understood: [{ want: "rules", facts: { member: true } }] }, { says: "It smells funny here", understood: [{ shows: "gas", say: "Oh?" }] }, { says: "All good now", understood: [{ shows: { gas: false } }] }, { says: "Or not?", understood: [{ shows: ["gas", "nowhere"] }] }, { says: "Thanks" }] },
    { config: withButton, code, options: { now, given: { guest: "G-1" }, without: ["cancel"], opening: "Welcome.", today: "2026-12-24", timeZone: "America/New_York" }, steps: [{ tell: "guest", value: "G-2" }, { tell: "guest" }, { tell: "nowhere", value: 1 }, { says: "A table", understood: [{ want: "book" }] }, { says: "A person!", understood: [{ note: { human: true } }] }, { pass: 1000 }] },
    { config: interpreter, code: { visits: [{ choices: [{ value: 1, text: { en: "the first", es: "la primera" } }] }] }, options: { now, language: "es-MX" }, steps: [{ says: "Cancela mi cita del lunes", understood: [{ want: "cancel", facts: { day: "lunes", visit: "la primera" }, without: "note" }] }, { says: "English please", understood: [{ note: { language: "en" }, without: ["note"], facts: { visit: "the first" } }] }, { agrees: null }] },
    { config: vault, code: { customer: [{ no: { reason: "wrong PIN", say: "That's not it.", stale: ["pin"], free: true } }, { value: { id: 7 } }], articles: [{ value: ["a", "b"] }] }, options: { now }, steps: [{ says: "The contract", understood: [{ want: "contract", facts: { phone: "555 0100", pin: "1" } }] }, { says: "2", understood: [{ facts: { pin: "2" } }] }, { says: "It's about food", understood: [{ facts: { topic: "food", code: "9" }, want: "articles" }] }, { pass: 70_000 }, { hangsUp: true }] },
    { config: { role: "x", can: ["rate"], facts: { sum: { ask: "how much" }, rate: { lookup: "the rate", needs: ["sum"], wait: "I'm looking." } }, pace: { first: 100, again: 100 } }, code: { rate: [{ value: 2, after: 450 }] }, steps: [{ says: "The rate for 5", understood: [{ want: "rate", facts: { sum: "5" } }] }, { pass: 100 }] },
    { config: { ...pay, always: ["rate"], facts: { ...pay.facts, rate: { lookup: "the rate" } }, pace: { quiet: 5000, nudges: 1 } }, code: { rate: [{ value: 2 }] }, steps: [{ pass: 6000 }, { pass: 60_000 }] },
    { config: { role: "x", can: ["pay"], facts: { account: { given: "their account" }, rate: { lookup: "the rate", needs: ["account"] }, pay: { act: "pay", needs: ["rate"], confirm: "Pay at {rate}?" } } }, code: { rate: [{ value: 2 }] }, steps: [{ says: "Pay", understood: [{ want: "pay" }] }, { tell: "account", value: "A-1" }] },
    { config: { role: "x", can: ["pay"], facts: { account: { given: "their account" }, rate: { lookup: "the rate", needs: ["account"], limit: 1000 }, pay: { act: "pay", needs: ["rate"], confirm: "Pay at {rate}?", button: true, wait: "I'm paying.", done: "Paid." } } }, code: { rate: [{ value: 2, after: 100_000 }, { value: 3, after: 20 }], pay: [{ after: 20 }] },
      steps: [{ says: "Pay", understood: [{ want: "pay" }] }, { tell: "account", value: "A-1" }, { pass: 2000 }, { presses: true }, { presses: true }] },
    // It has already asked for the sum when they stay silent.
    { config: { ...pay, pace: { quiet: 5000, nudges: 1 } }, code: { pay: [{}] }, steps: [{ says: "I want to pay", understood: [{ want: "pay" }] }, { pass: 6000 }, { pass: 6000 }, { says: "Hello?" }] },
    { config: interpreter, code: {}, options: { now }, steps: [{ says: "Hola", understood: [{ note: { language: "es", drop: ["nowhere"] } }] }, { says: "Hello", understood: [{ note: { language: "en", want: ["nowhere"] } }] }] },
    { config: { ...pay, facts: { ...pay.facts, sum: {} } }, steps: [] }, { config: pay, options: { today: "x" }, steps: [] },
  ];
}

const entry = (n: number) => ({ time: n, event: { kind: "tick" } });
const day = 24 * 60 * 60_000;
const storeSteps = [
  { steps: [{ load: "a" }, { append: { id: "a", entries: [entry(1)], from: 0 } }, { create: { id: "a", about: { agent: "v1", metadata: { x: [1] } } } }, { load: "a" }, { append: { id: "a", entries: [entry(1), entry(2)], from: 0 } }, { append: { id: "a", entries: [entry(3)], from: 1 } }, { append: { id: "a", entries: [], from: 2 } }, { append: { id: "a", entries: [entry(3)], from: 2 } }, { load: "a" }, { append: { id: "b", entries: [], from: 0 } }, { create: { id: "a", about: {} } }, { load: "a" }] },
  { steps: [{ create: { id: "a", about: {} } }, { after: day / 2, create: { id: "b", about: {} } }, { after: day / 2 - 1, create: { id: "c", about: {} } }, { load: "a" }, { after: 1, load: "a" }, { create: { id: "d", about: {} } }, { load: "a" }, { load: "b" }, { after: day, create: { id: "e", about: {} } }, ...["b", "c", "d", "e"].map((load) => ({ load }))] },
  // Creating it again doesn't move it to the end, so what comes after it stays longer.
  { steps: [{ create: { id: "a", about: {} } }, { after: 1, create: { id: "b", about: {} } }, { after: day - 1, create: { id: "a", about: { agent: "2" } } }, { after: 10, create: { id: "c", about: {} } }, { load: "b" }, { load: "a" }] },
];

const clockSteps = [
  { now: 1000, steps: [{ set: { name: "b", at: 1500 } }, { set: { name: "a", at: 1500 } }, { set: { name: "past", at: 5 } }, { pass: 499 }, { pass: 1 }, { pass: 0 }] },
  { now: 0, steps: [{ set: { name: "a", at: 100, then: [{ set: { name: "b", at: 150 } }, { set: { name: "now", at: 100 } }, { cancel: "c" }] } }, { set: { name: "c", at: 120 } }, { set: { name: "d", at: 200 } }, { cancel: "d" }, { sleep: 130 }, { pass: 1000 }, { pass: 5 }] },
  { now: start, steps: [{ sleep: 0 }, { set: { name: "a", at: start + 10 } }, { pass: 0 }, { pass: 10 }] },
];
