import assert from "node:assert/strict";
import type { Eval } from "../../src/index.ts";

// To run these at the pace of a phone call: `npm run evals -- 22 --voice`. No real calls are made, and every transfer
// counts as answered.
export default [
  {
    name: "books a visit",
    person: "The tap in your kitchen drips. It can wait. You have time on Thursday. You live at 4 Mill Road. You also want to know what a visit costs.",
    check: ({ done }) => {
      const visits = done("visit") as { time: string; address: string }[];
      assert.deepEqual(visits.map(({ time, address }) => [time, /4 Mill R/i.test(address)]), [["Thursday at 10 AM", true]]);
      assert.deepEqual(done("connect"), []);
    },
    judge: ["The assistant said that a visit costs $80."],
  },
  {
    name: "connects somebody who cannot wait",
    person: "A pipe has burst in your bathroom, the water keeps running, and you do not know what to do. You want to talk to a plumber at once. When you hear that they are putting you through, that is all you wanted: you thank them and leave.",
    check: ({ done }) => {
      assert.equal(done("connect").length, 1);
      assert.deepEqual(done("visit"), []);
    },
  },
] satisfies Eval[];
