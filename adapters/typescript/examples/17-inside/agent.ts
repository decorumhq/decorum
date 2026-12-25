/*
 * 17 · Inspecting a conversation
 *
 * A hotel asks guests for feedback after they've checked out. Every conversation is a list of events, and the engine is a
 * pure function of that list, so the log is enough to find out what happened and why. `inspect.ts` runs a conversation
 * and shows what you can get out of its log: `node examples/17-inside/inspect.ts`.
 *
 * New: always, onStep, the log, transcript, replay, explain
 */

import { act, agent, ask, infer } from "../../src/index.ts";

/** A mock of the system that stores the feedback. */
export const makeInbox = () => ({
  feedback: [] as { rating: string; reason: string }[],
  topics: [] as string[],
  async save(rating: string, reason: string) {
    this.feedback.push({ rating, reason });
  },
  async file(topic: string) {
    this.topics.push(topic);
  },
});

export default function makeAgent(inbox = makeInbox()) {
  const rating = ask("how they liked their stay: well, so-so or badly");
  const reason = ask("the reason for that, in their words");
  const topic = infer("what their feedback is about, in one or two words, like: noise");

  // These acts don't need a yes, and guests don't ask for them, so they belong in `always`. Each one runs as soon as it
  // can. If the guest leaves early, that may be never. Anything that has to happen after every conversation belongs in
  // your own code, after `await talk.end()`.
  const save = act("save their feedback", {
    needs: { rating, reason },
    confirm: false,
    do: async ({ rating, reason }) => {
      await inbox.save(rating, reason);
    },
  });
  const file = act("file the feedback under a topic", {
    needs: { save, topic }, // Only after it's been saved.
    confirm: false,
    do: async ({ topic }) => {
      await inbox.file(topic);
    },
  });

  return agent({
    role: "You are Robin, the AI assistant of the Lakeside Hotel. A guest has just checked out, and you ask how it was. You are thankful for criticism, and never defend the hotel.",
    opening: "Hello, this is Robin, the AI assistant of the Lakeside Hotel. How did you like your stay with us?",
    always: { save, file },
    guidance: ["Ask once for the reason. When you have it, thank them and say goodbye."],
  });
}
