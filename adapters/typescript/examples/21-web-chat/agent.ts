/*
 * 21 · A chat on a website
 *
 * A bike workshop takes repair bookings in a chat on its website. `server.ts` serves the chat and `page.ts` displays it.
 * Customers get a button for each option they can pick, and two buttons when the agent needs a yes or no. To try it, run
 * `node examples/21-web-chat/server.ts`. You can read how it works in docs/build/chat.md.
 *
 * New: chat, listen, connect
 */

import { act, agent, ask, choices, lookup, pick } from "../../src/index.ts";

export interface Job { name: string; price: number }

/** A mock of a bike workshop's calendar. */
export const makeWorkshop = () => ({
  bookings: [] as { id: string; job: string; at: string; name: string }[],
  async jobs(): Promise<Job[]> {
    return [{ name: "Flat tire", price: 18 }, { name: "Brakes", price: 35 }, { name: "Full tune-up", price: 95 }];
  },
  /** Only the next four times. More than that would be a lot to choose from. */
  async freeTimes() {
    const times = ["Thursday", "Friday", "Saturday"].flatMap((day) => [`${day} at 9 AM`, `${day} at 1 PM`, `${day} at 4 PM`]);
    return times.filter((at) => !this.bookings.some((b) => b.at === at)).slice(0, 4);
  },
  async book(id: string, job: string, at: string, name: string) {
    this.bookings.push({ id, job, at, name });
  },
});

export default function makeAgent(workshop = makeWorkshop()) {
  // The page shows a button for everything the customer can pick here. They can still type it in their own words.
  const jobs = lookup("the repairs that we do, with the price", {
    do: async () => choices(await workshop.jobs(), ({ name, price }) => `${name}, $${price}`),
  });
  const times = lookup("when they can bring the bike in", { do: async () => choices(await workshop.freeTimes(), (at) => at) });

  const job = pick("which repair they need", { jobs });
  const at = pick("when they bring the bike in", { times });
  const name = ask("their name");

  const book = act("book a repair", {
    needs: { job, at, name },
    confirm: "{job}, for {name}, {at}. Shall I book it?",
    do: async ({ job, at, name }, { key }) => {
      await workshop.book(key, job.name, at, name);
    },
    done: "It's booked. See you {at}!",
  });

  return agent({
    role: "You are Robin, the AI assistant of Harbor Street Bikes, a workshop. You know bikes, and you are friendly and brief.",
    opening: "Hi, I'm Robin, the workshop's AI assistant. What's wrong with your bike?",
    can: { book, jobs },
    knows: {
      hours: "Tuesday to Saturday, 9 AM to 6 PM. The door is at 12 Harbor Street.",
      waiting: "A flat tire is done while they wait. Everything else is ready the next day.",
      bikes: "Every kind of bike. For electric ones, only the brakes and the tires, not the motor or the battery.",
    },
  });
}
