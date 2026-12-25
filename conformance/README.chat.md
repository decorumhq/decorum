# Recordings of the website chat

They show what the chat of the TypeScript library (commit 2627fe4) did with each request, answer of the store and tick of the
clock. An implementation in another language gets the same inputs and has to do the same.

| File | Contents |
|---|---|
| `chat.jsonl.gz` | The server: chosen cases, requests at the same moment, a few random chats, and single functions |
| `chat-client.jsonl.gz` | The browser client. It has only the lines of the pages, so it can be played back without a server. |
| `../decorum-recordings/chat-1.jsonl.gz` to `chat-4.jsonl.gz` | 800 random chats with servers and pages, and 4,000 calls of single functions. They aren't in the repository. |

```sh
node conformance/record/chat.ts ../decorum-0.1           # records all files; the same copy gives the same bytes
node conformance/record/check-chat.ts ../decorum-0.1     # plays them back and compares every step
node conformance/record/check-chat.ts ../decorum-0.1 ../decorum-recordings/chat-1.jsonl.gz
node conformance/record/check-chat.ts --spoil 300                    # changes single values and has to notice it
node conformance/record/show-chat.ts conformance/chat.jsonl.gz "two pages"   # prints the cases whose name contains the text
```

To see which decisions the recordings reach:

```sh
NODE_V8_COVERAGE=<folder> node conformance/record/check-chat.ts
node conformance/record/coverage.ts <folder> chat/ client/ client.ts store.ts journal.ts languages.ts
```

## Lines

Each line is a JSON object.

- `{"agent", "config", "spec", "version"}`: an agent that the cases use. `config` is what a developer writes, `spec` is the
  compiled form with the pace of a chat, and `version` is the text that the store keeps with each chat (see "In another language").
- `{"case", "about"}`: a case starts here, with nothing in the store.
- `{"now", "who", "in", "random", "out"}`: one step. At the time `now`, in milliseconds since 1970, `in` was reported to `who`. It
  then did everything in `out`, in this order. `s1` is the first server and `p1` the first page. After a restart, the server has
  the next number. All servers of a case share one store.
- `{"end"}`: the case is over. Until this time, nothing else happens.
- `{"function", …, "result"}`: a single function with its arguments and its result.

If a server or a page asks for something and needs the answer, the `out` has a number `c`, and the answer has the same one. Each
server and each page counts for itself. A request has a number `r`, which is also in everything that is sent back for it.

`random` has the random texts and numbers of the step, in the order in which they were used. A text has 32 hexadecimal digits, for
an id. A number is from 0 to 1, for the length of a pause.

**Time.** If something becomes due at a time, it happens before anything that's reported at that time or later. It gets its own
line, with `{"kind": "time"}` as `in`, if it does something that can be seen. A timer that does nothing visible has no line. So a
line that's missing in the recording is a mistake, and so is one that comes at another time.

## What a server gets

| `kind` | Fields |
|---|---|
| `server` | It starts. `agent`, `secrets` (the first one signs), and what the developer has set: `path`, `origins`, `limits`, `idle`. `start`, `authorize`, `handoff` and `reader` are true if there is such a function or model. `handoff: "throws"` is one that fails. Without `onError`, errors go to the console. |
| `stop` | It's gone, together with its connections |
| `request` | `r`, `method`, `url`, `headers`, and `body` as text, as `{"hex"}` if it isn't UTF-8, or `"in parts"` |
| `body` | More of the body of request `r`: a `part`, the `end`, or an `error` |
| `gone` | The client of request `r` has closed the connection |
| `tell` | The application calls `tell(id, fact, value)`. `n` is the number of the call. |
| `created`, `appended`, `loaded` | Answers of the store. `ok: false` means that the log has another length by now. `loaded` has no `stored` if there's no such chat. |
| `signed`, `verified` | The signature as base64url, and whether it was right |
| `started` | `start` has returned: a `start` object, or a `response` of its own. A `refusal` is an error that `start` has thrown to refuse the visitor. |
| `authorized` | What `authorize` has returned |
| `piece`, `ended`, `declined` | The answer of the model |
| `reading`, `sighting`, `returned` | Answers to `read`, `watch` and `run` |
| `failed` | Whatever was asked for has failed, with the message in `error` |

## What a server does

| `kind` | Fields |
|---|---|
| `respond` | A complete response to request `r`: `status`, `headers`, `body` |
| `open`, `write`, `close` | A response that stays open. `write` has the text of one or more events, byte by byte. |
| `create`, `append`, `load` | Calls of the store. `append` has the position `from` and the `count` of the entries, and they are the last ones from `entry`. |
| `start`, `authorize`, `handoff`, `error` | Calls of the functions of the developer. For `error`, `where` says what the server was doing. If it has `script`, the `message` comes from JavaScript and doesn't have to be the same. |
| `sign`, `verify` | HMAC-SHA256 of `text`. `secret` is the position in `secrets`. |
| `told` | `tell` has returned, or thrown the error in `code` and `message` |
| `crash` | The server can't start with these settings, or, with an `r`, the handler has thrown an error instead of answering |
| `console` | What was written to the console |
| `talk` | A call of the conversation: `new`, `resume`, `begin`, `said`, `press`, `heard`, `speak`, `tell` or `end`. It has the compiled agent in `spec` if the settings have changed it. |
| `entry` | An entry that the conversation has added to its log |
| `think`, `read`, `watch`, `run`, `cancel` | Calls of the model and of tools, and which one was given up. The prompts aren't here, because they belong to the recordings of conversations. |

`talk` and `entry` are inside the library. They aren't needed to compare a chat as a whole, but they show whether the chat or the
conversation is wrong.

## What a page gets and does

The recorded client is `decorum-ai/client`.

| `in` | |
|---|---|
| `page` | It starts with `options`. `kept` is what the browser has stored for this `tab` and for the whole `browser`. `has` says whether there's a `document`, a `network` state, `frames` and a `storage`. |
| `subscribe`, `leave` | A listener is added or removed. One with `throws` always fails, and one with `drops` removes that other listener when it's called. |
| `send`, `press`, `speak`, `end`, `show`, `look` | Calls of the client. `look` reports whether the tab is visible. |
| `network`, `frame`, `kept`, `stop` | The browser is online or offline, draws a frame, has another stored text because of another tab, or closes the page |
| `response`, `part`, `ended`, `failed` | What came back for `fetch` |

| `out` | |
|---|---|
| `fetch`, `cancel` | A request, and one that's given up |
| `view` | Listener `n` was called. It has the parts of the snapshot that have changed since the last `view`. |
| `draw` | It asks for a frame |
| `keep`, `forget` | It stores or removes a text. `where` is `tab` or `browser`. |
| `console` | What was written to the console |

## Single functions

`feed` turns the log of a chat into its events. Some logs here have entries that are missing, doubled or from a phone call,
because the events have to follow from any log. `issue` and `chatOf` create and check tokens with a real HMAC. `among` finds a
language by its name, and `wordsIn` the text for a language. `memoryStore` is a list of calls to the store that comes with the library.

## Comparing

Most of the order in `out` follows from the way that TypeScript is written. A test in another language needs these orders:

- everything for one request `r`. Two `write` in a row count as one with both texts.
- the calls of the store for one chat, and the `entry` lines before the `append` that stores them
- everything for one chat in `talk` and `entry`

An event is only sent after its entries are stored, and so is the 202 for a message. A tool that changes something, like `join`,
also waits, and so does `handoff`. A call of the model and a tool that only looks something up start at once. If a new entry comes
while a tool waits for the store, the tool doesn't wait for this one.

The headers of a response are in alphabetical order, and all names are in lower case. A request has its headers as they were sent,
so a value can have spaces around it. The URL is in the form that `new Request(url).url` gives. Everything runs in the time zone
UTC.

## In another language

- **The version of an agent.** It's in `create` and `loaded` as `agent`. If it isn't the one that the server has, a chat can't
  be continued and gets a 410. TypeScript takes the SHA-256 of the compiled agent, written by `JSON.stringify`, before the pace
  of a chat is added to it. So it can't be computed from the `spec` of the line, and another language will get another number.
  Its test can give the server the `version` from the line of the agent.
- **Tokens.** A token is `dct_`, then `{"c":<id>,"e":<expiry>}` as base64url without `=`, a dot, and the signature. `e` is the time
  24 hours after the request was answered, in whole seconds. Everything before the dot is signed.
- **Bytes.** The body of a response and the text of `write` have to be the same byte by byte. So names are in the order of the
  recording, there are no spaces, letters outside ASCII aren't escaped, and control characters are written like `\u001c`. The
  objects of the recording itself can be compared in any order. The only exception is the metadata, see the next section.
- **Dates.** At the start, the conversation gets the current time as a text for each language of the agent, such as `Thursday,
  December 24, 2026 at 12:00 PM`. JavaScript takes it from ICU. If a language has no ICU, take the text from the `entry` with the
  fact `today`.
- **Names of languages.** `among` also finds a language by its name in English and in the language itself, and these come from ICU too.
- **Halves of surrogate pairs.** JSON can contain one as `\ud83d`, and a body in these recordings has some. TypeScript keeps them.
  Many languages can't, so the recording has U+FFFD wherever one came out of the library. If a language replaces them when it
  reads the body, there's one difference: in `messages: fields`, the stream has the text `a\ud800b` and the key `\udfff` with
  these escapes, and the other language writes U+FFFD there.
- **Steps.** Every answer comes in its own line, also if it comes at the same time as the question. A test that waits for all
  outputs of a step before it reports the next input needs no other rule for the order.

## What only comes from JavaScript

These cases show what the library does today because of its language. Another language may decide differently, and then the
difference belongs in `differences.md`.

- `messages: how the length is counted`: a letter outside the first 65,536 counts as two.
- `messages: what counts as empty`: the spaces are the ones that `trim()` removes. U+0085, U+180E and U+001C to U+001F aren't
  among them, although Python, Java or Rust take some of them for spaces.
- `streams: where they begin`: `after` and `Last-Event-ID` can be written like any number in JavaScript, such as `0x2`, `1e0` or
  an empty text.
- `opening: bodies`: in the metadata, `1e400` becomes infinite and then `null` in the store, large whole numbers are rounded,
  and names like `10` come first in an object. Arrays can be 10,000 levels deep. In the recording, this metadata has the form that
  `JSON.stringify` gives it.
- `opening: bytes`: an incomplete letter at the end of the body is dropped.
- `tokens`: base64 is read leniently, with `=` at the end, with the usual alphabet, and with spare bits in the last letter.
  Anything after a second dot is ignored.
- `no messages allowed`: `perMinute: 0` leads to a 500, because an entry is missing where the code expects one.
- Lines with `script` in an `error`: the message is the one that JavaScript gives.

## Requests at the same moment

HTTP requests can overtake each other, and even two that arrive one after the other can be carried out in the other order: the
server checks the signature, calls `authorize` and loads the chat first, and each of these can take longer for one of them. The
cases that start with `at once` have all orders of the answers for 2 or 3 requests.

Guaranteed in every order:

- A message with a 202 is in the log exactly once, even if it's sent again with the same `key`.
- The numbers of the events have no gaps. The same number is the same event on every server and in every stream.
- Nothing else happens in the chat between the check of an action and its entries.
- If two servers write to one chat, the first one keeps it. The other one gets `ok: false` from the store, answers with
  `try_again` and closes its streams.

The recorder checks the first two in all of these cases and in the random chats. The others can be read from the cases.

What isn't guaranteed: which of two messages comes first, or whether a button still counts if a message is sent at the same
moment. The browser client therefore waits for each response before it sends the next request.

## Not in the recordings

- `listen` and `fileStore` for Node, and the React hook
- the default clock and the default `fetch`
- what a proxy between the browser and the server does
