import assert from "node:assert/strict";
import { test } from "node:test";
import { act, type Agent, agent, ask, choices, given, is, lookup, no, number, pick, watch } from "../src/index.ts";
import type { Line } from "../src/scripted.ts";
import { Stage, type StageOptions } from "./stage.ts";

/* The user always gets a reply, but isn't told or asked the same thing twice. */

const fallback = "Sorry, I missed that. Could you say it again?";
const fact = (name: string, value: string, quote = value) => ({ fact: name, value, quote });
const play = async (can: Parameters<typeof agent>[0]["can"] & {}, script: Line[], more: StageOptions = {}) =>
  new Stage(agent({ role: "x", can }), { read: ({ reply }) => (/^yes/i.test(reply) ? "yes" : "other"), script, ...more }).begin();
const situation = (stage: Stage): string => stage.model.requests.at(-1)!.prompt.situation;

const name = ask("their name");
const phone = ask("their phone number");
const join = act("sign up", { needs: { name, phone }, confirm: "{name}, {phone}?", do: () => {} });

test("if the model only returns a note, it's called again and told that the user hasn't had an answer yet", async () => {
  const stage = await play({ join }, [{ note: { want: "join", facts: [fact("name", "Sam")] } }, { say: "And your phone number?", note: { asked: ["phone"] } }]);
  await stage.says("I am Sam, sign me up", 100);
  assert.equal(stage.reply, "And your phone number?");
  assert.match(situation(stage), /They have had no answer yet to what they said last\. Give them one now, in words\./);
});

test("if the second call has no text either, the fallback is said", async () => {
  for (const line of [{}, { say: "" }, { note: { asked: ["phone"] } }]) {
    const stage = await play({ join }, [{ note: { want: "join", facts: [fact("name", "Sam")] } }, line]);
    await stage.says("I am Sam, sign me up", 100);
    assert.equal(stage.reply, fallback);
    assert.equal(stage.model.requests.length, 2);
  }
});

test("nothing is said if the user asks for a moment", async () => {
  const stage = await play({ join }, [{ note: { want: "join", wait: true } }]);
  await stage.says("Sign me up. Oh, one moment", 5000);
  assert.equal(stage.reply, "");
  assert.equal(stage.model.requests.length, 1);
});

test("the conversation doesn't end without a goodbye", async () => {
  const stage = await play({ join }, [{ note: { bye: "bye" } }, { say: "Goodbye!" }]);
  await stage.says("No, that is all, bye", 100);
  assert.equal(stage.transcript, "them: No, that is all, bye\ndecorum: Goodbye!\n-: [the end]");
  // If the model doesn't say goodbye, the fallback is said, and the conversation stays open.
  const mute = await play({ join }, [{ note: { bye: "bye" } }, {}]);
  await mute.says("No, that is all, bye", 100);
  assert.equal(mute.transcript, `them: No, that is all, bye\ndecorum: ${fallback}`);
});

test("while a lookup is running, a filler is enough", async () => {
  const price = lookup("the price", { do: async () => (await stage.clock.sleep(5000), "$5") });
  const stage: Stage = await play({ price }, [{ note: { want: "price" } }, { say: "It is $5." }]);
  await stage.says("What does it cost?", 4000);
  assert.notEqual(stage.reply, "");
  assert.equal(stage.model.requests.length, 1);
  await stage.pass(2000);
  assert.match(stage.reply, /It is \$5\.$/);
});

test("the user is told the result of a request, whether it worked or not", async () => {
  const works = act("open the door", { confirm: false, do: () => {} });
  const transfer = act("connect them", { confirm: false, away: true, wait: "Connecting you now.", do: () => no("nobody answers") });
  const price = lookup("the price", { do: () => no("it is not for sale") });
  for (const [can, before] of [[{ works }, ""], [{ transfer }, "Connecting you now. "], [{ price }, ""]] as const) {
    const stage = await play(can, [{ say: "Sure.", note: { want: Object.keys(can) } }, {}, {}]);
    await stage.says("Please", 1000);
    assert.equal(stage.reply, `Sure. ${before}${fallback}`);
    assert.match(situation(stage), /They are waiting to hear what came of it, so tell them\./);
  }
});

test("the conversation doesn't end before the user knows that an act took too long", async () => {
  const order = act("order it", { confirm: false, limit: 5000, do: () => new Promise<void>(() => {}) });
  const stage = await play({ order }, [{ say: "Sure, goodbye!", note: { want: "order", bye: "bye" } }, {}, {}]);
  await stage.says("Order it. That is all, bye!", 6000);
  assert.equal(stage.reply, `Sure, goodbye! ${fallback}`);
  assert.equal(stage.state.over, false);
});

/* The most common mistake of real models was to repeat a question as soon as a lookup had finished. */

test("a secret lookup doesn't trigger another reply while the model's question is open", async () => {
  const customer = lookup("the customer", { needs: { phone }, secret: true, do: async () => (await stage.clock.sleep(1000), 1) });
  const order = act("order", { needs: { customer, name }, confirm: "For {name}?", do: () => {} });
  const stage: Stage = await play({ order }, [
    { say: "Thanks. And your name?", note: { want: "order", facts: [fact("phone", "555")], asked: ["name"] } },
    { note: { facts: [fact("name", "Sam")] } },
  ]);
  await stage.says("I want to order, my number is 555", 5000);
  assert.equal(stage.reply, "Thanks. And your name?");
  assert.equal(stage.model.requests.length, 1);
  await stage.says("Sam", 100);
  assert.equal(stage.reply, "For Sam?");
});

test("without an open question, the model is called again after a secret lookup", async () => {
  const customer = lookup("the customer", { needs: { phone }, secret: true, do: async () => (await stage.clock.sleep(1000), 1) });
  const order = act("order", { needs: { customer, name }, confirm: "For {name}?", do: () => {} });
  const stage: Stage = await play({ order }, [
    { say: "Thanks, one moment.", note: { want: "order", facts: [fact("phone", "555")] } }, { say: "What is your name?", note: { asked: ["name"] } },
  ]);
  await stage.says("I want to order, my number is 555", 5000);
  assert.equal(stage.reply, "Thanks, one moment. What is your name?");
});

test("the prompt says what is new, and what the model has already asked for", async () => {
  const slots = lookup("free slots", { do: async () => (await stage.clock.sleep(1000), choices(["9 AM", "2 PM"], (t) => t)) });
  const slot = pick("the slot", { slots });
  const book = act("book", { needs: { slot, name }, confirm: "{slot} for {name}?", do: () => {} });
  const stage: Stage = await play({ book }, [
    { say: "Let me see. What is your name?", note: { want: "book", asked: ["name"] } },
    { say: "I have 9 AM and 2 PM.", note: { asked: ["name", "slot"] } },
  ]);
  await stage.says("I need an appointment", 5000);
  assert.equal(stage.model.requests.length, 2);
  assert.match(situation(stage), /New since then: slots\. Tell them only what they have not heard yet/);
  assert.match(situation(stage), /You have already asked them for name\. Do not ask again/);
});

test("a `given` value that arrives in the meantime is listed as new as well", async () => {
  const seat = given<string>("the seat that they tap on the screen");
  const book = act("book", { needs: { seat, name }, confirm: "{seat} for {name}?", do: () => {} });
  const stage = await play({ book }, [{ say: "Sure. Please tap on a seat.", note: { want: "book" } }, { say: "Your name?", note: { asked: ["name"] } }]);
  await stage.says("I want to book", 100);
  stage.talk.tell("seat", "12A");
  await stage.pass(100);
  assert.match(situation(stage), /New since then: seat\./);
});

test("a fact that the model has already asked for isn't listed as still needed", async () => {
  const price = lookup("the price", { do: async () => (await stage.clock.sleep(1000), "$5") });
  const buy = act("buy it", { needs: { price, name }, confirm: "{price}, {name}?", do: () => {} });
  const stage: Stage = await play({ buy }, [{ say: "Let me see. What is your name?", note: { want: "buy", asked: ["name"] } }, { say: "It is $5." }]);
  await stage.says("I would like to buy it", 5000);
  assert.equal(stage.reply, "Let me see. What is your name? It is $5.");
  assert.match(situation(stage), /You have asked them for name \(their name\), and they have not answered yet\./);
  assert.doesNotMatch(situation(stage), /You still need|Ask for what is still missing/);
});

test("a question that the user hasn't heard doesn't count as asked", async () => {
  const guests = ask("how many people", { as: number });
  const table = act("book a table", { needs: { guests, name }, confirm: "{guests} for {name}?", do: () => {} });
  const stage = await play({ table }, [
    { say: "For 15. And your name?", note: { want: "table", facts: [fact("guests", "15")], asked: ["name"] } },
    { say: "Fifty, is that right?", note: { asked: ["guests"] } }, {}, {},
  ], { speed: 50 });
  await stage.says("A table for 15", 3000);
  await stage.says("For fifty. Sam", 10);
  stage.talk.speaking(); // A noise interrupts the reply before its first sound.
  stage.talk.said("");
  await stage.pass(3000);
  assert.match(stage.reply, /Could you say it again\?$/);
});

test("the model is called again after a noise, even if there were other noises before a `given` value arrived", async () => {
  const signed = given<boolean>("whether they have signed the form on their screen");
  const rent = act("rent a bike", { needs: { signed, name }, confirm: "For {name}?", do: () => {} });
  const form = { say: "Please sign the form on your screen.", note: { want: "rent", asked: ["signed"] } };
  const stage = await play({ rent }, [form, form, form, { say: "Thank you. And your name, please?", note: { asked: ["name"] } }, { say: "And your name, please?", note: { asked: ["name"] } }], { speed: 50 });
  const noise = async () => {
    stage.talk.speaking();
    await stage.pass(200);
    stage.talk.said("");
  };
  await stage.says("I would like a bike", 700);
  for (const wait of [700, 5000]) {
    await noise();
    await stage.pass(wait);
  }
  stage.talk.tell("signed", true);
  await stage.pass(600);
  await noise();
  await stage.pass(3000);
  assert.match(stage.reply, /And your name, please\?$/);
  assert.equal(stage.model.requests.length, 5);
});

test("a refused note doesn't cost another call if the same reply asks for that fact", async () => {
  const classes = lookup("the classes", { do: () => choices(["Slow Flow", "Yin"], (c) => c) });
  const book = act("book a class", { needs: { chosen: pick("the class", { classes }), name }, confirm: "{chosen} for {name}?", do: () => {} });
  for (const [asked, requests] of [[["chosen"], 3], [["name"], 4]] as const) {
    const stage = await play({ book }, [
      { say: "Sure.", note: { want: "book" } }, { say: "We have Slow Flow and Yin. Which one?", note: { asked: ["chosen"] } },
      { say: "There is no Power Yoga, only Slow Flow and Yin.", note: { facts: [fact("chosen", "Power Yoga")], asked } },
      { say: "Sorry, no Power Yoga.", note: { asked: ["chosen"] } },
    ]);
    await stage.says("I would like to come to a class", 100);
    await stage.says("Power Yoga", 100);
    assert.equal(stage.model.requests.length, requests);
    if (requests === 4) assert.match(situation(stage), /Power Yoga is not how a choice for chosen is written\. .* tell them that there is no such choice, and which there are\./);
  }
});

/* The model asks for the name, and notes a phone number with a quote that the user didn't say. */
const misheard = { say: "Sure. And your name?", note: { want: "join", facts: [fact("phone", "555", "five five five")], asked: ["name"] } };

test("the user doesn't hear the question again if the model has to correct its note", async () => {
  const stage = await play({ join }, [misheard, { say: "Sure. And your name?", note: { facts: [fact("phone", "555")], asked: ["name"] } }, { note: { facts: [fact("name", "Sam")] } }]);
  await stage.says("Sign me up, my number is 555", 100);
  assert.equal(stage.reply, "Sure. And your name?");
  assert.match(stage.model.requests[1]!.prompt.situation, /This turn is only for your note: .*They do not hear what you say now[^]*They did not say "five five five" for phone\./);
  assert.doesNotMatch(stage.model.requests[1]!.prompt.situation, /Ask for what is still missing|They have not said anything/);
  // The corrected note counts, and so does the question from before.
  await stage.says("Sam", 100);
  assert.equal(stage.reply, "Sam, 555?");
  assert.equal(stage.model.requests.length, 3);
});

test("the same applies while the user is still being told about a failure", async () => {
  const booking = lookup("their booking", { needs: { phone }, do: () => no("there is none under that number") });
  const cancel = act("cancel a booking", { needs: { booking }, confirm: "Cancel it?", do: () => {} });
  const wish = ask("what the office is to do");
  const pass = act("pass a wish to the office", { needs: { wish, name }, confirm: false, do: () => {} });
  const stage = await play({ cancel, pass }, [
    { say: "One moment.", note: { want: "cancel", facts: [fact("phone", "555")] } },
    { say: "There is no booking under that number. I can pass it to the office. What is your name?", note: { want: "pass", facts: [fact("wish", "Cancel it", "cancel everything")], asked: ["name"] } },
    { say: "Yes, please pass it on.", note: { facts: [fact("wish", "Cancel it", "cancel my booking")], asked: ["name"] } },
  ], { speed: 40 });
  await stage.says("Please cancel my booking, the number is 555", 12_000);
  assert.equal(stage.model.requests.length, 3);
  assert.match(stage.model.requests[2]!.prompt.situation, /This turn is only for your note/);
  assert.doesNotMatch(stage.transcript, /Yes, please/);
});

test("if the correction also contains the answer to the question, the conversation continues with the next step", async () => {
  const stage = await play({ join }, [misheard, { say: "Oh, Sam.", note: { facts: [fact("phone", "555"), fact("name", "Sam")] } }]);
  await stage.says("Sam here, sign me up, my number is 555", 100);
  assert.equal(stage.reply, "Sure. And your name? Sam, 555?");
});

test("if the correction fails, nothing is said about it, and the user's answer is handled as usual", async () => {
  for (const line of [{ fail: true }, { decline: true }, { after: 60_000 }, {}] satisfies Line[]) {
    const stage = await play({ join }, [misheard, line, { say: "Thanks, Sam. What was your number?", note: { facts: [fact("name", "Sam")], asked: ["phone"] } }]);
    await stage.says("Sign me up, my number is 555", 2000);
    assert.equal(stage.reply, "Sure. And your name?");
    await stage.says("Sam", 100);
    assert.equal(stage.reply, "Thanks, Sam. What was your number?");
    assert.equal(stage.model.requests.length, 3);
  }
});

test("if the model hasn't asked a question, the text that comes with the correction is said", async () => {
  const stage = await play({ join }, [{ ...misheard, say: "Sure.", note: { ...misheard.note, asked: [] } }, { say: "Your name, please?", note: { asked: ["name"] } }]);
  await stage.says("Sign me up, my number is 555", 100);
  assert.equal(stage.reply, "Sure. Your name, please?");
});

test("`given` values that keep changing don't cause another reply", async () => {
  const seats = given<number>("how many seats are free");
  const room = lookup("whether there is room", { needs: { seats }, do: ({ seats }) => seats });
  const book = act("book", { needs: { room, name }, confirm: "For {name}?", do: () => {} });
  const stage = await play({ book }, [{ say: "Sure. What is your name?", note: { want: "book", asked: ["name"] } }, ...Array.from({ length: 9 }, () => ({}))], { given: { seats: 9 } });
  await stage.says("I want to book", 100);
  for (const seats of [8, 7, 6]) {
    stage.talk.tell("seats", seats);
    await stage.pass(100);
  }
  assert.equal(stage.reply, "Sure. What is your name?");
});

test("an interrupted question doesn't count as asked, no matter when its note arrives", async () => {
  for (const [noted, noise] of [[0, "cut"], [1500, "cut"], [0, "cough"]] as const) {
    const stage = await play({ join }, [], { speed: 50 });
    const situations: string[] = [];
    stage.model.reply = async function* ({ prompt }) {
      if (situations.push(prompt.situation) > 1) return;
      yield { kind: "text", text: "Sure. What is your name?" };
      yield { kind: "spoken" };
      await stage.clock.sleep(noted);
      yield { kind: "note", input: { want: "join", asked: ["name"] } };
    };
    await stage.says("Sign me up", 500);
    if (noise === "cut") stage.talk.cut(stage.state.talk.at(-1)!.id, "Sure. What");
    else stage.talk.speaking();
    await stage.pass(100);
    if (noise === "cough") stage.talk.said("");
    await stage.pass(4000);
    assert.match(situations[1]!, /You still need name \(their name\)\./, `${noted} ${noise}`);
    assert.doesNotMatch(situations[1]!, /asked them for name/, `${noted} ${noise}`);
  }
});

test("a reply that is prepared from a partial transcript may repeat an earlier question", async () => {
  const stage = await play({ join }, [
    { say: "Your name?", note: { want: "join", asked: ["name"] } }, { say: "It is free. And your name?", note: { asked: ["name"] } },
  ]);
  await stage.says("Sign me up", 100);
  stage.talk.maybe("What does it cost?");
  await stage.pass(100);
  assert.match(situation(stage), /You still need name \(their name\)\./);
  assert.match(situation(stage), /Ask for what is still missing/);
});

test("the model is told not to ask anything right before the end", async () => {
  const stage = await play({ join }, [
    { note: { want: "join", facts: [fact("name", "Sam"), fact("phone", "555")] } }, { note: { bye: "bye" } }, { say: "You are welcome. Goodbye!" },
  ]);
  await stage.says("I am Sam, 555, sign me up", 100);
  await stage.says("Yes. That is all, bye", 100);
  assert.match(situation(stage), /They are leaving, and the conversation ends right behind your words\. .* Ask nothing, and repeat nothing\./);
  assert.equal(stage.reply, "You are welcome. Goodbye!");
  assert.equal(stage.state.over, true);
});

test("if the fallback is empty, a goodbye still ends the conversation", async () => {
  const stage = new Stage(agent({ role: "x", fallback: "", can: { join } }), { script: [{ note: { bye: "bye" } }, { note: { bye: "bye" } }] });
  await (await stage.begin()).says("No, that is all, bye", 100);
  assert.equal(stage.state.over, true);
});

/* A yes after which the act isn't done. */

const guarded = (): { agent: Agent; sent: string[] } => {
  const sent: string[] = [];
  const danger = watch("there may be a gas leak");
  const address = ask("the address");
  const send = act("send a technician", { needs: { danger: is(danger, false), address }, confirm: "To {address}, for the smell of gas?", do: ({ address }) => void sent.push(address) });
  return { agent: agent({ role: "x", opening: "Hi.", can: { send } }), sent };
};

test("if a sign shows up together with the yes, the user is told that nothing was done, before the end", async () => {
  // The second case is what smaller models do: the user says goodbye, and the model only notes that.
  for (const last of [{ say: "I could not book it, because there may be a leak.", note: { bye: "goodbye" } }, { note: { bye: "goodbye" } }]) {
    const { agent, sent } = guarded();
    let shows = false;
    const stage = await new Stage(agent, {
      read: () => "yes",
      watch: async () => ({ shows: shows ? { danger: true } : {} }),
      script: [{ note: { want: "send", facts: [fact("address", "12 Elm Street", "12 elm street")] } }, { say: "Bye!", note: { bye: "goodbye" } }, last, {}],
    }).begin();
    await stage.says("The smell is gone. Can you come to 12 Elm Street?", 100);
    shows = true;
    await stage.says("Yes, please book it. Goodbye", 5000);
    assert.deepEqual(sent, []);
    assert.equal(stage.reply, last.say ?? fallback);
    assert.equal(stage.state.over, last.say !== undefined);
    assert.match(stage.model.requests[2]!.prompt.situation, /They have just said yes, but it could not go ahead, and nothing has been done\. They do not know that yet\. Tell them, and why\./);
  }
});

test("the prompt doesn't mention a yes that was followed by the act or by a new question", async () => {
  const price = lookup("the price", { refresh: 1000, do: () => prices.shift() });
  const buy = act("buy it", { needs: { price }, confirm: "For {price}?", do: () => {} });
  const prices = ["$5", "$6", "$6"];
  const stage = await play({ buy }, [{ note: { want: "buy" } }, {}, {}, { say: "It is yours." }]);
  await stage.says("I take it", 3000);
  await stage.says("Yes", 100);
  assert.equal(stage.reply, "For $6?");
  await stage.says("Yes", 100);
  assert.equal(stage.reply, "It is yours.");
  assert.ok(stage.model.requests.every((r) => !/could not go ahead/.test(r.prompt.situation)));
});
