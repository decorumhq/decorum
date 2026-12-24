import assert from "node:assert/strict";
import { test } from "node:test";
import { act, agent, AgentError, ask, atLeast, atMost, infer, lookup, number, readingPrompt } from "../src/index.ts";
import { Stage } from "./stage.ts";

const setting = () => {
  const booked: unknown[] = [];
  const name = ask("their name");
  const note = ask("a message for the doctor", { optional: "no message" });
  const pet = ask("the name of their pet", { optional: "no pet", unasked: true });
  const book = act("books a visit", {
    needs: { name, note, pet },
    confirm: "A visit for {name}, with {note} and {pet}?",
    do: async (values, { said, consent }) => { booked.push({ values, said, consent }); },
    done: "Booked.",
  });
  return { booked, agent: agent({ role: "You book visits.", opening: "Hi.", can: { book } }) };
};
const sam = { fact: "name", value: "Sam", quote: "sam" };
const nothing = (fact: string, quote: string) => ({ fact, quote });

test("the user can leave out an optional fact, and the act runs without it", async () => {
  const { booked, agent } = setting();
  const stage = new Stage(agent, {
    read: () => "yes",
    script: [
      { say: "Sure. Your name, and is there a message?", note: { want: ["book"], asked: ["name", "note"] } },
      { say: "All right.", note: { facts: [sam], without: [nothing("note", "no message")] } },
      {},
      { say: "Anything else?" },
    ],
  });
  await stage.begin();
  await stage.says("I need a visit", 100);
  assert.match(stage.model.requests[0]!.prompt.system, /they can leave it out/);
  assert.match(stage.model.requests[0]!.prompt.system, /"without"/);
  await stage.says("Sam, and no message", 100);
  assert.match(stage.reply, /A visit for Sam, with no message and no pet\?/);
  await stage.says("Yes please", 100);
  assert.deepEqual(booked, [{
    values: { name: "Sam", note: null, pet: null },
    said: { name: "sam" },
    consent: { question: "A visit for Sam, with no message and no pet?", reply: "Yes please", by: "words", at: new Date(stage.clock.now() - 100).toISOString() },
  }]);
  assert.deepEqual(stage.errors, []);
});

/* The model may only note `without` for something that the user has said they leave out. */

test("an optional fact is still asked for if the model leaves it out on its own", async () => {
  for (const wrong of [nothing("note", ""), nothing("note", "no message"), nothing("note", "sam wants no message")]) {
    const { agent } = setting();
    const stage = new Stage(agent, {
      script: [
        { say: "Sure.", note: { want: ["book"], facts: [sam], without: [wrong] } },
        { say: "Is there a message for the doctor?", note: { asked: ["note"] } },
      ],
    });
    await stage.begin();
    await stage.says("A visit for Sam", 100);
    assert.equal(stage.reply, "Sure. Is there a message for the doctor?");
    assert.match(stage.model.requests[1]!.prompt.situation, /They have not said that they leave out note\. Ask them for it, or quote the words/);
  }
});

test("if the model asks for a fact, `without` for it in the same note is ignored", async () => {
  const { agent } = setting();
  const stage = new Stage(agent, {
    script: [{ say: "Is there a message?", note: { want: ["book"], facts: [sam], asked: ["note"], without: [nothing("note", "")] } }],
  });
  await stage.begin();
  await stage.says("A visit for Sam", 100);
  assert.equal(stage.reply, "Is there a message?");
  assert.equal(stage.model.requests.length, 1, "the model has nothing to correct");
});

test("a quote from an earlier message doesn't count for `without`", async () => {
  const { agent } = setting();
  const stage = new Stage(agent, {
    script: [
      { say: "What can I do for you?" },
      { say: "Sure.", note: { want: ["book"], facts: [sam], without: [nothing("note", "nothing special")] } },
      { say: "Is there a message?", note: { asked: ["note"] } },
    ],
  });
  await stage.begin();
  await stage.says("Oh, nothing special", 100);
  await stage.says("A visit for Sam", 100);
  assert.equal(stage.reply, "Sure. Is there a message?");
});

test("a fact that was left out stays left out, and the model can note that again without a remark", async () => {
  const { agent, booked } = setting();
  const again = { without: [nothing("note", "no message")] };
  const stage = new Stage(agent, {
    read: () => "yes",
    script: [
      { say: "Sure.", note: { want: ["book"], facts: [sam], ...again } }, { note: again }, { say: "Anything else?", note: again },
      { say: "Bye!", note: again },
    ],
  });
  await stage.begin();
  await stage.says("A visit for Sam, no message", 100);
  await stage.says("Yes", 100);
  await stage.says("No", 100);
  assert.equal(booked.length, 1);
  assert.equal(stage.model.requests.length, 4);
  assert.ok(stage.model.requests.every((r) => !/Correct this/.test(r.prompt.situation)));
});

test("the model is told if it leaves out a fact that isn't optional", async () => {
  const { agent } = setting();
  const stage = new Stage(agent, {
    script: [
      { say: "All right.", note: { want: ["book"], without: [nothing("name", "rather not say my name"), nothing("note", "no message")] } },
      { say: "I need a name for the visit.", note: { asked: ["name"] } },
    ],
  });
  await stage.begin();
  await stage.says("A visit, no message. I would rather not say my name", 100);
  assert.equal(stage.reply, "All right. I need a name for the visit.");
  assert.match(stage.model.requests[1]!.prompt.situation, /It does not go without name\. If they do not want to give it, tell them so\./);
});

test("the model doesn't have to correct a fact that it noted without a value", async () => {
  const { agent } = setting();
  const stage = new Stage(agent, {
    script: [{ say: "And the name?", note: { want: ["book"], facts: [{ fact: "note", value: "", quote: "" }], asked: ["name"] } }],
  });
  await stage.begin();
  await stage.says("A visit, please", 100);
  assert.equal(stage.model.requests.length, 1);
});

test("a yes doesn't count if the same message adds a detail that the question left out", async () => {
  const { booked, agent } = setting();
  const stage = new Stage(agent, {
    // The reader is told what was left out, so it can tell that this reply adds to the question.
    read: ({ without, reply }) => (without.some((about) => about === "a message for the doctor") && /it hurts/.test(reply) ? "other" : "yes"),
    script: [
      { say: "All right.", note: { want: ["book"], facts: [sam], without: [nothing("note", "no message")] } },
      // The note comes a second after the reply has been read, as it does with a real model.
      { say: "Thanks.", after: 1000, note: { facts: [{ fact: "note", value: "it hurts", quote: "it hurts" }] } },
      {},
    ],
  });
  await stage.begin();
  await stage.says("A visit for Sam, no message", 100);
  await stage.says("Tell the doctor that it hurts. Yes, please book it", 5000);
  assert.deepEqual(booked, []);
  assert.match(stage.reply, /A visit for Sam, with it hurts and no pet\?$/);
  assert.deepEqual(stage.model.exchanges[0]!.without, ["a message for the doctor", "the name of their pet"]);
  await stage.says("Yes", 100);
  assert.equal(booked.length, 1);
  assert.deepEqual(stage.model.exchanges[1]!.without, ["the name of their pet"]);
});

test("the prompt for reading a reply lists what was left out, if anything was", () => {
  const exchange = { question: "Book it?", reply: "Yes", without: [] };
  assert.doesNotMatch(readingPrompt(exchange), /goes without/);
  assert.match(readingPrompt({ ...exchange, without: ["their allergies", "a wish"] }), /\nother, too: .* that the question goes without: their allergies; a wish\.\n/);
});

test("a number that was left out doesn't meet a limit", async () => {
  const discount = ask("the discount they want", { as: number, optional: true, unasked: true });
  for (const [limit, fits] of [[atMost(discount, 10), false], [atLeast(discount, 0), false], [discount, true]] as const) {
    const price = lookup("the price", { needs: { discount: limit }, do: ({ discount }) => `${discount}` });
    const stage = new Stage(agent({ role: "x", can: { price } }), { script: [{ say: "Let me see.", note: { want: "price" } }, {}, {}, {}] });
    await stage.begin();
    await stage.says("What is the price?", 100);
    assert.equal(stage.talk.known.some((k) => k.fact === "price"), fits);
  }
});

test("an optional fact is asked for at most twice", async () => {
  const { agent } = setting();
  const ask = { say: "Is there a message?", note: { want: ["book"], asked: ["note"], facts: [sam] } };
  const stage = new Stage(agent, { script: [ask, { ...ask, note: { asked: ["note"] } }, { say: "Fine.", note: {} }, { say: "Hm." }] });
  await stage.begin();
  await stage.says("A visit for Sam", 100);
  await stage.says("What do you mean", 100);
  assert.doesNotMatch(stage.reply, /A visit for/);
  await stage.says("I do not follow", 100);
  assert.match(stage.reply, /A visit for Sam, with no message/);
});

test("the user can add an optional fact later, and remove it again", async () => {
  const { agent } = setting();
  const stage = new Stage(agent, {
    read: () => "other",
    script: [
      { note: { want: ["book"], facts: [sam], without: [nothing("note", "no message")] } },
      { say: "Of course.", note: { facts: [{ fact: "note", value: "it hurts", quote: "it hurts" }] } },
      { say: "Of course.", note: { without: [nothing("note", "leave that out")] } },
      { say: "Yes.", note: { facts: [{ fact: "pet", value: "Rex", quote: "rex" }] } },
    ],
  });
  await stage.begin();
  await stage.says("A visit for Sam, no message", 100);
  assert.match(stage.reply, /with no message and no pet\?/);
  await stage.says("Tell them it hurts", 100);
  assert.match(stage.reply, /with it hurts and no pet\?/);
  assert.doesNotMatch(stage.model.requests[1]!.prompt.situation, /note:/, "a fact that was left out isn't in the prompt");
  await stage.says("No, leave that out", 100);
  assert.match(stage.reply, /with no message and no pet\?/);
  await stage.says("Rex comes along", 100);
  assert.match(stage.reply, /with no message and Rex\?/);
});

test("an optional fact in a line needs a text for when it's missing", () => {
  const make = (optional: true | string, line: string) => {
    const note = ask("a message", { optional });
    return () => agent({ role: "x", can: { book: act("books", { needs: { note }, confirm: line, do: () => true }) } });
  };
  assert.throws(make(true, "Book, {note}?"), (e) => e instanceof AgentError && /optional: "no note"/.test(e.message));
  make("no message", "Book, {note}?")();
});

test("a fact that the model infers can be optional too", async () => {
  const done: unknown[] = [];
  const mood = infer("how they feel", { optional: true });
  const name = ask("their name");
  const save = act("saves it", { needs: { name, mood }, confirm: false, do: (v) => void done.push(v) });
  const stage = new Stage(agent({ role: "x", always: { save } }), { script: [{ say: "Thanks.", note: { facts: [sam] } }] });
  await stage.begin();
  await stage.says("Sam", 100);
  assert.deepEqual(done, [{ name: "Sam", mood: null }]);
});

test("with `slow`, the user has more time before the agent asks whether they're still there", async () => {
  const code = ask("the code in the email", { slow: true });
  const enter = act("signs them in", { needs: { code }, confirm: false, do: () => true });
  const stage = new Stage(agent({ role: "x", can: { enter } }), {
    script: [{ say: "What is the code?", note: { want: ["enter"], asked: ["code"] } }, { say: "Are you still there?" }],
  });
  await stage.begin();
  await stage.says("Sign me in", 30_000);
  assert.equal(stage.model.requests.length, 1);
  await stage.pass(10_000);
  assert.equal(stage.model.requests.length, 2);
});
