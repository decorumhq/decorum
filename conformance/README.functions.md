# Recordings of functions

They show what the TypeScript library (commit 2627fe4) decides outside of conversations: which agents can start, how values and
notes are read, what's sent to a model or to code on another server, and how an eval is judged. An implementation in another
language gets the same input and has to return the same output.

| File | Contents |
|---|---|
| `functions-agents.jsonl.gz` | Agents: what they compile to, and the problems of broken ones |
| `functions-kinds.jsonl.gz` | Reading of values: numbers, dates, phone numbers and so on |
| `functions-text.jsonl.gz` | Words, quotes, sentences, names of languages |
| `functions-models.jsonl.gz` | Prompts for the small calls, and reading what a model writes |
| `functions-providers.jsonl.gz` | Requests to Claude, OpenAI and Gemini, their answers byte by byte, and several models in a row |
| `functions-remote.jsonl.gz` | Signatures, code on another server, `serve()`, and what a result means |
| `functions-evals.jsonl.gz` | Transcripts, claims, stand-ins, whole evals, rehearsals, the store in memory, the fake clock |

`functions.json` has the versions of Node, ICU, CLDR and tz that made them, and how many lines each file has. The checker complains
if some are missing.

The files with the same names in `../decorum-recordings/` have about ten times as many random cases. They aren't in the
repository.

```sh
export LANG=en_US.UTF-8 TZ=UTC                                              # Node 24 is required
node conformance/record/record-functions.ts ../decorum-0.1      # records both sets; the same copy gives the same bytes
node conformance/record/check-functions.ts ../decorum-0.1       # plays the small set back and compares every line
node conformance/record/check-functions.ts --from ../decorum-recordings
node conformance/record/check-functions.ts --change                         # changes one value per line and has to notice each one
```

`--only agents` does a single file. The large files of `evals`, `models` and `providers` take a minute or two each, so run them at
the same time.

To see which code the recordings reach:

```sh
NODE_V8_COVERAGE=<folder> node conformance/record/record-functions.ts --small <folder> --large none
node conformance/record/reached.ts <folder>
```

## Lines

Each line is a case of its own: `{"do", "in", "out"}`. `do` is the name of the function, `in` is its input, and `out` is what came
out. The order of the keys in an object counts where the library keeps it: in agents, in values and in requests.

If the function throws, there's one of these in place of `out`:

- `error`: a message of ours. It has to be the same.
- `failed`: a message of JavaScript or of a provider's library, like `SyntaxError: …`. Only the fact that it failed has to be the
  same.
- `declined: true`: the model has refused to answer (`Declined`).

They can also be inside of `out`, for one step of several. In one `eval.run`, the text of a problem comes from JavaScript, too:
`Invalid time zone specified: Mars/Base`.

`value` in a result is what the core gets: `data` (the value as JSON text), `text` (how it's said), `also` (the texts in the other
languages), `number` (the value times 10,000, or `null`), `items` (the entries of a list) and `note`. An `outcome` is
`{"kind":"ok","value"}`, `{"kind":"no","reason","tell","stale","free"}` or `{"kind":"broke","reason"}`.

**Time.** `at` and `after` are in milliseconds. `at` counts from the start of the case, which is always Tuesday, December 22, 2026,
3 PM UTC (1797951600000). The time zone of the machine is UTC, and its language is `en-US`.

**Comparing.** Read both sides as JSON and compare the values: numbers as numbers, and lists in their order. For the order of keys,
see above. A field that's missing isn't the same as `null`.

**What comes from JavaScript.** Most of it follows a rule that every language can have. The rest are differences to accept.

- Lengths and places aren't in the recordings, so UTF-16 doesn't matter. No line has half of a surrogate pair. Two notes of a model
  have the escapes `\ud83d\udc4d` in their text, which is 👍.
- Numbers are doubles. In `kind.read`, `model.chunks`, `remote.answers`, `code.outcomes` and `claims.match`, a few whole numbers are
  beyond 2^53: `12345678901234567890` becomes `12345678901234567000`, and `9007199254740993` becomes `9007199254740992`. If your
  version refuses numbers beyond ±(2^53-1), it differs here.
- A number becomes text the way `String(x)` does it: `1`, `0.5`, `1e+21`, `1e-7`, `0.000001`. That's the shortest text that gives the
  same number again, with an exponent from 10^21 on and below 10^-6. `1.0` is `1`, and `-0` is `0`.
- JavaScript puts keys that are whole numbers first: `{"b":1,"1":3}` comes out as `{"1":3,"b":1}`. This shows twice in `model.chunks`.
- If a key is there twice, the last one counts (one `model.note`).
- `eval.run` and `eval.judge` have `Error: ` before some reasons, because the error is written with `String(error)`. The part behind it
  is ours.
- The language of the machine only matters for the splitting into sentences and characters: the rules of Unicode for `en-US`.

## Agents

| `do` | `in` | `out` |
|---|---|---|
| `agent.draft` | `draft`, see below | What the agent compiles to |
| `agent.config` | `config`: the agent as JSON, with the additions `custom` and `text: true` | The same |
| `agent.draft.problems` | `draft` | The list of problems, in order. It's empty if the agent can start. |
| `agent.config.problems` | `config`, and `tools`: the names of the functions, if they were passed as an object | The same |
| `agent.values` | `config`, `fact`, and `inputs` from the core: `fact`, `value` and `trust` | What `do` of this fact gets, by the names of its needs |
| `schema.agent` | nothing | The JSON schema that's published |
| `schema.faults` | `schema`, `value` | What's wrong with the value |

The 26 examples are there twice, as a draft and as JSON. An agent compiles to:

- `spec`: what the core gets.
- `config`: the agent as JSON again (`toConfig`). If it can't be written as JSON, there are `problems` in its place. This happens for
  a few agents that only start in code, for example one with an empty `role`.
- `kinds`: for each `ask` and `infer`, its name, its kind and the hint that the model sees.
- `labels`: for each lookup and act with an `either`, the name of the `either` and the names in each of its alternatives.
- `texts`: lookups and acts with code for the text of their result. `again` and `away` list the acts with these options.

### Drafts

A draft is the form that a builder sends. The developer has made some facts and has passed them to each other, so the builder knows
which fact it is, but it doesn't know its name. The name comes from the place where the fact is used. That's why each fact has a
number, and each use has a name with a number.

```json
{
  "role": "You are Robin.",
  "facts": [
    { "id": 1, "ask": "how many guests", "as": "number" },
    { "id": 2, "lookup": "free tables", "needs": [{ "name": "guests", "fact": 1 }] },
    { "id": 3, "pick": "the time they chose", "from": [{ "name": "tables", "fact": 2 }] },
    { "id": 4, "act": "book a table", "confirm": "A table for {guests} at {time}?", "changes": [2],
      "needs": [{ "name": "guests", "fact": 1, "atMost": 8 }, { "name": "time", "fact": 3 }] }
  ],
  "can": [{ "name": "book", "fact": 4 }],
  "knows": [{ "name": "parking", "text": "There's a garage next door." }]
}
```

**The agent** has the same fields as in JSON: `role`, `languages`, `opening`, `guidance`, `human`, `pace`, `fillers`, `fallback`,
`bare`. These are different:

- `facts` is a list. Each entry has an `id` and the fields of the JSON form, such as `ask`, `as`, `lasts` or `confirm`. The first
  field after `id` says what it is: `ask`, `infer`, `watch`, `pick`, `say`, `know`, `given`, `lookup` or `act`.
- `can`, `always` and `knows` are lists of `{"name", "fact"}`. `knows` can also have `{"name", "text"}` for a plain text.

**Numbers** can be any whole numbers, and each is used for one entry. They never change the result, and neither does the order of
`facts`. The names, the order of the compiled facts and the order of the problems only depend on how the facts are reached:

1. `today`, and `language` if the agent has `languages`
2. what's in `always`, then in `can`, then in `knows`
3. for each of them, first its needs in their order, then the fact itself

An entry that can't be reached this way is ignored, even if it's broken. `changes` doesn't reach a fact. So if an act changes a fact
that nothing uses, the entry is only there for its description, which is in the message.

**Needs** are a list. The name is what the developer calls the need, and it's used in the lines and in the values for the code.
An entry is one of these:

| Entry | Meaning |
|---|---|
| `{"name", "fact"}` | The fact is known and isn't `false` |
| `{"name", "fact", "is": 3}` | The same with a condition. There can be one of `answered: true`, `is`, `isNot`, `atMost`, `atLeast`. |
| `{"name", "all": [{"fact", …}, …]}` | Several conditions, and all of them have to be met. They belong on the same fact, because two facts would have one name. An empty list is a mistake that's reported. |
| `{"name", "either": [[need, …], …]}` | One of the alternatives is enough. Each is a list of needs. An `either` in there is a mistake that's reported, too. |

The JSON form has no `all`. It repeats the fact in the list. It also calls the name of an `either` `as`.

**`pick`** has its list in `from`, with exactly one entry. More or fewer are an error. The list is a need as well. If it's also in
`needs`, it keeps its place there and has to be the same fact without a condition. Otherwise it comes last.

**`changes`** is a list of numbers. Without the field, an act changes all lookups that aren't secret.

**Built-in facts.** `"fact": "language"` is the language that the user speaks. It can be used wherever a number can. A developer
can't refer to `today`, so there's no way to write it, and a fact with the name `today` is a mistake.

**Confirm lines** are only the field `confirm` of an act. The core has a fact of its own for the yes, called `<act>Agreed`. If one
of the developer's facts has this name, that's a mistake. Messages about the line say the name of the act.

**Code** is never in a draft. `"text": true` says that code gives the text of a result, and `{"custom": "<hint>"}` is a kind whose
code runs in the adapter. A condition on a fact with a custom kind isn't checked.

**Facts from another agent** aren't special. The builder gives them numbers like all others, once for each draft. If the other agent
used a different name, it doesn't matter. If this agent uses two names, it's the mistake below.

These mistakes are found while the facts get their names. The first one can't be written in JSON at all, and the second one hardly
ever:

| Mistake | Message |
|---|---|
| One fact with two names | `"how many guests" is called both guests and people. Use one name` |
| Two facts with one name | `day is used as the name of two different facts` |
| A fact called `today` | `today is already the name of the current date and time, so give your fact another name` |
| Text and other facts in `knows` | `day isn't reference text, so it can't be in knows. Put it in needs, can or always instead` |

A few mistakes stop the TypeScript library at once, with a single message that begins with `decorum:`, because the function that
makes the fact throws: a limit with more than four decimals, a country code like `US`, a `pick` with two lists or with a condition
on its list. They're recorded as `error`. In JSON, the same mistakes are in the list of problems, with another text. An
implementation that collects them in both cases is better, and that belongs in `differences.md`.

What nothing has been recorded for, because TypeScript doesn't have it: `"integer"`, `facts` and `knows` as lists with names, a
draft with the wrong JSON types, a number that no entry has, two entries with one number, and two entries with one name in the same
list, such as `needs` or `can`. In TypeScript, these lists are objects, so a name can't be there twice.

## Kinds

| `do` | `in` | `out` |
|---|---|---|
| `kind.hint` | `kind` as in JSON | What the model is told about it |
| `kind.read` | `kind`, `written`, and maybe `language` and `quotes` | For each text: `{value, text}`, `{problem}`, or `null` if it can't be read. `quotes[i]` is what the user said for `written[i]`, without punctuation. It only counts for phone numbers. |
| `kind.dayOf` | `days` | Each day the way the model sees it, like `Thu 2027-01-14` |
| `kind.locale` | `locale`, `days`, `times` | The texts of `dateIn(locale)` and `timeIn(locale)` |

The texts of dates and times come from ICU 77 in Node 24.11.1. Other versions write some of them differently: Node 25.9 differs in
118 of 893 locales. The small set has the most common languages and every fifth of the other locales, and the large one has all of
them.

Phone numbers are from the ranges that are kept free for films, in the USA, the UK and Germany. The country rules need some from
Italy and Israel too. Those are made up, and a few more come out when a number is read with the code of another country. Nobody has
checked whether one of them belongs to somebody, so never dial them.

## Text and languages

| `do` | `in` | `out` |
|---|---|---|
| `text.plain`, `text.oneLine` | `texts` | One text for each |
| `text.quoted` | `said`: what the user has said, `quotes` | For each quote, whether they've said it |
| `text.upTo` | `text`, `heard` | For each `heard`, the part of `text` that was heard |
| `text.sentences` | `pieces` of a stream | The sentences that are complete after each piece, and a last list for the end |
| `language.name` | `languages` | Their names in English |
| `language.find` | `languages` of the agent, `written` | The one that's meant, or `null` |
| `language.words` | `words` in several languages, `languages` | The text for each language |

## Models

| `do` | `in` | `out` |
|---|---|---|
| `model.readingPrompt`, `model.watchingPrompt` | The exchange, or the exchange with the `signs` | The prompt |
| `model.readingOf`, `model.sightingOf` | `answers` of a model | What each one means |
| `model.turns` | `system`, `messages`, `situation` | The messages as they're sent |
| `model.thoughts`, `model.chunks` | `pieces` of a stream. With `breaks`, it fails after them. | `out` has a list for what comes out before the second piece, before the third, and so on. The last one is for the end. A chunk is `text`, `spoken` (the note begins) or `note`. Its `input` is the note as JSON, or as text if it can't be read. `stray` means that there was more text behind it. |
| `model.note` | `config`, `note` as the model wrote it, `known`, `language` | What the core is told, with the fields of `Notes` in `core.ts`: `want`, `drop`, `facts`, `without`, `suppose`, `bye` and so on. `reads` has the results of custom kinds, by fact and by the written text. A key like `red (rojo)` only counts for the quote `rojo`. |

## Providers

`claude.call`, `openai.call` and `gemini.call` make one call: `reply`, `read` or `watch`. `answers` is what the server does, one
entry for each request:

| Field | Meaning |
|---|---|
| `after` | Milliseconds until the status and the headers arrive |
| `status`, `headers` | 200 if there's no `status` |
| `body` | Parts of the body, each with `text`, or `base64` if it isn't UTF-8 on its own. `after` is the time since the part before it. |
| `breaks` | The connection breaks after the body |
| `silent` | Nothing more arrives, but the connection stays open |
| `offline` | There's no connection |

After `stops` milliseconds, the conversation gives up. `counts` means that there's an `onUsage`. The `out` is a list of everything
that happened, each with `at`: `request`, `usage`, `chunk`, `result`, `done`, `canceled` (the answer isn't read any further), and
`error`, `failed` or `declined` at the end.

`options` are those of the adapter: `model`, `effort`, `extra` (more fields for the body), and for Claude `thinking` and
`maxTokens`. Without one, the default counts. A `request` has `method`, `url`, `headers` and the `body` as JSON. The order of its
keys is the one that was sent. `usage` has `model`, `input`, `cached`, `written` (to the cache) and `output`.

The key is the word `none`. Headers that only name the provider's library are left out. The libraries try again after an error, and
wait up to a quarter less than they say, at random. Here they always wait the full time. `timeout` is ten minutes until the headers
arrive. It doesn't apply to the body, so a stream that falls silent is only ended by `stops`.

`fallback.calls` has several `models`. Each has a list of `calls` and what they do: `after`, `chunks`, `result`, `fails`, `silent`,
and `deaf` if it goes on after it was told to stop. `asks` are the calls of the conversation: when (`at`), `what`, when it gives up
(`stops`) and after how many chunks (`takes`). `tells` means that there's an `onError`. In the `out`, `calls` and `stops` have the
number of the model that is called or told to stop, `reports` is what `onError` gets, and `ask` says which call the chunk or the
result is for. `missing: "watch"` means that the combined model has no `watch`. In `options`, `after` is how long a model may take
before the next one is asked too, and `rest` how long a model that failed isn't asked first.

## Code on another server

| `do` | `in` | `out` |
|---|---|---|
| `remote.sign` | `body`, `secret`, `now` | The signature |
| `remote.verified` | `body`, `signature`, `secrets`, `now` | Whether it's valid, and the body |
| `remote.ask` | `tool`, `values`, `call`, `about`, `secret`, and the `answer` | The request that was `sent`, when it was over, and what it means for an act and for a lookup |
| `remote.answers` | `answers` as parsed JSON, `languages` | What each one means for an act and for a lookup |
| `code.outcomes` | `results` of code that runs here, `languages` | The same |
| `remote.serve` | `config`, or the names of `tools`, or `single` for one function; `secret`, `code`, `texts`, and the `request` | `status`, `body`, `type`, what `ran`, and what was `reported` to `onError`, or to the console with `silent` |

A signature is `t=<seconds since 1970>,v1=<HMAC>`: SHA-256 of `<seconds>.<body>` with the secret, in hexadecimal. In `remote.ask`,
the `answer` of the other server has `status` (200 if there's none), `body`, `after` or `offline`, and the call gives up after
`stops`. In `remote.serve`, the `request` has `method`, `signature` and `body`. `ran` lists each `tool` with its `values` and its
`call`, and `texts` has the texts for `"text": true`, by tool and language.

What the developer's code does is written as data, as `code` and in `results`:

`{}` returns nothing. `value` returns it, and `text` adds a text, or one for each language. `choices` and `note` are a list to pick
from. `no` refuses, with a reason or with `{reason, say, stale, free}`, and an entry in `stale` is a name, or `{"fact": "tables"}`
for the fact itself. `transfer` hands the call over. `throws` is an error with this message. `after` is how long it takes.

A list of choices in the values is `{"decorum:choices": [{"value", "text"}, …]}`.

## Evals and logs

| `do` | `in` | `out` |
|---|---|---|
| `log.read` | `spec`, `log`, `claims`, `explain` | `transcript`, `delays`, the claims that are `wrong`, and `explained`: the explanation after the first `explain[i]` entries of the log |
| `claims.match` | `pairs` of an expected and an actual value | Whether they match |
| `tools.answers` | `config`, `tools`, `calls` | What each call returned and how long it `took`. `missing` has the calls without an answer. |
| `eval.play` | `who`, `spec`, `log`, `model` | The prompt for the model that plays the user, and what it says |
| `eval.judge`, `eval.verdicts` | `statement`, `lines`, `model`; or just the `answers` | The verdict |
| `eval.run` | An agent, evals as data, and everything that the models do | `calls`: when each model was asked, and for the person and the judge with which prompt. `trials`: the results. |
| `rehearse` | `config`, `code`, `options`, `steps` | What can be seen after each step, and the transcript |
| `store.version`, `store.steps` | `spec`; or `steps` with `create`, `append`, `load` and `after` | The version; or the answer to each step, `null` for nothing |
| `clock.steps` | `now`, `steps` | What happened, in order, each with the time (`now`) |

An explanation has `goals` (each `fact` with `why` it's one and what comes `next`) and `facts` (each with its `state` and `trust`,
and a `reason` if it failed). A delay has `at`, when they had finished, and how long it took until the first `sound` and until the
first `words` of an answer. A filler only counts for `sound`.

The claims are `{"done", "values", "times"}`, `{"notDone"}`, `{"fact", "is"}`, `{"says"}`, `{"order"}` and `{"ends"}`, as in the
evals of an application. In a transcript, `who` is `them`, `model`, `engine`, `code` or `app`, and `waited` is how long they waited
for a line.

In `tools.answers` and in the `tools` of an eval, each entry is for a `tool`, with these `values` if there are any: it gives an
`answer`, or it `fails`, `after` some time. `stops` is when the conversation gives up.

An eval has `name`, `person` (their turns, each a text, `{"press"}` or `{"tell"}`, or one description for the model that plays
them), `given`, `tools`, `holds` (claims), `judge` (statements) and `config` if it has its own agent. The `options` are `times`,
`atOnce` (how many conversations run at the same time), `today`, `timeZone` and `pace`. A trial has `problems`, `verdicts`,
`transcript` and `delays`.

In `eval.run`, `model`, `person` and `judge` are lists, and each call takes the next entry. All conversations of a run share them.
An entry can have `after`, `say` (the words), `note` (the note after them), `fails` (an error), `declines`, and `silent` (it never
says anything more). `reads` and `watches` are the answers of the small calls. `code` has a list for each tool, and the last entry
is repeated. The `done`, `known` and `handedOver` of a trial are what `check` gets.

The steps of `rehearse` are `says`, `agrees` and `refuses` (with these words, or with the usual ones if it's `null`), `presses`,
`hangsUp`, `tell` (a `given` fact, with its `value`) and `pass` (milliseconds). `understood` is what the model notes about it, one
entry for each call: `want`, `facts`, `without`, `shows`, `say`, or a whole `note`. After each step there's the `reply`, what's
`known`, what was `done`, the `errors`, and `asking` and `handedOver` if there's something. A step that throws only has its `error`.

In `rehearse`, the conversation has a fake clock, but `rehearse()` waits for the developer's code in real time. After each step it
waits up to half a second, lets the time of a `pass` go by on the fake clock (none for the other steps), and waits up to half a second
again. An `after` in `code` is this real time. The fake clock doesn't move while it waits, so a lookup that takes longer than its `limit`
only fails once a `pass` is longer than that.

In `clock.steps`, `set` makes a timer with a `name`, which rings `at` this time and does what's in `then`: more `set` or `cancel`.
`sleep` is a promise for so many milliseconds, and `pass` lets time go by. What comes out are `rings`, `woke` (a `sleep` is over)
and `passed`.

The logs were made at random, or by hand for cases that are rare. Their times are real times in milliseconds since 1970.

## What isn't reached

The small set runs between 96% and 100% of each file. To see whether it would also notice a mistake, single operators, numbers and
regular expressions in the frozen code were changed, 2,172 of them, one at a time. 67 changes weren't noticed. We read each of them,
and as far as we can tell they make no difference to what comes out, apart from the branches listed below. Most are a second check
for the same thing, or spaces that are cleaned up later.

A second pass went over about 1,700 other places: it took out a case or a call, changed a text, or swapped two lines. The recordings
now have cases for what it found. We read the rest and know of no input that would show them.

What isn't run, by file:

- `config.ts`, `define.ts`: `Infinity` and `NaN` as a value or a limit, since JSON has neither; the refusal of `toConfig` to write a
  custom kind, which goes away with `{"custom"}`; the helper `choices()` with a function for the text; calling a tool by its name.
- `evals.ts`: turns and `check` as functions that throw, an agent that's passed without a function, `done()` with a name that isn't an
  act. "The work on the last message was still running" can't happen: the core ends the conversation 30 seconds after the user has
  left, and the eval waits for 120.
- `claude.ts`, `openai.ts`, `gemini.ts`: the client that's made if there's none, and the key from the environment.
  `transfer.ts`: the helper that only wraps its argument.
- Branches for something that can't be: a fact that isn't in the agent (`claims.ts`, `define.ts`, `explain.ts`), a value without data
  (`claims.ts`, `evals.ts`), a language without a name (`languages.ts`).
