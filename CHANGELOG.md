# Changelog

Notable changes to Decorum. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions
follow [Semantic Versioning](https://semver.org/). Until 1.0, minor versions can contain breaking changes. We list those first and
explain how to upgrade.

If a [guarantee](docs/guarantees.md) gets weaker or stronger, you'll find it under **Guarantees**.

## [Unreleased]

This will be the first version.

### Added

- **Agents made of facts:** `ask`, `pick`, `infer`, `lookup`, `act`, `say`, `know`, `given` and `watch`. Each fact lists what it `needs`,
  and the engine works out what to ask, look up, say and do, in whatever order the conversation goes.
- **Optional facts:** users can leave them out (`optional`). You can also have facts that are never asked for (`unasked`) and questions
  that take a while to answer (`slow`). A fact only counts as left out if the user said so, and the model has to quote the words.
- **Fallback replies:** if the model returns an empty reply, it's called once more, and then the agent says the `fallback` line. If the
  user says yes but the act can't be done, the agent tells them.
- **The last message still counts:** if the user says "Yes. Bye!" and hangs up, the yes is still read and the act is done. The same goes for
  anything else in their last message. The agent doesn't say anything after that. The conversation ends as soon as there's nothing left to
  do, and after 30 seconds at the latest.
- **The user ends the conversation:** the model has to quote the words with which the user said goodbye. If it says goodbye by itself, the
  agent stays on the line.
- **Validated values:** numbers, digits, dates, times, email addresses, phone numbers of any country (`phoneIn`), yes or no, and custom
  kinds. Digits that the user didn't say are rejected.
- **Offers:** if an act has no `confirm` line and the model suggests it without being asked, it can only offer it. The act runs once the
  user accepts.
- **Rejected values are asked for again:** with `no(reason, { stale: [number] })`, your function can reject a value that the user gave. The
  value isn't taken from the old message again. If the user repeats it, your function gets it one more time.
- **Confirmations with exact wording**, by voice or by button. A yes is valid for one act, with the values that were in the question.
- **Watch facts:** a small model checks every message for something like a gas smell. The agent waits up to 3 seconds for it before it
  replies. If the check fails, it's repeated until it works.
- **Multiple languages:** you can write each of the engine's lines, and the text for a value, once per language. Both change when the user
  switches. A line that's triggered by a watch fact is said in the language of the message that triggered it.
- **Chat and voice** on the same engine, with interruptions, fillers, and replies that are prepared before the user has finished.
- **Models:** Claude, Gemini, every API that's compatible with OpenAI, and `fallback` to combine them.
- **Agents as JSON** (`toConfig`, `fromConfig`), and tools on another server over signed HTTP (`remote`, `serve`).
- **Logs** that you can use to replay and explain a conversation, or to resume it on another server.
- **Crash recovery** (`Journal`, `Store`, `ready`): every log entry is stored before anything that follows from it is said or done, so
  another server can continue after a crash.
- **Website chat:** `decorum-ai/chat` serves an agent over HTTP, and `decorum-ai/client` and `decorum-ai/react` show it on a page. The page
  notices right away when the computer goes offline or comes back. With `actionsFor`, you can handle the same requests in your own server.
- **Phone calls** through Twilio ConversationRelay (`decorum-ai/twilio`), with transfers, key presses and voicemail.
- **Command line:** `init` creates a project, including the server that Decorum Cloud calls. `dev` opens a page where you can talk to the
  agent and see what the engine is doing, and `chat` runs it in the terminal. `check` finds mistakes, `evals` runs your evals, and `deploy`
  sends the agent to Decorum Cloud.
- **The engine on its own** (`decorum-ai/core`), for tools that go through a log step by step.
- **Tests without a model** (`rehearse` in `decorum-ai/test`), and evals with one.
- **Evals as data:** `tools` has the answers of your code and `holds` has the checks, so you don't need any functions. `deploy` sends these
  evals to the cloud as tests, and a new version only goes live if they pass.

### Guarantees

- Twenty-five theorems, proven in Lean for every agent that passes the check at startup and for every sequence of events. The
  [guarantees](docs/guarantees.md) page explains what they cover and what they don't.

[Unreleased]: https://github.com/decorumhq/decorum/commits/main
