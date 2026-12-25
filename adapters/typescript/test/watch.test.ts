import assert from "node:assert/strict";
import { test } from "node:test";
import { act, agent, ask, is, say, watch, type Agent } from "../src/index.ts";
import { Stage, type StageOptions } from "./stage.ts";

const done: string[] = [];
const make = (): Agent => {
  done.length = 0;
  const gas = watch("they smell gas, or somebody is in danger where they are");
  const leave = say("If you smell gas, leave the building now and call 911.", { needs: { gas } });
  const alarm = act("tells the owner about an emergency", { needs: { gas }, confirm: false, changes: [], do: async () => void done.push("alarm") });
  const name = ask("their name");
  const book = act("books a visit", { needs: { name }, confirm: "A visit for {name}?", do: async () => void done.push("book"), done: "Booked." });
  return agent({ role: "You book visits.", opening: "Hi, how can I help?", can: { book }, always: { leave, alarm } });
};
test("while a sign blocks an act, the prompt only says that, and doesn't ask for missing facts", async () => {
  const danger = watch("there may be a gas leak");
  const address = ask("the address");
  const time = ask("the time");
  const book = act("send a technician", { needs: { danger: is(danger, false), address, time }, confirm: "To {address}, {time}?", do: async () => {} });
  const stage = new Stage(agent({ role: "x", opening: "Hi.", can: { book } }), {
    watch: async ({ exchange }) => ({ shows: /gas/.test(exchange.reply) ? { danger: true } : {} }),
    script: [{ say: "Go outside.", note: { want: ["book"], facts: [{ fact: "address", value: "12 Elm Street", quote: "12 elm street" }] } }, { say: "Hm." }, { say: "Hm." }],
  });
  await stage.begin();
  await stage.says("It smells of gas. Can you come to 12 Elm Street?", 100);
  await stage.says("Tomorrow at 9, please", 100);
  const { situation } = stage.model.requests.at(-1)!.prompt;
  assert.match(situation, /They want book \(send a technician\)\. It cannot be done now\. Do not promise it/);
  assert.match(situation, /What stands in the way is danger \(there may be a gas leak\): they have said so, and it has to wait as long as that is so\./);
  assert.doesNotMatch(situation, /You still need|Note time|it is yes/);
});

const slowly = (stage: () => Stage, ms: number, found: Record<string, boolean>): NonNullable<StageOptions["watch"]> =>
  async ({ exchange }) => { await stage().clock.sleep(ms); return { shows: /gas/.test(exchange.reply) ? found : {} }; }; // Only this mock looks for keywords.

const run = async (text: string, ms: number, how: "said" | "maybe", options: Partial<StageOptions> = {}) => {
  let stage!: Stage;
  stage = new Stage(make(), {
    speed: 30,
    script: Array.from({ length: 9 }, (_, i) => ({ after: 200, say: i === 0 ? "Sure, what is your name?" : "Are you outside now?", note: { want: ["book"], asked: ["name"] } })),
    watch: slowly(() => stage, ms, { gas: true }), ...options,
  });
  await stage.begin();
  await stage.pass(3000);
  stage.talk.speaking();
  await stage.pass(500);
  if (how === "maybe") { stage.talk.maybe(text); await stage.pass(400); }
  const at = stage.clock.now();
  stage.talk.said(text);
  await stage.pass(8000);
  return { lines: stage.heard.slice(1).map((h) => `${h.at - 3500 - (how === "maybe" ? 400 : 0)} ${h.text}`), stage, at };
};

test("if a sign shows up, the prepared reply is dropped, and the `say` line comes first", async () => {
  for (const how of ["said", "maybe"] as const) {
    const { lines } = await run("I smell gas in the basement", 600, how);
    assert.match(lines[0]!, /leave the building/);
    assert.ok(!lines.some((l) => l.includes("what is your name")));
    assert.deepEqual(done, ["alarm"]);
  }
});

test("once the danger is over, a reply from before that was known is dropped, unless it's already being said", async () => {
  const danger = watch("there may be a gas leak");
  const address = ask("the address");
  const book = act("send a technician", { needs: { danger: is(danger, false), address }, confirm: "To {address}?", do: async () => {} });
  // In the second case, the check takes so long that the reply is already being said.
  for (const [ms, reply] of [[300, "Good. To 12 Elm Street?"], [2100, "One moment. Nobody can come as long as there is danger. Good. To 12 Elm Street?"]] as const) {
    const stage: Stage = new Stage(agent({ role: "x", opening: "Hi.", can: { book } }), {
      speed: 30,
      watch: async ({ exchange: { reply } }) => (await stage.clock.sleep(/smells/.test(reply) ? 100 : ms), { shows: { danger: /smells/.test(reply) } }),
      script: Array.from({ length: 6 }, () => ({ prompt }) => ({
        after: 100, say: /It cannot be done now/.test(prompt.situation) ? "Nobody can come as long as there is danger." : "Good.",
        note: { want: ["book"], facts: [{ fact: "address", value: "12 Elm Street", quote: "12 elm street" }] },
      })),
    });
    await stage.begin();
    await stage.says("It smells of gas. Can you come to 12 Elm Street?", 5000);
    await stage.says("The fire brigade was here, it is safe at 12 Elm Street", 9000);
    assert.equal(stage.reply, reply);
  }
});

test("a yes to a confirmation that mentions the danger isn't a sign, because the check doesn't see the confirmation's text", async () => {
  const danger = watch("there may be a gas leak");
  const problem = ask("what is wrong");
  const book = act("send a technician", { needs: { danger: is(danger, false), problem }, confirm: "The problem: {problem}. Shall I book it?", do: async () => {} });
  const seen: string[] = [];
  const stage = await new Stage(agent({ role: "x", opening: "Hi. Do you smell gas?", can: { book } }), {
    read: () => "yes",
    watch: async ({ exchange: { question, reply } }) => (seen.push(question), { shows: { danger: /smell/i.test(question) && reply === "Yes." } }),
    script: [{ say: "Sure.", note: { want: ["book"], facts: [{ fact: "problem", value: "it smelled of gas last week", quote: "it smelled of gas last week" }] } }, { say: "Bye!" }],
  }).begin();
  await stage.says("No, but it smelled of gas last week, and now the furnace is cold", 3000);
  assert.equal(stage.reply, "Sure. The problem: it smelled of gas last week. Shall I book it?");
  await stage.says("Yes.", 3000);
  assert.deepEqual(seen, ["Hi. Do you smell gas?", "(reads back what it is about to do, and asks whether that is right)"]);
  assert.equal(stage.state.deeds.length, 1);
});

test("without a sign, the reply waits for the check, but only until the deadline", async () => {
  const quick = await run("I need a visit", 600, "said");
  assert.match(quick.lines[0]!, /^600 Sure/);
  const never = await run("I need a visit", 60_000, "said");
  assert.ok(never.lines.some((l) => /^2000 Sure/.test(l)));
});

test("a sign that is found after the deadline still counts, and interrupts the reply", async () => {
  const { lines } = await run("I smell gas in the basement", 2500, "said");
  assert.ok(lines.some((l) => /^2500 If you smell gas/.test(l)));
  assert.deepEqual(done, ["alarm"]);
});

test("a sign in the answer to a confirmation is noticed as well", async () => {
  let stage!: Stage;
  stage = new Stage(make(), { speed: 30, read: () => "yes",
    script: [{ say: "Sure.", note: { want: ["book"], facts: [{ fact: "name", value: "Ann", quote: "ann" }] } }, ...Array.from({ length: 6 }, () => ({ after: 100, say: "Are you outside?" }))],
    watch: slowly(() => stage, 600, { gas: true }) });
  await stage.begin();
  await stage.pass(3000);
  await stage.says("A visit for Ann", 6000);
  await stage.says("Yes, but I smell gas", 9000);
  assert.equal(done[0], "alarm");
});

test("a sign that is found while the user is still talking comes before the reply to the rest", async () => {
  let stage!: Stage;
  stage = new Stage(make(), {
    speed: 30,
    script: Array.from({ length: 9 }, () => ({ after: 200, say: "Sure, what is your name?", note: { want: ["book"], asked: ["name"] } })),
    watch: slowly(() => stage, 600, { gas: true }),
  });
  await stage.begin();
  await stage.pass(3000);
  stage.talk.said("I smell gas");
  await stage.pass(300);
  stage.talk.speaking();
  await stage.pass(2000);
  stage.talk.said("in the basement, can somebody come today?");
  await stage.pass(8000);
  assert.match(stage.heard[1]!.text, /leave the building/);
  assert.equal(stage.heard.filter((h) => /leave the building/.test(h.text)).length, 1);
  assert.deepEqual(done, ["alarm"]);
});
