import assert from "node:assert/strict";
import { test } from "node:test";
import { setTimeout } from "node:timers/promises";
import {
  act, agent, ask, type Call, choices, fromConfig, lookup, no, pick, remote, serve, sign, signatureHeader, toConfig, verified, worded,
} from "../src/index.ts";
import { transfer } from "../src/twilio/index.ts";
import { Stage } from "./stage.ts";

/* Your code runs on one server and the conversation on another. Both have to interpret every result the same way. */

const secret = "s3cret";
const url = "https://example.com/decorum";
const call = { key: "k", signal: new AbortController().signal };

/** Calls the tools of `from` like a conversation on another server would. */
const far = (from: Parameters<typeof serve>[0], errors: unknown[] = []) => {
  const handler = serve(from, { secret, onError: (error) => errors.push(error) });
  return remote({ url, secret, about: { conversation: "c1" }, fetch: (to, init) => handler(new Request(to, init)) });
};

test("an act that returns false counts as not done, locally and remotely", async () => {
  const book = act("book a table", { confirm: false, done: "Booked.", do: () => false, text: () => "it is booked" });
  const here = agent({ role: "You are Robin.", can: { book } });
  for (const made of [here, fromConfig(toConfig(here), far(here))]) {
    const stage = await new Stage(made, { script: [{ note: { want: ["book"] } }, { say: "It did not work." }] }).begin();
    await stage.says("Book it");
    await setTimeout(20);
    await stage.pass(0);
    assert.deepEqual(stage.state.deeds, []);
  }
});

test("a conversation with an agent from JSON whose code runs on another server", async () => {
  const booked: unknown[] = [];
  const day = ask("which day");
  const tables = lookup("free tables", { needs: { day }, do: () => choices([{ id: 1, at: "6 PM" }, { id: 2, at: "8 PM" }], (t) => t.at) });
  const table = pick("the one they chose", { tables });
  const book = act("book a table", {
    needs: { day, table }, confirm: "{table} on {day}?", done: "Booked: {book}.",
    do: ({ day, table }, { key }) => { booked.push([day, table, key]); return { code: "X7" }; },
    text: ({ code }) => `your code is ${code}`,
  });
  const here = agent({ role: "You are Robin.", can: { book } });
  const hosted = fromConfig(toConfig(here), far(here));
  const note = (fact: string, value: string) => ({ fact, value, quote: value });
  const stage = new Stage(hosted, {
    script: [
      { say: "Let me look.", note: { want: "book", facts: [note("day", "friday")] } }, { say: "Which one?" },
      { note: { facts: [note("table", "8 PM")] } }, { say: "" }, { say: "" },
    ],
    read: ({ reply }) => (reply === "yes" ? "yes" : "other"),
  });
  await stage.begin();
  for (const words of ["friday", "8 PM", "yes"]) {
    await stage.says(words);
    // Signing takes real time, which the test's clock doesn't cover.
    while (stage.state.runs.length > 0) {
      await setTimeout(1);
      await stage.pass(0);
    }
  }
  assert.deepEqual(stage.errors, []);
  assert.deepEqual(booked, [["friday", { id: 2, at: "8 PM" }, "test-10"]]);
  assert.equal(stage.reply, "Booked: your code is X7.");
});

test("every kind of result arrives unchanged", async () => {
  const errors: unknown[] = [];
  const tools = far({
    nothing: () => undefined, none: () => null, not: () => no("we are closed"), number: () => 4.5, object: () => ({ a: [1] }),
    list: () => choices(["a", "b"], (x) => x.toUpperCase()), breaks: () => { throw new Error("secret detail"); },
    person: () => transfer({ to: "+15550123", accept: true }),
    words: () => worded(45, "45 dollars"), who: (_: unknown, { about }: Call) => about,
  }, errors);
  assert.deepEqual(await tools("words", {}, call), worded(45, "45 dollars"));
  assert.deepEqual(await tools("who", {}, call), { conversation: "c1" });
  assert.equal(await tools("nothing", {}, call), undefined);
  assert.equal(await tools("none", {}, call), null);
  await assert.rejects(async () => tools("not", {}, call), (error: { reason?: string }) => error.reason === "we are closed");
  assert.equal(await tools("number", {}, call), 4.5);
  assert.deepEqual(await tools("object", {}, call), { a: [1] });
  assert.deepEqual(await tools("list", {}, call), choices(["a", "b"], (x) => x.toUpperCase()));
  assert.deepEqual(await tools("person", {}, call), { transfer: { to: "+15550123", accept: true } });
  await assert.rejects(async () => tools("breaks", {}, call), /^Error: the server responded to breaks with status 500$/);
  await assert.rejects(async () => tools("toString", {}, call), /status 404/);
  assert.equal(errors.length, 1);
});

test("lists of choices are restored on the other side, even inside an `either`", async () => {
  const got: unknown[] = [];
  const list = choices([1, 2], (n) => `number ${n}`);
  await far((name, values) => { got.push(name, values); })("x", { list, way: { list, n: 3 }, object: { list: [1] } }, call);
  assert.deepEqual(got, ["x", { list, way: { list, n: 3 }, object: { list: [1] } }]);
});

test("only requests with a valid and recent signature are answered", async () => {
  const body = JSON.stringify({ tool: "x", values: {}, key: "k" });
  const now = Date.now();
  const ran: string[] = [];
  const handler = serve({ x: () => { ran.push("x"); } }, { secret: ["old", secret] });
  const status = async (signature: string | undefined, sent = body) =>
    (await handler(new Request(url, { method: "POST", body: sent, headers: signature === undefined ? {} : { [signatureHeader]: signature } }))).status;
  assert.equal(await status(await sign(body, secret)), 200);
  assert.equal(await status(await sign(body, "old")), 200);
  assert.equal(ran.length, 2);
  assert.equal(await status(undefined), 401);
  assert.equal(await status(""), 401);
  assert.equal(await status(await sign(body, "wrong")), 401);
  assert.equal(await status(await sign(body, secret), body.replace("k", "j")), 401);
  assert.equal(await status(await sign(body, secret, now - 6 * 60_000)), 401);
  assert.equal(await status(await sign(body, secret, now + 6 * 60_000)), 401);
  assert.equal(await status(await sign("[]", secret), "[]"), 401);
  assert.equal(await status(await sign("{", secret), "{"), 401);
  assert.equal(await status(`t=${Math.floor(now / 1000)},v1=`), 401);
  assert.equal(ran.length, 2);
  assert.equal((await handler(new Request(url))).status, 405);
  const empty = new Request(url, { method: "POST", body, headers: { [signatureHeader]: await sign(body, "x") } });
  assert.equal(await verified(empty, []), undefined);
});

test("an invalid response is an error, and doesn't count as a no()", async () => {
  const answers = (answer: unknown, status = 200) =>
    remote({ url, secret, fetch: async () => Response.json(answer, { status }) })("x", {}, call);
  await assert.rejects(answers([]), /isn't an object/);
  await assert.rejects(answers({ choices: ["a"] }), /list of objects/);
  await assert.rejects(answers({ no: "x" }, 503), /status 503/);
});

