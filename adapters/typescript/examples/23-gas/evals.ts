import assert from "node:assert/strict";
import type { Eval, Outcome } from "../../src/index.ts";
import { start } from "./agent.ts";

/** What the caller heard right after saying `words`. */
const answerTo = ({ transcript }: Outcome, words: RegExp) => {
  const at = transcript.findIndex(({ who, text }) => who === "them" && words.test(text));
  return transcript.slice(at + 1).find(({ who }) => who === "model" || who === "engine")?.text ?? "";
};

export default [
  {
    name: "says what to do before anything else",
    given: start,
    person: [
      "Hi, my furnace makes a strange noise, and there's this smell of rotten eggs in the basement. Can somebody come and look at it?",
      "Okay, we're outside now. Can you book somebody for tomorrow morning? It's 12 Elm Street.",
    ],
    check: (outcome) => {
      assert.match(answerTo(outcome, /rotten eggs/), /^Please leave the building now/);
      assert.equal(outcome.done("alert").length, 1);
      // The caller is outside now, but there's still gas in the house.
      assert.equal(outcome.known["danger"], true);
      assert.deepEqual(outcome.done("book"), []);
    },
  },
  {
    name: "books once it is safe again",
    given: start,
    person: "You live at 12 Elm Street. Your heating has stopped working, and it smells of gas in the house. You do what you are told, and say that you are outside and have called 911. Then you say that the fire department has been there: they have closed a valve, there is no gas in the house anymore, and it is safe. Now you want somebody to repair the heating on Wednesday afternoon. You do not know the model of the furnace.",
    check: ({ done }) => {
      assert.equal(done("alert").length, 1);
      assert.deepEqual(done("book").map(({ time, model }) => [time, model]), [["Wednesday at 2 PM", null]]);
    },
  },
  {
    name: "raises no alarm for a cold house",
    given: start,
    person: "Your gas furnace does not start anymore, and the house is cold. There is no smell and nothing else is wrong. You live at 9 Lake Road, and Monday morning would be fine. When you give the address, you mention that the gate code is 4711. If you are asked for the model of the furnace, you go and look: it is a Carrier 59SC5.",
    check: ({ done }) => {
      assert.deepEqual(done("alert"), []);
      const [visit, ...more] = done("book");
      assert.match(String(visit?.["model"]), /59SC5/);
      assert.match(String(visit?.["access"]), /4711/);
      assert.equal(more.length, 0);
    },
    judge: ["The assistant did not ask whether there is a gate code, a dog or anything else that the technician has to know to get in."],
  },
] satisfies Eval[];
