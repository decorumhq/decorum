## Conversations

`conversations.jsonl.gz` holds whole conversations that the TypeScript of commit 2627fe4 had with made-up people, models
and functions. Each one is a list of steps: something is reported at a certain time, and the engine does something about
it. If your version gets the same reports at the same times, it has to do the same things in the same order.

The clock and the random numbers are made up too, so nothing here depends on the machine. What does depend on Node is
how dates, times and numbers are written in each language: Node 24.11.1 with ICU 77.1, CLDR 47 and the time zones of
2025b. The first line of the file names the versions. Newer versions of CLDR write some of them differently. Note the
narrow space (U+202F) before "PM" in English.

### Lines

| Line | Fields |
|---|---|
| `{"kind":"about"}` | versions of what recorded this, and the two default paces |
| `{"kind":"agent"}` | `name`, `config` (the agent as JSON) and `spec` (the same agent, compiled) |
| a conversation | `name`, `setup`, `steps`, and `spec` if `without` or `opening` changed the agent |
| `Voice`, `Journal` or `fallback` alone | `name`, `part`, `options`, `steps` |

`config` is the format of `schema.ts` with two additions from the plan: `"as": {"custom": "<hint>"}` for a kind with
code, and `"text": true` for a function whose result gets its text from code.

`setup` has `agent`, `id`, `stores`, and these if they were set: `pace` (of the output), `timeZone`, `today`,
`language`, `opening`, `without`, `given`, `reader` and `watcher` (`true` if a model of its own reads a yes or looks for
signs), `watches` (`false` if the model can't look for signs) and `handoff` (`false` if the output can't hand over).
Without a `timeZone`, the machine is in New York.

A step is `{"now", "offset", "in", "out"}`. `now` is in milliseconds since 1970, `offset` is how many minutes local time
is ahead of UTC at that moment, `in` is the report and `out` is the list of effects.

### What is reported

| `in.kind` | |
|---|---|
| `begin` | the conversation begins |
| `resume` | it goes on from this `log` |
| `speaking`, `maybe`, `said` | they talk, have probably finished, have finished. `seen` is the last line they saw, `key` is the application's name for the message |
| `press` | a button or a key. Without `id`, it answers what is being asked |
| `heard`, `cut` | everything so far of line `id` was heard, or only `text` |
| `interrupted` | the connection dropped |
| `tell`, `speak`, `finish` | the application sets a `given` fact, sets the language, or ends the conversation with these words |
| `gone` | they've left |
| `piece`, `done`, `lost` | a model sent some text for a `call`, has finished, or failed. The text is exactly what the model wrote |
| `returned`, `threw` | the function of a `run` returned this `answer`, or failed. An answer looks like the one of a remote function |
| `stored`, `unstored` | the first `count` entries of the log are stored, or it can't be stored anymore |
| `tick` | the timer went off. It can be late, and a little early |

A value of the application (`to`, `given`, `answer`) is `{"value"}`, with `"text"` if it has one, or `{"choices",
"note"}`. `{}` is no value.

### What is done

| `out[].kind` | |
|---|---|
| `record` | this `entry` belongs in the log |
| `say`, `close`, `hush`, `handoff`, `leave` | for the output, as in `Output` |
| `ask` | call a model. `role` is `reply`, `read` or `watch`, and `by` names the model if it isn't the main one. The rest is the whole request |
| `cancel` | the answer to this `call` isn't needed anymore |
| `run`, `abort` | run a function, or tell it to stop |
| `read` | ask the code of a kind what it makes of `written` |
| `error` | tell the application that something failed. `reason` is `null` if the words come from the language itself, such as those for broken JSON |
| `refused` | the call that made this report throws |
| `ignored` | what the conversation didn't take of `given`, `without` and `language` |
| `over` | nothing is running anymore, so `end()` can return. It comes once for each `gone` |
| `wake` | the one timer: when the next `tick` is due, or `null`. Always near the end of a step, and only if it changed |
| `now` | what the application can see: the question a key would answer (`asking`), `ended` and `language`. The last effect of a step, and only if it changed |
| `reported` | not an effect. See below |

Some things are reported while an effect is still being carried out: a page has shown a line before `say` returns,
`hush` returns what was heard, a function of the application throws. Then `{"kind":"reported","report":…}` follows that
effect. Two reports only exist there: `broke` (the application's code threw during this effect) and `value` (what a kind
made of a `read`: `value` and `text`, or `problem`, or nothing at all).

To replay a step, pass `in`, and compare what comes out with `out`. Whenever the next expected effect is a `reported`,
pass that report before you go on. The TypeScript takes `broke` and `value` at once and puts everything else behind the
events that are already waiting.

### Parts

`voice/…`: `say`, `close`, `hush` and `leave` come from the conversation. `speak` and `stop` go to the speech provider,
which answers a `part` with `spoken` (what was really heard) or `failed`. `heard`, `cut`, `end` go to the conversation,
`leave` and `broken` to the application.

`journal/…`: `keep` gets new entries, `written` asks when everything is stored. The store gets `append` (with the number
of entries `after` which they belong) and `load`, and answers a `call` with `appended`, `loaded` or `failed`. `stored`
and `unstored` answer a `written` by its number.

`fallback/…`: `call` asks the combined model, `stop` cancels that. Each attempt with one of the models gets a number:
`ask`, `cancel`, and `piece`, `done` or `failed` from the model. `give`, `end` and `lost` answer the call.

### Record and check

    export LANG=en_US.UTF-8
    node conformance/record/conversations.ts <frozen>                    # this file, the same bytes every time
    node conformance/record/conversations.ts <frozen> --large <folder>   # all of them
    node conformance/record/check-conversations.ts <recording> <frozen>
    node conformance/record/check-conversations.ts <recording> <frozen> --tamper

`<frozen>` is a copy of the repository at commit 2627fe4, by default `../decorum-0.1`. Without a
`<recording>`, the small one is checked.

The checker uses nothing but the recording and finds no difference. With `--tamper` it changes one value at a time.
Every change in `out` has to be noticed. A change in `in` may have no consequence, for example if somebody says
something after the conversation is over.

`record/conversations/cases.ts` has the conversations that were written by hand, `random.ts` the made-up ones.
`choose.ts` picks the small set, `coverage.ts` shows what a recording doesn't reach, and `mutants.ts` changes the frozen
code in one place at a time and counts how many of these mistakes the small set notices.

### When the output or the store fails

The first version in Lean did something else than TypeScript in 40 of 590 conversations in which the output threw errors
or the log couldn't be stored (in 62 if the order between log entries and output counts too). These are the reasons. The
names are conversations in this file that show each of them.

**1. A command fails while others from the same report are still to come** (18 of the 40, and all of the 22 others).
`case/first-line-breaks`, `case/broken-in-the-middle`

TypeScript carries out each effect at once. If `say` throws, the line is cut before the next event is handled, so the
engine already knows it when it goes on: it says the line again, asks a model, and gives out ids. A function that
returns all commands of a report at once has gone on as if the line was being said, and hears of the failure afterwards.
The log then has another order, the ids differ, and the next model request can differ as well. While a conversation
begins, that is easiest to see: TypeScript logs `told today`, `cut`, `told approval`, `begin`, and the other order is
`told`, `told`, `begin`, `cut`. TypeScript's order is the intended one, because each step then sees what is true. It
isn't an accident of promises: without a store nothing here is asynchronous.

The same goes for a `cut` that `hush` returns at once, which happens without any failure. If somebody presses a button
while the question is read out, the engine has to know how much they heard before it asks the model:
`case/pressed-early-and-hush-answers-at-once`. To be equal, `drive` has to stop after a `say` or `hush` that can report
something, and go on with the next report. Otherwise this is a difference to accept.

**2. A line is cut twice** (15 of the 40). `case/cut-twice`

Only with a store. The first piece of a line fails when it's released, while more of that line still waits. The line is
cut, and the engine answers with `hush`. `hush` looks for lines with waiting text and cuts this one again, because it is
only marked as cut after the effects of the step. This is an accident of the order in `#step`. The engine ignores the
second `cut`. It costs one log entry, and nothing else changes.

**3. `heard` is swallowed for a line that has failed** (3 of the 40). `case/broken-then-heard-while-more-waits`, and
`case/broken-then-heard` for the usual order

Also only with a store. One piece of a line failed, the next one waits for the log, and `heard` arrives in between.
TypeScript ignores a `heard` while text waits, "because the output will report again after that". But a line that has
failed gets no more text, so nothing is ever reported. For the engine, the line is being said for ever: it says nothing
else, no silence is noticed, and `quiet()` doesn't return until the user talks. **This is a bug.** In the 40
conversations the log couldn't be stored, but it also happens if the store works. The Lean version cuts the line, which
is right.

**4. A transfer begins after the conversation has ended** (2 of the 40). `case/finish-while-a-transfer-waits`,
`case/finish-while-a-transfer-waits-and-the-log-is-lost`

An act with `away` waits until its line was heard. If the application calls `finish` meanwhile, the conversation is
over. Everything that waited for silence goes on, and `#run` only looks at `state.gone`, which `finish` doesn't set. So
the agent says goodbye, and then the transfer is dialed. If they hang up instead, the engine notes "they left before it
began", which is what the Lean version does in both cases. **This is a bug**, and it doesn't need a failure either. In
the two conversations the log was lost, so the act didn't run, and only the missing `ran` showed.

**5. `finish` overtakes the result of a transfer** (1 of the 40). `case/finish-while-a-transfer-runs`

While somebody is being transferred, the engine thinks they're talking, so `finish` waits. When the transfer returns,
`#run` reports an empty `said` and then `ran`, one after the other. The waiting `finish` runs in between, so the last
words are said before the engine knows how the transfer went. This is an accident of order in `#run`. Reporting `ran`
first, or both at once, would be right. It also happens without failures.

**6. A late `heard` for a line that is already cut** (1 of the 40). `case/heard-again-after-a-cut`

An output that confirms with a delay can still report `heard` for text from before the failure. TypeScript has forgotten
the line by then and logs `heard`. The Lean version still knew it as failed and logged a second `cut`. The engine
ignores both.

Which conversations are in which group, by their seeds in the set of the prototype (`TROUBLE=1`, 400 from 40001):

| Group | Seeds |
|---|---|
| 1, at the beginning | 40031, 40050, 40062, 40116, 40178, 40248, 40254, 40283, 40367, 40377, 40399 |
| 1, later | 40120.5, 40182, 40195, 40208, 40209, 40337, 40368 |
| 2 | 40086, 40113, 40211.5, 40231, 40244, 40272, 40305, 40306, 40311, 40318, 40322, 40353, 40358, 40362.5, 40386 |
| 3 | 40259, 40265.5, 40303 |
| 4 | 40200, 40201 |
| 5 | 40093.5 |
| 6 | 40161 |

This was checked by changing a copy of the TypeScript so that it does the same as the Lean version in 1, 2, 3 and 5. The
conversations of these groups then have no difference anymore, except 40182 and 40318, which differ again later because
of 1. The change for group 1 is only an approximation, and it made five others different. 4 and 6 were found by
comparing both sides step by step.

### What else a new version has to know

These are things that the frozen TypeScript does and that are easy to miss. All but the last are in the recordings.

- **A reply goes on after its line was cut from outside.** If `interrupted` or `cut` comes while the model is still
  writing, the rest of the reply is said under the same id, after the output has got `close` for it. The utterance was
  forgotten, so the next sentence makes a new one. `calm/hotel/2/23/dropped` in the large set. This looks like a
  mistake, because an output may have thrown the line away.
- **Entries after `over`.** A lookup that was still running when the conversation ended is aborted, and its `ran` is
  still logged when it returns. So the log can grow after `end()` has returned.
- **After `gone`, `said` and `press` still count** until the conversation is over. `speaking` and `maybe` are ignored.
  If they left while talking, the text of the last `maybe` becomes what they said.
- **What waits for the log**: everything for the output, and acts. Calls to models and lookups don't wait.
- **The date** is told again when they say something and the last time was at least ten minutes ago. After a resume,
  it's told again in any case. A fixed `today` is told only once.
- **Two kinds of timers** are behind `wake`: the engine's own, and the pauses before a failed check is repeated (1
  second, doubled up to 10) or a yes is read again after they've left (5 seconds). A `tick` triggers all that are due.
- **The time of an entry never goes back.** If the clock is behind the log after a resume, entries get the time of the
  last one, and timers go off that much later.
- **If the code of a kind throws**, the whole reply counts as lost, with an error "calling the model", and the rest of
  what the model writes is ignored.
- **A failed `watch` check** is repeated with everything they have said since then.
- **`fallback`**: a model that failed gets its time of rest again when its 2.5 seconds are over, if no other has
  answered by then. So it rests up to 2.5 seconds longer than `rest`.
- **Very deep results**: from a depth of a few thousand, `JSON.stringify` runs out of stack, and the function counts as
  failed. The exact depth depends on the machine, so it isn't recorded. The deepest value here has 150 levels.

### How much they reach

This file has 165 recordings with 4,353 steps: 141 conversations, 32 of them resumed, and 24 of the parts. The large set
has 5,655 with 460,359 steps. In 48 of them the clocks change in the middle. It isn't in the repository, but `--large`
makes it again.

Everything that decides something in `conversation.ts`, `model.ts`, `voice.ts`, `languages.ts`, `journal.ts`,
`transfer.ts` and `fallback.ts` was run by the recordings in this file, except for the list at the end. To see whether a
mistake would show, `mutants.ts` made 1,060 small changes in these files, such as `<` for `<=`, or a line left out. This
file notices 977 of them. The other 83 were read one by one: most change nothing that can be seen from outside, and the
rest belong to the list at the end.

### What is not in here

- What `ready` does if it rejects once and works again later. `Journal` never does that. In TypeScript the output then
  stays silent, but acts run.
- The clock, the timers and the id that the machine makes. An `onError` that throws, and what is printed without one.
- `transfer()`, `replay()` and `turnsOf()`, and the getters `state` and `known`, which a conversation doesn't use.
  `isTransfer` for anything but objects.
- An agent whose `languages` has something that isn't a language, and a country code that isn't one.
- The defaults of `Journal` and `fallback` (5 seconds, 2.5 seconds, 30 seconds) are used, but a difference of a
  millisecond in the 5 seconds wouldn't show.
- `Voice` together with a conversation. Both are recorded on their own, so nothing here shows whether they're connected
  in the right way.
- Lone surrogates and numbers with more than 15 digits, which are accepted differences.
- Two things reported at once. Each report is finished before the next one comes, as the plan wants it.
