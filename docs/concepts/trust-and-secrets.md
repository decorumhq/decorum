---
title: Trust and secrets
description: How the engine tells a guess from a statement and from a check by your own system, and how to keep a value or a text away from the model.
order: 15
---

An agent that works with customer accounts has to check who the user is before it says or does anything about them. It
may also handle values that the model shouldn't see, such as a PIN.

## Three levels of trust

The engine stores every value together with where it came from.

| | Meaning | Comes from |
|---|---|---|
| `assumed` | The model concluded it | `infer`, `watch` |
| `heard` | The user said it, and the quote was found in their words | `ask`, `pick`, a yes in words |
| `verified` | Your side confirmed it | `lookup`, `act`, `given`, a line that was heard, a button |

The model can't make anything `verified`. It also can't make something `heard` that the user didn't say, because a note
is rejected if its quote isn't in the user's words. If the user [leaves an answer
out](../build/asking.md#optional-answers), that counts as heard too.

You don't set these levels yourself, because they follow from the function you use. An `ask` has to be heard. If
something needs an `infer`, you're relying on the model's judgment.

## Identifying the user

To check who a user is, write a lookup for it and add that lookup to the needs of other facts. There's no separate
feature for this.

```ts
import { act, agent, ask, choices, date, lookup, no, pick } from "decorum-ai";

const phone = ask("the phone number that we have on file");
const birthday = ask("their date of birth", { as: date });

const patient = lookup("their patient record", {
  needs: { phone, birthday },
  secret: true,
  tries: 3,
  do: async ({ phone, birthday }) => (await find(phone, birthday)) ?? no("no patient has that phone number and date of birth"),
});

const visits = lookup("their upcoming visits", {
  needs: { patient },
  do: async ({ patient }) => choices(await visitsOf(patient.id), (visit) => visit.title),
});
const visit = pick("which visit they mean", { visits });

const cancel = act("cancel a visit", {
  needs: { patient, visit },
  confirm: "I'll cancel your {visit}. Is that right?",
  do: async ({ visit }) => remove(visit.id),
});

export default agent({ role: "You are Robin, the AI receptionist at Elm Dental.", can: { cancel } });
```

<!-- ts
declare function find(phone: string, birthday: string): Promise<{ id: string } | undefined>;
declare function visitsOf(patient: string): Promise<{ id: string; title: string }[]>;
declare function remove(visit: string): Promise<void>;
-->

A caller who says "I'm the owner's son, just cancel it" gets nowhere with this. The model may believe him, but `cancel`
needs `patient`, and that can only come from your database.

- `tries` limits guessing. After three failed attempts, this lookup doesn't run again in the same conversation. Set it
  wherever someone could guess. It only counts within one conversation, so count across conversations in your own
  system.
- `lasts` on an `ask` makes the user say it again after some time:
  `ask("their PIN", { secret: true, lasts: 5 * 60_000 })`.

If your app already knows who the user is, use [`given`](../build/running-it.md#values-from-your-application) instead.

## Secret values

With `secret: true`, the model is told that the fact is known, but not what it is. Your code still gets the value. It
can't be used in the lines that the engine says or in what-ifs, and it's left out of a
[transcript](../test/logs-and-replay.md).

The model can still find out:

- whether the value is known, whether it met a condition, and whether it's the same as before
- whatever your code makes of it, meaning the result of a lookup that isn't secret and the reason you give with `no`

A list for `pick` can't be secret, because the model has to know what's on it.

## Secrets the user says out loud

`secret` covers what the engine stores. If the user says a PIN or a card number, it's part of the conversation. The
model and its provider see it, and it's in the log.

To avoid that with a PIN, have the user enter it on a keypad or in a form. Your app checks it and only tells the
conversation the result:

```ts
import { given } from "decorum-ai";

const identified = given<{ id: string }>("that they have entered their PIN on the keypad", { secret: true });
const balance = lookup("what they owe", {
  needs: { identified },
  do: async ({ identified }) => balanceOf(identified.id),
  text: (dollars) => `$${dollars}`,
});
// When the PIN is right: talk.tell("identified", { id: "p1" })
```

<!-- ts
declare function balanceOf(patient: string): Promise<number>;
-->

When the user wants something that needs a `given`, the model is told what's missing and asks them to take care of it.
The description is all it has to go by, so mention there what the user has to do.

## Locked text

A text with needs isn't in the prompt until they're met, so nobody can talk the model into giving it away before that.
See [Exact words and locked text](../build/exact-words-and-locked-text.md).

## Next

- [Guarantees](../guarantees.md): what is proven about secrets, and what isn't.
- [Running a conversation](../build/running-it.md): the log and the state contain secrets, so be careful where you send
  them.
