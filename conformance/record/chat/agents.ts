/* The agents in the recordings, as JSON. Together, they use everything that a page can see. */
import type { Json } from "./world.ts";

const role = "You are Robin, an AI.";

const classes = { lookup: "the classes this week" };
const join = { act: "book a place in a class", needs: ["chosen", "name"], confirm: "A place on {chosen} for {name}. Shall I book it?", done: "You're in." };
const studio = {
  role, opening: "Hello, this is Robin, an AI.", can: ["join"],
  facts: { classes, chosen: { pick: "which class they want", from: "classes" }, name: { ask: "their name" }, join },
};

export const configs: Readonly<Record<string, Json>> = {
  /** Says hello and talks. */
  hello: { role, opening: "Hello.", facts: {} },
  /** Waits for the user to begin. */
  silent: { role, facts: {} },
  /** Classes to pick from, and a question that needs a yes. */
  studio,
  /** Two things that somebody can want at once. */
  counter: {
    role, opening: "Welcome.", can: ["join", "leave"],
    facts: { classes, chosen: studio.facts.chosen, message: { ask: "the message" }, join: { act: "book a place in a class", needs: ["chosen"], confirm: "{chosen}. Shall I book it?", done: "You're in." }, leave: { act: "leave a message for the team", needs: ["message"], confirm: "Your message is: {message} Shall I pass it on?", done: "I've passed it on." } },
  },
  /** The same as the studio, and its act can be started again after a crash. */
  steady: { ...studio, facts: { ...studio.facts, join: { ...join, again: true } } },
  /** Two languages, with lists and questions in both of them. */
  clinic: {
    role, languages: ["en", "es"], can: ["book"],
    opening: { en: "Hello, how can I help?", es: "Hola, ¿en qué puedo ayudarle?" },
    fillers: { en: ["One moment."], es: ["Un momento."] }, fallback: { en: "Once more, please?", es: "¿Otra vez, por favor?" },
    facts: {
      times: { lookup: "the free times", wait: { en: "Let me look at the calendar.", es: "Miro el calendario." } },
      time: { pick: "the time they want", from: "times" },
      name: { ask: "the patient's name" },
      book: {
        act: "book a visit", needs: ["time", "name"], done: { en: "It's booked.", es: "Está reservada." },
        confirm: { en: "{name}, {time}. Shall I book it?", es: "{name}, {time}. ¿La reservo?" },
      },
    },
  },
  /** A customer that the application knows, a button that words can't replace, and a person who can take over. */
  desk: {
    role, opening: "Welcome to the tea shop.", human: true, can: ["orders", "leave"],
    facts: {
      customer: { given: "the customer who is signed in", secret: true },
      plan: { given: "the plan they look at", chosen: true },
      orders: { lookup: "their open orders", needs: ["customer", "plan"] },
      message: { ask: "the message" },
      leave: { act: "leave a message for the team", needs: ["message"], confirm: "Your message is: {message} Shall I pass it on?", button: true, done: "I've passed it on." },
    },
  },
  /** Two lists to pick from, and one of them is only looked up when something else is known. */
  shelf: {
    role, opening: "Welcome to the tea shop.", can: ["order"],
    facts: {
      kind: { ask: "the kind of tea" },
      teas: { lookup: "the teas of this kind", needs: ["kind"] },
      tea: { pick: "the tea", from: "teas" },
      sizes: { lookup: "the sizes of a bag" },
      size: { pick: "the size", from: "sizes" },
      order: { act: "order tea", needs: ["tea", "size"], confirm: "{size} of {tea}. Shall I order it?", done: "It's on its way." },
    },
  },
  /** Asks twice whether the user is still there, and then says goodbye. */
  brief: { role, opening: "Hello.", facts: {}, pace: { quiet: 9000, nudges: 2, first: 2000, again: 3000, limit: 8000 } },
  /** Says goodbye after the first silence. */
  curt: { role, opening: "Hello.", facts: {}, pace: { quiet: 9000, nudges: 0 } },
  /** Connects the user to somebody once they've seen that it does. */
  switchboard: {
    role, opening: "Hello.", can: ["connect"],
    facts: { connect: { act: "connect them to the owner", confirm: false, away: true, wait: "Connecting you now.", limit: 60000 } },
  },
  /** Watches out for danger next to everything else, and has something that has to be seen. */
  guard: {
    role, opening: "Hello, this is the gas company.", can: ["visit"], always: ["warning", "alarm"],
    facts: {
      gas: { watch: "they smell gas" },
      warning: { say: "Leave the building and call 911.", needs: ["gas"] },
      alarm: { act: "tell the emergency team", needs: ["gas"], confirm: false },
      day: { ask: "the day", as: "date" },
      fee: { say: "A visit costs 40 dollars." },
      visit: { act: "book a visit", needs: ["day", "fee"], confirm: "A visit on {day}?", done: "Booked for {day}." },
    },
  },
};
