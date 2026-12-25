/*
 * 16 · A simulated phone call
 *
 * A garage books inspections over the phone. The agent itself is built like the ones before. The new part is `call.ts`,
 * which simulates a phone call and prints what the caller heard and when. Run it with `node examples/16-voice/call.ts`.
 *
 * New: Voice, speaking, maybe, delays
 */

import { act, agent, ask, choices, lookup, pick } from "../../src/index.ts";

/** A mock of the garage's calendar. */
export const makeGarage = () => ({
  free: ["Monday at 8 AM", "Monday at 2 PM", "Wednesday at 10 AM"],
  booked: [] as { id: string; at: string; plate: string }[],
  async freeTimes() {
    await new Promise((done) => setTimeout(done, 1200)); // A real calendar takes a moment, too.
    return this.free;
  },
  async book(id: string, at: string, plate: string) {
    this.booked.push({ id, at, plate });
    this.free = this.free.filter((time) => time !== at);
  },
});

export default function makeAgent(garage = makeGarage()) {
  const slots = lookup("free times for an inspection", {
    // A second of silence feels long on the phone. `Voice` sets a faster pace, so this is said after 0.8 seconds. If the
    // caller has already heard a few words by then, it's said six seconds after those.
    wait: "Let me look at the calendar.",
    do: async () => choices(await garage.freeTimes(), (time) => time),
  });
  const slot = pick("the time that suits them", { slots });
  const plate = ask("their license plate");

  const book = act("book an inspection for a car", {
    needs: { slot, plate },
    confirm: "An inspection on {slot} for the car {plate}. Say yes, or press one.",
    do: async ({ slot, plate }, { key }) => {
      await garage.book(key, slot, plate);
    },
    done: "You're booked for {slot}. See you then.",
  });

  return agent({
    role: "You are Robin, the AI assistant of Miller's Garage, on the phone. You are friendly and to the point.",
    opening: "Miller's Garage, this is Robin, the AI assistant. How can I help?",
    can: { book, slots },
    knows: { price: "An inspection costs $90 and takes an hour.", address: "12 Mill Road, behind the station." },
  });
}
