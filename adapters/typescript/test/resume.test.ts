import assert from "node:assert/strict";
import { test } from "node:test";
import * as core from "../src/core/index.ts";
import { act, type Agent, agent, ask, date, type Entry, lookup, no, replay, say, watch } from "../src/index.ts";
import type { Line } from "../src/scripted.ts";
import { Stage } from "./stage.ts";

/* A server goes down in the middle of a conversation, and another one continues it from the log. */

const quiet: Line = { say: "" };
const never = <T>() => new Promise<T>(() => {});
/** The log as a store would return it: a copy that went through JSON. */
const stored = (stage: Stage): Entry[] => JSON.parse(JSON.stringify(stage.talk.log)) as Entry[];

const day = ask("which day");
const table = (free: () => unknown, book: (key: string) => unknown, again = false) => {
  const tables = lookup("free tables", { needs: { day }, do: free as () => string });
  const reserve = act("book a table", {
    needs: { day, tables }, confirm: "A table on {day}. Shall I book it?", done: "It's booked.", again,
    do: (_, { key }) => book(key),
  });
  return agent({ role: "x", opening: "Hello.", can: { reserve }, pace: { quiet: 0 } });
};
const wants: Line = { say: "Let me see.", note: { want: ["reserve"], facts: [{ fact: "day", value: "Friday", quote: "Friday" }] } };

test("a replay gives the same state, and a reply that was being generated is requested again", async () => {
  const made = table(() => "two", () => true);
  const before = await new Stage(made, { script: [{ say: "Hm.", after: 60_000 }] }).begin();
  await before.says("A table on Friday, please");
  assert.ok(before.state.thought !== null);
  const log = stored(before);
  assert.deepEqual(replay(before.talk.spec, log), before.state);

  const after = new Stage(made, { log, script: [wants, quiet] });
  await after.pass(1000);
  assert.match(after.reply, /Let me see\..*A table on Friday\. Shall I book it\?/);
  assert.deepEqual(after.errors, []);
});

test("a lookup that was running is started again", async () => {
  const before = await new Stage(table(never, () => true), { script: [wants] }).begin();
  await before.says("A table on Friday, please");
  assert.equal(before.state.runs.length, 1);

  let looked = 0;
  const after = new Stage(table(() => { looked++; return "two"; }, () => true), { log: stored(before), script: [quiet, quiet] });
  await after.pass(1000);
  assert.equal(looked, 1);
  assert.match(after.reply, /Shall I book it\?/);
});

for (const again of [true, false]) {
  test(again ? "an act with `again` is repeated with the same key" : "the result of an act without `again` is unknown", async () => {
    const keys: string[] = [];
    const book = (key: string) => { keys.push(key); return keys.length === 1 ? never() : true; };
    const made = table(() => "two", book, again);
    const before = await new Stage(made, { read: () => "yes", script: [wants, quiet, quiet, quiet] }).begin();
    await before.says("A table on Friday, please", 1000);
    await before.says("Yes", 1000);
    assert.equal(keys.length, 1);

    const after = new Stage(made, { log: stored(before), script: [{ say: "I cannot tell whether it went through." }, quiet] });
    await after.pass(2000);
    if (again) {
      assert.deepEqual(keys, [keys[0], keys[0]]);
      assert.match(after.reply, /It's booked\./);
    } else {
      assert.equal(keys.length, 1);
      assert.doesNotMatch(after.reply, /booked/);
      assert.match(after.reply, /cannot tell/);
      assert.match(after.model.requests.at(0)!.prompt.situation, /nobody can tell whether it was done/);
    }
  });
}

test("a question that was still being said when the connection broke is said again", async () => {
  const made = table(() => "two", () => true);
  const before = await new Stage(made, { speed: 50, script: [wants, quiet] }).begin();
  await before.pass(2000);
  await before.says("A table on Friday, please", 1200);
  assert.ok(before.state.talk.some((t) => t.line === "reserveAgreed" && t.hearing === "saying"));

  const after = new Stage(made, { log: stored(before), speed: 50, script: [quiet, quiet] });
  after.talk.interrupted();
  await after.pass(5000);
  assert.match(after.reply, /A table on Friday\. Shall I book it\?/);
  assert.notEqual(after.state.question, null);
});

test("the user's last message is checked for signs again, and the reply waits for the check", async () => {
  const gas = watch("they smell gas");
  const warning = say("Leave the house and call the gas company.", { needs: { gas } });
  const made = agent({ role: "x", opening: "Hello.", always: { warning }, can: { reserve: act("book", { needs: { day }, confirm: false, do: () => true }) } });
  const script = [{ say: "Which day?" }, { say: "Are you safe?" }, quiet];
  const before = await new Stage(made, { watch: never, script }).begin();
  await before.says("I smell gas", 100);
  assert.equal(before.reply, "");

  const log = stored(before);
  const after = new Stage(made, { log, script, watch: async () => ({ shows: { gas: true } }) });
  await after.pass(0);
  assert.match(after.reply, /^Leave the house and call the gas company\./);
  // The same if the check takes half a second.
  const later: Stage = new Stage(made, { log, script, watch: async () => { await null; await later.clock.sleep(500); return { shows: { gas: true } }; } });
  await later.clock.pass(0);
  assert.equal(later.reply, "");
  await later.pass(500);
  assert.match(later.reply, /^Leave the house and call the gas company\./);
});

test("a user who was speaking when the server went down still gets a reply", async () => {
  const made = table(() => "two", () => true);
  const before = await new Stage(made, { script: [wants, quiet] }).begin();
  before.talk.speaking();
  const after = new Stage(made, { log: stored(before), script: [{ say: "Sorry, what was that?" }, quiet], options: {} });
  await after.pass(1000);
  assert.equal(after.state.person, false);
  await after.says("A table", 100);
  assert.equal(after.reply, "Sorry, what was that?");
});

test("the time without a server doesn't count toward the time limit of a lookup", async () => {
  const made = table(never, () => true);
  const before = await new Stage(made, { script: [wants] }).begin();
  await before.says("A table on Friday, please", 1000);
  const log = stored(before).map((entry) => ({ ...entry, time: entry.time - 10 * 60_000 }));
  const after: Stage = new Stage(table(async () => { await null; await after.clock.sleep(2000); return "two"; }, () => true), { log, script: [quiet, quiet] });
  await after.pass(2500);
  assert.match(after.reply, /A table on Friday\. Shall I book it\?/);
  assert.deepEqual(after.state.failures, []);
});

test("the prompt has the current date, even if the user comes back the next day", async () => {
  const visit = ask("the day of the visit", { as: date });
  const made = agent({ role: "x", can: { book: act("book", { needs: { visit }, confirm: false, do: () => true }) }, pace: { quiet: 0 } });
  const midnight = Date.UTC(2026, 11, 23, 4, 30); // Still the 22nd in New York.
  const options = { today: undefined, timeZone: "America/New_York" } as never;
  const stage = new Stage(made, { script: [quiet, quiet, quiet], options });
  await stage.pass(midnight - stage.clock.now());
  await stage.begin();
  await stage.says("Hello", 0);
  const today = () => /- today: (.*)/.exec(stage.model.requests.at(-1)!.prompt.situation)![1]!;
  assert.match(today(), /^Tuesday, December 22, 2026 at 11:30.PM \(today and the days after it, for your notes: Tue 2026-12-22, Wed 2026-12-23, .*, Mon 2027-01-04\. Aloud, .*\)$/);
  await stage.pass(60 * 60_000);
  await stage.says("Still there?", 0);
  assert.match(today(), /^Wednesday, December 23, 2026 at 12:30.AM/);
});

/* Acts with `away`, such as a transfer. */

const connecting = (answer: () => Promise<unknown>) => {
  const connect = act("connect them to the owner", { confirm: false, away: true, wait: "Connecting you now.", do: answer });
  return agent({ role: "x", opening: "Hello.", can: { connect } });
};

test("a transfer starts after its `wait` line has been heard, and nothing is said during it", async () => {
  let at: number | undefined;
  const stage: Stage = new Stage(connecting(async () => {
    at = stage.clock.now();
    await stage.clock.sleep(40_000);
    return no("nobody answered");
  }), { speed: 50, script: [{ note: { want: "connect" } }, { say: "Nobody picked up. Can I take a message?" }, quiet] });
  await stage.begin();
  const start = stage.clock.now();
  await stage.pass(1000);
  await stage.says("Can I talk to the owner?", 35_000);
  assert.ok(at! - start >= 1000 + "Connecting you now.".length * 50, "the line was played to the end first");
  assert.equal(stage.reply, "Connecting you now.");
  await stage.pass(10_000);
  assert.equal(stage.reply, "Connecting you now. Nobody picked up. Can I take a message?");
  assert.deepEqual(stage.errors, []);
});

test("the `wait` line of a transfer is said even if something else was said right before it", async () => {
  const danger = watch("somebody is in danger");
  const warning = say("If anyone is in danger, call 911.", { needs: { danger } });
  const connect = act("connect them to the owner", { needs: { warning }, confirm: false, away: true, wait: "I'm calling the owner now.", do: () => true });
  const stage = await new Stage(agent({ role: "x", always: { connect } }), { watch: async () => ({ shows: { danger: true } }), script: Array(9).fill(quiet) }).begin();
  await stage.says("I smell gas", 100);
  assert.equal(stage.reply, "If anyone is in danger, call 911. I'm calling the owner now.");
});

test("the system prompt says that the agent can't transfer the user, unless it has an act with `away`", async () => {
  const saysNo = (agent: Agent) => core.agentSystem(agent.spec).includes("You cannot transfer them to a person");
  assert.equal(saysNo(connecting(async () => true)), false);
  assert.equal(saysNo(agent({ role: "x" })), true);
});

test("the conversation can end after a successful transfer", async () => {
  const stage = await new Stage(connecting(async () => true), { script: [{ note: { want: "connect" } }, quiet, quiet] }).begin();
  await stage.says("Can I talk to the owner?", 1000);
  assert.deepEqual(stage.state.deeds.map((d) => d.fact), ["connect"]);
  void stage.talk.end();
  assert.equal(stage.state.over, true);
});
