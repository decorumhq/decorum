---
title: Architecture
description: How the Lean core becomes the code you run, what the engine does with each event, how the generated code is tested, and related work.
order: 81
---

This page is for anyone who wants to read or change the source of the engine. [Adding a language](languages.md) shows how to print it in another
programming language.

## Overview

```mermaid
flowchart LR
  person([Person]) <--> output[Your output: chat or voice]
  output -- "said, heard, cut …" --> core
  core -- "say, hush …" --> output
  core -- "think" --> model[Language model]
  model -- "words, one note" --> core
  core -- "run" --> code[Your code]
  code -- "ok, no, broke" --> core
  subgraph decorum [Decorum]
    core[["step: agent, time, event, state → state"]]
  end
```

The core is a pure function, with no clock, no network and no randomness. It takes an event and returns the new state. The `out` field
of that state lists what has to be done next. A thin shell does those things and reports the results as more events.

So a conversation is a list of events, and everything else can be computed from that list. You can store it, replay it and test with
it, and we can prove things about it.

| | |
|---|---|
| [`core/Decorum/Agent.lean`](../../core/Decorum/Agent.lean) | what an agent is: a list of facts |
| [`Order.lean`](../../core/Decorum/Order.lean) | sorting facts so that each comes after what it needs |
| [`State.lean`](../../core/Decorum/State.lean) | what the engine remembers, including the notebook |
| [`Plan.lean`](../../core/Decorum/Plan.lean) | working backwards from what is wanted |
| [`Brief.lean`](../../core/Decorum/Brief.lean) | what the model is told |
| [`Step.lean`](../../core/Decorum/Step.lean) | the engine |
| [`Check.lean`](../../core/Decorum/Check.lean) | the start-up check of a configuration |
| [`Proofs/`](../../core/Decorum/Proofs) | the [guarantees](../guarantees.md) |
| [`core/Render/`](../../core/Render) | the generator |
| [`adapters/typescript/src/define.ts`](../../adapters/typescript/src/define.ts) | the functions you define an agent with |
| [`conversation.ts`](../../adapters/typescript/src/conversation.ts) | the shell around the core |
| [`model.ts`](../../adapters/typescript/src/model.ts) | the interface a model has to implement, and the code that reads its notes |
| [`claude.ts`](../../adapters/typescript/src/claude.ts), [`openai.ts`](../../adapters/typescript/src/openai.ts), [`gemini.ts`](../../adapters/typescript/src/gemini.ts), [`fallback.ts`](../../adapters/typescript/src/fallback.ts) | the providers, and the fallback chain |
| [`voice.ts`](../../adapters/typescript/src/voice.ts) | an output that speaks |
| [`journal.ts`](../../adapters/typescript/src/journal.ts), [`store.ts`](../../adapters/typescript/src/store.ts) | storing a log while the conversation is running |
| [`chat/`](../../adapters/typescript/src/chat), [`client.ts`](../../adapters/typescript/src/client.ts), [`react.ts`](../../adapters/typescript/src/react.ts), [`node.ts`](../../adapters/typescript/src/node.ts) | [chat over HTTP](../build/chat.md). Everything a page is told comes from the log |
| [`twilio/`](../../adapters/typescript/src/twilio), [`transfer.ts`](../../adapters/typescript/src/transfer.ts) | [phone calls](../build/phone.md) |
| [`config.ts`](../../adapters/typescript/src/config.ts), [`schema.ts`](../../adapters/typescript/src/schema.ts), [`remote.ts`](../../adapters/typescript/src/remote.ts) | agents as data, and tools on another server |
| [`delays.ts`](../../adapters/typescript/src/delays.ts), [`transcript.ts`](../../adapters/typescript/src/transcript.ts), [`explain.ts`](../../adapters/typescript/src/explain.ts) | delays, transcripts and explanations, computed from a log or a state |
| [`evals.ts`](../../adapters/typescript/src/evals.ts), [`players.ts`](../../adapters/typescript/src/players.ts), [`claims.ts`](../../adapters/typescript/src/claims.ts), [`stand-ins.ts`](../../adapters/typescript/src/stand-ins.ts), [`scripted.ts`](../../adapters/typescript/src/scripted.ts), [`test.ts`](../../adapters/typescript/src/test.ts) | testing an agent, with and without a model |

## What happens on each event

Every event goes through the same three steps:

1. **Absorb:** write down what was said, heard, noted or returned.
2. **Drive:** do everything that doesn't need a model. Start lookups and acts, say lines, report results.
3. **Rest:** ask the model, but only if there's still something to say. Otherwise wait, and set an alarm for when the silence gets too
   long.

There's exactly one place in the core that starts your code, one that says exact words, and one that passes on the words of the model.
That makes it possible to prove something about them.

## What the engine remembers

The engine keeps what it knows in a list that the source calls the notebook. Each entry has a value, a trust level and its inputs.

**The value** consists of data, which your code gets, and a text, which is said aloud and shown to the model. If the agent has several
languages, there's a text for each of them. They're all created at the same time, so nothing has to be asked or looked up again when
the user switches languages. Two values are the same if their data is the same.

**The trust level** is one of [three](../concepts/trust-and-secrets.md#three-levels-of-trust). The kind of fact determines what a need
accepts: an `infer` or a `watch` can be assumed, and everything else has to be at least heard.

**The inputs** are the values an entry was made from. An entry only counts while all of its inputs still have the same values, so
corrections need no special handling. Say the user gives a different phone number. The patient record that was found with the old
number no longer counts, and neither do the visits that were looked up for that patient or the visit the user picked. If the user goes
back to the old number, all of that counts again, except for anything that has expired or was looked up since.

### Answers from the user

For the user's own answers the engine is stricter. Once something an answer belonged to has changed, the model needs a new quote for
it. Otherwise "4" could be taken for the answer to the next problem as well.

That would be a nuisance for a `pick`, which always belongs to its list. If the list is looked up again and comes back different, the
model can pick from the new one based on what the user said before. It only needs a new quote if something else the `pick` needs has
changed, or if an act was done with that choice.

Users also choose before there's anything to choose from, as in "an e-bike, on Saturday". The bikes are only looked up once the day is
known, so the engine keeps those words and reminds the model of them when the list is there. That way the user isn't asked twice. If the user
has said something else in the meantime, they may have taken it back. In that case the model is told to check for itself whether anything
the user has said so far still fits. Once something has been done with a choice, or something else it needs has changed, only the
user's last words count, because older ones may have been about the act that is done.

### Finished acts

A finished act stays done when something is forgotten, when your app sends another value, or when a lookup returns something else. After
a payment, for example, the balance is different because of the payment.

An act stops fulfilling a request only when the user has given another value for it, or has chosen another one in your app and the fact is
marked as `chosen`. To know this, the engine stores everything an act was made from, all the way down to what was said, noted or supplied.

When your code or the user has said no, the same rule applies. If only a number further down has changed, the engine doesn't treat it
as a new question.

## Planning

`todo` starts from what is wanted. If that's already known, there's nothing to do. Otherwise it looks at the needs that aren't met, and
then at their needs, until it gets to things that can be done now: ask for this, start that, say this line.

There's no other planner. Identification, authorization, disclosure and confirmation have no code of their own, because each of them is
a fact that something else needs. [Needs](../concepts/needs.md#the-engine-works-backwards) explains which request comes first if there
are several, and which way of an `either` is taken.

## Confirmations

A yes to an act is a fact too, and its inputs are the values it's about. [Consent](../concepts/consent.md) explains how the engine gets
one. Two details aren't visible from the outside:

- The engine only asks when the user isn't waiting for an answer. If something is in progress that will change what the question is
  about, such as the list the user chose from, the engine waits for that first.
- While the reply is being read, the main model already prepares its answer, and the engine holds it back. On a yes the engine starts
  the act and drops the answer, since "All done!" would come too early. On anything else the answer is said, and the question comes
  back later if it's still needed.

The act it starts uses up the yes. Before that, the yes stops counting if any of the values change or if the user says something else.
If the conversation has moved on to something else since the question, a "yes" is no longer an answer to it, and the engine asks again.

After a no, the engine doesn't ask again until the user asks for it after all or gives another value. The model is told about the no,
even if the user says something else first.

If the call to the model fails while a reply is being read, or someone coughs, the question stays open and the reply is read again.
After three questions without a clear yes or no, the engine stops asking by itself, but only once it has understood the third reply. The
model is told about this. If the user still wants the act and the model notes that, the engine asks again.

A button skips the reading and gives the trust level `verified`. A key on the phone does the same, and it also works while the question
is still being read out. The voice stops, and the key counts if the user had heard the last value by then.

## What the model does

The prompt has three parts: instructions that never change, the conversation, which only grows, and the situation, which comes last.
Providers can cache the first two, which shortens the time to the first word.

The instructions list what users can ask for and which facts each request takes from them, however many steps are in between. Without
that list, models tend to ask for things that other companies would need for the same request.

The model gets no tools. It writes what it wants to say as plain text. If there's something to note, it continues with the mark
`<decorum-note>` and one JSON object, [the note](../reference/prompt.md#the-note).

Everything before the mark is said sentence by sentence while the rest is still being written. A tool call would be the obvious way to
send the note, but some models don't return the full text they write before a tool call. With Claude Opus 5.6, anything longer than a
sentence or two comes back [empty, or as a summary if you ask for
it](https://platform.claude.com/docs/en/build-with-claude/thinking/progress-updates), and that's the text the user is waiting for.
Plain text also works with every provider that can stream.

Your functions aren't tools either. The model doesn't see them and can't call them. It writes down what the user said, and the engine
decides what follows from that.

The engine checks what the model writes, and catches facts that don't exist, dates that aren't dates, quotes nobody said, choices nobody
offered, and fields in the wrong shape. The model is told about its mistakes and gets another turn before the engine asks for a yes, at
most twice each time the user speaks. If the mark appears in something the user says or your code returns, the model sees it in a
different form. That way, a text the model reads out can't pass for its own note.

There are no phrase lists. The engine normalizes text to find a quote in it, and to compare a guess with what the user said in the end.
It splits text into sentences by the Unicode rules. It never looks for particular words, and there's no setting for it.

### Late corrections

The model may note a correction late, for example because it asked back first. For the new value it can quote anything the user has said
since the old value was noted. Older words don't count, because a quote could otherwise bring back what the user has corrected.

While the model is asking back ("Fifty, do you mean?"), the engine doesn't add its own question about the old value, since "exactly"
could be taken for a yes to it. It waits until the user says something, at most three times in a row. If your app sends what was missing
in the meantime, the model is called and says whether it's still waiting for the user's answer. The engine gets this from `asked`, so it
depends on the model to list it.

The engine also doesn't add a question when the model has just asked for something that's missing, because users who hear two questions
at once tend to answer only one.

### Repeated requests

A note that repeats something the engine already knows changes nothing, with one exception: if the user says it again because a lookup or
an act didn't work out, the engine tries that once more.

It's different when the user *asks for* something again. That request then goes first, whatever didn't work is tried again, and an act
with a `confirm` line can be done another time after a new yes. If the act used up something the user picked, the user is asked which
one to take this time.

If the user hasn't said anything since the act was done, the engine ignores the note and tells the model that it's done already. This
also applies if the act used up what the user picked. The request only counts if the note names a different choice, for example because
the user asked for two visits to be cancelled and only the first one has been.

A model call that started before the act was done can't know the result. If it notes the request again, the user may have asked for
another one, or only whether the first one is done. So the engine doesn't act on that note. It calls the model again after the act, and
if that call notes the request too, it counts.

A yes and a new request can come in one sentence: "Yes, and the check-up as well." The engine first starts what the user agreed to, with
the values from the question, and then writes down the new choice. If the user adds something that didn't work before ("and try the
other one again"), that counts as well.

### Goodbyes

A `bye` ends the conversation, but models are sometimes too quick with it. "Cancel my cleaning, thanks, bye" isn't a yes yet. So a `bye`
only counts as an answer to something the user said, and there are three more checks:

- The model has to quote the goodbye, and the quote has to be in what the user said last. Models like to say goodbye first when they can't
  help at the moment, and then hang up on somebody who isn't done. In that case the quote is the model's own goodbye. The prompt also
  tells the model that only the user ends the conversation.
- If all that's missing is a yes the user was never asked for, the engine continues until it has asked, whatever the model says.
- If the user was already asked, or if anything else is missing, the model is asked once whether the user really means to go. Its second
  `bye` counts.

### How often the model is called

The model is called at most eight times in a row while the user says nothing and your app sends nothing that changes what there is to do.
With a voice, each check-in after a long silence is one more call. There are `pace.nudges` of those, plus the goodbye.

## Silence

The user should hear something within `pace.first` after they've finished. If nothing has been said by then, the engine breaks the
silence itself. It says the `wait` line of the work the user is waiting for, or a filler if there is none.

Most of the time this isn't needed, for these reasons:

- The model speaks before it takes notes, in a single call. Sentences are passed on one by one, and the last one doesn't wait for the
  notes.
- `maybe` starts the call before it's certain that the user has finished. The model's words, its notes and the reading of a yes are all
  held back. If the user did finish and said the same thing in the end, they're released. If not, they're thrown away. Your code is never
  started on a guess.
- Lookups run in parallel with each other and with the model. Before the engine asks the model again, it waits for the lookups that
  matter for the answer, but not for those that run quietly in the background.
- Acts are announced immediately, because the user has just agreed to them.

### Interrupted and missing answers

- If a sentence breaks off and nobody interrupted it, or if a cough cuts an answer short, the rest of that reply is dropped and the model
  is asked to finish what it was saying. Continuing with the next sentence would leave a gap. If the engine was going to ask a question,
  that comes afterwards.
- The model keeps the result of a what-if until the user has heard an answer, even if the user coughs or asks back.
- A filler doesn't count as an answer. If the model only takes notes, with or without a filler before them, it's asked once more for
  words. If there are still none, the `fallback` is said.
- The engine remembers what the model has asked for until the user replies, unless the question was cut short. While it's open, a lookup
  only triggers a call if it brought something the user hasn't heard, and the model is told what that is.

### Failed calls

If a call to the model fails, the engine tries once more, and after that it says the `fallback`.

If the provider declines a request, asking the same thing again wouldn't help. The `fallback` is said right away, and the model no longer
sees the words the request was about. Some providers would otherwise decline everything that follows as well.

If the user's words had already been read as a yes by then, the engine goes ahead, and the user doesn't have to say it again. Anything
else they said along with it is lost if the provider declined. If the calls failed, the model is asked about it again, at most twice.

### Fillers

A filler doesn't do much when the answer is fast, but it helps when the answer is slow. In a study with 54 people and virtual agents,
natural fillers made delays of 4 and 6.5 seconds feel shorter, and made no difference at 1.5 seconds
([Mitigating Response Delays](https://arxiv.org/html/2507.22352v1)). The study was done in virtual reality, so phone calls
may be different. Since a filler only helps with the wait, it never replaces an answer in Decorum, and `delays()` measures the two
separately. If it only measured the time to the first sound, fillers would make us look faster than we are.

People leave about 200 milliseconds between turns, which is less time than it takes to prepare a word. They can do that because they
start planning before the other person has finished
([Levinson and Torreira](https://www.frontiersin.org/articles/10.3389/fpsyg.2015.00731/full)). `maybe` is based on the same idea.

## After the user leaves

The engine treats the user leaving as an event like any other. From then on the state has a time limit for working through [what they
said last](../build/running-it.md#when-the-user-leaves), and any code that would say something checks that first. The theorem
`nobody_there` proves that no check is missing. Whatever was still on its way to the user counts as not heard.

- If the user was still talking, the shell first passes on what they had said so far.
- The model is only called, or allowed to finish, if the user said something that no finished call has taken in, or if there was a mistake
  in its note. If a call fails, it's repeated once, and from the third time on with five seconds in between. The same goes for reading
  a yes, and for the `watch` facts.
- The model can still note facts, requests, and what the user leaves out. If it notes that it needs an answer, a moment or a person, that
  no longer has any effect.
- The engine doesn't ask any questions. An act with a `confirm` line is only done if the user's last words were the answer to it.
- The conversation is over as soon as no call, no reading and no work is running.

## From Lean to the other languages

`Render.Extract` reads the definitions of the core from Lean itself and turns them into a small intermediate language
([`Ir.lean`](../../core/Render/Ir.lean)). It has plain data, pure functions and pattern matching, but no generics and no effects. A
printer for each language turns that into code, including the comments. The result is checked in, so you don't need Lean to use the
library.

Some definitions in the core, such as `todo` in `Plan.lean`, are written so that the proofs are easy to follow, but take far too long if
many facts share their needs. Each of these is followed by a faster one and a theorem marked `@[csimp]`, which says that both always give
the same result. Lean compiles the faster one, and `Extract` translates it. The guarantees are proved about the simple one.

The generator isn't verified, so we test its output. [`Traces.lean`](../../core/Conformance/Traces.lean) runs random agents with random
events, most of them plausible and some of them absurd, and a few agents with 40 facts or more that need each other in many ways. It
writes down the state after each step. A small program in each language runs the same events through its own core, and the states have to
match in every detail. Some traces are stored in the repository, and `check.sh` and CI generate new ones on every run. Every basic
operation, such as splitting a text, is also tested on its own.

We also do this in the other direction. [`Again.lean`](../../core/Conformance/Again.lean) reads the log of every conversation from the
tests and takes the same steps. Those conversations have better agents and get further than random ones.

[Cedar](https://arxiv.org/abs/2407.01688), the authorization language, works this way too. Its authors report four bugs found by proof,
and 21 more found by testing the implementation against the model and its properties. The two methods find different bugs, so we use both.

[Adding a language](languages.md) goes through what a new language needs.

## Related work

Many of these ideas come from other projects and from what their authors wrote about them.

- **[Rasa](https://rasa.com/docs/mantle/build-guide/tool-constraints).** CALM separated understanding, which the model does, from
  deciding, which it doesn't. Its successor Mantle, which Rasa now
  [recommends instead](https://rasa.com/blog/blog-is-rasa-a-chatbot-framework), starts loose and lets you add enforced limits one at a
  time. Decorum takes that further, with the `need` as the only concept. For confirmations in free text, Mantle's documentation says that
  the engine trusts the value the model passes. Decorum makes a separate call for this, which only sees the question, the reply
  and what the user had left out. The state records which values the yes covers.
- **[Parlant](https://github.com/emcie-co/parlant).** An open source engine for conversations with customers. You write policies in plain
  language. For each message, the engine finds the ones that apply and shows the model only those, along with their tools. Decorum
  shares the idea that a model shouldn't see what doesn't apply. In Parlant, models decide [which policies
  apply](https://www.parlant.io/docs/how-the-engine-works/rule-matching), and can review tool calls and replies before they go out.
  Decorum decides in code whether a need is met, and doesn't review the model's own words.
- **[LeanGuard](https://arxiv.org/abs/2611.02332) and [Dogwood](https://github.com/dogwood-policy/dogwood).** Policies for the tool calls
  of an agent, with their semantics in Lean. So Decorum isn't the first to use Lean for agents. The LeanGuard paper also shows the limits
  of checking only tool calls. In its customer service and travel tests, attacks that need nothing but the agent's words still worked in
  30.2 percent of the guarded episodes, compared with 41 percent without a guard. This is one reason why Decorum's engine says
  confirmations and results itself. [Guarantees](../guarantees.md#what-isnt-guaranteed) lists what the model can still get wrong.
- **`make`**, for working backwards from a target and for knowing what is out of date.

We haven't found another open source engine that combines all of this: planning the conversation from what is needed, a yes that is tied to
exact values and used once, chat and voice on one engine, and proofs about the core. If you know of one, please open an issue.
