# Recordings of the core

The core is written and proved in Lean, and printed as code for every language. These recordings show whether that code does
the same as Lean. Every adapter has a small program that replays them and stops at the first difference.

A replay program needs a few things that aren't proved: the basic operations of its language, and reading and writing JSON.
The recordings check those as well.

## The three checks

Every language has to pass all three. [`texts.jsonl.gz`](README.texts.md) has a page of its own.

| | What it replays | Where it comes from |
|---|---|---|
| Operations | `operations.jsonl.gz` | `lake exe operations` calls a small function for every basic operation, with unusual arguments, and reads JSON that is right or wrong in some way |
| Stored traces | `traces.jsonl.gz` | `lake exe traces 1 30 60`: a few large agents whose facts need each other in many ways, the short conversations in `core/Conformance/Scenes.lean`, and 30 agents with 60 random steps each |
| More traces | Lines on standard input | `lake exe traces <seed> <agents> <steps>` with a new seed, and `lake exe again`, which runs the conversations in `logs.jsonl.gz` through Lean |

The first two run with the tests of the adapter. In Go that's `go test -count=1 ./...`, because Go doesn't notice when a recording has
changed and takes the old result from its cache. The third is the reason why the program also reads from standard input.

`check.sh` in the folder of the adapter does the first two, and the third for every file that you give it. `core/check.sh` writes these files, and
`./check.sh` in the root calls both.

Random events alone aren't enough. They never get to some of the rules, like the one for a user who doesn't hear the agent three times in
a row. The conversations in `logs.jsonl.gz` do. They come from the tests of the TypeScript library, and have only the agents and the
events, because Lean works out the states. The script for TypeScript also does this with all conversations of its tests, if Lean is built.

```bash
cd core
lake exe traces 7 200 80 > /tmp/fresh.jsonl
gzip -dc ../conformance/logs.jsonl.gz | lake exe again > /tmp/conversations.jsonl
../adapters/go/check.sh /tmp/fresh.jsonl /tmp/conversations.jsonl
```

Or without the tests:

```bash
node ../adapters/typescript/test/replay.ts < /tmp/fresh.jsonl
(cd ../adapters/go && go run ./internal/conformance < /tmp/fresh.jsonl)
(cd ../adapters/rust && cargo test --release --test replay -- - < /tmp/fresh.jsonl)
(cd ../adapters/python && PYTHONPATH=src python3 tests/replay.py < /tmp/fresh.jsonl)
(cd ../adapters/elixir && MIX_ENV=test mix compile &&
  elixir --erl -noinput -pa _build/test/lib/decorum_ai/ebin -e DecorumAI.Conformance.Replay.main < /tmp/fresh.jsonl)
(cd ../adapters/java && java -cp target/classes:target/test-classes com.decorumhq.decorum.conformance.Replay < /tmp/fresh.jsonl)
../adapters/cpp/build/replay < /tmp/fresh.jsonl
```

At the end, the program prints `9969 steps, 0 calls and 0 readings, all the same`. If there's a difference, it prints the number
of the line, the place inside the value, both values, and exits with 1. Input without any lines is an error, too.

## The lines

Each line is a JSON object with a `kind`. **Only split the input at `\n`.** Some libraries also split at U+2028 or U+0085, and both are
in the texts.

| `kind` | Fields | What to do |
|---|---|---|
| `call` | `name`, `args`, `value` | Call the function with this name. The result has to be `value` |
| `read` | `type`, `json`, and `value` or `error` | Parse the text in `json`, read it as this type, and write it again. That has to give `value`, or fail with exactly the text in `error` |
| `broken` | `json` | Parse the text in `json`. That has to fail. What the error says is up to each language |
| `agent` | `agent`, `problems` | Start a new conversation with this agent, in the state that has all defaults. `Agent.allProblems` has to give `problems` |
| `resume` | `agent` | Go on with the same state, but with this version of the agent |
| `step` | `now`, `event`, `state`, `missing`, `pending` | Run `step` with the state from before. The new state, `missing` and `pending` have to be the same |

The names in `call` and `read` are the ones in Lean without `Decorum.`, like `Agent.problems` or `Operations.sub`. The generator writes a
table with all of them for each language, so a new function or type needs no code in the replay program.

Compare values as JSON. The order of the fields in an object doesn't matter, and `1` and `1.0` are the same number. Don't leave out
fields that have their default: the core always writes all fields.

On every `step`, also read `state` and write it again. That has to change nothing.

The `read` lines go through every structure and union. For each of them there's a value where every field with a default is left
out, so all defaults are checked, too.

## Values as JSON

| Lean | JSON |
|---|---|
| `Nat`, `Int` | A number |
| `String`, `Bool` | A text, `true` or `false` |
| `List α` | A list |
| `Option α` | `null` for `none`, or the value |
| `α × β` | A list with two items |
| A structure | An object with all fields, named like in Lean |
| An enumeration | The name of the constructor as a text |
| Any other union | An object with the name of the constructor as `kind`, next to its fields |

## Reading

Reading is strict, and it fails at the first thing that's wrong. The error starts with the path to it, which begins with the name of the
type: `Agent.facts[0].how: the field "kind" is missing`.

| Error | When |
|---|---|
| `expected a text`, `expected true or false`, `expected a list`, `expected an object` | The value is something else |
| `expected a whole number from 0 to 9007199254740991` | For `Nat`. The lowest `Int` is `-9007199254740991`. `1.0` and `1e3` are whole numbers, and `-0` is `0` |
| `expected a list with two items` | For a pair |
| `expected "assumed" or "heard" or "verified"` | For an enumeration, and for the `kind` of a union |
| `the field "name" is missing` | A field without a default isn't there |
| `there is no field "nmae"` | The object has a field that the type doesn't have. If there are several, the error names one of them |

The unknown fields come first, and then the fields in the order of the declaration. For a union, `kind` comes before both. If an object has
two fields with the same name, the last one counts.

A few more rules make sure that all languages see the same values:

- A `\ud83d` without its other half becomes U+FFFD. Texts are code points everywhere, so nothing ever depends on UTF-16 or bytes.
- Whole numbers have to be exact in every language, so they can't be larger than 2^53 - 1. JavaScript has already rounded a number like
  `9007199254740991.4` when the core sees it. The recordings don't have such numbers.
- A reader has to manage 120 lists and objects inside of each other with a stack of 256 KB. A JSON value of the core can be 100 deep, and it can
  be somewhere inside of a state. A text that starts with 100,000 brackets is an error, and may not end the process. Go, Rust, Java and C++ stop
  at 128.
- `null` only means `none`. It never stands for a field that's missing.

## Changing them

If there's a new rule that random events rarely get to, write a scene for it, and check that the replay notices when you break the rule in one
of the languages.

After a change in `core/`, `./check.sh` writes both files again if their content is different. Commit them together with the
change, and look at the difference first: if you didn't want to change what the core does, `traces.jsonl.gz` has to stay the same.

`logs.jsonl.gz` stays as it is, unless Lean can't read an old agent or event any more, or there's a new rule that none of its conversations
gets to. Then run the TypeScript tests with `DECORUM_LOGS=folder`, and store the new files. Leave out the few very large ones, which
come from tests with hundreds of random conversations.

Never edit a recording to make a replay pass.
