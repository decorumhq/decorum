/*
 * 23 · Watching for emergencies
 *
 * A heating company books repairs over the phone. But if a caller smells gas, the first thing they hear shouldn't be
 * "Sure, what's your address?". So everything a caller says is checked for signs of danger before they hear any of the
 * answer.
 *
 * New: watch, optional, unasked, slow
 */

import { act, agent, ask, choices, given, infer, is, know, lookup, pick, say, watch } from "../../src/index.ts";

type Visit = { time: string; address: string; problem: string; model: string | null; access: string | null };

/** A mock of the company's own system. */
export const makeCompany = () => ({
  free: ["Wednesday at 9 AM", "Wednesday at 2 PM", "Monday at 9 AM"],
  alerts: new Map<string, string>(),
  visits: new Map<string, Visit>(),
  /** Calls everyone who's on duty. */
  async alert(key: string, caller: string) {
    this.alerts.set(key, caller);
  },
  async freeTimes() {
    return this.free;
  },
  async book(key: string, visit: Visit) {
    this.visits.set(key, visit);
    this.free = this.free.filter((time) => time !== visit.time);
  },
});

export default function makeAgent(company = makeCompany()) {
  // This is a small, separate call to the model that runs while the answer is being prepared. The fact always has a
  // value. It's `false` until something the caller says points to danger, in any words, and it goes back to `false` when
  // they make clear that it's over. So describe what doesn't count as over. Without the second sentence, someone who's
  // standing outside could book a repair. The model is told to answer `true` when in doubt, so also describe what isn't a
  // danger. Without the last sentence, small models raise the alarm because of a cold house. You can set a larger one with
  // the option `watcher` of the conversation.
  const danger = watch("there may be a gas leak, a fire or carbon monoxide in the house. That they are outside does not change it. A gas furnace that does not start or a cold house is not a danger by itself, and neither is a question about a service or its price");

  // Both of these are in `always` below, so they happen as soon as their needs are met. The answer that the model had
  // prepared is dropped, and the caller doesn't hear any of it.
  const warning = say("Please leave the building now, and do not touch any switches. Once you are outside, call 911.", { needs: { danger } });
  // Your phone line always has to provide this, even if the caller hides their number. Without it, nobody is alerted.
  const caller = given<string>("the number that they are calling from");
  const alert = act("tell everybody on duty about the danger", {
    needs: { danger, caller },
    confirm: false,
    do: async ({ caller }, { key }) => {
      await company.alert(key, caller);
    },
    // If you leave this to the model, it may say it before it's true.
    done: "I have told everybody who is on duty.",
    changes: [],
  });

  const problem = infer("what the technician has to repair, in a few words, like: no hot water");
  const address = ask("the address where the technician should come");
  // Callers have to go down to the basement for this. With `slow`, the agent waits four times as long before it asks
  // whether they're still there. Not everyone can go and look, so it's `optional` as well. If they don't know, your code
  // gets `null`, and the question below says "not known".
  const model = ask("the model of their furnace, which is on a label inside its door", { slow: true, optional: "not known" });
  // The agent doesn't ask for this. If the caller mentions it, it's noted.
  const access = ask("what the technician has to know to get in, like a gate code or a dog", { optional: "nothing special", unasked: true });

  const times = lookup("when a technician can come", { do: async () => choices(await company.freeTimes(), (time) => time) });
  const time = pick("the time that suits them", { times });

  const book = act("send a technician to repair their heating", {
    needs: {
      danger: is(danger, false), // Nothing can be booked while there may be danger.
      time, address, problem, model, access,
    },
    confirm: "A technician comes to {address} on {time}. The problem: {problem}. The model: {model}. To get in: {access}. Shall I book it?",
    do: async ({ time, address, problem, model, access }, { key }) => {
      await company.book(key, { time, address, problem, model, access });
    },
    done: "That's booked for {time}.",
  });

  return agent({
    role: "You are Robin, the AI assistant of Northside Heating, on the phone. You are calm and brief.",
    opening: "Northside Heating, this is Robin, the AI assistant. How can I help?",
    always: { warning, alert },
    can: { book },
    knows: {
      price: "A visit costs $95, and repairs are extra.",
      // The model only sees this while there may be danger. Otherwise it might ask someone with a cold house whether
      // everybody is outside.
      precautions: know("what to tell them now", "Nobody can come to repair anything as long as there may be danger. Everybody has to be outside, so ask whether they are.", { needs: { danger } }),
    },
  });
}

/** What the phone line knows about the call, for `npm run chat -- 23`. */
export const start = { caller: "+13125550142" };
