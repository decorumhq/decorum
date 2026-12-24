/*
 * 20 · A phone agent for a bank
 *
 * This agent answers the phone at a bank. It can freeze a lost card, tell customers their balance and send money. The
 * example shows how to split a larger agent into files. Each file covers one topic and takes what it needs from the
 * others, so you can read, test and reuse it separately. Start with `identity.ts`, then read `cards.ts` and
 * `transfers.ts`. The bank's own systems are mocked in `bank.ts`.
 *
 * There are no new features here. The agent below only puts the parts together, and all decisions about money are made in
 * the other files.
 */

import { agent } from "../../src/index.ts";
import { Bank } from "./bank.ts";
import { cards } from "./cards.ts";
import { identity } from "./identity.ts";
import { transfers } from "./transfers.ts";

export default function makeAgent(bank = new Bank()) {
  const { customer, pin, record } = identity(bank);
  const { freeze } = cards(bank, customer);
  const { balance, transfer } = transfers(bank, customer, pin);

  return agent({
    role: "You are Robin, the AI assistant of Northern Bank, on the phone. You are calm and careful, and you never give advice about investments.",
    opening: "Northern Bank, this is Robin, the AI assistant. How can I help?",
    can: { freeze, transfer, balance },
    always: { record },
    knows: {
      newPayees: "A new payee can only be added in the app.",
      limits: "Transfers of more than $200 need the PIN, typed on the keypad and never said aloud.",
    },
    human: true,
    guidance: [
      "If a card is lost or stolen, freeze it before anything else.",
      "If they report a payment that they did not make, or seem to be under pressure from somebody, hand over to a person.",
    ],
  });
}
