---
title: The prompt
description: What the model sees on every call, what its notes look like, and how the engine checks them. Useful when a model does something odd.
order: 73
---

You don't need this page to build an agent. It helps when a model does something odd and you want to know what it was asked, or when you
connect [a model of your own](../build/models.md#using-your-own-model).

## See a real one

`ScriptedModel` keeps every prompt it receives, so you can print them:

```ts
import { act, agent, ask, choices, date, evaluate, lookup, number, pick, ScriptedModel } from "decorum-ai";

const guests = ask("how many guests", { as: number });
const day = ask("which day", { as: date });
const tables = lookup("free tables", { needs: { guests, day }, do: async () => choices(["6 PM", "8:30 PM"], (time) => time) });
const time = pick("the time they chose", { tables });
const book = act("book a table", { needs: { guests, day, time }, confirm: "{time} on {day} for {guests}?", do: async () => {} });
const robin = agent({ role: "You are Robin, the AI host of Trattoria Verde.", can: { book } });

const model = new ScriptedModel([{
  say: "Let me see what is free.",
  note: {
    want: ["book"],
    facts: [{ fact: "guests", value: "4", quote: "four" }, { fact: "day", value: "2026-12-25", quote: "friday" }],
  },
}, {}]);
await evaluate(robin, [{ name: "look at the prompt", person: ["A table for four on Friday"] }], { model });
console.log(model.requests[0]?.prompt.system, model.requests[1]?.prompt.situation);
```

Each prompt has three parts: `system`, `messages` and `situation`.

## The system prompt

This part stays the same for the whole conversation, so providers can cache it. It contains the following, in this order. Anything that
would be empty is left out.

| Part | Comes from |
|---|---|
| your `role` | you |
| `How you work:` The model talks and takes notes, and the engine does the work. | built in |
| How to write a note after the reply, with an example. | built in |
| `How you talk:` Short sentences, one or two questions at a time, no made-up facts, and admitting to being an AI. | built in, unless you set `bare` |
| `What a note can contain.` The fields this agent can use. | built in |
| `Guidance:` | your `guidance` |
| `What they can ask you to do (want):` Each entry lists the facts it takes from the user. | `can` |
| `What you can note (facts):` Each entry has its description and how to write the value. | `ask`, `pick`, `infer` |
| `What can be looked up for a what-if (suppose):` | lookups that are not secret |
| `Reference:` | `knows`, except for locked text |

This means the model reads the descriptions of your facts. Write "their order number, like A-1001" instead of "orderNo".

## The messages

These are all the messages so far, in order. The model's own notes aren't included. A message that was cut off ends with
`… [interrupted]`. If a provider declined to answer something the user said, those words are replaced with `[left out]`.

## The situation

The situation comes last and is different on every call. On the second call in the example, it looks like this:

```text
Known:
- today: Tuesday, December 22, 2026 at 6:00 PM (today and the days after it, for your notes: Tue 2026-12-22, …)
- guests: 4
- day: Friday, December 25, 2026
- tables, choices: "6 PM", "8:30 PM"

Now:
- They want book (book a table).
- You still need time (the time they chose). Look at what they have said for it so far, and not taken back since. …
- Ask for what is still missing. …

Write what you say. If there is anything to note, end with <decorum-note> and the JSON.
```

| | |
|---|---|
| `Known:` | Everything that is valid right now. A secret value is shown as `patient: known`. |
| `You may now use:` | Locked text whose needs are met. |
| `Done (…):` | Finished acts with their results, and when to note one of them again. |
| `Found out:` | Answers to what-ifs, and the reason for a no, until the user has been told. |
| `Now:` | What the user wants, what is missing or in the way, what the model has offered, and what the engine is asking or has stopped asking. If the model is called although the user hasn't said anything, it also says why: what is new, what the model has already asked, and whether the conversation ends after this reply. |
| `Correct this from your last note…:` | Mistakes in the model's last note. Once an act has been done, the heading also says that it stays done. |

If the user isn't waiting for an answer, the last line also says what to write if there is nothing to say and nothing to note:
`<decorum-note>{}`.

If the user has [hung up](../build/running-it.md#when-the-user-leaves) and something they said hasn't been noted yet, `Now:` is
shorter. It only lists what they want, what the model has offered them, and what they turned down or never clearly answered. The last
line is different, too:

```text
They have hung up, and nobody hears you any more. So say nothing, and ask for nothing. Only note what they have said that is not noted yet: write <decorum-note> and the JSON.
```

If the model writes a reply anyway, the user doesn't hear it.

## The note

The model starts with what it wants to say. If there is something to note, it then writes a mark and one JSON object:

```text
Friday for four, let me see. <decorum-note>{"want": ["book"], "facts": [
  {"fact": "guests", "value": "4", "quote": "four"},
  {"fact": "day", "value": "2026-12-25", "quote": "friday"}]}
```

Only the text before the mark is said. All fields of the note are optional:

| Field | Type | |
|---|---|---|
| `facts` | list of `{fact, value, quote}` | What the user said, picked or corrected. `quote` contains the user's words. For an `infer` it can be empty. |
| `asked` | list of names | What the model asks for in this reply. |
| `without` | list of `{fact, quote}` | Facts the user leaves out, if they are `optional`. `quote` contains the words they said it with. |
| `want` | list of names | What the user asks for, asks for again, or accepts when the model offers it. |
| `drop` | list of names | What the user no longer wants. |
| `suppose` | list of `{fact, given}` | A [what-if](../concepts/changes-of-mind.md): a lookup, with other values for it in `given`. That is a list like `facts`. |
| `language` | a tag | The user has switched to another [language](../concepts/languages.md). |
| `wait` | `true` | The user asked for a moment. |
| `human` | `true` | The user wants or needs a person. |
| `bye` | text | The user is done. It contains the words they said goodbye with, or that they need nothing more. |

## What is checked

The engine checks everything in a note before using it:

- The fact has to exist, and the value has to fit its [kind](../build/asking.md#kinds).
- The quote has to appear in what the user really said. Capitals and punctuation don't matter.
- A picked item has to be in the list.
- To leave something out, the model needs a quote from the last thing the user said. Otherwise it has to ask for the fact first. Once
  a fact has been left out, it stays that way, and the model can repeat it with the old quote.
- A goodbye needs a quote from the last thing the user said too, so the agent doesn't hang up because the model said goodbye first.
- Fields with the wrong shape or an unknown name are rejected.

Anything that fails a check isn't noted. The model is told what was wrong and gets another turn to fix it before the engine asks for a
yes. This happens at most twice each time the user speaks.

There are two special cases:

- If the model asks for that same fact in its reply, it doesn't get the extra turn, because the user is about to answer anyway.
- If the model asked the user something else, what it says in the extra turn isn't heard. Otherwise the user could be asked the same
  thing twice.

## The other two prompts

There are two more kinds of calls: one decides whether a reply was a yes, and one checks messages for `watch` facts. Neither of them
sees anything described above.

The first gets the question, the reply, and what the user had left out. If the reply now includes one of those things, it doesn't count
as a yes to the question as it was asked.

The second gets the agent's last words, the reply, and what to look for. If the agent has several languages, it also has to say whether
the user has switched to another one.

`readingPrompt` and `watchingPrompt` return the [exact text](api.md#a-model-of-your-own).

## Next

- [Models](../build/models.md) shows how to connect your own.
- [Architecture](../inside/architecture.md#what-the-model-does) explains why the model writes a note instead of calling a tool.
