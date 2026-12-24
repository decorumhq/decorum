---
title: Looking things up
description: Let your code look things up while the conversation continues, offer lists to choose from, say no with a reason, and handle errors and old results.
order: 22
---

A `lookup` gets something from your systems, such as the status of an order. You write the function, and the engine
decides when to call it:

```ts
import { agent, ask, lookup, no } from "decorum-ai";

const orderNumber = ask("their order number, like A-1001");

const order = lookup("where their order is", {
  needs: { orderNumber },
  wait: "Let me look that up.",
  do: async ({ orderNumber }) => (await find(orderNumber)) ?? no("there is no order with that number"),
  text: ({ status, arrives }) => `${status}, arrives ${arrives}`,
});

export default agent({ role: "You are Robin, the AI assistant of a bookshop.", can: { order } });
```

<!-- ts
declare function find(id: string): Promise<{ status: string; arrives: string } | undefined>;
-->

A lookup runs as soon as the agent needs the result and the lookup's own needs are met. If one of the values it used
changes, it runs again. The conversation continues in the meantime.

Since a lookup can run more than once, it shouldn't change anything. Use an [`act`](acting.md) for that.

- `text` turns the result into words. The model sees that text and nothing else. If the agent speaks
  [several languages](../concepts/languages.md), `text` is called once for each. Without it, the model sees everything
  `do` returned, as JSON.
- `wait` is what the agent says if there would otherwise be a long silence.
- `false` is a valid result, but it doesn't meet a need for that fact unless the need says
  [`answered`](../concepts/needs.md#conditions).

## Lists to choose from

`choices` makes a list, with a value for your code and a text for each item. The user chooses from it with `pick`:

```ts
import { act, choices, date, pick } from "decorum-ai";

const day = ask("which day", { as: date });
const classes = lookup("the classes on that day", {
  needs: { day },
  do: async ({ day }) => {
    const all = await classesOn(day);
    return choices(all.slice(0, 5), (c) => `${c.name} at ${c.time}`, { note: "there are more later that day" });
  },
});
const chosen = pick("the class they want", { classes });

const book = act("book a class", {
  needs: { day, chosen },
  confirm: "{chosen} on {day}. Shall I book it?",
  do: async ({ chosen }) => console.log("book", chosen.id),
});
```

<!-- ts
declare function classesOn(day: string): Promise<{ id: string; name: string; time: string }[]>;
-->

- The model can only pick an item that's in the list, so it can't make one up. It may write part of the text if that
  matches only one item.
- No two items can have the same text. Add something that tells them apart, like the last digits of an account number.
- `note` is a remark for the model. It isn't read out word for word.
- If the user chooses before the list is there ("an e-bike, on Saturday"), the engine keeps their words and reminds the
  model once it is.
- Keep lists short, because callers have to listen to every item. An empty list is fine, and the model sees that it's
  empty.

If your app already shows a list on the screen, you can supply that one as a `given` fact:
`given<Choices<Bike>>("the bikes on their screen")`. Make the value with `choices`, or send it as JSON in the same form as
[the answer of a lookup on another server](agents-as-data.md#the-response): `{ "choices": [{ "value": { "id": 7 }, "text": "the red e-bike" }] }`.

## When the answer is no

Call `no("…")` to say that something isn't possible, and why. It ends your function like an error would. The model gets
the reason and explains it in its own words:

```ts
const table = lookup("a free table", {
  needs: { day },
  do: async ({ day }) => {
    if (await closedOn(day)) no("we are closed on that day");
    if (await fullyBooked(day)) no("every table is taken", { say: "I'm sorry, we are fully booked that day.", free: true });
    return `table ${await tableOn(day)}`;
  },
});
```

<!-- ts
declare function closedOn(day: string): Promise<boolean>;
declare function fullyBooked(day: string): Promise<boolean>;
declare function tableOn(day: string): Promise<number>;
-->

| option | |
|---|---|
| `say` | The user hears exactly these words before the model says anything else. |
| `stale` | Facts that are out of date because of this. Lookups run again: use `stale: [tables]` if someone else has just taken the table. The agent asks again for things the user said: `stale: [number]`. You can also pass the names of the facts. |
| `free` | This no doesn't count toward `tries`. Use it when it wasn't the user's fault. |

If a lookup returns `null` or `undefined`, that's also a no, with the reason "nothing was found".

After a no, the engine doesn't repeat the lookup with the same values on its own. It runs again when the user changes
something, repeats a detail or asks for it again.

If you list something under `stale` that the user told you, the agent asks for it again, and what they said before
doesn't bring the old value back. If they give the same value once more, your function is called with it again, because
only your code can tell whether it's good enough now. This way you can turn down "the number I'm calling from" until the
caller has said all the digits.

## Errors, limits and tries

If your function throws anything else, that's an error. It goes to your `onError`, and the model only learns that
something went wrong. It's also an error if the function takes longer than its `limit`, or than the
[`limit` of the pace](../concepts/time-and-silence.md#pace). `onError` isn't called for that, but
[`explain`](../test/logs-and-replay.md#why-it-did-what-it-did) shows it.

After an error, the lookup is retried right away. After three errors it doesn't run again in this conversation, even
with other values, and the model says that it can't go ahead. You can set a different number with `tries`, and then every
no counts as well. Set `tries` wherever someone could guess, such as a PIN. There's an example under
[Identifying the user](../concepts/trust-and-secrets.md#identifying-the-user).

`do` gets a second argument. Its `signal` is aborted when the conversation ends, so pass it to `fetch`. The other fields
are described under [Acting](acting.md#what-your-function-gets).

## How long a result lasts

The engine uses a result until one of the values it was based on changes. It can become outdated earlier:

- With `refresh`, it's looked up again after that many milliseconds, the next time it's needed.
- An act can [change it](acting.md#refreshing-lookups-after-an-act).
- A `no` can list it under `stale`.

## Next

- [Acting](acting.md): do something with what you've looked up.
- [Searching a handbook](handbook-search.md): a lookup where the model works out what to search for.
- [Agents as data](agents-as-data.md): lookups that run on another server.
