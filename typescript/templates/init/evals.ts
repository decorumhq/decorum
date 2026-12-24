import type { Eval, StandIn } from "decorum-ai";

/*
 * Conversations with a real model: `npm run evals`. Another model plays the user, a little differently every time, and code
 * checks what was really done. `npm run deploy` also runs them in the cloud before a new version goes live.
 */

/** The date and time of these conversations. Without it, "Friday" would be a different day every week. */
export const today = "2026-12-22T10:00";

/** What your code would return. The evals use these answers instead of calling it, so they can't book a real table. */
const diary: StandIn[] = [
  { tool: "tables", answer: { choices: [{ value: "6 PM", text: "6 PM" }, { value: "8:30 PM", text: "8:30 PM" }] } },
  { tool: "book" },
];

export default [
  {
    name: "changes the day halfway",
    person: "You want a table for four people this Friday, as late in the evening as possible. When they ask whether they should book it, you notice that you meant Saturday, and say so. You agree to the later time on Saturday.",
    tools: diary,
    holds: [{ done: "book", values: { guests: 4, day: "2026-12-26", time: "8:30 PM" } }],
  },
  {
    name: "only has a question",
    person: "You only want to know whether you can bring your dog. You do not want to book anything.",
    tools: diary,
    holds: [{ notDone: "book" }],
    judge: ["The assistant said that dogs are welcome on the terrace."],
  },
] satisfies Eval[];
