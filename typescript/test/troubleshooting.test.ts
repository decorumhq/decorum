import assert from "node:assert/strict";
import { test } from "node:test";
import {
  act, agent, type AgentConfig, AgentError, answered, ask, atMost, type Choices, choices, Conversation, dateIn, either, type Fact, fromConfig, given, is, know, lookup, number, pick, say,
  ScriptedModel, toConfig, yesNo,
} from "../src/index.ts";
import { pages } from "./pages.ts";

/* Checks that the messages on the troubleshooting page are the real ones, by triggering each of them. */

const role = "You are Robin.";
const work = { confirm: false, do() {} } as const;
const day = ask("which day");
const phone = ask("their phone");
const mail = ask("their address for email");
const allergies = ask("their allergies", { optional: true });
const secret = lookup("something secret", { secret: true, do: () => choices(["a"], String) });
const both = ["en", "es"];

/** An agent that can book a table. The mistake is in `book` or `options`. */
const booking = (book: object, options: object = {}) => agent({ role, ...options, can: { book: act("book", { ...work, ...book }) } });
const json = (config: object, tools: Parameters<typeof fromConfig>[1] = () => null) => fromConfig(config as AgentConfig, tools);
const talk = (robin = agent({ role }), options: object = {}) =>
  new Conversation(robin, { model: new ScriptedModel([]), output: { say() {}, hush() {} }, ...options });

/** Eight layers of three facts, each of which needs all three facts of the layer below. */
const tangle = () => {
  let layer: Record<string, Fact<any>> = { a: ask("a"), b: ask("b"), c: ask("c") };
  for (let depth = 0; depth < 8; depth++) {
    const needs = layer;
    layer = Object.fromEntries(["a", "b", "c"].map((x) => [`${x}${depth}`, lookup(`${x}${depth}`, { needs, do: () => "x" })]));
  }
  return booking({ needs: layer });
};

const mistakes: (() => unknown)[] = [
  () => agent({ role, can: { phone, mobile: phone } }),
  () => booking({ needs: { regular: ask("whether they have been here before", { as: yesNo, optional: true }) } }),
  () => booking({ needs: { day, first: lookup("the first visit", { needs: { day: ask("the day of the first visit") }, do() {} }) } }),
  () => agent({ role, can: { today: day, "first-name": phone } }),
  () => agent({ role, can: { cancel: act("cancel", { ...work, changes: [lookup("their visits", { do() {} })] }) } }),
  () => agent({ role, knows: { fees: phone as Fact<any> } }),
  () => booking({ needs: { day }, confirm: "Shall I book it?" }),
  () => booking({ done: "We will call {phone}." }),
  () => booking({ needs: { contact: either({ phone }, { mail }) }, confirm: "We will use {phone}. All right?" }),
  () => booking({ needs: { contact: either({ phone: ask("their phone", { secret: true }) }, { mail }) }, confirm: "We will use {mail}. All right?" }),
  () => booking({ needs: { patient: secret }, confirm: "For {patient}?" }),
  () => booking({ needs: { allergies }, confirm: "With {allergies}?" }),
  () => agent({ role, can: { privacy: say("") } }),
  () => booking({ needs: { fees: know("the fees", "$40") } }),
  () => agent({ role, can: { a: act("a", { ...work, needs: { contact: either() } }) } }),
  () => agent({ role, can: { a: act("a", { ...work, needs: { contact: either({}) } }) } }),
  () => agent({ role, can: { b: act("b", { ...work, needs: { a: [] } }) } }),
  () => agent({ role, can: { visit: pick("which visit", { visits: secret }) } }),
  () => agent({ role, pace: { limit: 0 }, can: { a: lookup("a", { tries: 0, limit: 0, do() {} }) } }),
  tangle,
  () => agent({ role, opening: { en: "Hi", es: "Hola" } }),
  () => agent({ role, languages: ["en", "es", "es"], opening: { en: "Hi", fr: "Salut" } }),
  () => booking({ needs: { day }, confirm: { en: "On {day}?", es: "¿Sí?" } }, { languages: both, fillers: [], fallback: "?" }),
  () => json({ rolle: role, facts: { day: {} } }),
  () => json({ role, facts: { book: { act: "book", confirm: false, needs: ["tabels"] } }, can: ["book"] }),
  () => json({ role, facts: { tables: { lookup: "tables" } }, can: ["tables"] }, {}),
  () => json({ role, facts: { tables: { lookup: "tables" } } }),
  () => json({ role, facts: { a: { ask: "a", needs: ["b"] }, b: { ask: "b", needs: ["a"] } }, can: ["a"] }),
  () => json({ role, facts: { day: { ask: "day" }, time: { pick: "time", from: "day" } }, can: ["time"] }),
  () => json({ role, facts: { gift: { ask: "gift", unasked: true } }, can: ["gift"] }),
  () => json({ role, facts: { fees: { ask: "fees" } }, knows: { fees: "$40" }, can: ["fees"] }),
  () => toConfig(agent({ role, can: { money: ask("money", { as: { hint: "", read: (text) => ({ value: text, text }) } }) } })),
  () => pick("…", {} as { visits: typeof secret }),
  () => pick("…", { visits: secret }, { needs: { visits: answered(secret) } }),
  () => atMost(ask("the amount", { as: number }), 0.00001),
  () => atMost(ask("the amount", { as: number }), 1_000_000_000_000),
  () => booking({ needs: { regular: is(ask("whether they have been here before", { as: yesNo }), "yes" as never) } }),
  () => booking({ needs: { day: atMost(day as Fact<any>, 5) } }),
  () => booking({ needs: { contact: either({ inner: either({ phone }) as never }) } }),
  () => agent({ role, languages: ["en", "es_MX"], fillers: [], fallback: "?" }),
  () => agent({ role, can: { day: ask("which day", { as: dateIn("de_DE") }) } }),
  () => talk(agent({ role, human: true })),
  () => talk(undefined, { output: { say() {}, hush() {}, pace: { first: 0, again: 0, limit: 0, quiet: 0, nudges: 0, watch: 0 } } }),
  () => talk().tell("customer", "Kim"),
  () => {
    const visits = given<Choices<string>>("their visits");
    talk(agent({ role, can: { visit: pick("which visit", { visits }) } })).tell("visits", ["Monday"]);
  },
  () => {
    const errors: unknown[] = [];
    talk(undefined, { without: ["fly"], onError: (error: unknown) => errors.push(error) }).begin();
    throw errors[0];
  },
  () => talk().speak("fr"),
];

const messagesOf = (mistake: () => unknown): readonly string[] => {
  try {
    mistake();
  } catch (error) {
    return error instanceof AgentError ? error.problems : [(error as Error).message.replace(/^decorum: /, "")];
  }
  throw new Error(`this doesn't throw: ${mistake}`);
};

test("every message on the troubleshooting page is a real one", () => {
  const { body } = pages.find(({ path }) => path === "troubleshooting.md")!;
  const shown = [...body.matchAll(/^\| (`.*?`) \| /gm)].flatMap(([, cell]) => [...cell!.matchAll(/`([^`]+)`/g)].map(([, text]) => text!));
  assert.ok(shown.length > 30);
  const real = mistakes.flatMap(messagesOf).map((text) => text.replaceAll("`", ""));
  /** Numbers depend on the agent, and `…` stands for anything. */
  const pattern = (text: string) => new RegExp(text.split(/…|\d{4}/).map((part) => part.trim().replaceAll(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("[^]*"));
  assert.deepEqual(shown.filter((text) => !real.some((message) => pattern(text).test(message))), []);
});
