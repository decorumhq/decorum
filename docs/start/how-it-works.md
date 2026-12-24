---
title: How it works
description: One conversation explained step by step, from the first message to the moment your code runs, with what the model and the engine do along the way.
order: 3
---

Say you run a restaurant and want an agent that takes reservations. It has to find out how many guests are coming and on
which day, look up the free tables, let the guest pick a time, and book it:

```ts
import { act, agent, ask, choices, date, lookup, number, pick } from "decorum-ai";

const freeTimes = async (_day: string) => ["6 PM", "8:30 PM"]; // Stands in for your diary.
const save = async (..._booking: unknown[]) => {};

const guests = ask("how many guests", { as: number });
const day = ask("which day", { as: date });

const tables = lookup("free tables", {
  needs: { guests, day },
  do: async ({ day }) => choices(await freeTimes(day), (time) => time),
});
const time = pick("the time they chose", { tables });

const book = act("book a table", {
  needs: { guests, day, time },
  confirm: "A table for {guests} on {day} at {time}. Shall I book it?",
  do: async ({ guests, day, time }, { key }) => save(key, guests, day, time),
  done: "It's booked. See you then!",
});

export const host = agent({
  role: "You are Robin, the AI host of Trattoria Verde. You are warm and brief.",
  opening: "Trattoria Verde, this is Robin, the AI host. How can I help?",
  can: { book },
  knows: { menu: "Seasonal Italian. Vegan and gluten-free dishes every day." },
});
```

Each of these is a [fact](../concepts/facts.md), which is something the agent can know or do. `needs` lists what has to
be known first, and the engine plans the conversation from that.

We wrote the model's lines in this conversation ourselves, so that it's the same every time. Everything the engine does
with them is from a real run.

## The guest asks for a table

> **Guest:** Hi, a table on Saturday, there are four of us. Is the menu vegan?

The engine sends the model its instructions, the conversation, and what's known so far. The model writes a reply, and
after it a note for the engine:

```text
Yes, we have vegan dishes every day. Saturday for four, got it. <decorum-note>
{"want": ["book"],
 "facts": [{"fact": "guests", "value": "4", "quote": "four of us"},
           {"fact": "day", "value": "2026-12-26", "quote": "Saturday"}]}
```

Everything before `<decorum-note>` is said to the guest, sentence by sentence, while the model is still writing the
rest. The guest never hears the note.

The engine checks the note before it accepts anything. The guest must really have said "four of us" and "Saturday", "4"
has to be a number, and 2026-12-26 has to be a real date. If something is wrong, the engine leaves it out and tells the
model why.

## The engine looks up the tables

The guest wants `book`, which needs `guests`, `day` and `time`. The first two are known. `time` is picked from `tables`,
and everything `tables` needs is already there, so the engine starts that lookup right away, without asking the model.

Your function returns two times. The engine then calls the model again and tells it what's known and what's missing.
Here is part of what it sends:

```text
Known:
- guests: 4
- day: Saturday, December 26, 2026
- tables, choices: "6 PM", "8:30 PM"

Now:
- They want book (book a table).
- You still need time (the time they chose). …
```

> **Model:** I have 6 PM and 8:30 PM. Which suits you?

## The guest picks a time

> **Guest:** Half past eight, please.

The model notes "8:30 PM" for `time`, with "half past eight" as the quote. If it weren't one of the two times on offer,
the engine wouldn't accept it. Now only the confirmation is missing, and the engine asks for that itself:

> **Model:** 8:30 PM, lovely.
>
> **Engine:** A table for 4 on Saturday, December 26, 2026 at 8:30 PM. Shall I book it?

The second line is the `confirm` line from your code, with the values filled in.

## The guest changes the number of people

> **Guest:** Oh, my sister is coming too, so five of us.

Two model calls start at the same time. One prepares a reply. The other only gets the question and the guest's reply,
and says whether that was a yes. This one wasn't.

The model notes `guests` as 5. The tables were looked up for four, so that result is out of date, and the engine looks
them up again. It gets the same two times, so the guest's choice still counts. Then it asks again, with the new number:

> **Model:** Five, of course.
>
> **Engine:** A table for 5 on Saturday, December 26, 2026 at 8:30 PM. Shall I book it?

You didn't have to write any code for this. The engine knows from `needs: { guests, day }` that the tables depend on the
number of guests. [Changes of mind](../concepts/changes-of-mind.md) has the details.

## The guest says yes

> **Guest:** Yes, please.

This time the reply is read as a yes. It applies to the question that was just asked, so it covers five guests on that
Saturday at 8:30 PM. The engine calls your function with these values:

```text
do({ guests: 5, day: "2026-12-26", time: "8:30 PM" }, { key: "test-15", … })
```

The reply that the model had prepared is dropped, because something like "All done!" would come too early. Once your
function has returned, the engine says your `done` line:

> **Engine:** It's booked. See you then!

The yes only works once. If the guest wants a second table, the engine asks again. It doesn't ask when they only want to know whether
the first one is booked.

## Summary

- The model never called a function. It only noted what the guest said and wanted, and the engine decided when to call
  your code.
- Your code looked up the tables twice and booked once, each time with the values that were current at that moment.
- The `confirm` and `done` lines from your code were said word for word.
- Everything that happened is in a log, and you can [replay the conversation](../test/logs-and-replay.md) from it step
  by step.

The model can still get something wrong. It can take a reply for a yes that wasn't one, or say something incorrect in
its own words. [Guarantees](../guarantees.md) explains which parts depend on a model, and what you can do about it.

## Next

- [Facts](../concepts/facts.md) and [needs](../concepts/needs.md) explain the two concepts behind this example in more
  detail.
- [The prompt](../reference/prompt.md) shows the full prompt that the model gets.
