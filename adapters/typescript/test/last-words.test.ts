import assert from "node:assert/strict";
import { test } from "node:test";
import type * as core from "../src/core/index.ts";
import { act, agent, type AgentOptions, ask, choices, Conversation, explain, lookup, number, pick, type Request, say, transcript, watch } from "../src/index.ts";
import type { Line } from "../src/scripted.ts";
import { rehearse } from "../src/test.ts";
import { Stage } from "./stage.ts";

/* The user says something, and leaves before it was understood. It still counts, but nothing more is said. */

const quote = (fact: string, value: string, quote = value) => ({ fact, value, quote });
const quiet: Line = { say: "" };

/** An agent, and a list of what it has done. */
function studio(more: Partial<AgentOptions> = {}) {
  const done: string[] = [];
  const guests = ask("how many", { as: number });
  const matter = ask("what it is about");
  const name = ask("their name", { optional: true });
  const book = act("book a table", { needs: { guests }, confirm: "A table for {guests}?", do: ({ guests }) => void done.push(`table for ${guests}`), done: "It is booked." });
  const message = act("take a message", { needs: { matter, name }, confirm: false, do: ({ matter, name }) => void done.push(`${matter}, from ${name ?? "somebody"}`), done: "I'll pass it on." });
  return { done, agent: agent({ role: "You take calls.", opening: "Hello.", can: { book, message }, ...more }) };
}

const table: Line = { note: { want: "book", facts: [quote("guests", "4")] } };

/** What the agent has said since the user left. */
const saidSince = (stage: Stage, before: number): string[] => stage.heard.slice(before).filter(({ who }) => who === "decorum").map(({ text }) => text);

/** The user says `text`, and hangs up at the same moment. */
async function lastWords(stage: Stage, text: string, wait = 0): Promise<void> {
  stage.talk.said(text);
  const before = stage.heard.length;
  void stage.talk.end();
  await stage.pass(wait);
  assert.deepEqual(saidSince(stage, before), [], "nothing is said after the user has left");
}

test("if the user says yes and hangs up, the yes is read and the act runs", async () => {
  const { done, agent } = studio();
  const stage = await new Stage(agent, { read: () => "yes", script: [table, quiet] }).begin();
  await stage.says("A table for 4");
  assert.equal(stage.reply, "A table for 4?");
  await lastWords(stage, "Yes. Bye!");
  assert.deepEqual(done, ["table for 4"]);
  assert.equal(stage.state.over, true);
  assert.deepEqual(stage.errors, []);
});

test("whenever the user hangs up after their yes, the act runs once, and nothing more is said", async () => {
  for (let after = 0; after < 5000; after += 100) {
    const { done, agent } = studio();
    const read = async () => { await stage.clock.sleep(700); return "yes" as const; };
    const stage: Stage = new Stage(agent, { speed: 20, read, script: [table, { after: 1000, say: "Great, I will book that for you.", note: {} }, ...Array<Line>(9).fill(quiet)] });
    await stage.begin();
    await stage.pass(1000);
    await stage.says("A table for 4", 2000);
    await stage.says("Yes, please.", after);
    const [before, calls] = [stage.heard.length, stage.model.requests.length];
    void stage.talk.end();
    await stage.pass(60_000);
    assert.deepEqual(done, ["table for 4"], `after ${after} ms`);
    assert.deepEqual(saidSince(stage, before), []);
    assert.equal(stage.state.over, true);
    assert.equal(stage.model.requests.length, calls, "the model isn't called again");
  }
});

test("nothing is done without a clear yes after the user has left", async () => {
  for (const reading of ["no", "other"] as const) {
    const { done, agent } = studio();
    const stage = await new Stage(agent, { read: () => reading, script: [table, { note: { want: "book" } }, ...Array<Line>(9).fill(quiet)] }).begin();
    await stage.says("A table for 4");
    await lastWords(stage, "Let me think about it. Bye!", 60_000);
    assert.deepEqual(done, []);
  }
  // Here the question was never asked.
  const { done, agent } = studio();
  const stage = await new Stage(agent, { read: () => "yes", script: [table, ...Array<Line>(9).fill(quiet)] }).begin();
  await lastWords(stage, "A table for 4, and yes, I am sure", 60_000);
  assert.deepEqual(done, []);
  assert.equal(stage.model.exchanges.length, 0);
});

test("a yes doesn't count if the user interrupted the question before its values", async () => {
  const { done, agent } = studio();
  const stage = await new Stage(agent, { speed: 50, read: () => "yes", script: [table, ...Array<Line>(9).fill(quiet)] }).begin();
  await stage.pass(2000);
  await stage.says("A table for 4", 200);
  assert.equal(stage.reply, "A table for 4?");
  stage.talk.speaking();
  await lastWords(stage, "Yes yes. Bye!", 60_000);
  assert.deepEqual(done, []);
});

test("a request in the user's last sentence is carried out, even if an optional fact is missing", async () => {
  // Models often note `without` with a quote that the user hasn't said. Calling them again wouldn't change that.
  for (const about of [{ asked: ["name"] }, { without: [{ fact: "name", quote: "no name" }] }]) {
    const { done, agent } = studio();
    const stage = await new Stage(agent, { script: [{ say: "Noted. And your name?", note: { want: "message", facts: [quote("matter", "the leak is back")], ...about } }, quiet] }).begin();
    await lastWords(stage, "Tell them the leak is back. Bye!");
    assert.deepEqual(done, ["the leak is back, from somebody"]);
    assert.equal(stage.model.requests.length, 1);
    assert.equal(stage.state.over, true);
  }
});

test("everything that follows from the user's last words is carried out", async () => {
  const done: string[] = [];
  const phone = ask("their phone number");
  const customer = lookup("the customer", { needs: { phone }, do: async () => { await stage.clock.sleep(2000); return "Ana"; } });
  const cancel = act("cancel the visit", { needs: { customer }, confirm: false, do: async ({ customer }) => { await stage.clock.sleep(2000); done.push(`cancelled for ${customer}`); } });
  const tell = act("tell the technician", { needs: { cancel }, confirm: false, do: () => void done.push("told") });
  const stage: Stage = new Stage(agent({ role: "x", can: { cancel }, always: { tell } }), { script: [{ note: { want: "cancel", facts: [quote("phone", "555")] } }] });
  await stage.begin();
  await lastWords(stage, "Cancel my visit, 555. Bye!", 3000);
  assert.equal(stage.state.over, false);
  await stage.pass(2000);
  assert.deepEqual(done, ["cancelled for Ana", "told"]);
  assert.equal(stage.state.over, true);
  assert.equal(stage.model.requests.length, 1, "there's no one left to tell the result to");
});

test("a danger is still reported after the user has left, and a warning they didn't hear doesn't count as said", async () => {
  const done: string[] = [];
  const danger = watch("they are in danger");
  const leave = say("Leave the house now.", { needs: { danger } });
  const alarm = act("tell the owner", { needs: { danger }, confirm: false, do: () => void done.push("owner told") });
  const after = act("write down that they were warned", { needs: { leave }, confirm: false, do: () => void done.push("warned") });
  const stage = await new Stage(agent({ role: "x", always: { leave, alarm, after } }), { script: Array<Line>(9).fill(quiet), watch: async () => ({ shows: { danger: true } }) }).begin();
  await lastWords(stage, "There is smoke, I have to get out", 60_000);
  assert.deepEqual(done, ["owner told"]);
});

test("the model isn't called again because a danger is over", async () => {
  const { done, agent } = studio({ always: { alarm: act("tell the owner", { needs: { danger: watch("they are in danger") }, confirm: false, do: () => {} }) } });
  const isOut = (text: string) => text.includes("out"); // Only this test looks for words. The engine never does.
  const stage: Stage = new Stage(agent, {
    script: Array(9).fill(({ prompt }: Request): Line => (isOut(prompt.messages.findLast(({ who }) => who === "person")!.text)
      ? { after: 1000, note: { want: "message", facts: [quote("matter", "the fire is out")] } } : { say: "Oh." })),
    watch: async ({ exchange }) => ({ shows: { danger: !isOut(exchange.reply) } }),
  });
  await stage.begin();
  await stage.says("There is a fire", 5000);
  const { length } = stage.model.requests;
  await lastWords(stage, "Tell them the fire is out. Bye!", 5000);
  assert.deepEqual(done, ["the fire is out, from somebody"]);
  assert.equal(stage.model.requests.length, length + 1);
});

test("one request is carried out even if another one is still missing a fact", async () => {
  const { done, agent } = studio();
  const stage = await new Stage(agent, { script: [{ note: { want: ["book", "message"], facts: [quote("matter", "the leak is back")] } }, ...Array<Line>(9).fill(quiet)] }).begin();
  await lastWords(stage, "I'd like a table, and tell them the leak is back. Bye!", 60_000);
  assert.deepEqual(done, ["the leak is back, from somebody"]);
});

test("a value that matches no choice doesn't stop another request from being carried out", async () => {
  const days = lookup("the free days", { do: async () => { await stage.clock.sleep(500); return choices(["Monday", "Tuesday"], (day) => day); } });
  const visit = act("book a visit", { needs: { day: pick("the day", { days }) }, confirm: "{day}?", do: () => {} });
  const { done, agent } = studio();
  const { message } = agent.options.can!;
  const { agent: both } = studio({ can: { message: message!, visit } });
  const stage: Stage = new Stage(both, { script: [{ note: { want: ["visit", "message"], facts: [quote("day", "Friday"), quote("matter", "the leak is back")] } }, ...Array<Line>(9).fill(quiet)] });
  await stage.begin();
  await lastWords(stage, "Come on Friday, and tell them the leak is back. Bye!", 60_000);
  assert.deepEqual(done, ["the leak is back, from somebody"]);
});

test("the model can still correct a mistake in its last note, even if a call fails first", async () => {
  const { done, agent } = studio();
  const note = (matter: object) => ({ want: "message", facts: [matter], asked: ["name"] });
  const stage = await new Stage(agent, { script: [
    { say: "And your name?", note: note(quote("matter", "a leak", "we have a leak")) }, { after: 1000, fail: true }, { note: note(quote("matter", "the leak is back")) },
  ] }).begin();
  await stage.says("Tell them the leak is back", 500);
  assert.equal(stage.model.requests.length, 2);
  void stage.talk.end();
  await stage.pass(5000);
  assert.deepEqual(done, ["the leak is back, from somebody"]);
  assert.equal(stage.model.requests.length, 3);
});

test("after the user has left, there is no transfer and no handover", async () => {
  const { done, agent } = studio({
    human: true,
    can: { connect: act("connect them to the owner", { away: true, confirm: false, do: () => void done.push("connected") }) },
  });
  const stage = await new Stage(agent, { script: [{ note: { want: "connect", human: true } }, ...Array<Line>(9).fill(quiet)] }).begin();
  await lastWords(stage, "Let me talk to a person", 60_000);
  assert.deepEqual(done, []);
  assert.doesNotMatch(stage.transcript, /handed to a person/);
  assert.equal(stage.state.over, true);
});

test("an act that waits until its line was heard doesn't start if the user leaves before that", async () => {
  const { done, agent } = studio({
    can: { connect: act("connect them to the owner", { away: true, confirm: false, wait: "Connecting you now.", do: () => void done.push("connected") }) },
  });
  const stage = await new Stage(agent, { speed: 50, script: [{ note: { want: "connect" } }, ...Array<Line>(9).fill(quiet)] }).begin();
  await stage.pass(2000);
  await stage.says("Can I talk to the owner?", 300);
  assert.equal(stage.reply, "Connecting you now.");
  void stage.talk.end();
  await stage.pass(60_000);
  assert.deepEqual(done, []);
});

test("if everything was understood, the conversation ends right away, without another model call", async () => {
  const { agent } = studio();
  const stage = await new Stage(agent, { script: [{ say: "Until five." }] }).begin();
  await stage.says("How long are you open?");
  void stage.talk.end();
  assert.equal(stage.state.over, true);
  assert.equal(stage.model.requests.length, 1);

  // The user leaves without saying anything, right away or after a silence.
  for (const silence of [0, 5000]) {
    const idle = await new Stage(agent).begin();
    await idle.pass(silence);
    void idle.talk.end();
    assert.equal(idle.state.over, true);
    await idle.pass(60_000);
    assert.equal(idle.model.requests.length, 0);
  }
});

test("the model isn't called again if the user leaves while its reply is being said", async () => {
  const { agent } = studio();
  const stage = await new Stage(agent, { speed: 50, script: [{ say: "We are open until five in the afternoon, from Monday to Friday." }] }).begin();
  await stage.pass(2000);
  await stage.says("How long are you open?", 500);
  void stage.talk.end();
  await stage.pass(60_000);
  assert.equal(stage.model.requests.length, 1);
  assert.deepEqual(transcript(stage.talk.spec, stage.talk.log).map(({ who, text }) => `${who}: ${text}`).slice(-2), [
    "model: We are open until five in the afternoon, from Monday to Friday. (they left before the end of it)", "them: (leaves)",
  ]);
});

test("the model is told that the user has hung up, and that it only has to write a note", async () => {
  const { agent } = studio();
  const stage = await new Stage(agent, { script: [table, { say: "Have a nice day!" }], read: () => "other" }).begin();
  await stage.says("A table for 4");
  // The user had only started to speak, so there is nothing to show to the model.
  stage.talk.speaking();
  void stage.talk.end();
  assert.equal(stage.state.over, true);

  const other = await new Stage(agent, { script: [table, { fail: true }, { say: "Have a nice day!" }], read: () => "other" }).begin();
  await other.says("A table for 4");
  await lastWords(other, "Make it 5. Bye!");
  const [, , last] = other.model.requests;
  assert.match(last!.prompt.situation, /They have hung up, and nobody hears you any more\. So say nothing/);
  assert.doesNotMatch(last!.prompt.situation, /Write what you say/);
  assert.equal(last!.prompt.system, other.model.requests[0]!.prompt.system, "the system prompt stays the same, so the provider can cache it");
});

test("if the model fails, it's called again for up to 30 seconds", async () => {
  const { done, agent } = studio();
  const failing = (times: number): Line[] => [...Array<Line>(times).fill({ fail: true }), { note: { want: "message", facts: [quote("matter", "the leak is back")] } }];
  const stage = await new Stage(agent, { script: failing(3) }).begin();
  await lastWords(stage, "Tell them the leak is back", 11_000);
  assert.deepEqual(done, ["the leak is back, from somebody"]);

  const never = await new Stage(agent, { script: failing(99) }).begin();
  await lastWords(never, "Tell them the leak is back", 29_900);
  assert.equal(never.state.over, false);
  await never.pass(200);
  assert.equal(never.state.over, true);
  assert.ok(never.model.requests.length <= 8, "a model that is down isn't called too often");
  assert.equal(done.length, 1);
});

test("if reading a yes or a danger fails, it's tried again while there is time", async () => {
  for (const failures of [1, 3, 99]) {
    let [yeses, looks] = [0, 0];
    const alarm = act("tell the owner", { needs: { danger: watch("they are in danger") }, confirm: false, do: () => void done.push("owner told") });
    const { done, agent } = studio({ always: { alarm } });
    const stage = await new Stage(agent, {
      script: [table, ...Array<Line>(9).fill(quiet)],
      read: () => { if (++yeses <= failures) throw new Error("the reader is down"); return "yes"; },
      watch: async ({ exchange }) => {
        const smoke = exchange.reply.includes("smoke");
        if (smoke && ++looks <= failures) throw new Error("the reader is down");
        return { shows: { danger: smoke } };
      },
    }).begin();
    await stage.says("A table for 4");
    await lastWords(stage, "Yes. Oh, there is smoke! Bye!", 60_000);
    assert.deepEqual(done.toSorted(), failures === 99 ? [] : ["owner told", "table for 4"], `after ${failures} failures`);
    assert.equal(stage.state.over, true);
    assert.ok(Math.max(yeses, looks) <= 12, `a reader that is down was called ${yeses} and ${looks} times`);
  }
});

test("an act that needs another one still runs if the other one took longer than its limit", async () => {
  const done: string[] = [];
  const cancel = act("cancel the visit", { confirm: false, limit: 2000, do: async () => { await stage.clock.sleep(5000); done.push("cancelled"); } });
  const tell = act("tell the technician", { needs: { cancel }, confirm: false, do: () => void done.push("told") });
  const stage: Stage = new Stage(agent({ role: "x", can: { cancel }, always: { tell } }), { script: [{ note: { want: "cancel" } }] });
  await stage.begin();
  await lastWords(stage, "Cancel my visit. Bye!", 10_000);
  assert.deepEqual(done, ["cancelled", "told"]);
  assert.equal(stage.state.over, true);
});

test("an act that takes longer than half a minute finishes, and is recorded", async () => {
  const signals: AbortSignal[] = [];
  const list = lookup("the price list", { do: async (_, { signal }) => { signals.push(signal); await stage.clock.sleep(90_000); return "long"; }, limit: 100_000 });
  const send = act("send the letter", { confirm: false, limit: 100_000, do: async () => { await stage.clock.sleep(50_000); } });
  const stage: Stage = new Stage(agent({ role: "x", can: { send, list } }), { script: [{ note: { want: ["send", "list"] } }] });
  await stage.begin();
  let finished = false;
  stage.talk.said("Send the letter, and what does it cost? Bye!");
  void stage.talk.end().then(() => (finished = true));
  await stage.pass(29_000);
  assert.deepEqual([stage.state.over, signals[0]!.aborted], [false, false]);
  await stage.pass(2000);
  assert.deepEqual([stage.state.over, signals[0]!.aborted, finished], [true, true, false]);
  assert.deepEqual(stage.state.deeds, []);
  await stage.pass(20_000);
  assert.deepEqual(stage.state.deeds.map(({ fact }) => fact), ["send"]);
  assert.equal(finished, true);
});

test("with `atOnce`, the conversation ends right away, and nothing more is done", async () => {
  const { done, agent } = studio();
  const stage = await new Stage(agent, { read: () => "yes", script: [table, quiet] }).begin();
  await stage.says("A table for 4");
  stage.talk.said("Yes. Bye!");
  void stage.talk.end({ atOnce: true });
  assert.equal(stage.state.over, true);
  await stage.pass(60_000);
  assert.deepEqual(done, []);

  // This also works after `end()` was called without it.
  const other = await new Stage(agent, { read: () => "yes", script: [table, { after: 1000 }] }).begin();
  await other.says("A table for 4");
  other.talk.said("Yes. Bye!");
  void other.talk.end();
  void other.talk.end({ atOnce: true });
  await other.pass(60_000);
  assert.deepEqual(done, []);
});

test("another server can finish the work, and has its own 30 seconds for it", async () => {
  const { done, agent } = studio();
  // The model of the first server doesn't answer.
  const first: Stage = new Stage(agent, { read: () => new Promise(() => {}), script: [table, ...Array<Line>(9).fill({ after: 60_000 })] });
  await first.begin();
  await first.says("A table for 4");
  first.talk.said("Yes. Bye!");
  void first.talk.end();
  await first.pass(25_000);
  assert.equal(first.state.over, false);

  const { log } = first.talk;
  let answer!: (reading: core.Reading) => void;
  const second = new Stage(agent, { log: [...log], read: () => new Promise((resolve) => (answer = resolve)), script: Array<Line>(9).fill(quiet) });
  assert.equal(second.talk.ended, true);
  await second.pass(12_000);
  answer("yes");
  await second.pass(0);
  assert.deepEqual(done, ["table for 4"]);
  assert.deepEqual(saidSince(second, 0), []);
  assert.equal(second.state.over, true);
});

test("a partial transcript counts as the user's last words if they hang up", async () => {
  const { done, agent } = studio();
  const stage = await new Stage(agent, { read: () => "yes", script: [table, { say: "Goodbye." }] }).begin();
  await stage.says("A table for 4");
  stage.talk.speaking();
  stage.talk.maybe("Yes. Bye!");
  const before = stage.heard.length;
  void stage.talk.end();
  await stage.pass(0);
  assert.deepEqual(done, ["table for 4"]);
  assert.deepEqual(saidSince(stage, before), []);
  assert.equal(stage.model.requests.length, 2, "the reply that was prepared for it is used");
});

test("a partial transcript also counts if no reply is prepared for it anymore", async () => {
  for (const why of ["the model has failed", "they drew breath"]) {
    const { done, agent } = studio();
    const stage = await new Stage(agent, { read: () => "yes", script: [table, { fail: true }, ...Array<Line>(9).fill(quiet)] }).begin();
    await stage.says("A table for 4");
    stage.talk.speaking();
    stage.talk.maybe("Yes. Bye!");
    if (why === "they drew breath") stage.talk.speaking();
    await stage.pass(100);
    const before = stage.heard.length;
    void stage.talk.end();
    await stage.pass(60_000);
    assert.deepEqual(done, ["table for 4"], why);
    assert.deepEqual(saidSince(stage, before), []);
    assert.deepEqual(transcript(stage.talk.spec, stage.talk.log).slice(-3).map(({ text }) => text), ["Yes. Bye!", "(leaves)", "book: done"]);
  }
});

test("`end()` still resolves if the log can't be stored and the act never starts", async () => {
  const { done, agent } = studio();
  let [broken, finished] = [false, false];
  const ready = async () => { if (broken) throw new Error("the store is down"); };
  const stage = await new Stage(agent, { read: () => "yes", script: [table, quiet], options: { ready } }).begin();
  await stage.says("A table for 4");
  broken = true;
  stage.talk.said("Yes. Bye!");
  void stage.talk.end().then(() => (finished = true));
  await stage.pass(60_000);
  assert.deepEqual([done, stage.state.over, finished], [[], true, true]);
});

test("after the user has left, further events are ignored", async () => {
  const { agent } = studio();
  const stage = await new Stage(agent, { script: [{ after: 1000 }] }).begin();
  stage.talk.said("Bye!");
  assert.equal(stage.talk.ended, false);
  void stage.talk.end();
  assert.equal(stage.talk.ended, true);
  const { length } = stage.talk.log;
  stage.talk.speaking();
  stage.talk.maybe("Hm");
  stage.talk.finish("Time is up.");
  void stage.talk.end();
  assert.equal(stage.talk.log.length, length);
  await stage.pass(60_000);
  assert.doesNotMatch(stage.transcript, /Time is up/);
});

test("`transcript` shows what was done after the user left, and `explain` mentions that they have left", async () => {
  const { agent } = studio();
  const stage = await new Stage(agent, { read: () => "yes", script: [table, quiet] }).begin();
  await stage.says("A table for 4");
  await lastWords(stage, "Yes. Bye!");
  const lines = transcript(stage.talk.spec, stage.talk.log).map(({ who, text }) => `${who}: ${text}`);
  assert.deepEqual(lines.slice(-4), ["engine: A table for 4?", "them: Yes. Bye!", "them: (leaves)", "code: book: done"]);

  const open = await new Stage(agent, { script: [{ note: { want: ["book", "message"] } }, quiet] }).begin();
  await lastWords(open, "I want a table");
  assert.deepEqual(explain(open.talk.spec, open.state).goals.map(({ next }) => next[0]!.text), [
    "Ask the user for how many, as a number in digits, but the user has left", "Ask the user for what it is about, but the user has left",
  ]);
});

test("in a rehearsal, the user can hang up before or after they were understood", async () => {
  const { done, agent } = studio();
  const early = await rehearse(agent);
  await early.says("A table for 4", { want: "book", facts: { guests: 4 } });
  void early.agrees("Yes. Bye!");
  await early.hangsUp();
  assert.deepEqual(early.done("book"), [{ guests: 4 }]);
  assert.equal(early.reply, "");

  const late = await rehearse(agent);
  await late.says("A table for 4", { want: "book", facts: { guests: 4 } });
  await late.hangsUp();
  assert.deepEqual(late.done("book"), []);
  assert.equal(done.length, 1);
});

test("`end()` also works if the output has no `leave`", async () => {
  const { agent } = studio();
  const talk = new Conversation(agent, { model: new Stage(agent).model, output: { say() {}, hush() {} } });
  await talk.end();
  assert.equal(talk.state.over, true);
});
