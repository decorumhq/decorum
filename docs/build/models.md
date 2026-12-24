---
title: Models
description: Choose the models for your agent. Use Claude, Gemini, OpenAI or a compatible provider, add a fallback for outages, or connect a model of your own.
order: 31
---

An agent needs one model for the conversation itself. You can add one or two smaller ones that only read what the user
says:

```ts
import { agent, Conversation, fallback, type Output, type Usage } from "decorum-ai";
import { claude } from "decorum-ai/claude";
import { gemini } from "decorum-ai/gemini";
import { openai } from "decorum-ai/openai";

const talk = new Conversation(agent({ role: "You are Robin, the AI assistant of a bookshop." }), {
  model: claude(),
  reader: claude({ model: "claude-haiku-5-5", thinking: false }),
  output,
});
```

<!-- ts
declare const output: Output;
-->

The model doesn't get any tools. It only has to stream text and follow instructions. It writes what it wants to say,
followed by [a note](../reference/prompt.md) in JSON. Your rules apply with any model, but how well the agent helps
people depends on the one you choose, so run your [evals](../test/evals.md) with it first.

## The reader

The `reader` has two small jobs, and only sees the last exchange for both:

- It decides whether a reply was a [yes](../concepts/consent.md), while the main model is preparing its answer.
- It looks for the things your agent [watches for](../concepts/watching.md). You can use another model for this with
  `watcher`.

If you don't set a `reader`, the main model does both. A small, fast model means less waiting for the user. Test it with
your own `confirm` lines first, since it decides whether a spoken yes counts.

## Claude

```bash
npm install @anthropic-ai/sdk
```

`claude()` uses `claude-opus-5-6` and reads the key from `ANTHROPIC_API_KEY`. All options are in the [API
reference](../reference/api.md#providers).

- `model` can be any model that accepts `effort`. Some older ones don't.
- `effort` is how much the model thinks before it speaks. The default is `low`, because the user is waiting.
- `thinking: false` turns thinking off, on models that allow it.
- The part of the prompt that stays the same is cached.
- If a safety check declines a request, the API can try another model within the same call. That doesn't work for [every
  model](https://platform.claude.com/docs/en/build-with-claude/refusals-and-fallback/reference/fallback-models). If it
  doesn't help, the agent says its `fallback` line and continues without the message that was declined.
- Claude Opus 5.6 [requires 30-day data
  retention](https://platform.claude.com/docs/en/manage-claude/api-and-data-retention), with exceptions for some
  organizations. If yours doesn't allow it, use another model.

## OpenAI and compatible providers

```bash
npm install openai
```

`openai({ model: "…" })` works with every provider that supports the OpenAI chat completions API. Use `client` to set the
address:

```ts
import OpenAI from "openai";

const local = openai({
  model: "my-model",
  client: new OpenAI({ baseURL: "http://localhost:11434/v1", apiKey: "none" }),
  extra: { temperature: 0.4 },
});
```

`extra` is added to every request. If a model writes its thoughts between `<think>` tags before the answer, they're
removed. If yours marks them differently, turn that off at the provider, or the agent will read them aloud.

## Gemini

`gemini()` also needs the `openai` package, because it uses Google's OpenAI-compatible API. It uses `gemini-3.6-flash`
and reads the key from `GEMINI_API_KEY`. `effort` defaults to the lowest setting the model has.

## When a provider is down

`fallback` turns several models into one. Take them from different providers:

```ts
const model = fallback([claude(), gemini()], { onError: (error, index) => console.warn("model", index, error) });
```

- If the first model fails, the next one is called right away.
- If the first one hasn't started to answer after 2.5 seconds, the next one is called too. Whichever starts first gives
  the whole answer, and the other is stopped. `after` changes the 2.5 seconds.
- A model that failed or was too slow is called last for the next 30 seconds. `rest` changes that.

If an answer breaks off in the middle, the other model doesn't take over. It counts as a failed call.

A failed call is retried once. If that fails too, the agent says its `fallback` line, and the user can try again. If the
`reader` couldn't read a reply, it doesn't count as a yes and the question is asked again. A user who has
[hung up](running-it.md#when-the-user-leaves) can't try again, so in that case the call is retried until the time is up.

## Counting tokens

`claude`, `openai` and `gemini` all take an `onUsage` function. It's called after every call that finishes, including
calls by the reader. If a call is stopped because the user keeps talking, it isn't reported.

```ts
const counted = claude({
  onUsage: ({ model, input, cached, written, output }: Usage) => console.log(model, input, cached, written, output),
});
```

`input` is what was read in full. `cached` was read from the provider's cache, and `written` was written to it.

## Using your own model

A model is any object with a `reply` and a `read`. Two helpers do most of the work. `chunksOf` splits a stream of text
into the words to say and the note. `reader` makes `read` and `watch` out of a function that answers one short prompt:

```ts
import { chunksOf, type Model, reader, turnsOf } from "decorum-ai";

const mine: Model = {
  reply: ({ prompt }, signal) => chunksOf(stream({ system: prompt.system, turns: turnsOf(prompt) }, signal)),
  ...reader((question, signal) => complete(question, signal)),
};
```

<!-- ts
declare function stream(prompt: { system: string; turns: ReturnType<typeof turnsOf> }, signal: AbortSignal): AsyncIterable<string>;
declare function complete(prompt: string, signal: AbortSignal): Promise<string>;
-->

- `prompt.system` never changes during a conversation. `turnsOf(prompt)` returns the messages, which alternate and start
  with the user. The last one ends with the current state of the conversation, so cache what comes before it.
- Stop when `signal` is aborted.
- If the answer breaks off, throw an error. If the provider declines to answer, throw `new Declined()`, and the engine
  won't ask the same thing again.
- `withoutThoughts` removes anything between `<think>` tags at the start.
- If the short prompt is declined or cut off, return an empty string.

## Next

- [Evals](../test/evals.md): compare two models on your own agent.
- [The prompt](../reference/prompt.md): what the model sees.
- [API reference](../reference/api.md): all options.
