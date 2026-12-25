# Contributing to Decorum

Thanks for your interest in Decorum. We're happy about bug reports with a log, examples from a new field, corrections to the
docs, and code.

## Before you write code

If your change is more than a small fix, please open an issue first and describe what you want to be able to do. We try to
keep the library small, with one way to do each thing, so we don't accept every new kind of fact or option. It's better to find
that out before you've done the work.

We won't merge changes that go against these three decisions:

- **No phrase lists.** Decorum never looks for words or patterns to find out what a user meant, in any language. A model reads
  the message, and if it's unclear, the engine takes the cautious option.
- **Decisions are made in the core and proven there.** The code in `core/` decides whether something may happen. It's
  written in Lean. If your change breaks a theorem, either the change is wrong or the guarantee has to change, and then you also
  have to update [`docs/guarantees.md`](docs/guarantees.md).
- **No runtime dependencies.** Installing the package doesn't install anything else.

## Setup

You need Node 24 or later. To work on the core, you also need [Lean](https://lean-lang.org/install/). `elan` picks the right
version for you.

```bash
git clone https://github.com/decorumhq/decorum && cd decorum/adapters/typescript && npm ci
```

```bash
npm test
```

Every language has a script that checks its layout and runs its tests, such as `adapters/go/check.sh`. It doesn't need Lean.

If you've changed something in `core/`, or want to open a pull request, run this from the root of the repository:

```bash
./check.sh
```

It checks the proofs and generates the core for every language (`core/check.sh`), and then runs all of those scripts. They also compare each language with Lean on
new random conversations and on stored ones. The first build of the core takes a few minutes. `./check.sh go` only does it for Go.

If you don't have the tools for a language, you get a message and the rest is checked. CI checks all of them.

| | What you need |
|---|---|
| TypeScript | Node 24 or later |
| Go | Go 1.26 or later |
| Rust | Rust 1.85 or later, with `rustfmt` and `clippy` |
| Python | Python 3.11 or later, and `ruff` and `mypy` in the versions that `adapters/python/pyproject.toml` names |
| Elixir | Elixir 1.20, or 1.18 and later with `LINT=no` |
| Java | Java 21 or later, and Maven |
| C++ | CMake 3.21 or later, and a compiler for C++20 |

The layout of the generated code depends on the version of the formatter. If `./check.sh` changes the layout of files that you haven't
touched, compare your versions with the ones in [`.github/workflows/ci.yml`](.github/workflows/ci.yml).

## Project structure

| | |
|---|---|
| `core/Decorum/` | The engine: the definition of an agent, the state, and `step`, which computes the next state |
| `core/Decorum/Proofs/` | The theorems. [`core/Proofs.lean`](core/Proofs.lean) lists the ones we guarantee |
| `core/Render/` | Generates the core in other languages. [`core/Render/README.md`](core/Render/README.md) explains how |
| `core/Conformance/` | Writes the recordings that every language replays |
| `conformance/` | Those recordings. [`conformance/README.md`](conformance/README.md) describes them |
| `adapters/*/…/core/` | The generated files. Never edit them by hand |
| `adapters/typescript/src/` | Everything around the core: configuration, conversation, models, voice, evals |
| `adapters/typescript/examples/` | Example agents, each with evals and recorded conversations |
| `adapters/go/`, `adapters/rust/`, `adapters/python/`, `adapters/elixir/`, `adapters/java/`, `adapters/cpp/` | So far only the generated core, and the program that compares it with Lean |
| `docs/` | The documentation, which is also published at decorumhq.com/docs |

## Style

- Read a file or two before you add to it, and write new code the way the existing code is written.
- Use comments to explain why something is done, in plain English. Leave out comments that only repeat the code.
- Where possible, test through the public API: with a scripted model, a user who says something, and a check of the result. See
  [`adapters/typescript/test/stage.ts`](adapters/typescript/test/stage.ts).
- The code in the docs is type-checked. Run `npm run docs` in `adapters/typescript/` to do this.
- Tests never call a model. Evals do, and they cost money, so we run them by hand.

## Pull requests

Please only change one thing per pull request. Describe what's different for people who use Decorum, and if anything is, add a
line at the top of [`CHANGELOG.md`](CHANGELOG.md). If you've changed how an agent behaves, include a conversation from before and
after the change.

You can use an AI assistant. You're still the author, so read the code before you submit it, and be ready to explain it.

By contributing, you agree to publish your work under the [MIT license](LICENSE) and to follow our
[code of conduct](CODE_OF_CONDUCT.md).
