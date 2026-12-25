import { act, agent, ask, choices, date, lookup, no, number, pick } from "decorum-ai";
import { diary } from "./diary.ts";

/*
 * An agent that takes reservations. It's made of facts, and `needs` lists what each of them needs first. You don't write down
 * the order of the conversation, because the engine works out what to do next.
 */

// The guest tells us these two, in any order, and can change them later.
const guests = ask("how many guests", { as: number });
const day = ask("which day", { as: date });

// Your code looks this up as soon as both are known, and again if one of them changes.
const tables = lookup("free tables", {
  needs: { guests, day },
  wait: "Let me check that day.",
  do: async ({ guests, day }) => {
    if (guests > 8) no("we have no table for more than eight");
    return choices(await diary.freeTimes(day), (time) => time);
  },
});

// The guest can only pick a time from that list.
const time = pick("the time they chose", { tables });

// This changes something, so it runs once, after the guest has said yes to these exact values.
const book = act("book a table", {
  needs: { guests, day, time },
  confirm: "A table for {guests} on {day} at {time}. Shall I book it?",
  do: async ({ guests, day, time }, { key }) => {
    await diary.book(key, guests, day, time);
  },
  done: "It's booked. See you then!",
});

export default agent({
  role: "You are Robin, the AI host of the Lakeside Inn. You are warm and brief.",
  opening: "The Lakeside Inn, this is Robin, the AI host. How can I help?",
  can: { book },
  knows: {
    menu: "There is a vegan menu every night.",
    dogs: "Dogs are welcome on the terrace.",
  },
});
