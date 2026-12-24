/*
 * 02 · Taking a message
 *
 * This assistant takes callback requests for a plumber. It asks for a name and a phone number, reads them back, and runs
 * your code after the caller has said yes.
 *
 * New: ask, act, needs, confirm, do, done, can
 */

import { act, agent, ask } from "../../src/index.ts";

/** A mock of your own system. Yours would call an API or a database here, so the method is async. */
export const callbacks = {
  list: [] as { name: string; phone: string }[],
  async add(name: string, phone: string) {
    this.list.push({ name, phone });
  },
};

// Everything an agent can know or do is a fact. `ask` makes a fact that the caller has to tell us. The text describes it
// to the model.
const name = ask("their name");
const phone = ask("the phone number to call them back on");

// An `act` changes something. You list what it needs, and you don't have to define an order. Callers can give their
// number before their name, or both at once.
const callBack = act("have somebody call them back", {
  // You use these names in the lines below and in `do`, and you'll see them in your logs.
  needs: { name, phone },

  // Said word for word once everything is there. If the caller corrects something, it's said again with the new value. It
  // has to include everything they've told you, so that they can spot a mistake. If something is missing, the agent
  // doesn't start.
  confirm: "Somebody will call {name} back on {phone}. Is that right?",

  // Your code. It runs once, after a yes, with exactly the values that were read back. The conversation continues while
  // it runs. In a chat, it counts as failed after 30 seconds. Example 14 shows what happens then, and how to give it
  // more time.
  do: async ({ name, phone }) => {
    await callbacks.add(name, phone);
  },

  // Said when your code has returned. Whatever the model wanted to say after the yes is dropped, so that it doesn't
  // announce something that hasn't happened yet.
  done: "Thank you. You will get a call within the hour.",
});

export default agent({
  role: "You are Robin, the AI assistant of Bright Plumbing. You are friendly and brief.",
  opening: "Bright Plumbing, this is Robin, the AI assistant. How can I help?",
  // What callers can ask for. You choose the names. The model and your logs use them.
  can: { callBack },
  knows: { hours: "We work Monday to Friday, 7 AM to 5 PM." },
});
