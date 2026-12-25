---
title: Voice
description: Connect an agent to any speech provider. Play what it says, report what the user has heard, handle interruptions, and prepare answers early.
order: 30
---

`Voice` connects an agent to any speech provider, for example in a browser or on a robot. For phone calls with Twilio,
use [Phone](phone.md) instead.

It's an [output](running-it.md#the-output) that plays one conversation aloud. You give it a function that turns text into
sound, and you tell the conversation what your speech recognition hears:

```ts
import { agent, Conversation, Voice } from "decorum-ai";
import { claude } from "decorum-ai/claude";

const robin = agent({ role: "You are Robin, the AI receptionist of a hotel.", opening: "Hotel Astoria, this is Robin, an AI." });

const voice = new Voice(
  { speak: async (text, signal) => (await speech.play(text, signal)).played },
  { leave: () => line.hangUp(), broken: () => line.hangUp() },
);
const call = voice.attach(new Conversation(robin, { model: claude(), output: voice }));

ears.on("start", () => call.speaking());
ears.on("pause", (text) => call.maybe(text));
ears.on("end", (text) => call.said(text));
line.on("closed", () => call.end()); // What they said last still counts.
call.begin();
```

<!-- ts
declare const speech: { play(text: string, signal: AbortSignal): Promise<{ played: string }> };
declare const line: { hangUp(): void; on(what: "closed", call: () => void): void };
declare const ears: { on(what: "start" | "pause" | "end", call: (text: string) => void): void };
-->

`Voice` comes with a [pace](../concepts/time-and-silence.md#pace) for calls: less than a second until the first word, and
a check-in after nine seconds of silence.

## Text to speech

`speak` plays one piece of text, about a sentence long, and resolves with the part that the user really heard. It gets
the pieces one after another. When `signal` is aborted, the user is talking, so stop the sound and resolve with what was
played until then.

The text you return has to be the beginning of the text you got, in the same words. Differences in spaces, emoji or the
encoding of a letter don't matter. If your provider reports "eight thirty" for "8:30", you have to find out how far that
is in the original text. Everything after the first difference counts as not heard.

**When in doubt, return less.** If you return too much, a yes can count for something the user didn't hear. If you return
too little, the agent only repeats itself. After three times in a row, it waits until the user says something or has
heard something else.

If `speak` throws, the agent has no voice anymore. The conversation ends, and `broken` is called with the error. You can
pass a `handoff` along with `broken` and `leave`, and an agent with [`human: true`](people-taking-over.md) needs one.

## Speech recognition

| call | when |
|---|---|
| `call.speaking()` | The user has started to talk. The agent stops at once. |
| `call.maybe(text)` | The user has probably finished. Optional. |
| `call.said(text)` | The user has finished. |
| `call.said("")` | It was only a noise. The agent finishes what it was saying. |

Every `speaking` has to be followed by a `said`, because the agent waits for it.

The engine takes everything you report as meant for the agent, including people talking in the background or the user
talking to someone else. Your speech recognition has to filter that out.

## Preparing the answer early

In a normal conversation, there's about a fifth of a second between one person's turn and the next. Models take longer
than that for their first word.

You can win back some of that time by calling `maybe` as early as your speech recognition lets you, for example on an
"eager end of turn" event. The engine then prepares the answer without saying it. If the user had really finished, and
`said` has the same words, the answer is played right away. If they keep talking, it's thrown away. Your functions are
never called on a guess.

If the guess was wrong, it costs you one call to the model. If it was right, the user gets the answer earlier, by the
time between the two events.

## Confirming by voice or keypad

When the user replies in words, [a model decides](../concepts/consent.md) whether it was a yes. If your device has keys,
`call.press(true)` and `call.press(false)` answer [whatever is being asked](running-it.md#buttons-and-keys).

## Writing lines for voice

The built-in instructions ask the model for one to three short sentences without lists. If you use `bare: true`, you have
to say that yourself. Your own lines are read exactly as they are, so write them the way you'd say them. Dates, times and
phone numbers come with a [text that can be read aloud](asking.md#kinds). For your own values, `text` is what's read out.

## Next

- [Models](models.md): a fast model makes the biggest difference for voice.
- [Response times](../test/logs-and-replay.md#response-times): measure the delays in real conversations.
- [Example 16](../../adapters/typescript/examples/16-voice): a call with timings, using simulated speech.
