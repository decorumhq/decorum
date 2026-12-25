import type { Frozen } from "./world.ts";

/* The agents that take the calls, as data. Two of them are examples, and the others are small, so that a recording shows what the
 * phone code does with them and little else. */

const test = "You are a test.";
const lock = { act: "lock the door", confirm: false, done: "It is locked." };
const connect = (more: object = {}) => ({ act: "connect them with a person", confirm: false, away: true, ...more });

export async function agentsOf({ load }: Frozen): Promise<Record<string, any>> {
  const { toConfig } = await load("src/config.ts");
  const [plumber, gas] = await Promise.all(["22-phone-line", "23-gas"].map(async (name) => toConfig((await load(`examples/${name}/agent.ts`)).default())));
  return {
    plumber, gas,
    greeter: { role: test, opening: "Hello.", facts: {} },
    /** Says nothing at the start, so the model does. */
    silent: { role: test, facts: {} },
    locker: { role: test, opening: "Hello.", facts: { lock }, can: ["lock"] },
    again: { role: test, opening: "Hello.", facts: { lock: { ...lock, again: true } }, can: ["lock"] },
    asking: {
      role: test, opening: "Hello.", can: ["pay"],
      facts: { amount: { ask: "the amount", as: "number" }, pay: { act: "pay", needs: ["amount"], confirm: "You pay {amount} dollars. Is that right?", done: "Paid." } },
    },
    button: {
      role: test, opening: "Hello.", can: ["pay"],
      facts: { pay: { act: "pay", confirm: "You pay fifty dollars. Press one to pay.", button: true, done: "Paid." } },
    },
    notice: { role: test, opening: "Hello, this is Robin.", facts: { notice: { say: "This call is recorded." } }, always: ["notice"] },
    connecting: { role: test, opening: "Hello.", facts: { connect: connect({ wait: "One moment, please." }) }, can: ["connect"] },
    /** Two people can be called. */
    two: { role: test, opening: "Hello.", facts: { first: connect(), second: connect({ act: "connect them with someone else" }) }, can: ["first", "second"] },
    /** An act that takes its time, next to a transfer. */
    both: { role: test, opening: "Hello.", facts: { connect: connect(), lock }, can: ["connect", "lock"] },
    /** Both can be repeated after a server went down. */
    patient: { role: test, opening: "Hello.", facts: { connect: connect({ again: true }), lock: { ...lock, again: true } }, can: ["connect", "lock"] },
    looking: { role: test, opening: "Hello.", facts: { hours: { lookup: "the opening hours" } }, can: ["hours"] },
    human: { role: test, opening: "Hello.", facts: {}, human: true },
    choosing: {
      role: test, opening: "Hello.", can: ["book"],
      facts: { doctors: { given: "the doctors" }, doctor: { pick: "the doctor", from: "doctors" }, book: { act: "book a visit", needs: ["doctor"], confirm: "{doctor}. Shall I book it?" } },
    },
    knowing: { role: test, opening: "Hello.", facts: { customer: { given: "their name" } }, always: ["customer"] },
    bilingual: {
      role: test, languages: ["en", "es"], facts: {},
      opening: { en: "Hello.", es: "Hola." }, fillers: { en: ["One moment."], es: ["Un momento."] },
      fallback: { en: "Sorry, I missed that.", es: "Perdón, no le he oído." },
    },
    /** The caller can say something dangerous in either language. The agent never asks whether they are still there. */
    alarmed: { role: test, languages: ["en", "es"], pace: { nudges: 0 }, opening: { en: "Hello.", es: "Hola." }, fillers: [], fallback: { en: "Sorry?", es: "¿Perdón?" }, facts: { danger: { watch: "they smell gas" }, warning: { say: { en: "Go outside.", es: "Salga." }, needs: ["danger"] } }, always: ["warning"] },
    german: { role: test, languages: ["de"], opening: "Guten Tag.", fillers: ["Einen Moment."], fallback: "Wie bitte?", facts: {} },
  };
}
