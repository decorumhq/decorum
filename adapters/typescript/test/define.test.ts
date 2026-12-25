import assert from "node:assert/strict";
import { test } from "node:test";
import {
  act, agent, answered, ask, atLeast, atMost, choices, Conversation, date, digits, either, type Fact, given, infer, is, isNot, type Kind,
  know, lookup, no, number, oneOf, phone, phoneIn, pick, say, ScriptedModel, yesNo,
} from "../src/index.ts";
import type { Line } from "../src/scripted.ts";
import { Stage } from "./stage.ts";

/* The functions that define an agent: what they accept, what they do, and which mistakes they report. */

const note = (name: string, value: string, quote = value) => ({ fact: name, value, quote });
const quiet: Line[] = Array.from({ length: 9 }, () => ({ say: "" }));

/** Tells the agent some facts, and returns whether `goal` could be looked up. */
const reaches = async (goal: Fact<any>, said: Record<string, string>, more: Record<string, unknown> = {}) => {
  const words = Object.values(said).join(" and ") || "hello";
  const stage = new Stage(agent({ role: "x", can: { goal } }), {
    given: more,
    script: [{ say: "Ok.", note: { want: "goal", facts: Object.entries(said).map(([k, v]) => note(k, v)) } }, ...quiet],
  });
  await stage.begin();
  await stage.says(words);
  assert.deepEqual(stage.errors, []);
  return stage.talk.known.some((k) => k.fact === "goal");
};

test("an alternative of an `either` is only met if all of its facts are known", async () => {
  const goal = () => {
    const account = ask("the number");
    const pin = ask("the PIN");
    const manager = given<string>("a manager");
    return lookup("the balance", { needs: { who: either({ account, pin }, { manager }) }, do: () => 2500 });
  };
  assert.equal(await reaches(goal(), { account: "4411" }), false);
  assert.equal(await reaches(goal(), { pin: "1" }), false);
  assert.equal(await reaches(goal(), { account: "4411", pin: "1" }), true);
  assert.equal(await reaches(goal(), {}, { manager: "Kim" }), true);
});

test("`do` only receives the alternatives of an `either` that are met", async () => {
  const got: unknown[] = [];
  const discount = ask("the discount", { as: number });
  const approval = given<string>("the approval");
  const run = async (needs: object, more: object) => {
    const order = lookup("the order", { needs: needs as {}, do: (values) => (got.push(values), 1) });
    assert.equal(await reaches(order, { discount: "50" }, more as Record<string, unknown>), true);
    return got.pop();
  };
  const allowed = either({ approval }, { discount: atMost(discount, 10) });
  assert.deepEqual(await run({ discount, allowed }, { approval: "Kim" }), { discount: 50, allowed: { approval: "Kim" } });
  const between = either({ approval }, { discount: [atLeast(discount, 1), atMost(discount, 10)] });
  assert.deepEqual(await run({ allowed: between }, { approval: "Kim" }), { allowed: { approval: "Kim" } });
});

test("a false doesn't meet a need, unless it's wrapped in `answered`", async () => {
  const member = () => ask("whether they are a member", { as: yesNo });
  const strict = (m = member()) => lookup("x", { needs: { member: m }, do: () => 1 });
  const loose = (m = member()) => lookup("x", { needs: { member: answered(m) }, do: ({ member }) => (member ? 1 : 2) });
  assert.equal(await reaches(strict(), { member: "true" }), true);
  assert.equal(await reaches(strict(), { member: "false" }), false);
  assert.equal(await reaches(loose(), { member: "false" }), true);
});

test("limits are exact with decimals, and can be combined into a range", async () => {
  const goal = () => {
    const amount = ask("the amount", { as: number });
    return lookup("x", { needs: { amount: [atLeast(amount, 0.1), atMost(amount, 1000)] }, do: () => 1 });
  };
  for (const [amount, ok] of [["250.50", true], ["0.1", true], ["1000", true], ["1000.01", false], ["-500", false], ["0.09", false]] as const) {
    assert.equal(await reaches(goal(), { amount }), ok, amount);
  }
  assert.throws(() => atMost(ask("x", { as: number }), 0.00001), /at most four decimals/);
});

test("isNot only refuses that value, and a limit also applies to the item that the user picks", async () => {
  const goal = () => {
    const size = ask("the size", { as: number });
    return lookup("x", { needs: { size: isNot(size, 7) }, do: () => 1 });
  };
  assert.equal(await reaches(goal(), { size: "7" }), false);
  assert.equal(await reaches(goal(), { size: "8" }), true);
  for (const [picked, ok] of [["4", true], ["9", false]] as const) {
    const sizes = lookup("the sizes that are left", { do: () => choices([4, 9], String) });
    const size = pick("the size", { sizes });
    const goal = lookup("x", { needs: { size: atMost(size, 6) }, do: () => 1 });
    const stage = new Stage(agent({ role: "x", can: { goal } }), {
      script: [{ note: { want: "goal" } }, { say: "4 or 9?", note: { asked: ["size"] } }, { say: "Ok.", note: { facts: [note("size", picked)] } }, ...quiet],
    });
    await stage.begin();
    await stage.says("Which sizes are there?");
    await stage.says(picked);
    assert.equal(stage.talk.known.some((k) => k.fact === "goal"), ok, picked);
  }
});

test("a quote can go over two messages, in the order in which they were said", async () => {
  for (const [quote, ok] of [["oak street 5", true], ["5 oak street", false]] as const) {
    const address = ask("the address");
    const goal = lookup("x", { needs: { address }, do: () => 1 });
    const stage = new Stage(agent({ role: "x", can: { goal } }), {
      script: [{ after: 5000 }, { say: "Ok.", note: { want: "goal", facts: [note("address", "Oak Street 5", quote)] } }, ...quiet],
    });
    await stage.begin();
    await stage.says("Oak Street", 100);
    await stage.says("5");
    assert.equal(stage.talk.known.some((k) => k.fact === "goal"), ok, quote);
  }
});

test("a need can depend on a value that the model infers", async () => {
  const goal = () => {
    const fit = infer("whether it suits them", { as: oneOf("good", "poor") });
    return lookup("a demo", { needs: { fit: is(fit, "good") }, do: () => 1 });
  };
  assert.equal(await reaches(goal(), { fit: "good" }), true);
  assert.equal(await reaches(goal(), { fit: "poor" }), false);
});

test("an `either` can be read out, and is passed to `do`, under its own name", async () => {
  const sent: unknown[] = [];
  const email = ask("their email");
  const phone = ask("their phone number");
  const send = act("send the code", {
    needs: { contact: either({ email }, { phone }) },
    confirm: "Shall I send it to {contact}?",
    do: ({ contact }) => {
      const to: { readonly email?: string; readonly phone?: string } = contact;
      sent.push(to);
    },
  });
  const stage = new Stage(agent({ role: "x", can: { send } }), { read: () => "yes", script: [{ note: { want: "send", facts: [note("phone", "555")] } }, ...quiet] });
  await stage.begin();
  await stage.says("Send it to 555");
  assert.equal(stage.reply, "Shall I send it to 555?");
  await stage.says("yes");
  assert.deepEqual(sent, [{ phone: "555" }]);
});

test("how the result of an act or a lookup is understood: no(), an error, or an empty value", async () => {
  const outcome = async (run: () => unknown, kind: "act" | "lookup") => {
    const go = kind === "act" ? act("go", { confirm: false, do: run, done: "Done." }) : lookup("go", { do: run });
    const stage = new Stage(agent({ role: "x", can: { go } }), { script: [{ say: "Ok.", note: { want: "go" } }, ...quiet] });
    await stage.begin();
    await stage.says("Go");
    const failure = stage.state.failures[0];
    return failure ? (failure.broke ? "broke" : failure.reason) : "ok";
  };
  const nope = () => no("closed today");
  for (const kind of ["act", "lookup"] as const) {
    assert.equal(await outcome(nope, kind), "closed today");
    assert.equal(await outcome(() => { nope(); return true; }, kind), "closed today", "no() ends the function");
    assert.equal(await outcome(() => { throw new Error("connection lost"); }, kind), "broke");
    assert.equal(await outcome(() => "x", kind), "ok");
  }
  assert.equal(await outcome(() => undefined, "act"), "ok");
  assert.equal(await outcome(() => false, "act"), "it did not work");
  assert.equal(await outcome(() => null, "act"), "it did not work");
  assert.equal(await outcome(() => undefined, "lookup"), "nothing was found");
  assert.equal(await outcome(() => false, "lookup"), "ok", "false is a valid result of a lookup");
});

test("`do` receives values as they are after JSON, and the types match that", async () => {
  const got: unknown[] = [];
  const slots = lookup("the slots", { do: () => choices([{ at: new Date(0) }], (s) => s.at.toISOString()) });
  const none = lookup("nothing", { do: () => choices([] as string[], (s) => s) });
  const slot = pick("the slot", { slots });
  const book = act("book", {
    needs: { slot, none },
    confirm: "Book {slot}?",
    do: ({ slot, none }) => {
      const at: string = slot.at;
      got.push(at, none.items.length);
    },
  });
  const stage = new Stage(agent({ role: "x", can: { book } }), {
    read: () => "yes",
    script: [{ say: "Which?", note: { want: "book" } }, { note: { asked: ["slot"] } }, { note: { facts: [note("slot", "1970-01-01T00:00:00.000Z", "the first")] } }, ...quiet],
  });
  await stage.begin();
  await stage.says("Book one");
  await stage.says("the first");
  await stage.says("yes");
  assert.deepEqual(got, ["1970-01-01T00:00:00.000Z", 0]);
});

/** What a kind reads from a text: the value, or the problem with it. */
const made = (kind: Kind<unknown>, written: string) => {
  const read = kind.read(written);
  return read === undefined || "value" in read ? read?.value : read.problem;
};

test("numbers are read strictly, because a comma can mean two things", () => {
  assert.deepEqual(digits(6).read("012 345"), { value: "012345", text: "0 1 2 3 4 5" });
  assert.equal(made(digits(6), "one two three"), undefined);
  assert.equal(digits(12).hint, "12 digits, like 123456789012");
  const read = (s: string) => made(number, s);
  assert.deepEqual(["12", "-3", "1,250.50", "0.5", "1,000,000"].map(read), [12, -3, 1250.5, 0.5, 1_000_000]);
  assert.deepEqual(["1.250,00", "0x10", "", "1e3", "ten"].map(read), [undefined, undefined, undefined, undefined, undefined]);
  for (const unclear of ["12,50", "1,5", "1234,567"]) assert.match(String(read(unclear)), /^the comma could mean two things/);
});

test("`phoneIn` adds the country code if the user doesn't say it", () => {
  const written = (code: string, ...ways: string[]) => ways.map((way) => made(phoneIn(code), way));
  const chicago = "+13125550100";
  assert.deepEqual(written("+1", "(312) 555-0100", "312.555.0100", "1 312 555 0100", "+1 312 555 0100"), [chicago, chicago, chicago, chicago]);
  assert.deepEqual(written("+44", "020 7946 0958", "20 7946 0958", "+44 20 7946 0958", "+1 312 555 0100"), ["+442079460958", "+442079460958", "+442079460958", chicago]);
  assert.deepEqual(written("+39", "06 555 0100"), ["+39065550100"]);
  assert.equal(made(phoneIn("+1"), "312 555 010"), "it has 9 digits, not 10");
  assert.equal(made(phoneIn("+1"), "the one I am calling from"), undefined);
  assert.throws(() => phoneIn("US"), /a country code looks like "\+1"/);
});

test("an optional yes/no question needs `answered` or `is`, because a no would block the act", () => {
  const regular = ask("whether they have been here before", { as: yesNo, optional: "not said" });
  const note = (needs: Record<string, ReturnType<typeof answered<boolean | null>> | typeof regular | Fact<boolean>>) => () => agent({ role: "x", can: { note: act("note it", { needs, confirm: false, do: () => {} }) } });
  assert.throws(note({ regular }), /regular is optional, but a no would block whatever needs it\. Write answered\(regular\) if any answer is fine, or is\(regular, true\)/);
  assert.doesNotThrow(note({ regular: answered(regular) }));
  assert.doesNotThrow(note({ regular: is(regular, true) }));
  assert.doesNotThrow(note({ regular: ask("whether they agree", { as: yesNo }) }));
});

test("a phone number is refused if the model has made up some of its digits", () => {
  const read = (kind: Kind<string>, written: string, quote: string) => {
    const found = kind.read(written, undefined, quote);
    return found === undefined ? undefined : "problem" in found ? found.problem : found.value;
  };
  const us = phoneIn("+1"), made = /^they have only said 5550144, so ask them for the rest, like the area code/;
  assert.match(String(read(us, "555-0144", "555 0144")), /^it has 7 digits, not 10\. The area code is missing/);
  for (const [kind, written] of [[us, "312-555-0144"], [us, "+1 555 555 0144"], [phone, "+13125550144"]] as const) assert.match(String(read(kind, written, "my number is 555 0144")), made);
  // The user may give the rest later, say digits as words, or mean a number that is already known.
  for (const quote of ["312 555 0144", "1 312 555 0144", "3 1 2 5 5 5 0 1 4 4", "area code 312", "three one two five five five zero one four four", "this number is fine", ""]) {
    assert.equal(read(us, "312-555-0144", quote), "+13125550144", quote);
  }
  assert.equal(read(phoneIn("+49"), "+49 170 1234567", "0170 1234567"), "+491701234567");
  assert.equal(read(phone, "+49 170 1234567", "0170 1234567"), "+491701234567");
});

test("a kind explains what's wrong if its hint doesn't already say it", () => {
  assert.equal(made(digits(6), "12345"), "it has 5 digits, not 6");
  assert.equal(made(phone, "+44 20 79"), "it has 6 digits, and with its country code a phone number has 8 to 15");
  assert.equal(made(phone, "+1 312 555 010"), "it has 9 digits, not 10");
  assert.equal(made(phone, "312 555 0100"), undefined, "the hint asks for the country code");
  assert.equal(made(date, "2027-02-30"), "there is no 2027-02-30 in the calendar");
  assert.equal(made(date, "Thu 2027-01-15"), "2027-01-15 is a Friday, not a Thursday");
  assert.deepEqual(["2027-01-15", "Fri 2027-01-15", "Friday, 2027-01-15"].map((s) => made(date, s)), ["2027-01-15", "2027-01-15", "2027-01-15"]);
  assert.deepEqual(["Vie 2027-01-15", "15.1.2027"].map((s) => made(date, s)), [undefined, undefined]);
});

const starts = (make: () => unknown) => {
  try {
    make();
    return "it starts";
  } catch (error) {
    return (error as Error).message.replace("decorum: this agent can't start:\n", "");
  }
};

test("mistakes in an agent are explained with the names from its code", () => {
  const amount = ask("the amount");
  const pin = ask("the PIN", { secret: true });
  const pay = (confirm: string, needs: object = { amount }) => () => agent({ role: "x", can: { pay: act("pay", { needs: needs as {}, confirm, do: () => {} }) } });
  assert.equal(starts(pay("Pay {amount}?")), "it starts");
  assert.equal(starts(pay("Pay {amout}?")), [
    "- the confirm line of pay uses {amout}, which isn't in its needs",
    "- pay asks for a yes without mentioning {amount}",
  ].join("\n"));
  const contact = { contact: either({ email: ask("their email") }, { phone: ask("their phone number") }) };
  assert.equal(starts(pay("Pay with {contact}?", contact)), "it starts");
  assert.match(starts(pay("Pay with {email}?", contact)), /uses \{email\}, which isn't always known\. It's in an either, so use the name of the either instead/);
  assert.match(starts(pay("Pay?", contact)), /without mentioning \{phone\}\. It's in an either, so use the name of the either instead/);
  const who = { who: either({ email: ask("their email") }, { customer: given("the customer", { secret: true }) }) };
  assert.match(starts(pay("Pay?", who)), /without mentioning \{email\}\. The either that it's in contains a secret, .* behind a lookup that isn't secret/);
  assert.equal(starts(pay("Pay {amount}?", { amount, pin })), "it starts", "a secret doesn't have to be read out");
  assert.equal(starts(pay("Pay {amount} with {pin}?", { amount, pin })), "- the confirm line of pay says {pin}, which is secret");
  assert.equal(starts(() => agent({ role: "x", can: { amount, sum: amount } })), '- "the amount" is called both amount and sum. Use one name');
  const cards = lookup("their cards", { secret: true, do: () => choices(["4711"], String) });
  assert.match(starts(() => agent({ role: "x", can: { card: pick("the card", { cards }) } })), /card picks from cards, which is secret/);
  assert.match(starts(() => agent({ role: "x", can: { a: lookup("a", { needs: { b: either({ amount }, {}) }, do: () => 1 }) } })), /a has an either with an empty alternative/);
  assert.match(starts(() => agent({ role: "x", can: { today: amount } })), /today is already the name of the current date/);
  assert.match(starts(() => agent({ role: "x", knows: { price: lookup("the price", { do: () => 1 }) } })), /price isn't reference text/);
  assert.match(starts(() => agent({ role: "x", can: { a: act("a", { confirm: false, do: () => {}, changes: [amount] }) } })), /a changes "the amount", which nothing uses/);
  assert.match(starts(() => agent({ role: "x", can: { a: act("a", { confirm: "", do: () => {} }) } })), /the line of a is empty/);
});

test("an agent with `human` needs a `handoff`", () => {
  const output = { say() {}, hush() {} };
  const make = () => new Conversation(agent({ role: "x", human: true }), { model: new ScriptedModel([]), output });
  assert.throws(make, /needs a `handoff`/);
});

test("the pace of an output is checked like the pace of an agent", () => {
  const output = { say() {}, hush() {}, pace: { first: 800, again: 7000, limit: 0, quiet: 0, nudges: 2 } };
  const make = () => new Conversation(agent({ role: "x" }), { model: new ScriptedModel([]), output });
  assert.throws(make, /this output can't be used:\n- pace\.limit must be more than 0/);
});

test("an object in a line needs a `text`", async () => {
  const quote = lookup("the quote", { do: () => ({ cents: 1000 }) });
  const buy = act("buy", { needs: { quote }, confirm: "Buy it for {quote}?", do: () => {} });
  const stage = new Stage(agent({ role: "x", can: { buy } }), { script: [{ note: { want: "buy" } }, ...quiet] });
  await stage.begin();
  await stage.says("Buy it");
  assert.match(String(stage.errors[0]), /quote is used in a line and returns an object, so it needs a `text`/);
});

test("locked texts and secret values never appear in a prompt", async () => {
  const phone = ask("the phone number");
  const file = lookup("their file", { needs: { phone }, secret: true, do: () => "SECRET" });
  const notice = say("This is confidential.");
  const results = know("the results", "LOCKED", { needs: { file, notice } });
  const stage = new Stage(agent({ role: "x", can: { results } }), {
    script: [{ say: "Number?", note: { want: "results", asked: ["phone"] } }, { say: "Ok.", note: { facts: [note("phone", "555")], suppose: [{ fact: "file", given: [note("phone", "555")] }] } }, { say: "Here they are." }, ...quiet],
  });
  await stage.begin();
  await stage.says("Results please");
  await stage.says("555");
  const prompts = stage.model.requests.map((r) => JSON.stringify(r.prompt));
  assert.deepEqual(prompts.map((p) => p.includes("LOCKED")), [false, false, true]);
  assert.ok(prompts.every((p) => !p.includes("SECRET")));
});

test("a secret lookup never runs for a what-if, because the model could find out what is right by trying", async () => {
  const tried: string[] = [];
  const pin = ask("their PIN");
  const account = lookup("their account", { needs: { pin }, secret: true, do: ({ pin }) => void tried.push(pin) });
  const stage = new Stage(agent({ role: "x", can: { open: act("open it", { needs: { account }, confirm: false, do: () => {} }) } }), {
    script: [{ say: "Your PIN?", note: { suppose: [{ fact: "account", given: [note("pin", "4711")] }] } }, ...quiet],
  });
  await stage.begin();
  await stage.says("Is it 4711?");
  assert.deepEqual(tried, []);
});

test("facts can share needs on many levels", async () => {
  let layer: Record<string, Fact<any>> = { a: ask("a"), b: ask("b"), c: ask("c") };
  for (let d = 0; d < 24; d++) {
    const needs = layer;
    layer = Object.fromEntries(["a", "b", "c"].map((x) => [`${x}${d}`, lookup(`${x}${d}`, { needs, do: () => "x" })]));
  }
  const did: string[] = [];
  const stage = new Stage(agent({ role: "x", can: { goal: act("do it", { needs: layer, confirm: false, do: () => void did.push("goal") }) } }), {
    script: [{ say: "Sure.", note: { want: "goal", facts: ["a", "b", "c"].map((x) => note(x, x, x)) } }, ...quiet],
  });
  await stage.begin();
  await stage.says("a, b and c");
  assert.deepEqual(did, ["goal"]);
});

test("an agent with too many facts in a row is refused, because the stack isn't deep enough for it in every language", () => {
  const row = (length: number) => {
    let last: Fact<any> = ask("f1");
    for (let i = 2; i < length; i++) last = lookup(`f${i}`, { needs: { [`f${i - 1}`]: last }, do: () => "x" });
    return () => agent({ role: "x", can: { goal: act("do it", { needs: { last }, confirm: false, do: () => true }) } });
  };
  assert.ok(row(100)());
  assert.throws(row(101), /goal is the last of 101 facts in a row that each need the one before\. At most 100 in a row are possible/);
});

/* These are checked by the compiler: every line below an `@ts-expect-error` has to be a mistake. */
export const types = (): void => {
  const tier = ask("the tier", { as: oneOf("gold", "silver") });
  is(tier, "gold");
  // @ts-expect-error There is no such tier.
  is(tier, "platinum");
  // @ts-expect-error A number needs a kind that reads it.
  infer<number>("the score");
  // @ts-expect-error Only numbers have limits.
  atMost(tier, 3);
  lookup("x", {
    needs: { tier },
    do: ({ tier }) => {
      const value: "gold" | "silver" = tier;
      // @ts-expect-error It needs nothing by that name.
      ({ value }) satisfies { value: number };
      return value;
    },
  });
  const slots = lookup("x", { do: () => choices([1, 2], String) });
  const slot: Fact<number> = pick("one", { slots });
  void slot;
};
