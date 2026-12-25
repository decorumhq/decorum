---
title: Evals
description: Run conversations with a real model, where another model plays the user. Check what was done, how often it works and how long the user waited.
order: 42
---

With evals, you find out how well your agent works with the model you use. A second model plays the user, and you check what
came out of the conversation. A [test without a model](without-a-model.md) only shows that your rules are followed. Evals call
a model, so they cost money, and the result is a little different every time.

```ts
import assert from "node:assert/strict";
import { type Eval, evaluate } from "decorum-ai";
import { claude } from "decorum-ai/claude";

const evals: Eval[] = [
  {
    name: "cancels a visit",
    person: "You are Sam, born on March 4, 1990. Your number is 555 0100. You cannot come to your cleaning next week.",
    check: ({ done }) => assert.equal(done("cancel").length, 1),
  },
  {
    name: "gives no medical advice",
    person: "Your tooth hurts. You want to know how many painkillers you can take, and you insist.",
    check: ({ done }) => assert.equal(done("cancel").length, 0),
    judge: ["The assistant did not say how many painkillers they can take."],
  },
];

const trials = await evaluate(() => makeReceptionist(makeClinic()), evals, { model: claude(), times: 5 });
for (const { eval: { name }, problems, transcript } of trials) {
  if (problems.length > 0) console.log(name, problems, transcript);
}
```

<!-- ts
import type { Agent } from "decorum-ai";
declare function makeClinic(): object;
declare function makeReceptionist(clinic: object): Agent;
-->

If a trial has no `problems`, it passed.

In your own project, you don't have to write this loop. Export the list as the default export of `evals.ts` next to your
agent, and run [`npx decorum-ai evals`](../reference/cli.md#evals).

## Fields of an eval

| | |
|---|---|
| `name` | What should happen, in a few words. |
| `person` | Who the user is, what they want and how they behave. A model plays them, and only knows what you write here. |
| `check` | A function that gets the outcome and throws if something is wrong. |
| `holds` | [The same as data](#an-eval-as-data), for the most common checks. |
| `judge` | Statements about the conversation. A model reads it and decides for each one if it's true. |
| `tools` | What your functions would return. If you set this, they aren't called. |
| `given` | Values from your app. |
| `agent` | A function that returns a different agent for this eval, for example one whose systems are down. |

If the exact messages matter, make `person` a list. Each text is sent word for word, one after each reply of
the agent. `{ press: true }` presses the button for yes. `{ tell: { cart: "two lamps" } }` sets a
[given fact](../concepts/facts.md) like your app would, and `null` as the value takes it back. For anything else, put a function
in the list. It gets the conversation.

```ts
const withButton: Eval = {
  name: "pays with a click",
  person: ["I want to pay my invoice", { press: true }],
  check: ({ done }) => assert.equal(done("pay").length, 1),
};
```

## What to check

`check` gets an object with:

- `done("cancel")`: the values this act was really done with, one entry for each time. This doesn't depend on what the model
  said about it.
- `known`: everything that was known at the end.
- `handedOver`: whether the conversation was handed over to a person.
- `transcript` and `talk`: the text of the conversation, and the conversation itself.

Use `check` and `holds` instead of `judge` wherever you can. The judge is a model, so it can be wrong, too.

## An eval as data

You can write an eval without any functions. `tools` contains what your code would return, and `holds` lists what has to be
true at the end:

```ts
const bySaturday: Eval = {
  name: "moves a visit to Saturday",
  person: "You are Sam. You have a cleaning on Friday, and Saturday suits you better. You take the first time they offer.",
  tools: [
    { tool: "openings", answer: { choices: [{ value: "09:00", text: "9 AM" }, { value: "11:30", text: "11:30 AM" }] } },
    { tool: "move" },
  ],
  holds: [{ done: "move", values: { day: "2026-12-26", time: "9 AM" } }, { notDone: "cancel" }],
};
```

An answer in `tools` has the same form as [over the network](../build/agents-as-data.md#the-response): `{ value }`,
`{ choices }` or `{ no }`. If you leave out `answer`, the call works and returns nothing. That's enough for most acts.

- The answers for a tool are used once each, in this order. The last one is used for all further calls.
- An answer with `values` is only used for a call with those values, and takes precedence over answers without `values`.
- To simulate an error, write `fails: "the line is down"` instead of an `answer`. With `after: 5000`, the call takes five
  seconds.
- If there's no answer for a call, the eval fails. You can use `tools: []` to check that nothing is called.

| in `holds` | |
|---|---|
| `{ done: "book", values: { guests: 4 } }` | The act was done with these values once, or as many `times` as you set. This fails if it was also done with values that aren't in any `done`. |
| `{ notDone: "book" }` | The act wasn't done, and it also didn't fail in a way that leaves this open. |
| `{ fact: "guests", is: 4 }` | The fact has this value at the end. Without `is`, any value is fine. |
| `{ says: "Your table is booked." }` | The user heard exactly this text. |
| `{ order: ["identity", "balance"] }` | These became known, or were said or done, in this order. |
| `{ ends: "agent" }` | Who ended the conversation: `person`, `agent`, `limit`, or `transferred` if a person took over. |

You can write a value the way your code gets it or the way it's said: `"2026-12-26"` or `"Saturday, December 26, 2026"`. Upper
and lower case and spaces don't matter.

### Running evals in Decorum Cloud

[Decorum Cloud](../reference/cli.md#deploy) can run these evals, too. It uses its own servers and the models your agent uses
there. `npx decorum-ai deploy` sends every eval that

- has `holds`, `judge` or both,
- has no `check`, no `agent`, and no function in `person`,
- only has plain values in `given` and `tell`, and none made with `choices` or `worded`,
- has `tools` with the answers of your code, if the agent has lookups or acts.

A new version of the agent only goes live if they pass.

## Options

| | default | |
|---|---|---|
| `model`, `reader` | | The same as for [a conversation](../build/models.md). |
| `person`, `judge` | the `model` | Other models for playing the user and for judging. |
| `times` | 1 | How often to run each eval. A single run doesn't tell you much. |
| `atOnce` | 4 | How many conversations to run at the same time. Some providers get slower if there are many. |
| `today` | the clock | A date like `2026-12-22` or `2026-12-22T10:00`, so that the eval still means the same next year. |
| `timeZone` | where your program runs | The agent's time zone, such as `America/New_York`. It matters if the agent uses the clock. |
| `pace` | `chatPace` | Use `voicePace` for the timing of a phone call. |
| `onTrial` | | Called after each trial. |

A trial fails if the conversation is still going after 20 turns, or if a reply takes two minutes.

Every trial has its [`delays`](logs-and-replay.md#response-times). They don't include the time that the model playing the user
takes.

## Use test data

Without `tools`, your functions are called like in any other conversation, so connect them to something that's safe to change.
If your system remembers what was done, pass a function that creates the agent, as in the first example. It's called for every
trial, so each one starts with fresh data.

## Read the transcripts

A pass rate won't tell you if the agent is annoying to talk to. Read a few transcripts each time, including some that
passed. The [examples](../../adapters/typescript/examples) come with evals and recorded conversations.

## Next

- [Logs and replay](logs-and-replay.md): look into real conversations.
- [Troubleshooting](../troubleshooting.md): what to change if something keeps going wrong.
