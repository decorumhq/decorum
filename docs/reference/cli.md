---
title: The command line
description: All commands of the decorum-ai package with their options, the environment variables they read, and every field you can set in decorum.json.
order: 74
---

The `decorum-ai` command creates projects, runs your agent locally and deploys it to Decorum Cloud:

```bash
npx decorum-ai init my-agent && cd my-agent
npm run dev
```

You need Node 24 or later, which runs TypeScript directly. If `decorum-ai` is installed in your project, you can also type
`decorum` for short.

| command | |
|---|---|
| [`init`](#init) | Create a small example project |
| [`dev`](#dev) | Talk to the agent in the browser and see what the engine is doing |
| [`chat`](#chat) | Talk to the agent in the terminal |
| [`check`](#check) | List all problems in the agent and its settings |
| [`evals`](#evals) | Run your evals, with a model playing the user |
| [`deploy`](#deploy) | Test the agent in Decorum Cloud and make it live |

`decorum-ai <command> --help` shows the options of a command, and `--version` prints the version of the package. Error
messages are short and tell you what to do. Add `--debug` to see the stack trace.

## Which agent

Every command except `init` takes the path of an agent. This can be a file or a project folder. If you leave it out, the
command uses the file set in [`decorum.json`](#decorumjson), or `agent.ts` in the current folder.

The default export of the file is an agent, or a function that returns one. If it's a function, every conversation gets its
own agent, which you need if your agent keeps something in memory. The file can also export `start`, with the
[given facts](../concepts/facts.md) that your app would provide at the beginning:

```ts
import { agent, given, lookup } from "decorum-ai";

const customer = given<string>("the number of the customer who is signed in");
const orders = lookup("their orders", { needs: { customer }, do: ({ customer }) => shop.ordersOf(customer) });

export const start = { customer: "C-1001" };

export default agent({ role: "You are Robin, the AI assistant of a bookshop.", can: { orders } });
```

<!-- ts
declare const shop: { ordersOf(customer: string): Promise<string[]> };
-->

## Which model

| variable | |
|---|---|
| `ANTHROPIC_API_KEY` | A key for Claude. Uses `claude-opus-5-6`, with `claude-haiku-5-5` as the reader |
| `GEMINI_API_KEY` | A key for Gemini. Uses `gemini-3.6-flash`, with `gemini-3.5-flash-lite` as the reader |
| `OPENAI_API_KEY` | A key for OpenAI. Uses `gpt-6.1-terra`, with `gpt-6-luna` as the reader |
| `DECORUM_MODEL` | Another model for the conversation |
| `DECORUM_READER` | Another [reader](../build/models.md#the-reader), the model that decides whether a reply was a yes |
| `DECORUM_EFFORT` | How much the main model can think before it replies: `low`, `medium` or `high` |
| `DECORUM_JUDGE` | The model that plays the user in your evals and judges the conversations. Defaults to the main model |
| `OPENAI_BASE_URL` | The URL of another provider with an OpenAI-compatible API |

You only need one key. If you've set more than one, the first one in this table is used. If you choose a model yourself, its
name decides which key is needed: names that start with `claude` go to Anthropic, names that start with `gemini` go to
Google, and all others use the OpenAI API. `DECORUM_MODEL` overrides the model in `decorum.json`, so you can try another one
without changing the file.

`DECORUM_MODEL` can also be a file like `./model.ts`, relative to the folder where you run the command. Its default export
must be a [model of your own](../build/models.md#using-your-own-model), or a function that returns one.

All commands read the `.env` file in your project folder. Variables that are already set take precedence.

`decorum-ai` doesn't install the packages of the model providers. You need `@anthropic-ai/sdk` for Claude and `openai` for
everything else. Projects created with `init` have both.

## init

```bash
npx decorum-ai init [folder] [--no-install]
```

`init` creates an agent that takes reservations, a placeholder for the diary it books into, a test, two evals, the settings
for all of this, and a small server for [Decorum Cloud](#deploy). It doesn't ask any questions and never overwrites a file,
so you can also run it in an existing project.

If the folder had no `package.json`, `init` also installs the packages, using the package manager you started it with. At the
end it prints the next steps.

| option | |
|---|---|
| `--no-install` | Write the files, but don't install the packages |

## dev

```bash
decorum-ai dev [agent…] [--port 7366] [--no-open]
```

This opens a page where you can talk to your agent. Next to the conversation you can see what the engine is doing: what the
user asked for, each fact with where it came from and the words it's based on, the next steps and the reasons for them, and
which of your functions are running, done or failed. It also shows how long you waited for each reply, and how many tokens
the model used.

| option | default | |
|---|---|---|
| `--port <n>` | 7366, or the next free one | The port for the page. 0 picks any free port |
| `--no-open` | | Don't open the browser |

- **When you save a file**, the conversation starts over. You can repeat the same steps with one click and compare the new
  answers with the old ones. If the file has a mistake, the page shows it and continues once you've fixed it. This works for
  every file that the agent imports, and for `.env` and `decorum.json`, but not for files that the agent reads with `fs`.
- **Given facts** can be filled in before you start, and changed during the conversation. Values are read as JSON if possible,
  like `true` or `4`, and as text otherwise.
- **Speak** uses the microphone and the voice of your browser, with the timing of a phone call. You can interrupt the agent.
  You only see the button if your browser supports speech recognition. Some browsers send the audio to their vendor for this.
- **Hang up** leaves the conversation at any point, like a caller would. The last thing you said [still
  counts](../build/running-it.md#when-the-user-leaves), and you can see what happens with it.
- **As a test** and **As an eval** turn the conversation into code that you can copy into a [test without a
  model](../test/without-a-model.md) or an [eval](../test/evals.md).
- **Log for a bug report** copies [everything that happened](../test/logs-and-replay.md), and also works after a crash. It
  includes what you typed or said.

If you pass a folder with several projects in it, you can choose between them on the page.

The page can only be opened on your own computer, and other websites can't talk to it. The values of secret facts aren't sent
to the page. The agent's replies are shown as they are, though, so if a secret ends up in a reply, you'll see it.

## chat

```bash
decorum-ai chat [agent]
```

The same conversation in your terminal, without the view of the engine. Input that starts with a slash is a command:

| | |
|---|---|
| `/yes`, `/no` | Press the button for the current question |
| `/tell <name> <value>` | Set a given fact, as your app would |
| `/quit` | Leave the conversation. The agent still has up to ten seconds to finish working on your last message |

## check

```bash
decorum-ai check [agent] [--json]
```

`check` lists all problems in the agent and in `decorum.json`, and tells you where each one is. If the agent has none, it also
tells you what's left to do before you can run it in Decorum Cloud. It doesn't call a model, so you don't need a key. The exit
code is 1 if there are problems in the agent or in `decorum.json`.

With `--json`, you get the result in this form:

```json
{
  "ok": true,
  "problems": [],
  "cloud": { "ok": false, "problems": ["the agent has no name yet. Add one to decorum.json: \"name\": \"front-desk\""] }
}
```

Each problem has a `file` and a `message`. `cloud` is only included if there are no `problems`.

## evals

```bash
decorum-ai evals [agent] [--only text] [--times 3] [--at 4] [--voice] [--show]
```

Runs your [evals](../test/evals.md) and prints the conversations that failed. Put the evals in the default export of
`evals.ts` next to the agent, or export them as `evals` from the agent's own file. If they mention dates, also export the day
they take place: `export const today = "2026-12-22T10:00"`.

| option | default | |
|---|---|---|
| `--only <text>` | all | Only run evals with this text in their name |
| `--times <n>` | 3 | How often to run each eval. A single run doesn't tell you much |
| `--at <n>` | 4 | How many conversations to run at the same time |
| `--voice` | | Use the timing of a phone call |
| `--show` | | Print all conversations, with what the judge said about them |

The exit code is 1 if an eval fails. Evals call a model, so they cost money. To test your rules for free, write
[tests without a model](../test/without-a-model.md) and run them with `node --test`.

## deploy

```bash
decorum-ai deploy [agent] [--check] [--no-tests] [--project id]
```

This sends the agent and its settings from `decorum.json` to Decorum Cloud. If the tests pass, it goes live as the next
version. Conversations already in progress stay on the version they started with. At the end, you see what changed since the
last version:

```text
Testing inn in the cloud with 2 of your evals. This can take a few minutes.
✓ All tests passed.
✓ Version 2 of inn is live. Conversations already in progress stay on the version they started with.
Talk to it: https://app.decorumhq.com/prj…/agents/inn/try

What changed:
  changed  guests.ask: "how many people" (was "how many guests")
  added    dogs, a text: "Dogs are welcome on the terrace."
```

If nothing has changed, there's no new version and the tests don't run. If someone else has deployed in the meantime, the
command stops and tells you.

| option | |
|---|---|
| `--check` | Only check if the cloud would accept the agent, and show what would change and which tests would run |
| `--no-tests` | Make it live right away, without running its tests. Use this for an urgent fix, or when the models are down |
| `--project <id>` | Stop if the key belongs to a different project. Takes the project's id or name |

| variable | default | |
|---|---|---|
| `DECORUM_API_KEY` | required | An API key of your project, from the [console](https://app.decorumhq.com) |
| `DECORUM_API_URL` | `https://api.decorumhq.com` | A different URL for the API |

### Tests in the cloud

Every eval that [only contains data](../test/evals.md#an-eval-as-data) becomes a test in the cloud, with the same name. The
tests don't call your server. If one fails, the previous version stays live, the exit code is 1, and you see what went wrong
and where to read the conversation:

```text
✗ 1 of 2 tests did not pass, so inn stays as it is.
  - only has a question
    book is not done: It was done with guests 4, day Friday, December 25, 2026, time 6 PM.
    https://app.decorumhq.com/prj…/tests/test…?run=run…
```

- The cloud runs each test once. A model doesn't always do the same thing, so run your evals more often on your own computer
  first, with `decorum-ai evals`.
- The new version also has to pass the tests that only exist in the cloud, and the command lists them. These were created in
  the console, or belong to an eval that you've renamed. They stay until you delete them in the console.
- The `today` of your evals is sent with them. If it has no time, noon is used.
- If there's nothing to test, neither from your evals nor in the cloud, the agent goes live right away, and the command tells
  you so.

### Your code

Your code isn't uploaded. The cloud calls it at the URL in `tools.url`, where your server handles the requests with
[`serve`](../build/agents-as-data.md#tools-on-another-server). If your agent has lookups or acts, you can't deploy it without
this URL.

`init` creates a `server.ts` for this. Start it with `npm start` on a machine that the cloud can reach. It needs the signing
secret of your project, which you'll find in the settings in the console:

| variable | default | |
|---|---|---|
| `DECORUM_SIGNING_SECRET` | required | The secret that the cloud signs its requests with |
| `PORT` | 8080 | The port the server listens on |

## decorum.json

This file has the settings of your project. You don't need any of them to talk to an agent on your own computer. To deploy,
you need at least a `name`. Unknown fields are errors, so you'll notice typos.

```json
{
  "$schema": "https://decorumhq.com/schema/decorum.json",
  "name": "inn",
  "agent": "agent.ts",
  "tools": { "url": "https://lakeside.example/decorum" },
  "voice": { "hints": ["Lakeside", "Robin"] },
  "limits": { "callMinutes": 15 },
  "voicemail": { "greeting": "This is the Lakeside Inn. Please leave a message after the tone." },
  "labels": { "team": "front desk" }
}
```

With `$schema`, your editor can complete and check the file. Texts that the user hears can be a string, or an object with one
text for each of the agent's languages: `{ "en": "…", "es": "…" }`.

| field | default | |
|---|---|---|
| `name` | | The name of the agent in the cloud. Up to 128 letters, digits, and `_` `.` `:` `-` |
| `agent` | `agent.ts` | The file with the agent. This setting isn't sent to the cloud |
| `tools.url` | | The URL of the server that runs your lookups and acts |
| `tools.headers` | none | Sent with every request. Don't put secrets here. You don't need them, because requests are signed |
| `model.reply` | `gemini-3.6-flash` | The model that writes the replies |
| `model.read` | `gemini-3.5-flash-lite` | The model that reads whether a reply is a yes, and checks messages for `watch` facts |
| `model.fallback` | `["claude-haiku-5-5"]` | Up to 5 backup models, tried in this order if the first one fails or is slow |
| `model.effort` | `low` | How much the model can think before it replies: `low`, `medium` or `high` |
| `voice.provider` | `ElevenLabs` | `ElevenLabs`, `Google` or `Amazon` |
| `voice.id` | chosen by the cloud | The provider's name for the voice |
| `voice.speed` | 1 | From 0.5 to 2 |
| `voice.hints` | none | Up to 100 names and words that are easy to mishear |
| `voice.interruptible` | `true` | Whether the caller can interrupt the agent |
| `voice.interruptOpening` | `false` | Whether the caller can also interrupt the opening |
| `voice.sensitivity` | `medium` | How easily a sound counts as an interruption: `low`, `medium` or `high` |
| `start.url` | | The cloud calls your server here before every conversation, for anything that can differ between conversations, such as who is calling |
| `start.onFailure` | `start` | What happens if your server doesn't respond in time: `start`, `voicemail` or `decline` |
| `limits.callMinutes` | 30 | The maximum length of a call, up to 240 |
| `limits.chatHours` | 24 | The maximum length of a chat, up to 24 |
| `limits.chatMessages` | 100 | The most messages one user can send in a chat, up to 1,000 |
| `limits.chatIdleMinutes` | 30 | A chat ends after this many minutes without activity, up to 1,440 |
| `limits.messageLength` | 4,000 | The most characters a chat message can have, up to 10,000 |
| `limits.closing` | a sentence in English | Said when a limit is reached. Required for every other language that the agent speaks |
| `timeZone` | `UTC` | The agent's time zone, like `America/New_York`, so it knows what day it is |
| `voicemail.greeting` | | Said before the tone. Without `voicemail`, the agent doesn't take messages |
| `voicemail.maxSeconds` | 120 | The maximum length of a message, up to 600 |
| `voicemail.transcribe` | `true` | Whether messages are also transcribed |
| `keepDays` | 30 | How many days a conversation is kept after it ends, up to 3,650 |
| `labels` | none | Up to 20 tags of your own, for finding the agent |

These are the defaults in the cloud. On your own computer, only `agent`, `model` and `timeZone` matter. If you don't set
`model.reply`, your key decides which model is used, and without a `timeZone`, the agent uses the time of your computer.
