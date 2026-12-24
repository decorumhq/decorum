---
title: Exact words and locked text
description: Make sure users hear a notice in full, word for word, and keep information out of the prompt until certain conditions are met.
order: 24
---

Sometimes the user has to hear a notice before the agent may tell them something. Put the notice in a `say`, and the
information in a `know` that needs it:

```ts
import { agent, know, say } from "decorum-ai";

const notice = say("This is general information and not an offer. Your own rate depends on a credit check.");

const rates = know("the interest rates for personal loans", "7.9 percent a year up to $5,000, and 6.4 percent above that.", {
  needs: { notice },
});

export default agent({
  role: "You are Robin, the AI assistant of Riverside Credit Union.",
  can: { rates },
  knows: { hours: "Monday to Friday, 9 AM to 5 PM." },
});
```

When a user asks for the rates, the engine says the notice. Once they've heard all of it, the model gets to see the
rates and answers the question. Until then the rates aren't in the prompt, so the model can't give them away.

## Exact words

Use `say` for a line that the user has to hear in full. The engine says it when something needs it. It only counts once
your output has reported that all of it was played or shown. If the user talks over it, it's said again.

- `needs` works as it does everywhere else: `say("…", { needs: { gas } })`.
- With `lasts`, the user has to hear it again after some time.
- If you put it under `always`, it's said as soon as its needs are met, without anyone asking.
- If you put it under `can`, users can ask for it and get the answer in your words.

The engine also says these word for word: the `opening`, the `fallback`, the `fillers`, the lines of your acts and
lookups, the `say` of a [`no`](looking-things-up.md#when-the-answer-is-no), and the text you pass to
[`finish`](running-it.md#ending-the-conversation). Everything else is in the model's own words. If the wording of a
sentence matters, use one of these for it.

## Reference text

Text under `knows` is in the prompt from the start. Keep it short, because the model reads all of it for every answer.
If you have more than that, let the agent [search](handbook-search.md) it.

## Locked text

A `know` with `needs` is locked. If it's under `can`, the model is told that users can ask for it and what's needed
first. It only sees the text itself once all of the needs are met.

You can use any need for this, such as a notice, a customer lookup or a number of tries. In this example, the solution
is unlocked after two tries, and your code does the counting:

```ts
import { ask, atLeast, lookup } from "decorum-ai";

const answer = ask("the value of x they came up with");
const tries = lookup("how often they have tried", { needs: { answer }, do: async ({ answer }) => countTry(answer) });

const method = know("how to solve it", "Undo what was done to x, one step at a time, on both sides.", {
  needs: { tries: atLeast(tries, 2) },
});
```

<!-- ts
declare function countTry(answer: string): Promise<number>;
-->

The text of a `know` is the same for everyone. For something that's different for each user, such as test results, use a
`lookup` with the same needs.

Keeping a text out of the prompt doesn't stop the model from guessing. If it has seen typical interest rates elsewhere,
or can solve the equation itself, it may still answer. Tell it not to under `guidance`, and [run
evals](../test/evals.md) to check whether that works.

## Lines that only some users need to hear

If only some users have to hear a line, put it in one branch of an [`either`](../concepts/needs.md#alternatives-with-either). In
this example, only people who book an operation are told about fasting:

```ts
import { act, either, is, isNot, oneOf } from "decorum-ai";

const reason = ask("why the animal has to be seen", { as: oneOf("check-up", "operation") });
const fasting = say("Your animal must not eat anything after eight on the evening before.", {
  needs: { reason: is(reason, "operation") },
});

export const visit = act("book a visit", {
  needs: { reason, prepared: either({ reason: isNot(reason, "operation") }, { reason: is(reason, "operation"), fasting }) },
  confirm: "I'll book this: {reason}. Is that right?",
  do: async ({ reason }) => console.log("book", reason),
});
```

The `confirm` line uses `{reason}`, not `{prepared}`. The value of a line that was heard is "told", so the user would hear "I'll
book this: told."

If nothing needs a line, it's never said, and Decorum can't warn you because it never sees the line. TypeScript can: projects
created with `npx decorum-ai init` set `noUnusedLocals` in `tsconfig.json`, so `npm run check` reports lines that you forgot to
connect.

## Next

- [Consent](../concepts/consent.md): the lines that ask for a yes.
- [Guarantees](../guarantees.md): what's proven about locked text, under `locks_hold`.
