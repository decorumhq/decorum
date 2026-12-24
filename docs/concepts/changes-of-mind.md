---
title: Changes of mind
description: What happens when the user corrects a detail, drops a request, goes back to an earlier one, or asks what it would be like with other values.
order: 14
---

You don't have to write any code for corrections. When the user changes something, the engine sees from your `needs`
what else is affected:

```ts
import { act, agent, ask, choices, date, lookup, number, pick } from "decorum-ai";

const guests = ask("how many guests", { as: number });
const day = ask("which day", { as: date });
const tables = lookup("free tables", {
  needs: { guests, day },
  do: async () => choices(["6 PM", "8:30 PM"], (time) => time),
});
const time = pick("the time they chose", { tables });

const book = act("book a table", {
  needs: { guests, day, time },
  confirm: "A table for {guests} on {day} at {time}. Shall I book it?",
  do: async (booking, { key }) => console.log("book", booking, key),
});

export default agent({ role: "You are Robin, the AI host of Trattoria Verde.", can: { book } });
```

## Corrections

The engine stores each value together with the values it was based on, and only uses it as long as those are still the
same.

Suppose the tables were looked up for four, and then the user says "five of us":

1. `guests` becomes 5. The model has to quote something the user has just said for this, which here is "five of us".
2. `tables` was based on the 4, so it no longer counts and is looked up again.
3. If the new list is the same, `time` stays. If it's a different list, the user has to choose again. The model may pick
   from the new list based on what they said before, so they aren't asked twice if "half past eight" is still available.
4. A yes to the old question no longer counts. The question is asked again with the new number.

If the user goes back to four, the tables are looked up once more. If that gives the same list as the first time, the
time they picked from it counts again, unless they've picked another one since.

## Answers that depend on another value

The engine can repeat a lookup by itself, but an answer has to come from the user again. If `solution` needs `problem`
and the user moves on to another problem, the model needs a new quote for the solution. Otherwise "4" would be taken as
the answer to the next problem as well.

As you saw above, a `pick` is less strict when its own list is looked up again. If a choice shouldn't carry over when
something else changes, say what it depends on: `pick("which visit", { visits }, { needs: { patient } })`.

## Changes after an act has run

A correction doesn't undo an act that has already run, and it doesn't make the act run again. If the user changes the
number of guests after the booking and asks for it, `book` can run for the new number after a new yes. The booking for
four still exists, so your code has to deal with it.

An act in `always` does run again when its values change. That's what you want for "save the lead", but not for a
payment.

When a value from your app changes, such as a balance, nothing is done again because of it. The act itself may have
caused the change. It's different if the user chooses the value in your app, such as the bike they have open. Set
`chosen` in that case, as in `given("the bike on their screen", { chosen: true })`, and an act that was done for one
bike doesn't count as done for another.

## Dropping or switching requests

If the user no longer wants something, the model notes that, and the agent stops asking for what it needed. If they come
back to it later, everything they said before is still known.

If they want something else first, the engine works on that and returns to the first request when it's done.

## What if

"And what would you have for eight people?" isn't a correction. For a question like this, the model can ask for a lookup
with other values. The engine runs it on the side and tells the model the result. Everything that's known stays as it
was.

This works for every lookup that isn't secret, but never for an act. `tries` applies to what-ifs too. Give the lookup
`suppose: false` if your function should only be called for something the user really wants, for example because it
counts attempts.

## Next

- [Time and silence](time-and-silence.md): which values expire by themselves.
- [Acting](../build/acting.md#refreshing-lookups-after-an-act): which values are out of date after an act.
