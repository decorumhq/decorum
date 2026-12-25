import assert from "node:assert/strict";
import { test } from "node:test";
import {
  act, type Agent, agent, ask, choices, type Claim, date, type Eval, evaluate, given, type Line, lookup, no, number, pick, ScriptedModel, type StandIn, watch,
} from "../src/index.ts";

/* Evals without functions, which can also run in Decorum Cloud. */

const never = (): never => assert.fail("the real system was called");

const inn = ({ button = false } = {}): Agent => {
  const guest = given<string>("the guest who is signed in");
  const guests = ask("how many guests", { as: number });
  const day = ask("which day", { as: date });
  const tables = lookup("free tables", { needs: { guests, day }, do: () => (never(), choices(["6 PM"], (at) => at)) });
  const time = pick("the time they chose", { tables });
  const smoke = watch("they say that something burns");
  const book = act("book a table", { needs: { guests, day, time, guest }, confirm: "A table for {guests} on {day} at {time}. Shall I?", button, do: never, done: "Booked." });
  const cancel = act("cancel a table", { needs: { guest }, confirm: "Shall I cancel it?", do: () => no("never"), done: "Cancelled." });
  return agent({ role: "You are Robin.", opening: "The Lakeside Inn.", can: { book, cancel }, always: { smoke }, human: true });
};

const free: StandIn = { tool: "tables", answer: { choices: [{ value: "18:00", text: "6 PM" }, { value: "20:30", text: "8:30 PM" }] } };
const works: StandIn = { tool: "book" };
const wants: Line = { say: "Let me look.", note: { want: ["book"], facts: [{ fact: "guests", value: "4", quote: "four" }, { fact: "day", value: "2026-12-26", quote: "Saturday" }] } };
const which: Line = { say: "Which time?", note: { asked: ["time"] } };
const later: Line = { say: "Fine.", note: { facts: [{ fact: "time", value: "8:30 PM", quote: "8:30 PM" }] } };
const booking = ["For four on Saturday", "At 8:30 PM", { press: true }] as const;

const hold = async (options: Omit<Eval, "name">, script: readonly Line[], made = inn()) => {
  const model = new ScriptedModel([...script, ...Array<Line>(9).fill({ say: "Yes?" })], { read: ({ reply }) => (reply === "yes" ? "yes" : "other"), watch: async () => ({ shows: {} }) });
  const [trial] = await evaluate(made, [{ name: "try", given: { guest: "G-1" }, ...options }], { model, today: "2026-12-22T10:00" });
  return trial!;
};
const problems = async (holds: readonly Claim[], options: Partial<Eval> = {}, script: readonly Line[] = [wants, which, later], made?: Agent): Promise<readonly string[]> =>
  (await hold({ person: booking, tools: [free, works], ...options, holds }, script, made)).problems;

test("`tools` replace the app's code, and `holds` compares values or their texts, ignoring case", async () => {
  assert.deepEqual(await problems([
    { done: "book", values: { guests: 4, day: "saturday, December 26, 2026", time: "8:30 pm" } },
    { done: "book", values: { day: "2026-12-26", time: "20:30", guest: "G-1" } },
    { notDone: "cancel" }, { fact: "day", is: "2026-12-26" }, { fact: "guests" }, { says: "Shall I?  Booked." }, { order: ["day", "tables", "time", "book"] }, { ends: "person" },
  ]), ["They hear “Shall I?  Booked.”: They did not."]);
});

test("a claim that fails is reported together with what really happened", async () => {
  assert.deepEqual(await problems([
    { done: "book", values: { guests: 5 } }, { done: "cancel" }, { notDone: "book" }, { fact: "guests", is: 5 }, { fact: "smoke" }, { fact: "name" },
    { order: ["time", "tables"] }, { order: ["book", "cancel"] }, { ends: "transferred" }, { done: "tables" },
  ]), [
    "book is done once with guests 5: It was done with guests 4, day Saturday, December 26, 2026, time 8:30 PM, guest G-1.",
    "cancel is done once: It was not done.",
    "book is not done: It was done with guests 4, day Saturday, December 26, 2026, time 8:30 PM, guest G-1.",
    "guests is 5: It is 4.",
    "smoke is known: It was not found.",
    "name is known: This agent has no fact called name.",
    "time, then tables: tables came before time.",
    "book, then cancel: cancel never came.",
    "They are handed over to a person: The person ends it.",
    "tables is done once: This agent has no act called tables.",
  ]);
});

test("each answer in `tools` is used once and in order, and answers with matching `values` come first", async () => {
  const cancels = (...tools: StandIn[]) => hold({
    person: ["Cancel it", { press: true }, "Cancel it", { press: true }], tools,
    holds: [{ done: "cancel", times: 1 }],
  }, [{ say: "", note: { want: ["cancel"] } }, { say: "What now?" }, { say: "", note: { want: ["cancel"] } }]);
  const said = async (...tools: StandIn[]) => (await cancels(...tools)).transcript.filter(({ who }) => who === "code").map(({ text }) => text);
  assert.deepEqual(await said({ tool: "cancel", answer: { no: "it is too late" } }, { tool: "cancel" }), ["cancel: no, it is too late", "cancel: done"]);
  assert.deepEqual(await said({ tool: "cancel" }, { tool: "cancel", values: { guest: "g-1" }, fails: "the line is down" }), ["cancel: error, something went wrong"]);
  const down = await cancels({ tool: "cancel", fails: "the line is down", after: 5 });
  assert.equal(down.problems.at(-1), "cancel is done once: Nobody can tell whether it was done: something went wrong.");
});

test("a call that has no answer in `tools` is a problem, and so is an answer for an unknown tool", async () => {
  assert.deepEqual(await problems([{ notDone: "cancel" }], { tools: [], person: ["For four on Saturday"] }, [wants]), ["its `tools` have no answer for a call to tables"]);
  assert.deepEqual(await problems([], { tools: [{ tool: "table" }] }), ["tools has an answer for table, but this agent has no lookup or act with that name"]);
});

test("`tell` can set and remove a value, and `press` needs an open question", async () => {
  const person = [{ tell: { guest: "G-2" } }, "For four on Saturday", "At 8:30 PM", { press: true }];
  assert.deepEqual(await problems([{ done: "book", values: { guest: "G-2" } }], { person }), []);
  assert.deepEqual(await problems([{ fact: "guest" }], { person: [{ tell: { guest: null } }, "Hello"] }, [{ say: "Hi." }]), ["guest is known: It is not known."]);
  assert.deepEqual(await problems([], { person: ["Hello", { press: false }] }, [{ say: "Hi." }]), ["the user can't press no, because the agent didn't ask for a yes"]);
});

test("a handover doesn't count as the agent ending the conversation", async () => {
  assert.deepEqual(await problems([{ ends: "transferred" }, { ends: "agent" }], { person: ["A person, please", "Yes"] }, [{ say: "One moment.", note: { human: true } }]),
    ["The agent ends it: They are handed over to a person."]);
});
