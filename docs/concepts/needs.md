---
title: Needs
description: Needs say what has to be known before your code runs. The conditions you can set, how alternatives work, and how the engine picks the next step.
order: 12
---

`needs` lists what has to be known before something can happen. Your function only runs when every need is met, and it
gets exactly the values that were checked. It makes no difference what the model says or what someone talked it into,
because the check happens in code and doesn't depend on the prompt.

```ts
import { act, agent, answered, ask, atLeast, atMost, either, is, lookup, number, oneOf, yesNoAs } from "decorum-ai";

const amount = ask("how much they want back, in dollars", { as: number });
const faulty = ask("whether the item is faulty", { as: yesNoAs("it is faulty", "it still works") });
const approval = lookup("a manager's approval", { needs: { amount }, do: async ({ amount }) => amount < 500 });

const refund = act("refund an order", {
  needs: {
    amount: atLeast(amount, 1),
    faulty: answered(faulty),
    allowed: either({ amount: atMost(amount, 100) }, { approval }),
  },
  confirm: "I'll refund ${amount} and note that {faulty}. Is that right?",
  do: async ({ amount, faulty }) => console.log("refunded", amount, faulty),
});
```

Refunds of up to $100 don't need an approval here. For anything above that, the engine runs the `approval` lookup by
itself. If the manager refuses, there's no refund, and the model is told that it can't be this amount.

## Conditions

| In `needs` | Met when |
|---|---|
| `fact` | it's known and isn't `false` |
| `answered(fact)` | it's known, even if it's `false` |
| `is(fact, x)`, `isNot(fact, x)` | it's known, and is or isn't `x` |
| `atMost(fact, n)`, `atLeast(fact, n)` | it's a number, and at most or at least `n` |
| `[…, …]` | all of these conditions on one fact are met |
| `either({ … }, { … })` | everything inside at least one of the alternatives is met |

There's no condition for "not known", so a missing value can never meet a need.

A fact that is `false` doesn't meet a need either. That's what you want for the approval above, where a manager's no has
to stop the refund. If any answer will do, as with `faulty`, use `answered`. When the user is allowed to skip a
yes-or-no question, you have to say which of the two you mean, with `answered(fact)` or `is(fact, true)`. Otherwise the
agent won't start.

Numbers are compared to four decimal places, so `0.1 + 0.2` works as you'd expect. A limit with more decimals is
rejected.

## The engine works backwards

The engine starts with what the user wants and checks whether that's already known or done. If it isn't, the engine
looks at the needs that aren't met, and at their needs, until it finds something it can do now, such as asking a
question or starting a lookup. It does that and then checks again.

So there's no order to define. If the user mentions the amount before the agent asks, that need is already met. If two
lookups are ready, they run at the same time.

When the user wants several things, the engine works on the latest one first. Once that's done, it goes back to the one
before, so the conversation returns to the original request after a detour.

## Alternatives with `either`

With `either`, it's enough to meet one of the alternatives. The engine continues with the one that the model last asked
about or noted something for. If there isn't one yet, it takes the first that's still open, so put the one you prefer
first. Alternatives that have to wait for your app, or where the user would have to take something back, are only used
if there's no other.

As soon as one alternative is met, the engine stops asking about the others. If you want the user to choose, ask which
one they'd like and add that answer to the needs of both:

```ts
const how = ask("whether to deliver it or have them collect it", { as: oneOf("deliver", "collect") });
const address = ask("the address to deliver to");
const shop = ask("the shop where they want to collect it");

const order = act("place the order", {
  needs: { place: either({ how: is(how, "deliver"), address }, { how: is(how, "collect"), shop }) },
  confirm: "I have: {place}. Shall I order it?",
  do: async ({ place }) => console.log("order", place.address ?? place.shop),
});

export default agent({ role: "You are Robin, the AI assistant of a hardware store.", can: { refund, order } });
```

You can't know in advance which alternative it will be, so your code and your lines use the name that you gave the
`either`. In a line, `{place}` reads out its facts, such as "deliver, 12 Main St". In `do`, it's an object with the
facts of every alternative that's met, and TypeScript makes you check which ones are there. If you use the name in a
line, none of its facts can be secret.

## Answers that depend on another answer

A need can also tie one answer to another. If `solution` needs `problem` and the user moves on to another problem, their
old solution no longer counts, and they have to give a new one:

```ts
const problem = ask("which problem of the lesson they work on");
const solution = ask("their solution", { needs: { problem } });
```

## Limits

When facts share needs with each other, the number of paths that the engine has to check grows quickly. An agent with
more than 5,000 of them won't start, because every step would be slow. The error names the fact to look at.

The check at startup doesn't notice conditions that contradict each other. If an age has to be under 10 and over 20,
you'll only find out in a conversation.

## Next

- [Consent](consent.md): the need that `confirm` adds to an act.
- [Exact words and locked text](../build/exact-words-and-locked-text.md): needs for what the agent may say.
