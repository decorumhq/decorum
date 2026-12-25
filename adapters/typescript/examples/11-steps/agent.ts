/*
 * 11 · Taking a deposit before a rental
 *
 * A bike rental takes a $50 deposit before it books a bike. An act can need another act, so the booking has the deposit
 * in its `needs`, and customers who haven't paid it yet are asked for it first. You don't have to define the order
 * anywhere else.
 *
 * New: acts that need acts, changes, wait for an act
 */

import { act, agent, choices, date, ask, lookup, pick } from "../../src/index.ts";

/** A mock of the rental company's own system. */
export const makeRental = () => ({
  bikes: [
    { id: "b1", name: "city bike", price: 15 },
    { id: "b2", name: "e-bike", price: 35 },
  ],
  deposits: [] as { bike: string; key: string }[],
  rentals: [] as { bike: string; day: string; deposit: string; key: string }[],
  async list() {
    return this.bikes;
  },
  async charge(bike: string, key: string) {
    this.deposits.push({ bike, key });
    return `D-${this.deposits.length}`;
  },
  async rent(bike: string, day: string, deposit: string, key: string) {
    this.rentals.push({ bike, day, deposit, key });
  },
});

export default function makeAgent(rental = makeRental()) {
  const bikes = lookup("the bikes that they can rent", {
    do: async () => choices(await rental.list(), (b) => `${b.name}, $${b.price} a day`),
  });
  const bike = pick("the bike that they want", { bikes });
  const day = ask("the day they want it for", { as: date });

  const deposit = act("take the deposit of 50 dollars for a bike", {
    needs: { bike },
    confirm: "There is a deposit of $50 for the {bike}. You get it back afterwards. Shall I charge the card that we have on file?",
    // For an act, this is said as soon as it starts, even if it doesn't take long.
    wait: "Charging your card.",
    do: async ({ bike }, { key }) => rental.charge(bike.id, key),
    done: "Thank you, I have your deposit.",
    // By default, everything that was looked up is out of date after an act, except for secrets. If the act used
    // something that the customer picked from one of those lists, they have to pick again. The deposit doesn't change
    // anything about the bikes, so `changes` is empty and the customer keeps the bike they picked.
    changes: [],
  });

  const rent = act("rent a bike for a day", {
    // `do` also gets the result of the deposit, which is its number.
    needs: { bike, day, deposit },
    confirm: "The {bike}, on {day}. Shall I book it?",
    do: async ({ bike, day, deposit }, { key }) => {
      await rental.rent(bike.id, day, deposit, key);
    },
    done: "Your bike is booked. Enjoy the ride!",
  });

  return agent({
    role: "You are Robin, the AI assistant of Harbor Bikes. You are cheerful and brief.",
    opening: "Harbor Bikes, this is Robin, the AI assistant. Where are you off to?",
    can: { rent, bikes },
    knows: { helmets: "Helmets are free.", hours: "Pick up from 9 AM, and return by 6 PM." },
  });
}
