---
title: Acting
description: Let your agent cancel, book or pay for something. How it asks first, what your function returns, what happens when it fails, and phone transfers.
order: 23
---

An `act` runs a function that changes something in your systems. This one cancels a visit:

```ts
import { act, agent, ask, choices, lookup, no, pick } from "decorum-ai";

const visits = lookup("their upcoming visits", {
  do: async () => choices(await upcoming(), (v) => `${v.what} on ${v.day}`),
});
const visit = pick("which visit they mean", { visits });

const cancel = act("cancel a visit", {
  needs: { visit },
  confirm: "I'll cancel your {visit}. Is that right?",
  wait: "Canceling that for you.",
  do: async ({ visit }, { key }) => {
    if (visit.started) no("the visit has already begun");
    await remove(visit.id, key);
  },
  done: "Your {visit} is canceled.",
  unsure: "I can't tell whether that worked. Please check your visits on our website.",
});

export default agent({ role: "You are Robin, the AI receptionist at Elm Dental.", can: { cancel } });
```

<!-- ts
declare function upcoming(): Promise<{ id: string; what: string; day: string; started: boolean }[]>;
declare function remove(id: string, key: string): Promise<void>;
-->

The engine calls your function once, when the user wants it, everything in `needs` is known, and they've said yes to the
`confirm` line. See [consent](../concepts/consent.md) for what counts as a yes, how to require a button press with
`button`, and when to skip the question with `confirm: false`.

## What the agent says

| Line | When it's said | |
|---|---|---|
| `confirm` | before your function runs | It has to mention every value that the user said or picked or that the model worked out, except secret ones. |
| `wait` | when your function starts, if the user is waiting for it | |
| `done` | when your function has returned | It can include the result, here as `{cancel}`. |
| `unsure` | when it's unclear whether it worked | Without it, the model finds its own words. |

Only `confirm` is required. The engine says these lines word for word. After a yes, the engine drops whatever the model
was about to say, so that the agent doesn't announce a result too early.

If your function returns an object and one of the lines uses it, add a `text` function, as you would for a
[lookup](looking-things-up.md).

## What your function returns

| `do` | What it means |
|---|---|
| returns nothing, or a value | it's done |
| returns `null` or `false`, or calls `no("…")` | it wasn't done |
| throws, or takes longer than `limit` | nobody knows whether it was done |

`no` takes the same [options](looking-things-up.md#when-the-answer-is-no) as in a lookup. With `{ stale: [visits] }`,
for example, the list is looked up again, which helps when someone else got there first.

## What your function gets

The first argument has the values of the act's needs. The second one has:

| | |
|---|---|
| `key` | A string that's different each time an act is started. Pass it on as an idempotency key to the system that does the work. |
| `consent` | The yes that the act was waiting for. |
| `said` | The user's own words for each value, by the name of the fact. |
| `language` | The language the user is speaking, if the agent has [several](../concepts/languages.md). |
| `signal` | For lookups, this is aborted when the conversation ends. For acts it isn't, because they're allowed to finish. |

### Evidence

If you may have to show later what the user agreed to, store `consent` and `said`:

```ts
const address = ask("their new address");

const move = act("change their address", {
  needs: { address },
  confirm: "I'll change your address to {address}. Is that right?",
  do: async ({ address }, { said, consent }) => {
    console.log(address, said, consent);
  },
});
```

When the user answers in words, this could print:

```text
12 Main Street
{ address: 'twelve main street' }
{
  question: "I'll change your address to 12 Main Street. Is that right?",
  reply: 'Yes, please.',
  by: 'words',
  at: '2026-12-22T15:04:11.482Z'
}
```

`question` is the part of the question that the user had heard. The text in `said` is in lower case and has no
punctuation. If the user pressed a button, `by` is `"button"` and there's no `reply`.

## When it fails

After a `no`, the model explains the reason to the user. The engine doesn't retry on its own. If the user changes
something or asks for it again, they're asked for a new yes, and then your function is called again.

Errors and timeouts are less clear. The payment may have gone through before the connection broke, so the user is told
that it's unclear whether it worked, and the engine won't start this act again in the same conversation. If you know for
certain that nothing happened, call `no` instead:

```ts
const pay = act("pay the invoice", {
  confirm: "Shall I pay your open invoice?",
  limit: 60_000,
  do: async (_, { key }) => {
    const result = await charge(key);
    if (result === "declined") no("the card was declined");
  },
});
```

<!-- ts
declare function charge(key: string): Promise<"paid" | "declined">;
-->

`limit` is how long your function may take, in milliseconds. If you leave it out, the `limit` of the agent's `pace`
applies. A result that arrives after the limit still counts.

If your server goes down while an act is running, it's also unclear whether it was done. If it's safe to call your
function twice with the same `key`, set `again: true`. It's then called again when the conversation is
[resumed](running-it.md#resuming-after-a-crash).

`tries` is how many times the act may fail in one conversation. Every `no` counts, unless you've marked it as `free`.

## Repeating an act

An act isn't done twice with the same values unless the user asks for it again and says yes again. That takes a
`confirm` line, so add one to any act that users may want twice. Only the last time is compared: if an address goes from
A to B and then back to A, it's changed again.

A model sometimes notes the same request twice by mistake. The engine catches most of these:

- If the user hasn't said anything new since the act was done, a repeated request is ignored, unless it names something different
  that they had also asked for.
- If the user then says something like "Am I all set?" and the model notes the request again with the same values, the engine asks
  the model whether they really want another one before it asks the user for a new yes. If the act is still running, the engine
  waits until it's done.

After that, a repeated request counts, and the user is asked for another yes. If doing it twice would cause harm, check in `do`
whether it has already been done.

An act under `always` runs without anyone asking for it, as soon as its needs are met:

```ts
import { infer } from "decorum-ai";

const summary = infer("what they needed, in one sentence");
const log = act("save what they needed", {
  needs: { summary },
  confirm: false,
  do: async ({ summary }) => console.log("save", summary),
  changes: [],
});

const receptionist = agent({ role: "You are Robin, the AI receptionist at Elm Dental.", can: { cancel, pay, move }, always: { log } });
```

It runs again when the user changes a value it's based on. A different result from an `infer`, like the summary here,
doesn't start it again.

## Refreshing lookups after an act

After an act, the results of all lookups are out of date, except secret ones. They're looked up again when they're
needed. If the act used something the user picked from one of these lists, that choice is cleared as well. A user who
has canceled one visit has to say which one to cancel next. Lists that your app supplies with `given` aren't affected
unless you name them in `changes`.

Use `changes` to name the lookups that the act really affects, or `[]` if there are none. You need this when one act
comes before another, because the first one would otherwise clear the choice that the second one needs:

```ts
const bikes = lookup("the bikes they can rent", { do: async () => choices(["e-bike", "city bike"], (bike) => bike) });
const bike = pick("the bike they want", { bikes });

const deposit = act("take a deposit of 50 dollars", {
  needs: { bike },
  confirm: "There is a deposit of $50 for the {bike}. Shall I charge your card?",
  do: async (_, { key }) => charge(key),
  changes: [],
});

const rent = act("rent a bike", {
  needs: { bike, deposit },
  confirm: "The {bike}, for today. Shall I book it?",
  do: async ({ bike }) => console.log("rent", bike),
});
```

`rent` needs `deposit` here, which is an act too. The deposit is charged first, after its own yes.

## Transfers

Set `away: true` if the user leaves the conversation during the act, as in a phone transfer:

```ts
const transfer = act("connect them to the front desk", {
  confirm: false,
  away: true,
  wait: "I'm connecting you. One moment.",
  do: async () => {
    if (!(await dial("+13125550100"))) no("nobody picked up", { say: "Nobody is picking up. Can I take a message?" });
  },
});
```

<!-- ts
declare function dial(number: string): Promise<boolean>;
-->

The `wait` line is always said here, and your function is called once it has been played to the end. After that the
agent stays silent until your function is done. If the result is a `no`, the conversation continues. The `limit` for
these acts is three hours unless you set another one. If the user hangs up before the transfer has started, your
function isn't called.

On a Twilio phone line, your function only returns whom to call. See [transferring a
call](phone.md#transferring-a-call).

## Next

- [Exact words and locked text](exact-words-and-locked-text.md): notices the user has to hear before an act.
- [Running a conversation](running-it.md): buttons, and what to store.
- [Testing without a model](../test/without-a-model.md): write tests for all of these cases.
