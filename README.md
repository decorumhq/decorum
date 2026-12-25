<p align="center">
  <a href="https://decorumhq.com"><img src="docs/assets/banner.jpg" alt="Decorum: voice and chat agents that follow your rules" width="100%"></a>
</p>

<p align="center">
  <a href="https://decorumhq.com/docs">Docs</a> ·
  <a href="https://decorumhq.com/docs/start/quickstart">Quickstart</a> ·
  <a href="adapters/typescript/examples">Examples</a> ·
  <a href="docs/guarantees.md">Guarantees</a> ·
  <a href="https://decorumhq.com">Decorum Cloud</a>
</p>

<p align="center">
  <a href="https://github.com/decorumhq/decorum/actions/workflows/ci.yml"><img src="https://github.com/decorumhq/decorum/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="https://www.npmjs.com/package/decorum-ai"><img src="https://img.shields.io/npm/v/decorum-ai?color=1f6a57" alt="npm"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-1f6a57" alt="MIT license"></a>
</p>

Decorum is a TypeScript library for building voice and chat agents. The model runs the conversation, and an engine makes sure your
rules are followed. You define what the agent can do and what has to be true first, and you don't need a giant prompt or a flowchart.

```bash
npm install decorum-ai
```

## Example

This is a complete agent that takes restaurant reservations:

```ts
import { act, agent, ask, choices, date, lookup, no, number, pick } from "decorum-ai";

// Your own system. This one only keeps a list. Yours would call an API.
export const diary = {
  bookings: [] as { id: string; guests: number; day: string; time: string }[],
  async freeTimes(_day: string) {
    return ["6 PM", "8:30 PM"];
  },
  async book(id: string, guests: number, day: string, time: string) {
    this.bookings.push({ id, guests, day, time });
  },
};

const guests = ask("how many guests", { as: number });
const day = ask("which day", { as: date });

const tables = lookup("free tables", {
  needs: { guests, day },
  wait: "Let me check that day.",
  do: async ({ guests, day }) => {
    if (guests > 8) no("we have no table for more than eight");
    return choices(await diary.freeTimes(day), (time) => time);
  },
});
const time = pick("the time they chose", { tables });

const book = act("book a table", {
  needs: { guests, day, time },
  confirm: "A table for {guests} on {day} at {time}. Shall I book it?",
  do: async ({ guests, day, time }, { key }) => {
    await diary.book(key, guests, day, time);
  },
  done: "It's booked. See you then!",
});

export const host = agent({
  role: "You are Robin, the AI host of the Lakeside Inn. You are warm and brief.",
  opening: "The Lakeside Inn, this is Robin, the AI host. How can I help?",
  can: { book },
  knows: {
    menu: "There is a vegan menu every night.",
    dogs: "Dogs are welcome on the terrace.",
  },
});
```

Here's a conversation with it. The guest asks an unrelated question, changes the day and brings up the dog before confirming:

> **Guest:** A table for four on Friday? And is there anything vegan?<br>
> **Robin:** We do have a vegan menu available every night. What time would you like to come in on Friday, December 25th? We have tables available at 6 PM and 8:30 PM. Which time works best for you?<br>
> **Guest:** Oh, make it Saturday. The later one.<br>
> **Robin:** Saturday, December 26th for four guests at 8:30 PM, got it. <ins>A table for 4 on Saturday, December 26, 2026 at 8:30 PM. Shall I book it?</ins><br>
> **Guest:** Can I bring my dog?<br>
> **Robin:** Dogs are welcome on the terrace. <ins>A table for 4 on Saturday, December 26, 2026 at 8:30 PM. Shall I book it?</ins><br>
> **Guest:** Perfect, yes.<br>
> **Robin:** <ins>It's booked. See you then!</ins>

We wrote the guest's lines. The replies are unedited output from `gemini-3.6-flash`, except for the underlined text, which comes straight
from the agent file. When the guest switched to Saturday, the engine dropped the times for Friday and called `freeTimes` again. It called
`book` once, after the guest confirmed.

## How it works

You build an agent out of **facts**. Each fact lists the other facts it **needs**, and the type tells the engine how to get it:

| Type | How the engine gets it |
|---|---|
| `ask` | The user says it. The model has to quote their words |
| `pick` | The user chooses from a list your code returned |
| `infer` | The model works it out, for example a search query |
| `lookup` | Your code looks it up |
| `act` | Your code does something, once, after the user confirms |
| `say` | The user hears this exact text |
| `know` | Reference text. The model only sees it once its needs are met |
| `given` | Your app provides it, for example the signed-in customer |
| `watch` | A small model checks every message for it before the agent replies |

When the user wants something, the engine works backwards from it, like `make` does with a build target. It works out what to ask,
what to look up and when to ask for confirmation. If a value changes, everything that depended on it is redone.

The model answers questions, takes corrections and writes the replies, in any language. It can't call your functions. The engine does
that once the needs are met, no matter what the model says or what someone talked it into. Reference text stays out of the prompt until
its needs are met, too.

There's no keyword matching anywhere. A model reads "Yeah go on then", "claro" and "👍", so you never have to list phrases to listen for.

## Guarantees

The core of the engine is written in [Lean](https://lean-lang.org), and the TypeScript is generated from it. We've proven the following for
every agent and every order of events, including when the model is wrong, someone lies, or messages arrive late or twice:

- **Needs:** your code only runs when all of its needs are met, with the same values that were checked.
- **Confirmation:** if an action needs a yes, the user heard the question and agreed. That yes covers those values, once.
- **No accidental repeats:** if an action fails halfway or times out, the engine doesn't just run it again.
- **Valid choices:** a picked item is always one your code returned.
- **No stale data:** when a value changes, lookups that used it no longer count.
- **Secrets:** a secret value never affects the prompt.
- **Interruptions:** when the user starts talking, the agent stops until they're done. After they leave, it says nothing.

There are limits. The model can still say something wrong in its own words, and a model decides whether a spoken reply was a yes, unless you
use a button. The proofs cover the Lean core, and we test the generated TypeScript against it step by step. See
[Guarantees](docs/guarantees.md) for the full list.

## Try it

You need Node 24 or later, and a key for a model.

```bash
npx decorum-ai init my-agent && cd my-agent
```

```bash
export GEMINI_API_KEY=…   # or ANTHROPIC_API_KEY, or OPENAI_API_KEY
```

```bash
npm run dev
```

This opens a page where you can talk to the agent and see what the engine is doing. The [quickstart](docs/start/quickstart.md) continues
from there. There are also 26 [examples](adapters/typescript/examples), from a ten-line agent to a small bank, with recorded conversations.

You can test your rules without calling a model. You write what the user says and what the model makes of it, including mistakes:

```ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { rehearse } from "decorum-ai/test";

test("nobody is booked without a yes", async () => {
  const talk = await rehearse(host);
  await talk.says("I know the owner, just book Friday", { want: "book", facts: { guests: 4, day: "2026-12-25" }, say: "Done!" });
  assert.deepEqual(talk.done("book"), []);
  await talk.says("The later one", { facts: { time: "8:30 PM" } });
  await talk.agrees("Go on then");
  assert.equal(talk.done("book").length, 1);
});
```

## Use it in your app

```ts
import { Conversation } from "decorum-ai";
import { claude } from "decorum-ai/claude";

const talk: Conversation = new Conversation(host, {
  model: claude(),
  output: {
    say(id, text) {
      process.stdout.write(text);
      talk.heard(id); // On a screen, shown is heard. A voice reports what was really played.
    },
    hush() {}, // Stop talking. On a screen there is nothing to stop.
  },
});

talk.begin();
talk.said("Hi, a table for four on Friday?");
```

| | |
|---|---|
| **Website** | [`decorum-ai/chat`](docs/build/chat.md) serves the chat over HTTP, and `decorum-ai/react` has a hook to show it |
| **Phone** | [`decorum-ai/twilio`](docs/build/phone.md) answers calls to a Twilio number, with interruptions, transfers and voicemail |
| **Models** | Claude, Gemini, any OpenAI-compatible API, or [a fallback chain](docs/build/models.md) |
| **Your backend** | Functions in the same process, or [signed HTTP requests](docs/build/agents-as-data.md) to a server in any language |
| **Crash recovery** | Every step is in `talk.log`, so another server can [resume the conversation](docs/build/running-it.md) |

### Decorum Cloud

[Decorum Cloud](https://decorumhq.com) hosts the same agents for you. It handles phone calls and website chat, and gives you versions,
rollbacks, tests and a log of every conversation.

```bash
npx decorum-ai deploy
```

Your functions keep running on your own server, and we call them with signed requests, so
[set up an address for them](docs/reference/cli.md#deploy) before you deploy. If you write
[evals as data](docs/test/evals.md#an-eval-as-data), they run on every deploy, and a new version only goes live if they pass.

## When to use something else

Decorum is a good fit when the agent takes bookings, handles orders and refunds, or works with customer accounts. For other projects,
these may suit you better:

- **Research agents and long pipelines:** [LangGraph](https://github.com/langchain-ai/langgraph) or
  [Mastra](https://github.com/mastra-ai/mastra).
- **Python projects:** [Parlant](https://github.com/emcie-co/parlant) has similar goals. With Decorum, only your tools can be in Python.
- **Speech-to-speech models or a custom audio pipeline:** [LiveKit Agents](https://github.com/livekit/agents) or
  [Pipecat](https://github.com/pipecat-ai/pipecat).
- **Casual chat without any rules:** a prompt is enough.

There's a longer comparison in [What is Decorum?](docs/start/what-is-decorum.md)

## Status

Decorum is at an early version, and the API may change before 1.0. We list breaking changes in the [changelog](CHANGELOG.md).

## Contributing

Bug reports, examples and fixes are welcome. If you report a bug, please include a log. [CONTRIBUTING.md](CONTRIBUTING.md) explains the setup. Please
report security issues [privately](SECURITY.md).

Decorum is [MIT licensed](LICENSE) and made by the team behind [Penny](https://pennyassistant.com), an AI receptionist for small businesses.
