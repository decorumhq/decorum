/*
 * 25 · When a time slot has just been taken
 *
 * Sometimes a time is gone by the time the customer says yes, because someone else has just booked it on the website.
 * This hair salon's agent then apologizes in words you've written, and looks up the free times again. It costs $20 not to
 * show up, so the salon also stores how the customer agreed to that.
 *
 * New: say, stale and free for a no, said, consent
 */

import { act, agent, ask, choices, type Consent, lookup, no, pick } from "../../src/index.ts";

type Booking = {
  service: string;
  time: string;
  name: string;
  /** The question as the customer heard it, what they answered, and when. */
  consent: Consent | undefined;
  /** The customer's own words for each value, in case they dispute it later. */
  said: Readonly<Record<string, string>> | undefined;
};

/** A mock of a salon's calendar. You can have a time taken by someone else, or take the calendar down. */
export const makeSalon = (trouble: { taken?: string; down?: boolean } = {}) => ({
  prices: [{ name: "haircut", price: 45 }, { name: "color", price: 90 }],
  free: ["Thursday at 3 PM", "Thursday at 5 PM", "Friday at 10 AM"],
  bookings: new Map<string, Booking>(),
  async services() {
    return this.prices;
  },
  async freeTimes() {
    return this.free;
  },
  /** Returns whether the time was still free. */
  async book(key: string, booking: Booking) {
    if (trouble.down) throw new Error("the connection was lost");
    // In the meantime, someone else has booked this one on the website.
    if (trouble.taken !== undefined) this.free = this.free.filter((time) => time !== trouble.taken);
    if (!this.free.includes(booking.time)) return false;
    this.free = this.free.filter((time) => time !== booking.time);
    this.bookings.set(key, booking);
    return true;
  },
});

export default function makeAgent(salon = makeSalon()) {
  const services = lookup("what they can have done", {
    do: async () => choices(await salon.services(), ({ name, price }) => `${name} for $${price}`),
  });
  const service = pick("what they want to have done", { services });
  const times = lookup("the free times", { do: async () => choices(await salon.freeTimes(), (time) => time) });
  const time = pick("the time that suits them", { times });
  const name = ask("their name");

  const book = act("book a visit to the salon", {
    needs: { service, time, name },
    confirm: "A {service}, {time}, for {name}. If you do not come and do not cancel, it costs $20. Shall I book it?",
    tries: 3,
    do: async ({ service, time, name }, { key, said, consent }) => {
      if (await salon.book(key, { service: service.name, time, name, said, consent })) return;
      no("somebody else has just taken that time", {
        say: "I'm sorry, somebody has just taken that time.", // Said word for word. Without this, the model explains the reason.
        stale: [times], // Looked up again, so that the agent doesn't offer the same time twice.
        free: true, // It wasn't the customer's fault, so it doesn't count as one of the three `tries`.
      });
    },
    done: "It's booked. See you {time}!",
    unsure: "I'm sorry, our calendar does not answer, so I can't tell whether that was booked. Please call us before you come.",
    // Only the times have changed. Customers who also book for a friend don't have to pick the haircut again.
    changes: [times],
  });

  return agent({
    role: "You are Robin, the AI assistant of a hair salon. You are cheerful and brief.",
    opening: "Hi, this is Robin, the salon's AI assistant. What can we do for your hair?",
    can: { book, services },
    knows: { canceling: "Visits can be canceled on our website until the day before, at no cost." },
  });
}
