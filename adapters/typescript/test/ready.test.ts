import assert from "node:assert/strict";
import { test } from "node:test";
import { act, agent, ask, Conversation, say } from "../src/index.ts";
import { FakeClock, Stage } from "./stage.ts";

/*
 * With `ready`, nothing leaves a conversation before the log up to it is stored. Otherwise a crash could lose the end
 * of the log although the user has already seen its effects.
 */

/** A slow store for the log. `stored` is the number of entries that are written. */
function slowStore(clock: FakeClock, delay = 100) {
  const store = { length: 0, stored: 0, broken: false };
  const ready = async (): Promise<void> => {
    const { length } = store;
    await clock.sleep(delay);
    if (store.broken) throw new Error("another server has taken over");
    store.stored = Math.max(store.stored, length);
  };
  return { store, options: { ready, onStep: () => void store.length++ } };
}

function hold(make: () => Parameters<typeof agent>[0], delay?: number) {
  const clock = new FakeClock();
  const { store, options } = slowStore(clock, delay);
  /** The calls of the output, in order. */
  const left: string[] = [];
  const talk: Conversation = new Conversation(agent(make()), {
    clock, ...options, model: { reply: async function* () { yield { kind: "text", text: "Hello. How are you?" }; yield { kind: "note", input: {} }; }, read: async () => "yes" },
    output: {
      say: (id, text) => void left.push(`say ${id} ${text.trim()}`),
      close: (id) => void left.push(`close ${id}`),
      hush: () => void left.push("hush"),
      leave: () => void left.push("leave"),
      handoff: () => void left.push("handoff"),
    },
  });
  return { clock, store, left, talk };
}

test("nothing is said before the log is stored, and the order stays the same", async () => {
  const { clock, left, talk } = hold(() => ({ role: "x", opening: "Welcome." }));
  talk.begin();
  await clock.pass(99);
  assert.deepEqual(left, []);
  await clock.pass(1);
  assert.deepEqual(left, ["say 1 Welcome.", "close 1"]);
  talk.heard(1);
  talk.said("Hi");
  await clock.pass(100);
  const id = talk.state.talk.at(-1)!.id;
  assert.deepEqual(left.slice(2), [`say ${id} Hello.`, `say ${id} How are you?`, `close ${id}`]);
});

test("a text that is still waiting for the store doesn't count as heard", async () => {
  const { clock, left, talk } = hold(() => ({ role: "x", opening: "One. Two." }), 100);
  talk.begin();
  await clock.pass(100);
  talk.heard(0);
  talk.said("Hi");
  await clock.pass(50);
  const id = talk.state.talk.at(-1)!.id;
  // The output hasn't received the text yet, so this report doesn't count.
  talk.heard(id);
  assert.equal(talk.state.talk.at(-1)!.hearing, "saying");
  await clock.pass(100);
  talk.heard(id);
  assert.equal(talk.state.talk.at(-1)!.hearing, "heard");
  assert.equal(left.filter((line) => line.startsWith("say")).length, 3);
});

test("`hush` doesn't wait for the store, and a text that was still waiting is never said", async () => {
  const { clock, left, talk } = hold(() => ({ role: "x", opening: "Welcome." }));
  talk.begin();
  await clock.pass(100);
  talk.heard(0);
  talk.said("Hi");
  await clock.pass(50);
  const id = talk.state.talk.at(-1)!.id;
  talk.speaking();
  assert.equal(left.at(-1), "hush");
  await clock.pass(1000);
  assert.deepEqual(left.filter((line) => line.startsWith(`say ${id} `)), []);
  assert.equal(talk.state.talk.find((t) => t.id === id)?.text ?? "", "");
});

test("an act starts once the yes to it is stored", async () => {
  const log: string[] = [];
  let stored = 0;
  const pay = act("pay", { needs: { sum: ask("how much") }, confirm: "Pay {sum}?", do: () => void log.push(`paid, with ${stored} entries stored`) });
  const stage: Stage = new Stage(agent({ role: "x", can: { pay } }), {
    script: [{ note: { want: ["pay"], facts: [{ fact: "sum", value: "five", quote: "five" }] } }, {}],
    read: () => "yes",
    options: {
      onStep: ({ event }, _) => void (event.kind === "read" && log.push(`a yes, as entry ${stage.talk.log.length}`)),
      ready: async () => {
        const { length } = stage.talk.log;
        await stage.clock.sleep(100);
        stored = Math.max(stored, length);
      },
    },
  });
  await stage.begin();
  await stage.says("Pay five", 1000);
  assert.equal(stage.reply, "Pay five?");
  await stage.says("Yes", 99);
  const [yes] = log;
  assert.equal(log.length, 1);
  await stage.pass(1);
  assert.equal(log[1], yes!.replace("a yes, as entry", "paid, with") + " entries stored");
});

test("if storing fails because another server has taken over, nothing more is said", async () => {
  const { clock, store, left, talk } = hold(() => ({ role: "x", opening: "Welcome." }));
  talk.begin();
  store.broken = true;
  await clock.pass(100);
  store.broken = false;
  talk.said("Hi");
  await clock.pass(1000);
  assert.deepEqual(left.filter((line) => line !== "hush"), []);
});

test("a `say` line only counts as known once it was heard", async () => {
  const notice = say("Calls are recorded.");
  const { clock, left, talk } = hold(() => ({ role: "x", always: { notice } }));
  talk.begin();
  await clock.pass(100);
  assert.match(left.join(), /Calls are recorded\./);
  assert.ok(!talk.known.some((k) => k.fact === "notice"));
  talk.heard(Number(left[0]!.split(" ")[1]));
  assert.ok(talk.known.some((k) => k.fact === "notice"));
});
