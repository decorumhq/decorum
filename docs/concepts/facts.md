---
title: Facts
description: Everything an agent can know or do is a fact. The nine functions that define one, how the engine gets each value, and what your code receives.
order: 11
---

A fact is something the agent can know or do, for example a phone number, the free times on Friday, or a booking. There
are nine functions to define one. Which of them you use depends on where the value comes from:

| | How the engine gets it | Example |
|---|---|---|
| `ask` | The user says it, and the model can quote the words | the user's name |
| `pick` | The user chooses one of the items your code offered | which visit to cancel |
| `infer` | The model works it out | a search query, a summary |
| `watch` | A separate model call finds it in what the user says | the user smells gas |
| `lookup` | Your code looks it up | the free times on a day |
| `act` | Your code does it, once | a booking |
| `say` | The user has heard this exact line to the end | a legal notice |
| `know` | You write it as reference text, and the model sees it once its needs are met | the price list |
| `given` | Your app provides it | the signed-in customer |

This agent cancels visits at a dentist's office:

```ts
import { act, agent, ask, choices, lookup, pick } from "decorum-ai";

const phone = ask("the phone number that we have on file");
const visits = lookup("their upcoming visits", {
  needs: { phone },
  do: async ({ phone }) => choices(await upcoming(phone), (v) => `${v.what} on ${v.day}`),
});
const visit = pick("which visit they mean", { visits });
const cancel = act("cancel a visit", {
  needs: { visit },
  confirm: "I'll cancel your {visit}. Is that right?",
  do: async ({ visit }) => remove(visit.id),
});

export default agent({ role: "You are Robin, the AI assistant of Elm Dental.", can: { cancel } });

async function upcoming(_phone: string) {
  return [{ id: "v1", what: "cleaning", day: "Tuesday" }, { id: "v2", what: "check-up", day: "Friday" }];
}
async function remove(_id: string) {}
```

## Descriptions

The first argument describes the fact. The model reads it, so write it the way you'd explain it to a colleague. "The
phone number that we have on file" gets you a better answer than "phone".

## Names

A fact is named after the key you use for it in `needs`, `can`, `always` or `knows`. The model uses that name in its
notes, your `do` function receives the value under it, `{visit}` in a line refers to it, and it's the name in the log.
So a fact needs to have the same name everywhere. If you call it `phone` in one place and `number` in another, the agent
won't start, and the error tells you why.

Names can have letters, digits and underscores, but can't start with a digit. `today` is taken: it's the current date
and time, which the model always knows. If your agent has several [languages](languages.md), `language` is taken too.

## Where to put facts

- `can` is for what users can ask for: an act, a lookup or a [locked
  text](../build/exact-words-and-locked-text.md#locked-text).
- `always` is for things the agent takes care of without being asked, such as saving a note.
- `knows` is for reference text.

You don't list any other facts. The engine finds them through the `needs` of these.

## Values

Your code gets the value itself, while the user and the model get a text for it:

| | Your code gets | The user hears |
|---|---|---|
| `ask` with `as: date` | `"2027-01-14"` | Thursday, January 14, 2027 |
| `pick` | the object that you passed to `choices` | the text that you made for it |
| `lookup` with `text` | what `do` returned | what `text` makes of it |

Values are stored as JSON. If a lookup returns a `Date`, the next function gets a string, and its TypeScript type says
so.

## Where a value came from

The engine remembers what every value was based on. In the example above, `visits` was looked up for a phone number, and
`visit` was picked from `visits`. If the phone number changes, the visits are looked up again, and if the new list is
different, the user has to pick again. See [Changes of mind](changes-of-mind.md).

It also remembers whether the model concluded something, the user said it, or your system confirmed it. See [Trust and
secrets](trust-and-secrets.md).

## Next

- [Needs](needs.md) explains how facts depend on each other.
- [Asking](../build/asking.md), [looking things up](../build/looking-things-up.md) and [acting](../build/acting.md)
  cover all the options.
