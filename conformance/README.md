# Recordings

Decorum exists in several languages, and all of them have to do the same. The files in this folder say what that is: each has inputs and the
results that they have to give. If you change something in one language, its tests replay them and stop at the first difference.

Every file is packed with gzip and has one JSON object per line.

## The core

The core is written in Lean and printed for every language. Lean has made these recordings. `./check.sh` writes them again after a change in
`core/`, and replays them in every language, together with a large number of new random cases.

| File | What it's about | More about it |
|---|---|---|
| `operations.jsonl.gz` | The basic operations of each language, and reading and writing JSON | [README.steps.md](README.steps.md) |
| `traces.jsonl.gz` | Conversations, step by step, with the state after each step | [README.steps.md](README.steps.md) |
| `logs.jsonl.gz` | The agents and events of 855 conversations, for which Lean works out the states | [README.steps.md](README.steps.md) |
| `texts.jsonl.gz` | Words, sentences, quotes, JSON, dates, names of languages, phone numbers and other values | [README.texts.md](README.texts.md) |

## Everything around the core

These recordings show what version 0.1 of the TypeScript library did. Code that's written by hand in each language has to do the same, apart from
the [differences](differences.md) that we want.

| Files | What they're about | More about them |
|---|---|---|
| `conversations.jsonl.gz` | Whole conversations with models, functions, stores and a clock | [README.conversations.md](README.conversations.md) |
| `functions-*.jsonl.gz` | Agents and their problems, prompts, requests to models, signatures and evals | [README.functions.md](README.functions.md) |
| `chat.jsonl.gz`, `chat-client.jsonl.gz` | The website chat, on the server and in the browser | [README.chat.md](README.chat.md) |
| `phone.jsonl.gz` | Phone calls | [README.phone.md](README.phone.md) |

## The programs

- `compare/` compares the functions about texts and values with version 0.1, for hundreds of thousands of cases, and makes `texts.jsonl.gz`.
- `record/` has the programs that made the recordings of the library, and the ones that replay them with TypeScript.

Both need a copy of version 0.1. They look for it next to the repository, in `../decorum-0.1`, unless you name another folder:

```sh
git worktree add ../decorum-0.1 2627fe4
(cd ../decorum-0.1/typescript && npm ci)
```

Some of them also write larger recordings, which are too big for the repository, into `../decorum-recordings`.

Never edit a recording to make a test pass. If a result has to change, change the core or the library, record it again, and commit both together.
The keys and phone numbers in them are made up.
