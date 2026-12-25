/*
 * 08 · Verifying a customer's identity
 *
 * A power company has to know who it's talking to before it tells anyone what they owe. There's no special feature for
 * signing in. You write a lookup that finds the customer, and everything private needs that lookup.
 *
 * New: secret, tries, lasts, and a test without a model in agent.test.ts
 */

import { act, agent, ask, date, lookup, no } from "../../src/index.ts";

/** A mock of the power company's own system. */
export const makeCompany = () => ({
  customers: [{ id: "c7", account: "4711", born: "1985-06-02", owes: 240 }],
  plans: [] as { customer: string }[],
  async identify(account: string, born: string) {
    return this.customers.find((c) => c.account === account.replaceAll(/\D/g, "") && c.born === born);
  },
  async owes(customer: string) {
    return this.customers.find((c) => c.id === customer)!.owes;
  },
  async spread(customer: string) {
    this.plans.push({ customer });
  },
});

export default function makeAgent(company = makeCompany()) {
  const account = ask("their account number, four digits");
  // `lasts` is in milliseconds. After ten minutes the customer has to say it again, because someone else may be on the
  // phone by then.
  const birthday = ask("their date of birth", { as: date, lasts: 10 * 60_000 });

  const customer = lookup("who they are", {
    needs: { account, birthday },
    // The model is told that the customer is known, but not who it is. Your code gets everything.
    secret: true,
    // After three failed attempts, this lookup won't run again in this conversation, so nobody can keep guessing.
    tries: 3,
    do: async ({ account, birthday }) =>
      (await company.identify(account, birthday)) ??
      // Don't say which of the two was wrong.
      no("the account number and the date of birth do not belong together"),
  });

  // Everything private needs `customer`, so none of it is available until the lookup has found one.
  const balance = lookup("what they owe", {
    needs: { customer },
    do: async ({ customer }) => company.owes(customer.id),
    text: (owes) => `$${owes}`,
  });

  const split = act("spread what they owe over three months", {
    needs: { customer, balance },
    confirm: "I'll spread {balance} over three monthly payments. Is that right?",
    do: async ({ customer }) => {
      await company.spread(customer.id);
    },
    done: "That's set up. The first payment is due on the first of next month.",
  });

  return agent({
    role: "You are Robin, the AI assistant of City Power. You are calm and clear.",
    opening: "City Power, this is Robin, the AI assistant. What can I do for you?",
    can: { balance, split },
    knows: { outages: "Report a power cut at 555 0100, day and night." },
  });
}
