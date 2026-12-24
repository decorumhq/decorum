---
title: Consent
description: What has to happen before an act runs, what a yes covers and for how long, when to ask for a button instead, and which part depends on a model.
order: 13
---

An `act` with a `confirm` line only runs after the user has said yes to that line:

```ts
import { act, agent, ask, number } from "decorum-ai";

const amount = ask("how much they want to transfer, in dollars", { as: number });
const to = ask("the account to transfer it to");

const transfer = act("transfer money", {
  needs: { amount, to },
  confirm: "I'll transfer ${amount} to account {to}. Is that right?",
  do: async ({ amount, to }, { key }) => console.log("transfer", amount, to, key),
});

export default agent({ role: "You are Robin, the AI assistant of a bank.", can: { transfer } });
```

## How the engine gets a yes

1. Everything else that the act needs has to be known first.
2. The engine says the `confirm` line with the values filled in. The wording is yours, and the model can't change it.
3. Your output reports how much of the line was heard. If the user interrupted before the end of the last value, the
   question doesn't count as heard, and it's asked again later. Anything after the last value may go unheard, because
   people tend to say yes before the agent is done. So if there's something the user has to know, such as a price or a
   fee, put it before the last value or make it a value itself.
4. The user replies. A small, separate model call reads the reply. It only gets the question, the reply, and what the
   user had left out, and it answers `yes`, `no` or `other`. If the user now adds a detail that they had left out,
   that's `other`, and the question is asked again with the detail in it.
5. If the answer is `yes`, your code runs with the values from the question.

That call doesn't see the rest of the conversation, so nothing that was said earlier can influence it. If the call
fails, it counts as neither yes nor no.

## What a yes covers

A yes applies to the values in the question, and to every other value that the act needs. If one of them changes before
the act has started, the yes no longer counts and the question is asked again. If the act can't go ahead at all anymore,
the model is told to let the user know that it wasn't done.

Each yes only works once. A second transfer needs a new one, even if all the details are the same.

The question has to mention every value that the user said or picked, or that the model worked out, unless it's secret.
If you forget one, the agent won't start:

```text
transfer asks for a yes without mentioning {to}
```

Values that your code looked up don't have to be in the question. If the user should know about a price or a fee, you
have to add it to the line yourself.

## If the user doesn't say yes

| The user | What happens |
|---|---|
| says something else, like "Is there a fee?" | The model answers, and the question is asked again. |
| corrects a value, like "No, 200" | The value changes, and the question is asked with the new one. |
| says no | Nothing is done. The question isn't asked again unless the user asks for it after all or changes something. |
| replies three times with neither yes nor no | The engine stops asking on its own, until the user asks for it. |

"Yes, but not on Friday" is read as a whole, so it isn't a yes.

## A button

It's up to a model whether a reply in words was a yes, and models make mistakes. If that's too much of a risk, ask for a
button or a key press:

```ts
const close = act("close the account", {
  needs: { to },
  confirm: "I'll close account {to} for good. Please press the button if that is right.",
  button: true,
  do: async ({ to }) => console.log("close", to),
});
```

Nothing the user says counts as a yes to this question. Your app reports the button with
[`press`](../build/running-it.md#buttons-and-keys). You can offer a button for acts that accept words, too.

If you only need a button in some cases, such as for large amounts, make two acts with different needs, one with a
button and one without.

## Acts without a question

With `confirm: false`, the act runs as soon as its needs are met. You then only have the model's word that the user
wants it, so only use this for harmless things, such as saving a note.

The request also has to come from what the user has just said. If the model gets the idea later, for example because
something else didn't work out, it only counts as an offer: "Shall I ask the office to do it?" Nothing is done until the
user has replied and the model has noted that they accept.

## Keeping a record

Your function receives the yes that it was waiting for, with the question as the user heard it, their reply, and the
time. See [evidence](../build/acting.md#evidence).

## Next

- [Acting](../build/acting.md): everything else about an act, and what happens when it fails.
- [Guarantees](../guarantees.md): what is proven about consent, and what isn't.
