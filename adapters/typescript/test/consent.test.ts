import assert from "node:assert/strict";
import { test } from "node:test";
import { act, agent, ask, Conversation, either, given, infer, lookup, no, type Request, ScriptedModel } from "../src/index.ts";
import type * as core from "../src/core/index.ts";
import type { Line } from "../src/scripted.ts";
import { Stage, type StageOptions } from "./stage.ts";

/* What counts as a yes, what it covers, and how long it counts. */

const fact = (name: string, value: string, quote = value) => ({ fact: name, value, quote });

/** Pays the amount that the user names, after a yes. */
const payer = (button = false) => {
  const paid: string[] = [];
  const amount = ask("the amount");
  const pay = act("pay", {
    needs: { amount },
    confirm: "Shall I pay {amount}?",
    button,
    do: ({ amount }) => void paid.push(amount),
    done: "Paid {amount}.",
  });
  const hours = lookup("the opening hours", { do: () => "nine to five" });
  return { paid, agent: agent({ role: "You are a test.", can: { pay, hours } }) };
};
const asks: Line = { note: { want: "pay", facts: [fact("amount", "500")] } };

const staged = async (script: NonNullable<StageOptions["script"]>, options: StageOptions & { button?: boolean } = {}) => {
  const { paid, agent } = payer(options.button);
  const stage = new Stage(agent, { read: () => "yes", ...options, script });
  await stage.begin();
  return { paid, stage };
};

test("a yes to something the agent said later isn't a yes to the question", async () => {
  const { paid, stage } = await staged(
    [asks, { say: "Would you like to know our opening hours?" }, { say: "Nine to five." }],
    { speed: 50 },
  );
  stage.talk.said("Pay 500");
  await stage.pass(11_000);
  assert.match(stage.transcript, /opening hours\?/);
  stage.talk.speaking();
  stage.talk.said("Yes");
  await stage.pass(1000);
  assert.deepEqual(paid, []);
  assert.equal(stage.model.exchanges.length, 0);
  assert.match(stage.transcript, /Nine to five\.\ndecorum: Shall I pay 500\?$/, "the question is asked again");
});

test("if reading a reply fails, it's read once more, and after that it doesn't count as a yes", async () => {
  for (const failures of [1, 2]) {
    let tries = 0;
    const read = () => { if (++tries <= failures) throw new Error("the reader is down"); return "yes" as const; };
    const { paid, stage } = await staged([asks, { say: "Let me see." }, {}], { read });
    await stage.says("Pay 500");
    await stage.says("Yes", 1000);
    assert.deepEqual([paid, tries], [failures === 1 ? ["500"] : [], 2]);
    assert.match(stage.reply, failures === 1 ? /^Paid 500\./ : /Shall I pay 500\?$/);
  }
});

test("a yes that was sent before the question was seen doesn't count, not even together with the next message", async () => {
  const { paid, stage } = await staged([{ say: "Do you have a card with us?", ...asks }, { say: "Good." }, { say: "You're welcome." }]);
  await stage.says("Pay 500");
  const before = stage.state.question!.turn - 1;
  stage.talk.said("Yes", before);
  stage.talk.said("okay", before);
  await stage.pass(0);
  assert.deepEqual(paid, []);
  assert.equal(stage.model.exchanges.length, 0);
});

/** Sells at a price that is only valid for three seconds, and then has to be looked up again. */
const seller = (prices: readonly string[]) => {
  const bought: string[] = [];
  let i = 0;
  const price = lookup("the price", {
    refresh: 3000,
    do: async () => {
      await stage.clock.sleep(500);
      return prices[i++];
    },
  });
  const buy = act("buy", { needs: { price }, confirm: "Buy it for {price}?", do: ({ price }) => void bought.push(price), done: "It's yours." });
  const stage: Stage = new Stage(agent({ role: "You are a test.", can: { buy } }), {
    read: ({ reply }) => (reply === "yes" ? "yes" : "other"),
    script: [{ note: { want: "buy" } }, { say: "" }, { say: "Okay." }, { say: "" }, { say: "" }],
  });
  return { bought, stage };
};

test("a yes waits while a value is looked up again, and counts if the value is still the same", async () => {
  const { bought, stage } = seller(["$5", "$5"]);
  await stage.begin();
  await stage.says("I'll take it", 6000);
  assert.equal(stage.reply, "Buy it for $5?");
  await stage.says("yes", 3000);
  assert.deepEqual(bought, ["$5"]);
  assert.match(stage.transcript, /them: yes\ndecorum: It's yours\./, "without asking again");
});

test("a yes doesn't count if the value has changed when it's looked up again", async () => {
  const { bought, stage } = seller(["$5", "$6"]);
  await stage.begin();
  await stage.says("I'll take it", 6000);
  await stage.says("yes", 1500);
  assert.deepEqual(bought, []);
  assert.equal(stage.reply, "Buy it for $6?");
});

test("a yes that hasn't been used yet is dropped when the user speaks again", async () => {
  const { bought, stage } = seller(["$5", "$5"]);
  await stage.begin();
  await stage.says("I'll take it", 6000);
  await stage.says("yes", 300);
  await stage.says("hold on", 5000);
  assert.deepEqual(bought, []);
  assert.equal(stage.reply, "Okay. Buy it for $5?");
});

test("an act gets the value the user agreed to, even if another alternative of the `either` has become known since", async () => {
  const sent: unknown[] = [];
  const phone = ask("their phone number");
  const email = given<string>("the email on file");
  const send = act("send the code", {
    needs: { to: either({ email }, { phone }) },
    confirm: "Shall I send it to {to}?",
    do: ({ to }) => void sent.push(to),
    done: "Sent to {to}.",
  });
  const stage = new Stage(agent({ role: "You are a test.", can: { send } }), {
    read: () => "yes",
    script: [{ note: { want: "send", facts: [fact("phone", "555")] } }, { say: "" }, { say: "" }],
  });
  await stage.begin();
  await stage.says("Send it to 555");
  assert.equal(stage.reply, "Shall I send it to 555?");
  stage.talk.tell("email", "someone@else.example");
  await stage.says("yes");
  assert.deepEqual(sent, [{ phone: "555" }]);
  assert.equal(stage.reply, "Sent to 555.");
});

test("the question isn't asked when the user wants a moment or is leaving", async () => {
  for (const [words, note] of [["Let me ask my partner", { wait: true }], ["I'll think about it. Bye!", { bye: "bye" }]] as const) {
    // If a request is still open when the user leaves, the model has to note `bye` a second time.
    const { stage } = await staged([asks, { say: "Of course.", note }, { note }], { read: () => "other" });
    await stage.says("Pay 500");
    await stage.says(words, 100);
    assert.equal(stage.reply, "Of course.");
    assert.equal(stage.state.over, "bye" in note);
  }
});

test("the agent doesn't hang up while an act still needs a yes, even if the model thinks everything is done", async () => {
  const { paid, stage } = await staged([asks, { say: "Goodbye!", note: { bye: "that's all for today" } }, { say: "" }, { say: "" }], { read: () => "other" });
  await stage.says("Pay 500");
  await stage.says("Yes, and that's all for today, thanks", 1000);
  assert.match(stage.model.requests[2]!.prompt.situation, /You note bye, but they still want something that is not done/);
  assert.equal(stage.state.over, false);
  assert.match(stage.reply, /^Goodbye! .*500.*\?$/);
  assert.deepEqual(paid, []);
});

test("the agent doesn't hang up before the question has been asked, whatever the model says", async () => {
  const { paid, stage } = await staged([{ say: "Thanks, all done. Goodbye!", note: { ...asks.note as object, bye: "bye" } }, { say: "" }, { say: "" }]);
  await stage.says("Pay 500", 1000);
  assert.equal(stage.state.over, false);
  assert.match(stage.reply, /Goodbye! .*500.*\?$/);
  await stage.says("Yes", 1000);
  assert.deepEqual(paid, ["500"]);
});

test("the agent only hangs up if the user has said something that could be a goodbye", async () => {
  const more = { say: "Anything else?", note: { bye: "bye" } }; // The user hasn't said goodbye. This is the model's idea.
  const { paid, stage } = await staged([asks, { say: "" }, more, { say: "Bye.", note: { bye: "bye" } }], { read: () => "yes" });
  await stage.says("Pay 500", 1000);
  await stage.says("Yes", 1000);
  assert.deepEqual(paid, ["500"]);
  assert.match(stage.reply, /Anything else\?$/);
  assert.equal(stage.state.over, false);
  await stage.says("No, thank you, bye");
  assert.equal(stage.state.over, true);
});

test("the result of another act isn't said between a question and its answer", async () => {
  const send = act("send the letter", { confirm: false, do: () => stage.clock.sleep(2000), done: "The letter is on its way." });
  const pay = act("pay", { confirm: "Shall I pay?", do: () => {}, done: "Paid." });
  const stage: Stage = new Stage(agent({ role: "You are a test.", can: { send, pay } }), {
    read: () => "yes",
    script: [{ say: "Sure.", note: { want: "send" } }, { say: "", note: { want: "pay" } }, { say: "" }, { say: "" }],
  });
  await stage.begin();
  await stage.says("Send the letter", 100);
  await stage.says("And pay the bill", 5000);
  assert.equal(stage.reply, "Shall I pay?");
  await stage.says("yes");
  assert.equal(stage.reply, "The letter is on its way. Paid.");
});

test("a yes that started just before the end of the question is read together with the question", async () => {
  const { paid, stage } = await staged([asks, { say: "What for?" }, { say: "Good." }, { say: "Good." }], { speed: 50, lag: 200 });
  stage.talk.said("Pay 500");
  await stage.pass(900);
  stage.talk.speaking();
  stage.talk.maybe("yes");
  await stage.pass(300);
  stage.talk.said("yes");
  await stage.pass(100);
  assert.deepEqual(stage.model.exchanges, [{ question: "Shall I pay 500?", reply: "yes", without: [] }]);
  assert.deepEqual(paid, ["500"]);
});

test("a message that was sent before the question was on the screen isn't read as an answer", async () => {
  // The question is still on its way when the user writes, and the app knows what they had seen.
  const { paid, agent } = payer();
  const model = new ScriptedModel([asks, { say: "Good to know." }], { read: () => "yes" });
  const says: [number, string][] = [];
  const talk = new Conversation(agent, { model, output: { say: (id, text) => void says.push([id, text]), hush() {} } });
  const settled = () => new Promise((done) => setTimeout(done, 5));
  talk.begin();
  talk.said("Pay 500");
  await settled();
  const [id, text] = says[0]!;
  assert.equal(text, "Shall I pay 500?");
  talk.said("Yes, I am sure", id - 1);
  talk.heard(id);
  await settled();
  assert.deepEqual(paid, []);
  assert.equal(model.exchanges.length, 0);
  void talk.end({ atOnce: true });
});

test("with `button`, a yes in words is ignored, and the button still works", async () => {
  const { paid, stage } = await staged([asks, { say: "Please press the button." }], { button: true });
  await stage.says("Pay 500");
  await stage.says("yes, do it");
  assert.deepEqual(paid, []);
  assert.equal(stage.model.exchanges.length, 0, "the reply isn't even read");
  assert.match(stage.model.requests[1]!.prompt.situation, /Only the button/);
  assert.equal(stage.reply, "Please press the button. Shall I pay 500?");
  stage.talk.press(true, stage.state.question!.turn);
  await stage.pass(0);
  assert.deepEqual(paid, ["500"]);
});

test("the reading of a partial transcript isn't used if the final words are different", async () => {
  const { paid, stage } = await staged([asks, { say: "" }, { say: "It is five hundred, yes." }], {
    speed: 50,
    read: ({ reply }) => (reply === "Yes" ? "yes" : "other"),
  });
  stage.talk.said("Pay 500");
  await stage.pass(3000);
  stage.talk.speaking();
  stage.talk.maybe("Yes");
  await stage.pass(100);
  stage.talk.said("Yes?");
  await stage.pass(100);
  assert.deepEqual(stage.model.exchanges.map((e) => e.reply), ["Yes", "Yes?"]);
  assert.deepEqual(paid, []);
});

for (const lag of [0, 300]) {
  test(`a yes over the last words of the question counts if the mouth takes ${lag} ms to stop`, async () => {
    const amount = ask("the amount");
    let paid = 0;
    const pay = act("pay", { needs: { amount }, confirm: "I'll pay {amount} now. Is that all right with you?", do: () => void paid++ });
    const stage = new Stage(agent({ role: "You are a test.", can: { pay } }), {
      speed: 50,
      lag,
      read: () => "yes",
      script: [asks, { say: "" }, { say: "" }, { say: "" }],
    });
    await stage.begin();
    stage.talk.said("Pay 500");
    await stage.pass(1200);
    stage.talk.speaking();
    stage.talk.maybe("yes");
    stage.talk.said("Yes");
    await stage.pass(1000);
    assert.equal(paid, 1);
  });
}

test("a question that the user never heard doesn't count as asked", async () => {
  const { paid, stage } = await staged([asks, { say: "" }, { say: "" }, { say: "" }, { say: "" }], { speed: 50 });
  stage.talk.said("Pay 500");
  for (let i = 0; i < 4; i++) {
    await stage.pass(100);
    stage.talk.speaking();
    await stage.pass(20);
    stage.talk.said("");
  }
  await stage.pass(2000);
  assert.equal(stage.state.asked.length, 1);
  assert.ok(stage.state.question);
  stage.talk.said("yes");
  await stage.pass(100);
  assert.deepEqual(paid, ["500"]);
});

test("after a no, the question isn't asked again until the user asks for the act after all", async () => {
  const { paid, stage } = await staged(
    [asks, { say: "All right." }, { say: "One second.", note: { want: "hours" } }, { say: "Nine to five." }, { say: "Sure.", note: { want: "pay" } }],
    { read: ({ reply }) => (reply.startsWith("no") ? "no" : "yes") },
  );
  await stage.says("Pay 500");
  await stage.says("no, don't");
  assert.deepEqual(stage.state.wants, []);
  assert.equal(stage.reply, "All right.");
  await stage.says("What are your hours?");
  assert.equal(stage.reply, "One second. Nine to five.");
  await stage.says("Pay it after all");
  assert.equal(stage.reply, "Sure. Shall I pay 500?");
  assert.deepEqual(paid, []);
});

test("after three unclear answers the engine stops asking, tells the model why, and asks again on request", async () => {
  const side: Line = { say: "Good question." };
  const { stage } = await staged([asks, side, side, side, { say: "Sure.", note: { want: "pay" } }], { read: () => "other" });
  await stage.says("Pay 500");
  await stage.says("Hm, why?");
  await stage.says("Is it safe?");
  await stage.says("Is it fast?");
  assert.equal(stage.heard.filter((h) => h.text.startsWith("Shall I pay")).length, 3);
  assert.equal(stage.reply, "Good question.");
  await stage.says("Okay, let's do it");
  assert.match(stage.model.requests.at(-1)!.prompt.situation, /asked three times/);
  assert.equal(stage.reply, "Sure. Shall I pay 500?");
});

test("an agent doesn't start if a value that the model infers is missing from the question", () => {
  const to = ask("who it is for");
  const body = infer("the message");
  const send = act("send a message", { needs: { to, body }, confirm: "Shall I send it to {to}?", do: () => {} });
  assert.throws(() => agent({ role: "x", can: { send } }), /send asks for a yes without mentioning \{body\}/);
});

test("a question that the user hasn't heard isn't open, even if its only value is an empty string", async () => {
  // In JavaScript, every string includes the empty string. In the core, none does.
  let closed = 0;
  const warning = lookup("what they lose by it", { do: () => "" });
  const close = act("close the account", {
    needs: { warning },
    confirm: "{warning}Shall I close your account for good?",
    do: () => void closed++,
  });
  const stage = new Stage(agent({ role: "You are a test.", can: { close } }), {
    speed: 40,
    read: () => "yes",
    script: [{ note: { want: "close" } }, { say: "We are closed." }, { say: "" }],
  });
  await stage.begin();
  stage.talk.said("Can you close things on Sundays?");
  await stage.pass(80);
  stage.talk.speaking();
  stage.talk.said("Yes, Sundays I mean.");
  await stage.pass(100);
  assert.equal(closed, 0);
});

test("the answer to a side question comes before the engine repeats its own question", async () => {
  const seats = ask("the seats");
  const price = lookup("the price", { needs: { seats }, do: ({ seats }) => `$${seats}0` });
  const buy = act("buy", { needs: { price }, confirm: "Buy it for {price}?", do: () => {} });
  const stage = new Stage(agent({ role: "You are a test.", can: { buy } }), {
    read: () => "other",
    script: [
      { note: { want: "buy", facts: [fact("seats", "5")] } },
      { say: "Let me see.", note: { suppose: [{ fact: "price", given: [fact("seats", "9")] }] } },
      (r: Request) => ({ say: r.prompt.situation.includes("price with 9: $90") ? "Nine would be $90." : "?" }),
    ],
  });
  await stage.begin();
  await stage.says("5 seats please");
  await stage.says("And what would 9 be?");
  assert.equal(stage.reply, "Let me see. Nine would be $90. Buy it for $50?");
});

/** Books a table after a yes. When the user says `reply`, the question has been asked `asks` times. */
const booking = async (
  { asks, reply, read, script, speed }: {
    asks: number; reply: string; script: Line[]; speed?: number;
    read: (reply: string, sleep: (ms: number) => Promise<void>) => Promise<core.Reading>;
  },
) => {
  const booked: string[] = [];
  const guests = ask("how many guests");
  const time = ask("the time");
  const book = act("book a table", {
    needs: { guests, time },
    confirm: "A table for {guests} at {time}. Shall I book it?",
    do: ({ time }) => void booked.push(time),
    done: "It's booked for {time}.",
  });
  const stage: Stage = new Stage(agent({ role: "x", can: { book }, pace: { quiet: 0 } }), {
    ...(speed !== undefined && { speed }),
    read: ({ reply }) => (reply.endsWith("?") ? "other" : read(reply, stage.clock.sleep)),
    script: [
      { note: { want: "book", facts: [fact("guests", "4", "four"), fact("time", "6 PM", "6")] } },
      ...Array.from({ length: asks - 1 }, () => ({ say: "Yes, there is." })),
      ...script,
      ...Array.from({ length: 20 }, () => ({ say: "" })),
    ],
  });
  await stage.begin();
  await stage.says("A table for four at 6", 8000);
  for (const question of ["Is there parking?", "Is there a vegan dish?"].slice(0, asks - 1)) await stage.says(question, 8000);
  await stage.says(reply, 20_000);
  return { stage, booked };
};

for (const speed of [undefined, 20]) {
  for (const asks of [1, 2, 3]) {
    test(`a clear yes counts even if reading it takes long (asked ${asks}x${speed ? ", on voice" : ""})`, async () => {
      const { booked } = await booking({
        asks, reply: "Yes please", ...(speed !== undefined && { speed }),
        // Longer than `pace.first`, so "One moment." is said in between.
        read: async (_, sleep) => { await sleep(1200); return "yes"; },
        script: [{ say: "Great, all done!", after: 1200 }],
      });
      assert.deepEqual(booked, ["6 PM"]);
    });
  }
}

for (const asks of [1, 3]) {
  for (const reading of ["no", "other"] as const) {
    for (const [first, noteAfter, readAfter] of [["the reading", 500, 100], ["the note", 100, 500]] as const) {
      test(`"No, make it 8:30" is a correction (read as "${reading}", asked ${asks}x, ${first} comes first)`, async () => {
        const { stage, booked } = await booking({
          asks, reply: "No, make it 8:30",
          read: async (reply, sleep) => { if (reply === "Yes") return "yes"; await sleep(readAfter); return reading; },
          script: [{ say: "", after: noteAfter, note: { facts: [fact("time", "8:30 PM", "8:30")] } }],
        });
        assert.match(stage.reply, /A table for 4 at 8:30 PM/);
        await stage.says("Yes", 8000);
        assert.deepEqual(booked, ["8:30 PM"]);
      });
    }
  }
}

/** The user answers a question, and "One moment." is said while the answer is still being read. */
const waiting = async (reply: string, next: Line, read: (reply: string) => "yes" | "other") => {
  const booked: string[] = [];
  const time = ask("the time");
  const book = act("book", { needs: { time }, confirm: "At {time}. Shall I book it?", do: ({ time }) => void booked.push(time) });
  const stage: Stage = new Stage(agent({ role: "x", can: { book }, pace: { first: 800, quiet: 0 } }), {
    speed: 20,
    read: async ({ reply }) => { await stage.clock.sleep(1500); return read(reply); },
    script: [
      { note: { want: "book", facts: [fact("time", "6 PM", "6")] } },
      next,
      ...Array.from({ length: 10 }, () => ({ say: "" })),
    ],
  });
  await stage.begin();
  await stage.says("Book it at 6", 5000);
  await stage.says(reply, 1300);
  assert.equal(stage.reply, "One moment.");
  return { stage, booked };
};

for (const what of ["the model call fails", "the user coughs"]) {
  test(`a yes isn't lost if ${what} while it's being read`, async () => {
    const { stage, booked } = await waiting("Yes please", { say: "", after: 1400, fail: what.includes("fails") }, () => "yes");
    if (what === "the user coughs") {
      stage.talk.speaking();
      await stage.pass(200);
      stage.talk.said("");
    }
    await stage.pass(10_000);
    assert.deepEqual(booked, ["6 PM"]);
  });
}

test("a yes isn't an answer to an earlier question if the agent has said something else since", async () => {
  const { stage, booked } = await waiting("Hm, is the terrace nice?", { say: "", after: 1400, fail: true }, (reply) => (reply.includes("love") ? "yes" : "other"));
  await stage.says("Yes, I love it", 10_000);
  assert.deepEqual(booked, []);
  assert.equal(stage.heard.at(-1)!.text, "At 6 PM. Shall I book it?");
});

test("all values of an `either` that an act receives have been read out", async () => {
  const email = ask("their email");
  const phone = ask("their phone number");
  const time = ask("the time");
  const given: object[] = [];
  const contact = either({ email }, { phone });
  const book = act("book", { needs: { time, contact }, confirm: "At {time}, and we reach you at {contact}. Right?", do: (inputs) => void given.push(inputs) });
  const stage = new Stage(agent({ role: "x", can: { book }, pace: { quiet: 0 } }), {
    read: () => "yes",
    script: [
      { note: { want: "book", facts: [fact("time", "6 PM", "6"), fact("email", "ana@example.com"), fact("phone", "555 0100")] } },
      ...Array.from({ length: 10 }, () => ({ say: "" })),
    ],
  });
  await stage.begin();
  await stage.says("6, ana@example.com or 555 0100", 8000);
  assert.match(stage.reply, /ana@example\.com/);
  assert.match(stage.reply, /555 0100/);
  await stage.says("yes", 8000);
  assert.equal(given.length, 1);
  assert.match(JSON.stringify(given), /ana@example\.com.*555 0100/);
});

/* An act without a confirmation, which the model suggests by itself after something else has failed. */

const office = (confirm: string | false = false) => {
  const passed: string[] = [];
  const phone = ask("their phone number");
  const visit = lookup("their visit", { needs: { phone }, do: () => no("there is none under that number", { say: "I can't find that." }) });
  const cancel = act("cancels a visit", { needs: { visit }, confirm: "Cancel it?", do: () => {} });
  const wish = infer("what the office is to do");
  const pass = act("asks the office to do something", { needs: { wish }, confirm, do: ({ wish }) => void passed.push(wish), done: "I have told the office." });
  return { passed, agent: agent({ role: "You are a test.", can: { cancel, pass } }) };
};
const wish = fact("wish", "cancel the visit", "");
const failing: Line = { say: "One moment.", note: { want: "cancel", facts: [fact("phone", "555")] } };
const offering: Line = { say: "Shall I ask the office to do it?", note: { want: "pass", facts: [wish] } };
const situationOf = (stage: Stage, i: number): string => stage.model.requests[i]!.prompt.situation;

test("an act that the model only offers doesn't run until the user accepts, and the model can't accept for them", async () => {
  const { passed, agent } = office();
  const stage = await new Stage(agent, { script: [failing, offering, { say: "All right.", note: { want: "pass" } }] }).begin();
  await stage.says("Cancel my visit, the number is 555", 5000);
  assert.equal(stage.reply, "One moment. I can't find that. Shall I ask the office to do it?");
  assert.equal(stage.model.requests.length, 2, "it's the user's turn");
  assert.deepEqual(passed, []);
  await stage.says("Yes, please", 100);
  assert.match(situationOf(stage, 2), /- You have offered them pass \(asks the office to do something\)\. Note want if they accept\. If they do not, leave it\./);
  assert.deepEqual(passed, ["cancel the visit"]);
  assert.match(stage.reply, /I have told the office\./);
});

test("an offer that the user doesn't accept is forgotten", async () => {
  const { passed, agent } = office();
  const stage = await new Stage(agent, { script: [failing, offering, { say: "As you like.", note: {} }, { say: "You are welcome.", note: {} }] }).begin();
  await stage.says("Cancel my visit, the number is 555", 100);
  await stage.says("No, I will call again", 100);
  await stage.says("Thank you", 100);
  assert.doesNotMatch(situationOf(stage, 3), /You have offered/);
  assert.deepEqual(passed, []);
});

test("an offered act still runs if the user accepts it and hangs up", async () => {
  const { passed, agent } = office();
  const stage = await new Stage(agent, { script: [failing, offering, { note: { want: "pass" } }] }).begin();
  await stage.says("Cancel my visit, the number is 555", 100);
  stage.talk.said("Yes please, bye");
  void stage.talk.end();
  await stage.pass(100);
  assert.match(situationOf(stage, 2), /You have offered them pass .* Note want if they accept/);
  assert.deepEqual(passed, ["cancel the visit"]);
});

test("the model can't offer an act without telling the user", async () => {
  const { passed, agent } = office();
  const stage = await new Stage(agent, { script: [failing, { ...offering, say: "" }, { say: "Shall I ask the office?", note: { want: "pass" } }] }).begin();
  await stage.says("Cancel my visit, the number is 555", 5000);
  assert.match(situationOf(stage, 2), /They have not asked for pass, so it is not done\. Offer it to them, and note want when they accept\./);
  assert.match(stage.reply, /Shall I ask the office\?$/);
  assert.equal(stage.model.requests.length, 3);
  assert.deepEqual(passed, []);
});

test("the model can request an act with a `confirm` question by itself, because the engine asks the user", async () => {
  const { passed, agent } = office("Shall I ask the office to {wish}?");
  const stage = await new Stage(agent, { read: () => "yes", script: [failing, { ...offering, say: "The office can do it." }, {}] }).begin();
  await stage.says("Cancel my visit, the number is 555", 100);
  assert.match(stage.reply, /The office can do it\. Shall I ask the office to cancel the visit\?$/);
  assert.deepEqual(passed, []);
  await stage.says("Yes", 100);
  assert.deepEqual(passed, ["cancel the visit"]);
});

test("the user can ask for the act in their first message", async () => {
  const { passed, agent } = office();
  const stage = await new Stage(agent, { script: [{ say: "Sure.", note: { want: "pass", facts: [wish] } }] }).begin();
  await stage.says("Tell the office to cancel my visit", 100);
  assert.deepEqual(passed, ["cancel the visit"]);
});

test("if the user writes something and then presses the button of an earlier question, their words are read first", async () => {
  // The press comes right after the words, or while the model is still reading them.
  for (const button of [false, true]) for (const pause of [0, 300]) for (const [words, next] of [["make it 3 PM", "3 PM"], ["thanks", "2 PM"]] as const) {
    const booked: string[] = [];
    const time = ask("the time");
    const book = act("book", { needs: { time }, confirm: "At {time}. Shall I book it?", button, do: ({ time }) => void booked.push(time) });
    const reading: Line = { after: 1000, say: "Sure.", note: { facts: [fact("time", next, words)] } };
    const stage = new Stage(agent({ role: "x", can: { book }, pace: { quiet: 0 } }), {
      read: () => "other",
      script: [{ note: { want: "book", facts: [fact("time", "2 PM", "2 PM")] } }, reading, reading, ...Array.from({ length: 10 }, () => ({ say: "" }))],
    });
    await stage.begin();
    await stage.says("Book it at 2 PM", 3000);
    assert.equal(stage.reply, "At 2 PM. Shall I book it?");
    await stage.says(words, pause);
    stage.talk.press(true);
    await stage.pass(8000);
    assert.deepEqual(booked, []);
    assert.match(stage.reply, new RegExp(`At ${next}\\. Shall I book it\\?$`), "the question is asked again");
    stage.talk.press(true);
    await stage.pass(1000);
    assert.deepEqual(booked, [next]);
  }
});

test("whoever reads the yes is told what the user left out, but not what is secret or what the model worked out", async () => {
  const allergies = ask("their allergies", { optional: "none" });
  const illness = ask("an illness they want to keep private", { optional: "none", secret: true });
  const urgent = infer("how urgent it sounds", { optional: "not clear" });
  const cook = act("cook", { needs: { allergies, illness, urgent }, confirm: "Shall I cook nut cake? Allergies: {allergies}. Urgent: {urgent}.", do: () => {} });
  const without = ["allergies", "illness", "urgent"].map((fact) => ({ fact, quote: "just cook" }));
  const stage = new Stage(agent({ role: "You are a test.", can: { cook } }), {
    read: () => "yes", script: [{ note: { want: "cook", without } }, ...Array.from({ length: 5 }, () => ({ say: "Good." }))],
  });
  await stage.begin();
  await stage.says("Just cook", 5000);
  await stage.says("yes", 5000);
  assert.deepEqual(stage.model.exchanges, [
    { question: "Shall I cook nut cake? Allergies: none. Urgent: not clear.", reply: "yes", without: ["their allergies"] },
  ]);
});
