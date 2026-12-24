import assert from "node:assert/strict";
import { test } from "node:test";
import { setTimeout as sleep } from "node:timers/promises";
import { type Chunk, fallback, type Model } from "../src/index.ts";

/** A model that answers with its name after `ms` milliseconds, or fails. */
const model = (name: string, { ms = 0, fails = false, later = false }: { ms?: number; fails?: boolean; later?: boolean } = {}) => {
  const seen = { asked: 0, stopped: 0 };
  const answer = async (signal: AbortSignal): Promise<string> => {
    seen.asked++;
    signal.addEventListener("abort", () => seen.stopped++, { once: true });
    await sleep(ms, undefined, { signal });
    if (fails) throw new Error(`${name} is down`);
    return name;
  };
  const made: Model = {
    async *reply(_, signal) {
      yield { kind: "text", text: await answer(signal) };
      if (later) throw new Error(`${name} broke off`);
      yield { kind: "text", text: "!" };
    },
    read: async (_, signal) => ((await answer(signal)) === "a" ? "yes" : "no"),
    watch: async (_, signal) => ({ shows: { [await answer(signal)]: true } }),
  };
  return Object.assign(made, { seen });
};
const request = { prompt: { system: "", messages: [], situation: "" } };
const said = async (m: Model, signal = new AbortController().signal): Promise<string> => {
  let text = "";
  for await (const chunk of m.reply(request, signal) as AsyncIterable<Chunk & { text: string }>) text += chunk.text;
  return text;
};
const exchange = { question: "", reply: "", without: [] };
const { signal } = new AbortController();

test("if the first model answers, the others aren't called", async () => {
  const [a, b] = [model("a"), model("b")];
  assert.equal(await said(fallback([a, b])), "a!");
  assert.equal(b.seen.asked, 0);
});

test("if a model fails, the next one answers right away, and is called first for a while", async ({ mock }) => {
  mock.timers.enable({ apis: ["Date"] });
  const errors: unknown[] = [];
  const [a, b] = [model("a", { fails: true }), model("b")];
  const both = fallback([a, b], { rest: 60_000, onError: (error, i) => errors.push([String(error), i]) });
  assert.equal(await said(both), "b!");
  assert.equal(await both.read(exchange, signal), "no");
  assert.deepEqual(await both.watch!({ exchange, signs: [], languages: [] }, signal), { shows: { b: true } });
  assert.equal(a.seen.asked, 1);
  assert.deepEqual(errors, [["Error: a is down", 0]]);
  mock.timers.tick(59_999);
  await said(both);
  assert.equal(a.seen.asked, 1);
  mock.timers.tick(1);
  await said(both);
  assert.equal(a.seen.asked, 2);
});

test("if a model is slow, the next one is called too, and the first to answer wins", async () => {
  const [a, b, c] = [model("a", { ms: 60 }), model("b", { ms: 200 }), model("c")];
  assert.equal(await said(fallback([a, b, c], { after: 40 })), "a!");
  assert.deepEqual([a.seen.asked, b.seen.asked, b.seen.stopped, c.seen.asked], [1, 1, 1, 0]);
  const slow = model("slow", { ms: 5000 });
  assert.equal(await said(fallback([slow, c], { after: 10 })), "c!");
  assert.equal(slow.seen.stopped, 1);
});

test("a reply that breaks off midway isn't started again by another model", async () => {
  const b = model("b");
  await assert.rejects(said(fallback([model("a", { later: true }), b])), /a broke off/);
  assert.equal(b.seen.asked, 0);
});

test("it fails if all models fail, and all of them are stopped if the call is aborted", async () => {
  await assert.rejects(said(fallback([model("a", { fails: true }), model("b", { fails: true })])), /b is down/);
  const stop = new AbortController();
  const [a, b] = [model("a", { ms: 5000 }), model("b", { ms: 5000 })];
  const answer = said(fallback([a, b], { after: 5 }), stop.signal);
  while (b.seen.asked === 0) await sleep(1);
  stop.abort(new Error("they said something else"));
  await assert.rejects(answer, /they said something else|aborted/);
  assert.deepEqual([a.seen.stopped, b.seen.stopped], [1, 1]);
  assert.throws(() => fallback([]), /at least one/);
  assert.throws(() => fallback([a, { ...b, watch: undefined } as never]), /can't be combined/);
});
