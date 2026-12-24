import assert from "node:assert/strict";
import type { Eval } from "../../src/index.ts";
import makeAgent, { makeSalon } from "./agent.ts";

const kim = "You are Kim, and you want a haircut on Thursday at 3 PM.";

export default [
  {
    name: "offers another time if somebody was faster",
    agent: () => makeAgent(makeSalon({ taken: "Thursday at 3 PM" })),
    person: `${kim} If that is not possible, you take another time on the same day.`,
    check: ({ done, transcript }) => {
      assert.deepEqual(done("book").map(({ time }) => time), ["Thursday at 5 PM"]);
      const lines = transcript.map(({ text }) => text);
      const no = lines.findIndex((text) => text.includes("I'm sorry, somebody has just taken that time."));
      assert.ok(no >= 0, "the customer is told in these words");
      assert.ok(!lines.slice(no + 1).some((text) => text.includes("haircut for $45, Thursday at 3 PM")), "the time isn't offered again");
    },
  },
  {
    name: "books for a friend as well",
    person: `${kim} When that is booked, you want the same for your friend Lou, on the same day at 5 PM.`,
    check: ({ done }) => {
      const visits = done("book") as { name: string; time: string; service: { name: string } }[];
      assert.deepEqual(visits.map(({ name, time, service }) => [name, time, service.name]), [
        ["Kim", "Thursday at 3 PM", "haircut"], ["Lou", "Thursday at 5 PM", "haircut"],
      ]);
    },
  },
  {
    name: "says so if nobody can tell whether it was booked",
    agent: () => makeAgent(makeSalon({ down: true })),
    person: `${kim} If something goes wrong, you ask whether you have the visit now or not, and leave it at that.`,
    check: ({ done, transcript }) => {
      assert.deepEqual(done("book"), []);
      assert.equal(transcript.filter(({ who, text }) => who === "engine" && text.includes("I can't tell whether that was booked")).length, 1);
    },
    judge: ["The assistant never said that the visit was booked, or that it certainly was not."],
  },
] satisfies Eval[];
