---
title: Watching
description: Have a small model check everything the user says for something urgent, such as an emergency, and respond to that before anything else is said.
order: 17
---

Some things can't wait until the agent gets around to them. If someone calls a plumber to book a visit and mentions a
smell of gas, they need to hear what to do before anything else. `watch` checks every message for something like this:

```ts
import { act, agent, ask, is, say, watch } from "decorum-ai";

const gas = watch("they smell gas, or someone is in danger where they are");

const leave = say("If you smell gas, leave the building now and call 911.", { needs: { gas } });
const alarm = act("tell the owner about an emergency", {
  needs: { gas },
  confirm: false,
  do: async () => console.log("page the owner"),
});

const name = ask("their name");
const visit = act("book a visit", {
  needs: { name, gas: is(gas, false) },
  confirm: "A visit for {name}. Shall I book it?",
  do: async ({ name }) => console.log("book", name),
});

export default agent({
  role: "You are Robin, the AI assistant of Bright Plumbing.",
  can: { visit },
  always: { leave, alarm },
});
```

## How it works

`gas` starts out as `false`. Each time the user says something, a model reads that message together with the last thing
the agent said, and looks for what you described. This happens while the main model prepares its reply. The model
doesn't see the words of a `confirm` question, so that a yes to "The furnace smelled of gas last week. Shall I book it?"
isn't taken for an alarm.

- **If it finds nothing,** the reply goes out. It had to wait for the check, but it was being prepared in the meantime.
- **If it finds something,** `gas` becomes `true`. When something in `always` can run now, the prepared reply is dropped
  before anyone hears it, and that runs first. In this example, it's your line and the message to the owner. Then the
  model continues, and knows about it. If nothing in `always` can run, the prepared reply goes out.
- **If the user is still talking then,** your line is the first thing they hear once they've finished. The message to
  the owner doesn't wait for that.

`gas` stays `true` until the user makes clear that it was a mistake or that it's over: "Oh, that was only the soup."
Anything that shouldn't continue in the meantime needs `is(gas, false)`, like the booking above. As long as `gas` is
`true`, the model is told that it can't book and why, so that it doesn't promise a visit or keep asking for a name.

## If the check is slow or fails

A reply waits for the check, but only for `pace.watch` milliseconds, which is 2,000 on voice and 3,000 in a chat. After
that the reply goes out, and your `onError` is called. The result still counts when it arrives. If something in `always`
can run then, the agent interrupts itself.

If the check fails, it's repeated until it works, with pauses of up to 10 seconds. The reply doesn't wait for that
either, so the conversation continues in the meantime. Each repeated check also includes what the user has said since
then, in case it was a false alarm. When the conversation ends, there are up to 30 seconds left to finish the checks.

If the model is unavailable for longer than that, the message is never checked. So only use `watch` as an additional
check, and make sure that your users also have a way to get help that doesn't depend on a model.

## Agents with several languages

If your agent has [several languages](languages.md), your line is said in the one that the user speaks. This also works
if they switch with that same message, for example when the agent asks in English and they answer "¡Hay humo en la
cocina!". The line doesn't wait for the main model, so the small model also says whether the user has switched. That
only counts if it has found something new. In all other cases the main model decides, because it's better at it: "12
Calle Mayor" may be an address in an English conversation.

If the small model doesn't mention a language, the line is said in the one the user has spoken so far. If the main model
notes a different one later, that counts from then on.

## Which model is used

The check is done by the [reader](../build/models.md#the-reader), unless you set a `watcher`. It's one more model call
for every message, so a small and fast model is a good choice. If an agent watches for several things, they're all
checked in the same call.

The model can miss something, and it can see something that isn't there. If it can't tell, it's instructed to say yes.
Test it with [evals](../test/evals.md), using messages that should set it off and others that shouldn't.

## When to use it

Use `watch` for the few things that have to interrupt everything else. If something can wait for its turn in the
conversation, an `ask` or an `infer` is enough. The main model notes those along with its reply.

`watch` has no options. It can't have needs either, because it's read from everything the user says.

## Next

- [Exact words and locked text](../build/exact-words-and-locked-text.md): more about `say`.
- [Guarantees](../guarantees.md): the theorems for this page are `held_back` and `dropped`.
