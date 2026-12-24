import { act, choices, lookup, pick, type Fact } from "../../src/index.ts";
import type { Bank, Customer } from "./bank.ts";

/** Freezing a card has to be quick, so the agent only has to know who the customer is. */
export function cards(bank: Bank, customer: Fact<Customer>) {
  const active = lookup("their cards that are not frozen", {
    needs: { customer },
    do: async ({ customer }) => choices(await bank.activeCards(customer.id), (c) => `${c.kind} ending in ${c.digits}`),
  });
  const card = pick("which card it is about", { active });

  const freeze = act("freeze a card, so that nobody can pay with it", {
    needs: { customer, card },
    confirm: "I'll freeze your {card} right now. Is that right?",
    do: async ({ card }) => bank.freeze(card.id),
    done: "Your {card} is frozen. Nobody can pay with it anymore.",
  });

  return { freeze };
}
