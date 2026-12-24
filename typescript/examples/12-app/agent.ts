/*
 * 12 · An assistant in an online shop
 *
 * This assistant sits in the corner of an online tea shop and can order what's in the cart. The shop tells it who is
 * signed in and what's in the cart, and has a button for confirming the order.
 *
 * New: given, tell, button, press
 */

import { act, agent, given, lookup } from "../../src/index.ts";

export type Cart = { items: string[]; total: number };

// `given` values come from your app. Nobody can set them by writing something in the chat. Put the ones you know at the
// start into the options of the conversation, and report later ones with `talk.tell("cart", …)`. The steps in evals.ts
// show how that works.
//
// A new value doesn't undo or repeat what was done with the old one. If it's something people choose in your app, like
// the bike they have open, add `chosen: true`. Then an act that was done for one bike doesn't count for another.
const customer = given<{ id: string; name: string }>("the customer who is signed in", { secret: true });
const cart = given<Cart>("what is in their cart. They change it on the page");

// A `given` has no `text`, so this one would be read out as JSON. The lookup turns it into something the agent can say.
const basket = lookup("what is in their cart, with the total", {
  needs: { cart },
  do: ({ cart }) => cart,
  text: ({ items, total }) => (items.length === 0 ? "empty" : `${items.join(" and ")}, $${total} in total`),
});
const total = lookup("the total in dollars", { needs: { cart }, do: ({ cart }) => cart.total });

/** A mock of the payment system. */
export const payments = {
  list: [] as { customer: string; total: number; key: string }[],
  async charge(customer: string, total: number, key: string) {
    this.list.push({ customer, total, key });
  },
};

const checkout = act("order what is in the cart", {
  needs: { customer, basket, total },
  confirm: "{basket}. Shall I order it with the card on file?",
  // Only a button press counts as a yes here. Show the button on your page while `talk.asking` isn't null. That's the id
  // of the question, so call `talk.press(true, id)`. Then a click doesn't count if the question has changed in the
  // meantime. If you only want a button above a certain amount, make two acts, one that needs `atMost(total, 100)` and
  // one that needs more.
  button: true,
  do: async ({ customer, total }, { key }) => {
    await payments.charge(customer.id, total, key);
  },
  done: "Thank you, your order is in.",
});

export default agent({
  role: "You are Robin, the AI assistant in the web shop of a tea merchant. You know a lot about tea, and you are brief.",
  opening: "Hi, I'm Robin, your AI assistant. Shall I help you find a tea?",
  can: { checkout, basket },
  knows: {
    teas: "Sencha, green and fresh, $12. Assam, black and malty, $9. Rooibos, no caffeine, $8.",
    delivery: "Two to three days, free from $20.",
    adding: "They put teas into the cart themselves, on the page. You cannot do that for them.",
  },
});

/** What the app knows at the start, for `npm run chat -- 12`. */
export const start = { customer: { id: "u1", name: "Kim" }, cart: { items: ["Sencha"], total: 12 } satisfies Cart };
