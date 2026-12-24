import assert from "node:assert/strict";
import { test } from "node:test";
import { act, agent, ask, choices, lookup, no, pick } from "../src/index.ts";
import type { Request } from "../src/index.ts";
import type { Line } from "../src/scripted.ts";
import { Stage } from "./stage.ts";

for (const say of ["I'm sorry, somebody has just taken Monday.", undefined]) {
  test(`after a no, the list is looked up again, and the user is told why ${say ? "in exact words" : "by the model"}`, async () => {
    const free = ["Monday", "Tuesday"];
    let looked = 0;
    const times = lookup("free times", {
      do: () => { looked++; return choices([...free], (t) => t, { note: "there are more on other days" }); },
    });
    const time = pick("the time", { times });
    const book = act("books it", {
      needs: { time },
      confirm: "{time}?",
      do: ({ time }) => {
        if (time !== "Monday") return true;
        free.shift();
        return no("somebody was faster", { stale: [times], free: true, ...(say !== undefined && { say }) });
      },
      tries: 1,
      done: "Done, {time}.",
    });
    const stage = new Stage(agent({ role: "x", can: { book } }), {
      read: () => "yes",
      script: [
        { say: "Let me look.", note: { want: ["book"] } },
        (request) => {
          assert.match(request.prompt.situation, /times, choices: "Monday", "Tuesday" \(there are more on other days\)/);
          return { say: "Which one?", note: { asked: ["time"] } };
        },
        { say: "Fine.", note: { facts: [{ fact: "time", value: "Monday", quote: "monday" }] } },
        {},
        ({ prompt: { situation, messages } }) => {
          assert.doesNotMatch(situation, /"Monday"/);
          if (say === undefined) assert.match(situation, /Found out:\n- book with Monday: somebody was faster/);
          else assert.equal(messages.at(-1)!.text, say);
          return { say: "How about Tuesday?", note: { asked: ["time"] } };
        },
        { say: "Good.", note: { facts: [{ fact: "time", value: "Tuesday", quote: "tuesday" }] } },
        ({ prompt: { situation } }) => {
          assert.doesNotMatch(situation, /somebody was faster/, "the reason is only in the prompt once");
          return {};
        },
        {},
      ],
    });
    await stage.begin();
    await stage.says("I want to book", 100);
    await stage.says("Monday", 100);
    await stage.says("Yes", 100);
    assert.equal(stage.reply, `${say ? `${say} ` : ""}How about Tuesday?`);
    assert.equal(looked, 2);
    await stage.says("Tuesday then", 100);
    await stage.says("Yes", 100);
    assert.match(stage.reply, /Done, Tuesday\./, "the first try didn't count");
    assert.deepEqual(stage.errors, []);
  });
}

test("if the result of an act is unknown, the user hears its `unsure` line", async () => {
  for (const how of ["fails", "hangs"] as const) {
    const name = ask("their name");
    let started = 0;
    const pay = act("takes the payment", {
      needs: { name },
      confirm: "Pay as {name}?",
      do: async () => {
        started++;
        if (how === "fails") throw new Error("the line went dead");
        await new Promise(() => {});
      },
      limit: 1000,
      unsure: "I can't tell whether your payment went through. Please don't pay again, {name}.",
    });
    const stage = new Stage(agent({ role: "x", can: { pay } }), {
      read: () => "yes",
      script: [
        { say: "Sure.", note: { want: ["pay"], facts: [{ fact: "name", value: "Sam", quote: "sam" }] } },
        {},
        (request) => {
          assert.match(request.prompt.situation, /They have been told/);
          return { say: "Is there anything else?" };
        },
        {},
      ],
    });
    await stage.begin();
    await stage.says("Sam wants to pay", 100);
    await stage.says("Yes", 1500);
    assert.match(stage.reply, /I can't tell whether your payment went through\. Please don't pay again, Sam\. Is there anything else\?/, how);
    assert.equal(started, 1);
  }
});

const REASON = "I cannot check the number you are calling from. Please say all ten digits.";
const calling = async (say: boolean, script: (Line | ((request: Request) => Line))[]) => {
  let looked = 0;
  const number = ask("the phone number");
  const visit = lookup("their visit", {
    needs: { number },
    // The first time, the user has only said that it's the number they're calling from.
    do: () => ++looked === 1 ? no(REASON, { stale: [number], free: true, ...(say && { say: REASON }) }) : "Monday",
  });
  const cancel = act("cancels it", { needs: { visit }, confirm: "Cancel {visit}?", do: () => {} });
  const stage = await new Stage(agent({ role: "x", can: { cancel } }), { script }).begin();
  return { stage, looked: () => looked };
};
const says = (quote: string): Line => ({ note: { want: ["cancel"], facts: [{ fact: "number", value: "5550201", quote }] } });

for (const say of [true, false]) {
  test(`a value that the app has turned down is asked for again, and the user's earlier words don't count for it (${say ? "exact words" : "told by the model"})`, async () => {
    const { stage, looked } = await calling(say, [
      { ...says("the one i am calling from"), say: "One moment." },
      { ...says("the one i am calling from"), say: say ? "" : "Which number is it?" },
      { note: { asked: ["number"] } },
      { ...says("555 0201"), say: "Thank you." },
      {},
    ]);
    await stage.says("The one I am calling from", 100);
    assert.equal(looked(), 1);
    assert.equal(stage.reply, `One moment. ${say ? REASON : "Which number is it?"}`);
    const [, second, third, fourth] = [0, 1, 2].map((i) => stage.model.requests[i]?.prompt.situation).concat("");
    if (say) assert.match(second!, /You still need number \(the phone number\)\. What they gave for it was turned down: I cannot check.* They have just heard that, word for word, so it is for them to answer now\. Do not note the same again/);
    else assert.match(second!, /Found out:\n- visit with 5550201: I cannot check/);
    assert.match(third!, /"the one i am calling from" is too old for number\. They have to say it again/);
    assert.equal(fourth, "");

    await stage.says("555 0201", 100);
    const { situation } = stage.model.requests[3]!.prompt;
    assert.match(situation, /What they gave for it before was turned down: I cannot check.* If they have given it now, note it, also if it is the same, with their new words as the quote\./);
    assert.equal(looked(), 2, "the same number counts if the user says it again");
    assert.equal(stage.reply, "Thank you. Cancel Monday?");
  });
}
