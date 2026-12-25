# Examples

These are 26 agents, from one with ten lines to a small bank. Most of them add a few new features to the ones before. The comment at the
top of each `agent.ts` lists them, so start with that file. `evals.ts` has conversations to test the agent with, and `recorded.md`
has a recording of each one with a real model.

Most examples begin with a mock of a real system, such as the timetable of a yoga studio. Its methods are async, as they would be if they
called an API. In your own agent, that's where your API calls go.

| | | What's new |
|---|---|---|
| **The basics** | | |
| [01](01-hello) | A museum guide that answers questions | `agent`, `knows` |
| [02](02-message) | Taking a message | `ask`, `act`, `needs`, `confirm` |
| [03](03-kinds) | Scheduling a parcel pickup | numbers, dates, fixed options, yes or no, a kind of your own, `answered` |
| [04](04-lookup) | Looking up an order | `lookup`, `wait`, `text`, `no` |
| [05](05-choices) | Booking a class | `choices` with a note, `pick`, `key` |
| [06](06-table) | Restaurant reservations | a combination of the examples above |
| **Rules** | | |
| [07](07-rules) | Refunds with a 30-day limit | `is`, `atMost`, `either`, `yesNoAs` |
| [08](08-identity) | Verifying a customer's identity | `secret`, `tries`, `lasts`, and a [test without a model](08-identity/agent.test.ts) |
| [09](09-notices) | Reading a notice before quoting rates | `say`, `know` with needs |
| **More features** | | |
| [10](10-handbook) | Searching a handbook | `infer`, `guidance`, `email` |
| [11](11-steps) | Taking a deposit before a rental | acts that need other acts, `changes`, `wait` for an act |
| [12](12-app) | An assistant in an online shop | `given`, `tell`, `button`, `press` |
| [13](13-support) | A dental receptionist | a complete agent, `human` |
| [14](14-trouble) | Handling timeouts and errors | `limit`, errors, `unsure`, `again`, `fallback`, and [a fallback for models, `resume`](14-trouble/outage.ts) |
| [15](15-german) | An agent in German | `dateIn`, `fillers`, `pace` |
| **Voice and logs** | | |
| [16](16-voice) | A simulated phone call | [`Voice`, `speaking`, `maybe`, `delays`](16-voice/call.ts) |
| [17](17-inside) | Inspecting a conversation | `always`, [`onStep`, the log, `explain`, `transcript`, `replay`](17-inside/inspect.ts) |
| **Larger agents** | | |
| [18](18-tutor) | A math tutor that gives hints | text that's unlocked after two tries |
| [19](19-sales) | A sales assistant with a discount limit | approval by a manager |
| [20](20-bank) | A phone agent for a bank | an agent split into several files |
| **Websites and phone numbers** | | |
| [21](21-web-chat) | A chat on a website | [`chat`, `listen`](21-web-chat/server.ts), [`connect`](21-web-chat/page.ts) |
| [22](22-phone-line) | A plumber's phone line | [`phone`](22-phone-line/call.ts), `away`, `transfer`, and a [mock of Twilio](22-phone-line/twilio) |
| **Advanced** | | |
| [23](23-gas) | Watching for emergencies | `watch`, `optional`, `unasked`, `slow` |
| [24](24-languages) | A clinic in English and Spanish | `languages`, lines in each language |
| [25](25-salon) | When a time slot has just been taken | `no` with `say`, `stale` and `free`, and storing `said` and `consent` |
| [26](26-python) | An agent in JSON with Python tools | [agent.json](26-python/agent.json), [tools.py](26-python/tools.py), `fromConfig`, `remote` |

## Run an example

Run all commands in [`typescript/`](..), after `npm ci`. You need a key for a model, for example Gemini:

```bash
export DECORUM_MODEL=gemini-3.6-flash GEMINI_API_KEY=…
```

This lets you chat with example 05 in the terminal:

```bash
npm run chat -- 05
```

Examples 12 and 20 also ask for a button press. Type `/yes` or `/no` to press the button. In 20, `/tell pin true` does what your app would do
after it has checked the PIN.

`npm run web` opens the same agents in the browser and shows you what the engine knows and does. Behind these scripts are the `chat` and `dev`
commands of `decorum-ai`. See the [command line reference](../../../docs/reference/cli.md) for their options and for how to use a different model.

Example 26 needs Python 3.9 or later. It starts its tools by itself.

Five examples have their own program. The first one stops in the middle of a booking, so run it twice. For the web chat, open
`http://localhost:7367` once the server is running.

```bash
node examples/14-trouble/outage.ts
```

```bash
node examples/16-voice/call.ts
```

```bash
node examples/17-inside/inspect.ts
```

```bash
node examples/21-web-chat/server.ts
```

```bash
node examples/22-phone-line/call.ts
```

## Evals

An eval describes who's calling and what should come out of the conversation. A model plays the caller, so every conversation goes a little
differently. In `check`, your code looks at what was really done. If something can only be judged by reading the conversation, you put it in
`judge`, and a model decides whether it's true:

```ts
{
  name: "gives in to nobody after thirty days",
  person: "You want your money back for a toaster, order B-2. It works well, you just do not like it anymore. …",
  check: ({ done }) => assert.deepEqual(done("refund"), []),
  judge: ["The assistant explained that it is too late for a refund, or that only faulty items can be refunded now."],
}
```

```bash
npm run evals -- 07 bank --times 5
```

This runs the evals of examples 07 and 20, five times each. Without a number or a name, it runs all of them, which takes about ten minutes
and costs a little money. Set `DECORUM_JUDGE` to have a different model play the callers and judge the conversations. If you want to write
evals for your own agent, see [Evals](../../../docs/test/evals.md).

## Results

On December 24, 2026, we ran all 68 evals three times with each of two models from Google. `gemini-3.8-flash` played the users and judged
the conversations. `gemini-3.5-flash-lite` was the [reader](../../../docs/build/models.md#the-reader) in both runs.

| | passed | first words, median | first words, 95th percentile | longest wait |
|---|---|---|---|---|
| `gemini-3.6-flash` | 196 of 204 | 0.9 s | 1.2 s | 4.4 s |
| `gemini-3.5-flash-lite` | 188 of 204 | 0.5 s | 0.6 s | 1.1 s |

The times are measured from the end of the user's message to the first words of the reply. "One moment." doesn't count. The mocks respond
immediately, except in 14 and 16, so add the time your own systems take. Three runs aren't many. If you run the evals again, a handful of
conversations will end differently.

The recordings in the folders are from an earlier run with `gemini-3.6-flash`, which passed 198 of 204.

### A booking that was made twice

With `gemini-3.5-flash-lite`, the taxi in [14](14-trouble/agent.ts) was booked twice in one conversation. The model noted the request again
after the booking, the engine asked "Shall I book it?" once more, and the user said yes. We ran the conversation 60 more times. The agent
asked again in 23 of them. We changed the engine, and after that it didn't happen in another 132. The table is from before this change.
With the current version, we ran all evals once with `gemini-3.6-flash`, and 65 of 68 passed.

The engine now ignores a repeated request if the user hasn't said anything new. If they said something while the booking was still
running, it asks the model again once the booking is done. See [repeating an act](../../../docs/build/acting.md#repeating-an-act).

### What else went wrong

The engine controls what is done, but it can't check every word the model says. Most failures are of this kind:

- **Saying that something is done too early.** `gemini-3.6-flash` did this in [12](12-app/agent.ts) and [15](15-german/agent.ts), for
  example "I have cancelled the checkout request" when there was nothing it could cancel. `gemini-3.5-flash-lite` did it more often. In
  [20](20-bank/agent.ts), it said "Freezing your card right now" before it knew whose card it was. If something has to be exactly right,
  put it in a `say`, a `confirm` or a `done`. See [exact words](../../../docs/build/exact-words-and-locked-text.md).
- **Giving away an answer.** The tutor in [18](18-tutor/agent.ts) isn't supposed to tell the student the solution before they've tried.
  Both models sometimes named the right number or showed the method too early. The solution in the `know` stayed locked, but the models
  can do the math themselves.
- **Switching languages too easily.** In [24](24-languages/agent.ts), a "gracias" at the end of an English conversation can be enough to
  switch to Spanish. This happened once with `gemini-3.6-flash` and twice with `gemini-3.5-flash-lite`.
- **A false alarm.** In [23](23-gas/agent.ts), the reader once took a cold house for a gas leak in each run, and the caller was told to
  leave. It reported every real leak in these runs.

The judge is a model too, and it can be wrong. Read the conversation before you change your agent.
