import assert from "node:assert/strict";
import { test } from "node:test";
import { act, agent, ask, choices, given, lookup, pick, say, voicePace } from "../src/index.ts";
import type { Line } from "../src/scripted.ts";
import { Stage, type StageOptions } from "./stage.ts";

/* What happens when the user says goodbye: they still hear a question that is due, but they can always leave. */

const fact = (name: string, value: string, quote = value) => ({ fact: name, value, quote });
const quiet = Array.from({ length: 9 }, (): Line => ({ say: "" }));
const goodbye: Line = { say: "Goodbye!", note: { bye: "bye" } };

const amount = ask("the amount");
const play = async (can: Parameters<typeof agent>[0]["can"] & {}, script: Line[], more: StageOptions = {}) =>
  new Stage(agent({ role: "x", can }), { read: ({ reply }) => (/^yes/i.test(reply) ? "yes" : "other"), script: [...script, ...quiet], ...more }).begin();
const pay = (needs = {}) => act("pay", { needs: { amount, ...needs }, confirm: "Pay {amount}?", do: () => {}, done: "Paid." });
const all: Line = { say: "500. Goodbye!", note: { want: "pay", facts: [fact("amount", "500")], bye: "bye" } };

test("the question is still asked after a goodbye, even if something has to be looked up or said first", async () => {
  const balance = lookup("the balance", { do: () => 900 });
  const notice = say("Payments are final.");
  for (const [needs, before] of [[{}, ""], [{ balance }, ""], [{ notice }, "Payments are final. "]] as const) {
    const stage = await play({ pay: pay(needs) }, [all]);
    await stage.says("Pay 500, thanks, bye", 3000);
    assert.equal(stage.reply, `500. Goodbye! ${before}Pay 500?`);
    assert.equal(stage.state.over, false);
    await stage.says("Yes", 3000);
    assert.match(stage.reply, /^Paid\./);
  }
});

test("the question is still asked if the user says goodbye during a lookup that it needs", async () => {
  let found = (_: number): void => {};
  const balance = lookup("the balance", { do: () => new Promise<number>((done) => (found = done)) });
  const stage = await play({ pay: pay({ balance }) }, [{ say: "One moment.", note: { want: "pay", facts: [fact("amount", "500")] } }, goodbye]);
  await stage.says("Pay 500", 1000);
  await stage.says("Great, thanks, bye", 1000);
  assert.equal(stage.state.over, false);
  found(900);
  await stage.pass(1000);
  assert.match(stage.reply, /Pay 500\?$/);
});

test("the user can leave while one act is ready for its question and another still needs a fact", async () => {
  const taxi = act("a taxi", { needs: { address: ask("the address") }, confirm: "To {address}?", do: () => {} });
  const stage = await play({ pay: pay(), taxi }, [
    { say: "Where to?", note: { want: ["taxi", "pay"], facts: [fact("amount", "500")], asked: ["address"] } },
    goodbye, { note: { bye: "bye" } },
  ]);
  await stage.says("Pay 500, and get me a taxi", 1000);
  await stage.says("Oh, I have to run, bye", 3000);
  // The model is asked once whether it means the `bye`.
  assert.match(stage.model.requests[2]!.prompt.situation, /You note bye, but they still want something/);
  assert.equal(stage.reply, "Goodbye!");
  assert.equal(stage.state.over, true);
});

test("the user can leave if their request can't be fulfilled, even if it has other open needs", async () => {
  const label = act("print a label", { confirm: "Shall I print a label?", do: () => {} });
  const allowed = given<boolean>("whether it can still be returned");
  const refund = act("a refund", { needs: { allowed, label }, confirm: "Send it back?", do: () => {} });
  const stage = await play({ refund }, [{ say: "Let me see.", note: { want: "refund" } }, { say: "That is no longer possible." }, goodbye, { note: { bye: "bye" } }], { given: { allowed: false } });
  await stage.says("A refund, please", 1000);
  await stage.says("Too bad. Bye", 3000);
  assert.equal(stage.state.over, true);
});

test("the question isn't repeated if the user interrupts it with a goodbye", async () => {
  const stage = await play({ pay: pay() }, [{ note: { want: "pay", facts: [fact("amount", "500")] } }, goodbye, { note: { bye: "bye" } }], { speed: 50 });
  await stage.says("Pay 500", 200);
  stage.talk.speaking();
  await stage.says("Never mind, bye", 3000);
  assert.equal(stage.reply, "Goodbye!");
  assert.equal(stage.state.over, true);
});

test("a goodbye still counts after a failed model call or a noise", async () => {
  for (const trouble of ["failure", "noise"] as const) {
    const stage = await play({ pay: pay() }, [
      { note: { want: "pay", facts: [fact("amount", "500")] } }, goodbye,
      trouble === "failure" ? { fail: true } : { after: 500, note: { bye: "bye" } },
      { note: { bye: "bye" } },
    ]);
    await stage.says("Pay 500", 1000);
    await stage.says("No, I have to go, bye", 200);
    if (trouble === "noise") {
      stage.talk.speaking();
      stage.talk.said("");
    }
    await stage.pass(3000);
    assert.ok(!stage.reply.includes("Pay 500?"), trouble);
    assert.equal(stage.state.over, true, trouble);
  }
});

test("an act still runs before the end if the user never gave an optional fact", async () => {
  for (const left of ["with a goodbye", "without a word"]) {
    const done: string[] = [];
    const [matter, name] = [ask("what it is about"), ask("their name", { optional: true })];
    const message = act("take a message", { needs: { matter, name }, confirm: false, do: ({ matter, name }) => void done.push(`${matter}, from ${name ?? "somebody"}`), done: "I'll pass it on." });
    const stage = await new Stage(agent({ role: "x", can: { message }, pace: { quiet: 5000, nudges: 1 } }), { script: [
      { say: "And your name?", note: { want: "message", facts: [fact("matter", "the leak is back")], asked: ["name"] } },
      ...Array<Line>(9).fill(left === "without a word" ? { say: "Are you still there?" } : goodbye),
    ] }).begin();
    await stage.says("Tell them the leak is back", 1000);
    assert.deepEqual(done, [], "the user may still give their name");
    if (left === "with a goodbye") await stage.says("Not now, bye", 1000);
    await stage.pass(60_000);
    assert.deepEqual(done, ["the leak is back, from somebody"], left);
    assert.match(stage.reply, /I'll pass it on\./);
    assert.equal(stage.state.over, true);
  }
});

test("if a `given` value is missing at the goodbye, the model is asked once whether it means it", async () => {
  const form = given<string>("the signed form");
  const stage = await play({ pay: pay({ form }) }, [
    { say: "Please sign the form.", note: { want: "pay", facts: [fact("amount", "500")] } }, { say: "" }, goodbye, { say: "", note: { bye: "bye" } },
  ]);
  await stage.says("Pay 500", 1000);
  await stage.says("I'll do that at home, bye", 3000);
  assert.equal(stage.state.over, true);
  assert.ok(stage.model.requests.some(({ prompt }) => /You note bye/.test(prompt.situation)));
});

/* Two questions at once would only get one answer. */

test("the engine doesn't ask for a yes right after the model has asked something else", async () => {
  const bikes = lookup("the bikes", { do: () => choices(["city bike", "e-bike"], (b) => b) });
  const bike = pick("the bike", { bikes });
  const deposit = act("the deposit", { needs: { bike }, confirm: "There is a deposit for the {bike}. All right?", changes: [], do: () => {} });
  const rent = act("rent a bike", { needs: { deposit, bike, day: ask("the day") }, confirm: "The {bike} on {day}?", do: () => {} });
  for (const pace of [{}, voicePace]) {
    const stage = await new Stage(agent({ role: "x", can: { rent }, pace }), {
      read: ({ reply }) => (/^yes/i.test(reply) ? "yes" : "other"),
      script: [
        { say: "Which one?", note: { want: "rent", asked: ["bike"] } },
        { say: "", note: { asked: ["bike"] } },
        { say: "Which day?", note: { facts: [fact("bike", "city bike", "city")], asked: ["day"] } },
        { say: "Friday, got it.", note: { facts: [fact("day", "Friday")] } }, ...quiet,
      ],
    }).begin();
    await stage.says("A bike", 1000);
    await stage.says("The city one", 1000);
    assert.equal(stage.reply, "Which day?");
    await stage.says("Friday", 1000);
    assert.equal(stage.reply, "Friday, got it. There is a deposit for the city bike. All right?");
    await stage.says("Yes", 1000);
    assert.match(stage.reply, /The city bike on Friday\?$/);
  }
});

test("a choice can be noted in a short form if only one choice matches", async () => {
  const bikes = lookup("the bikes", { do: () => choices(["city bike, $15 a day", "e-bike, $35 a day", "e-bike with a trailer, $50 a day", "tandem, $15 an hour"], (b) => b) });
  const rent = act("rent a bike", { needs: { bike: pick("the bike", { bikes }) }, confirm: "The {bike}?", do: () => {} });
  for (const [value, question] of [
    ["city bike", "The city bike, $15 a day?"], ["City Bike", "The city bike, $15 a day?"], ["e-bike, $35 a day", "The e-bike, $35 a day?"],
    ["with a trailer", "The e-bike with a trailer, $50 a day?"], ["e-bike", ""], ["ike", ""], ["tan", ""], ["15", ""], ["", ""], ["rowing boat", ""],
  ] as const) {
    const stage = await play({ rent }, [
      { say: "Which one?", note: { want: "rent" } }, { note: { asked: ["bike"] } }, { say: "", note: { facts: [fact("bike", value, "that one")] } }, { say: "Which one, please?" },
    ]);
    await stage.says("A bike", 1000);
    await stage.says("I take that one");
    assert.equal(stage.reply, question === "" ? "Which one, please?" : question, value);
    if (question === "" && value !== "") assert.match(stage.model.requests[3]!.prompt.situation, /is not how a choice for bike is written\. If they mean one of the choices, note it as it is listed, and say nothing about this\. If not, do not note it again, but tell them/);
  }
});

test("the user hears one goodbye, even if something is saved after it", async () => {
  for (const done of ["I've left your message for the team.", ""]) {
    const needs = { name: ask("their name"), phone: ask("their number") };
    const message = act("passes a message to the team", { needs, confirm: false, do: () => {}, ...(done !== "" && { done }) });
    const stage = await play({ message }, [
      { say: "May I have your number?", note: { want: "message", facts: [fact("name", "Jan")], asked: ["phone"] } },
      { say: "Goodbye, Jan.", note: { bye: "bye" } },
      { note: { bye: "bye", want: "message", facts: [fact("phone", "312-555-1010", "this number")] } },
      { say: "Your message is on its way.", note: { bye: "bye", want: "message" } }, goodbye, goodbye,
    ]);
    await stage.says("Tell them that Jan called, on this number", 1000);
    await stage.says("Bye.", 5000);
    // Without a `done` line, the model tells them. Its note doesn't lead to another call.
    assert.equal(stage.reply, `Goodbye, Jan. ${done || "Your message is on its way."}`);
    assert.equal(stage.state.over, true);
  }
});

test("the agent doesn't hang up because the model has said goodbye first", async () => {
  // Some models close the conversation themselves when they can't help at the moment, and quote their own goodbye.
  for (const [bye, told] of [["Goodbye for now.", /They did not say "goodbye for now"\. Note bye only with the words/], [true, /The quote for bye is missing\. Note bye only/]] as const) {
    const stage = await play({ pay: pay() }, [{ say: "Please call us again once it is safe. Goodbye for now.", note: { bye } }, { say: "" }, { say: "Good. How much?" }]);
    await stage.says("I am outside, and I have called 911", 1000);
    assert.equal(stage.state.over, false);
    assert.match(stage.model.requests[1]!.prompt.situation, told);
    // The model is only asked to correct its note, so they don't hear anything twice.
    assert.equal(stage.reply, "Please call us again once it is safe. Goodbye for now.");
    await stage.says("It is safe now, I want to pay", 1000);
    assert.equal(stage.reply, "Good. How much?");
  }
});

test("a message isn't lost if the model lists it as wanted and as dropped at a goodbye", async () => {
  let sent = 0;
  const message = act("passes a message to the team", { needs: { name: ask("their name") }, confirm: false, do: () => void sent++, done: "Sent." });
  const stage = await play({ message }, [{ say: "Goodbye!", note: { want: "message", drop: ["message"], facts: [fact("name", "Jan")], bye: "bye" } }]);
  await stage.says("Tell them that Jan called. Bye!", 3000);
  assert.deepEqual([sent, stage.reply], [1, "Goodbye! Sent."]);
});
