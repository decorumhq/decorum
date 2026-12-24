---
title: Logs and replay
description: Find out what happened in a conversation and why. Read the log, go back to any point, see what the engine was waiting for, and measure delays.
order: 43
---

`talk.log` has every event of a conversation with its time: what the user said, what the model said and noted, and what your
functions returned. It's plain JSON. Because the engine is a pure function, you can use the log to go back to any point of the
conversation and see why the agent did what it did.

Besides the log, the functions on this page only need `talk.spec`, which is the agent in the form that the engine uses.

```ts
import { delays, explain, replay, transcript } from "decorum-ai";

for (const { at, who, text } of transcript(talk.spec, talk.log)) console.log(at, who, text);
```

<!-- ts
import type { Conversation } from "decorum-ai";
declare const talk: Conversation;
-->

This prints the conversation from the [test page](without-a-model.md) like this:

```text
0 them A table for four on Friday
0 code tables: 6 PM, 8:30 PM
0 model (tables: 6 PM, 8:30 PM) (Ask the user for the time they chose)
0 them The later one
0 engine A table for 4 on Friday, December 25, 2026 at 8:30 PM. Shall I book it?
0 them Yes, please.
0 code book: done
0 engine It's booked.
```

`at` is the time in milliseconds since the start. `who` is one of these:

| | |
|---|---|
| `them` | The user |
| `model` | The model's own words |
| `engine` | A text that you wrote, said word for word |
| `code` | The result of a lookup or an act |
| `app` | A value from your app |

`them (leaves)` means that the user hung up or closed the page. Whatever comes after that was
[still done](../build/running-it.md#when-the-user-leaves), but the user didn't hear about it.

## Go back to a moment

`replay` gives you the state after any part of the log. It's identical to the state the engine had at that point:

```ts
const before = replay(talk.spec, talk.log.slice(0, 40));
console.log(before.wants, before.question);
```

This doesn't call a model or any of your functions.

## Why it did what it did

`explain` describes a state in words: what the engine is working on, and the status of every fact.

```ts
const { goals, facts } = explain(talk.spec, before);
for (const { fact, next } of goals) console.log(fact, next.map((step) => step.text));
for (const { name, state, text, reason } of facts) console.log(name, state, text, reason);
```

After "A table for four on Friday", the first line is `book [ 'Ask the user for the time they chose' ]`. Every fact has one of
these states:

| | |
|---|---|
| `known` | It's known and still valid. |
| `left out` | It's optional, and the user doesn't want to say it. |
| `outdated` | It was known, but something it depended on has changed. |
| `busy` | Your function is running, or the line is being said. |
| `failed` | The last attempt failed. `reason` says why. |
| `open` | Everything it needs is there, but it isn't known yet. |
| `locked` | Something it needs is missing. `needs` shows what. |

You can also use it on a running conversation: `explain(talk.spec, talk.state)`.

## Step by step

`replay` only returns the final state. If you want to see every state along the way, call the core yourself, one entry at a
time:

```ts
import { makeState, step } from "decorum-ai/core";

let state = makeState({});
for (const { time, event } of talk.log) {
  state = step(talk.spec, time, event, state);
  console.log(event.kind, state.out.map((effect) => effect.kind));
}
```

`state.out` lists what the engine wanted to happen after this entry: `say`, `think`, `run` and so on. `decorum-ai/core` is the
generated engine, a pure function without dependencies. The types show what's in it. The names come from the Lean code, so
they can change in any version.

## Response times

```ts
for (const { sound, words } of delays(talk.spec, talk.log)) console.log(sound, words);
```

There's one entry for each time the user spoke or pressed a button. `sound` is the time in milliseconds until the user got
anything at all, including a filler. `words` is the time until the first words of the actual answer. Look at both numbers,
because a filler improves `sound` but not `words`. If the user spoke again before that, the number is missing.

Both are measured until the words are handed to your output. Your speech provider adds its own delay.

## Privacy

A log contains everything, including the values of secret facts. `transcript` and `explain` leave these values out, but they do
show what the user said. Treat logs like any other personal data, and don't send them to your monitoring.

Also store which version of the agent a log belongs to. If you replay it with a different version, you get a different result.

## Next

- [Running a conversation](../build/running-it.md#resuming-after-a-crash): resume a conversation from its log.
- [Troubleshooting](../troubleshooting.md): common problems and what to change.
