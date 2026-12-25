import assert from "node:assert/strict";
import { test } from "node:test";
import { load, names } from "../examples/index.ts";
import {
  act, agent, type Agent, type AgentConfig, AgentError, answered, ask, atLeast, atMost, choices, dateIn, digits, either, email, given,
  fromConfig, infer, is, isNot, type Kind, know, lookup, number, oneOf, phoneIn, pick, say, text, time, toConfig, yesNo, yesNoAs,
} from "../src/index.ts";
import { agentSchema, faults } from "../src/schema.ts";
import { Stage } from "./stage.ts";

/* Agents as plain data: they behave the same as agents in code, and mistakes in them are explained. */

const nothing = () => true;
const again = (agent: Agent): Agent => fromConfig(JSON.parse(JSON.stringify(toConfig(agent))) as AgentConfig, nothing);

const table: AgentConfig = {
  role: "You are Robin, the AI host of Trattoria Verde.",
  opening: "Trattoria Verde, this is Robin, the AI host.",
  facts: {
    guests: { ask: "how many guests", as: "number" },
    day: { ask: "which day", as: "date" },
    tables: { lookup: "free tables", needs: ["guests", "day"] },
    time: { pick: "the time they chose", from: "tables" },
    book: {
      act: "book a table", needs: ["guests", "day", "time"],
      confirm: "A table for {guests} on {day} at {time}. Shall I book it?", done: "It's booked.",
    },
  },
  can: ["book"],
  knows: { menu: "There is a vegan menu every night." },
};

const problemsOf = (config: unknown, tools: Parameters<typeof fromConfig>[1] = nothing): readonly string[] => {
  try {
    fromConfig(config as AgentConfig, tools);
  } catch (error) {
    assert.ok(error instanceof AgentError, String(error));
    return error.problems;
  }
  return [];
};

const portable = async (name: string): Promise<Agent | undefined> => {
  const agent = (await load(name)).make();
  try {
    toConfig(agent);
    return agent;
  } catch (error) {
    assert.match(String(error), /has a custom kind/, name);
    return undefined;
  }
};

test("every example is still the same agent after `toConfig` and `fromConfig`", async () => {
  let compared = 0;
  for (const name of names) {
    const agent = await portable(name);
    if (agent === undefined) continue;
    assert.deepEqual(faults(agentSchema, toConfig(agent)), [], name);
    assert.deepEqual(again(agent).spec, agent.spec, name);
    compared++;
  }
  assert.ok(compared >= 18, `only ${compared} of the examples can be plain data`);
});

test("every option of the functions survives `toConfig` and `fromConfig`", () => {
  const amount = ask("the amount", { as: number, lasts: 60_000 });
  const size = ask("the size", { as: oneOf("small", "large") });
  const when = ask("when", { as: time });
  const day = ask("der Tag", { as: dateIn("de-DE") });
  const mobile = ask("the number", { as: phoneIn("+1"), secret: true });
  const mail = ask("the address", { as: email });
  const broken = ask("whether it is broken", { as: yesNoAs("it is broken", "it works") });
  const member = ask("whether they are a member", { as: yesNo });
  const approval = given<string>("an approval", { lasts: 1000 });
  const bike = given<string>("the bike", { chosen: true, secret: true });
  const notice = say("Calls are recorded.");
  const mood = infer("their mood", { needs: { notice } });
  const terms = lookup("the terms", { needs: { mobile, mail }, do: () => "x", secret: true, refresh: 5000, wait: "One moment.", limit: 4000, tries: 2 });
  const list = lookup("the list", { needs: { day }, do: () => choices([1], String) });
  const one = pick("which one", { list }, { needs: { when }, lasts: 10 });
  const code = ask("the code", { as: digits(6), slow: true });
  const checked = lookup("whether the code is right", { needs: { code }, suppose: false, tries: 3, do: () => true });
  const pay = act("pay", {
    needs: {
      one, bike, terms, mood: answered(mood), member: answered(member),
      size: [isNot(size, "small"), isNot(size, "large")],
      amount: [atLeast(amount, 0.5), atMost(amount, 100)],
      why: either({ approval, broken }, { member: is(member, true), amount: atMost(amount, 10) }),
    },
    confirm: "Pay {amount} for {one}, a {size} one, because {why}, in a {mood} mood?", button: true, do: () => true, done: "Paid {amount}.", changes: [list], limit: 9, tries: 1, wait: "Paying.",
  });
  const quiet = act("write it down", { needs: { amount }, confirm: false, again: true, do: () => true });
  const connect = act("connect them to a person", { confirm: false, away: true, do: () => true });
  const original = agent({
    role: "You are Robin.", can: { pay, one, connect, checked }, always: { quiet },
    knows: { hours: "Nine to five.", fees: know("the fees", "Two percent.", { needs: { member } }) },
    guidance: ["Be brief."], human: true, bare: true, pace: { first: 5 }, fillers: ["Hm."], fallback: "Pardon?",
  });
  assert.deepEqual(again(original).spec, original.spec);
  assert.deepEqual(toConfig(again(original)), toConfig(original));
});

test("a conversation works with an agent made from data and tools", async () => {
  const booked: unknown[] = [];
  const host = fromConfig(table, {
    tables: async ({ guests }: { guests: number }) => choices(guests > 8 ? [] : ["6 PM", "8 PM"], (t) => t),
    book: async (values: unknown, { key }: { key: string }) => { booked.push([values, key !== ""]); },
  });
  const note = (fact: string, value: string, quote = value) => ({ fact, value, quote });
  const stage = new Stage(host, {
    script: [
      { say: "Let me look.", note: { want: "book", facts: [note("guests", "4", "four"), note("day", "2027-01-15", "friday")] } },
      { say: "Six or eight?" },
      { note: { facts: [note("time", "6 PM", "six")] } },
      { say: "" }, { say: "" },
    ],
    read: ({ reply }) => (reply === "yes" ? "yes" : "other"),
  });
  await stage.begin();
  await stage.says("four on friday");
  await stage.says("six");
  await stage.says("yes");
  assert.deepEqual(stage.errors, []);
  assert.deepEqual(booked, [[{ guests: 4, day: "2027-01-15", time: "6 PM" }, true]]);
});

test("mistakes in the data are explained, with the place where they are", () => {
  const facts = table.facts;
  const cases: [unknown, readonly (string | RegExp)[]][] = [
    [null, ["the agent must be an object"]],
    [{}, ['the agent is missing "role"', 'the agent is missing "facts"']],
    [{ ...table, rolle: "x" }, ['the agent has an unknown field, "rolle"']],
    [{ ...table, role: " " }, ["role is empty"]],
    [{ ...table, facts: { ...facts, day: { ask: "x", as: "dates" } } }, [/^facts\.day\.as /]],
    [{ ...table, facts: { ...facts, day: { asks: "x" } } }, [/^facts\.day needs one of "ask", "infer", "pick"/]],
    [{ ...table, facts: { ...facts, book: { act: "x" } } }, ['facts.book is missing "confirm"']],
    [{ ...table, facts: { ...facts, tables: { ...facts["tables"], limit: 1.5 } } }, ["facts.tables.limit must be a whole number"]],
    [{ ...table, facts: { ...facts, tables: { lookup: "x", needs: ["guest", "day"] } } }, ["tables refers to guest, which doesn't exist"]],
    [{ ...table, facts: { ...facts, spare: { ask: "x" } } }, ["nothing uses spare"]],
    [{ ...table, can: ["book", "cancel"] }, ["can refers to cancel, which doesn't exist"]],
    [{ ...table, knows: { day: "x" } }, ["day is used for both a fact and a text"]],
    [{ ...table, facts: { ...facts, day: { ask: "x", needs: ["time"] } } }, ["day needs itself"]],
    [{ ...table, facts: { ...facts, guests: { ask: "how many", as: { oneOf: [] } } } }, [/^facts\.guests\.as/]],
  ];
  for (const [config, expected] of cases) {
    const problems = problemsOf(config);
    assert.equal(problems.length >= expected.length, true, `${JSON.stringify(problems)} for ${JSON.stringify(expected)}`);
    expected.forEach((e, i) => (typeof e === "string" ? assert.ok(problems.includes(e), `${JSON.stringify(problems)} lacks ${e}`) : assert.match(problems[i]!, e)));
  }
  assert.deepEqual(problemsOf(table, { tables: nothing }), ["book has no tool"]);
  assert.deepEqual(problemsOf(table), []);
});

test("a limit in the data is checked like one in code, and never rounded", () => {
  const upTo = (limits: object) => ({ ...table, facts: { ...table.facts, tables: { lookup: "x", needs: [{ fact: "guests", ...limits }, "day"] } } });
  for (const limit of [0, -2.5, 0.1234, 900_000_000_000]) {
    const inCode = agent({ role: "x", can: { a: lookup("x", { needs: { guests: atMost(ask("x", { as: number }), limit) }, do: nothing }) } });
    const { spec } = fromConfig(upTo({ atMost: limit }) as AgentConfig, { tables: nothing, book: nothing });
    const testOf = (facts: typeof spec.facts, name: string) => facts.find((f) => f.name === name)!.needs[0]![0]![0]!.test;
    assert.deepEqual(testOf(spec.facts, "tables"), testOf(inCode.spec.facts, "a"));
  }
  assert.deepEqual(problemsOf(upTo({ atLeast: 0.12345, atMost: 1e15 })), [
    "tables compares guests with 0.12345, which can't be used as a limit. Use at most four decimals",
    "tables compares guests with 1000000000000000, which can't be used as a limit. Limits can go up to 900 billion",
  ]);
  for (const limit of [0.12345, -0.00001, 1e12, 1e300]) {
    assert.throws(() => atMost(ask("x", { as: number }), limit), /can't be used as a limit/);
    assert.equal(problemsOf(upTo({ atMost: limit })).length, 1, String(limit));
  }
});

/** Has a conversation with an agent made from data. `go` is what the user wants, and `notes` is what they say about each fact. Returns what `go` was called with. */
async function goes(config: object, notes: Record<string, string>): Promise<unknown[]> {
  const calls: unknown[] = [];
  const stage = new Stage(fromConfig({ role: "You are Robin.", can: ["go"], facts: {}, ...config }, (name, values) => (name === "go" ? void calls.push(values) : null)), {
    script: [{ say: "All right.", note: { want: "go", facts: Object.entries(notes).map(([fact, value]) => ({ fact, value, quote: value })) } }, { say: "" }, { say: "" }],
  });
  await stage.begin();
  await stage.says(Object.values(notes).join(" "));
  assert.deepEqual(stage.errors, []);
  return calls;
}
const go = (...needs: unknown[]) => ({ act: "go", confirm: false, needs });
const member = { ask: "whether they are a member", as: "yesNo" };

test("a plain need isn't lost if the same fact also has a condition", async () => {
  for (const needs of [["member", { fact: "member", answered: true }], [{ fact: "member", answered: true }, "member"], ["member", { fact: "member" }, "member"]]) {
    assert.deepEqual(await goes({ facts: { member, go: go(...needs) } }, { member: "false" }), [], JSON.stringify(needs));
    assert.deepEqual(await goes({ facts: { member, go: go(...needs) } }, { member: "true" }), [{ member: true }], JSON.stringify(needs));
  }
  assert.deepEqual(await goes({ facts: { member, go: go({ fact: "member", answered: true }) } }, { member: "false" }), [{ member: false }]);
  assert.match(problemsOf({ role: "x", facts: { member: { ...member, optional: true }, go: go("member", { fact: "member", answered: true }) }, can: ["go"] })[0]!, /^member is optional, but a no would block/);
});

test("a need can't replace an `either` with the same name", () => {
  const facts = { code: { given: "a code" }, discount: { ask: "the discount", as: "number" } };
  const allowed = { either: [["code"], [{ fact: "discount", atMost: 10 }]], as: "discount" };
  for (const needs of [[allowed, "discount"], ["discount", allowed], [allowed, { fact: "discount", atLeast: 1 }], [allowed, allowed]]) {
    assert.deepEqual(problemsOf({ role: "x", facts: { ...facts, go: go(...needs) }, can: ["go"] }), ["go has two needs called discount"]);
  }
});

test("a condition on the list of a `pick` is refused, because it wouldn't count", () => {
  const facts = { visits: { lookup: "x" }, go: go("visit") };
  const visit = (...needs: unknown[]) => problemsOf({ role: "x", facts: { ...facts, visit: { pick: "x", from: "visits", needs } }, can: ["go"] });
  assert.deepEqual(visit({ fact: "visits", answered: true }), ["visit picks from visits, so visits can't have a condition in its needs"]);
  assert.deepEqual(visit("visits", { fact: "visits", isNot: 1 }), ["visit picks from visits, so visits can't have a condition in its needs"]);
  assert.deepEqual([visit(), visit("visits")], [[], []]);
  const visits = lookup("x", { do: () => choices(["a"], (x) => x) });
  assert.throws(() => pick("which visit", { visits }, { needs: { visits: answered(visits) } }), /pick\("which visit"\) picks from visits, so visits can't have a condition/);
  pick("which visit", { visits }, { needs: { visits } });
});

test("a `given` list can come as JSON, and anything else is refused, because nobody could pick from it", async () => {
  const canceled: unknown[] = [];
  const config: AgentConfig = {
    role: "x", opening: "Hi.", can: ["cancel"],
    facts: { visits: { given: "their visits" }, visit: { pick: "the visit they mean", from: "visits" }, cancel: { act: "cancels a visit", needs: ["visit"], confirm: false, done: "Canceled." } },
  };
  const agent = fromConfig(config, (_, { visit }) => void canceled.push(visit));
  const visits = { choices: [{ value: { id: 1 }, text: "Monday" }, { value: { id: 2 }, text: "Friday" }], note: "only this month" };
  const script = [{ note: { want: "cancel", facts: [{ fact: "visit", value: "Friday", quote: "Friday" }] } }];
  await (await new Stage(agent, { script, options: { given: { visits } } }).begin()).says("Cancel Friday");
  assert.deepEqual(canceled, [{ id: 2 }]);

  const stage = await new Stage(agent, { script, options: { given: { visits: ["Monday"] } } }).begin();
  assert.deepEqual([stage.reply, stage.talk.ignored, stage.errors.map(String)], ["Hi.", ["visits"], ["Error: visits isn't a list, but visit picks from it, so it was ignored"]]);
  assert.throws(() => stage.talk.tell("visits", { choices: ["Monday"] }), /visits isn't a list, but visit picks from it$/);
  stage.talk.tell("visits", null);
  stage.talk.tell("visits", visits);
  await stage.says("Cancel Friday");
  assert.deepEqual(canceled, [{ id: 2 }, { id: 2 }]);
});

test("a text called language isn't taken for the language of the user", () => {
  const knows = { language: { know: "x", text: "x" } };
  assert.deepEqual(problemsOf({ ...table, languages: ["en"], knows }), ["language is used as the name of two different facts"]);
  assert.deepEqual(problemsOf({ ...table, knows }), []);
});

test("an `either` inside another one is refused, and quickly, however deep it is", () => {
  const nested = (depth: number, inside: unknown): unknown => (depth === 0 ? inside : { either: [[nested(depth - 1, inside)]], as: `e${depth}` });
  const problems = problemsOf({ role: "x", facts: { a: { ask: "a" }, go: go(nested(2, "a")) }, can: ["go"] });
  assert.deepEqual(problems, ['facts.go.needs[0].either[0][0] is missing "fact"', 'facts.go.needs[0].either[0][0] has an unknown field, "either"', 'facts.go.needs[0].either[0][0] has an unknown field, "as"']);
  const start = performance.now();
  assert.ok(problemsOf({ role: "x", facts: { a: { ask: "a" }, go: go(nested(60, { fact: "a", atMost: "5" })) }, can: ["go"] }).length > 0);
  assert.ok(performance.now() - start < 1000);
  const inner = either({ a: ask("a") }) as never;
  assert.throws(() => agent({ role: "x", can: { go: act("go", { needs: { outer: either({ inner }) }, confirm: false, do: nothing }) } }), /inner is an either inside another either/);
});

test("a value of a nested schema is only checked once for each shape", () => {
  let checks = 0;
  const shape = { type: "object", required: ["a"], properties: { get a() { checks++; return { $ref: "#/$defs/x" }; } } } as const;
  const schema = { $defs: { x: { anyOf: [shape, { type: "number" }] } }, $ref: "#/$defs/x" } as const;
  const deep = (depth: number): unknown => (depth === 0 ? "wrong" : { a: deep(depth - 1) });
  assert.deepEqual(faults(schema, deep(20)), [`${"a.".repeat(20).slice(0, -1)} has the wrong format`]);
  assert.ok(checks < 100, String(checks));
});

test("a fact called __proto__ is still needed", async () => {
  const config = JSON.parse('{"facts":{"__proto__":{"ask":"whether they are 18","as":"yesNo"},"go":{"act":"go","confirm":false,"needs":["__proto__"]}}}') as object;
  assert.deepEqual(await goes(config, {}), []);
});

test("a condition that the fact can never meet is refused, in data and in code", () => {
  const facts = {
    member, own: { ask: "x", as: { yesNo: ["faulty", "fine"] } }, guests: { ask: "x", as: "number" }, size: { infer: "x", as: { oneOf: ["Large", "Small"] } },
    day: { ask: "x", as: "date" }, time: { ask: "x", as: { time: "de" } }, phone: { ask: "x", as: { phone: "+1" } }, pin: { ask: "x", as: { digits: 4 } },
    mail: { ask: "x", as: "email" }, name: { ask: "x" }, gas: { watch: "x" }, plan: { given: "x" },
  };
  const wrong = (need: object) => problemsOf({ role: "x", facts: { ...facts, go: go(need) }, can: ["go"], always: Object.keys(facts) });
  const cases: [object, string][] = [
    [{ fact: "member", isNot: "yes" }, 'go checks whether member is "yes", but it can only be true or false'],
    [{ fact: "own", is: "faulty" }, 'go checks whether own is "faulty", but it can only be true or false'],
    [{ fact: "gas", is: "no" }, 'go checks whether gas is "no", but it can only be true or false'],
    [{ fact: "guests", is: "4" }, 'go checks whether guests is "4", but it can only be a number'],
    [{ fact: "size", isNot: "large" }, 'go checks whether size is "large", but it can only be "Large" or "Small"'],
    [{ fact: "day", atMost: 5 }, "go checks whether day is at most 5, but it isn't a number"],
    [{ fact: "name", atLeast: 1.5 }, "go checks whether name is at least 1.5, but it isn't a number"],
    [{ fact: "name", is: 5 }, "go checks whether name is 5, but it can only be text"],
    [{ fact: "day", isNot: "tomorrow" }, 'go checks whether day is "tomorrow", but it can only be a day like 2026-12-26'],
    [{ fact: "time", is: "6:30 PM" }, 'go checks whether time is "6:30 PM", but it can only be a time like 18:30'],
    [{ fact: "phone", is: "(312) 555-0100" }, 'go checks whether phone is "(312) 555-0100", but it can only be a phone number like +13125550100'],
    [{ fact: "pin", is: 42 }, "go checks whether pin is 42, but it can only be 4 digits, like 1234"],
    [{ fact: "mail", is: "Ana" }, 'go checks whether mail is "Ana", but it can only be an email address'],
    [{ either: [["day"], [{ fact: "guests", is: "4" }]], as: "e" }, 'go checks whether guests is "4", but it can only be a number'],
  ];
  for (const [need, expected] of cases) assert.deepEqual(wrong(need), [expected]);
  for (const need of [
    { fact: "member", isNot: true }, { fact: "own", is: false }, { fact: "gas", is: false }, { fact: "guests", is: 4 }, { fact: "size", is: "Large" }, { fact: "day", is: "2027-01-14" },
    { fact: "time", is: "18:30" }, { fact: "phone", isNot: "+13125550100" }, { fact: "pin", is: "0042" }, { fact: "mail", is: "ana@example.com" }, { fact: "guests", is: 1e-7 },
    { fact: "name", isNot: null }, { fact: "plan", is: { a: [1] } }, { fact: "plan", atMost: 5 }, { fact: "day", answered: true },
  ]) assert.deepEqual(wrong(need), []);
  const pay = { act: "pay", confirm: "For {guests}?", needs: [{ fact: "guests", is: "4" }] };
  assert.deepEqual(problemsOf({ role: "x", facts: { guests: facts.guests, pay }, can: ["pay"] }), ['pay checks whether guests is "4", but it can only be a number']);
  const guests = ask("how many", { as: number });
  assert.throws(() => agent({ role: "x", can: { go: act("go", { needs: { guests: is(guests, "four" as never) }, confirm: false, do: nothing }) } }), /go checks whether guests is "four", but it can only be a number/);
  assert.deepEqual(problemsOf({ role: "x", facts: { plan: { given: "x" }, go: go({ fact: "plan", is: NaN }) }, can: ["go"] }), ["go compares plan with NaN, which can't be used as a value"]);
});

test("languages and locales that don't exist are refused, in data and in code", () => {
  const speaks = (...languages: string[]) => problemsOf({ ...table, languages, fillers: [], fallback: "Sorry?" });
  assert.deepEqual(speaks("en", "es_ES"), ['languages contains "es_ES", which isn\'t a language tag. Write it like en or es-MX']);
  assert.deepEqual(speaks("en", "es-MX"), []);
  const said = (as: object) => problemsOf({ role: "x", facts: { day: { ask: "x", as } }, can: ["day"] });
  assert.deepEqual(said({ date: "de_DE" }), [`day has the locale "de_DE", which doesn't exist. Write it like de-DE`]);
  assert.deepEqual(said({ time: "x" }), [`day has the locale "x", which doesn't exist. Write it like de-DE`]);
  assert.deepEqual(said({ date: "de-DE" }), []);
  assert.throws(() => agent({ role: "x", can: { day: ask("x", { as: dateIn("de_DE") }) } }), /which doesn't exist/);
});

test("one of a few values can be chosen even if it was written with a space around it", async () => {
  const facts = { area: { ask: "garden or bar", as: { oneOf: ["garden ", "bar"] } }, go: go("area") };
  assert.deepEqual(await goes({ facts }, { area: "garden" }), [{ area: "garden " }]);
});

test("a text in `knows` can be named elsewhere, too", () => {
  const facts = { go: go() };
  for (const menu of ["The menu.", { know: "menu", text: "The menu." }]) {
    const knows = { menu, other: { know: "other", text: "Other.", needs: ["go"] } };
    assert.deepEqual(problemsOf({ role: "x", facts, can: ["go", "menu"], knows }), []);
    assert.deepEqual(problemsOf({ role: "x", facts, can: ["go"], always: ["menu"], knows }), []);
    assert.deepEqual(problemsOf({ role: "x", facts: { go: go("menu") }, can: ["go"], knows }), ["go needs menu, but reference text can't be in needs"]);
    assert.deepEqual(problemsOf({ role: "x", facts, can: ["go"], knows: { menu, other: { know: "x", text: "x", needs: ["menu"] } } }), ["other needs menu, but reference text can't be in needs"]);
  }
});

test("facts and texts can share needs on many levels, but only 100 in a row can need the one before", () => {
  const facts: Record<string, object> = { a0: { ask: "a" }, b0: { ask: "b" } };
  for (let i = 1; i < 20; i++) for (const x of ["a", "b"]) facts[`${x}${i}`] = { lookup: x, needs: [`a${i - 1}`, `b${i - 1}`] };
  const lists: Record<string, object> = { a0: { ask: "a" } };
  for (let i = 1; i < 20; i++) Object.assign(lists, { [`list${i}`]: { lookup: "x", needs: [`a${i - 1}`] }, [`a${i}`]: { pick: "x", from: `list${i}`, needs: [`a${i - 1}`] } });
  const start = performance.now();
  assert.deepEqual(problemsOf({ role: "x", facts, knows: { prices: { know: "prices", text: "$40", needs: ["a19", "b19"] } } }), []);
  assert.deepEqual(problemsOf({ role: "x", facts: lists, can: ["a19"] }), []);
  assert.ok(performance.now() - start < 1000);
  const row = (length: number) => Object.fromEntries(Array.from({ length }, (_, i) => [`f${i}`, i === 0 ? { ask: "a" } : { lookup: "x", needs: [`f${i - 1}`] }]));
  const prices = (after: string) => ({ prices: { know: "prices", text: "$40", needs: [after] } });
  assert.deepEqual(problemsOf({ role: "x", facts: row(99), knows: prices("f98") }), []);
  assert.deepEqual(problemsOf({ role: "x", facts: row(100), knows: prices("f99") }), ["prices is the last of 101 facts in a row that each need the one before. At most 100 in a row are possible"]);
});

test("a changed copy of a built-in kind is a kind of your own", () => {
  const upTo5 = { ...number, read: (written: string) => (Number(written) > 5 ? { problem: "at most 5" } : number.read(written)) };
  for (const kind of [upTo5, { ...yesNo, hint: "yes or no" }, { ...oneOf("a", "b") }]) {
    assert.throws(() => toConfig(agent({ role: "x", can: { guests: ask("how many guests", { as: kind as Kind<unknown> }) } })), /guests has a custom kind/);
  }
  // The checks for a yes or no still know what it is.
  const own = { ...yesNo, hint: "yes or no" };
  assert.throws(() => agent({ role: "x", can: { go: act("go", { needs: { member: ask("x", { as: own, optional: true }) }, confirm: false, do: nothing }) } }), /member is optional, but a no would block/);
  // It can return something else, so conditions on it aren't checked.
  const size: Kind<number> = { ...text, read: () => ({ value: 5, text: "five" }) } as never;
  agent({ role: "x", can: { go: act("go", { needs: { size: atMost(ask("x", { as: size }), 9) }, confirm: false, do: nothing }) } });
  assert.deepEqual(toConfig(agent({ role: "x", can: { guests: ask("how many guests", { as: number }) } })).facts, { guests: { ask: "how many guests", as: "number" } });
});

test("`toConfig` only returns what `fromConfig` accepts", () => {
  const problems = (options: object): readonly string[] => {
    try {
      const config = toConfig(agent({ role: "x", can: { code: ask("the code") }, ...options }));
      assert.deepEqual(problemsOf(JSON.parse(JSON.stringify(config))), []);
      return [];
    } catch (error) {
      if (error instanceof AgentError) return error.problems;
      throw error;
    }
  };
  assert.deepEqual(problems({ pace: { nudges: 12 } }), ["pace.nudges must be 10 or less"]);
  assert.deepEqual(problems({ guidance: [""] }), ["guidance[0] is empty"]);
  assert.deepEqual(problems({ can: { go: act("go", { confirm: false, limit: Infinity, do: nothing }) } }), ["facts.go.limit must be a whole number"]);
  assert.deepEqual(problems({ can: { code: ask("the code", { lasts: 1000 / 3 }) } }), ["facts.code.lasts must be a whole number"]);
  assert.deepEqual(problems({ languages: [] }), []);
});

test("an agent with languages that was made with another copy of the library can be turned into data", async () => {
  const other = await import(new URL("../src/define.ts?another-copy", import.meta.url).href) as typeof import("../src/define.ts");
  const config = toConfig(other.agent({ role: "x", languages: ["en", "es"], fillers: [], fallback: "?", can: { a: other.ask("a", { needs: { language: other.language } }) } }));
  assert.deepEqual(Object.keys(config.facts), ["a"]);
  assert.deepEqual(problemsOf(config), []);
});

test("names that every object has, like `constructor`, aren't taken for facts", () => {
  assert.deepEqual(problemsOf({ ...table, can: ["constructor", "book"] }), ["can refers to constructor, which doesn't exist"]);
  assert.deepEqual(problemsOf(table, { tables: nothing, book: nothing, toString: nothing }), []);
});

test("the `confirm` question of an act isn't lost if the act was made with another copy of the library", async () => {
  const other = await import(new URL("../src/define.ts?another-copy", import.meta.url).href) as typeof import("../src/define.ts");
  assert.notEqual(other.act, act);
  const guests = ask("how many guests", { as: number });
  const book = other.act("book a table", { needs: { guests }, confirm: "For {guests}. Shall I?", do: () => {} });
  const { facts } = toConfig(agent({ role: "You are Robin.", can: { book } }));
  assert.equal((facts!.book as { confirm: unknown }).confirm, "For {guests}. Shall I?");
});
