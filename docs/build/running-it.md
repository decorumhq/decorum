---
title: Running a conversation
description: Run a conversation in your own program. Show or play the output, add buttons, supply values from your app, and end, store or resume it.
order: 27
---

If you're building a web chat or answering phone calls, start with [Chat](chat.md) or [Phone](phone.md), which have
ready-made parts. For everything else, you can use the `Conversation` class directly:

```ts
import { act, agent, ask, Conversation, given } from "decorum-ai";
import { claude } from "decorum-ai/claude";

const customer = given<{ id: string }>("the customer who is signed in", { secret: true });
const message = ask("the message");
const leave = act("leave a message for the team", {
  needs: { customer, message },
  confirm: "Your message is: {message} Shall I pass it on?",
  do: async ({ customer, message }, { key }) => save(key, customer.id, message),
  done: "I've passed it on.",
});
const robin = agent({ role: "You are Robin, the AI assistant of a tea shop.", opening: "Hi, I'm Robin, an AI.", can: { leave } });

const talk: Conversation = new Conversation(robin, {
  model: claude(),
  given: { customer: { id: "u1" } },
  output: {
    say: (id, text) => page.send({ id, text }),
    hush() {},
    leave: () => page.send({ end: true }),
  },
  onError: (error, where) => console.error(where, error),
});

page.on("message", (text) => talk.said(text));
page.on("shown", (id) => talk.heard(id));
page.on("closed", () => talk.end());
talk.begin();
```

<!-- ts
declare function save(key: string, customer: string, message: string): Promise<void>;
declare const page: {
  send(what: object): void;
  on(what: "message", call: (text: string) => void): void;
  on(what: "shown", call: (id: number) => void): void;
  on(what: "closed", call: () => void): void;
  on(what: "press", call: (id: number, yes: boolean) => void): void;
};
-->

Each conversation is with one person. When someone else signs in, start a new one. Otherwise, what the first user said
and did would count for the second one too.

## The output

An utterance is what the agent says in one go. It has a number, its `id`, and the text arrives in pieces.

| the conversation calls | |
|---|---|
| `say(id, text)` | More text for this utterance. Append it as it is, since it already contains the spaces. |
| `close(id)` | The utterance is complete. Optional. |
| `hush()` | Stop at once, because the user is talking. In a chat there's nothing to do. |
| `handoff(reason)` | [A person takes over.](people-taking-over.md) Required if the agent has `human: true`. |
| `leave()` | The conversation is over. Hang up when everything has been played. Optional. |

| you call | when |
|---|---|
| `talk.heard(id)` | Everything you've received for this utterance has been shown or played. |
| `talk.cut(id, text)` | It was stopped before that. `text` is the part the user got. |

**Only report what's true.** A yes only counts if the user has heard the question, and a notice only counts if they've
heard it. If you report every text as soon as you get it, the engine believes that the user has read it. If you never
report anything, no act that needs a yes will ever run.

An output can also have its own [`pace`](../concepts/time-and-silence.md#pace).

## User input

- `talk.said(text)`: the user has finished saying this. In a chat, it's a message.
- `talk.said(text, seen)`: `seen` is the id of the last utterance that was on the user's screen. Messages can cross, and
  this way a "yes" doesn't count for a question they hadn't read yet.
- `talk.said(text, seen, key)`: `key` is your own name for this message, and it's kept in the log. The engine doesn't
  compare the keys. If a message may be delivered twice, look for its key in `talk.log` first.
- `talk.speaking()` and `talk.maybe(text)` are for [voice](voice.md).

## Buttons and keys

`talk.asking` is the id of the utterance that's waiting for a yes, or `null`. Show the buttons next to that utterance,
and pass its id when one is pressed:

```ts
page.on("press", (id, yes) => talk.press(yes, id));
```

If that question isn't open anymore, the button does nothing. If the user has written something after the question that
the agent hasn't read yet, such as "make it 3 PM", a yes doesn't count. Their words are read first, and then the agent asks again.

On a phone, `talk.press(true)` answers whatever is being asked, even while the agent is still reading it out. The agent
stops reading. The key counts if the user had heard all the values in the question by then. If not, the question is asked
again.

## Values from your application

Use the `given` option for values you know at the start. `talk.tell(name, value)` supplies one later, for example when
the user signs in during the conversation. `talk.tell(name, undefined)` takes it back.

```ts
talk.tell("customer", { id: "u1" });
```

If the conversation was waiting for that value, it continues right away.

## More options

| option | |
|---|---|
| `reader`, `watcher` | [Smaller models](models.md#the-reader) that check for a yes and for what you `watch`. |
| `opening` | A different opening for this conversation. |
| `without` | What this agent can do but shouldn't offer this time: `["leave"]`. The model isn't told about it. |
| `language` | The [language](../concepts/languages.md) to begin with. |
| `timeZone` | Where the user is, such as `America/New_York`. |
| `today` | A fixed date for tests, like `2026-12-22`, or `2026-12-22T18:00` with a time. Without it, the agent goes by the clock. |
| `id` | A name for this conversation. It's part of every `key`. The default is a random UUID. |
| `clock` | Another clock, for [tests](../test/without-a-model.md). |
| `onStep` | Called with every event and the new state, before anything is done about it. |
| `ready` | Holds back what the agent says and does [until the log is stored](#resuming-after-a-crash). |
| `onError` | Called with errors from the model, the output and your functions, and with where they came from. The conversation continues. |

Without `onError`, errors go to the console.

If `given` or `without` contains a name that the agent doesn't have, it's ignored, because the code that sets them may be
written for another version of the agent. `onError` is called for each of these names, and `talk.ignored` lists them.

`talk.known` lists what is known, `talk.language` is the language the user speaks, and `talk.state` is everything the
engine knows. The state and the log contain secret values, so be careful where you send them.

## Ending the conversation

- `talk.end()`: the user is gone. The agent doesn't say anything else, but [the user's last words still
  count](#when-the-user-leaves).
- `talk.finish("Our time is up. Goodbye.")`: the agent says exactly this and leaves. If the user is talking, it waits
  until they've finished.
- The conversation ends by itself when the user says goodbye, or is silent [for too
  long](../concepts/time-and-silence.md#when-the-user-is-silent). Your output then gets `leave`.

`await talk.quiet()` waits until everything has been played or shown.

### When the user leaves

If a caller says "Yes. Bye!" and hangs up, they expect the booking to be made. So after `talk.end()`, the engine
continues to work on what the user said last, for up to 30 seconds:

- If your speech recognition has reported a sentence as probably finished (`maybe`), it counts as said.
- If they replied to a question they had heard, the reply is checked for a yes.
- What they said is checked for the things your agent [watches for](../concepts/watching.md).
- The model notes what they said, if it hasn't yet. It's told that nobody is listening anymore.
- Lookups and acts run if their needs are met, and so does whatever follows from them.

The agent doesn't say anything during this time. That means an act doesn't run if it needs a yes that the user didn't
give, or a line that they didn't hear. Details they [could have left out](asking.md#optional-answers) count as left out
if they didn't mention them. Acts with `away: true` aren't started and there's no handoff, because there's nobody left
to connect. If you want your team to call the user back, write an act for that with `confirm: false`.

This stops as soon as there's nothing left to do. If everything had already been understood, it stops right away and the
model isn't called. If a model fails, it's called again as long as there's time. After 30 seconds it's over in any case,
and only an act that's already running can still finish.

| | |
|---|---|
| `await talk.end()` | Resolves when all work is finished. |
| `talk.end({ atOnce: true })` | Does nothing more with what the user said last. An act that's running can finish. |
| `talk.ended` | Whether the user or the agent has left. |

If your server is shutting down, don't call `end`. Another process can [resume the
conversation](#resuming-after-a-crash), even if the user has already left and only their last words still have to be
dealt with.

## Resuming after a crash

`talk.log` has every event as plain JSON. Another process can use it to continue where this one stopped:

```ts
import { Journal, systemClock } from "decorum-ai";
import { fileStore } from "decorum-ai/node";

const store = fileStore("./conversations");
const id = "conversation7";
const { log } = (await store.load(id))!;
const journal = new Journal({ store, id, clock: systemClock, stored: log.length });

const again: Conversation = Conversation.resume(robin, log, {
  model: claude(), id, output, onStep: journal.keep, ready: journal.written,
});
```

<!-- ts
import type { Output } from "decorum-ai";
declare const output: Output;
-->

Don't call `begin` again. Use the same agent, the same `id` and the same options.

- Lookups that were running are started again.
- Acts that were running aren't, since it's unclear whether they were done, and the user is told so. If an act has
  [`again: true`](acting.md#when-it-fails), it's called again with the same `key`.
- If the connection is gone, call `again.interrupted()`. Text that was on its way to the user was never reported as
  heard, so the agent repeats what matters.

**Every log entry has to be stored before anything that follows from it leaves your server.** Otherwise the new process
doesn't know about a question that's already on the user's screen, and gives its number to another one. A `Journal` takes
care of this from the first entry on. For a new conversation, call `await store.create(id, {})` and leave out `stored`.

The journal gets each entry through `onStep`. `ready` resolves when all of them are stored, and until then the agent
doesn't say anything or start an act. If the store fails, the journal retries for five seconds, or for `patience`
milliseconds. If it still fails, or if another process has continued the conversation, `journal.written()` rejects and
nothing else leaves this process. End the conversation here in that case, and resume from what's stored.

[Chat](chat.md#storing-chats) and [Phone](phone.md#more-than-one-server) do all of this for you and only need a
`Store`. There's one for PostgreSQL on the chat page.

## Limits

- The model is called at most eight times in one turn. After that, the agent waits until the user says something.
- Only one process can run a conversation at a time. If two of them resume from the same log, they don't know about each
  other, but a store only lets one of them write.
- The log grows with every event, and everything that was said stays in the prompt. Conversations that last for many
  hours get slower and more expensive.

## Next

- [Chat](chat.md) and [Phone](phone.md): the ready-made parts.
- [Voice](voice.md): an output that speaks.
- [Logs and replay](../test/logs-and-replay.md): what else you can do with a log.
