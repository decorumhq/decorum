# Recordings of phone calls

They show what the phone code of the TypeScript library (commit 2627fe4) did with each request of Twilio, message of a WebSocket,
answer of the store and tick of the clock. An implementation in another language gets the same inputs and has to do the same.

| File | Contents |
|---|---|
| `phone.jsonl.gz` | 265 calls that were written by hand, one for each thing that can happen, a random one for a rare order of events, which ends right after it, and 508 single functions |
| `../decorum-recordings/phone-1.jsonl.gz` to `phone-8.jsonl.gz` | The same calls, 2,580 calls with a hang-up, a crash or something else at every quarter of a second, 2,999 random calls, and more single functions. They aren't in the repository. |

```sh
cd conformance/record
node record-phone.ts ../../../decorum-0.1                  # records phone.jsonl.gz; the same copy gives the same bytes
node record-phone.ts ../../../decorum-0.1 <folder> 1/8     # records one of eight parts of the large set
node check-phone.ts ../../../decorum-0.1 [files]           # replays them and compares every step
node check-phone.ts --change=2000 ../../../decorum-0.1     # changes single values and has to notice it
node show-phone.ts "hangs up after"                              # prints the calls whose name contains the text
```

You need Node 24. Nothing uses the network or a model.

To see which decisions the recordings reach, and which mistakes in the phone code they'd miss:

```sh
NODE_V8_COVERAGE=<folder> node check-phone.ts
node phone/coverage.ts <folder>
node --expose-internals phone/mistakes.ts ../../../decorum-0.1 twilio/call,twilio/relay:90    # a file, or a line of it
```

`mistakes.ts` changes one thing at a time in the phone code while it's loaded, and checks whether `phone.jsonl.gz` notices. For all
files that's about 1,260 mistakes and ten minutes.

## Lines

Each line is a JSON object. `kind` says what it is. Only `\n` ends a line. Some texts contain U+2028, U+0085 and the like on purpose,
and a few libraries, such as `splitlines` in Python, would split a line there.

- `agent`: an agent that the calls use. `agent` is what a developer writes, as JSON.
- `spec`: the compiled form of an agent, with the pace of a phone call. Each conversation refers to one, because `start` can
  change it.
- `call`: one scenario, with everything that has to do with it. It often has one phone call, and sometimes several. `setup` is
  what's known before, and `steps` is what happened.
- Everything else is a single function, with `in` and `out`. See below.

`setup.phone` has the options of `phone` that are data. `setup.app` says which functions the application has: `start`, `onEnd` and
`reader` are there if they're `true`, and the store and `onError` are there unless they're `false`. `onMessage` is there if
there's a `voicemail`. Without `onError`, errors go to the console.

**A step** is one input with everything that it led to at once: `{"at", "server", "in", "out"}`. `at` is the time in milliseconds since
1970. `server` is the number of the server that gets the input. All servers of a scenario share one store, and each has its own
memory. The next input only comes when the server has nothing left to do. If a timer is due at the time of another input, the one
that was set up first comes first.

Whatever takes time is asked for in one step, and its answer comes as an input of a later one, often with the same time. The two
belong together through `call`, such as `append:4` for the fourth `append` of the scenario. Some questions are never answered.

## Inputs

| `kind` | Fields |
|---|---|
| `server` | A server starts |
| `crash` | A server is gone, with its timers, its WebSockets and everything that it was waiting for |
| `request` | A request, with a number in `request`: `method`, `url`, `headers`, and the `body` as text or as `bytes` in base64 |
| `socket` | A WebSocket with the number `socket` has been opened. `headers` are those of the request that opened it, with names in lower case. If it's a list of pairs, they're the `Headers` of the web, where upper and lower case don't matter. |
| `frame` | A text message from a WebSocket, in `data` |
| `closed` | A WebSocket was closed, with an `error` if it broke |
| `timer` | The time of a `timer` has come |
| `tell` | The application calls `tell(id, fact, value)`. Without a `value`, it's `undefined`. |
| `answered` | The answer to a `call`, in `value`. Without one, it's `undefined`. |
| `failed` | A `call` has failed with `error`. `declined` means that the model has declined to answer. |
| `chunk` | A part of the answer to a `reply` |

## Outputs

| `kind` | Fields |
|---|---|
| `respond` | The response to a `request`: `status`, `headers`, `body` |
| `send`, `close` | A message for a WebSocket in `data`, or its end |
| `sign` | HMAC-SHA1 of `text` with `token`, both as UTF-8. The answer is in base64. A real implementation can do that at once. |
| `create`, `append`, `load` | Calls of the store. An `append` writes `entries` at the position `from`. The answer `false` means that the log has another length by now. |
| `start`, `end`, `message`, `error` | Calls of `start`, `onEnd`, `onMessage` and `onError`. For `error`, `where` says what the server was doing. |
| `told` | `tell` is done, or has failed with `error` |
| `run` | An act is run. The answer is what the function returns, such as `{"transfer": {"to": "+1…"}}` or `{"no": {"reason": "…"}}`. |
| `look`, `reply`, `read`, `watch`, `abort` | The conversation looks something up, asks a model, or gives up on that. The prompts aren't here, because they belong to the recordings of conversations. |
| `timer`, `cancel` | A timer is set for `time`, or given up. `timer:…` are those of the phone code, `wait:…` those of a conversation. |
| `random` | A random text was needed. In a real call it's a UUID. |
| `console` | What was written to the console |
| `refused` | `phone` doesn't accept these settings |

## The conversation inside

The phone code talks to a conversation, and that's recorded too. If something is different, it shows on which side the mistake
is. It also lets you test the phone code before you have the conversation, because everything that it has to know is there.

- `talk.…` is what the phone code calls: `start` or `resume` with the settings and the name of the `spec`, then `begin`, `said`, `speaking`,
  `interrupted`, `press`, `heard`, `cut`, `tell`, `finish`, `end` and `quiet`. If it fails, the message is in `threw`. `talk.stored` and
  `talk.unstored` answer `talked.ready`, and `talk.ran` tells it how an act has ended.
- `talked.…` is what the conversation does: a `step` with an entry of the log, `say`, `close`, `hush`, `leave`, `handoff`, `ready` (it wants to know
  when the log is stored), `run`, `error`, and `quiet`, the answer to `talk.quiet`.
- `then` has what happened because of an item before it was over.
- `talked` puts together what a conversation did in one go without being called, for example after an answer of the model.

The state of a conversation isn't recorded, because the engine works it out from the `spec` and the entries.

## Comparing

Byte by byte, and in this order:

- the `respond` for each request
- everything for one WebSocket
- the `entries` that are written for one call, one `append` after the other
- `create`, `load`, `start`, `end`, `message`, `error`, `told`, `run` and `random`, each kind on its own

Some things come from the way that JavaScript runs its jobs, and another language may do them differently:

- the order between two kinds of output in one step
- how the entries of one step are divided among `append`. Today, what comes up during an `append` waits for its answer.
- the numbers in `call` if there are more or fewer `append`. Match them by what they ask for.
- timers. A single one that's always set again does the same, as long as everything happens at the same time.

If several messages waited for a slow signature, they're handled at once when it arrives. Then it can depend on the jobs of JavaScript
whether the next one comes before the result of an act or after it. The recorder leaves such a call out and says so. In the large set
that's one, `random call 922`.

`check-phone.ts` replays each call in two ways. `whole` runs the phone code and the conversation, and everything has to be the same
in the same order. `alone` runs only the phone code, takes the conversation from the recording, and compares as described here.

## In another language

- **The version of an agent.** `create` and the answer to `load` have it as `about.agent`. If it isn't the one that the server has,
  the call can't be continued. TypeScript takes the SHA-256 of the compiled agent, written by `JSON.stringify`, before the pace of a
  phone call is added to it. So it can't be computed from the lines, and another language will get another number. Its test can take
  the number from the first `create` of a call as the one of its agent. The `name` of a `spec` only connects the lines of this file.
- **Bytes.** `body`, the `data` of `send`, and the signed `text` have to be the same byte by byte. So names in JSON are in the order of the
  recording, there are no spaces, and letters outside ASCII aren't escaped. Everything else is JSON that can be compared in any order.
- **Dates.** When a conversation begins, its log gets the current time as a text for each language of the agent, such as `Monday, March 2, 2026
  at 3:00 PM`. JavaScript takes it from ICU, in the time zone UTC. If a language has no ICU, take the text from the entry with the fact
  `today`.
- **Letters and words.** `playback` compares what people see as one letter, after NFC, and leaves out spaces, emoji and invisible
  letters. For that a language needs the grapheme clusters and the properties of Unicode. The `\s` of JavaScript includes U+00A0, U+1680,
  U+2000 to U+200A, U+2028, U+2029, U+202F, U+205F, U+3000 and U+FEFF, but neither U+0085 nor U+200B.
- **Numbers.** `minutes` can be a fraction such as 0.16666666666666666, and the time limit is that many milliseconds after the start.
  `seconds` in `end` is rounded, and a half goes up.

## What only comes from JavaScript

Another language may decide differently here, and then the difference belongs in `differences.md`.

- The wait for a report of Twilio is 5 seconds and 150 milliseconds for each UTF-16 unit of the text. A letter outside the first
  65,536, such as 👍, counts as two.
- The names of fields are sorted by UTF-16 units before they're signed. That only differs from code points for letters above U+FFFF.
  What Twilio does with such a name hasn't been tried. Fields with equal names keep their order.
- Requests without a `CallSid`, or without a `step`, share one place in the memory for repeated requests. The second one gets the answer to the
  first for an hour. That's in `a request has no id`.
- A `reject` of `false` from `start` rejects the call, because it's there. The types don't allow it, and it isn't recorded.

## Single functions

| `kind` | `in` | `out` |
|---|---|---|
| `xml` | An element with `name`, `attributes` and `children` | The document |
| `twiml` | A list of `[name, …arguments]` for the functions in `twiml.ts` | The document with all of them |
| `frame` | A message from Twilio | What it means, or `null` if it doesn't matter |
| `form` | A body in base64 | The fields |
| `address` | The URL of a request | The `name` of the webhook, `search` as it's signed, and the fields of the `query` |
| `signed` | `url`, `form`, `signature`, and one or several `tokens` | Whether Twilio has signed it: with one of the tokens that aren't empty, the HMAC-SHA1 in base64 of the URL without its fragment, followed by the name and the value of every field, sorted by name |
| `transfer` | What an act has returned | Whether that's a transfer |
| `refusal` | The fields after a transfer that nobody took | The reason |
| `playback` | A list of `[name, …arguments]`: `sent`, `played`, `interrupted`, `stopped`, `overdue` | For each one, the reports and the utterance that's `current` then |
| `recent` | A list of `[time, name, …arguments]` | What each one returned |

