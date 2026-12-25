/*
 * 03 · Scheduling a parcel pickup
 *
 * People say "tomorrow" or "four and a half kilos" when they order a pickup from this courier company. Your code gets a
 * date and a number.
 *
 * New: as, number, date, oneOf, yesNo, answered, a kind of your own
 */

import { act, agent, answered, ask, date, type Kind, number, oneOf, yesNo } from "../../src/index.ts";

type Pickup = { parcels: number; day: string; size: "small" | "medium" | "large"; fragile: boolean; weight: number };

/** A mock of the courier company's own system. */
export const couriers = {
  pickups: [] as Pickup[],
  async send(pickup: Pickup) {
    this.pickups.push(pickup);
  },
};

// `as` sets the kind of value you want. If the customer says something that doesn't fit, the model clears it up with
// them.
const parcels = ask("how many parcels there are", { as: number });
const day = ask("the day to collect them", { as: date }); // Your code gets "2027-01-14". The customer hears "Thursday, January 14, 2027".
const size = ask("the size of the largest parcel", { as: oneOf("small", "medium", "large") });
const fragile = ask("whether anything in them can break", { as: yesNo });

/** A kind of your own. `hint` tells the model how to write the value, and `read` parses what it wrote. */
const kilos: Kind<number> = {
  hint: "a weight in kilograms, like 2.5",
  read(written) {
    const weight = Number(written);
    // Return `undefined` if the value isn't valid. The model is told, and sees the hint again.
    return weight > 0 && weight <= 500 ? { value: weight, text: `${weight} kg` } : undefined;
  },
};
const weight = ask("how much they weigh together", { as: kilos });

const collect = act("send a courier to collect parcels", {
  // When an act needs a yes/no fact, the answer normally has to be yes. That's right for something like "whether they
  // agree". Here a no is fine too, so `answered` only requires that they've answered.
  needs: { parcels, day, size, weight, fragile: answered(fragile) },
  confirm: "Number of parcels: {parcels}. The largest is {size}, and together they weigh {weight}. Fragile: {fragile}. A courier comes on {day}. Is that right?",
  // All of these are typed. Hover over them in your editor to see how.
  do: async ({ parcels, day, size, weight, fragile }) => {
    await couriers.send({ parcels, day, size, weight, fragile });
  },
  done: "The courier is booked for {day}.",
});

export default agent({
  role: "You are Robin, the AI assistant of Swift Couriers. You are quick and friendly.",
  opening: "Swift Couriers, this is Robin, the AI assistant. What can I do for you?",
  can: { collect },
});
