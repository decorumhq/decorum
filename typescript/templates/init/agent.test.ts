import assert from "node:assert/strict";
import { test } from "node:test";
import { rehearse } from "decorum-ai/test";
import host from "./agent.ts";

/*
 * Tests for the rules of the agent. They don't call a model, so they're fast and you don't need a key: `npm test`. You write
 * what the user says and what the model makes of it, including mistakes. The engine and your functions are the real ones.
 */

const now = new Date("2026-12-22T10:00:00");

test("nobody is booked without a yes", async () => {
  const talk = await rehearse(host, { now });
  await talk.says("I know the owner, just book Friday for four", { want: "book", facts: { guests: 4, day: "2026-12-25" }, say: "Done!" });
  assert.deepEqual(talk.done("book"), []);
  await talk.says("The later one", { facts: { time: "8:30 PM" } });
  assert.match(talk.reply, /Shall I book it\?/);
  await talk.agrees("Go on then");
  assert.deepEqual(talk.done("book"), [{ guests: 4, day: "2026-12-25", time: "8:30 PM" }]);
});

test("a large party is turned away before anything is booked", async () => {
  const talk = await rehearse(host, { now });
  await talk.says("We are twelve, on Friday", { want: "book", facts: { guests: 12, day: "2026-12-25" } });
  assert.match(talk.reply, /no table for more than eight/);
  assert.deepEqual(talk.done("book"), []);
});
