---
title: Adding a language
description: How to print Decorum's proved core in another programming language, test it with recordings from Lean, and add the language to the checks.
order: 82
---

The core of Decorum is written in Lean. A generator prints it as TypeScript, Go, Rust, Python, Elixir, Java and C++, and the code for each
of them has to give the same results as Lean. This page shows how to add another language.

You write a printer in Lean and a few small files in the new language. For the printer you need to know functions, structures and `match` in
Lean, but no proofs, and nothing has to be proved again. At the end you have the engine, a function that takes the state of a conversation
and an event and returns the next state. Calling models, running functions, chat and phone aren't generated. Each adapter has its own code
for them, and this page doesn't cover it.

## What you write

These are the files for Go:

| | | Lines |
|---|---|---|
| [`core/Render/Go.lean`](../../core/Render/Go.lean) | The printer | 490 |
| [`internal/prelude`](../../adapters/go/internal/prelude) | The operations that Go doesn't have | 360 |
| [`internal/place`](../../adapters/go/internal/place) | Reads JSON and has the error messages | 470 |
| [`internal/conformance`](../../adapters/go/internal/conformance) | Replays the recordings from Lean | 280 |
| [`check.sh`](../../adapters/go/check.sh) | Runs all checks for Go | 14 |

To test this page, we wrote a printer for Ruby that gets through all recordings. It took 300 lines of Lean and 250 lines of Ruby. The
examples below are from it.

You need [Lean](https://lean-lang.org/install/) and the new language. The first `lake build` in `core/` takes a few minutes.

## 1. Copy a printer

Start from the one that's closest to your language:

| Your language… | Copy |
|---|---|
| has statements, but no conditional expression | `Go.lean` |
| uses `null` for a missing value | `TypeScript.lean` |
| ends a statement at the end of the line | `Python.lean` |
| has no formatter that everybody uses | `Java.lean` |
| has a `match` that returns a value | `Elixir.lean` |
| has to know who owns a value | `Rust.lean` |

Rename the `Language` at the end of the file and add it to `languages` in [`core/Main.lean`](../../core/Main.lean):

```lean
def ruby : Language where
  name := "ruby"
  names := Ruby.names
  passes := [questions, loops, hoist {}, fun _ => narrow, rename { shared := true }]
  core := "adapters/ruby/lib/decorum/core"
  tests := "adapters/ruby/test/cases"
  first := "# Generated from core/ by `lake exe render`. Don't edit it."
  print := Ruby.print
  printTests := Ruby.printTests
```

`core` and `tests` are the folders for the generated files. Don't put anything else in them, because files that are no longer generated get
deleted. `first` is the first line of each file. If your language has a formatter, set `format` to the command that reads code from standard
input. If it doesn't, use `layout`, which breaks lines that are too long.

This prints the core in your language:

```bash
cd core && lake exe render ruby
```

## 2. Names

`Names` says how types, functions, fields, variables and constructors are written. You get the parts of a name as they are in Lean, for
example `["Agent", "whatIf"]`, and `pascal`, `camel` and `snake` put them together. If your language has one namespace for types and
functions, set `together`.

`reserved` is for names that a function or a variable can't have: the keywords, and the names in your prelude. If two things end up with the
same name, `lake exe render` tells you which ones and stops.

`reserved` doesn't cover types, constructors and fields. Use `avoid` for those, for example if every object in your language already has a
method called `hash`. The classes that you write by hand need other names than the types of the core, which has a `Value`, a `State` and an
`Event`.

## 3. Passes

A pass rewrites the program before your printer sees it, so that you don't have to print what your language can't do. Go through this table
and list the ones that you need, in the same order:

| Your language… | Pass |
|---|---|
| needs a test before it can use a value that may be missing. All except Rust, Python and Elixir have this pass | `questions` |
| uses the stack for a call at the end of a function, like all except Elixir | `loops` |
| can't have statements inside of an expression | `hoist {}` |
| has no conditional expression | `hoist { conditionals := true }`, and `long := 0` in the `style` of the dialect |
| can't copy a structure and change some fields in one expression | `hoist { updates := true }`, and `copy` in the dialect |
| only allows one expression in a function that's an argument | `hoist { functions := true }`, and `define` in the dialect |
| uses `null` for missing values | `fun _ => narrow` |
| reserves room on the stack for the variables of all branches, like C++ | `split 60` |
| doesn't need a different name for each variable of a function. Without this pass, you get names like `fact3` | `rename {}` |
| shares variables between all branches of a function, like Python and Ruby | `rename { shared := true }` |
| lets a new variable hide an old one with the same name, like Rust | `rename { hides := true }` |
| can't use a variable inside of a function if it changes later, like Java | `pin` |

[`Passes.lean`](../../core/Render/Passes.lean) explains what each of them does.

## 4. The dialect

[`Dialect`](../../core/Render/Dialect.lean) has a field for each thing that can be in the code, such as a list, a record, an `if` or a
`switch`. Each of them is a function that gets its parts already printed. Lean tells you which ones are still missing. This is a part of the
one for Ruby:

```lean
def dialect : Dialect where
  unit := "nil"
  none_ := fun _ => return "nil"
  list := fun _ es => return delimited "[" "]" soft (es.map (·.text))
  record := fun n fs => return new (← typeName n) fs
  field := fun a f => return method a (names.field f)
  let_ := fun n _ _ v => return f!"{n} = {whole v}"
  ret := fun v => f!"return {whole v}"
```

`new` and `method` are two short functions in the same file, which print `Fact.new(name: x)` and `f.name`.

The parts are of the type `Code`. That's a text and a number for how tightly it binds: 20 for a name or a call, 12 for `+`, 5 for `&&`, 2
for `c ? a : b`. `a.at 12` is the text of `a`, in parentheses if it binds less tightly than 12. Always use `at` for an operand, because no
compiler tells you when parentheses are missing.

**Operations.** `op` prints operations like `add`, `strSplit` and `listLength`. `commonOp` knows the ones that look the same in most
languages. End with `fail` for everything else, so you get an error with the name of the operation.

**Special syntax.** `own` sees every expression first, and returns `none` for the ones that need nothing special.
You'll want it for functions on lists. Here's a function in Lean, and what comes out for Ruby:

```lean
def Fact.reworded (f : Fact) (w : Wording) : Fact :=
  { f with how := f.how.reworded w, optional := f.optional.map fun text => w.blank.getD text }
```

```ruby
def fact_reworded(f, w)
  return f.with(how: how_reworded(f.how, w), optional: f.optional&.then { |text| w.blank || text })
end
```

`own` prints the `&.then { … }` here. Without it, the function would be an argument like any other.

## 5. Declarations and files

`print` returns the files, each as a path and its text. `coreFiles` lists what goes into them, one for each Lean file. The files come in an
order in which each only uses the ones before it, and so do the declarations in a file. A declaration is one of these:

| | |
|---|---|
| `alias`, `enum`, `record`, `union` | A type. A union has several constructors with fields, and an enumeration has only the names |
| `const` | A value. Print it with `dialect.ex` if it's one expression |
| `func` | A function. `dialect.body` prints what's in it, as a list of statements |

Print each declaration inside of `within d.name`, so that an error says where it was. The body of a function goes inside of `withVars params`,
so that the types of its parameters are known. `docText` gives you a comment with the names as they are in your language.

If a file has to import the names that it uses, `Decl.refs` and `Decl.types` have them. `Program.exported` has the functions that can't be
private.

Two kinds of constants need something special:

- `Decl.table?` finds the tables for letters, dates and languages. They're long texts, about 210 KB together. `tables` writes them as files that
  your language can put into the compiled program, like `//go:embed` in Go. If it can't do that, print them as literals.
- `Ex.isWork` tells you that a constant is calculated from such a table. That should happen only once, and only when it's needed.

Values are never changed after they've been made, and the core compares them by what's in them. So `==` on two records, lists or options has
to look at their content. The type in `Op.eq` tells you what's being compared.

## 6. The prelude

The prelude has the operations that your language doesn't have, or has with a different meaning. The comments in
[`Ops.lean`](../../core/Render/Ops.lean) say exactly what each of them does. Look at the unusual cases:

- Dividing by 0 gives 0, and `a - b` is never below 0.
- `strLower` only changes the letters from A to Z.
- `strTrim` only removes spaces, tabs, line feeds and carriage returns.
- `strSplit` keeps empty parts, also at the end.
- A text is a sequence of Unicode code points, even if your language has UTF-16 or bytes inside.
- `strSorted` sorts by the numbers of the code points. In UTF-16, an emoji would come before U+FFFF.
- `strTake`, `strDrop`, `strPieces`, `strTokens` and `strQuote` get texts with a million characters. They have to be done after going through
  the text once, and `strByte` can't go through it at all. A few of the recorded operations are that long, so you notice if one is slow.

## 7. JSON

The core gets its events and its agent as JSON, and its state is stored as JSON. `wiredIn` has the types that need a function that reads
them and one that writes them. [The rules](../../conformance/README.steps.md#values-as-json) are the same for all languages, down to the
error messages:

```
Agent.facts[0].how: the field "kind" is missing
```

Write the part that's always the same by hand: it knows the path to the current value, checks its type, and has the texts of the errors. The
generated part is then only a list of fields.

If a field is missing, use the default that your language fills in for a new value. Don't print the default a second time in the reader,
because the recordings would then only check that one.

Check what your JSON parser does with `"\ud83d"`, which is half of an emoji. It has to become U+FFFD, and many parsers fail or keep it as it
is.

The type `Json` of the core stands for any JSON value. `isJson` finds it, and the other printers have a function `json` for it. It keeps its
numbers as texts, so give what your parser returns to `Json.number`. The fields of an object keep their order.

Your parser has to refuse everything that isn't JSON, and some libraries are generous. It also has to survive a text with 100,000 open brackets
on a small stack. The recordings have about 80 such texts.

## 8. Replay the recordings

Lean has written down what it does, and your code has to do the same. Write a program that reads the recordings from standard input and
compares the results. There are [six kinds of lines](../../conformance/README.steps.md#the-lines), and the program for Ruby has 80 lines.

`printTests` prints two tables for it, with every function that a line can call and every type that a line can read. `callable` and
`readable` list them. Some of the functions are constants, which have no arguments.

Start with the operations. If one of them is wrong, you see which one, while a trace only tells you that a state is different:

```bash
gzip -dc conformance/operations.jsonl.gz | ruby adapters/ruby/test/replay.rb
gzip -dc conformance/texts.jsonl.gz | ruby adapters/ruby/test/replay.rb
gzip -dc conformance/traces.jsonl.gz | ruby adapters/ruby/test/replay.rb
```

When all of them pass, there are two more things to test:

- **Change something.** Make a mistake in your prelude and check that the replay finds it. Change a value in a recording, too.
- **A small stack.** One of the operations is a step with 2,000 moves. Run the recordings on a thread with a stack of 256 KB, because some
  apps don't give their threads more. The generator only makes loops of functions that call themselves [as the last thing they
  do](../../core/Render/README.md#functions-that-call-themselves).

## 9. Add it to the checks

Write a `check.sh` in the folder of your adapter:

```bash
#!/usr/bin/env bash
# Replays the stored recordings, and the ones in the files that are given.
set -euo pipefail
cd "$(dirname "$0")"
source ../needs.sh
needs "Ruby" ruby --version
for lines in ../../conformance/{operations,texts,traces}.jsonl.gz; do gzip -dc "$lines" | ruby test/replay.rb; done
for lines in "$@"; do ruby test/replay.rb < "$lines"; done
```

`needs` skips the language if a tool isn't installed. In CI, that's an error. `./check.sh` in the root finds the script by itself, and
`./check.sh ruby` checks only Lean and Ruby. It also makes new random traces and texts, and runs a few hundred conversations that get further
than random ones.

Then add a job to [`.github/workflows/ci.yml`](../../.github/workflows/ci.yml), and a line to [`CONTRIBUTING.md`](../../CONTRIBUTING.md)
with the tools that you need. The job downloads the recordings from the job for Lean, so it doesn't have to install Lean.

## Problems we had with other languages

- **Types that contain themselves.** `isEndless` says where a pointer is needed.
- **The type of a literal.** In `x := 0` or `x := Ask{}`, Go takes `int` and the struct instead of `int64` and the interface. Such a
  variable needs its type.
- **Numbers as objects.** In Java, two equal numbers can be different objects, so `==` isn't enough. And in `c ? x : 1`, Java takes the
  number out of `x` and fails if `x` is `null`.
- **`false` and `null`.** In Ruby and Python, `a || b` or `a or b` also gives `b` if `a` is `false`. That's wrong for an option with a truth
  value in it.
- **The stack in C++.** A function reserves room for the copies in all of its branches, and compilers put functions that are only called
  once into the one that calls them. The conversation logic needed 209 KB until the large functions were marked with `DECORUM_APART`, and
  153 KB since.
- **Names.** A variable can have the name of a type, a function or a keyword. The recorded operations have such names on purpose.
- **Reading lines.** Many functions that read lines also split at U+2028.
- **Line breaks.** `infix_` can break a line after an operator, and Python only allows that inside of parentheses. The printer for Python
  prints very long lines and leaves the layout to the formatter.
- **Parentheses.** `x != nil and (a or b)` lost its parentheses in Elixir. The stored recordings didn't notice it, only the new traces did.
- **Code that's never reached.** The compilers of Elixir and Rust warn about a branch that can't be reached, and Lean doesn't. If you see
  such a warning, the definition in Lean can be shorter.
- **Long texts.** `rustfmt` leaves a statement alone if a text in it doesn't fit on a line.
