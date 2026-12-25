---
title: Languages
description: Build an agent that speaks several languages. How to write your lines and values in each of them, and how it notices which one the user speaks.
order: 18
---

Most models understand and speak many languages without any setup. Your own lines need some work, because the engine
says them word for word. List the `languages` that your agent speaks, and write each line in all of them:

```ts
import { act, agent, ask, date } from "decorum-ai";

const day = ask("which day", { as: date });

const book = act("book a visit", {
  needs: { day },
  confirm: { en: "Book {day}?", es: "¿Reservo {day}?" },
  done: { en: "Booked.", es: "Reservado." },
  do: async ({ day }, { language }) => console.log("book", day, language), // language is "en" or "es"
});

export default agent({
  role: "You are Robin, the AI assistant of Bright Plumbing.",
  languages: ["en", "es"],
  opening: { en: "Hi, how can I help?", es: "Hola, ¿en qué puedo ayudar?" },
  fillers: { en: ["One moment."], es: ["Un momento."] },
  fallback: { en: "Sorry, could you say that again?", es: "Perdón, ¿puede repetirlo?" },
  can: { book },
});
```

- The agent starts in the first language on the list.
- A line can be a single text, or one text for each language. A single text is used in all of them.
- `fillers` and `fallback` have English defaults. For any other language, you have to write them yourself.
- The agent won't start if a line or the words of a `yesNoAs` are missing in one language, or if the question in one
  language leaves out a value.

## How the language is chosen

The model notes when the user switches to another of your languages. `language` is a built-in fact, so the model knows
the current one, and your code gets it as `language` in the second argument of `do`. For a line that [can't
wait](watching.md#agents-with-several-languages) for the main model, a smaller one detects the switch first.

Your app can choose the language too:

```ts
import { Conversation } from "decorum-ai";

const talk = new Conversation(robin, { model, output, language: "es-MX" }); // Begins in Spanish.
talk.speak("en"); // They chose English in a menu.
```

<!-- ts
import type { Agent, Model, Output } from "decorum-ai";
declare const robin: Agent;
declare const model: Model;
declare const output: Output;
-->

A tag like `es-MX` matches `es`. If the agent doesn't speak the language you pass, the conversation starts in its first
one, and `speak` throws an error.

## Values in each language

The values in a line are in the same language as the line. If the user says "Friday" in English and then continues in
Spanish, the question reads "¿Reservo viernes, 25 de diciembre de 2026?". What they said or agreed to in one language is
still valid in the other, because the value that your code gets is the same.

A value gets its text in every language at once, at the moment it's noted or looked up. Dates and times are formatted
for each language automatically. For everything else, write one text for each language:

```ts
import { choices, lookup, yesNoAs } from "decorum-ai";

const price = lookup("the price", {
  do: () => 45,
  text: (dollars, language) => (language === "es" ? `${dollars} dólares` : `${dollars} dollars`), // Called for each language.
});

const classes = lookup("the classes on that day", {
  do: () => choices([9, 18], (hour) => ({ en: `the class at ${hour}`, es: `la clase de las ${hour}` })),
});

const first = ask("whether it is their first visit", {
  as: yesNoAs({ en: "a first visit", es: "una primera visita" }, { en: "a visit", es: "una visita" }),
});
```

- [`worded`](../reference/api.md#inside-do) and `optional` also take a text for each language.
- So can a tool that [runs elsewhere](../build/agents-as-data.md#the-response).
- If there's only one text, it's used in all languages.

`knows`, `guidance` and the descriptions of facts are for the model, so write them in one language.

## Lookups that depend on the language

If the value itself is different in each language, like the link to a form, add `language` to the needs of the lookup.
It then runs again when the user switches:

```ts
import { language } from "decorum-ai";

const form = lookup("the link to the form", {
  needs: { language },
  do: ({ language }) => `https://example.com/${language}/form`,
});
```

## An agent with one language

If you don't set `languages`, the model answers in whatever language the user speaks, and your lines stay in the one you
wrote them in. For an agent that isn't in English, write your own `fillers` and `fallback`, and use `dateIn` and
`timeIn`. [Example 15](../../adapters/typescript/examples/15-german/agent.ts) is in German.

## Next

- [Asking](../build/asking.md): how dates and times are written in each language.
