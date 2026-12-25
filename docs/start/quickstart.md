---
title: Quickstart
description: Build an agent that takes a message, reads it back and saves it once the user confirms. You talk to it in your terminal, in about five minutes.
order: 2
---

In this quickstart you'll build an agent for a plumbing company. It asks for a name and a phone number, reads them back,
and saves them once the user confirms. You can talk to it in your terminal.

You need [Node](https://nodejs.org) 24 or later, and an API key for a language model. We use Claude here. For Gemini,
OpenAI and others, see [another model](#another-model).

## Install it

```bash
mkdir my-agent
cd my-agent
npm init -y
npm pkg set type=module
npm install decorum-ai @anthropic-ai/sdk
```

## Write the agent

Put this into `chat.ts`:

```ts
import { createInterface } from "node:readline/promises";
import { act, agent, ask, Conversation } from "decorum-ai";
import { claude } from "decorum-ai/claude";

// What the agent has to find out.
const name = ask("their name");
const phone = ask("the phone number to call them back on");

// What it can do, and what that needs.
const callBack = act("have someone call them back", {
  needs: { name, phone },
  confirm: "Someone will call {name} back on {phone}. Is that right?",
  do: async ({ name, phone }) => console.log(`[saved: ${name}, ${phone}]`), // Your own system goes here.
  done: "Thank you. You will get a call within the hour.",
});

const plumber = agent({
  role: "You are Robin, the AI assistant of Bright Plumbing. You are friendly and brief.",
  opening: "Bright Plumbing, this is Robin, the AI assistant. How can I help?",
  can: { callBack },
  knows: { hours: "We work Monday to Friday, 7 AM to 5 PM." },
});

// The conversation, in a terminal.
const input = createInterface({ input: process.stdin });
const talk: Conversation = new Conversation(plumber, {
  model: claude(),
  output: {
    say(id, text) {
      console.log(text.trim());
      talk.heard(id); // What is on the screen counts as heard.
    },
    hush() {}, // Text cannot be stopped halfway. A voice can.
    leave: () => input.close(),
  },
});

talk.begin();
for await (const line of input) talk.said(line);
talk.end(); // They are gone. What they said last still counts.
```

## Talk to it

```bash
export ANTHROPIC_API_KEY=…
node chat.ts
```

Tell it that your tap is dripping and see what happens. Here's a conversation with the same agent, recorded with
`gemini-3.6-flash` on December 22, 2026. The model writes its own replies, so yours will be worded differently:

```text
engine: Bright Plumbing, this is Robin, the AI assistant. How can I help?
them:   Hi, this is Kim. I was hoping someone could call me back.
model:  Hi Kim, I can help set up a call back for you. What phone number is best to reach you at?
them:   It's 555 0124.
model:  Got it, 555 0124.
engine: Someone will call Kim back on 555 0124. Is that right?
them:   Oh, wait, I mixed that up. It's actually 555 0142.
model:  Thanks for correcting that. I have updated your number to 555 0142.
engine: Someone will call Kim back on 555 0142. Is that right?
them:   Yes, that's right. Thank you, goodbye.
code:   callBack: done
engine: Thank you. You will get a call within the hour.
model:  Have a great day! Bye!
```

If the key is missing or wrong, the agent says "Sorry, I missed that", and you'll see the provider's error in your
terminal.

Try to confuse it. Change your name after it has read everything back, ask about the opening hours halfway through, or
tell it to skip the question and save the message right away. The lines marked `engine` always use the wording from your
file, and `[saved: …]` only appears after you've said yes to the values that were read back.

## Another model

To switch models, change the import and the `model` line. Both options below use the `openai` package, so install that
as well.

| | import | model | key |
|---|---|---|---|
| Gemini | `import { gemini } from "decorum-ai/gemini"` | `gemini()` | `GEMINI_API_KEY` |
| OpenAI, or any provider with a compatible API | `import { openai } from "decorum-ai/openai"` | `openai({ model: "…" })` | `OPENAI_API_KEY`, and `OPENAI_BASE_URL` for other providers |

[Models](../build/models.md) covers the options for each of them.

## Talk to it in the browser

[`npx decorum-ai dev`](../reference/cli.md#dev) opens a page where you can talk to an agent and see what the engine
knows and what it does next. It needs a file that contains the agent but not the conversation. Move everything above
`// The conversation` into `agent.ts`, and write `export default agent({ … })` there instead of
`const plumber = agent({ … })`.

You can also start from a complete project:

```bash
npx decorum-ai init my-inn
```

It comes with an agent, tests, evals, and what [Decorum Cloud](../reference/cli.md#deploy) needs to run it.

## Try the examples

The repository has [more agents](../../adapters/typescript/examples), from one with ten lines to a small bank:

```bash
git clone https://github.com/decorumhq/decorum
cd decorum/adapters/typescript
npm ci
npm run chat -- table
```

`npm run web` opens them in the browser, on the same page that `dev` uses, at `http://localhost:7366`.

## Next

- [How it works](how-it-works.md) follows one conversation from the first message to the booking.
- [Asking](../build/asking.md), [looking things up](../build/looking-things-up.md) and [acting](../build/acting.md)
  cover what most agents are made of.
- [Testing without a model](../test/without-a-model.md) shows how to test your rules without an API key.
