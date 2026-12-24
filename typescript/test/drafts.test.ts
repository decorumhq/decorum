import assert from "node:assert/strict";
import { test } from "node:test";
import { draftOf } from "../src/cli/dev/drafts.ts";
import { Secrets } from "../src/cli/dev/secrets.ts";
import { act, agent, ask, choices, type Eval, evaluate, given, type Line, lookup, no, number, pick, type Request, ScriptedModel, worded } from "../src/index.ts";
import { testsFrom } from "../src/cli/tests.ts";
import { rehearse } from "../src/test.ts";

/* The evals that the page of `decorum-ai dev` drafts from a conversation. */

const garage = () => {
  const plate = given<string>("the plate of their car", { secret: true });
  const wheels = ask("how many wheels", { as: number });
  const slots = lookup("free slots", { needs: { wheels }, do: ({ wheels }) => (wheels > 4 ? no("we have no lift for that", { say: "That is too many.", free: true }) : choices([9, 14], (hour) => ({ en: `at ${hour}`, de: `um ${hour} Uhr` }))) });
  const slot = pick("the slot they chose", { slots });
  const price = lookup("the price", { needs: { wheels }, do: ({ wheels }) => worded({ dollars: wheels * 20 }, { en: `${wheels * 20} dollars`, de: `${wheels * 20} Dollar` }) });
  const change = act("change the wheels", { needs: { plate, wheels, slot, price }, confirm: { en: "{wheels} wheels {slot} for {price}?", de: "{wheels} Räder {slot} für {price}?" }, button: true, do: () => {}, done: { en: "Done.", de: "Erledigt." } });
  const cancel = act("cancel", { needs: { plate }, confirm: { en: "Cancel?", de: "Absagen?" }, do: () => { throw new Error("down"); } });
  return agent({ role: "x", opening: { en: "Hi.", de: "Hallo." }, languages: ["en", "de"], can: { change, cancel }, fillers: { en: [], de: [] }, fallback: { en: "Sorry?", de: "Wie bitte?" } });
};

test("a drafted eval repeats the conversation, contains the results of the code, and can run in the cloud", async () => {
  const notes: Record<string, unknown> = {
    "Change six wheels": { want: ["change"], facts: [{ fact: "wheels", value: "6", quote: "six" }] },
    "I mean four": { facts: [{ fact: "wheels", value: "4", quote: "four" }] },
    "At 14": { facts: [{ fact: "slot", value: "at 14", quote: "at 14" }] },
  };
  const line = ({ prompt: { messages } }: Request): Line => ({ say: "Well.", note: notes[messages.findLast(({ who }) => who === "person")!.text] ?? {} });
  const secrets = new Secrets(garage().spec);
  const talk = await rehearse(garage(), { given: { plate: "B-AB 1234" }, now: new Date("2026-12-22T10:00:00") });
  await talk.says("Change six wheels", { want: "change", facts: { wheels: 6 } });
  await talk.says("I mean four", { facts: { wheels: 4 } });
  await talk.tell("plate", "B-AB 9999");
  await talk.says("At 14", { facts: { slot: "at 14" } });
  await talk.presses(true);
  assert.equal(talk.done("change").length, 1);
  await talk.hangsUp();
  secrets.learn(talk.talk.state);

  const draft = draftOf("eval", { talk: talk.talk, agent: garage(), source: {} as never, secrets });
  assert.match(draft, /^\/\/ .+ export const today = "2026-12-22T10:00";\n/);
  assert.doesNotMatch(draft, /9999/);
  const [one] = new Function(`return [${draft}]`)() as [Eval];
  assert.deepEqual(one.tools, [
    { tool: "slots", values: { wheels: 6 }, answer: { no: { reason: "we have no lift for that", say: "That is too many.", free: true } } },
    { tool: "price", values: { wheels: 6 }, answer: { value: { dollars: 120 }, text: { en: "120 dollars", de: "120 Dollar" } } },
    { tool: "slots", values: { wheels: 4 }, answer: { choices: [{ value: 9, text: { en: "at 9", de: "um 9 Uhr" } }, { value: 14, text: { en: "at 14", de: "um 14 Uhr" } }] } },
    { tool: "price", values: { wheels: 4 }, answer: { value: { dollars: 80 }, text: { en: "80 dollars", de: "80 Dollar" } } },
    { tool: "change" },
  ]);
  assert.deepEqual(one.holds, [{ done: "change", values: { wheels: 4, slot: 14, price: { dollars: 80 } } }]);
  assert.equal(testsFrom([one], { coded: true }).tests.length, 1);
  const [trial] = await evaluate(garage, [{ ...one, given: { plate: "C-1" } }], { model: new ScriptedModel(Array.from({ length: 12 }, () => line), { read: () => "yes" }) });
  assert.deepEqual(trial!.problems, []);
});
