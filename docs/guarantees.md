---
title: Guarantees
description: What the engine enforces regardless of what the model says, which theorem proves it, and what is only tested or left to a model.
order: 51
---

Some things in a conversation are enforced by the engine, whatever the model says. Others depend on a model's judgment or on your own code.
The table gives you a summary, and the rest of the page has the details and the limits.

| | The engine makes sure | A model decides | Your code |
|---|---|---|---|
| **What the user says** | A value from the user was noted with a quote of words they really said. | What the user meant, and what they want. | Checks the value against your own data. |
| **Acts** | An act only starts when each of its needs is met, with exactly those values. | That the user wants it, if you don't ask for a yes. | Does the work, and checks again whether it's allowed. |
| **A yes** | The user heard the question, it named what they had said, and the yes only covers the values the act gets. | Whether a reply in words is a yes. With a button there's nothing to decide. | Reports what was heard, and which button was pressed. |
| **Results** | An act isn't started again until its last start was answered with "done" or "no". | How it talks about the result, apart from your `done` line. | Reports what really happened, and uses the `key`. |
| **Exact words** | If something needs a `say`, the user has heard it before that goes ahead. | Everything that isn't one of your lines. | Plays the words, and reports how far it got. |
| **Secrets, locked text** | The model doesn't see them. | | Keeps them out of results that aren't secret. |
| **Watching** | The model's answer waits until the user's words have been read, the reading has failed, or `pace.watch` is over. | Whether the user's words contain what you watch for. | |

## What the theorems are about

The core is one pure function called `step`. It takes the agent, the time, an event and the state, and returns the next state with a list
of things to do. Everything that reaches the core is an event: what the user said, what the model said or noted, what your code returned,
and the passing of time.

Most theorems are about a **whole conversation**. They hold for any agent that passed the start-up check and any list of events, in any
order and at any time. They make no assumptions about what the model or the user does, so they also hold if the model is wrong, slow or
manipulated, if the user lies, or if a reply arrives twice. The other theorems are about **a single moment**, in whatever state the
conversation is, or about the configuration alone.

You can read them in [`core/Decorum/Proofs`](../core/Decorum/Proofs). Most of them are in
[`Guarantees.lean`](../core/Decorum/Proofs/Guarantees.lean), [`Words.lean`](../core/Decorum/Proofs/Words.lean),
[`Secrets.lean`](../core/Decorum/Proofs/Secrets.lean) and [`Watch.lean`](../core/Decorum/Proofs/Watch.lean).
[`Proofs.lean`](../core/Proofs.lean) doesn't build if one of them depends on anything other than Lean's three standard axioms, and in CI
Lean's kernel checks every proof a second time.

## What is proved

About a whole conversation:

| Theorem | What it says |
|---|---|
| `gate` | When your code is started, every one of its needs is met by the same values it receives: they are known, trusted enough, and pass their conditions. A value that counts as *verified* came from your app, from what your code returned, from a line the user heard, or from a button the user pressed. It never comes from a model. A value that counts as *heard* is one of three things: a yes, a value a model noted with a quote of words the user had really said by then, or the blank for something you let the user leave out with `optional`. |
| `consent` | When an act that needs a yes is started, the question was said and the user heard it, either all of it or at least up to its last value. The question was one of your lines. If the agent has several languages, its values were in the same language as its words, wherever there are words for them in that language. Then the user agreed, either by pressing the button of that question or in words that a model read as a yes. That model saw the question, the reply and what the user had left out of it, and nothing else. The reply consisted of what the user really said after we began to ask. The yes belongs to exactly the values the act receives. If one of them had changed since, the yes would be gone. |
| `consent_named` | Every value the act receives was named in the part of the question the user heard, if the user said or picked it or the model worked it out, and it isn't secret. If the agent has several languages, this holds for whichever language the question was asked in, with the name the value has in that language. Values that are secret, or that were looked up or given, don't have to be named. If the user should know a price, write it into the question. |
| `button` | If the question needs a button, only the button of that question counts. |
| `once` | At no point have more acts been started on a yes than yeses have come in. This is a count. That each act has its own yes is tested. |
| `no_repeat` | Before an act is started again, every earlier start of it was answered with a clear "done" or "no". An error or a timeout is not an answer. |
| `picked` | A picked value is one of the items your code offered, with the value your code gave it. This also holds for a what-if. |
| `up_to_date` | Everything your code receives is still valid at that moment. Your app hasn't said otherwise about it, or about anything it was made from, all the way down. What was looked up or noted for other values isn't used for these. Only a finished act can still count when something it was made from has changed since. |
| `last_word` | Once your app has set a `given` fact or taken it back, your code receives exactly that value, or none at all, until your app says something else. Nothing the user or a model says can bring back what was there before. |
| `held_back` | If your agent watches for something, nothing the model writes is said until the user's words have been read for it. The engine stops waiting for a reading that takes longer than `pace.watch`, or that was about words the user turned out not to have said. This only covers the model's words. A filler, or the `wait` and `done` lines of work that was already running, may come before. |
| `never_talks_over` | From the moment the user starts to speak until they have finished or pressed a button, nothing is said, not even a filler, whatever else happens. |
| `stops_talking` | If something we said is still on its way to the user when they start to speak, the voice is told to stop at once. Only the last sentence of a conversation that is already over plays to the end. |
| `nobody_there` | From the moment the user has left, nothing more is said, nobody is asked to take over, and no act with `away` is started, whatever else happens. The engine may still work on what the user said before that. All the other theorems still hold for that work: no act runs without its needs, no yes counts that the user didn't give, and no line counts as heard that wasn't. |

About a single moment in any state, or about the configuration:

| Theorem | What it says |
|---|---|
| `secrets_kept` | Take an agent that passed the start-up check. If you replace the secret values the engine remembers with others, everywhere it keeps them, the prompt stays the same, letter for letter. The other values only have to meet the same conditions, and be equal to each other wherever the original ones were. |
| `asides_kept`, `lines_kept` | The same is true for what the model is told about a what-if, and for the lines the engine says, in every language of the agent. |
| `exchange_kept` | The same is true for the model that reads a yes. It isn't even told that something secret was left out. |
| `suppose_secret` | A secret lookup never runs for a what-if. |
| `mistakes_kept` | What the model is told about mistakes in its note is made from that note and the configuration, never from what is known. Which mistake it's told about can still depend on what is known. |
| `locks_hold` | If the reference texts whose needs aren't met said something else, the prompt would be the same. |
| `dropped` | This applies when a reading finds what the agent watches for, something in `always` can happen because of it, and the user isn't talking. The answer that was being prepared is then thrown away, nothing that was on its way is still going to be said, and no question is still open. So what you want to be said in that case comes first. If the user was still talking, the same happens as soon as they have finished. |
| `said_watched` | If your agent watches for something, a reading starts whenever the user has said something, and it gets their words. It doesn't start again if it already started on a guess at those words that turned out to be right. |
| `in_time` | A reading isn't given up as late before `pace.watch` is over. |
| `stale_gone` | What a "no" lists as `stale` no longer counts, whether it came from the user or from your code. Only values that your app supplies stay. |
| `expired` | A value no longer counts when it's older than its `lasts`. |

`said_watched` assumes that the engine's counters are in order: the number of the user's latest words can't be higher than the next free
number. `stale_gone` and `expired` are about the two functions that remove such values. That the engine uses these functions at the right
moment, and that its counters are in order, is tested but not proved.

A secret can still show through its effects: that it's known, whether it met a condition, whether it's the same as before, and whatever
your code does with it. If `do` puts a PIN into the result of a lookup that isn't secret, the model sees it there. The same goes for the
reason you give with `no`.

`never_talks_over` and `stops_talking` depend on your output reporting when the user starts to speak. A chat doesn't report this, and
doesn't have to.

When a model asks "what if" with `suppose`, the lookup runs with values that are only supposed. `gate` holds there too, and none of those
values counts as verified. An act is never started this way.

The theorems use words like "trusted enough" and "pass their conditions", and so does the engine. If the definition of one of them were wrong,
the engine and the theorem would be wrong together. So [`Meaning.lean`](../core/Decorum/Proofs/Meaning.lean) proves for each of them that it
means what your configuration says: that `atMost: 8` only lets numbers up to 8 pass, for example, or that a value that was only heard is never
enough for a need that has to be verified.

A theorem can also be true for a boring reason, for example because nothing is ever started. So `Proofs.lean` also runs an example
agent. It books a table when the reply is read as a yes, and doesn't when it's read as anything else. For another agent, which has a
secret PIN, it shows that the prompt is the same for two different PINs.

## What is tested but not proved

We have tests for the following, but no proofs.

**The TypeScript core does the same as the Lean core.** The program that generates it isn't verified. So we check every change against
stored traces from Lean, against new random conversations, and against every conversation in this library's tests, which Lean runs again.
Both cores get the same events, and the whole state has to match after each one. That's about 150,000 steps each time.

**The user isn't left in silence.** We run 1,500 random conversations that end with the user saying something to a model that hardly ever
finds any words. The user has to hear something other than a filler, unless they asked for a moment, are being handed to a person, or can't be
reached.

**The TypeScript around the core does its part.** This code calls the models, runs your functions, keeps the time and passes on words. It's
small and written by hand, and we test it with a scripted model and an artificial clock. Two random tests look for things that must never
happen:

- One sends 1,500 conversations through the core alone, with events that arrive twice, late or not at all.
- The other runs 300 conversations through everything. The model notes nonsense or is down, the voice goes silent, the screen is gone,
  your code fails, and the user interrupts and presses keys. The test compares what was done and what counts as heard with what really came
  out. It also checks that nobody is left waiting for the rest of an answer.

**Nothing is left out of a reply.** It's proved that the model which reads a yes gets words the user said after the question. It's only
tested that it gets all of them, so that "yes" isn't read without the "but not on Friday" that came with it.

**Secrets stay out of a whole conversation.** We run 500 of the random conversations with the core twice, with different secrets the second
time. Every prompt and every word that is said has to be the same.

**Lines are in the user's language.** It's proved that a question and its values are in one language. It's tested that this is the language
the user speaks, as far as the model has noted it. The same is tested for your other lines.

**Finished work isn't done again unless the user asks.** It's proved that an act isn't started again until its last start was answered. After
a "done", the model might note a second time that the user wants it, the values of an act in `always` might be looked up again, or your app
might send a new value because of what was done. It's tested that none of this does the work a second time. If the act was done for other
values in between, it is done again, because the second run may have undone the first.

**A conversation can continue after a crash.** For every test that keeps a log, we check that the log gives back exactly the state it came
from. We also test what happens next: lookups and readings are started again, acts only if you said they can be, and a user who was talking
gets an answer. All of this needs the complete log. If the last entries are lost, the engine gives out their numbers again, so store each
entry before anything that follows from it leaves your server.

**Conversations go well.** Digressions, corrections, interruptions, coughs and long silences have their own tests. There's also a third random
test with 300 conversations, in which a user wants a table and answers the agent's questions. Now and then the voice drops out, the user
coughs, or a call fails. The app reports what the work has changed, sometimes that the user has signed a form on their screen, and sometimes
every few seconds how many seats are free. The model is a program that does what a good model would, and sometimes it asks back before it
notes a correction. Every user has to get an answer to everything they ask, and the table if they say yes, without long silences and without
hearing the same thing over and over. This tests the engine. It doesn't tell you how well a real model does its part.

## What isn't guaranteed

**What the model says in its own words.** We can't prove that what a model writes is true. The model is told what is known and done, and that it
must not claim anything else. The important lines aren't up to the model: confirmations, results and notices are your words, said by the
engine. But the model can still get a detail of the opening hours wrong, or promise something. If a sentence has to be right, make it a
`say`, a `confirm` or a `done`.

**Whether a reply in words was a yes.** The engine makes sure that the question was heard, that the reply came after it, that the reply is read
separately, and that a yes covers nothing else. Whether it was a yes is a model's judgment, and that can be wrong. If that's too much of a
risk, use `button: true`, or ask for something your own system can check.

**What the model notes.** For an `ask` or a `pick`, the model has to quote words the user said, and the engine checks that they were really
said. Whether "the fifth" means the 5th of January is still the model's judgment, which is why the question reads the values back. What the
user *wants* needs no quote at all. So for an act with `confirm: false`, you only have the model's word that the user asked for it. The
model can only note that right after the user has spoken. Anything it notes later, while the user says nothing, counts as an offer the user
hasn't answered yet.

**Whether there was something to watch for.** A small model reads what the user says, and it can miss a gas leak or see one where there is
none. All that's proved is that the answer waits for the reading, and what comes first if it finds something. If the reading fails or is
late, the answer goes ahead. A late finding still interrupts the answer if something in `always` can happen because of it.

**What users say out loud.** `secret` covers what the engine stores. If a user says a card number aloud, it's in the conversation, and the
model and its provider see it. Use a keypad or a form for things like that, and pass the result to the conversation with `tell`.

**Your code.** If `do` returns someone else's record, the engine trusts it. Check authorization in your own system as well. The engine
doesn't replace that check.

**More than one conversation.** The guarantees hold within a single conversation. `tries: 3` doesn't stop anyone from calling back, so count
those attempts in your own system. Use the `key` that `do` receives, so that a retry doesn't do the work twice.

**Legal requirements.** An opening that says it's an AI, a notice that has to be heard, a way to reach a person and a complete log can help
you comply with rules. A library can't tell you which rules apply to you, or promise that you meet them.

## Reporting a gap

If you find a conversation where one of these guarantees doesn't hold, please report it. The log is all we need to reproduce it. Take out any
personal data before you share it.
