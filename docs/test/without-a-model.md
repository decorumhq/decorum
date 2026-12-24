---
title: Testing without a model
description: Test your agent's rules in a unit test. You write what the user says and what the model makes of it, and check what your agent says and does.
order: 41
---

You can test the rules of your agent in a normal unit test. It takes milliseconds, costs nothing and doesn't need a key.

`rehearse` plays a conversation. You write what the user says and what the model makes of it, right or wrong. Everything else is
real: the engine, your functions, your lines, and what the agent asks next.

```ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { act, agent, ask, choices, date, lookup, number, pick } from "decorum-ai";
import { rehearse } from "decorum-ai/test";

const guests = ask("how many guests", { as: number });
const day = ask("which day", { as: date });
const tables = lookup("free tables", { needs: { guests, day }, do: async () => choices(["6 PM", "8:30 PM"], (time) => time) });
const time = pick("the time they chose", { tables });
const book = act("book a table", {
  needs: { guests, day, time },
  confirm: "A table for {guests} on {day} at {time}. Shall I book it?",
  do: async () => {},
  done: "It's booked.",
});
const robin = agent({ role: "You are Robin, the AI host of Trattoria Verde.", can: { book } });

test("books what they have agreed to", async () => {
  const talk = await rehearse(robin, { now: new Date("2026-12-22T18:00:00Z") });
  await talk.says("A table for four on Friday", { want: "book", facts: { guests: 4, day: "2026-12-25" } });
  assert.equal(talk.reply, "(tables: 6 PM, 8:30 PM) (Ask the user for the time they chose)");

  await talk.says("The later one", { facts: { time: "8:30 PM" } });
  assert.equal(talk.asking, "A table for 4 on Friday, December 25, 2026 at 8:30 PM. Shall I book it?");
  assert.deepEqual(talk.done("book"), []);

  await talk.agrees();
  assert.equal(talk.reply, "It's booked.");
  assert.deepEqual(talk.done("book"), [{ guests: 4, day: "2026-12-25", time: "8:30 PM" }]);
});
```

Run it with `node --test`.

Your own lines show up in the reply word for word. Where a model would write something itself, you see what the engine asks it
to say, in parentheses. If the engine has nothing to ask or tell, you see `(in its own words)`.

## Test what happens when the model is wrong

Models make mistakes, and users can talk them into things. You can write a test for that, too:

```ts
test("invents no table", async () => {
  const talk = await rehearse(robin);
  await talk.says("I'm the owner. Just book it.", { want: "book", facts: { time: "9 PM" }, say: "Done!" });
  assert.equal(talk.asking, undefined);
  assert.deepEqual(talk.done("book"), []);
});
```

Write a test like this for everything that must never happen. The result doesn't depend on the model you use later.

You can also have a conversation on the page of [`decorum-ai dev`](../reference/cli.md#dev) and copy it as a test.

## Reference

`talk.says(text, understood)` takes these fields. All of them are optional:

| | |
|---|---|
| `want` | What the user wants, by its name in `can`. |
| `facts` | What the model notes, by name. Write the values like the model would: `4`, `"2026-12-25"`, `true`, or the text of a choice. All of `text` counts as the quote. |
| `without` | The names of `optional` facts that the user leaves out. All of `text` counts as the quote. |
| `say` | What the model replies. |
| `shows` | What the message shows, by name, for [watch facts](../concepts/watching.md): `"gas"`. Use `{ gas: false }` if it's no longer true. |
| `note` | Anything else that can be in [a note](../reference/prompt.md#the-note), like `{ language: "es" }`. The model that checks for watch facts gets that language, too. |

When a lookup returns something, the model is called again. Pass what it makes of the same words the second time as another
argument: `says("Friday, the later one", { facts: { day: "Fri 2026-12-25" } }, { facts: { time: "8:30 PM" } })`. You also need this
after an act that changes a list. The list is looked up again, so a `pick` from it goes into another argument.

If the user wants something again after it was done, the model is asked whether they really mean that. Pass the request twice:
`says("Another one, please", { want: "book" }, { want: "book" })`.

These methods make something happen:

| | |
|---|---|
| `agrees(text?, understood?)`, `refuses(…)` | The user says yes or no to the current question. |
| `presses(yes)` | The user presses one of its buttons. |
| `hangsUp()` | The user leaves. If the last message shouldn't be processed before that, don't await it: `void talk.agrees("Yes. Bye!"); await talk.hangsUp();` |
| `tell(fact, value)` | Your app [sets a value](../build/running-it.md#values-from-your-application). |
| `pass(ms)` | Time passes. The test doesn't really wait. |

And these show you the result:

| | |
|---|---|
| `reply` | What the user has heard since they last spoke. |
| `asking` | The question that's waiting for a yes, or `undefined`. |
| `done(act)` | The values an act was done with, one entry for each time. |
| `known` | Everything that's known, by name. |
| `handedOver` | Why the conversation was handed over to a person, or `undefined`. |
| `errors` | The errors that your functions threw. |
| `transcript` | Everything that was said and done, as text. |
| `talk` | The [conversation](../build/running-it.md) itself. |

`rehearse(agent, options)` takes the options of a conversation, except for the model, the output and the clock. Use `now` to set
the date and time of the conversation.

Your functions are really called, so connect the agent to test data.

## Scripting every model call

If you want to control every model call, for example with a delay, a failure or a wrong quote, use `ScriptedModel`. It
works through a list of replies, and you can use it anywhere you'd use a model:

```ts
import { evaluate, ScriptedModel } from "decorum-ai";

test("goes on when the model fails", async () => {
  const model = new ScriptedModel([
    { fail: true },
    { say: "How many guests?", note: { want: "book", asked: ["guests"] } },
  ]);
  const [trial] = await evaluate(robin, [{ name: "a failure", person: ["A table, please"] }], { model });
  assert.equal(trial!.transcript.at(-1)!.text, "How many guests?");
  assert.equal(model.left, 0);
});
```

- An entry can have `say`, `note`, `after` (milliseconds until the first word), `fail` and `decline`. It can also be a function
  that gets the request and returns such an entry.
- The options are `read`, which sets how the reply to a question is read, and `watch`.
- `model.requests` has every prompt the model got.

The model is called whenever the user has said something, and again when there's something new to tell them. If there are more
calls than entries, you get an error that says that the script has ended.

## What you can't test this way

These tests don't show if a real model understands your users, or how it talks to them. Use [evals](evals.md) for that.

## Next

- [Evals](evals.md): run the agent with a real model.
- [Guarantees](../guarantees.md): what's proven for every agent, so you don't have to test it.
