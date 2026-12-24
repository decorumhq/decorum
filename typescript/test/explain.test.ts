import assert from "node:assert/strict";
import { test } from "node:test";
import { act, agent, ask, choices, explain, know, lookup, no, pick } from "../src/index.ts";
import { Stage } from "./stage.ts";

test("`explain` says what the engine does next, and why, at every step of a booking", async () => {
  const pin = ask("their PIN", { secret: true });
  const day = ask("the day");
  const times = lookup("free times", {
    needs: { day }, tries: 5, do: ({ day }) => (day === "Sunday" ? no("we are closed on Sundays") : choices(["6 PM", "8 PM"], (t) => t)),
  });
  const time = pick("the time", { times });
  const book = act("book a table", { needs: { pin, day, time }, confirm: "{day} at {time}?", do: () => true });
  const rules = know("the house rules", "No dogs.", { needs: { day } });
  const note = (fact: string, value: string) => ({ fact, value, quote: value });
  const stage = new Stage(agent({ role: "x", can: { book }, knows: { rules } }), {
    script: [
      { say: "Which day?", note: { want: "book", asked: ["day"], facts: [note("pin", "1234")] } },
      { say: "Let me see.", note: { facts: [note("day", "Sunday")] } }, { say: "Another day?", note: { asked: ["day"] } },
      { say: "Let me see.", note: { facts: [note("day", "Friday")] } }, { say: "Six or eight?", note: { asked: ["time"] } },
      { note: { facts: [note("time", "8 PM")] } }, {}, {},
    ],
  });
  const now = () => explain(stage.talk.spec, stage.state);
  const next = () => now().goals.map((g) => [g.fact, g.why, g.next.map((s) => s.text)]);
  const state = () => Object.fromEntries(now().facts.map((f) => [f.name, f.state]));

  await stage.begin();
  assert.deepEqual(next(), []);
  await stage.says("I want a table, my PIN is 1234", 100);
  assert.deepEqual(next(), [["book", "wanted", ["Ask the user for the day"]]]);
  assert.deepEqual(state(), { pin: "known", day: "open", times: "locked", time: "locked", bookAgreed: "locked", book: "locked", rules: "locked", today: "known" });
  const [shown] = now().facts.filter((f) => f.name === "pin");
  assert.deepEqual(shown, { name: "pin", about: "their PIN", how: "ask", state: "known", secret: true, trust: "heard", needs: [] });
  assert.ok(!JSON.stringify(now()).includes("1234"));

  await stage.says("Sunday", 100);
  assert.deepEqual(next()[0]![2], ["times was turned down: we are closed on Sundays. A value has to change first"]);
  assert.equal(now().facts.find((f) => f.name === "times")!.reason, "we are closed on Sundays");
  await stage.says("Friday then", 100);
  assert.deepEqual(next()[0]![2], ["Ask the user for the time"]);
  assert.equal(state()["rules"], "known");
  await stage.says("8 PM", 100);
  assert.deepEqual(next()[0]![2], ["Wait for the user to confirm"]);
  assert.deepEqual(now().facts.find((f) => f.name === "time")!.needs, [[[{ fact: "times", met: true }]]]);
});
