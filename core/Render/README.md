# The generator

`lake exe render` prints the core as TypeScript, Go, Rust, Python, Elixir, Java and C++, and writes the files into the adapters. `lake exe render go` does it for
one language. It lists the files that have changed.

```
Lean definitions  →  Extract  →  Program  →  passes of the language  →  printer  →  formatter  →  files
```

A `Program` (`Ir.lean`) is all that a printer sees. It has plain data and pure functions, every expression has a type, and it doesn't depend on
any language. What a language can't do is taken away by a pass, before the printer runs.

| | |
|---|---|
| `Ops.lean` | The types, and the basic operations with their exact meaning |
| `Ir.lean` | Declarations, expressions and patterns |
| `Extract.lean` | Turns Lean definitions into them. If a definition uses something that isn't in the subset, it's an error with its name |
| `Env.lean` | Names, and questions about types: `typeOf`, `behind`, `isEnum`, `isEndless`, … |
| `Passes.lean` | `questions`, `loops`, `hoist`, `narrow`, `split`, `rename` and `pin` |
| `Statements.lean` | `lower` turns pattern matching into `if` and `switch` |
| `Dialect.lean` | Walks over expressions and statements, and asks the language how each of them looks |
| `Language.lean` | What `lake exe render` needs to know about a language, and helpers for files, imports and JSON |
| `Lists.lean` | When a list is best written as a comprehension, for Python and Elixir |
| `Modules.lean` | What is printed |
| `TypeScript.lean`, `Go.lean`, `Rust.lean`, `Python.lean`, `Elixir.lean`, `Java.lean`, `Cpp.lean` | The languages |

## What comes out

Each Lean file becomes one file with the same name (in C++ a header and a source file), and there's one more that reads and writes JSON. The doc comments come along. They're
all in one folder of the adapter with nothing else in it, so files that are no longer needed get deleted. The first line of every file says that
it's generated, and a file without that line is never overwritten.

A second folder, next to the tests, has the functions from `Conformance/Operations.lean` and `Conformance/Texts.lean`, and two tables: every
function that a recording can call, and every type that it can read. What the functions for the tests call in the core is public, too.

The tables for letters, dates and languages are constants with long texts (`Decl.table?`). Go, Rust and Elixir get them as files in the folder
`tables`, which their compilers put into the program. The other languages get them as literals. A constant that has to be calculated
(`Ex.isWork`) is only calculated once, when it's needed. A new table has to be added to `tables` in `Conformance/Texts.lean`, so that it's
compared in every language, or else `lake exe render` stops.

## Add a module

A module is one line in `modules` in `Modules.lean`:

```lean
def modules : List Module := [engine, conversation]

def conversation : Module where
  entries := [`Decorum.Shell.start, `Decorum.Shell.drive]
  wire := [`Decorum.Shell.Setup, `Decorum.Shell.Command]
```

- `entries` are the functions that the adapter calls. They're public, and everything else is private as far as the language can do that.
- `wire` are the types that are read from JSON or written as JSON.
- `json` is only for the type that is JSON itself. It needs the constructors `null`, `bool`, `num`, `str`, `list` and `obj`, in this order.
  Its numbers are texts, and the second name is the function that turns the text from the parser into the one to keep.

Whatever these use comes along. The Lean file has to be imported by `core/Decorum.lean`. Then run `lake exe render` and `./check.sh`.

If a definition is easy to prove things about but slow, write a faster one next to it, and a theorem marked with `@[csimp]` that says that they're
the same. Lean runs the faster one, and that's also the one that gets printed, under the name of the first.

## Add an operation

Try without one first. Almost everything can be written in Lean with what's there, and then it's proved and printed for free.

1. If Lean doesn't have exactly this function, define it in `Decorum/Text/Ops.lean`. The definition is what it means.
2. Add it to `Op` in `Ops.lean`, with a doc comment that says what happens in the unusual cases, and give it a name in `Op.name`.
3. Add it to the table in `Extract.lean`, and its type to `typeOf` in `Env.lean`.
4. Write a function for it in `Conformance/Operations.lean`. `lake exe render` refuses to print an operation of the core without one. The
   cases come from the types of its arguments, and `Samples` in `Conformance/Cases.lean` has the unusual values.
5. `lake exe render` now names every language that doesn't know it. Add a line to `op` there, and a function to its prelude if it needs one.
6. `./check.sh`

## Add a language

[Adding a language](../../docs/inside/languages.md) goes through it step by step.

## Functions that call themselves

If a function only calls itself as the last thing it does, `loops` makes a loop out of it. A step can have thousands of moves, and an app may
run it on a thread with 256 KB of the stack. All other functions that call themselves are printed as they are, so in Lean their depth has to
be limited and small.

`Dialect` prints the loop with `loop`, `goOn` and `together`. The functions in `Operations.Loops` have the unusual cases: parameters that swap their
values, a function inside of the loop that uses a parameter, and a new value that's a part of the old one. One of the recorded operations is a
step with 2,000 moves. Run them as a test with 256 KB of the stack.
