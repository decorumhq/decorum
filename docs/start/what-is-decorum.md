---
title: What is Decorum?
description: An open source TypeScript library for voice and chat agents that follow your rules. How it works, what it can't do yet, and some alternatives.
order: 1
---

Decorum is an open source TypeScript library for voice and chat agents. You describe what the agent can know and do.
From that, the engine decides what to ask or look up next, when it needs the user's confirmation, and when to run your
code. A language model talks to the user.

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

You don't define an order for the questions. A user can answer both at once, ask about something else in between, or
change the day after hearing the confirmation question, and the engine carries on with whatever `book` still needs. `do`
only runs when both values are known and the user has said yes to exactly those values.

## Who does what

- **The engine** keeps track of what's known, calls your code, and says the lines you wrote. It's ordinary code, and its
  core is generated from [Lean](https://lean-lang.org), where most of its guarantees are proven.
- **The model** works out what users mean, notes it down with a quote, and writes its own replies. It has no tools and
  can't call your code.
- **Your code** looks things up in your systems and makes changes there.

[Guarantees](../guarantees.md) lists what the engine ensures, what a model decides, and what's up to your code.

## When to use Decorum

Decorum is a good fit if:

- users ask for things that come with rules, such as a booking, a refund, a password reset or a change of address
- nothing may happen without the user's yes, and you have to be able to show later what they agreed to
- some sentences have to be said word for word, or some information may only be given out after a check
- you want to use the same agent [in a chat](../build/chat.md) and [on the phone](../build/phone.md)

## Current limitations

Decorum is at version 0.1, and no product runs on it in production yet.

It's a TypeScript library for Node 24 or later. There is no Python version, and the library has no visual editor or
dashboard. It has few ready-made integrations with other products and a small community. Each of the tools below is
ahead of Decorum on some of these points.

## When to use something else

These are good tools, but they were built for other kinds of work. We made this comparison in December 2026.

| If you … | look at | because |
|---|---|---|
| run long jobs, many cooperating agents, or a pipeline without a user | [LangGraph](https://docs.langchain.com/oss/javascript/langgraph/overview) | It's a general runtime for graphs that you write yourself, and it has a large community. You could build everything Decorum does with it, but you'd have to write it all yourself. |
| want one toolkit for every AI feature of a TypeScript product | [Mastra](https://mastra.ai) | It has workflows, memory, evals and approvals. You can also start a Mastra workflow from an `act`. |
| have many soft rules that are easier to write as sentences, or work in Python | [Parlant](https://github.com/emcie-co/parlant) | Its engine finds the policies that apply at the moment, and can have a model review actions and replies. It's older than Decorum and has a hosted dashboard. |
| need a vendor with support, a visual editor and on-premises installation | [Rasa](https://rasa.com/docs/mantle/build-guide/tool-constraints) | Its orchestrator, Mantle, refuses a tool call if the conditions for it aren't met, much like Decorum does. It's a commercial product, written in Python. |
| need to move audio between users and agents | [LiveKit](https://docs.livekit.io/agents) | It handles rooms, phone lines, and detecting when someone has finished talking. Decorum decides what the agent is allowed to do, so you can use the two together. |

Of these, Rasa Mantle works most like Decorum. There are two main differences:

- In Mantle, you write instructions first and then add constraints to them. In Decorum, you begin with what an action
  needs, and the engine works out the questions from that.
- When a user confirms in free text, Mantle's engine trusts the value that the model passes, according to its
  documentation. Decorum has the reply read by a separate model call, which gets the question and the reply but not the
  rest of the conversation. It's still a model that judges the reply, though. See [Consent](../concepts/consent.md).

## Next

- [Quickstart](quickstart.md): build an agent and talk to it in your terminal.
- [How it works](how-it-works.md): one conversation, explained step by step.
