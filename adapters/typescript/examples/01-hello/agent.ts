/*
 * 01 · A museum guide that answers questions
 *
 * This is about as small as an agent gets: a role, an opening line, and some information it can answer questions with.
 *
 * New: agent, role, opening, knows
 */

import { agent } from "../../src/index.ts";

export default agent({
  // Who the agent is. This goes into the prompt, so write it as if you're talking to the model: "You are …".
  role: "You are Robin, the AI guide of the Harbor Museum. You are cheerful and brief.",

  // The first thing it says, word for word.
  opening: "Hello, this is Robin, the AI guide of the Harbor Museum. What would you like to know?",

  // Everything it knows about the museum. If a visitor asks for something that isn't here, it should say that it doesn't
  // know. That instruction is built in, along with a few others on how to hold a conversation.
  knows: {
    hours: "Open Tuesday to Sunday, 10 AM to 6 PM. Closed on Mondays.",
    tickets: "Adults $12, children under 12 free. Tickets are sold at the door.",
    café: "On the top floor, with a view of the harbor.",
  },
});
