import assert from "node:assert/strict";
import { test } from "node:test";
import { feedOf, issue, memoryStore, type Store } from "../src/chat/index.ts";
import { type Client, connect } from "../src/client.ts";
import * as core from "../src/core/index.ts";
import { type Line, replay, type Request } from "../src/index.ts";
import { Hosted, studio } from "./hosted.ts";
import { random } from "./random.ts";

/*
 * Random chats over a network, with unreliable servers and an unreliable store: two pages of the same user, two servers
 * that share a store, connections that break anywhere, responses that get lost, and a store that is slow, or fails with
 * or without having written. Then everything works again, and both pages have to show what is in the log.
 * After that, one of them ends the chat at an awkward moment.
 *
 * SEED=7 node --test test/unreliable.test.ts       repeats one chat
 * SEEDS=5000 FROM=1 node --test test/unreliable.test.ts   tries more seeds
 */

const seeds = process.env["SEED"]
  ? [Number(process.env["SEED"])]
  : Array.from({ length: Number(process.env["SEEDS"] ?? 150) }, (_, i) => i + Number(process.env["FROM"] ?? 1));

const words = ["I'd like to join", "Friday at 6 PM", "Kim", "join on Friday at 6 PM, for Kim", "yes", "no", "hm?"];

/** A model that notes what the user has just said. */
const listener = ({ prompt }: Request): Line => {
  const said = prompt.messages.findLast((m) => m.who === "person")?.text ?? "";
  const facts = [["chosen", "Friday at 6 PM"], ["name", "Kim"]].flatMap(([fact, value]) =>
    (said.includes(value!) ? [{ fact, value, quote: value }] : []));
  return { say: "Let me see. One thing after the other.", note: { facts, ...(said.includes("join") && { want: "join" }) } };
};

/** Runs one chat, and returns the number of bookings. */
async function chatting(seed: number): Promise<number> {
  const dice = random(seed);
  let calm = true;
  const unlucky = (p: number): boolean => !calm && dice.chance(p);

  const kept = memoryStore();
  const store: Store = {
    create: kept.create,
    async load(id) {
      if (unlucky(0.05)) throw new Error("the store is down");
      return kept.load(id);
    },
    async append(id, entries, from) {
      if (unlucky(0.2)) await first.clock.sleep(dice.one([1, 50, 3000]));
      if (!unlucky(0.03)) return kept.append(id, entries, from);
      if (dice.chance(0.5)) await kept.append(id, entries, from);
      throw new Error("the store is down");
    },
  };
  const booked: string[] = [];
  const early: string[] = [];
  const again = dice.chance(0.5);
  const made = studio(async (key) => {
    const [id, run] = key.split("-") as [string, string];
    if (!replay(made.spec, (await kept.load(id))!.log).runs.some((r) => r.id === Number(run))) early.push(key);
    booked.push(key);
    if (dice.chance(0.3)) await first.clock.sleep(dice.one([10, 5000, 60_000]));
    return true;
  }, again);
  const first = new Hosted(made, { store, idle: 60_000, limits: { perMinute: 1000 }, script: Array(500).fill(listener) });
  const second = new Hosted(made, { store, idle: 60_000, limits: { perMinute: 1000 }, model: first.model, clock: first.clock });
  /** The server that gets new requests. Open streams stay with their server. */
  let server = first;

  const network = async (input: string | URL | globalThis.Request, init: RequestInit = {}): Promise<Response> => {
    if (unlucky(0.05)) throw new TypeError("fetch failed");
    const response = await server.request(String(input), init);
    if (init.method === "POST" && unlucky(0.05)) throw new TypeError("fetch failed");
    return String(input).endsWith("/stream") ? new Response(wire(response.body!, unlucky(0.5) ? dice.below(1000) : Infinity, init.signal!), response) : response;
  };
  const { clock } = first;
  const { id } = (await second.open()).opened;
  const page = async (): Promise<Client> => connect({ url: "/chat", id, token: await issue(id, "s3cret", clock.now()), clock, fetch: network });
  const pages = [await page(), await page()] as const;
  const leave = pages.map((chat) => chat.subscribe(() => {}));

  calm = false;
  for (let step = 0; step < 15; step++) {
    const at = dice.below(2);
    const luck = dice.below(20);
    if (luck < 10) pages[at]!.send(dice.one(words));
    else if (luck < 15) pages[at]!.press(dice.chance(0.7));
    else if (luck < 17) server = dice.one([first, second]);
    else if (luck < 18) {
      leave[at]!();
      await clock.pass(dice.one([10, 100_000]));
      leave[at] = pages[at]!.subscribe(() => {});
    }
    await clock.pass(dice.one([0, 1, 100, 2000, 6000, 20_000]));
  }
  calm = true;
  await clock.pass(200_000);
  // A page whose stream is still open on the old server only finds out when the user writes something. So both pages write.
  for (const chat of [...pages, ...pages]) {
    chat.send("hm?");
    await clock.pass(60_000);
  }

  assert.deepEqual(early, [], "no act starts before the log up to it is stored");
  assert.ok(again || new Set(booked).size === booked.length, "nothing is done twice unless the act has `again`");
  const { log } = (await kept.load(id))!;
  const keys = log.flatMap(({ key }) => key ?? []);
  assert.equal(new Set(keys).size, keys.length, "no message is logged twice");
  const said = feedOf(made.spec, log).flatMap((event) => (event.type === "you" ? [event.text] : []));
  for (const chat of pages) {
    assert.equal(chat.status, "open");
    assert.deepEqual(chat.messages.filter((m) => m.state !== "sent"), [], "everything has arrived");
    assert.deepEqual(chat.messages.flatMap((m) => (m.from === "you" && m.yes === undefined ? [m.text] : [])), said);
  }
  assert.deepEqual({ ...pages[0].snapshot() }, { ...pages[1].snapshot() }, "both pages show the same");

  // Then one page ends the chat, possibly before the last message has been read.
  calm = false;
  const [one, other] = dice.chance(0.5) ? pages : [pages[1], pages[0]];
  one.send(dice.one(words));
  await clock.pass(dice.one([0, 1, 100, 2000]));
  one.end();
  await clock.pass(dice.one([0, 100, 6000]));
  calm = true;
  await clock.pass(100_000);
  other.send("hm?");
  await clock.pass(60_000);
  assert.deepEqual(pages.map(({ status, ending }) => [status, ending]), [["ended", "gone"], ["ended", "gone"]], "both pages know that it is over");
  const whole = (await kept.load(id))!.log;
  const left = whole.findIndex(({ event }) => event.kind === "gone");
  assert.equal(whole.findLastIndex(({ event }) => event.kind === "gone"), left, "the user only leaves once");
  let state = replay(made.spec, whole.slice(0, left));
  for (const { time, event } of whole.slice(left)) {
    state = core.step(made.spec, time, event, state);
    assert.ok(!state.out.some(({ kind }) => kind === "say"), "nothing is said after the user has left");
  }
  assert.equal(state.over, true);
  assert.deepEqual(early, []);
  assert.ok(again || new Set(booked).size === booked.length);
  leave.forEach((stop) => stop());
  return booked.length;
}

/** A connection that breaks after `bytes` bytes, or when the page closes it. */
function wire(body: ReadableStream<Uint8Array>, bytes: number, signal: AbortSignal): ReadableStream<Uint8Array> {
  let left = bytes;
  return body.pipeThrough(new TransformStream<Uint8Array, Uint8Array>({
    start: (controller) => signal.addEventListener("abort", () => controller.error(signal.reason)),
    transform(part, controller) {
      controller.enqueue(part.slice(0, left));
      left -= part.length;
      if (left <= 0) controller.error(new TypeError("network error"));
    },
  }));
}

test("whatever breaks between a page and the store, nothing is lost, shown twice or done too early", async (t) => {
  t.mock.method(Math, "random", () => 0.5); // How long the pages wait before they try again.
  // The chats run at the same time, each with its own clock.
  const bookings = await Promise.all(seeds.map(async (seed) => {
    try {
      return await chatting(seed);
    } catch (error) {
      throw new Error(`it went wrong with SEED=${seed}`, { cause: error });
    }
  }));
  const booked = bookings.reduce((sum, n) => sum + n, 0);
  if (seeds.length > 1) assert.ok(booked > seeds.length / 5, `only ${booked} bookings: this tests too little`);
});
