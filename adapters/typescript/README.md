# decorum-ai

[Decorum](https://github.com/decorumhq/decorum) is an open source TypeScript library for building voice and chat agents that
follow your rules.

```bash
npm install decorum-ai
```

```ts
import { act, agent, ask, date, number } from "decorum-ai";

const guests = ask("how many guests", { as: number });
const day = ask("which day", { as: date });

const book = act("book a table", {
  needs: { guests, day },
  confirm: "A table for {guests} on {day}. Shall I book it?",
  do: async ({ guests, day }) => console.log("booked", guests, day), // Your own code.
  done: "It's booked. See you then!",
});

export default agent({
  role: "You are Robin, the AI host of Trattoria Verde. You are warm and brief.",
  can: { book },
});
```

The user can answer in any order, ask about something else, or change the day after the agent has asked for confirmation. `do`
only runs once both values are known and the user has said yes to exactly these two.

To start a project and talk to its agent, you need Node 24 or later and an API key for Claude, Gemini or OpenAI:

```bash
npx decorum-ai init my-agent && cd my-agent
npm run dev
```

## Documentation

- [Overview](https://github.com/decorumhq/decorum#readme)
- [Quickstart](https://github.com/decorumhq/decorum/blob/main/docs/start/quickstart.md)
- [Example agents](https://github.com/decorumhq/decorum/tree/main/adapters/typescript/examples)
- [Website chat](https://github.com/decorumhq/decorum/blob/main/docs/build/chat.md)
- [Phone calls](https://github.com/decorumhq/decorum/blob/main/docs/build/phone.md)
- [API reference](https://github.com/decorumhq/decorum/blob/main/docs/reference/api.md)
- [Guarantees](https://github.com/decorumhq/decorum/blob/main/docs/guarantees.md)

## Model packages

`decorum-ai/claude` needs `@anthropic-ai/sdk`. `decorum-ai/openai` and `decorum-ai/gemini` need `openai`. A project created with
`init` has both. Otherwise, install the one you use, or [connect your own
model](https://github.com/decorumhq/decorum/blob/main/docs/build/models.md).
