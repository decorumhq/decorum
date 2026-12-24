/*
 * 04 · Looking up an order
 *
 * Customers of an online bookshop can ask this agent where their order is. Your code looks it up, and the model puts the
 * result into words.
 *
 * New: lookup, wait, text, no
 */

import { agent, ask, lookup, no } from "../../src/index.ts";

/** A mock of your database. */
const orders = {
  list: [
    { id: "A-1001", status: "on its way", arrives: "on Thursday" },
    { id: "A-1002", status: "waiting for one item", arrives: "next week" },
  ],
  async find(id: string) {
    return this.list.find((order) => order.id === id.toUpperCase());
  },
};

const orderNumber = ask("their order number, like A-1001");

// A `lookup` runs by itself as soon as something needs it and its own needs are met. If one of those values changes, it
// runs again.
const order = lookup("where their order is", {
  needs: { orderNumber },

  // Only said if there would be a long silence during the lookup. In a chat that means four seconds, or ten after the
  // last thing the customer has heard. On the phone it's 0.8 or six.
  wait: "Let me look that up.",

  // Call `no` if it definitely can't be done, with a reason that the model can explain. Here it then asks the customer to
  // check the number. `no` ends the function like an error would, so nothing after it runs.
  do: async ({ orderNumber }) => (await orders.find(orderNumber)) ?? no("there is no order with that number"),

  // What the model sees of the result. Without this, it sees everything that `do` returned, including things that are
  // none of the customer's business.
  text: ({ status, arrives }) => `${status}, arrives ${arrives}`,
});

export default agent({
  role: "You are Robin, the AI assistant of an online bookshop. You are friendly and brief.",
  opening: "Hi, this is Robin, the bookshop's AI assistant. What can I do for you?",
  // Customers can ask for a lookup as well as for an act.
  can: { order },
});
