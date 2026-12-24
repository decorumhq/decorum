---
title: Time and silence
description: How the engine avoids long silences, when the agent checks in and hangs up, how values expire, and what the agent knows about the date and time.
order: 16
---

A chat can take a few seconds to reply. On the phone the same pause is awkward, so calls come with much shorter limits.
You can change both, and also what happens when the user goes quiet.

## Pace

The `pace` settings are in milliseconds. Chat and voice have different defaults:

| Setting | What it means | `chatPace` | `voicePace` |
|---|---|---|---|
| `first` | the longest silence before the first word of a reply | 4,000 | 1,500 |
| `again` | the longest silence after that, while work is still going on; it gets longer each time | 10,000 | 6,000 |
| `limit` | how long the model or your code may take | 30,000 | 15,000 |
| `quiet` | how long the user can be silent before the agent checks in; with 0 it never does | 0 | 9,000 |
| `nudges` | how many times it checks in before it says goodbye | 2 | 2 |
| `watch` | how long a reply waits for the [`watch` check](watching.md) | 3,000 | 2,000 |

A conversation uses `chatPace` unless its output brings another pace. [`Voice`](../build/voice.md) brings `voicePace`.
Whatever you set on the agent overrides both:

```ts
import { act, agent, ask } from "decorum-ai";

const code = ask("the code in the email that we have just sent", { slow: true });

const signIn = act("sign them in", {
  needs: { code },
  confirm: false,
  limit: 20_000,
  wait: "Let me check that code.",
  do: async ({ code }) => console.log("check", code),
  done: "You're signed in.",
});

export default agent({
  role: "You are Robin, the AI assistant of a bookshop.",
  can: { signIn },
  pace: { first: 1500, quiet: 3 * 60_000 },
  fillers: ["One moment.", "Still here."],
});
```

## When the agent is slow

Once the user has finished talking, the agent should respond within `first`. The engine has several ways to manage that:

1. The model speaks before it writes its notes, and each sentence goes out as soon as it's complete.
2. Lookups start as soon as they can, several at a time.
3. Your `confirm` and `done` lines don't need a model, so they're said right away.
4. If a lookup takes long, the agent says its `wait` line.
5. If there's nothing better to say, the agent uses a filler. It goes through the `fillers` in turn. If you write your
   own, make sure they're true no matter what comes next.

On voice, [`maybe`](../build/voice.md#preparing-the-answer-early) prepares the reply before it's certain that the user
has finished.

If the model or your code takes longer than `limit`, the engine continues without it:

- A model call is made once more. If that doesn't work either, the agent says its `fallback`.
- A lookup counts as failed.
- With an act, it's unclear whether it was done. See [Acting](../build/acting.md#when-it-fails).

A lookup or an act can also have its own `limit`.

## When the model has nothing to say

Sometimes a model only takes a note and doesn't say anything. If the engine has nothing to say or do for the user
either, it tells the model that the user has heard nothing, and asks it once more. If the model still says nothing, the
agent uses its `fallback`. The same applies when work that the user is waiting for is done or has failed.

The agent doesn't hang up on a user who is still waiting for an answer. And if the user says yes to something that can't
go ahead anymore, the model is told to say that it wasn't done, and why.

Silence is fine when it's the user's turn, because they've asked for a moment or have just been asked something. If a
lookup finishes then and has nothing new for them, the model isn't called, so that it doesn't ask the same question
again.

## When the user is silent

If the user says nothing for as long as `quiet`, the model checks in with a short sentence. After `nudges` of these, it
says goodbye and the conversation ends. In a chat, `quiet` is 0, so nothing happens.

The engine waits four times as long in two cases:

- An `ask` with `slow: true` hasn't been answered yet. Use it for a code in an email, or a number on the back of a
  device.
- The user asks for a moment, and the model notes that.

## When the user hangs up

The agent says nothing more, but the engine [still works on what the user said
last](../build/running-it.md#when-the-user-leaves), for up to 30 seconds.

## What expires

- `lasts` is for what the user says, picks or hears, and for values from your app. After that time the value no longer
  counts. If it came from the user, they have to say it again.
- `refresh` is for lookups. After that time, the lookup runs again when its result is needed.

```ts
import { choices, lookup } from "decorum-ai";

const doctors = lookup("who works here", {
  do: async () => choices(["Dr. Osei", "Dr. Lind"], (name) => name),
  refresh: 60 * 60_000,
});
```

## The date

The model knows the date and the time. If one of your facts is a [`date`](../build/asking.md#dates), it also gets a list
of the next fourteen days with their weekdays, because models are bad at counting them.

The engine uses the clock of the machine your program runs on. If your users are somewhere else, set a `timeZone` such
as `America/New_York` when you start the conversation. In a conversation that goes on for hours or days, the date is
kept up to date.

## Next

- [Logs and replay](../test/logs-and-replay.md#response-times): find out how long users really waited.
- [Voice](../build/voice.md): what happens when the user talks over the agent.
