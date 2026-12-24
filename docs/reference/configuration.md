---
title: Configuration
description: All the fields you can use to define an agent in JSON, with their types and defaults, and an example for every kind of fact.
order: 72
---

An agent doesn't have to be written in TypeScript. You can also define it in JSON, which `fromConfig` reads and `toConfig` writes. This
is the reference for all fields. For a complete example, and for how to connect your functions, see
[Agents as data](../build/agents-as-data.md).

Fields that aren't listed here are rejected.

## The agent

| Field | Type | |
|---|---|---|
| `$schema` | text | `https://decorumhq.com/schema/agent.json`, so that your editor can check the file. |
| `role` | text, required | Who the agent is: "You are Robin, the AI receptionist at Elm Dental." |
| `facts` | object, required | All [facts](#facts), by name. |
| `can` | list of names | What users can ask for. |
| `always` | list of names | What the agent takes care of without being asked. |
| `knows` | object | Reference text by name. Each is a text, or a [`know`](#know) with needs. |
| `opening` | [words](#words) | The first thing the agent says. |
| `guidance` | list of texts | Advice for the model, which follows it most of the time. |
| `human` | true or false | Whether the model can [hand over to a person](../build/people-taking-over.md). |
| `languages` | list of tags | For example `["en", "es"]`. The agent starts in the first one. [Languages](../concepts/languages.md) |
| `pace` | object | `first`, `again`, `limit`, `quiet` and `watch` in milliseconds, and `nudges`, up to 10. [Pace](../concepts/time-and-silence.md#pace) |
| `fillers` | list of texts, or one list for each language | Said to break a silence. |
| `fallback` | [words](#words) | Said if the model can't be reached or has nothing to say. |
| `bare` | true or false | Leaves out the built-in advice on how to talk. |

If you leave out a field, it has the [same default](api.md#the-agent) as in TypeScript.

## Words

Anything the engine says is either one text, or one text for each language:

```json
{ "en": "Shall I book it?", "es": "¿Lo reservo?" }
```

You can insert a value by putting its name in braces: `"A table for {guests}. Shall I book it?"`

## Facts

The first field gives the kind of fact. In most cases its value is a short description, for the model and for whoever reads the file.

Some fields mean the same thing wherever you can use them:

| Field | Type | Used in |
|---|---|---|
| `needs` | list of [needs](#needs) | `ask`, `infer`, `pick`, `lookup`, `act`, `say`, `know` |
| `lasts` | milliseconds | `ask`, `infer`, `pick`, `say`, `given` |
| `secret` | true or false | `ask`, `infer`, `pick`, `lookup`, `act`, `given` |

### ask

```json
{ "ask": "which day", "as": "date", "optional": "no day" }
```

| Field | Type | |
|---|---|---|
| `as` | [kind](#kinds) | The kind of value. The default is `"text"`. |
| `optional` | `true` or [words](#words) | Lets the user leave it out. |
| `unasked` | true or false | The agent doesn't ask for it. |
| `slow` | true or false | The user needs a while to answer. |

See [Asking](../build/asking.md).

### infer

```json
{ "infer": "a few words to search the handbook for" }
```

`as` and `optional` work the same way as in `ask`. See [What the model works out](../build/asking.md#what-the-model-works-out).

### pick

```json
{ "pick": "the time they chose", "from": "tables" }
```

`from` is required. It's the name of the lookup or the given fact that has the list. See
[Lists](../build/looking-things-up.md#lists-to-choose-from). For a given fact, the value looks like this:

```json
{ "choices": [{ "value": { "id": 7 }, "text": "the table by the window" }], "note": "the terrace is closed" }
```

### lookup

```json
{ "lookup": "free tables", "needs": ["day"], "wait": "Let me check.", "limit": 5000, "tries": 3, "refresh": 60000 }
```

| Field | Type | |
|---|---|---|
| `wait` | [words](#words) | Said if the lookup takes a while. |
| `limit` | milliseconds | The timeout. |
| `tries` | whole number | How many failed attempts are allowed. |
| `refresh` | milliseconds | How long the result stays valid. |
| `suppose` | true or false | Whether the lookup can also run for a [what-if](../concepts/changes-of-mind.md#what-if). It can, unless you set this to `false`. |

The tool has the same name as the fact. See [Looking things up](../build/looking-things-up.md).

### act

```json
{
  "act": "book a table",
  "needs": ["day", "time"],
  "confirm": "A table on {day} at {time}. Shall I book it?",
  "done": "It's booked.",
  "changes": ["tables"]
}
```

| Field | Type | |
|---|---|---|
| `confirm` | [words](#words) or `false`, required | The question the user has to say yes to. |
| `button` | true or false | Only a button or a key counts as a yes. |
| `done` | [words](#words) | Said when the act is done. |
| `unsure` | [words](#words) | Said if there's no way to tell whether the act was done. |
| `changes` | list of names | What is out of date once the act is done. |
| `again` | true or false | The tool can be called again with the same `key` without doing the work twice. |
| `away` | true or false | The user leaves the conversation for this act. |

You can also use `wait`, `limit` and `tries`, as in a lookup. See [Acting](../build/acting.md).

### say

```json
{ "say": "This call is recorded.", "lasts": 86400000 }
```

The value of `say` is [words](#words). See [Exact words](../build/exact-words-and-locked-text.md#exact-words).

### know

```json
{ "know": "what a late cancellation costs", "text": "Within 24 hours: $40.", "needs": ["patient"] }
```

`text` is required. You can put a `know` under `facts` or under `knows`. See [Locked
text](../build/exact-words-and-locked-text.md#locked-text).

### given

```json
{ "given": "the customer who is signed in", "secret": true }
```

Set `chosen` to `true` if the user chooses this value in your app. See [Changes of mind](../concepts/changes-of-mind.md).

### watch

```json
{ "watch": "they smell gas" }
```

It has no other fields. See [Watching](../concepts/watching.md).

## Needs

A need is the name of a fact, an object with a condition, or a choice between several ways:

```json
[
  "day",
  { "fact": "member", "answered": true },
  { "fact": "amount", "atLeast": 1, "atMost": 500 },
  { "either": [["approval"], [{ "fact": "discount", "atMost": 10 }]], "as": "allowed" }
]
```

| Field | Type | |
|---|---|---|
| `fact` | name, required | The fact you need. |
| `answered` | `true` | Any answer is fine, even `false`. |
| `is` | any value | The fact has this value. |
| `isNot` | any value | The fact has a different value. |
| `atMost` | number | The fact is a number, and this or lower. The limit can have up to four decimals. |
| `atLeast` | number | The fact is a number, and this or higher. The limit can have up to four decimals. |
| `either` | list of lists of needs | All the needs in one of these lists have to be met. They can't contain another `either`. |
| `as` | text, required with `either` | The name your lines and your tools use for it. |

If a list names the same fact more than once, all of it counts. With `["member", { "fact": "member", "answered": true }]`, a no isn't
enough, because the name alone means that the fact can't be `false`.

See [Needs](../concepts/needs.md).

## Kinds

You can use these for `as` in an `ask` or an `infer`. [Asking](../build/asking.md#kinds) explains what each of them accepts.

| | |
|---|---|
| `"text"`, `"number"`, `"yesNo"`, `"date"`, `"time"`, `"phone"`, `"email"` | |
| `{ "date": "de-DE" }`, `{ "time": "de-DE" }` | A date or a time. It's said aloud in the format of this locale. |
| `{ "phone": "+1" }` | A phone number. If it comes without a country code, it gets this one. |
| `{ "yesNo": ["it is faulty", "it works"] }` | The words for yes and no in your lines. Each can be one text for each language. |
| `{ "oneOf": ["garden", "bar"] }` | One of these texts. |
| `{ "digits": 6 }` | A code with this many digits. |

## Next

- [Agents as data](../build/agents-as-data.md) explains tools and how to run them on another server.
- [Troubleshooting](../troubleshooting.md#agents-in-json) explains the error messages.
