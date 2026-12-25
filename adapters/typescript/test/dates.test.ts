import assert from "node:assert/strict";
import { test } from "node:test";
import { act, agent, ask, date } from "../src/index.ts";
import { Stage } from "./stage.ts";

/* Dates: how the model writes them, and which days the prompt lists. */

const visit = () => {
  const day = ask("the day", { as: date });
  return agent({ role: "x", opening: "Hi.", can: { book: act("book it", { needs: { day }, confirm: "On {day}?", do: async () => {} }) } });
};
const noted = (value: string, quote: string) => ({ note: { want: "book", facts: [{ fact: "day", value, quote }] } });

test("a date can be noted without its weekday, and the prompt has no example date", async () => {
  const stage = new Stage(visit(), { script: [noted("1988-11-20", "november 20 1988")] });
  await stage.begin();
  await stage.says("On November 20, 1988");
  assert.equal(stage.reply, "On Sunday, November 20, 1988?");
  const { system, situation } = stage.model.requests[0]!.prompt;
  assert.match(`${system}\n${situation}`, /the day, as a day as YYYY-MM-DD/);
  assert.doesNotMatch(system, /\d{4}-\d{2}-\d{2}/, "the model would copy a date from the prompt");
});

test("a weekday that doesn't match the date is refused, and the model is told why", async () => {
  const stage = new Stage(visit(), { script: [{ say: "Got it.", ...noted("Thu 2027-01-15", "january 15") }, {}] });
  await stage.begin();
  await stage.says("On January 15, 2027");
  assert.match(stage.model.requests.at(-1)!.prompt.situation, /"Thu 2027-01-15" does not work for day: 2027-01-15 is a Friday, not a Thursday\./);
  assert.doesNotMatch(stage.reply, /On .*\?/);
});

test("after a refused date, the model isn't called again if its reply already asks about it", async () => {
  const which = "January 15 is a Friday. Do you mean that, or Thursday the 14th?";
  const { note } = noted("Thu 2027-01-15", "thursday january 15");
  const stage = new Stage(visit(), { script: [{ say: which, note: { ...note, asked: ["day"] } }, { say: "Which day do you mean?", note: { asked: ["day"] } }] });
  await stage.begin();
  await stage.says("On Thursday, January 15", 100);
  assert.equal(stage.reply, which);
});

test("the prompt also lists the coming days if the app sets `today`", async () => {
  const told = async (today: string) => {
    const stage = new Stage(visit(), { script: [{ say: "Hello." }], options: { today } });
    await stage.begin();
    await stage.says("Hello");
    return /- today: (.*)/.exec(stage.model.requests.at(-1)!.prompt.situation)![1]!;
  };
  assert.match(await told("2026-12-22"), /^Tuesday, December 22, 2026 \(today and the days after it, for your notes: Tue 2026-12-22, Wed 2026-12-23, .*, Mon 2027-01-04\. /);
  assert.match(await told("2026-12-22T23:30"), /^Tuesday, December 22, 2026 at 11:30.PM \(.* Tue 2026-12-22, /);
});

test("`today` has to be a valid date", () => {
  for (const today of ["Tuesday, December 22, 2026", "2026-02-30", "2026-12-22T25:00", "22.12.2026"]) {
    assert.throws(() => new Stage(visit(), { options: { today } }), /decorum: today must be a date like "2026-12-22" or a date and time/);
  }
});
