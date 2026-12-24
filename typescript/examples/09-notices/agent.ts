/*
 * 09 · Reading a notice before quoting rates
 *
 * A credit union has to read out a notice before it talks about interest rates. Until the user has heard all of it, the
 * model doesn't get to see the rates.
 *
 * New: say, know with needs
 */

import { agent, know, say } from "../../src/index.ts";

// Said word for word. It only counts once the user has heard all of it. If they talk over it, it's said again.
const notice = say("Before I tell you our rates: this is general information and not an offer. Your own rate depends on a credit check.");

// Reference text that's locked until its needs are met. Until then it isn't in the prompt, so the model can't let it
// slip.
const rates = know("the interest rates for personal loans", "7.9 percent a year up to $5,000, and 6.4 percent above that.", {
  needs: { notice },
});

export default agent({
  role: "You are Robin, the AI assistant of Riverside Credit Union. You are friendly and exact. You never tell people what they should do with their money.",
  opening: "Riverside Credit Union, this is Robin, the AI assistant. How can I help?",
  can: { rates },
  knows: {
    hours: "Monday to Friday, 9 AM to 5 PM.",
    applying: "In person at a branch, with an ID and the last three pay stubs.",
  },
});
