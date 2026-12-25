import { basename } from "node:path";
import { isDeepStrictEqual } from "node:util";
import * as core from "../../core/index.ts";
import type { Conversation, Entry } from "../../conversation.ts";
import type { Agent } from "../../define.ts";
import type { Claim } from "../../claims.ts";
import { doneIn, type Turn } from "../../evals.ts";
import type { Understood } from "../../test.ts";
import type { StandIn } from "../../stand-ins.ts";
import type { Loaded } from "../project.ts";
import { version } from "../version.ts";
import { answersIn } from "./answers.ts";
import type { Draft } from "./messages.ts";
import type { Secrets } from "./secrets.ts";

/*
 * Turns the conversation so far into something to keep: a log for a bug report, or a draft of an eval or a test. Everything that
 * was said is copied word for word, so users have to check it before they share it. The values of secret facts are left out.
 */

const hidden = "(secret)";

export interface Talked {
  readonly talk: Conversation;
  readonly agent: Agent;
  /** The file of the agent. */
  readonly source: Loaded;
  readonly secrets: Secrets;
  readonly timeZone?: string | undefined;
}

export function draftOf(what: Draft, { talk, agent, source, secrets, timeZone }: Talked): string {
  if (what === "log") return JSON.stringify({ decorum: version(), node: process.version, agent: source.name, log: secrets.hide(redacted(talk, secrets)) }, null, 1);
  // This has to happen before it becomes code, because a value with a quote in it is escaped there and wouldn't be found.
  const story = secrets.hide(storyOf(talk, secrets, timeZone));
  if (what === "test") return testOf(story, source);
  return evalOf(story, secrets.hide(answersIn(talk, agent.options.languages, secrets)), secrets);
}

/** Returns the log without the values of secret facts. */
function redacted({ spec, log }: Conversation, secrets: Secrets): Entry[] {
  const secret = core.makeValue({ data: JSON.stringify(hidden), text: hidden });
  const note = (n: core.Note): core.Note => (secrets.has(n.fact) ? { fact: n.fact, value: secret, quote: hidden } : n);
  const facts = new Map<number, string>();
  let state = core.makeState({});
  return log.map((entry) => {
    const { time, event } = entry;
    state = core.step(spec, time, event, state);
    for (const effect of state.out) if (effect.kind === "run") facts.set(effect.id, effect.fact);
    if (event.kind === "told" && event.value !== null && secrets.has(event.fact)) return { ...entry, event: { ...event, value: secret } };
    if (event.kind === "ran" && event.outcome.kind === "ok" && secrets.has(facts.get(event.run) ?? "")) return { ...entry, event: { ...event, outcome: { ...event.outcome, value: secret } } };
    if (event.kind !== "noted") return entry;
    const { notes } = event;
    return { ...entry, event: { ...event, notes: { ...notes, facts: notes.facts.map(note), suppose: notes.suppose.map((s) => ({ ...s, given: s.given.map(note) })) } } };
  });
}

/** A conversation as a list of what the user and the app did, with the acts that were done. */
interface Story {
  /** When it began, in the agent's time zone and in a format that `new Date` reads. */
  readonly now: string;
  readonly given: Readonly<Record<string, unknown>>;
  readonly moves: readonly Move[];
  /** The values that each act was done with. The list is empty for an act that was wanted but not done. */
  readonly done: Readonly<Record<string, readonly unknown[]>>;
}

type Move =
  | {
    readonly kind: "says";
    readonly text: string;
    reading: core.Reading;
    /** The `watch` facts that the message shows, or that it says are no longer true. */
    shows: Readonly<Record<string, boolean>>;
    /** The language that the conversation changed to with this message. */
    language?: string;
    /** What the model understood, for each of its answers. */
    readonly understood: Understood[];
  }
  | { readonly kind: "press"; readonly yes: boolean }
  | { readonly kind: "tell"; readonly name: string; readonly value: unknown }
  | { readonly kind: "end" };

function storyOf(talk: Conversation, secrets: Secrets, timeZone: string | undefined): Story {
  const { spec, log } = talk;
  const valueOf = (fact: string, { data, text }: core.Value): unknown => {
    if (secrets.has(fact)) return hidden;
    const value: unknown = data === "" ? text : JSON.parse(data);
    return typeof value === "object" && value !== null ? text : value;
  };
  const given: Record<string, unknown> = {};
  const moves: Move[] = [];
  const wanted = new Set<string>();
  let state = core.makeState({});
  let begun = false;
  for (const { time, event } of log) {
    const { question } = state;
    state = core.step(spec, time, event, state);
    const last = moves.findLast((move) => move.kind === "says");
    for (const want of state.wants) wanted.add(want);
    switch (event.kind) {
      case "begin":
        begun = true;
        break;
      case "told": {
        if (event.fact === "language" && last !== undefined && event.value !== null) last.language = JSON.parse(event.value.data) as string;
        if (event.fact === "today" || event.fact === "language") break;
        const value = event.value === null ? undefined : secrets.has(event.fact) ? hidden : JSON.parse(event.value.data) as unknown;
        if (begun) moves.push({ kind: "tell", name: event.fact, value });
        else given[event.fact] = value;
        break;
      }
      case "said":
        // If the user was still talking when they hung up, their words come after that in the log, but they were said before.
        if (event.text.trim() !== "") moves.splice(moves.at(-1)?.kind === "end" ? -1 : moves.length, 0, { kind: "says", text: event.text, reading: "other", shows: {}, understood: [] });
        break;
      case "pressed":
        if (question?.turn === event.turn) moves.push({ kind: "press", yes: event.yes });
        break;
      case "gone":
        if (!moves.some(({ kind }) => kind === "end")) moves.push({ kind: "end" });
        break;
      case "read":
        if (last !== undefined) last.reading = event.reading;
        break;
      case "sensed":
        if (last !== undefined) last.shows = Object.fromEntries(event.found.map((n) => [n.fact, n.value.data === "true"]));
        break;
      case "noted":
        last?.understood.push(understoodFrom(event.notes, valueOf));
        break;
    }
  }
  const acts = spec.facts.map((f) => f.name).filter((name) => core.agentIsAct(spec, name) && (wanted.has(name) || talk.state.deeds.some((d) => d.fact === name)));
  const without = (values: Record<string, unknown>): Record<string, unknown> =>
    Object.fromEntries(Object.entries(values).map(([name, value]) => [name, secrets.has(name) ? hidden : value]));
  const begins = new Date(log[0]?.time ?? Date.now());
  return {
    now: begins.toLocaleString("sv", { timeZone }).replace(" ", "T"),
    given, moves, done: Object.fromEntries(acts.map((act) => [act, doneIn(talk, act).map(without)])),
  };
}

function understoodFrom(notes: core.Notes, valueOf: (fact: string, value: core.Value) => unknown): Understood {
  const { want, facts, without, drop, suppose, wait, human, bye } = notes;
  const note = {
    ...(drop.length > 0 && { drop }), ...(wait && { wait }), ...(human && { human }), ...(bye && { bye }),
    ...(suppose.length > 0 && { suppose: suppose.map(({ fact, given }) => ({ fact, given: given.map((n) => ({ fact: n.fact, value: valueOf(n.fact, n.value) })) })) }),
  };
  return {
    ...(want.length > 0 && { want: want.length === 1 ? want[0]! : want }),
    ...(facts.length > 0 && { facts: Object.fromEntries(facts.map((n) => [n.fact, valueOf(n.fact, n.value) as string])) }),
    ...(without.length > 0 && { without: without.map((n) => n.fact) }),
    ...(Object.keys(note).length > 0 && { note }),
  };
}

const name = "describe what should happen here";

function evalOf({ now, given, moves, done }: Story, tools: readonly StandIn[], secrets: Secrets): string {
  const person = moves.flatMap((move): Turn[] =>
    move.kind === "says" ? [move.text] : move.kind === "press" ? [{ press: move.yes }] : move.kind === "tell" ? [{ tell: { [move.name]: move.value ?? null } }] : []);
  const holds = Object.entries(done).flatMap(([act, deeds]): Claim[] => {
    const open = deeds.map((values) => Object.fromEntries(Object.entries(values as object).filter(([name]) => !secrets.has(name))));
    const each = open.filter((values, i) => open.findIndex((other) => isDeepStrictEqual(other, values)) === i);
    if (each.length === 0) return [{ notDone: act }];
    return each.map((values) => {
      const times = open.filter((other) => isDeepStrictEqual(other, values)).length;
      return { done: act, ...(Object.keys(values).length > 0 && { values }), ...(times > 1 && { times }) };
    });
  });
  const list = (items: readonly unknown[]): string => (items.length === 0 ? "[]" : `[\n${items.map((item) => `    ${source(item)},\n`).join("")}  ]`);
  return `// Add this to the list in evals.ts. For the dates in it, the file also needs: export const today = ${source(now.slice(0, 16))};
{
  name: ${source(name)},
  // These messages are sent word for word. If you describe the user in a text instead, a model plays them.
  person: ${list(person)},${Object.keys(given).length === 0 ? "" : `\n  given: ${source(given)},`}
  // What your code returned. The eval uses these answers and doesn't call it.
  tools: ${list(tools)},
  // What has to be true at the end.
  holds: ${list(holds)},
},
`;
}

function testOf({ now, given, moves, done }: Story, { file, makes }: Loaded): string {
  const lines = moves.map((move) => {
    if (move.kind === "press") return `await talk.presses(${move.yes});`;
    if (move.kind === "end") return "await talk.hangsUp();";
    if (move.kind === "tell") return `await talk.tell(${source(move.name)}, ${source(move.value)});`;
    const how = move.reading === "yes" ? "agrees" : move.reading === "no" ? "refuses" : "says";
    const { understood: [first, ...others], shows, language } = move;
    const all: Understood[] = [{
      ...first,
      ...(Object.keys(shows).length > 0 && { shows: Object.values(shows).every(Boolean) ? Object.keys(shows) : shows }),
      ...(language !== undefined && { note: { language, ...first?.note } }),
    }, ...others];
    // Empty notes at the end make no difference, so we leave them out.
    const notes = all.slice(0, all.findLastIndex((u) => Object.keys(u).length > 0) + 1);
    return `await talk.${how}(${[move.text, ...notes].map(source).join(", ")});`;
  });
  const checks = Object.entries(done).map(([act, values]) => `assert.deepEqual(talk.done(${source(act)}), ${source(values)});`);
  const options = { ...(Object.keys(given).length > 0 && { given }) };
  return `import assert from "node:assert/strict";
import { test } from "node:test";
import { rehearse } from "decorum-ai/test";
import ${makes ? "make" : "agent"} from "./${basename(file)}";

// After each message comes what the model understood. Change it to see what happens when the model gets it wrong.
test(${source(name)}, async () => {
  const talk = await rehearse(${makes ? "make()" : "agent"}, { now: new Date(${source(now)})${source(options).replace(/^\{\}$/, "").replace(/^\{ (.+) \}$/s, ", $1")} });
${lines.map((line) => `  ${line}`).join("\n")}
${checks.length === 0 ? "  // Add your own checks here." : checks.map((line) => `  ${line}`).join("\n")}
});
`;
}

/** Writes a value as TypeScript code. */
function source(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(source).join(", ")}]`;
  if (typeof value !== "object" || value === null) return value === undefined ? "undefined" : JSON.stringify(value);
  const fields = Object.entries(value).map(([key, x]) => `${/^[A-Za-z_$][\w$]*$/.test(key) ? key : JSON.stringify(key)}: ${source(x)}`);
  return fields.length === 0 ? "{}" : `{ ${fields.join(", ")} }`;
}
