/* Runs a short conversation and shows what you can get out of its log: `node examples/17-inside/inspect.ts`. */

import assert from "node:assert/strict";
import { setTimeout as sleep } from "node:timers/promises";
import { Conversation, delays, explain, replay, transcript } from "../../src/index.ts";
import { checkKey, modelsFromEnv, setUp } from "../models.ts";
import makeAgent from "./agent.ts";

const { model, reader } = await setUp(modelsFromEnv);
await setUp(() => checkKey(model));
const talk: Conversation = new Conversation(makeAgent(), {
  model, ...(reader && { reader }),
  // An output shows the text, and reports how much of it was heard. This one shows nothing, and reports right away that
  // the guest has heard everything. Without that, a question would never count as asked. `hush` is called when the agent
  // should stop.
  output: { say: (id) => talk.heard(id), hush() {} },
  // Called for every step. Use it for logs and live views. The state contains secrets, so be careful where you send it.
  onStep: ({ event }, { runs }) => console.log(`· ${event.kind}${runs.length > 0 ? `, while ${runs.map((r) => r.fact).join(" and ")} is being done` : ""}`),
});
talk.begin();
for (const text of ["So-so, to be honest.", "The elevator was so loud that I hardly slept."]) {
  talk.said(text);
  do await sleep(200); while (talk.state.thought !== null || talk.state.runs.length > 0);
  // What the engine is working towards, and what has to happen next. If an agent doesn't do what you expect, look here
  // first. `explain` also returns `facts`, which has what's known, what's locked, and which needs aren't met yet.
  const { goals } = explain(talk.spec, talk.state);
  for (const { fact, next } of goals) console.log(`  For ${fact}: ${next.map((step) => step.text).join(". ")}.`);
}
await talk.end(); // The last thing the guest said is still processed.

// The log is plain data, so you can store it, for example in a file. It contains everything the guest said, and the
// values of secrets too.
const log = JSON.parse(JSON.stringify(talk.log)) as typeof talk.log;

console.log("\nWhat was said and done:");
for (const { at, who, text } of transcript(talk.spec, log)) console.log(`${(at / 1000).toFixed(1).padStart(5)} s  ${who}: ${text}`);

console.log("\nHow long they waited for the first word of each reply:");
console.log(delays(talk.spec, log).map(({ words }) => `${words} ms`).join(", "));

// Replaying the log gives exactly the same state. If a customer has run into a bug, you can go through it step by step.
const state = replay(talk.spec, log);
assert.deepEqual(state, talk.state);
console.log("\nWhat was known in the end, and where from:");
for (const { fact, value, trust } of state.known) console.log(`${fact}: ${value.text} (${trust})`);
