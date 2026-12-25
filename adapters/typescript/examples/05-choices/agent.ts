/*
 * 05 · Booking a class
 *
 * A yoga studio takes bookings for its classes. Your code returns the classes that still have free places, and the
 * customer picks one. The model can only pick from that list, so nobody gets a place in a class that doesn't exist.
 *
 * New: choices, pick, key
 */

import { act, agent, ask, choices, lookup, pick } from "../../src/index.ts";

/** A mock of a yoga studio's timetable and bookings. */
export const makeStudio = () => ({
  timetable: [
    { id: 1, name: "Slow Flow", at: "Tuesday at 7 PM", free: 4 },
    { id: 2, name: "Power Yoga", at: "Tuesday at 8 PM", free: 0 },
    { id: 3, name: "Slow Flow", at: "Saturday at 10 AM", free: 1 },
  ],
  bookings: [] as { id: string; class: number; name: string }[],
  async freeClasses() {
    return this.timetable.filter((c) => c.free > 0);
  },
  async book(id: string, chosen: number, name: string) {
    this.bookings.push({ id, class: chosen, name });
    this.timetable.find((c) => c.id === chosen)!.free--;
  },
});

/** A function creates the agent, so that every test can pass in its own studio. */
export default function makeAgent(studio = makeStudio()) {
  // The first argument is the list for your code. The second returns the text for each item, and no two texts can be the
  // same. Only the model sees the note. It can use this one to explain why a class isn't on the list.
  const classes = lookup("the classes this week that have a free place", {
    do: async () => choices(await studio.freeClasses(), (c) => `${c.name} on ${c.at}`, { note: "all others are full" }),
  });

  // Customers can say "the one on Saturday", and the model works out which class they mean.
  const chosen = pick("which class they want to come to", { classes });
  const name = ask("their name");

  // An act can change what there is to choose from. So afterwards the list is out of date, and it's looked up again the
  // next time it's needed.
  const join = act("book a place in a class", {
    needs: { chosen, name },
    confirm: "A place in {chosen} for {name}. Shall I book it?",
    // `chosen` is the whole item, including its id. The `key` is different each time the act is started. Pass it on to
    // whatever does the work, so that a repeated request doesn't book twice.
    do: async ({ chosen, name }, { key }) => {
      await studio.book(key, chosen.id, name);
    },
    done: "You're in. See you at {chosen}!",
  });

  return agent({
    role: "You are Robin, the AI assistant of a yoga studio. You are calm and warm.",
    opening: "Hello, this is Robin, the studio's AI assistant. Would you like to join a class?",
    can: { join, classes },
  });
}
