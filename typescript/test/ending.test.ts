import assert from "node:assert/strict";
import { test } from "node:test";
import { act, agent, ask, Conversation, given, lookup, say } from "../src/index.ts";
import { Stage } from "./stage.ts";

const talker = () => agent({ role: "x", opening: "Hi.", can: { hours: say("We open at nine.") } });

test("`finish` ends the conversation with the exact words of the app", async () => {
  const stage = new Stage(talker(), { script: [{ after: 500, say: "Let me think about that." }], speed: 20 });
  await stage.begin();
  await stage.pass(1000);
  stage.talk.said("Tell me a story");
  await stage.pass(100);
  stage.talk.finish("Our time is up. Goodbye.");
  await stage.pass(3000);
  assert.equal(stage.transcript, "decorum: Hi.\ndecorum: Our time is up. Goodbye.\n-: [the end]");
  assert.ok(stage.state.over);
  stage.talk.said("Wait");
  await stage.pass(3000);
  assert.equal(stage.heard.length, 3);
});

test("`finish` waits while the user is talking", async () => {
  const stage = new Stage(talker(), { script: [{ after: 100, say: "I see." }], speed: 20 });
  await stage.begin();
  await stage.pass(1000);
  stage.talk.speaking();
  stage.talk.finish("Goodbye.");
  await stage.pass(1000);
  assert.ok(!stage.transcript.includes("Goodbye"));
  stage.talk.said("I was just saying");
  await stage.pass(2000);
  assert.match(stage.transcript, /decorum: Goodbye\.\n-: \[the end\]$/);
  assert.ok(!stage.transcript.includes("I see"));
});

test("a conversation can have its own opening, and can leave out some of the agent's acts", async () => {
  const name = ask("their name");
  const balance = lookup("the balance", { needs: { name }, do: () => 5 });
  const pay = act("pays", { needs: { balance }, confirm: "Pay {balance}?", do: () => true, changes: [balance] });
  const talk = say("We open at nine.");
  const both = agent({ role: "x", opening: "Hi.", can: { pay, talk } });
  const stage = new Stage(both);
  const options = { model: stage.model, output: stage, clock: stage.clock, onError: () => {} };
  const less = new Conversation(both, { ...options, opening: "Good evening.", without: ["pay"] });
  assert.equal(less.spec.opening, "Good evening.");
  assert.deepEqual(less.spec.facts.map((f) => f.name), ["today", "talk"]);
});

test("options with unknown names are ignored and reported, because they may come from another version of the agent", async () => {
  const customer = given<string>("the customer");
  const work = { needs: { customer }, confirm: "Shall I?", do: () => true };
  const pay = act("pays", work), cancel = act("cancels", work);
  const robin = agent({ role: "x", opening: "Hi.", languages: ["en", "es"], can: { pay, cancel }, fillers: { en: [], es: [] }, fallback: { en: "Sorry?", es: "¿Perdón?" } });
  const options = { given: { customer: "Ada", costumer: "Bo", pay: "no" }, without: ["fly", "pay"], language: "fr" };
  const stage = await new Stage(robin, { options }).begin();
  assert.deepEqual(stage.talk.ignored, ["costumer", "pay", "fly", "fr"]);
  assert.deepEqual([stage.talk.spec.can, stage.talk.known.find(({ fact }) => fact === "customer")?.value.text, stage.talk.language], [["cancel"], "Ada", "en"]);
  assert.deepEqual(stage.errors.map(String), [
    "Error: costumer isn't a given fact of this agent, so it was ignored",
    "Error: pay isn't a given fact of this agent, so it was ignored",
    "Error: without contains fly, which this agent can't do anyway, so it was ignored",
  ]);
  assert.throws(() => stage.talk.tell("costumer", "Bo"), /costumer isn't a given fact of this agent$/);
});
