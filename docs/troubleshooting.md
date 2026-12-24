---
title: Troubleshooting
description: Error messages and what to do about them, plus fixes for an agent that asks twice, does nothing, interrupts the user or takes too long to reply.
order: 61
---

If the agent does something odd, look at the log first. [`transcript` and `explain`](test/logs-and-replay.md) show what was
said and what the engine was waiting for. You should also pass an `onError`. It gets all errors from the model and from your
functions, while the user only hears that something went wrong.

If you got an error message, search for it on this page.

## The agent does not start

`agent()` and `fromConfig()` throw an `AgentError`, which has all messages in `problems`. Some checks only run once the
earlier ones pass: fields first, then names, then everything else. So you may see new messages after you've fixed the first
ones.

### Names

| message | what to do |
|---|---|
| `"their phone" is called both phone and mobile. Use one name` | The same fact has two names in different `needs`. Pick one. |
| `day is used as the name of two different facts` | Rename one of them. |
| `regular is optional, but a no would block whatever needs it` | A fact in `needs` [can't be `false`](concepts/needs.md#conditions). Write `answered(regular)` if any answer is fine. |
| `today is already the name of the current date and time, so give your fact another name` | Rename your fact. If the agent speaks several languages, `language` is taken as well. |
| `"first-name" can't be used as a name` | Use letters, digits and `_`, and start with a letter. |
| `cancel changes "their visits", which nothing uses` | `changes` lists a fact that nothing needs. Remove it, or check if you meant another one. |
| `fees isn't reference text, so it can't be in knows. Put it in needs, can or always instead` | `knows` only takes texts and `know`. |

### Lines

| message | what to do |
|---|---|
| `book asks for a yes without mentioning {day}` | Add `{day}` to the `confirm` line. The user has to hear [what they're agreeing to](concepts/consent.md#what-a-yes-covers). |
| `the done line of book uses {phone}, which isn't in its needs` | Add the fact to `needs`, or remove it from the line. |
| `… which isn't always known. It's in an either, so use the name of the either instead` | The value only exists in one of the options. Use [the name of the `either`](concepts/needs.md) instead: `{contact}`. |
| `… The either that it's in contains a secret, so its name can't be used in a line. …` | Put the `either` behind a lookup that isn't secret, and use that lookup in the line. |
| `the confirm line of book says {patient}, which is secret` | Leave it out, or look up a part of it that can be said. |
| `the confirm line of book says {allergies}, which the user can leave out. Set the text to say in that case: optional: "no allergies"` | Write a text instead of `optional: true`. |
| `the line of privacy is empty` | Write the text that the agent should say. |

### Needs

| message | what to do |
|---|---|
| `book needs fees, but reference text can't be in needs` | If the user has to hear the text first, make it a `say`. Otherwise remove it from `needs`. |
| `a has an either without alternatives`, `a has an either with an empty alternative`, `a has an empty list of conditions` | An `either()` or a list is empty. |
| `inner is an either inside another either. Put the inner one behind a lookup` | Make a lookup with the inner `either` in its `needs`, and use that instead. In JSON, the message is `… is missing "fact"`. |
| `book checks whether regular is "yes", but it can only be true or false`, `book checks whether day is at most 5, but it isn't a number` | The condition can never be met, or always is. Use a value that fits the [kind](build/asking.md#kinds) of the fact. |
| `visit picks from visits, which is secret` | Make the lookup of the list public, and make what it needs secret. |
| `pick("…") needs exactly one list, like pick("…", { visits })` | Pass one `lookup` or `given`, in braces. |
| `pick("…") picks from visits, so visits can't have a condition in its needs` | Put the condition into the `needs` of the lookup. |
| `0.00001 can't be used as a limit. Use at most four decimals` | Round it, or use a smaller unit. |
| `1000000000000 can't be used as a limit. Limits can go up to 900 billion` | Use a larger unit, such as dollars instead of cents. |
| `tries of a must be at least 1`, `limit of a must be more than 0`, `pace.limit must be more than 0` | `tries` or `limit` is 0. |
| `there are 6400 paths through the needs of your facts, and more than 5000 make every step too slow. …` | The message names the fact that causes most of them. Give it fewer needs that depend on the same facts, for example by putting an `either` behind a lookup. |

### Languages

| message | what to do |
|---|---|
| `opening is written in several languages, so list the ones the agent speaks: languages: ["en","es"]` | Add [`languages`](concepts/languages.md). |
| `… is written in fr, which isn't one of the agent's languages` | Add the language, or remove the line. |
| `… is missing in es` | Write the line in that language, too. |
| `a language is listed twice` | Remove one. |
| `languages contains "es_MX", which isn't a language tag. Write it like en or es-MX` | Use a hyphen, and check the spelling. |
| `day has the locale "de_DE", which doesn't exist. Write it like de-DE` | The same, for `dateIn` and `timeIn`. |
| `fillers are missing in es. Use an empty list if the agent shouldn't fill silences`, `fallback is missing in es` | The built-in ones are in English. Write your own. |

If a problem only exists in one language, the message starts with that language:
`in es: book asks for a yes without mentioning {day}`.

### Agents in JSON

| message | what to do |
|---|---|
| `the agent has an unknown field, "rolle"`, `the agent is missing "role"`, `facts.day needs one of "ask", "infer", …` | A field is misspelled or missing. See [Configuration](reference/configuration.md). |
| `book refers to tabels, which doesn't exist` | A name in `needs`, `can`, `always`, `from` or `changes` isn't in `facts`. |
| `tables has no tool` | Pass a function with this name to `fromConfig`. |
| `a needs itself` | Two facts need each other. Remove one of the needs. |
| `time picks from day, which isn't a lookup or a given` | Set `from` to the `lookup` or `given` that has the list. |
| `gift is unasked, so it also has to be optional` | Add `optional`, because the user may never mention it. |
| `nothing uses tables` | The fact is defined but never used. Remove it, or add it to `can`, `always` or the `needs` of another fact. |
| `fees is used for both a fact and a text` | Rename one of them. |
| `money has a custom kind, which only works in code. Use one of the built-in kinds` | This comes from `toConfig`. Use another [kind](build/asking.md#kinds), or keep this agent in code. |

## The conversation does not start

| message | what to do |
|---|---|
| `this agent can hand over to a person, so the output needs a handoff` | Add [`handoff`](build/people-taking-over.md) to your output, or remove `human`. |
| `this output can't be used: …` | There's a mistake in the `pace` of the output. |
| `customer isn't a given fact of this agent` | `given` and `tell` only take `given` facts that the agent uses, so check the name. If the name is in `given`, the value is ignored and the conversation starts anyway. |
| `visits isn't a list, but visit picks from it` | Make the value with `choices`. In JSON, write `{"choices": [{"value": 1, "text": "Monday at 3"}]}`. |
| `without contains fly, which this agent can't do anyway, so it was ignored` | `without` takes names from `can`. The conversation starts anyway. |
| `this agent doesn't speak fr` | `speak` takes one of the agent's `languages`. |

## It only says the fallback

If the agent replies "Sorry, I missed that. Could you say it again?" to everything, it can't reach the model. `onError` tells
you why: the key is missing, the model name is wrong, you're out of credit, or there's no network. If this happens now and
then, use a [`fallback` model](build/models.md#when-a-provider-is-down).

The agent also says this if the model returns an empty reply twice in a row, which smaller models sometimes do.

## It asks twice

- **It asks for confirmation again.** A value in the question, or another one that the act needs, has changed since the
  user said yes, so that yes no longer counts. If a value changes all the time, like the number of free seats, this happens a
  lot. Put it behind a lookup such as "whether there is room for them".
- **It repeats a question the user didn't hear.** Either your output didn't report `heard`, or the user interrupted the
  question.
- **It asks for a value again.** Check in the log what the model noted. It may have quoted words the user didn't say, or
  written a value that doesn't fit the kind. The model is told about it and asks again. If this happens often, add an example
  to the description: `ask("their order number, like A-1001")`.
- **It asks again after a correction.** The user corrected something, and values that
  [belonged to the old one](concepts/changes-of-mind.md) were dropped.

## It asks for something it should already know

- The user said it before the agent asked, and the model didn't note it. Describe in the fact what counts.
- Your app knows it. Make it a [`given`](concepts/facts.md) instead of an `ask`.
- No fact needs it, but the model asks anyway because it's a common question. Say in `guidance` that it isn't needed.
- The value has expired. Check `lasts`.

## It does not act

Look at `explain(talk.spec, talk.state).goals`:

- **There's no goal.** The model didn't note what the user wants. Check that the act is in `can`, and that its description
  uses the words your users would use. The goal is also gone after the user has [said no](concepts/consent.md#if-the-user-doesnt-say-yes).
- **It's waiting for a yes.** Your output has to call [`heard`](build/running-it.md#the-output). With `button: true`, only
  `press` counts.
- **It's waiting for a fact.** Check why that fact isn't known. If its value is `false`, the need
  [isn't met](concepts/needs.md#conditions).
- **Your function said no.** It returned `null` or `false`, or called `no`.
- **It's stuck.** Your function threw an error, and [it's unknown whether the act was done](build/acting.md#when-it-fails).
  Or all of its `tries` are used up.
- **It was already done** with the same values.

## It claims something was done

The model writes its own replies. The prompt tells it never to claim something that hasn't been done, and it usually
doesn't, but the engine can't check that.

- Give the act a `done` line. After a yes, the engine says this line and drops the reply that the model had prepared.
- `talk.state.deeds` has everything that was really done, and the transcript shows it in the `code` lines. Use that for
  receipts and emails.
- Add an [eval](test/evals.md) for the case, and try another model.

## It interrupts the user

- Call `speaking()` as soon as the user starts to talk. Don't wait until the first words have been recognized.
- Only call `said` when the user has finished. If your speech recognition ends the turn too early, make it more patient, and
  use [`maybe`](build/voice.md#preparing-the-answer-early) to win back the time.
- When the `signal` is aborted, your `speak` function also has to stop the audio that has already been sent.
- If the agent checks in too early, raise [`quiet`](concepts/time-and-silence.md#when-the-user-is-silent), or set `slow` on
  a question that takes a while to answer.

## It is slow

[`delays`](test/logs-and-replay.md#response-times) shows how long the user waited for a sound, and for an answer.

- **The model takes long to start.** Use a faster one, or less `effort`.
- **Only a yes takes long.** Use a small [`reader`](build/models.md#the-reader).
- **Every reply waits for watch facts.** The agent only answers after the message [has been checked](concepts/watching.md).
  Use a small model for that.
- **A lookup takes long.** Give it a `wait` line. If it needs fewer facts, it can also start earlier.
- **The agent is silent for too long.** Lower `first` in the [`pace`](concepts/time-and-silence.md#pace), so that it fills the
  silence sooner.
- **It gets slower during the conversation.** Lists and lookups with long texts stay in the prompt. Return less.

## It switches the language

- With `languages`, the model notes when the user changes the language. A name or a single foreign word can mislead it. Say
  in `guidance` when to switch, or set the language yourself with [`talk.speak`](concepts/languages.md).
- Without `languages`, the model answers in the user's language, but your own lines stay as you wrote them. If you don't want
  that, say so in the `role`.

## A secret shows up

The model doesn't get the value of a [secret](concepts/trust-and-secrets.md#secret-values) fact. If it says the value
anyway, it got it from somewhere else:

- The user said it, so it's part of the conversation.
- Another lookup returns it, or has it in its `text`. Every fact that contains the value has to be `secret` itself.
- It's in the reason of a `no("…")`, in a `say`, in a description or in a text in `knows`.

Secret values are stored in the state and in the log. If one shows up in your monitoring, check what your `onStep` does.
