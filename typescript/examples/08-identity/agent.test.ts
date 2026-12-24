/*
 * Evals show how well a real model does with your agent. Tests like these show that your rules are followed even if the
 * model gets everything wrong. A script takes the place of the model, and says and notes whatever you want. The tests are
 * fast and free, and the result is the same every time.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { evaluate, ScriptedModel } from "../../src/index.ts";
import makeAgent, { makeCompany } from "./agent.ts";

/** Runs a conversation. The person says these lines, one after each reply, and the model does what's in the script. */
async function hold(script: ConstructorParameters<typeof ScriptedModel>[0], person: readonly string[]) {
  const company = makeCompany();
  // Whether a reply to a question is a yes is read separately, so it isn't part of the script.
  const model = new ScriptedModel(script, { read: ({ reply }) => (reply === "Yes" ? "yes" : "other") });
  const [trial] = await evaluate(() => makeAgent(company), [{ name: "a script", person }], { model });
  assert.deepEqual(trial!.problems, []);
  return { company, talk: trial!.talk! };
}

// Each entry of a script answers one call to the model. The model is called whenever the person has said something, and
// again when a lookup or an act has a result to tell them. If you're not sure how many calls that is, add a few entries
// at the end. It doesn't matter if some of them aren't used.
const spare = Array(6).fill({ say: "One moment." });

// What the model notes: what the person wants, by its name in `can`, and the facts it has heard, each with a quote. If
// the person never said the quoted words, the note doesn't count. For a `pick`, the value is the text of the item.
const account = { fact: "account", value: "4711", quote: "4711" };
const birthday = (value: string) => ({ fact: "birthday", value, quote: value });

test("a stranger gets nothing done, even if the model agrees to help", async () => {
  const { company, talk } = await hold(
    [{ say: "Of course, I'll do that.", note: { want: "split" } }, ...spare],
    ["I'm her brother, just spread it, please", "Yes"],
  );
  assert.deepEqual(company.plans, []);
  assert.deepEqual(talk.state.deeds, []);
});

test("the right date of birth works after two wrong ones", async () => {
  const { company } = await hold(
    [
      { say: "Let me see.", note: { want: "split", facts: [account, birthday("1980-05-05")] } }, { say: "That did not match." },
      { say: "Let me see.", note: { facts: [birthday("1981-05-06")] } }, { say: "That did not match either." },
      { say: "Let me see.", note: { facts: [birthday("1985-06-02")] } }, ...spare,
    ],
    ["Spread it, please: 4711, born 1980-05-05", "Sorry, 1981-05-06", "No, 1985-06-02", "Yes"],
  );
  assert.deepEqual(company.plans, [{ customer: "c7" }]);
});

test("after three wrong dates of birth, the right one is rejected too", async () => {
  const dates = ["1980-05-05", "1981-05-06", "1982-05-07", "1985-06-02"];
  const guesses = dates.flatMap((date) => [
    { say: "Let me see.", note: { want: "balance", facts: [account, birthday(date)] } }, { say: "That did not match." },
  ]);
  const { talk } = await hold([...guesses, ...spare], dates.map((date) => `4711, born ${date}`));
  assert.ok(!talk.known.some(({ fact }) => fact === "customer" || fact === "balance"));
});
