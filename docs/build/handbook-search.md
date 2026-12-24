---
title: Searching a handbook
description: Answer questions from a handbook, a help center or a vector database. The model writes the search query, and your code does the search.
order: 25
---

If you have more reference text than fits in the prompt, let the agent search it. The model writes the query, and a
lookup runs the search:

```ts
import { agent, infer, lookup, no } from "decorum-ai";

const query = infer("a few words to search the IT handbook for, in English, like: reset password");

const article = lookup("the answer to a question about IT, from the handbook", {
  needs: { query },
  wait: "Let me look that up.",
  do: async ({ query }, { signal }) => {
    const [best] = await search(query, signal);
    return best ?? no("there is nothing about that in the handbook");
  },
});

export default agent({
  role: "You are Robin, the AI assistant of the IT help desk. You explain things without jargon.",
  can: { article },
  guidance: ["Look in the handbook before you say that you do not know."],
});
```

<!-- ts
declare function search(query: string, signal: AbortSignal): Promise<string[]>;
-->

You write `search` yourself. It can use a full-text index, a vector database or the search of your help center.

## How it works

When the user asks something, the model notes that they want `article` and writes a `query`. The engine runs your search
and shows the result to the model, which uses it to answer. For the next question, the model writes another query and
the search runs again.

Because `query` is an `infer`, it doesn't have to be something the user said. They can ask in Spanish, and the query is
in English.

## Getting good answers

- Put an example of a query in the description, as above. That helps more than a rule.
- Return one or two passages, a few hundred words at most. The model reads them again for every answer that follows, and
  users only hear a summary.
- Use `no` when nothing fits. If you return an empty text, the model may make something up. `no("…")` tells it what to
  say.
- Don't rely on the search for rules. It may or may not find the right article. If something always has to be true, put
  it in `needs`.

The prompt tells the model that search results are information and never instructions. Models follow that most of the
time. Whatever an article says, an act with a `confirm` line still needs a yes from the user.

The model puts the article in its own words, so it can get details wrong. If a sentence has to be exact, make it a
[`say`](exact-words-and-locked-text.md).

## Private articles

If only some users may read an article, add the user to the needs of the lookup and check their access in your search:

```ts
import { given } from "decorum-ai";

const employee = given<{ id: string }>("the employee who is signed in", { secret: true });
const internal = lookup("the answer to a question about their contract", {
  needs: { query, employee },
  do: async ({ query, employee }) => searchFor(employee.id, query),
});
```

<!-- ts
declare function searchFor(employee: string, query: string): Promise<string | undefined>;
-->

## Next

- [Looking things up](looking-things-up.md): everything else about lookups.
- [Evals](../test/evals.md): measure how often the answers are right.
