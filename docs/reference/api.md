---
title: API reference
description: Every function, class and type exported by decorum-ai, with options and defaults, and links to the pages that explain how to use them.
order: 71
---

This page lists everything the package exports. Your editor shows the same information while you type, since all of it is typed
and commented. Times are in milliseconds unless an option says otherwise.

| Import from | |
|---|---|
| `decorum-ai` | Everything on this page, unless it says otherwise |
| `decorum-ai/claude`, `decorum-ai/openai`, `decorum-ai/gemini` | [Providers](#providers) |
| `decorum-ai/chat`, `decorum-ai/client`, `decorum-ai/react`, `decorum-ai/node` | [Chat over HTTP](#chat) |
| `decorum-ai/twilio` | [Phone calls](#phone) |
| `decorum-ai/test` | [`rehearse`](#testing) |
| `decorum-ai/core` | The generated engine, for tools that go through a log [step by step](../test/logs-and-replay.md#step-by-step) |

## Facts

Each of these returns a `Fact<T>`, where `T` is the type of the value your functions receive.

| | |
|---|---|
| `ask(about, options?)` | The user says it. Options: `needs`, `lasts`, `secret`, `as`, `optional`, `unasked`, `slow`. [Asking](../build/asking.md) |
| `infer(about, options?)` | The model works it out. Options: `needs`, `lasts`, `secret`, `as`, `optional`. [Asking](../build/asking.md#what-the-model-works-out) |
| `pick(about, { list }, options?)` | The user chooses from a list. It takes exactly one list. Options: `needs`, `lasts`, `secret`. [Lists](../build/looking-things-up.md#lists-to-choose-from) |
| `lookup(about, work)` | Your function looks it up. [Looking things up](../build/looking-things-up.md) |
| `act(about, work)` | Your function does it. [Acting](../build/acting.md) |
| `say(line, options?)` | Exact words the user has to hear. Options: `needs`, `lasts`. [Exact words](../build/exact-words-and-locked-text.md) |
| `know(about, text, options?)` | Reference text. Option: `needs`. [Locked text](../build/exact-words-and-locked-text.md#locked-text) |
| `given<T>(about, options?)` | Your app provides it. Options: `lasts`, `secret`, `chosen`. [Facts](../concepts/facts.md) |
| `watch(about)` | A separate model call checks every message for it. [Watching](../concepts/watching.md) |

### Fact options

| Option | Used by | Default | |
|---|---|---|---|
| `needs` | all but `given` and `watch` | none | What has to be known first. |
| `lasts` | `ask`, `infer`, `pick`, `say`, `given` | forever | How long the value stays valid. |
| `secret` | all but `say`, `know` and `watch` | `false` | The model sees that the value is known, but not what it is. |
| `as` | `ask`, `infer` | `text` | The [kind](#kinds) of value. |
| `optional` | `ask`, `infer` | | `true` or [`Words`](#types). Lets the user leave it out. |
| `unasked` | `ask` | `false` | The agent doesn't ask for it. Needs `optional`. |
| `slow` | `ask` | `false` | The agent waits four times as long before it checks in. |
| `chosen` | `given` | `false` | Set this if the user chooses the value in your app. An act that was done for one value then doesn't count as done for another. |

### Options for `lookup` and `act`

| Option | Used by | Default | |
|---|---|---|---|
| `needs`, `secret` | both | | Same as above. |
| `do(values, call)` | both | required | Your function. |
| `text(value, language)` | both | | Turns the result into the words that are said aloud and shown to the model. Called once for each language of the agent. |
| `wait` | both | | Said while your function is running. |
| `limit` | both | the `limit` of the pace; 3 hours with `away` | The timeout for your function. |
| `tries` | both | 3, counting errors only | How many failed attempts are allowed. If you set it, a `no` counts as a failed attempt too. An act is never retried after an error. |
| `refresh` | `lookup` | forever | How long the result stays valid. |
| `suppose` | `lookup` | `true` | Whether the lookup can also run for a [what-if](../concepts/changes-of-mind.md#what-if). |
| `confirm` | `act` | required | The question the user has to say yes to, or `false`. |
| `button` | `act` | `false` | Only a button or a key counts as a yes. |
| `done` | `act` | | Said when the act is done. |
| `unsure` | `act` | the model finds the words | Said if there's no way to tell whether the act was done, for example after a timeout. |
| `changes` | `act` | all lookups that are not secret | What is out of date once the act is done. |
| `again` | `act` | `false` | Set this if your function can be called again with the same `key` without doing the work twice. |
| `away` | `act` | `false` | Set this if the user leaves the conversation for the act, for example in a call transfer. |

### Inside `do`

| | |
|---|---|
| `choices(items, text, { note }?)` | Returns a list to pick from, as a `Choices<T>`. `text` gives the text for an item, or one text for each language. |
| `no(reason, options?)` | Turns the request down with a reason. It throws. `NoOptions`: `say`, `stale`, `free`. [When the answer is no](../build/looking-things-up.md#when-the-answer-is-no) |
| `worded(value, text)` | A value together with the words for it, where you can't use the `text` option: in the functions of `fromConfig`, and for values you pass with `given` or `tell`. `text` is one text, or one for each language. |

The second argument is a `Call` with `key`, `signal`, `language`, `said` and `consent`. Behind `serve` it also has `about`, which
holds everything else that came with the request, such as the name of the conversation. `Consent` has `question`, `reply`, `by` and
`at`. [What your function gets](../build/acting.md#what-your-function-gets)

## Language

`language` is a fact that every agent with several `languages` has. A lookup
[needs it](../concepts/languages.md#lookups-that-depend-on-the-language) if its result depends on the language.

`among(languages, written)` takes a tag like `es-MX` or a name like "Spanish" and returns the matching entry of `languages`, or
`undefined`. A conversation uses it to read its `language` option.

## Conditions

You use these in `needs`. [Conditions](../concepts/needs.md#conditions)

| | |
|---|---|
| `answered(fact)` | The fact is known, even if its value is `false`. |
| `is(fact, value)` | It is known and has this value. |
| `isNot(fact, value)` | It is known and has a different value. |
| `atMost(fact, limit)` | It is a number, and the limit or lower. The limit can have up to four decimals. |
| `atLeast(fact, limit)` | It is a number, and the limit or higher. The limit can have up to four decimals. |
| `either(way, way, …)` | At least one way has to be met. If a way has several needs, all of them have to be met. |

## Kinds

These go into the `as` option. [Kinds](../build/asking.md#kinds)

`text`, `number`, `digits(count)`, `yesNo`, `yesNoAs(yes, no)`, `date`, `dateIn(locale)`, `time`, `timeIn(locale)`, `phone`,
`phoneIn(countryCode)`, `email`, `oneOf(…values)`

To write [your own kind](../build/asking.md#custom-kinds), use the type `Kind<T>`. It has three fields:

- `hint` tells the model how to write the value.
- `read(written, language, quote)` is called for each language of the agent. It returns a `value` with its `text`, a `problem`, or
  `undefined`.
- `config` is a `KindConfig`, which says how the kind is written in [JSON](configuration.md#kinds).

## The agent

`agent(options)` checks the configuration and returns an `Agent`. If something is wrong, it throws an `AgentError` whose `problems`
contains [all the messages](../troubleshooting.md#the-agent-does-not-start). `agent.spec` is the form the engine works with.

`AgentOptions`:

| Option | Default | |
|---|---|---|
| `role` | required | Who the agent is, in the second person. |
| `opening` | none | The first thing it says. |
| `can` | `{}` | What users can ask for, by name. |
| `knows` | `{}` | Reference text: strings, or `know(…)`. |
| `always` | `{}` | What the agent notes, looks up, says or does without being asked. |
| `guidance` | `[]` | Advice for the model, which follows it most of the time. |
| `human` | `false` | Whether the model can [hand over to a person](../build/people-taking-over.md). |
| `languages` | | The [languages](../concepts/languages.md) the agent speaks. It starts in the first one. |
| `pace` | `chatPace`, or the pace of the output | How long a [silence](../concepts/time-and-silence.md#pace) can last. |
| `fillers` | `["One moment.", "Let me see.", "Just a second."]` | Said to break a silence. |
| `fallback` | `"Sorry, I missed that. Could you say it again?"` | Said if the model can't be reached or has nothing to say. |
| `bare` | `false` | Leaves out the built-in advice on how to talk. |

## Conversation

`new Conversation(agent, options)` runs a single conversation. [Running a conversation](../build/running-it.md)

`ConversationOptions`:

| Option | Default | |
|---|---|---|
| `model` | required | A `Model`. |
| `output` | required | An `Output` with `say` and `hush`. `close`, `handoff`, `leave` and `pace` are optional. |
| `reader` | the `model` | Decides whether a reply is a yes. |
| `watcher` | the `reader` | Checks messages for `watch` facts. |
| `given` | `{}` | Values for `given` facts. |
| `opening` | the agent's | A different opening for this conversation. |
| `language` | the agent's first | The language to start in. |
| `without` | `[]` | What this conversation doesn't offer, by name. |
| `id` | a random UUID | Part of every `key`. |
| `today` | from the clock | A date like `2026-12-22`, or a date and time like `2026-12-22T18:00`. |
| `timeZone` | the machine's | For example `America/New_York`. |
| `clock` | `systemClock` | A `Clock`: `now()` and `at(time, call)`. |
| `onStep(entry, state)` | | Called with every event, before the engine acts on it. |
| `ready()` | | Resolves when all entries so far are stored. Nothing is said or done before that. If it rejects, nothing more goes out. |
| `onError(error, where)` | logs to the console | Called with every error. |

| Member | |
|---|---|
| `Conversation.resume(agent, log, options)` | Continues a conversation from its log. |
| `begin()` | Starts the conversation with the opening. |
| `said(text, seen?, key?)` | The user has finished saying this. |
| `speaking()` | The user has started to talk. |
| `maybe(text)` | The user has probably finished saying this. |
| `heard(id)` | All of this utterance was played or shown. |
| `cut(id, text)` | Only this part of the utterance was played or shown. |
| `press(yes, id?)` | The user pressed a button or a key. |
| `asking` | The id of the question a button or key would answer now, or `null`. |
| `tell(name, value)` | Sets a `given` fact. `undefined` takes it back. |
| `speak(language)` | Changes the language. |
| `language` | The language the user is speaking. |
| `finish(text)` | Ends the conversation with these words. |
| `end({ atOnce? })` | The user has left. The engine still finishes [what they said last](../build/running-it.md#when-the-user-leaves), unless you set `atOnce`. Resolves once nothing is running. |
| `ended` | Whether the user or the agent has left. |
| `interrupted()` | The connection dropped. |
| `quiet()` | Resolves when everything was played or cut. |
| `id`, `spec`, `log`, `state`, `known` | For inspecting the conversation. `log` is a list of `Entry`. |
| `ignored` | Names in `given`, `without` and `language` that this agent doesn't have. |

## Voice

`new Voice(mouth, hooks?)` is an `Output` that speaks. `attach(conversation)` connects it to a conversation and returns that
conversation. [Voice](../build/voice.md)

- `Mouth`: `speak(text, signal)` resolves with the part that was heard.
- `VoiceHooks`: `handoff(reason)`, `leave()`, `broken(error)`.
- `Pace`: `first`, `again`, `limit`, `quiet`, `nudges`, `watch`. The [defaults](../concepts/time-and-silence.md#pace) are in
  `chatPace` and `voicePace`.

## Chat

The [Chat](../build/chat.md) page explains how these fit together.

From `decorum-ai/chat`:

| | |
|---|---|
| `chat(agent, options)` | Returns a `ChatHandler`, a function that takes a `Request` and returns a `Response`. It also has `tell(id, fact, value)`. |
| `memoryStore()`, `Store`, `About`, `Stored` | The same as for any [log](#logs). |
| `feedOf(spec, log)` | Turns a log into a list of `ChatEvent`. `Feed` does the same for one entry at a time. |
| `issue(id, secret, now)`, `chatOf(token, secrets, now)`, `tokenLasts` | Create and read a chat token, and how long a token is valid. |
| `Opening`, `Opened`, `Happening`, `Refused`, `EndReason` | The data that goes between the browser and the server. |
| `actionsFor(agent, limits)` | What a page can do, for [a server of your own](../build/chat.md#writing-your-own-server). It maps `messages`, `press`, `heard`, `language` and `end` to functions that check a `Body` and return an `Action`. |
| `Refusal` | The error those functions throw. It has `status`, `code`, `headers`, and a complete `response`. |

`ChatOptions`:

| Option | Default | |
|---|---|---|
| `model` | required | As in a [conversation](#conversation). |
| `secret` | required | Signs the chat tokens. Pass several while you're replacing one. |
| `reader`, `clock`, `onError` | | As in a [conversation](#conversation). |
| `store` | `memoryStore()` | Where chats are stored. |
| `start(request, opening)` | | Decides about a new chat, and returns a `Start` or a `Response`. |
| `authorize(request, chat)` | | Called for every request to a chat. |
| `handoff(chat, reason)` | | Called when a person has to take over. The chat is a `HandedOver` with `id`, `metadata`, `spec` and `log`. |
| `path` | `"/chat"` | The path on your site. |
| `origins` | `[]` | Other sites that can use the chat. |
| `limits` | `{ message: 4000, perMinute: 20, body: 32768 }` | The `Limits` for each chat. |
| `idle` | 5 minutes | How long a chat stays in memory when nobody is using it. |

From `decorum-ai/client`, for the browser: `connect(options)` returns a `Client`. It has a `Snapshot` of what to show, including a
list of `Message`, and the `Actions` a user can take. `ConnectOptions`: `url`, `start`, `id`, `token`, `remember`, `fetch`.

From `decorum-ai/react`: `useConversation(options)` takes the same options and returns a `UsedConversation`.

From `decorum-ai/node`:

- `listen(handler, port, options?)` starts a server for a handler. `ListenOptions`: `host`, `proxy`.
- `addressOf(request)` returns the address a request came from.
- `fileStore(folder)` is a `Store` that writes to files. Ids can only contain letters and digits.

## Phone

The [Phone](../build/phone.md) page explains how these fit together. They're all in `decorum-ai/twilio`.

| | |
|---|---|
| `phone(agent, options)` | Returns a `PhoneHandler`, a function that takes a `Request` and returns a `Response`. It also has `upgrade` and `tell`. |
| `transfer(options)` | Return this from an act with `away` to call someone. The result is a `Transfer`. `TransferOptions`: `to`, `ring`, `announce`, `accept`, `callerId`. |
| `memoryStore()`, `Store`, `About`, `Stored` | The same as for any [log](#logs). |
| `Relay`, `RelayOptions` | Connects a conversation to a WebSocket from Twilio, for both speaking and listening. `hungUp()` ends the conversation. `closed()` only reports that the connection is lost. |
| `frameOf(data)`, `Frame`, `RelayMessage` | The messages Twilio sends over that WebSocket, and the ones it accepts. |
| `signed(…)`, `Signed` | Checks whether a request comes from Twilio. |
| `twiml` | Writes the instructions for Twilio. |

`PhoneOptions`:

| Option | Default | |
|---|---|---|
| `url` | required | The address where Twilio reaches your server. |
| `authToken` | required | The token Twilio signs its requests with. |
| `model` | required | As in a [conversation](#conversation). |
| `reader`, `clock`, `onError` | | As in a [conversation](#conversation). |
| `languages` | `[{ code: "en-US" }]` | The voice and the speech recognition for each language of the agent. |
| `hints` | `[]` | Words the transcription may not know. |
| `start(caller)` | | Called with a `Caller` before a call is answered. Returns a `Start`. |
| `minutes` | 30 | The maximum length of a call. |
| `goodbye` | `"I'm sorry, but our time is up. Goodbye."` | Said when a call reaches that length. Can be one text for each language. |
| `person` | | Who to call if the agent hands over. Required with `human: true`. |
| `voicemail` | | `VoicemailOptions`: `greeting`, `seconds` (120), and `onMessage`, which gets a `Message`. |
| `apology` | `"I'm sorry, something is wrong on our side. Please call again later."` | Said if the agent can't talk and there's no voicemail. |
| `say` | | The voice for announcements. |
| `store` | `memoryStore()` | Where calls are stored. |
| `onEnd(ended)` | | Called once for each call with an `Ended`: `caller`, `reason` (an `EndReason`), `seconds` and `talk`. |

`upgrade` takes a `Socket`, which is the WebSocket, and a `Handshake`, which is the request that opened it.

## Providers

The [Models](../build/models.md) page covers all of these.

`claude(options?)`, from `decorum-ai/claude`. `ClaudeOptions`:

| Option | Default |
|---|---|
| `model` | `"claude-opus-5-6"` |
| `effort` | `"low"`; can also be `"medium"`, `"high"`, `"xhigh"` or `"max"` |
| `thinking` | the model's own default; `false` turns it off |
| `maxTokens` | `4096` |
| `client` | `new Anthropic()` |
| `onUsage(usage)` | |

`openai(options)`, from `decorum-ai/openai`. `OpenAiOptions`:

| Option | Default |
|---|---|
| `model` | required |
| `client` | `new OpenAI()` |
| `extra` | `{}`; anything else you want in the request |
| `onUsage(usage)` | |

`gemini(options?)`, from `decorum-ai/gemini`. `GeminiOptions`:

| Option | Default |
|---|---|
| `model` | `"gemini-3.6-flash"` |
| `apiKey` | `GEMINI_API_KEY` from the environment |
| `effort` | the lowest the model supports: `"none"` for Gemini 2, `"minimal"` for 3 to 3.7, otherwise `"low"` |
| `extra` | `{}` |
| `onUsage(usage)` | |

`fallback(models, options?)` combines several models into one. `FallbackOptions`:

| Option | Default |
|---|---|
| `after` | `2500`; how long to wait for a model before asking the next one as well |
| `rest` | `30000`; how long a model that failed or was slow is only asked last |
| `onError(error, index)` | |

## A model of your own

The [Models](../build/models.md#using-your-own-model) page shows how to use these.

| | |
|---|---|
| `Model` | `reply(request, signal)`, `read(exchange, signal)`, and optionally `watch(lookout, signal)`. |
| `Request` | Has a `prompt`, which is a `Prompt` with `system`, `messages` and `situation`. |
| `Exchange`, `Reading` | An exchange has the `question` and the `reply`. A reading is `"yes"`, `"no"` or `"other"`. |
| `Lookout` | What `watch` gets: the `exchange` and the `signs`. If the agent has several languages, also its `languages` and the `language` spoken so far. |
| `Sign` | Something to watch for: `name`, `about`, and `now`, which says whether it has already been seen. |
| `Sighting` | What `watch` returns: `shows`, with `true` or `false` under the name of a sign, and the `language` if the user has switched to another one. |
| `Chunk` | What `reply` yields: `text`, then `spoken`, then at most one `note`. |
| `Usage` | `model`, `input`, `cached`, `written` and `output`, in tokens. |
| `chunksOf(stream)` | Splits a stream of text into chunks. |
| `turnsOf(prompt)` | Returns the prompt as messages that alternate between user and assistant. |
| `reader(answer)` | Builds `read` and `watch` from a function that answers a prompt. |
| `readingPrompt(exchange)`, `readingOf(answer)` | The prompt that asks whether a reply is a yes, and the function that interprets the answer. |
| `watchingPrompt(lookout)`, `sightingOf(answer, lookout)` | The same for `watch`. |
| `withoutThoughts(stream)` | Removes everything between `<think>` tags. |
| `Declined` | Throw this error if the provider declines to answer. |

## Logs

[Logs and replay](../test/logs-and-replay.md)

| | |
|---|---|
| `replay(spec, log)` | Returns the state after a log. |
| `transcript(spec, log)` | A readable version of a log: a list of `Said`, with `at`, `who`, `text` and `waited`. |
| `explain(spec, state)` | Returns an `Explanation` with `goals` and `facts`. Each `Goal` has its next `Step`s, and each fact is a `Standing`. |
| `delays(spec, log)` | A list of `Delay`: `at`, `sound` and `words`. |
| `Entry` | One line of a log: `time`, `event`, and `key` if the message had one. |
| `new Journal(options)` | Stores a log while it grows. Pass `keep` to `onStep` and `written` to `ready`. `stored` is the number of entries that are safe. `JournalOptions`: `store`, `id`, `clock`, `stored` (0), `patience` (5000), `onError`. [Resuming after a crash](../build/running-it.md#resuming-after-a-crash) |
| `Elsewhere` | The error a journal reports if another server has taken over the conversation. |
| `Store` | Where conversations are stored: `create(id, about)`, `append(id, entries, from)`, and `load(id)`, which returns a `Stored` with its `About` and its log. `About` includes the `Settings` of the conversation (`opening`, `without`, `today`, `timeZone`). Another server needs them to continue in the same way. |
| `memoryStore()` | A `Store` that keeps conversations in memory for a day. |
| `Event`, `Effect`, `State` | The engine's input, its output, and what it remembers. These can change in any version. |

## Testing

| | |
|---|---|
| `rehearse(agent, options?)` | From `decorum-ai/test`. Resolves with a `Rehearsal`. `RehearsalOptions` are the options of a conversation, plus `now`. `Understood` is what the model makes of the user's words. [Testing without a model](../test/without-a-model.md) |
| `FakeClock` | From `decorum-ai/test`. A `Clock` that you move forward with `pass(ms)`. |
| `ScriptedModel(lines, options?)` | A model that follows a script. A `Line` has `say`, `note`, `after`, `fail`, `decline`. Options: `read`, `watch`, `sleep`. Members: `requests`, `exchanges`, `left`. |
| `evaluate(agent, evals, options)` | Runs conversations with the agent and checks them. Resolves with a list of `Trial`. [Evals](../test/evals.md) |

`Eval`, `Turn`, `StandIn`, `Claim`, `Outcome` and `EvalOptions` are described under [Evals](../test/evals.md). A `Trial` has `eval`,
`problems`, `verdicts`, `transcript`, `delays` and `talk`. A `Verdict` has `statement`, `holds` and `why`.

## Agents as data

[Agents as data](../build/agents-as-data.md)

| | |
|---|---|
| `fromConfig(config, tools)` | Builds an agent from an `AgentConfig`. `Tools` are your functions by name, or one function for all of them. Each is a `Tool`. |
| `toConfig(agent)` | Turns an agent back into an `AgentConfig`. |
| `agentSchema` | The JSON schema, the same as at `https://decorumhq.com/schema/agent.json`. |
| `serve(agent or tools, options)` | Answers signed requests. `ServeOptions`: `secret` (one or several) and `onError(error, call)`. |
| `remote(options)` | Tools that run on another server. `RemoteOptions`: `url`, `secret`, `about`, `fetch`. |
| `sign(body, secret, now?)` | Returns the signature for a request. |
| `verified(request, secret, now?)` | Returns the body of a signed request, or `undefined`. |
| `signatureHeader` | `"decorum-signature"` |
| `ToolCall`, `ToolAnswer` | [The request](../build/agents-as-data.md#the-request) and [the response](../build/agents-as-data.md#the-response). |
| `FactConfig`, `NeedConfig`, `KnowConfig` | The parts of an `AgentConfig`. [Configuration](configuration.md) |

## Types

| | |
|---|---|
| `Words` | A text, or one for each language: `{ en: "Hi", es: "Hola" }`. |
| `Fact<T>`, `Condition<T>`, `Either` | What the functions above return. |
| `Need`, `Needs` | A need is a fact, a condition or a list of conditions. `Needs` is an object of them by name. |
| `Values<N>` | What `do` receives for these needs. |
| `Optional` | The options `optional` and `unasked`. |
| `Plain<T>` | A value after it was stored as JSON. A `Date`, for example, becomes a string. |
