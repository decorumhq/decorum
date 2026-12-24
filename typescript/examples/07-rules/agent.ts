/*
 * 07 · Refunds with a 30-day limit
 *
 * This store gives refunds within 30 days, or later if the item is faulty. You write a rule like this as a condition in
 * `needs`. The engine checks it, so it doesn't help to argue with the model.
 *
 * New: is, atMost, either, yesNoAs
 */

import { act, agent, ask, atMost, either, is, lookup, no, yesNoAs } from "../../src/index.ts";

type Order = { id: string; item: string; status: "on its way" | "delivered"; daysAgo: number };

/** A mock of the store's own system. */
export const makeShop = () => ({
  orders: [
    { id: "B-1", item: "blue raincoat", status: "delivered", daysAgo: 12 },
    { id: "B-2", item: "toaster", status: "delivered", daysAgo: 45 },
    { id: "B-3", item: "desk lamp", status: "on its way", daysAgo: 2 },
  ] as Order[],
  refunds: [] as string[],
  async find(id: string) {
    return this.orders.find((order) => order.id === id.toUpperCase());
  },
  async refund(id: string) {
    this.refunds.push(id);
  },
});

export default function makeAgent(shop = makeShop()) {
  const orderNumber = ask("their order number, like B-1");
  const order = lookup("the order", {
    needs: { orderNumber },
    do: async ({ orderNumber }) => (await shop.find(orderNumber)) ?? no("there is no order with that number"),
    text: ({ item }) => item,
  });

  // A condition checks a single value, so the status and the age of the order get a lookup each. They don't have to wait
  // for anything, so they aren't async.
  const status = lookup("the status of the order", { needs: { order }, do: ({ order }) => order.status });
  const days = lookup("how long ago it was ordered", {
    needs: { order },
    do: ({ order }) => order.daysAgo,
    text: (days) => `you ordered it ${days} days ago`,
  });
  // With `yesNoAs` you choose how a yes and a no read in the question below.
  const faulty = ask("whether it is broken or faulty", { as: yesNoAs("it is faulty", "it is not faulty") });

  const refund = act("refund an order", {
    needs: {
      order,
      status: is(status, "delivered"),
      // One of these is enough: 30 days for any reason, or longer if the item is faulty. There are also `isNot` and
      // `atLeast`. If you pass a list, like [atLeast(days, 1), atMost(days, 30)], all of the conditions have to be met.
      reason: either({ days: atMost(days, 30) }, { faulty }),
    },
    // Refer to an `either` by the name you gave it. It reads as whichever condition was met, for example "you ordered it
    // 12 days ago". It has to be in the question because it may be something that the customer told us. The status was
    // looked up, so you can leave it out.
    confirm: "A refund for your {order}, because {reason}. Shall I go ahead?",
    do: async ({ order }) => {
      await shop.refund(order.id);
    },
    done: "Your refund is on its way. It takes three to five days.",
  });

  return agent({
    role: "You are Robin, the AI assistant of a department store. You are friendly and fair.",
    opening: "Hello, this is Robin, the store's AI assistant. How can I help?",
    can: { refund, status },
    knows: { returns: "Refunds within 30 days for any reason. After that only if the item is faulty. It has to have arrived first." },
  });
}
