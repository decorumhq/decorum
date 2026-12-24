import assert from "node:assert/strict";
import { test } from "node:test";
import { act, agent, memoryStore, type Request, transcript } from "../src/index.ts";
import { booking, Hosted, soon, studio } from "./hosted.ts";
import { Line, type LineSetup } from "./line.ts";
import { random } from "./random.ts";

/* What happens with the user's last words when they hang up or end a chat. */

const drip = {
  say: "Oh dear.",
  note: { want: "visit", facts: [{ fact: "problem", value: "a dripping tap" }, { fact: "address", value: "4 Mill Road", quote: "4 mill road" }] },
};
const thursday = { note: { facts: [{ fact: "time", value: "Thursday at 10 AM", quote: "thursday" }] } };

/** A call in which the agent has just asked whether it should book the visit. Reading the answer takes 1.5 seconds. */
async function untilQuestion(setup: LineSetup = {}): Promise<Line> {
  const read = async () => { await line.clock.sleep(1500); return "yes" as const; };
  const line = new Line({ read, ...setup, script: [drip, { say: "Tuesday at 8 AM, or Thursday at 10 AM?" }, thursday] });
  await line.ring();
  await line.says("My tap drips, at 4 Mill Road");
  await line.says("Thursday is fine");
  assert.match(line.reply, /Shall I book it\?/);
  return line;
}

/** What was said on the call after the caller hung up. */
const heardAfter = ({ call }: Line) => call.heard.slice(call.heard.findIndex(({ text }) => text === "the caller hangs up") + 1);

test("a yes right before the caller hangs up still counts, and the call's length ends with the hang-up", async () => {
  const line = await untilQuestion();
  await line.says("Yes. Bye!", 700);
  assert.equal(line.reading.length, 1);
  await line.call.hangsUp();
  const hungUp = line.call.heard.at(-1)!.at;
  await line.pass(1000);
  assert.deepEqual([line.office.visits.length, line.ended.length], [0, 0], "the yes is still being read");
  await line.pass(1000);
  assert.equal(line.office.visits.length, 1);
  assert.deepEqual(heardAfter(line), []);
  const [{ reason, seconds, talk }] = line.ended as [typeof line.ended[0] & {}];
  assert.deepEqual([reason, seconds, talk.state.over], ["gone", Math.round(hungUp / 1000), true]);
  assert.deepEqual(transcript(talk.spec, talk.log).slice(-3).map(({ who, text }) => `${who}: ${text}`), ["them: Yes. Bye!", "them: (leaves)", "code: visit: done"]);
  assert.deepEqual(line.errors, []);
});

test("when the caller hangs up, the part of their last sentence that has arrived counts, and so does a key press", async () => {
  const spoken = await untilQuestion();
  await spoken.says("Yes. I will be", 300); // So far, Twilio has only sent the first word.
  assert.equal(spoken.reading.length, 0);
  await spoken.call.hangsUp();
  await spoken.pass(3000);
  assert.deepEqual([spoken.reading.map(({ reply }) => reply), spoken.office.visits.length], [["Yes."], 1]);

  const pressed = await untilQuestion();
  await pressed.presses("1", 300); // Another digit could still follow.
  await pressed.call.hangsUp();
  await pressed.pass(3000);
  assert.deepEqual([pressed.reading.length, pressed.office.visits.length], [0, 1]);
});

test("half a sentence doesn't count if only the connection breaks", async () => {
  const line = await untilQuestion();
  line.call.tell({ type: "prompt", voicePrompt: "Yes. But", last: false });
  line.call.drops();
  await line.pass(20_000);
  assert.deepEqual([line.reading.length, line.office.visits.length, line.call.over], [0, 0, false]);
});

test("the model isn't called if the caller hangs up without saying anything", async () => {
  const line = await new Line().ring();
  await line.call.hangsUp();
  await line.pass(60_000);
  assert.equal(line.model.requests.length, 0);
  assert.deepEqual(line.ended.map(({ reason }) => reason), ["gone"]);
});

test("if the server goes down after the caller has hung up, another server finishes the work", async () => {
  const line = await untilQuestion({ phone: { store: memoryStore() }, read: () => new Promise(() => {}) });
  await line.says("Yes. Bye!", 700);
  await line.call.hangsUp();
  await line.pass(5000);
  assert.equal(line.office.visits.length, 0);
  Object.assign(line.model, { read: async () => "yes" });
  line.restarts();
  await line.call.post(`${line.options.url}/status`, { CallStatus: "completed" });
  await line.pass(0);
  assert.equal(line.office.visits.length, 1);
  assert.deepEqual(line.ended.map(({ reason }) => reason), ["gone"]);
  assert.ok(line.ended[0]!.seconds < 40, "the time after the hang-up doesn't count");
});

test("if a second server takes over during the last act, only one of the two reports the end", async () => {
  for (const again of [true, false]) {
    let begun = 0;
    const make = () => agent({ role: "You look after a door.", opening: "Hello.", can: { lock: act("lock the door", { confirm: false, again, do: async () => { begun++; await line.clock.sleep(5000); } }) } });
    const line: Line = new Line({ agent: make(), script: [{ note: { want: "lock" } }], phone: { store: memoryStore() } });
    await line.ring();
    await line.says("Lock the door. Bye!", 2000);
    await line.call.hangsUp();
    await line.pass(1000);
    line.restarts(make()); // The first server hasn't noticed, and continues as well.
    const hungUp = () => line.call.post(`${line.options.url}/status`, { CallStatus: "completed" });
    await hungUp();
    await line.pass(60_000);
    await hungUp();
    await line.pass(60_000);
    assert.deepEqual([begun, line.ended.map(({ reason, talk }) => [reason, talk.state.deeds.length])], [again ? 2 : 1, [["gone", again ? 1 : 0]]]);
  }
});

test("if the caller's last words can't be stored, nothing is done, and the end is reported within seconds", async () => {
  const memory = memoryStore();
  let broken = false;
  const append: typeof memory.append = (...entries) => (broken ? Promise.reject(new Error("the store is down")) : memory.append(...entries));
  const line = await untilQuestion({ phone: { store: { ...memory, append } } });
  broken = true;
  await line.says("Yes. Bye!", 700);
  await line.call.hangsUp();
  await line.pass(6000);
  assert.deepEqual([line.office.visits.length, line.ended.map(({ reason }) => reason)], [0, ["gone"]]);
  assert.match(line.errors.join(), /storing a call: the store is down/);
  await line.pass(60_000);
  assert.equal(line.ended.length, 1);
});

test("whenever a caller hangs up, nothing more is said, their yes counts, and the end is reported once", async () => {
  // SEED=7 repeats one call. The store may be slow or go down, Twilio may send requests twice, and another server may take over.
  const seeds = process.env["SEED"] ? [Number(process.env["SEED"])] : Array.from({ length: Number(process.env["SEEDS"] ?? 150) }, (_, i) => i + 1);
  let late = 0;
  await Promise.all(seeds.map(async (seed) => {
    const dice = random(seed);
    const [memory, slow, reading] = [memoryStore(), dice.one([0, 0, 200, 1500]), dice.one([0, 300, 2500])];
    let down = false;
    const append: typeof memory.append = async (...entries) => {
      await line.clock.sleep(slow);
      if (down) throw new Error("the store is down");
      return memory.append(...entries);
    };
    const read = async ({ reply }: { reply: string }) => { await line.clock.sleep(reading); return reply.startsWith("Yes") ? "yes" as const : "other" as const; };
    const speed = dice.one([0, 400, 2500]);
    // The model notes everything that the caller has said so far.
    const script = Array(30).fill(({ prompt }: Request) => ({
      after: speed, say: "I see.",
      note: { want: "visit", facts: [...drip.note.facts, ...(prompt.messages.some(({ text }) => text === "Thursday is fine") ? thursday.note.facts : [])] },
    }));
    const line: Line = new Line({ script, read, phone: { store: { ...memory, append } }, call: { twice: dice.chance(0.3) } });
    const wait = dice.one([6000, 12_000]);
    const speaks = async (): Promise<void> => {
      void line.call.ring();
      for (const text of ["My tap drips, at 4 Mill Road", "Thursday is fine", "Yes. Bye!"]) {
        await line.clock.sleep(wait);
        if (line.call.over) return;
        await line.call.says(text);
      }
    };
    void speaks();
    // The caller hangs up at any moment, but mostly around their yes.
    await line.pass(dice.chance(0.4) ? dice.below(4 * wait) : 3 * wait + 3000 + dice.below(5000));
    if (dice.chance(0.2)) {
      down = true;
      line.clock.at(line.clock.now() + dice.one([1000, 20_000]), () => (down = false));
    }
    const [before, over] = [line.office.visits.length, line.call.over];
    void line.call.hangsUp();
    if (!over && dice.chance(0.3)) {
      await line.pass(dice.below(6000));
      line.restarts();
      void line.call.post(`${line.options.url}/status`, { CallStatus: "completed" });
    }
    await line.pass(120_000);
    const lost = line.errors.some((error) => error.includes("the store is down"));
    // Without the store, two servers don't know about each other.
    assert.ok(line.ended.length === 1 || (lost && line.ended.length === 2), `SEED=${seed}: the end is reported ${line.ended.length} times`);
    // The text that was playing is recorded at the moment of the hang-up.
    const hungUp = line.call.heard.find(({ text }) => text === "the caller hangs up")?.at ?? Infinity;
    assert.deepEqual(heardAfter(line).filter(({ who, at }) => who === "agent" && at > hungUp), [], `SEED=${seed}`);
    const { log, spec, state } = line.ended[0]!.talk;
    assert.ok(state.over && line.office.visits.length <= 1, `SEED=${seed}: it is over, and nothing is done twice`);
    // Without the store, nothing is done. And a yes isn't read if the caller hadn't heard the question.
    if (log.some(({ event }) => event.kind === "read" && event.reading === "yes") && !lost) {
      assert.equal(line.office.visits.length, 1, `SEED=${seed}: ${JSON.stringify(transcript(spec, log).slice(-3))}`);
    }
    late += line.office.visits.length - before;
  }));
  if (seeds.length > 1) assert.ok(late > seeds.length / 20, `only ${late} visits were booked after they had hung up: this tests too little`);
});

test("a yes still counts if the user ends the chat right after it, and the page gets the `end` event right away", async () => {
  let booked = 0;
  let answers!: (reading: "yes") => void;
  const reader = { read: () => new Promise<"yes">((resolve) => answers = resolve) };
  const server = new Hosted(studio(() => void booked++), { reader, script: [...booking, { say: "One moment.", after: 3000 }] });
  const page = await (await server.open()).listen();
  for (const [text, reply] of [["I'd like to join a class", "Which one would you like?"], ["Friday at 6 PM", "What is your name?"], ["Kim", "A place on Friday at 6 PM for Kim. Shall I book it?"]] as const) {
    assert.equal(await page.post("messages", { text, key: text }), 202);
    await page.until({ type: "say", text: reply });
    for (const { id } of page.events.filter((e) => e.type === "say")) await page.post("heard", { id });
  }
  const ask = page.events.findLast((e) => e.type === "ask")!;
  assert.equal(await page.post("messages", { text: "yes", key: "yes", seen: (ask as { id: number }).id }), 202);
  assert.equal(await page.post("end"), 202);
  await page.until({ type: "end", reason: "gone" });
  const { length } = page.events;
  assert.equal(booked, 0);
  answers("yes");
  await soon(() => booked === 1);
  await server.clock.pass(60_000);
  assert.equal(booked, 1);
  assert.equal(page.events.length, length, "no events follow");
  assert.equal(await page.post("messages", { text: "One more thing", key: "late" }), 409);
  assert.equal(await page.post("press", { id: (ask as { id: number }).id, yes: true }), 409);
  assert.deepEqual(server.errors, []);
});
