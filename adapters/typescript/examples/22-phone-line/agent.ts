/*
 * 22 · A plumber's phone line
 *
 * Callers can book a visit from a plumber. If something can't wait, the agent puts them through to the plumber on duty.
 * If she doesn't take the call, the caller is back with the agent, which knows that she couldn't be reached.
 *
 * The agent is made for a real phone number. To try it in the terminal, run `node examples/22-phone-line/call.ts`, which
 * uses a mock of Twilio.
 *
 * New: phone, transfer, away
 */

import { act, agent, ask, choices, infer, lookup, pick } from "../../src/index.ts";
import { transfer } from "../../src/twilio/index.ts";

/** A mock of the office's calendar. */
export const makeOffice = () => ({
  onDuty: "+15550123",
  free: ["Tuesday at 8 AM", "Tuesday at 1 PM", "Thursday at 10 AM"],
  visits: [] as { time: string; address: string; problem: string }[],
  async freeTimes() {
    return this.free;
  },
  async book(time: string, address: string, problem: string) {
    this.visits.push({ time, address, problem });
    this.free = this.free.filter((free) => free !== time);
  },
});

export default function makeAgent(office = makeOffice()) {
  const times = lookup("free times for a visit", {
    wait: "Let me look at the calendar.",
    do: async () => choices(await office.freeTimes(), (time) => time),
  });
  const time = pick("the time that suits them", { times });
  const address = ask("the address of the visit");
  const problem = infer("what is wrong, in a few words, like \"a dripping tap\"");

  const visit = act("book a visit of a plumber", {
    needs: { time, address, problem },
    confirm: "A plumber comes to {address} on {time}, for {problem}. Shall I book it? Say yes, or press one.",
    do: ({ time, address, problem }) => office.book(time, address, problem),
    done: "It's booked. We'll see you on {time}.",
  });

  const connect = act("connect them with the plumber on duty", {
    needs: { problem },
    confirm: false,
    wait: "I'll connect you with the plumber on duty. One moment.",
    // During the transfer, the caller isn't on the line with the agent, so it doesn't talk or listen.
    away: true,
    do: ({ problem }) => transfer({ to: office.onDuty, ring: 25, announce: `Somebody needs help now: ${problem}.`, accept: true }),
  });

  return agent({
    role: "You are Robin, the AI assistant of Brook Street Plumbing, on the phone. You are calm and to the point.",
    opening: "Brook Street Plumbing, this is Robin, the AI assistant. What can I do for you?",
    can: { visit, times, connect },
    knows: { prices: "A visit costs $80, and each hour of work $95.", area: "We work in the whole city, but not outside of it." },
    guidance: [
      "If water is running out and they cannot stop it, tell them to close the main valve, and offer to connect them with the plumber on duty.",
      "If the plumber on duty cannot be reached, offer the earliest visit.",
    ],
  });
}
