import assert from "node:assert/strict";
import { test } from "node:test";
import { act, agent, ask, atMost, either, infer, lookup, no, number, pick, choices } from "../src/index.ts";
import * as core from "../src/core/index.ts";
import type { Request } from "../src/index.ts";
import type { Line } from "../src/scripted.ts";
import { Stage } from "./stage.ts";

/* What the prompt tells the model. Every line was added because a real model needed it. */

const pin = ask("their PIN", { secret: true });
const who = lookup("who they are", { needs: { pin }, secret: true, do: () => 1 });
const seats = lookup("free seats", { needs: { who }, do: () => choices(["A1", "B2"], (s) => s) });
const seat = pick("the seat", { seats });
const bags = ask("how many bags", { as: number });
const topic = infer("the topic");

const systemOf = (can: Parameters<typeof agent>[0]["can"] & {}): string => core.agentSystem(agent({ role: "x", can }).spec);

test("the prompt lists what each act or lookup needs from the user, including the needs of its lookups", () => {
  const book = act("book a seat", { needs: { seat }, confirm: "Seat {seat}?", do: () => {} });
  const search = lookup("an answer", { needs: { topic }, do: () => 1 });
  const hours = lookup("the hours", { do: () => 1 });
  const system = systemOf({ book, search, hours });
  assert.match(system, /- book: book a seat \(takes pin, seat\)\n/);
  assert.match(system, /- search: an answer \(takes topic\)\n/);
  assert.match(system, /- hours: the hours \(there is nothing to ask them for\)\n/);
});

/** Returns the last situation in the prompt after the user has asked to pay for 9 bags. */
const told = async (needs: Parameters<typeof act>[1]["needs"] & {}, run: () => unknown): Promise<string> => {
  const pay = act("pay", { needs, confirm: "Pay {bags}?", do: run as () => void });
  const stage = new Stage(agent({ role: "x", can: { pay } }), {
    read: () => "yes",
    script: [{ note: { want: "pay", facts: [{ fact: "bags", value: "9", quote: "9" }] } }, { say: "" }, { say: "" }, { say: "" }],
  });
  await stage.begin();
  await stage.says("9");
  if (stage.reply !== "") await stage.says("yes");
  return stage.model.requests.at(-1)!.prompt.situation;
};

test("the prompt distinguishes a value outside a limit, an act that returned no(), and an act that threw", async () => {
  assert.match(await told({ bags: atMost(bags, 5) }, () => 1), /bags \(how many bags, .*\) will not do: it cannot be 9\. Say so/);
  assert.match(await told({ bags }, () => no("the hold is full")), /pay \(pay\) did not work out: the hold is full\./);
  assert.match(await told({ bags }, () => { throw new Error("x"); }), /What stands in the way is pay \(pay\): .*nobody can tell whether it was done or not/);
});

test("after a failure, the model is told to note a new value without saying whether it's right", async () => {
  const number = ask("their account number");
  const customer = lookup("who they are", { needs: { number }, do: ({ number }) => (number === "2" ? "Kim" : no("there is no such account")) });
  const stage = await new Stage(agent({ role: "x", can: { customer } }), {
    script: [
      { say: "One second.", note: { want: ["customer"], facts: [{ fact: "number", value: "1", quote: "1" }] } },
      { say: "There is no such account." }, { say: "Thank you.", note: { facts: [{ fact: "number", value: "2", quote: "2" }] } }, { say: "Hello Kim." },
    ],
  }).begin();
  await stage.says("My number is 1", 100);
  assert.match(stage.model.requests[1]!.prompt.situation, /customer \(who they are\) did not work out: there is no such account\. Say so\./);
  await stage.says("Oh, it is 2", 100);
  assert.match(stage.model.requests[2]!.prompt.situation, /has not worked out until now: there is no such account\. They know that, so do not bring it up again\. If they have just given something else for it, note that, and do not say whether it is right/);
  assert.equal(stage.reply, "Thank you. Hello Kim.");
});

test("a failure is told once, and doesn't keep the user from leaving", async () => {
  const question = infer("what they want to know");
  const answer = lookup("an answer", { needs: { question }, do: () => no("nothing is known about that") });
  const stage = await new Stage(agent({ role: "x", can: { answer } }), {
    script: [
      { say: "Let me see.", note: { want: ["answer"], facts: [{ fact: "question", value: "Is there parking?", quote: "parking" }] } },
      { say: "I do not know." }, { say: "You are welcome.", note: {} }, { say: "Bye!", note: { bye: "bye" } },
    ],
  }).begin();
  await stage.says("Is there parking?", 100);
  assert.match(stage.model.requests[1]!.prompt.situation, /an answer\) did not work out: nothing is known about that\. Say so\./);
  await stage.says("All right, thanks", 100);
  assert.match(stage.model.requests[2]!.prompt.situation, /has not worked out until now: nothing is known about that\. They know that, so do not bring it up again\./);
  await stage.says("Bye", 100);
  assert.equal(stage.reply, "Bye!");
  assert.equal(stage.state.over, true);
});

test("a failure that was told with `say` isn't repeated by the model", async () => {
  const number = ask("their customer number");
  const customer = lookup("who they are", { needs: { number }, do: () => no("there is no such account", { say: "I cannot find that number." }) });
  const stage = await new Stage(agent({ role: "x", can: { customer } }), {
    script: [
      { say: "One second.", note: { want: ["customer"], facts: [{ fact: "number", value: "1", quote: "1" }] } },
      { say: "Is it on your last invoice?" },
    ],
  }).begin();
  await stage.says("My number is 1", 100);
  assert.equal(stage.reply, "One second. I cannot find that number. Is it on your last invoice?");
  const { situation } = stage.model.requests[1]!.prompt;
  assert.match(situation, /did not work out: there is no such account\. They have just heard that, in the words right above\. So begin with what comes next/);
  assert.match(situation, /If those asked them something, they have not answered, so do not write as if they had said yes\./);
  assert.doesNotMatch(situation, /Say so/);
});

test("a failure is told again if the user hasn't heard it, or if it happens again", async () => {
  const number = ask("their account number");
  const customer = lookup("who they are", { needs: { number }, do: () => no("there is no such account") });
  const say = "Sorry, but there is no account with that number.";
  const wrong = (value: string): Line => ({ note: { want: ["customer"], facts: [{ fact: "number", value, quote: value }] } });
  const stage = await new Stage(agent({ role: "x", can: { customer } }), { speed: 50, script: [wrong("1"), { say }, { say, note: {} }, wrong("2"), { say }] }).begin();
  await stage.says("It is 1", 300);
  assert.equal(stage.model.requests.length, 2);
  stage.talk.speaking();
  await stage.says("Hello?", 5000);
  const told = (n: number): boolean => /They know that/.test(stage.model.requests[n]!.prompt.situation);
  assert.equal(told(2), false);
  await stage.says("Then it is 2", 5000);
  assert.deepEqual([told(3), told(4)], [true, false]);
});

test("if the user wants other choices, the model is told to note that instead of answering from the old list", async () => {
  const day = infer("the day that suits them", { optional: true });
  const times = lookup("the free times", { needs: { day }, do: ({ day }) => choices(day === null ? ["Monday at 8", "Tuesday at 8"] : ["Monday at 8", "Monday at 9"], (t) => t) });
  const slot = pick("the time that they want", { times });
  const book = act("book a visit", { needs: { slot }, confirm: "{slot}?", do: () => {} });
  const stage = await new Stage(agent({ role: "x", can: { book } }), {
    script: [
      { note: { want: ["book"] } }, { say: "Monday or Tuesday at 8?", note: { asked: ["slot"] } },
      { say: "Let me see.", note: { facts: [{ fact: "day", value: "Monday", quote: "Monday" }] } }, { say: "At 8 or at 9?", note: { asked: ["slot"] } },
    ],
  }).begin();
  await stage.says("I need a visit", 100);
  await stage.says("Rather on a Monday", 100);
  assert.equal(stage.reply, "Let me see. At 8 or at 9?");
  const hint = /If they have just said something new about day, note that and say only that you are looking/;
  assert.deepEqual(stage.model.requests.map((r) => hint.test(r.prompt.situation)), [false, false, true, false]);
});

test("the prompt lists the facts of all alternatives of an `either`", () => {
  const guardian = ask("the guardian");
  const rent = act("rent", { needs: { allowed: either({ bags: atMost(bags, 5) }, { guardian }) }, confirm: "{allowed}?", do: () => {} });
  assert.match(systemOf({ rent }), /- rent: rent \(takes in some cases bags, guardian\)\n/);
  const buy = act("buy", { needs: { bags, allowed: either({ bags: atMost(bags, 5) }, { guardian }) }, confirm: "{bags}, {allowed}?", do: () => {} });
  assert.match(systemOf({ buy }), /- buy: buy \(takes bags, and in some cases guardian\)\n/);
});

const bike = pick("the bike", { bikes: lookup("free bikes", { do: () => choices(["e-bike, $35", "city bike, $15"], (b) => b) }) });
const rentBike = act("rent a bike", { needs: { bike }, confirm: "Rent the {bike}?", do: () => {} });

test("the user's words for a choice are kept until the list is known", async () => {
  const stage = new Stage(agent({ role: "x", can: { rentBike } }), {
    script: [
      { say: "An e-bike, got it.", note: { want: ["rentBike"], facts: [{ fact: "bike", value: "electric", quote: "an e-bike" }] } },
      { note: { facts: [{ fact: "bike", value: "e-bike, $35", quote: "" }] } },
      { note: { facts: [{ fact: "bike", value: "e-bike, $35", quote: "an e-bike" }] } },
      { say: "" },
    ],
  });
  await stage.begin();
  await stage.says("I would like an e-bike");
  const [, second, third] = stage.model.requests.map((r) => r.prompt.situation);
  assert.match(second!, /Before the choices for bike \(the bike\) were known, they have said "an e bike"\. .* with "an e bike" as the quote\. Then only tell them which it is, and do not ask\. .*If it means none, say that there is no such choice/);
  assert.match(third!, /The quote for bike is missing\. Copy what they said for it\./);
  assert.match(stage.reply, /Rent the e-bike, \$35\?$/);
});

test("a quote that the user never said isn't kept for a choice", async () => {
  const stage = new Stage(agent({ role: "x", can: { rentBike } }), {
    script: [
      { say: "Sure.", note: { want: ["rentBike"], facts: [{ fact: "bike", value: "e-bike", quote: "an e-bike" }] } },
      { say: "Which one?", note: { asked: ["bike"] } },
    ],
  });
  await stage.begin();
  await stage.says("I would like a bike");
  assert.doesNotMatch(stage.model.requests[1]!.prompt.situation, /before the choices were known/i);
  assert.match(stage.model.requests[1]!.prompt.situation, /Look at what they have said for it so far, and not taken back since\. If it fits only one of the choices, note that one now/);
});

test("if nothing is missing, the model is told that the engine asks for the yes", async () => {
  const pack = act("pack", { needs: { bags }, confirm: "Pack {bags}?", do: () => {} });
  const stage = new Stage(agent({ role: "x", can: { pack, look: lookup("the weather", { do: () => "rain" }) } }), {
    script: [{ note: { want: ["look", "pack"], facts: [{ fact: "bags", value: "2", quote: "2" }] } }, { say: "It rains." }],
  });
  await stage.begin();
  await stage.says("How is the weather? And pack 2");
  assert.match(stage.model.requests[1]!.prompt.situation, /Nothing is missing any more\. Right behind your words, the engine reads it all back and asks for their yes\./);
});

test("the prompt only allows an empty quote if there is something for the model to infer", () => {
  assert.doesNotMatch(systemOf({ rentBike }), /work out yourself/);
  assert.match(systemOf({ search: lookup("an answer", { needs: { topic }, do: () => 1 }) }), /or "" for what you are to work out yourself/);
});

/** An agent that rents bikes. Looking up the list takes a second, and `lists` has the result of each lookup. */
const rental = (stage: () => Stage, lists: readonly (readonly string[])[], secret = false): ReturnType<typeof agent> => {
  let asked = 0;
  const day = ask("which day");
  const bikes = lookup("free bikes", { needs: { day }, do: async () => {
    await stage().clock.sleep(1000);
    return choices(lists[Math.min(asked++, lists.length - 1)]!, (b) => b);
  } });
  const bike = pick("the bike", { bikes }, { secret });
  return agent({ role: "x", can: { rent: act("rent a bike", { needs: { bike }, confirm: secret ? "Rent it?" : "Rent the {bike}?", do: () => {} }) } });
};
const monday = { fact: "day", value: "Monday", quote: "Monday" };
const wish = (value: string, quote: string) => ({ fact: "bike", value, quote });
const hint = /Before the choices for \w+ \([^)]*\) were known, they have said "([^"]*)"/;

test("if the user has named two choices, the later one is kept", async () => {
  const stage: Stage = new Stage(rental(() => stage, [["e-bike, $35", "city bike, $15"]]), {
    script: [
      { say: "Monday, got it.", note: { want: ["rent"], facts: [monday, wish("e-bike", "an e-bike")] } },
      { say: "The city bike then.", note: { facts: [wish("city bike", "the city bike")] } },
      { say: "" },
    ],
  });
  await stage.begin();
  await stage.says("On Monday, an e-bike");
  await stage.says("No, the city bike", 2000);
  assert.equal(hint.exec(stage.model.requests[2]!.prompt.situation)?.[1], "the city bike");
});

test("the user's words for a choice are dropped when they speak again, because they may have changed their mind", async () => {
  const situations = async (says: readonly string[], script: readonly Line[]): Promise<string[]> => {
    const stage: Stage = new Stage(rental(() => stage, [["e-bike, $35", "city bike, $15"]]), { script: [...script, { say: "" }, { say: "" }] });
    await stage.begin();
    for (const words of says) await stage.says(words, 2000);
    assert.deepEqual(stage.state.hints, []);
    return stage.model.requests.map((r) => r.prompt.situation);
  };
  const first: Line = { say: "An e-bike. Which day?", note: { want: ["rent"], facts: [wish("e-bike", "an e-bike")], asked: ["day"] } };
  const day: Line = { say: "Monday, got it.", note: { want: ["rent"], facts: [monday] } };
  for (const [says, script] of [
    [["I'd like an e-bike", "No e-bike after all. On Monday. What do you have?"], [first, day]],
    [["I'd like an e-bike", "Oh, forget it", "Something for my mother then, on Monday"], [first, { say: "All right.", note: { drop: ["rent"] } }, day]],
    [["I'd like an e-bike", "Hm, no, the city bike", "Exactly, on Monday"], [first, { say: "The city bike, is that right?", note: { asked: ["bike"] } }, day]],
  ] as const) {
    const all = await situations(says, script);
    const last = all.findLast((s) => /You still need bike/.test(s))!;
    assert.match(last, /Look at what they have said for it so far, and not taken back since\. If it fits only one of the choices, note that one now/);
    for (const situation of all) assert.doesNotMatch(situation, hint);
  }
});

test("the prompt never suggests old quotes that the engine would refuse", async () => {
  const recalls = /and not taken back since/;
  const last = /If their last words for it fit only one of the choices, note that one, with those words as the quote/;
  // A fact with `lasts` only accepts the user's latest words.
  const day = ask("which day");
  const bikes = lookup("free bikes", { needs: { day }, do: () => choices(["e-bike, $35"], (b) => b) });
  const brief = pick("the bike", { bikes }, { lasts: 600_000 });
  const stage = new Stage(agent({ role: "x", can: { rent: act("rent a bike", { needs: { brief }, confirm: "Rent the {brief}?", do: () => {} }) } }), {
    script: [{ say: "Which day?", note: { want: ["rent"], facts: [{ ...wish("e-bike", "an e-bike"), fact: "brief" }], asked: ["day"] } }, { say: "Monday.", note: { facts: [monday] } }, { say: "Which bike?" }],
  });
  await stage.begin();
  await stage.says("An e-bike");
  await stage.says("On Monday");
  const { situation } = stage.model.requests.at(-1)!.prompt;
  assert.match(situation, /You still need brief \(the bike\)\./);
  assert.match(situation, last);
  assert.doesNotMatch(situation, recalls);
  // The same applies to a choice whose `needs` have changed.
  const riders = ask("how many riders", { as: number });
  const fitting = pick("the bike", { bikes: lookup("free bikes", { do: () => choices(["e-bike, $35"], (b) => b) }) }, { needs: { riders } });
  const other = new Stage(agent({ role: "x", can: { rent: act("rent a bike", { needs: { fitting }, confirm: "Rent the {fitting}?", do: () => {} }) } }), {
    script: [
      { say: "One rider.", note: { want: ["rent"], facts: [{ fact: "riders", value: "1", quote: "one of us" }] } },
      { note: { facts: [{ ...wish("e-bike, $35", "an e-bike"), fact: "fitting" }] } },
      { say: "Two then.", note: { facts: [{ fact: "riders", value: "2", quote: "two" }] } }, { say: "Which bike for two?" },
    ],
  });
  await other.begin();
  await other.says("An e-bike, for one of us");
  await other.says("No, there are two");
  const changed = other.model.requests.at(-1)!.prompt.situation;
  assert.match(changed, /You still need fitting \(the bike\)\./);
  assert.match(changed, last);
  assert.doesNotMatch(changed, recalls);
  // And to a choice that another act has made outdated.
  const fresh = pick("the bike", { bikes: lookup("free bikes", { do: () => choices(["e-bike, $35", "city bike, $15"], (b) => b) }) });
  const clear = act("start all over", { confirm: false, changes: [fresh], do: () => {} });
  const over = new Stage(agent({ role: "x", can: { clear, rent: act("rent a bike", { needs: { fresh }, confirm: "Rent the {fresh}?", do: () => {} }) } }), {
    script: [
      { note: { want: ["rent"] } }, { note: { facts: [{ ...wish("e-bike, $35", "an e-bike"), fact: "fresh" }] } },
      { say: "All right.", note: { want: ["clear"] } }, { say: "Which bike?" }, { say: "" },
    ],
  });
  await over.begin();
  await over.says("An e-bike");
  await over.says("Let me start all over");
  const cleared = over.model.requests.at(-1)!.prompt.situation;
  assert.match(cleared, last);
  assert.doesNotMatch(cleared, recalls);
  // And after an act has used a choice, because the old words may have been about that one.
  const again: Stage = new Stage(rental(() => again, [["e-bike, $35", "city bike, $15"]]), {
    read: () => "yes",
    script: [
      { say: "Monday, got it.", note: { want: ["rent"], facts: [monday, wish("e-bike", "an e-bike")] } },
      { note: { facts: [wish("e-bike, $35", "an e-bike")] } }, { say: "" }, { say: "Anything else?" },
      { say: "For your son.", note: { want: ["rent"], facts: [{ ...monday, value: "Tuesday", quote: "Tuesday" }] } }, { say: "Which bike?" },
    ],
  });
  await again.begin();
  await again.says("On Monday, an e-bike", 2000);
  await again.says("Yes", 2000);
  assert.equal(again.state.deeds.length, 1);
  await again.says("One for my son, on Tuesday", 2000);
  const later = again.model.requests.at(-1)!.prompt.situation;
  assert.match(later, /You still need bike \(the bike\)\./);
  assert.match(later, last);
  assert.doesNotMatch(later, recalls);
  assert.doesNotMatch(later, hint);
});

test("the user's latest words for a choice count, even after an act or a change", async () => {
  const last = /You still need \w+ \([^)]*\)\. If their last words for it fit only one of the choices, note that one, with those words as the quote, and do not ask\./;
  // The list is looked up again after the act, which drops the choice that came together with the yes.
  let left = ["cleaning", "check-up", "X-ray"];
  const visit = pick("which visit they mean", { visits: lookup("their visits", { do: () => choices(left, (v) => v) }) });
  const cancel = act("cancel a visit", { needs: { visit }, confirm: "Cancel the {visit}?", do: async ({ visit: gone }) => {
    await stage.clock.sleep(800);
    left = left.filter((v) => v !== gone);
  } });
  const means = (value: string): Line => ({ note: { want: ["cancel"], facts: [{ fact: "visit", value, quote: value }] } });
  const stage: Stage = new Stage(agent({ role: "x", can: { cancel } }), {
    read: () => "yes", script: [{ note: { want: ["cancel"] } }, means("cleaning"), means("check-up"), means("check-up"), { say: "" }],
  });
  await stage.begin();
  await stage.says("Cancel my cleaning", 100);
  await stage.says("Yes, and the check-up as well", 2000);
  assert.match(stage.model.requests[3]!.prompt.situation, last);
  assert.match(stage.reply, /Cancel the check-up\?$/);
  // The same applies after an act that only used the choice through a lookup, and for a secret choice.
  const offer = lookup("the offer", { needs: { visit }, do: () => "ten percent off" });
  const take = act("take the offer", { needs: { offer }, confirm: "Take {offer}?", do: () => void (left = ["check-up", "X-ray"]) });
  const second: Stage = new Stage(agent({ role: "x", can: { take } }), {
    read: () => "yes",
    script: [
      { note: { want: ["take"] } }, { note: { facts: [{ fact: "visit", value: "X-ray", quote: "the X-ray" }] } },
      ...Array.from({ length: 12 }, () => ({ prompt }: Request): Line => (/another/.test(prompt.messages.at(-1)!.text) ? { note: { want: ["take"] } } : { say: "" })),
    ],
  });
  left = ["cleaning", "X-ray"];
  await second.begin();
  await second.says("The offer for the X-ray");
  await second.says("Yes", 1000);
  assert.equal(second.state.deeds.length, 1);
  await second.says("And another one, please", 1000);
  assert.match(second.model.requests.at(-1)!.prompt.situation, last);
  const brief: Stage = new Stage(rental(() => brief, [["e-bike, $35"]], true), { script: [{ note: { want: ["rent"], facts: [monday, wish("e-bike", "an e-bike")] } }, { say: "" }] });
  await brief.begin();
  await brief.says("On Monday, an e-bike", 2000);
  assert.match(brief.model.requests.at(-1)!.prompt.situation, /Look at what they have said for it so far, and not taken back since/);
});

test("a reply that is prepared from a partial transcript doesn't drop the kept words", async () => {
  const stage: Stage = new Stage(rental(() => stage, [["e-bike, $35", "city bike, $15"]]), {
    script: [{ say: "Monday, got it.", note: { want: ["rent"], facts: [monday, wish("e-bike", "an e-bike")] } }, { say: "Hm." }, { say: "" }, { say: "" }],
  });
  await stage.begin();
  await stage.says("On Monday, an e-bike", 300);
  stage.talk.maybe("With a");
  await stage.pass(100);
  assert.deepEqual(stage.state.hints.map((h) => h.quote), ["an e bike"]);
});

test("kept words aren't shown to the model again if it has declined to answer them", async () => {
  const stage: Stage = new Stage(rental(() => stage, [["e-bike, $35", "city bike, $15"]]), {
    script: [
      { say: "Monday.", note: { want: ["rent"], facts: [monday, wish("the awful one", "the awful one")] } },
      { decline: true }, { say: "Are you still there?" },
    ],
  });
  await stage.begin();
  await stage.says("On Monday, the awful one", 3000);
  // The user hasn't said anything else, and the model is called because of the silence.
  await stage.pass(9000);
  assert.equal(stage.model.requests.length, 3);
  assert.match(stage.model.requests[1]!.prompt.situation, hint);
  const { prompt } = stage.model.requests[2]!;
  assert.doesNotMatch(JSON.stringify(prompt), /awful/);
});

test("once the user has chosen, their earlier words for the choice are dropped", async () => {
  const stage: Stage = new Stage(rental(() => stage, [["e-bike, $35"], ["city bike, $15"]]), {
    script: [
      { say: "Monday, got it.", note: { want: ["rent"], facts: [monday, wish("e-bike", "an e-bike")] } },
      { note: { facts: [wish("e-bike, $35", "an e-bike")] } },
      { say: "Tuesday, got it.", note: { facts: [{ fact: "day", value: "Tuesday", quote: "Tuesday" }] } },
      { say: "Only the city bike is left." },
    ],
  });
  await stage.begin();
  await stage.says("On Monday, an e-bike", 2000);
  assert.match(stage.reply, /Rent the e-bike, \$35\?$/);
  await stage.says("Tuesday, please", 2000);
  const { situation } = stage.model.requests.at(-1)!.prompt;
  assert.match(situation, /You still need bike/);
  assert.doesNotMatch(situation, hint);
});

test("a fact that was noted too early isn't kept if it isn't a choice", async () => {
  const helmet = ask("the size of the helmet", { needs: { bike } });
  const stage = new Stage(agent({ role: "x", can: { rent: act("rent a bike", { needs: { bike, helmet }, confirm: "{bike}, {helmet}?", do: () => {} }) } }), {
    script: [
      { say: "Large, got it.", note: { want: ["rent"], facts: [{ fact: "helmet", value: "large", quote: "large" }] } },
      { say: "", note: { facts: [{ fact: "bike", value: "e-bike, $35", quote: "e-bike" }] } },
      { say: "" },
    ],
  });
  await stage.begin();
  await stage.says("The e-bike, and a large helmet");
  const { situation } = stage.model.requests[2]!.prompt;
  assert.match(situation, /You still need helmet \(the size of the helmet\)\.\n/);
  assert.doesNotMatch(situation, hint);
});

test("the user's words for a secret choice aren't kept", async () => {
  const seen = async (secret: boolean, fact: string): Promise<string> => {
    const stage: Stage = new Stage(rental(() => stage, [["e-bike, $35"]], secret), {
      script: [{ say: "Monday, got it.", note: { want: ["rent"], facts: [monday, { ...wish("e-bike", "an e-bike"), fact }] } }, { say: "" }],
    });
    await stage.begin();
    await stage.says("On Monday, an e-bike", 2000);
    return stage.model.requests.at(-1)!.prompt.situation;
  };
  assert.match(await seen(false, "bike"), hint);
  assert.doesNotMatch(await seen(true, "bike"), hint);
});
