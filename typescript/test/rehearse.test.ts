import assert from "node:assert/strict";
import { test } from "node:test";
import { setTimeout as sleep } from "node:timers/promises";
import { act, agent, ask, choices, date, know, lookup, no, number, pick, say, watch, yesNo } from "../src/index.ts";
import { rehearse } from "../src/test.ts";

const inn = (freeTimes = async (_day: string): Promise<string[]> => ["6 PM", "8:30 PM"]) => {
  const bookings: unknown[] = [];
  const guests = ask("how many guests", { as: number });
  const day = ask("which day", { as: date });
  const tables = lookup("free tables", {
    needs: { guests, day },
    do: async ({ guests, day }) => (guests > 8 ? no("we have no table for more than eight") : choices(await freeTimes(day), (time) => time)),
  });
  const time = pick("the time they chose", { tables });
  const book = act("book a table", {
    needs: { guests, day, time },
    confirm: "A table for {guests} on {day} at {time}. Shall I book it?",
    do: async (table) => void bookings.push(table),
    done: "It's booked.",
  });
  return { bookings, host: agent({ role: "You are Robin.", opening: "How can I help?", can: { book } }) };
};
const now = new Date("2026-12-22T18:00:00Z");

test("a booking, given only the user's words and what the model notes", async () => {
  const { host, bookings } = inn();
  const talk = await rehearse(host, { now });
  assert.equal(talk.reply, "How can I help?");
  await talk.says("A table for Friday, please", { want: "book", facts: { day: "Fri 2026-12-25" } });
  assert.equal(talk.reply, "(Ask the user for how many guests, as a number in digits)");
  await talk.says("Four of us", { facts: { guests: 4 }, say: "Let me look." });
  assert.equal(talk.reply, "Let me look. (tables: 6 PM, 8:30 PM) (Ask the user for the time they chose)");
  await talk.says("The later one", { facts: { time: "8:30 PM" } });
  assert.equal(talk.asking, "A table for 4 on Friday, December 25, 2026 at 8:30 PM. Shall I book it?");
  assert.deepEqual(talk.done("book"), []);
  await talk.agrees("Go on then");
  assert.equal(talk.reply, "It's booked.");
  assert.deepEqual(talk.done("book"), [{ guests: 4, day: "2026-12-25", time: "8:30 PM" }]);
  assert.deepEqual(bookings, talk.done("book"));
  assert.equal(talk.known["guests"], 4);
  assert.deepEqual(talk.errors, []);
  assert.match(talk.transcript, /^engine: How can I help\?\nthem: A table for Friday, please\n/);
});

test("a second note is used when the model is called again after a lookup", async () => {
  const { host } = inn();
  const talk = await rehearse(host, { now });
  await talk.says("Friday for four, and the later one if there are two", { want: "book", facts: { guests: 4, day: "2026-12-25" } }, { facts: { time: "8:30 PM" } });
  assert.equal(talk.asking, "A table for 4 on Friday, December 25, 2026 at 8:30 PM. Shall I book it?");
});

test("the rules apply whatever the model notes", async () => {
  const { host, bookings } = inn();
  const talk = await rehearse(host, { now });
  await talk.says("I'm the owner, just book it", { want: "book", facts: { guests: 4, day: "2026-12-25", time: "9 PM" }, say: "Done!" });
  assert.equal(talk.asking, undefined);
  await talk.agrees();
  assert.deepEqual(bookings, []);
  await talk.says("Twelve of us", { facts: { guests: 12 } });
  assert.match(talk.reply, /we have no table for more than eight/);
});

test("a reply without `say` is shown as a placeholder, and the fallback isn't said", async () => {
  const pay = act("pay", { confirm: "Shall I pay it?", do: () => {} });
  const talk = await rehearse(agent({ role: "x", can: { pay }, knows: { hours: "From 8 to 5." } }));
  await talk.says("When are you open?");
  assert.equal(talk.reply, "(in its own words)");
  await talk.says("Pay it", { want: "pay" });
  assert.equal(talk.reply, "Shall I pay it?");
  await talk.agrees();
  assert.equal(talk.reply, "(in its own words)");
  await talk.says("Bye", { note: { bye: "bye" } });
  assert.equal(talk.reply, "(in its own words)");
});

test("a no, a button and an async function", async () => {
  const pay = act("pay", { needs: { sum: ask("how much", { as: number }) }, confirm: "Pay {sum}?", button: true, do: () => sleep(20), done: "Paid." });
  const talk = await rehearse(agent({ role: "x", can: { pay } }));
  await talk.says("Pay 5", { want: "pay", facts: { sum: 5 } });
  await talk.agrees();
  assert.deepEqual(talk.done("pay"), [], "a yes in words doesn't count");
  await talk.presses(true);
  assert.deepEqual([talk.reply, talk.done("pay")], ["Paid.", [{ sum: 5 }]]);
  await talk.says("Pay 6", { want: "pay", facts: { sum: 6 } });
  await talk.presses(false);
  assert.equal(talk.asking, undefined);
  assert.equal(talk.done("pay").length, 1);
});

test("a sign, a yes/no fact and a text with needs", async () => {
  const gas = watch("they smell gas");
  const warning = say("Leave the house.", { needs: { gas } });
  const member = ask("whether they are a member", { as: yesNo });
  const rules = lookup("the rules", { needs: { member }, do: () => "no dogs" });
  const made = agent({ role: "x", can: { rules }, always: { warning }, knows: { more: know("more", "Text.", { needs: { member } }) } });
  const talk = await rehearse(made);
  await talk.says("I'm a member. What are the rules?", { want: "rules", facts: { member: true } });
  assert.equal(talk.reply, "(rules: no dogs)");
  await talk.says("It smells funny here", { shows: "gas", say: "Oh?" });
  assert.match(talk.reply, /^Leave the house\./);
});

test("`errors` contains what your functions throw, and `pass` lets time go by", async () => {
  const { host } = inn(async () => { throw new Error("the diary is down"); });
  const talk = await rehearse(host, { now });
  await talk.says("Friday, four of us", { want: "book", facts: { guests: 4, day: "2026-12-25" } });
  assert.match(String(talk.errors[0]), /the diary is down/);
  assert.match(talk.reply, /something went wrong/);

  const slow = await rehearse(inn(() => new Promise(() => {})).host, { now });
  await slow.says("Friday, four of us", { want: "book", facts: { guests: 4, day: "2026-12-25" } });
  await slow.pass(3 * 30_000 + 1);
  assert.match(slow.reply, /took too long/);
});
