# Recordings about texts and values

The core also decides what a user or a model has written: where a word or a sentence ends, whether a quote is in what somebody said, whether
"312 555 0100" is a phone number, how a day is written in Polish. `texts.jsonl.gz` has 9,171 calls of these functions with the answers from Lean.

Each line is a [`call`](README.steps.md#the-lines) of `Texts.answer`, the function in `core/Conformance/Texts.lean`. Its argument is a text with a JSON
list, the name of a function and what it gets, and so is the value:

```json
{"args":["[\"plain\",\"Don't!\"]"],"kind":"call","name":"Texts.answer","value":"\"don't\""}
```

So all languages also read and write the arguments with the JSON reader of the core, and a replay program needs no code for these functions.

Three of the functions only exist for the tests:

- `tables` gives a number for each table of the core. It depends on every character, because a wrong one could only matter for a single letter.
- `neighbours` calls another function with all combinations of four characters, one for each rule about words, characters or sentences. The answer
  is a number, too. If it differs, call the function itself in both languages.
- `long` reads a JSON text of 10,000,000 characters, the most that are allowed, and one that is longer.

## How they're checked

- The tests of every adapter replay the stored calls, on a stack of 256 KB.
- `core/check.sh` asks Lean for the answers again, and changes the file if one is different.
- `./check.sh` also makes 60,000 new calls. They're made of parts of the stored ones, with other characters, pieces that are missing or occur
  twice, and arguments from two calls. `SEED=7 ./check.sh` makes the same ones again.

```bash
cd core
gzip -dc ../conformance/texts.jsonl.gz | lake exe texts 7 60000 > /tmp/texts.jsonl
node ../adapters/typescript/test/replay.ts < /tmp/texts.jsonl
```

## Where they come from

`compare/texts.ts` compares about 500,000 cases with version 0.1 of the library, and every difference has to be one from
[differences.md](differences.md). The recording has all calls in `compare/more-cases.ts` and up to 200 others for each function and kind of value. Together
they get to every line of these functions that the 500,000 cases get to.

If there's a new function or a new rule, add it to `call` in `core/Conformance/Texts.lean` and cases for it to `more-cases.ts`. Then record it again. This
needs a copy of version 0.1 and a Node with ICU 78.3, such as 25.9:

```bash
(cd core && lake build)
RECORD=/tmp/texts.jsonl MOST=200 node conformance/compare/texts.ts <folder with version 0.1>
gzip -n -9 < /tmp/texts.jsonl > conformance/texts.jsonl.gz
```
