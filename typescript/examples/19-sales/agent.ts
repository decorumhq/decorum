/*
 * 19 · A sales assistant with a discount limit
 *
 * This assistant finds out what a customer needs and works out the price. It can give up to 10 percent off by itself, and
 * has to ask a manager for more. It also saves the lead in the background.
 */

import { act, agent, ask, atLeast, atMost, either, email, infer, type Kind, lookup, number } from "../../src/index.ts";

/** A mock of a CRM and an order system. */
export const makeOffice = () => ({
  leads: [] as { email: string; need: string }[],
  orders: [] as { seats: number; monthly: number; discount: number; email: string; key: string }[],
  /** Calls a manager. This one always says no. */
  approve: async (_: { seats: number; discount: number }): Promise<boolean> => false,
  async save(email: string, need: string) {
    this.leads.push({ email, need });
  },
  async order(deal: { seats: number; monthly: number; discount: number; email: string; key: string }) {
    this.orders.push(deal);
    return `order number ${this.orders.length}`;
  },
});

/** This is read back to the customer, so it has to sound right even if there's no discount. */
const percent: Kind<number> = {
  hint: "a number of percent, like 15, or 0 for none",
  read(written, language) {
    const read = number.read(written, language);
    if (read === undefined || "problem" in read) return read;
    if (read.value < 0 || read.value > 100) return undefined;
    const { value } = read;
    return { value, text: value === 0 ? "no discount" : `${value} percent off that` };
  },
};

export const makeSeller = (office = makeOffice()) => {
  const seats = ask("how many seats they need", { as: number });
  /** The agent shouldn't ask customers whether they want a discount, so the model works it out from what they've said. */
  const discount = infer("the discount that they have asked for, in percent, or 0 if they have not", { as: percent });
  const address = ask("their work email address", { as: email });
  const need = infer("what they want to achieve, in one sentence");

  const quote = lookup("the price for a number of seats", {
    needs: { seats: [atLeast(seats, 1), atMost(seats, 5000)] },
    do: ({ seats }) => ({ seats, monthly: seats * (seats >= 100 ? 9 : 12) }),
    text: (q) => `$${q.monthly} a month for ${q.seats} seats`,
  });

  /** The approval is for exactly this discount and this number of seats. If either changes, a new one is needed. */
  const approval = lookup("a manager's approval of a discount of more than 10 percent", {
    needs: { seats, discount },
    wait: "That needs a manager's approval. Give me a minute.",
    limit: 10 * 60_000,
    do: async (deal) => office.approve(deal),
  });

  const order = act("place an order", {
    needs: {
      quote,
      address,
      discount,
      allowed: either({ approval }, { discount: atMost(discount, 10) }),
    },
    confirm: "That is {quote}, with {discount}, and the invoice goes to {address}. Shall I place the order?",
    wait: "Placing your order.",
    do: async ({ quote, discount, address }, { key }) => office.order({ ...quote, discount, email: address, key }),
    done: "Your order is in: {order}. You'll get an email in a minute.",
  });

  /** Saved in the background, as soon as there's something to save. */
  const lead = act("save the lead", {
    needs: { address, need },
    confirm: false,
    do: async ({ address, need }) => {
      await office.save(address, need);
    },
    changes: [],
  });

  return agent({
    role: "You are Robin, the AI sales assistant of Fernwood, a planning tool for landscape architects.",
    opening: "Hi, I'm Robin, Fernwood's AI assistant. What are you working on?",
    can: { order },
    always: { lead },
    knows: {
      product: "Fernwood plans planting, irrigation and budgets on one map, and works offline on a tablet.",
      pricing: "$12 a seat each month, or $9 from 100 seats. No setup fee. Cancel at any time.",
      limits: "There is no Android app and no CAD export yet.",
    },
    guidance: [
      "Find out what they are trying to do before you talk about price.",
      "If Fernwood is not right for them, say so.",
    ],
  });
};

export default makeSeller;
