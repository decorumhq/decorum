import assert from "node:assert/strict";
import { test } from "node:test";
import { diary, host } from "../examples/06-table/agent.ts";
import {
  act, agent, ask, atLeast, atMost, choices, type Condition, Conversation, either, type Fact, given, infer, know, lookup,
  no, number, type Output, pick, type Request, say, ScriptedModel, systemClock, Voice,
} from "../src/index.ts";
import { notesOf } from "../src/conversation.ts";
import { upTo } from "../src/text.ts";
import { Choices, valueOf } from "../src/define.ts";
import type { Line } from "../src/scripted.ts";
import { FakeClock, Stage } from "./stage.ts";

/* Things that go wrong around the engine: speech that breaks off, outputs and hooks that throw, two copies of this
package, and users who press a key before the question is over. */

const note = (fact: string, value: string, quote = value) => ({ fact, value, quote });
const quiet = (n: number): Line[] => Array.from({ length: n }, () => ({ say: "" }));

const payer = (confirm: string | false = "I will pay {amount}. Is that right?") => {
  const paid: string[] = [];
  const amount = ask("the amount");
  const pay = act("pay", { needs: { amount }, confirm, do: ({ amount }) => void paid.push(amount), done: "Paid {amount}." });
  return { paid, pay };
};
const asks: Line = { note: { want: "pay", facts: [note("amount", "$900", "900")] } };

/* The voice */

test("a text that the mouth didn't play to the end doesn't count as heard, even if nobody interrupted it", async () => {
  const { paid, pay } = payer();
  const results = know("the results", "LOCKED", { needs: { notice: say("This call is recorded.") } });
  const clock = new FakeClock();
  const spoken: string[] = [];
  const voice = new Voice({
    // Nothing of the notice and the question gets played.
    speak: async (text) => (spoken.push(text), /recorded|will pay/.test(text) ? "" : text),
  });
  const model = new ScriptedModel([asks, ...quiet(3), { note: { want: "results" } }, ...quiet(9)], { read: () => "yes" });
  const talk = voice.attach(new Conversation(agent({ role: "x", opening: "Hello.", can: { pay, results }, pace: { quiet: 0 } }), { model, output: voice, clock }));
  talk.begin();
  await clock.pass(10);
  talk.said("Pay the 900");
  await clock.pass(10);
  assert.equal(talk.state.question, null);
  talk.said("Yes");
  await clock.pass(10);
  talk.said("And my results?");
  await clock.pass(10);
  assert.deepEqual(paid, []);
  assert.equal(talk.known.some((k) => k.fact === "notice"), false);
  assert.doesNotMatch(JSON.stringify(model.requests), /LOCKED/);
  assert.ok(spoken.length < 20, "it isn't retried forever");
});

test("a text counts as heard to the end even if the mouth reports different whitespace", async () => {
  const clock = new FakeClock();
  const voice = new Voice({ speak: async (text) => text.trim() });
  const talk = voice.attach(new Conversation(agent({ role: "x", opening: "Hello.  How are you? " }), { model: new ScriptedModel([]), output: voice, clock }));
  talk.begin();
  await clock.pass(10);
  assert.deepEqual(talk.state.talk.map((t) => t.hearing), ["heard"]);
});

for (const [what, options, count] of [
  ["a question", { confirm: "I will pay {amount}. Right?" }, 3],
  ["a result", { confirm: false }, 4],
] as const) {
  test(`${what} that is never heard isn't repeated over and over`, async () => {
    const { pay } = payer(options.confirm);
    const clock = new FakeClock();
    const said: string[] = [];
    const talk: Conversation = new Conversation(agent({ role: "x", can: { pay } }), {
      model: new ScriptedModel([asks, ...quiet(30)]),
      clock,
      output: {
        say(id, text) {
          said.push(text);
          clock.at(clock.now() + 1, () => talk.cut(id, ""));
        },
        hush() {},
      },
    });
    talk.begin();
    talk.said("Pay the 900");
    await clock.pass(60_000);
    assert.ok(said.length <= count, `said ${said.length} times`);
    const before = said.length;
    talk.said("Hello?");
    await clock.pass(60_000);
    assert.ok(said.length > before, "it's tried again when the user speaks");
  });
}

test("if both the model and the output fail, the engine gives up instead of retrying forever", async () => {
  const attempt = async (output: (talk: () => Conversation, said: (text: string) => void, clock: FakeClock) => Output) => {
    const clock = new FakeClock(undefined, 3);
    const said: string[] = [];
    const talk: Conversation = new Conversation(
      agent({ role: "x", opening: "Hello.", always: { notice: say("This call is recorded.") } }),
      { model: new ScriptedModel([]), clock, output: output(() => talk, (text) => said.push(text), clock), onError: () => {} },
    );
    talk.begin();
    talk.said("Hello, are you there?");
    await clock.pass(600_000);
    return said.length;
  };
  const throws = await attempt((_, said) => ({ say: (_, text) => { said(text); throw new Error("the socket is closed"); }, hush() {} }));
  assert.ok(throws <= 10, `a screen that is gone: ${throws}`);
  const mouth = (speak: (text: string) => string) => (talk: () => Conversation, said: (text: string) => void, clock: FakeClock) => {
    const voice = new Voice({ speak: async (text) => { said(text); await clock.sleep(10); return speak(text); } });
    queueMicrotask(() => voice.attach(talk()));
    return voice;
  };
  const silent = await attempt(mouth(() => ""));
  assert.ok(silent <= 20, `a line that is dead: ${silent}`);
  const clips = await attempt(mouth((text) => (text.includes("recorded") ? text.slice(0, -4) : text)));
  assert.ok(clips <= 30, `a mouth that clips the notice: ${clips}`);
});

test("if a later part of a reply fails, the part that was heard stays in the conversation", async () => {
  const say = "Your balance is 12 dollars. Your card is blocked. Call the bank.";
  const next = { say: "Hm." };
  const clock = new FakeClock();
  let count = 0;
  const shown: string[] = [];
  const chat: Conversation = new Conversation(agent({ role: "x" }), {
    model: new ScriptedModel([{ say }, next]), clock, onError: () => {},
    output: { say(id, text) { if (++count === 2) throw new Error("hiccup"); shown.push(text); chat.heard(id); }, hush() {} },
  });
  chat.begin();
  chat.said("How is my account?");
  await clock.pass(100);
  // The text after the failed part isn't said, and the model continues from there.
  assert.deepEqual(shown, ["Your balance is 12 dollars. ", "Hm."]);
  assert.deepEqual(chat.state.talk.slice(-2).map((t) => [t.text, t.hearing]), [["Your balance is 12 dollars. ", "cut"], ["Hm.", "heard"]]);

  const played: string[] = [];
  const voice = new Voice({ speak: async (text) => { const heard = text.includes("?") || text.includes("Call") ? text : text.slice(0, 12); played.push(heard); await clock.sleep(50); return heard; } });
  const slow = { async *reply() { for (const text of say.split(/(?<=\. )/)) { yield { kind: "text" as const, text }; await clock.sleep(200); } }, read: async () => "other" as const };
  const call = voice.attach(new Conversation(agent({ role: "x" }), { model: slow, clock, output: voice, pace: { quiet: 0 } } as ConstructorParameters<typeof Conversation>[1]));
  call.begin();
  call.said("How is my account?");
  await clock.pass(1000);
  assert.deepEqual(call.state.talk.filter((t) => t.who === "agent").map((t) => t.text), played);
  assert.ok(played.length > 1);
});

test("a reply that breaks off is finished, even if its note hasn't arrived yet", async () => {
  // The line drops out during the reply, while the model is still writing the note.
  const clock = new FakeClock();
  const spoken: string[] = [];
  const voice = new Voice({ speak: async (text) => { const heard = spoken.length === 0 ? text.slice(0, 8) : text; spoken.push(heard); await clock.sleep(heard.length * 50); return heard; } });
  let calls = 0;
  const model = {
    async *reply() {
      if (++calls === 1) yield { kind: "text" as const, text: "We are open from nine to five." };
      else yield { kind: "text" as const, text: "From nine to five." };
      yield { kind: "spoken" as const };
      await clock.sleep(1000);
      yield { kind: "note" as const, input: {} };
    },
    read: async () => "other" as const,
  };
  const talk = voice.attach(new Conversation(agent({ role: "x" }), { model, output: voice, clock }));
  talk.begin();
  talk.said("When are you open?");
  await clock.pass(5000);
  assert.equal(spoken[0], "We are o");
  assert.equal(spoken.at(-1), "From nine to five.");
});

test("a failure that was queued after a reply that breaks off doesn't count as told", async () => {
  const clock = new FakeClock();
  const spoken: string[] = [];
  const voice = new Voice({
    speak: async (text) => {
      const heard = text.startsWith("It has") && spoken.length === 1 ? text.slice(0, 5) : text;
      await clock.sleep(heard.length * 50);
      spoken.push(heard);
      return heard;
    },
  });
  const seats = ask("how many seats", { as: number });
  const price = lookup("the price", { needs: { seats }, do: () => { throw new Error("planned"); } });
  const bad = "I could not find that out.";
  const model = new ScriptedModel([
    { say: "It is a soup. It has beans and some thyme.", note: { suppose: [{ fact: "price", given: [{ fact: "seats", value: "22", quote: "22" }] }] } },
    { say: bad },
    ({ prompt }) => {
      assert.ok(!prompt.messages.some((m) => m.text.includes(bad)));
      assert.match(prompt.situation, /price with 22: it could not be looked up/);
      return { say: `It has beans. ${bad}` };
    },
    { say: "" },
  ]);
  const talk = voice.attach(new Conversation(agent({ role: "x", can: { price }, pace: { quiet: 0 } }), { model, output: voice, clock, onError: () => {} }));
  talk.begin();
  talk.said("What is the dish? And what would it be for 22?");
  await clock.pass(8000);
  assert.deepEqual(spoken, ["It is a soup. ", "It ha", "It has beans. ", bad]);
});

/** A phone line. `drops` returns how many characters of a text get through, or `undefined` if all of them do. */
const line = (drops: (text: string) => number | undefined = () => undefined) => {
  const clock = new FakeClock();
  const spoken: string[] = [];
  const voice = new Voice({
    speak: (text, signal) => new Promise((done) => {
      const since = clock.now();
      const until = drops(text) ?? text.length;
      const stop = (length: number) => {
        cancel();
        if (length > 0) spoken.push(text.slice(0, length));
        done(text.slice(0, length));
      };
      const cancel = clock.at(since + until * 50, () => stop(until));
      signal.addEventListener("abort", () => stop(Math.floor((clock.now() - since) / 50)));
    }),
  });
  return { clock, spoken, voice };
};

/** Takes orders for seats. The question is asked as soon as there's nothing else to say. */
const seated = (extra: Parameters<typeof agent>[0]["can"] = {}) => {
  const seats = ask("how many seats", { as: number });
  const price = lookup("the price", { needs: { seats }, do: ({ seats }) => `${seats * 10} dollars` });
  const order = act("order", { needs: { seats, price }, confirm: "{seats} seats for {price}?", do: () => {} });
  return agent({ role: "x", can: { order, ...extra }, pace: { quiet: 0 }, fillers: ["One moment."] });
};
const two = { want: "order", facts: [{ fact: "seats", value: "2", quote: "2" }] };

test("an answer that was lost before its first word is given again, before the question is asked", async () => {
  let dropped = false;
  const { clock, spoken, voice } = line((text) => (text === "We have a garden." && !dropped ? ((dropped = true), 0) : undefined));
  const model = new ScriptedModel([{ say: "We have a garden.", note: two }, { say: "We have a garden." }, { say: "" }]);
  const talk = voice.attach(new Conversation(seated(), { model, output: voice, clock }));
  talk.begin();
  talk.said("2 seats please. Do you have a garden?");
  await clock.pass(6000);
  assert.deepEqual(spoken, ["We have a garden.", "2 seats for 20 dollars?"]);
});

test("queued words that were dropped while the model was still writing its note don't count as said", async () => {
  const { clock, spoken, voice } = line((text) => (text === "Let me see." ? 5 : undefined));
  let calls = 0;
  const told = "It would be 30 dollars.";
  const model = {
    async *reply({ prompt }: Request) {
      const call = ++calls;
      if (call === 1) yield { kind: "text" as const, text: "Let me see." };
      else if (prompt.situation.includes("price with 3: 30 dollars")) yield { kind: "text" as const, text: told };
      yield { kind: "spoken" as const };
      // The line breaks off while the second call is still writing its note.
      if (call === 2) await clock.sleep(1000);
      const what = { fact: "price", given: [{ fact: "seats", value: "3", quote: "3" }] };
      yield { kind: "note" as const, input: call === 1 ? { suppose: [what] } : {} };
    },
    read: async () => "other" as const,
  };
  const talk = voice.attach(new Conversation(seated(), { model, output: voice, clock }));
  talk.begin();
  talk.said("What would it be for 3?");
  await clock.pass(6000);
  assert.equal(spoken[0], "Let m");
  assert.equal(spoken.at(-1), told);
});

test("the user hears that an act is done even if the reply before that breaks off", async () => {
  let dropped = false;
  const { clock, spoken, voice } = line((text) => (text.startsWith("We have") && !dropped ? ((dropped = true), 20) : undefined));
  const seats = ask("how many seats", { as: number });
  const order = act("order", {
    needs: { seats }, confirm: "{seats} seats?", done: "That is done.", do: () => clock.sleep(800),
  });
  const garden = { say: "We have a garden with chairs." };
  const model = new ScriptedModel([
    { note: { want: "order", facts: [{ fact: "seats", value: "2", quote: "2" }] } }, { say: "" }, garden, garden, garden, { say: "" },
  ], { sleep: clock.sleep, read: () => "yes" });
  const talk = voice.attach(new Conversation(agent({ role: "x", can: { order }, pace: { quiet: 0 } }), { model, output: voice, clock }));
  talk.begin();
  talk.said("2 seats please");
  await clock.pass(2000);
  talk.said("Yes");
  await clock.pass(200);
  talk.said("Is there a garden?"); // The order is finished while the agent talks about the garden.
  await clock.pass(9000);
  assert.equal(spoken[1], "We have a garden wit");
  assert.deepEqual(spoken.slice(2).toSorted(), ["That is done.", garden.say]);
});

test("the user still gets the answer if they cough just before its first word", async () => {
  const { clock, spoken, voice } = line();
  const model = new ScriptedModel([{ say: "We have a garden.", note: two, after: 1600 }, { say: "We have a garden." }, { say: "" }], { sleep: clock.sleep });
  const talk = voice.attach(new Conversation(seated(), { model, output: voice, clock }));
  talk.begin();
  talk.said("2 seats please. Do you have a garden?");
  await clock.pass(1700); // The filler is playing, and the answer waits behind it.
  assert.deepEqual(talk.state.talk.slice(1, 3).map((t) => t.text), ["One moment.", "We have a garden."]);
  talk.speaking();
  await clock.pass(300);
  talk.said("");
  await clock.pass(6000);
  assert.deepEqual(spoken.slice(1), ["We have a garden.", "2 seats for 20 dollars?"]);
});

test("if the user didn't hear a result, the model sees it again, even if it was called in between", async () => {
  const { clock, spoken, voice } = line((text) => (text === "Let me see." ? 5 : undefined));
  const what = { suppose: [{ fact: "price", given: [{ fact: "seats", value: "3", quote: "3" }] }] };
  const shown: boolean[] = [];
  const next = (say: string, after = 0) => ({ prompt }: Request) => {
    shown.push(prompt.situation.includes("price with 3: 30 dollars"));
    return { say, after };
  };
  // The line breaks off just before the model tells the result, so it's called again, and has nothing to add.
  const model = new ScriptedModel(
    [{ say: "Let me see.", note: what }, next("It would be 30 dollars.", 500), next(""), next("It would be 30 dollars.")],
    { sleep: clock.sleep },
  );
  const talk = voice.attach(new Conversation(seated(), { model, output: voice, clock }));
  talk.begin();
  talk.said("What would it be for 3?");
  await clock.pass(900);
  talk.speaking();
  await clock.pass(300);
  talk.said("Sorry, go on");
  await clock.pass(4000);
  assert.deepEqual(shown, [true, true, true]);
  assert.deepEqual(spoken, ["Let m", "It would", "It would be 30 dollars."]);
});

test("after an output has failed, what it's still saying can be stopped, and only the heard part is recorded", async () => {
  const clock = new FakeClock();
  const played: string[] = [];
  let playing = "";
  let began = 0;
  let closed: number[] = [];
  let stop = (_: boolean) => {};
  const talk: Conversation = new Conversation(agent({ role: "x" }), {
    model: new ScriptedModel([{ say: "Let me have a look at that. We are open from nine to five." }, { say: "Hm." }]),
    clock,
    onError: () => {},
    output: {
      say(id, text) {
        if (playing !== "") throw new Error("the captions are full");
        playing = text;
        began = clock.now();
        const cancel = clock.at(began + text.length * 50, () => stop(false));
        stop = (early) => {
          cancel();
          const heard = early ? text.slice(0, Math.floor((clock.now() - began) / 50)) : text;
          played.push(heard);
          playing = "";
          if (early) talk.cut(id, heard);
          else talk.heard(id);
        };
      },
      close: (id) => void closed.push(id),
      hush: () => stop(true),
    },
  });
  talk.begin();
  talk.said("When are you open?");
  await clock.pass(500);
  talk.speaking();
  await clock.pass(100);
  assert.equal(playing, "", "it has stopped");
  assert.deepEqual(played, ["Let me hav"]);
  assert.deepEqual(talk.state.talk.filter((t) => t.who === "agent").map((t) => [t.text, t.hearing]), [["Let me hav", "cut"]]);
  assert.deepEqual(closed, [...new Set(closed)], "each is closed once");
  assert.equal(closed.length, 1);
});

test("`upTo` returns the part of a text that was really spoken", () => {
  assert.equal(upTo("Shall I pay $1250 to Anna?", "Shall I pay one thousand two hundred and fifty"), "Shall I pay");
  assert.equal(upTo("Shall  I\n pay 5?", " Shall I pay 5"), "Shall  I\n pay 5");
  assert.equal(upTo("Great 👍🏽 we are open.", "Great we are"), "Great 👍🏽 we are");
  assert.equal(upTo("Great 👍🏽", "Great"), "Great 👍🏽");
  assert.equal(upTo("Zoë is here", "Zoe\u0308 is"), "Zoë is");
  assert.equal(upTo("Yes.", "Yes. And more"), "Yes.");
  assert.equal(upTo("Yes.", ""), "");
});

test("a yes doesn't count if the mouth reports different words than the values in the question", async () => {
  const { paid, pay } = payer("Shall I pay {amount} to Anna Schmidt?");
  const clock = new FakeClock();
  const voice = new Voice({ speak: async (text) => { await clock.sleep(100); return text.replace("$900 to Anna Schmidt?", "nine hundred dollars and"); } });
  const talk = voice.attach(new Conversation(agent({ role: "x", can: { pay } }), { model: new ScriptedModel([asks, ...quiet(9)], { read: () => "yes" }), output: voice, clock }));
  talk.begin();
  talk.said("Pay the 900");
  await clock.pass(110);
  talk.said("yes yes");
  await clock.pass(2000);
  assert.deepEqual(paid, []);
});

test("the values in a question count as heard even if the mouth reports different whitespace", async () => {
  const { paid, pay } = payer("I will  pay\n  {amount} to the bank. Is that right?");
  const clock = new FakeClock();
  const voice = new Voice({
    speak: (text, signal) => new Promise((done) => {
      const began = clock.now();
      const stop = (length: number) => done(text.slice(0, length).replaceAll(/\s+/g, " ").trim());
      const cancel = clock.at(began + text.length * 50, () => stop(text.length));
      signal.addEventListener("abort", () => { cancel(); stop(Math.floor((clock.now() - began) / 50)); });
    }),
  });
  const talk = voice.attach(new Conversation(agent({ role: "x", can: { pay } }), { model: new ScriptedModel([asks, ...quiet(5)]), output: voice, clock }));
  talk.begin();
  talk.said("Pay the 900");
  await clock.pass(1800);
  talk.press(true);
  await clock.pass(100);
  assert.deepEqual(paid, ["$900"]);
});

test("a key press counts while the question is still being read out, if the values were already heard", async () => {
  const pressing = async (after: number) => {
    const { paid, pay } = payer();
    const stage = new Stage(agent({ role: "x", can: { pay } }), { speed: 50, lag: 100, script: [asks, ...quiet(5)] });
    await stage.begin();
    stage.talk.said("Pay the 900");
    await stage.pass(after);
    stage.talk.press(true);
    await stage.pass(200);
    return { paid, stage };
  };
  // "I will pay $900. Is that right?", at 50 milliseconds per character.
  const late = await pressing(900);
  assert.deepEqual(late.paid, ["$900"]);
  const early = await pressing(300);
  assert.deepEqual(early.paid, []);
  await early.stage.pass(3000);
  assert.equal(early.stage.heard.filter((h) => h.text.startsWith("I will pay")).length, 2, "it is asked again");
  early.stage.talk.press(true);
  await early.stage.pass(100);
  assert.deepEqual(early.paid, ["$900"]);
});

test("if the user says something right after an early key press, their words count and the key doesn't", async () => {
  const { paid, pay } = payer();
  const stage = new Stage(agent({ role: "x", can: { pay } }), { speed: 50, lag: 300, read: () => "no", script: [asks, { say: "All right." }, ...quiet(5)] });
  await stage.begin();
  stage.talk.said("Pay the 900");
  await stage.pass(900);
  stage.talk.press(true);
  stage.talk.said("No, wait");
  await stage.pass(1000);
  assert.deepEqual(paid, []);
});

test("a key press is ignored if no question is open", async () => {
  const stage = await new Stage(agent({ role: "x", opening: "Hello." })).begin();
  const { length } = stage.talk.log;
  assert.equal(stage.talk.asking, null);
  stage.talk.press(true);
  assert.equal(stage.talk.log.length, length);
});

/* Code that throws */

test("the conversation continues if an output or a hook throws", async () => {
  const { paid, pay } = payer(false);
  const clock = new FakeClock();
  const errors: string[] = [];
  let broken = true;
  const talk: Conversation = new Conversation(agent({ role: "x", opening: "Hello.", can: { pay } }), {
    // The first line is for the greeting, which couldn't be shown.
    model: new ScriptedModel([{ say: "Hello?" }, { say: "Sure.", ...asks }, ...quiet(9)]),
    clock,
    output: {
      say(id) {
        if (broken) throw new Error("the socket is closed");
        talk.heard(id);
      },
      hush() {},
    },
    onStep() {
      throw new Error("the log is full");
    },
    onError(error, where) {
      errors.push(where);
      throw error;
    },
  });
  const shown: unknown[] = [];
  const { error } = console;
  console.error = (...all: unknown[]) => void shown.push(all);
  try {
    talk.begin();
    talk.said("Pay the 900");
    await clock.pass(1000);
    broken = false;
    talk.said("Hello?");
    await clock.pass(1000);
  } finally {
    console.error = error;
  }
  assert.deepEqual(paid, ["$900"]);
  assert.deepEqual([...new Set(errors)].toSorted(), ["reporting a step", "using the output"]);
  assert.ok(shown.length > 0);
});

test("running lookups are aborted when the conversation ends", async () => {
  let stopped = false;
  const slow = lookup("something slow", {
    do: (_, { signal }) => new Promise<number>((_, fail) => signal.addEventListener("abort", () => { stopped = true; fail(signal.reason as Error); })),
  });
  const stage = new Stage(agent({ role: "x", can: { slow } }), { script: [{ say: "Bye!", note: { want: "slow", bye: "bye" } }, { say: "I could not find that out. Bye!" }] });
  await stage.begin();
  await stage.says("Is it there? Never mind, bye");
  await stage.pass(60_000);
  assert.equal(stage.state.over, true);
  assert.equal(stopped, true);
  assert.deepEqual(stage.errors, [], "an aborted lookup isn't an error");
});

test("a ScriptedModel without `read` reports an error when it has to read a reply", async () => {
  const { pay } = payer();
  const stage = new Stage(agent({ role: "x", can: { pay } }), { script: [asks, ...quiet(3)] });
  await stage.begin();
  await stage.says("Pay the 900");
  await stage.says("Yes");
  assert.match(String(stage.errors[0]), /needs a `read`/);
});

/* Time and values */

test("a timer in the distant future doesn't fire right away, and the clock never runs backwards", async () => {
  let rang = false;
  const cancel = systemClock.at(systemClock.now() + 2 ** 33, () => (rang = true));
  const real = Date.now;
  const before = systemClock.now();
  try {
    Date.now = () => real() - 3_600_000;
    assert.ok(systemClock.now() >= before);
  } finally {
    Date.now = real;
  }
  await new Promise((done) => setTimeout(done, 20));
  cancel();
  assert.equal(rang, false);
});

test("numbers are compared to four decimals, and NaN and Infinity are rejected", async () => {
  const opens = async (value: number, test: (f: Fact<number>) => Condition<number>) => {
    const share = given<number>("the share");
    const goal = lookup("x", { needs: { share: test(share) }, do: () => 1 });
    const stage = await new Stage(agent({ role: "x", always: { goal } }), { given: { share: value }, script: quiet(5) }).begin();
    return stage.talk.known.some((k) => k.fact === "goal");
  };
  assert.equal(await opens(100 / 3, (f) => atMost(f, 50)), true);
  assert.equal(await opens(100 / 3, (f) => atLeast(f, 50)), false);
  assert.equal(await opens(1e300, (f) => atLeast(f, 50)), false, "too large to be compared");
  assert.throws(() => valueOf(NaN), /NaN can't be used/);
  assert.throws(() => valueOf(Infinity), /Infinity can't be used/);
  assert.equal(number.read("9".repeat(400)), undefined);
  assert.throws(() => atMost(given<number>("x"), 0.00001), /at most four decimals/);
});

test("the text of a choice is put on one line, and two choices with the same text are an error", async () => {
  const visits = lookup("visits", { do: () => choices(["a", "b"], (v) => `Visit  ${v}\n at noon `) });
  const visit = pick("the visit", { visits });
  const got: string[] = [];
  const open = lookup("the visit's details", { needs: { visit }, do: ({ visit }) => (got.push(visit), 1) });
  const stage = new Stage(agent({ role: "x", can: { open } }), {
    script: [{ note: { want: "open" } }, { say: "Which one?" }, { note: { facts: [note("visit", "Visit b\nat  noon", "b")] } }, ...quiet(3)],
  });
  await stage.begin();
  await stage.says("My visit");
  await stage.says("b");
  assert.deepEqual(got, ["b"]);
  assert.throws(() => valueOf(choices([1, 2], () => "Checking")), /two choices have the same text, "Checking"/);
});

test("values from another copy of this package work", async () => {
  const other: typeof import("../src/define.ts") = await import(`../src/define.ts?${"copy"}`);
  assert.notEqual(other.Choices, Choices);
  assert.deepEqual(valueOf(other.choices([1], String)).items.map((i) => i.text), ["1"]);
  const goal = lookup("x", { do: () => other.no("there is none") });
  const stage = await new Stage(agent({ role: "x", always: { goal } }), { script: quiet(3) }).begin();
  assert.deepEqual(stage.state.failures.map((f) => f.reason), ["there is none"]);
  assert.deepEqual(stage.errors, []);
});

/* What the engine works towards next */

test("in an `either`, an open alternative is preferred to one that the user's answer has ruled out", async () => {
  const age = ask("their age", { as: number });
  const guardian = ask("the name of a parent");
  const join = act("join", {
    needs: { allowed: either({ age: atLeast(age, 18) }, { guardian }) },
    confirm: false,
    do: () => {},
  });
  const stage = new Stage(agent({ role: "x", can: { join } }), {
    script: [{ note: { want: "join", facts: [note("age", "16")] } }, ({ prompt }) => ({ say: /You still need guardian/.test(prompt.situation) ? "Who is your parent?" : "Are you sure?" })],
  });
  await stage.begin();
  await stage.says("I want to join, I'm 16");
  assert.equal(stage.reply, "Who is your parent?");
});

test("in an `either`, the engine only asks for the facts of one alternative", async () => {
  const seats = ask("how many seats", { as: number });
  const code = ask("the voucher code");
  const email = ask("the manager's email");
  const order = act("order", {
    needs: { allowed: either({ seats: atMost(seats, 10), code }, { email }) },
    confirm: false,
    do: () => {},
  });
  const stage = new Stage(agent({ role: "x", can: { order } }), {
    script: [{ note: { want: "order", facts: [note("seats", "50")] } }, { say: "Who is your manager?" }],
  });
  await stage.begin();
  await stage.says("50 seats please");
  const { situation } = stage.model.requests.at(-1)!.prompt;
  assert.match(situation, /You still need email/);
  assert.doesNotMatch(situation, /You still need (code|seats)/);
});

test("the model is told that only the app can supply a `given`, and is called again when the value arrives", async () => {
  const signedIn = given<string>("that they have signed in on the website", { secret: true });
  const balance = lookup("the balance", { needs: { signedIn }, do: () => "12 dollars" });
  const a = agent({ role: "x", can: { balance } });
  const stage = new Stage(a, {
    script: [
      { note: { want: "balance" } },
      ({ prompt }) => {
        assert.match(prompt.situation, /the application supplies it/);
        return { say: "Please sign in first.", note: { asked: ["signedIn"] } };
      },
      ({ prompt }) => ({ say: /12 dollars/.test(prompt.situation) ? "It's 12 dollars." : "Hm." }),
    ],
  });
  await stage.begin();
  await stage.says("What's my balance?");
  assert.equal(stage.reply, "Please sign in first.");
  stage.talk.tell("signedIn", "c1");
  await stage.pass(100);
  assert.match(stage.reply, /It's 12 dollars/);
});

test("an answer that was for an earlier problem has to be given again", async () => {
  const problem = ask("the problem");
  const solution = ask("their solution", { needs: { problem } });
  const checked: string[] = [];
  const check = lookup("whether it is right", { needs: { problem, solution }, do: (v) => (checked.push(`${v.problem}: ${v.solution}`), 1) });
  const stage = new Stage(agent({ role: "x", can: { check } }), {
    script: [
      { note: { want: "check", facts: [note("problem", "2 + 2"), note("solution", "4")] } },
      { say: "Right!" },
      // The model mistakenly notes the old answer for the new problem.
      { note: { want: "check", facts: [note("problem", "3 + 3"), note("solution", "4")] } },
      { say: "What do you get?", note: { asked: ["solution"] } },
      { note: { facts: [note("solution", "6")] } },
      ...quiet(3),
    ],
  });
  await stage.begin();
  await stage.says("2 + 2 is 4");
  await stage.says("Now 3 + 3");
  assert.deepEqual(checked, ["2 + 2: 4"]);
  await stage.says("6");
  assert.deepEqual(checked, ["2 + 2: 4", "3 + 3: 6"]);
});

test("unknown names in a note are reported to the model", () => {
  const a = agent({ role: "x", can: { goal: lookup("x", { needs: { topic: infer("the topic") }, do: () => 1 }) } });
  assert.deepEqual(notesOf(a, { facts: [note("topci", "tax")] }).faults, ['There is nothing called "topci" to note.']);
});

test("a yes that was typed before the question was on the screen doesn't count", async () => {
  diary.bookings.length = 0;
  const said: number[] = [];
  const output: Output = { say: (id) => (said.push(id), talk.heard(id)), hush() {} };
  const facts = [note("guests", "4", "four"), note("day", "2026-12-25", "Friday")];
  const clock = new FakeClock();
  const talk: Conversation = new Conversation(host, {
    clock,
    output,
    model: new ScriptedModel(
      [{ note: { want: "book", facts } }, { say: "6 PM or 8:30?", note: { asked: ["time"] } }, { say: "I'm an AI.", note: { facts: [note("time", "6 PM", "6")] } }, ...quiet(5)],
      { read: () => "yes" },
    ),
  });
  talk.begin();
  talk.said("Four on Friday");
  await clock.pass(100);
  const seen = said.at(-1)!;
  talk.said("6, and are you real?");
  await clock.pass(100);
  assert.equal(talk.asking, said.at(-1));
  talk.said("Yes", seen);
  await clock.pass(100);
  assert.equal(diary.bookings.length, 0);
  talk.said("Yes", said.at(-1)!);
  await clock.pass(100);
  assert.equal(diary.bookings.length, 1);
});

/* Types: these lines are checked by the compiler. */

const when = given<Date>("when it began");
lookup("x", { needs: { when }, do: ({ when }) => when.toUpperCase() }); // A `Date` arrives as a string, because values are stored as JSON.
lookup("y", { do: () => no("there is none") });

test("an answer that breaks off is given again, even if the model was called for a new value while it was playing", async () => {
  const told = "It would be 30 dollars.";
  for (const cough of [false, true]) {
    let drops = !cough;
    const { clock, spoken, voice } = line((text) => (text === told && drops ? ((drops = false), 10) : undefined));
    const queue = given<number>("how many are waiting before them");
    const name = ask("their name");
    const enter = act("let them in", { needs: { queue: atMost(queue, 0), name }, confirm: "Shall I let you in, {name}?", do: () => {} });
    let calls = 0;
    const suppose = [{ fact: "price", given: [{ fact: "seats", value: "3", quote: "3" }] }];
    const model = {
      async *reply({ prompt: { messages, situation } }: Request) {
        const first = ++calls === 1;
        await clock.sleep(700);
        // The model only says what the user hasn't heard yet, according to the prompt.
        const open = situation.includes("price with 3: 30 dollars") && !messages.some((m) => m.text.includes(told.slice(0, -1)));
        if (open) yield { kind: "text" as const, text: told };
        yield { kind: "spoken" as const };
        yield { kind: "note" as const, input: { asked: ["name"], ...(first && { want: "enter", suppose }) } };
      },
      read: async () => "other" as const,
    };
    const talk = voice.attach(new Conversation(seated({ enter }), { model, output: voice, clock, given: { queue: 1 } }));
    talk.begin();
    talk.said("Let me in. And what would it be for 3?");
    await clock.pass(1500);
    assert.equal(calls, 2);
    talk.tell("queue", 0); // This calls the model while the answer is playing.
    await clock.pass(200);
    assert.equal(calls, 3);
    if (cough) {
      talk.speaking();
      await clock.pass(200);
      talk.said("");
    }
    await clock.pass(10_000);
    const [first = "", ...rest] = spoken.filter((text) => text !== "One moment.");
    assert.ok(told.startsWith(first) && first !== told, first);
    assert.deepEqual(rest, [told]);
  }
});

test("a reply that breaks off is finished before the question that was queued after it", async () => {
  const clock = new FakeClock();
  const spoken: string[] = [];
  const time = ask("the time");
  const book = act("book", { needs: { time }, confirm: "A table at {time}. Shall I book it?", do: () => {} });
  const voice = new Voice({ speak: async (text) => {
    const heard = text.includes("costs") && !spoken.some((s) => s.startsWith("It costs")) ? text.slice(0, 20) : text;
    spoken.push(heard.trim());
    await clock.sleep(heard.length * 50);
    return heard;
  } });
  let calls = 0;
  const model = {
    async *reply({ prompt }: Request) {
      await clock.sleep(300);
      if (++calls === 1) {
        yield { kind: "text" as const, text: "Parking is behind the house. It costs twelve dollars an hour. " };
        yield { kind: "spoken" as const };
        await clock.sleep(300);
        yield { kind: "note" as const, input: { want: "book", facts: [{ fact: "time", value: "6 PM", quote: "six" }] } };
      } else if (/interrupted/.test(prompt.messages.at(-1)?.text ?? "")) yield { kind: "text" as const, text: "It costs twelve dollars an hour." };
    },
    read: async () => "other" as const,
  };
  const talk = voice.attach(new Conversation(agent({ role: "x", can: { book }, pace: { quiet: 0 } }), { model, output: voice, clock }));
  talk.begin();
  talk.said("A table at six. And what is parking?");
  await clock.pass(60_000);
  assert.deepEqual(spoken, ["Parking is behind the house.", "It costs twelve doll", "It costs twelve dollars an hour.", "A table at 6 PM. Shall I book it?"]);
});

test("the mouth can leave out silent characters, like flags, keycaps, skin tones and invisible ones", async () => {
  for (const [text, heard] of [
    ["Benvenuti! 🇮🇹", "Benvenuti!"],
    ["Press 1️⃣ now.", "Press 1 now."],
    ["Hi 👍🏽!", "Hi!"],
    ["We\u200B are open.", "We are open."],
    ["Dampf\u00ADschiff.", "Dampfschiff."],
    ["Tea ☕️ or 🏴󠁧󠁢󠁥󠁮󠁧󠁿.", "Tea or."],
    ["I ♥ it.", "I it."],
    ["क्षेत्र में स्थित है।", "क्षेत्रमेंस्थितहै।"],
    ["عندنا طاولة.", "عندناطاولة."],
  ] as const) assert.equal(upTo(text, heard), text);
  // The digit in a keycap emoji is spoken, so it can't be left out.
  assert.equal(upTo("Step 1️⃣ is done.", "Step is done."), "Step");
  assert.equal(upTo("The code is 1️⃣2️⃣.", "The code is 1."), "The code is 1️⃣");
});

test("only the heard part of a reply is recorded, even if a filler was said in the middle of it", async () => {
  // The reply stalls, "One moment." is said, the reply continues, and then the user interrupts.
  const clock = new FakeClock();
  const voice = new Voice({ speak: (text, signal) => new Promise((done) => {
    const began = clock.now();
    const cancel = clock.at(began + text.length * 50, () => done(text));
    signal.addEventListener("abort", () => { cancel(); done(text.slice(0, Math.floor((clock.now() - began) / 50))); });
  }) });
  const prompts: Request["prompt"][] = [];
  const model = {
    async *reply({ prompt }: Request) {
      prompts.push(prompt);
      if (prompts.length > 1) return;
      yield { kind: "text" as const, text: "Let me explain. " };
      yield { kind: "text" as const, text: "First" };
      await clock.sleep(7000);
      yield { kind: "text" as const, text: " of all, there is a fee of forty dollars for that. Second, it takes a week. " };
      yield { kind: "spoken" as const };
    },
    read: async () => "other" as const,
  };
  const talk = voice.attach(new Conversation(agent({ role: "x" }), { model, output: voice, clock }));
  talk.begin();
  talk.said("How does it work?");
  await clock.pass(8300);
  talk.speaking();
  await clock.pass(200);
  talk.said("Sorry?");
  await clock.pass(100);
  const said = prompts.at(-1)!.messages.map((m) => m.text).join("\n");
  assert.match(said, /One moment\./);
  assert.match(said, /Let me explain\. .*interrupted/s);
  assert.doesNotMatch(said, /forty|week/);
});
