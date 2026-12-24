/*
 * 14 · Handling timeouts and errors
 *
 * A taxi company's dispatch system can be slow, go down, or fail halfway through a booking. The engine keeps the
 * conversation going, and if it isn't clear whether a taxi was booked, it says so. `outage.ts` shows what happens when a
 * model doesn't respond or your own server crashes.
 *
 * New: limit, errors, unsure, again, fallback, and in outage.ts several models with a fallback, and resume
 */

import { act, agent, ask, choices, lookup, pick } from "../../src/index.ts";

/** A mock of a taxi company's dispatch. You can make it slow or take it down. */
export const makeDispatch = (trouble: { slow?: boolean; down?: boolean } = {}) => ({
  booked: new Map<string, { pickup: string; time: string }>(),
  async cars(_pickup: string) {
    // This is longer than the `limit` of the lookup below, so the lookup gives up on it.
    if (trouble.slow) await new Promise((done) => setTimeout(done, 20_000).unref());
    return ["in 5 minutes", "in 20 minutes"];
  },
  async book(key: string, pickup: string, time: string) {
    if (trouble.down) throw new Error("the connection was lost"); // The taxi may have been booked before that, or not.
    this.booked.set(key, { pickup, time }); // Sending the same request again doesn't book a second taxi.
  },
});

export default function makeAgent(dispatch = makeDispatch()) {
  const pickup = ask("the address where the taxi should pick them up");

  const cars = lookup("when a taxi can be there", {
    needs: { pickup },
    wait: "I'm checking which cars are near you.",
    // In milliseconds, for one attempt. The default is 30 seconds in a chat and 15 on the phone. It's safe to repeat a
    // lookup, so the engine tries three times. After that the lookup has failed, and the model tells the caller. If an
    // answer still arrives later, it's used.
    limit: 4000,
    do: async ({ pickup }) => choices(await dispatch.cars(pickup), (time) => time),
  });
  const time = pick("when they want it", { cars });

  const book = act("book a taxi", {
    needs: { pickup, time },
    confirm: "A taxi at {pickup}, {time}. Shall I book it?",
    // If this throws or takes too long, there's no way to know whether the taxi was booked. The engine doesn't try an act
    // again after that, because two taxis might come. The caller hears `unsure`. Call `no("…")` instead if you're certain
    // that nothing was booked.
    do: async ({ pickup, time }, { key }) => {
      await dispatch.book(key, pickup, time);
    },
    done: "It's on its way.",
    unsure: "I'm sorry, the connection broke off, and I can't tell whether your taxi was booked.",
    // This is for when your own server goes down before the answer arrives. The next server may then send the same
    // request again, because the dispatch recognizes it by its key. Without `again`, the caller hears `unsure` in this
    // case too.
    again: true,
  });

  return agent({
    role: "You are Robin, the AI dispatcher of Yellow Cabs. You are quick and calm.",
    opening: "Yellow Cabs, this is Robin, the AI dispatcher. Where can we pick you up?",
    can: { book, cars },
    human: true,
    guidance: ["If something does not work, say so plainly and offer to connect them with a colleague."],
    // Said word for word if the model can't be reached.
    fallback: "Sorry, I have trouble hearing you. Could you say that again?",
  });
}
