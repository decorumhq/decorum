import { act, ask, atLeast, atMost, choices, either, type Fact, lookup, number, pick } from "../../src/index.ts";
import type { Bank, Customer } from "./bank.ts";

/** Transfers up to this amount, in dollars, don't need a PIN. */
const small = 200;

/** Customers can only send money to payees they already have, and no more than what's in the account. Larger amounts need
 * a PIN. */
export function transfers(bank: Bank, customer: Fact<Customer>, pin: Fact<boolean>) {
  const balance = lookup("what is in their account", {
    needs: { customer },
    do: async ({ customer }) => bank.balance(customer.id),
    text: (dollars) => `$${dollars}`,
  });

  const payees = lookup("the people and companies that they can send money to", {
    needs: { customer },
    do: async ({ customer }) => choices(await bank.payeesOf(customer.id), (p) => p.name),
  });
  const payee = pick("who gets the money", { payees });
  const amount = ask("how much to send, in dollars", { as: number });

  const covered = lookup("whether there is enough in the account", {
    needs: { customer, amount },
    do: async ({ customer, amount }) => amount <= (await bank.balance(customer.id)),
  });

  const transfer = act("send money", {
    needs: {
      customer,
      payee,
      amount: atLeast(amount, 1),
      covered, // A yes/no fact in `needs` has to be a yes.
      // If neither is met, the agent goes for the first one. So it asks for the PIN, and not for another amount.
      allowed: either({ pin }, { amount: atMost(amount, small) }),
    },
    confirm: "{amount} dollars to {payee}. Press yes to send it.",
    button: true, // On the phone, this is a key press. Mishearing a yes would be expensive here.
    do: async ({ customer, payee, amount }, { key }) => bank.transfer(customer.id, payee.id, amount, key),
    done: "Done. {amount} dollars are on their way to {payee}.",
  });

  return { balance, transfer };
}
