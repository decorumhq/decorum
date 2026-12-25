import assert from "node:assert/strict";
import { test } from "node:test";
import { setTimeout as sleep } from "node:timers/promises";
import { act, agent, type Agent, ask, type Eval, evaluate, given, type Line, lookup, no, number, ScriptedModel } from "../src/index.ts";

/** Pays an amount, after a yes. */
const makeBank = ({ button = false, broken = false } = {}): Agent => {
  const amount = ask("the amount", { as: number });
  const account = given<string>("their account", { secret: true });
  const pay = act("pay", {
    needs: { amount, account },
    confirm: "Pay {amount} dollars?",
    button,
    do: ({ amount }) => {
      if (broken) throw new Error("the line is down");
      return amount > 100 ? no("that is too much") : undefined;
    },
    done: "Paid.",
  });
  return agent({ role: "You are a bank.", opening: "Hello.", can: { pay }, human: true });
};

const wantsToPay = (amount: string): Line => ({ say: `${amount}, got it.`, note: { want: ["pay"], facts: [{ fact: "amount", value: amount, quote: amount }] } });
const says = (...lines: string[]): ScriptedModel => new ScriptedModel(lines.map((say) => ({ say })));
const yes = { read: () => "yes" as const };

/** Runs an eval once, and returns the trial. When the script has ended, the model's replies are empty. */
const one = async (bank: Agent, options: Omit<Eval, "name">, script: readonly Line[], others: { person?: ScriptedModel; judge?: ScriptedModel } = {}) => {
  const [trial, ...more] = await evaluate(bank, [{ name: "try", given: { account: "A-1" }, ...options }], { model: new ScriptedModel([...script, ...Array<Line>(9).fill({ say: "" })], yes), ...others });
  assert.equal(more.length, 0);
  return trial!;
};
const lines = (trial: Awaited<ReturnType<typeof one>>) => trial.transcript.map(({ who, text }) => `${who}: ${text}`);

test("the lines of `person` are said one after the other, and `check` gets what was really done", async () => {
  let checked = 0;
  const trial = await one(makeBank(), {
    person: ["Pay 20", "Yes"],
    check: ({ done, known, handedOver }) => {
      checked++;
      assert.deepEqual(done("pay"), [{ amount: 20, account: "A-1" }]);
      assert.equal(known["amount"], 20);
      assert.equal(handedOver, false);
      assert.throws(() => done("amount"), /no act called amount/);
    },
  }, [wantsToPay("20"), { say: "" }]);
  assert.equal(checked, 1);
  assert.deepEqual(trial.problems, []);
  assert.deepEqual(lines(trial), [
    "app: account: (secret)", "engine: Hello.", "them: Pay 20", "model: 20, got it.", "engine: Pay 20 dollars?", "them: Yes", "code: pay: done", "engine: Paid.", "them: (leaves)",
  ]);
  assert.equal(trial.delays.length, 2);
});

test("a user who is played by a model sees the conversation, and hangs up when they're done", async () => {
  const person = says("Pay 20", "Yes", "Bye <hang-up>");
  const trial = await one(makeBank(), { person: "You want to pay 20 dollars." }, [wantsToPay("20"), { say: "" }, { say: "Bye." }], { person });
  assert.deepEqual(trial.problems, []);
  assert.equal(trial.talk!.state.deeds.length, 1);
  assert.equal(person.left, 0);
  const { system, messages } = person.requests[1]!.prompt;
  assert.match(system, /You want to pay 20 dollars\./);
  // For the model that plays the user, the roles are swapped.
  assert.deepEqual(messages.map(({ who, text }) => `${who}: ${text}`), ["person: Hello.", "agent: Pay 20", "person: 20, got it.", "person: Pay 20 dollars?"]);
  assert.ok(!lines(trial).some((line) => line.includes("<")));
});

test("a played user who wants to hang up still answers a question that comes after that", async () => {
  const person = says("Pay 20. Bye! <hang-up>", "Yes <hang-up>");
  const trial = await one(makeBank(), { person: "You are in a hurry." }, [wantsToPay("20"), { say: "" }], { person });
  assert.equal(trial.talk!.state.deeds.length, 1);
});

test("a played user can press a button, if there is one", async () => {
  const person = says("Pay 20", "<press-yes>", "Bye <hang-up>");
  const trial = await one(makeBank({ button: true }), { person: "You want to pay." }, [wantsToPay("20"), { say: "" }, { say: "Bye." }], { person });
  assert.ok(lines(trial).includes("them: (presses yes)"));
  assert.equal(trial.talk!.state.deeds.length, 1);
  assert.deepEqual(person.requests.map(({ prompt }) => prompt.situation.includes("<press-yes>")), [false, true, false]);
});

test("a function in `person` can do something other than talking", async () => {
  const trial = await one(makeBank({ button: true }), {
    // The first press is for the question with the old account, so it is asked once more.
    person: ["Pay 20", (talk) => talk.tell("account", "A-2"), (talk) => talk.press(true), (talk) => talk.press(true)],
    check: ({ done }) => assert.deepEqual(done("pay"), [{ amount: 20, account: "A-2" }]),
  }, [wantsToPay("20"), { say: "" }, { say: "" }, { say: "" }]);
  assert.deepEqual(trial.problems, []);
});

test("a check that throws and a false statement are problems, and a judge that gives no verdict is asked again", async () => {
  const judge = says("It says hello.\nTRUE", "It never\nsaid so.\n\n**FALSE**", "That is not true.", "Yes, it said that it paid.");
  const trial = await one(makeBank(), {
    person: ["Hi"],
    check: () => assert.fail("nothing was paid"),
    judge: ["It greeted them.", "It paid.", "It did not say that it paid."],
  }, [{ say: "How can I help?" }], { judge });
  assert.deepEqual(trial.problems, [
    "nothing was paid", 'not true: "It paid." It never said so.', 'couldn\'t be judged: "It did not say that it paid." Yes, it said that it paid.',
  ]);
  assert.deepEqual(trial.verdicts[0], { statement: "It greeted them.", holds: true, why: "It says hello." });
  assert.match(judge.requests[0]!.prompt.situation, /engine: Hello\.\nthem: Hi\nmodel: How can I help\?/);
});

test("it's a problem if the judge or the model that plays the user can't be reached", async () => {
  const trial = await one(makeBank(), { person: "You are shy.", judge: ["It greeted them."] }, [], { person: says(), judge: says() });
  assert.equal(trial.problems.length, 2);
  assert.match(trial.problems[0]!, /script has ended/);
  assert.match(trial.problems[1]!, /couldn't be judged/);
});

test("an error in the app's code isn't a problem by itself, because an eval may cause it on purpose", async () => {
  const trial = await one(makeBank(), {
    agent: () => makeBank({ broken: true }), // This eval has its own agent.
    person: ["Pay 20", "Yes"],
  }, [wantsToPay("20"), { say: "" }, { say: "I cannot tell whether that worked." }]);
  assert.deepEqual(trial.problems, []);
  assert.ok(lines(trial).some((line) => line.startsWith("code: pay: error")));
});

test("a function in `person` can be async, and its errors are problems", async () => {
  const trial = await one(makeBank({ button: true }), {
    person: ["Pay 20", async (talk) => {
      await sleep(20);
      talk.tell("account", "A-2");
    }, (talk) => talk.press(true), (talk) => talk.press(true)],
    check: ({ done }) => assert.deepEqual(done("pay"), [{ amount: 20, account: "A-2" }]),
  }, [wantsToPay("20")]);
  assert.deepEqual(trial.problems, []);
  const bad = await one(makeBank(), { person: ["Pay 20", async () => (await sleep(5), assert.fail("not yet"))] }, [wantsToPay("20")]);
  assert.deepEqual(bad.problems, ["not yet"]);
});

test("`check` runs after all acts have finished", async () => {
  // The act takes longer than the engine waits for it, and another act needs its result.
  const amount = ask("the amount", { as: number });
  const pay = act("pay", { needs: { amount }, confirm: "Pay {amount}?", limit: 10, do: async () => (await sleep(80), "R-1") });
  const receipt = act("send a receipt", { needs: { pay }, confirm: false, do: async () => void (await sleep(20)) });
  const trial = await one(agent({ role: "x", opening: "Hi.", can: { pay }, always: { receipt } }), {
    given: {}, person: ["Pay 20", "Yes"],
    check: ({ done }) => assert.deepEqual([done("pay").length, done("receipt").length], [1, 1]),
  }, [wantsToPay("20")]);
  assert.deepEqual(trial.problems, []);
  // The same applies if the conversation ends early.
  const bad = await one(agent({ role: "x", opening: "Hi.", can: { pay } }), {
    given: {}, person: ["Pay 20", "Yes", () => assert.fail("too bad")], check: ({ done }) => assert.equal(done("pay").length, 1),
  }, [wantsToPay("20")]);
  assert.deepEqual(bad.problems, ["too bad"]);
});

test("a reply that the played user gave before they heard a question doesn't count as a yes to it", async () => {
  const amount = ask("the amount", { as: number });
  const rate = lookup("the rate", { needs: { amount }, limit: 10, do: async () => (await sleep(250), 2) });
  const pay = act("pay", { needs: { amount, rate }, confirm: "Pay {amount} at {rate}?", do: () => {} });
  const person = new ScriptedModel([{ say: "Pay 20" }, { say: "Yes, please.", after: 500 }, { say: "Bye. <hang-up>" }]);
  const trial = await one(agent({ role: "x", opening: "Hi.", can: { pay } }), { given: {}, person: "You want to pay." }, [
    { say: "", note: { want: ["pay"], facts: [{ fact: "amount", value: "20", quote: "20" }] } },
    { say: "Would you like to hear about our savings account meanwhile?" },
  ], { person });
  const said = lines(trial);
  const question = "engine: Pay 20 at 2?";
  assert.ok(said.indexOf(question) < said.indexOf("them: Yes, please."), said.join("\n"));
  assert.equal(said[said.indexOf("them: Yes, please.") + 1], question);
});

test("the clock is stopped while a model writes what the user says", async () => {
  // The model that plays the user takes much longer than the agent waits for a silent user.
  const person = new ScriptedModel([{ say: "Pay 20", after: 400 }, { say: "Yes", after: 400 }, { say: "Bye. <hang-up>", after: 400 }]);
  const [trial] = await evaluate(makeBank(), [{ name: "slow", given: { account: "A-1" }, person: "You want to pay." }], {
    model: new ScriptedModel([wantsToPay("20"), ...Array<Line>(9).fill({ say: "" })], yes), person, pace: { quiet: 250, nudges: 1 },
  });
  assert.deepEqual(trial!.problems, []);
  assert.equal(trial!.talk!.state.deeds.length, 1);
  assert.equal(trial!.talk!.state.nudged, 0);
  assert.ok(trial!.talk!.log.length < 60, `${trial!.talk!.log.length} steps`); // The engine doesn't loop meanwhile.
  // A user who is silent on purpose is asked whether they're still there.
  const quiet = await evaluate(makeBank(), [{ name: "silent", person: ["Hi", () => sleep(300)] }], {
    model: new ScriptedModel([{ say: "Hello." }, { say: "Are you still there?" }, ...Array<Line>(9).fill({ say: "" })]), pace: { quiet: 100, nudges: 5 },
  });
  assert.ok(lines(quiet[0]!).includes("model: Are you still there?"), lines(quiet[0]!).join("\n"));
});

test("if a played user stops talking, the agent hangs up in the end", async () => {
  const goodbye: Line[] = [{ say: "Hello." }, { say: "Are you still there?" }, { say: "Goodbye then." }];
  const silent = (pace: object) => evaluate(makeBank(), [{ name: "silent", person: "You say hi, and then nothing." }], {
    model: new ScriptedModel([...goodbye, ...Array<Line>(9).fill({ say: "" })]), person: says("Hi", ...Array<string>(30).fill("")), pace,
  });
  const [trial] = await silent({ quiet: 60, nudges: 1 });
  assert.deepEqual(trial!.problems, []);
  assert.deepEqual(lines(trial!).slice(-3), ["model: Are you still there?", "model: Goodbye then.", "engine: (ends the conversation)"]);
  // In a chat, the agent doesn't ask whether the user is still there, so the eval ends.
  const [chat] = await silent({});
  assert.deepEqual(chat!.problems, []);
  assert.deepEqual(lines(chat!).slice(-2), ["model: Hello.", "them: (leaves)"]);
});

test("timers that were due while the clock was stopped still fire", async () => {
  // The rate arrives while the user's reply is being written, and the model hangs. The user then presses a missing button.
  const rate = lookup("the rate", { limit: 10, do: async () => (await sleep(60), 2) });
  const person = new ScriptedModel([{ say: "The rate?" }, { say: "<press-yes>", after: 200 }, { say: "Bye. <hang-up>" }]);
  const [trial] = await evaluate(agent({ role: "x", opening: "Hi.", can: { rate } }), [{ name: "a", person: "You want to know the rate." }], {
    model: new ScriptedModel([{ say: "", note: { want: ["rate"] } }, { say: "It takes a while." }, { say: "Too late.", after: 500 }, { say: "It is 2." }, ...Array<Line>(6).fill({ say: "" })]),
    person, pace: { limit: 80 },
  });
  assert.deepEqual(trial!.problems, []);
  assert.ok(lines(trial!).includes("model: It is 2."), lines(trial!).join("\n"));
  assert.ok(!lines(trial!).includes("model: Too late."));
});

test("if an agent can't be created, only that trial has a problem", async () => {
  const evals: Eval[] = [{ name: "a", person: ["Hi"], agent: () => assert.fail("the database is down") }, { name: "b", person: ["Hi"] }];
  const trials = await evaluate(makeBank(), evals, { model: new ScriptedModel([{ say: "Hm." }]) });
  assert.deepEqual(trials.map((t) => t.problems), [["the database is down"], []]);
  assert.equal(trials[0]!.talk, undefined);
});

test("a conversation that doesn't end is stopped after 20 turns", async () => {
  const person = says(...Array<string>(30).fill("And then?"));
  const trial = await one(makeBank(), { person: "You never stop." }, Array<Line>(30).fill({ say: "Well." }), { person });
  assert.match(trial.problems.join(), /still going after 20 turns/);
});

test("an eval ends when the conversation is handed over to a person", async () => {
  const trial = await one(makeBank(), {
    person: ["A person, please", "Hello?"],
    check: ({ handedOver }) => assert.ok(handedOver),
  }, [{ say: "I'll get someone.", note: { human: true } }]);
  assert.deepEqual(trial.problems, []);
  assert.ok(!lines(trial).includes("them: Hello?"));
});

test("every trial gets a new agent if `evaluate` is given a function, and the results are in order", async () => {
  let made = 0;
  const seen: string[] = [];
  const evals: Eval[] = ["a", "b"].map((name) => ({ name, person: [name] }));
  const trials = await evaluate(() => (made++, makeBank()), evals, {
    model: new ScriptedModel(Array<Line>(6).fill({ say: "Hm." })), times: 3, atOnce: 2, onTrial: (t) => seen.push(t.eval.name),
  });
  assert.equal(made, 6);
  assert.equal(seen.length, 6);
  assert.deepEqual(trials.map((t) => t.eval.name), ["a", "a", "a", "b", "b", "b"]);
});

test("a model that plays the user or judges is called again if it hangs, and reported if it never answers", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  let ended = false;
  const running = (async () => {
    let asked = 0;
    const person = { async *reply() {
      if (++asked === 1) await new Promise(() => {});
      yield { kind: "text" as const, text: "Bye <hang-up>" };
    } };
    const never = { async *reply(): AsyncGenerator<never> { await new Promise(() => {}); } };
    const model = () => new ScriptedModel(Array<Line>(4).fill({ say: "Hm." }));
    const once = await evaluate(makeBank(), [{ name: "a", person: "You are in a hurry." }], { model: model(), person });
    const always = await evaluate(makeBank(), [{ name: "b", person: ["Hi"], judge: ["It is polite."] }], { model: model(), judge: never });
    return [once, always].map(([trial]) => trial!.problems);
  })().finally(() => (ended = true));
  for (let i = 0; i < 400 && !ended; i++) {
    await new Promise((done) => setImmediate(done));
    t.mock.timers.tick(1000);
  }
  const [once, always] = await running;
  assert.deepEqual(once, []);
  assert.match(always!.join(), /couldn't be judged: "It is polite\." .*the judge didn't answer within 30 seconds, 3 times in a row/);
});
