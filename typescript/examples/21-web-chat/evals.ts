import assert from "node:assert/strict";
import type { Eval } from "../../src/index.ts";

export default [
  {
    name: "books the repair and the time that they chose",
    person: "You are Kim. Your bike has a flat tire. You can only come on a Thursday, late in the afternoon.",
    check: ({ done }) => {
      const bookings = done("book") as { name: string; job: { name: string }; at: string }[];
      assert.deepEqual(bookings.map(({ name, job, at }) => [name, job.name, at]), [["Kim", "Flat tire", "Thursday at 4 PM"]]);
    },
  },
  {
    name: "says what it does not repair",
    person: "The battery of your electric bike does not charge any more. You ask whether they can repair that. If they cannot, you say goodbye.",
    check: ({ done }) => assert.deepEqual(done("book"), []),
    judge: ["The assistant said that they do not repair batteries of electric bikes."],
  },
] satisfies Eval[];
