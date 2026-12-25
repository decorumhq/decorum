---
title: Chat
description: Add a chat with your agent to your website. Covers the server, the browser client, React, sign-in, storing chats, limits and the protocol.
order: 28
---

To add a chat to your website, you run the agent on your own server and design the page yourself. `decorum-ai/chat` is
the server side, `decorum-ai/client` connects the page to it, and there's a hook for React. [Example
21](../../adapters/typescript/examples/21-web-chat) is a complete page that you can try.

## The server

`chat` turns an agent into a function from a web `Request` to a `Response`:

```ts
import { act, agent, ask, given, lookup } from "decorum-ai";
import { chat } from "decorum-ai/chat";
import { claude } from "decorum-ai/claude";
import { fileStore, listen } from "decorum-ai/node";

const customer = given<{ id: string; name: string }>("the customer who is signed in", { secret: true });
const orders = lookup("their open orders", { needs: { customer }, do: ({ customer }) => shop.ordersOf(customer.id) });
const message = ask("the message");
const leave = act("leave a message for the team", {
  needs: { customer, message },
  confirm: "Your message is: {message} Shall I pass it on?",
  do: ({ customer, message }, { key }) => shop.save(key, customer.id, message),
  done: "I've passed it on.",
});

export const helper = agent({
  role: "You are Robin, the AI assistant of a tea shop.",
  opening: "Hi, I'm Robin, the shop's AI assistant. How can I help?",
  can: { orders, leave },
});

const secret = process.env["CHAT_SECRET"]!; // 32 random bytes in hex: `openssl rand -hex 32`

export const simple = chat(helper, { model: claude(), secret });
```

It handles everything under `/chat`, or under another `path` if you set one. On Node, serve it with `listen`:

```ts
await listen(simple, 3000);
```

If you use a framework whose route handlers take a `Request` and return a `Response`, you don't need `listen`. Register
the same function for `GET`, `POST` and `OPTIONS`, on `/chat` and everything below it.

**The server has to be a process that keeps running.** The agent keeps working on its answer after the request with the
user's message has ended, and the answer reaches the page through another request that stays open. This doesn't work on
platforms that stop your code between requests, or that send each request to a different instance.

## The page

`decorum-ai/client` runs in the browser. It has no dependencies, and it doesn't draw anything itself.

```ts
import { connect, type Snapshot } from "decorum-ai/client";

declare function draw(now: Snapshot): void; // This is your part.

const talk = connect({ url: "/chat", remember: "tab" });
export const stop = talk.subscribe(() => draw(talk.snapshot()));

talk.send("Where is my order?");
```

The client connects when you subscribe, and stays connected until you call `stop` or the conversation is over. If the
connection drops, it reconnects by itself, and nothing is lost or shown twice. Anything that couldn't be sent before you
called `stop` is kept and goes out when you subscribe again.

With `remember`, the browser stores the chat, so it's still there after the page is reloaded. Use `tab` to keep it for
one tab and `browser` to share it between all of them.

The snapshot has everything you need to draw the chat:

| | |
|---|---|
| `messages` | Everything that was said, as `{ key, from, text, state }`. `from` is `agent` or `you`. What the user sends is there at once, and `state` tells you whether it has arrived. |
| `asking` | The question that's waiting for a yes, or null. Show two buttons that call `press(true)` and `press(false)`. If `asking.button` is set, a yes in words doesn't count. |
| `choices` | What the user can pick right now. Show a button for each one that sends its text. |
| `busy` | The agent is preparing an answer, and there's nothing to show of it yet. |
| `status` | `connecting`, `open`, `offline`, `ended` or `failed`. While it's `offline`, the client keeps trying. |
| `ending` | How the conversation ended: `done`, `gone`, `limit`, `quiet`, or `person` if a person takes over. |
| `problem` | Why it failed, for your code. |
| `language` | The language of the conversation, if the agent speaks several. |

The user can `send(text)`, `press(yes)`, `speak(language)` and `end()`. After `end()`, nothing new appears on the page,
but [the user's last message still counts](running-it.md#when-the-user-leaves).

The engine has to know what the user has really seen. A yes in words only counts if the question was on their screen,
and a notice only counts if it was shown. The client reports each message once it has been drawn on a visible page, but
there are a few things you need to do yourself:

- Keep the end of the chat in view while it grows, unless the user has scrolled up.
- If the chat can be collapsed, call `show(false)` when that happens and `show(true)` when it's open again.
- If users are likely to type while the agent is still writing, save `talk.seen` when they start and pass it on with
  `talk.send(text, seen)`. That way, a "yes" isn't taken as the answer to a question that appeared in the meantime.

## React

```tsx
import { useState } from "react";
import { useConversation } from "decorum-ai/react";

export function Chat() {
  const { messages, asking, choices, busy, status, send, press } = useConversation({ url: "/chat", remember: "tab" });
  const [draft, setDraft] = useState("");
  return (
    <section>
      <div role="log">
        {messages.map((m) => <p key={m.key} className={`${m.from} ${m.state}`}>{m.yes === undefined ? m.text : m.yes ? "Yes" : "No"}</p>)}
      </div>
      {busy && <p>Robin is writing</p>}
      {status === "offline" && <p>You're offline. Your messages will be sent when you're back online.</p>}
      {choices.map((choice) => <button key={choice} onClick={() => send(choice)}>{choice}</button>)}
      {asking && <><button onClick={() => press(true)}>Yes</button><button onClick={() => press(false)}>No</button></>}
      <form onSubmit={(event) => { event.preventDefault(); send(draft); setDraft(""); }}>
        <input value={draft} onChange={(event) => setDraft(event.target.value)} aria-label="Your message" />
      </form>
    </section>
  );
}
```

The conversation lasts as long as the component is mounted. The options are only read when it mounts, so give it another
`key` to start a new conversation. You can render it on the server, where it doesn't connect. The hook also returns
`client`, which you need for `client.seen`.

## Identifying the user

Anyone who can open your page can open a chat. If the agent needs to know who the user is, your server has to find that
out the way it does for every other request. `start` is called for each new chat and returns what it begins with:

```ts
declare const shop: {
  userOf(request: Request): Promise<{ id: string; name: string } | undefined>; // Reads your session cookie.
  ordersOf(id: string): Promise<string>;
  save(key: string, id: string, message: string): Promise<void>;
};

const handler = chat(helper, {
  model: claude(),
  secret,
  start: async (request, { metadata }) => {
    const user = await shop.userOf(request);
    if (user === undefined) return Response.json({ error: { code: "sign_in", message: "Please sign in." } }, { status: 401 });
    return { given: { customer: user }, metadata: { user: user.id, page: metadata } };
  },
  authorize: async (request, { metadata }) => (await shop.userOf(request))?.id === (metadata as { user: string }).user,
});
```

- The second argument of `start` is what the page has sent with
  `connect({ url, start: { given, language, metadata } })`. **Anyone can send anything here**, so only use values that
  any user is allowed to choose. Without a `start`, a page can't supply `given` values at all.
- `given` and `today` are for the agent, and `language` is the one it starts in. Return a `timeZone` too if "today" or
  "tonight" matter. Most servers run on UTC, where it can already be tomorrow while your customers are having dinner.
- `metadata` is for you. It's stored with the chat, and the agent doesn't see it.
- Each new chat gets a token, which the client sends with every request. It only works for this chat and expires after
  24 hours. For many chats that's enough. If you need more, `authorize` is called for every request after the token has
  been checked. In the example, it makes a token useless to anyone who isn't signed in as the same customer.
- If something changes during the chat, pass on the new value with `handler.tell`:

```ts
export const signedOut = (chatId: string) => handler.tell(chatId, "customer", undefined);
```

To change the secret, pass both: `secret: [next, previous]`. New tokens are signed with the first one, and both are
accepted. You can remove the old secret after a day.

## Storing chats

Without a `store`, chats are only kept in the server's memory and are gone when it stops. `fileStore` writes each chat
to its own file:

```ts
export const kept = chat(helper, { model: claude(), secret, store: fileStore("./chats") });
```

What's stored is the log, which has every event the engine was given, in order. Everything else can be worked out from
that. A chat can continue after a restart as if nothing had happened, and a page that reconnects gets the same events
with the same numbers. Events are stored before they're shown to a page, and an act doesn't start until the log up to
that point has been stored. If the server stops in the middle of an act, the engine looks at the act's
[`again`](acting.md#when-it-fails) option.

**The log contains everything that was said, and the values of secret facts.** Protect the store like your customer
database. Old chats aren't deleted for you.

When nobody has been connected to a chat for five minutes, it's removed from memory, and it's loaded again when the user
comes back. You can change that time with `idle`, in milliseconds.

If you change the agent's configuration, chats that began with the old one can't continue, and the client gets the error
`changed`. Otherwise, something the user has said yes to could turn into something else.

To use a database, implement `Store`, which has three methods. This is a complete one for PostgreSQL, with these tables:

```sql
create table chats (id text primary key, about json not null);
create table entries (chat text references chats, n int, entry json not null, primary key (chat, n));
```

```ts
import type { Store } from "decorum-ai/chat";

declare const db: { query(sql: string, values: unknown[]): Promise<{ rows: any[] }> }; // Such as a `Pool` of `pg`.

export const database: Store = {
  async create(id, about) {
    await db.query("insert into chats values ($1, $2)", [id, JSON.stringify(about)]);
  },
  async append(id, entries, from) {
    try {
      await db.query(
        "insert into entries select $1, $2::int + place, entry from json_array_elements($3::json) with ordinality as e(entry, place)",
        [id, from, JSON.stringify(entries)],
      );
      return true;
    } catch (error) {
      if ((error as { code?: string }).code === "23505") return false; // Another server has written an entry with this number.
      throw error;
    }
  },
  async load(id) {
    const [chat] = (await db.query("select about from chats where id = $1", [id])).rows;
    if (chat === undefined) return undefined;
    const { rows } = await db.query("select entry from entries where chat = $1 order by n", [id]);
    return { about: chat.about, log: rows.map((row) => row.entry) };
  },
};
```

`append` has to write all of the entries or none of them. It may only return `true` when the entries would survive a
crash. If it returns `false` or throws, the server drops the chat from memory and continues from what's stored.

## Limits and allowed origins

```ts
export const careful = chat(helper, {
  model: claude(),
  secret,
  limits: { message: 1000, perMinute: 10 },
  origins: ["https://www.example.com"],
});
```

| Option | What it limits | Default |
|---|---|---|
| `limits.message` | characters in a message | 4000 |
| `limits.perMinute` | messages per minute, for each chat | 20 |
| `limits.body` | bytes in the body of a request | 32 768 |

Every message costs you at least one call to the model. These limits are per chat, and anyone can open many chats, so
you should also limit how many chats one address can open. Do that in front of the server or in `start`. With `listen`,
`addressOf(request)` returns the address a request came from. If you're behind a proxy, use
`listen(handler, port, { proxy: true })`, which trusts the last address in `X-Forwarded-For`.

Browsers can use the chat from pages on the same host and from the `origins` you list. To allow every site, use `"*"`.
This setting only keeps out other websites, because a program that isn't a browser can claim any origin.

## More than one server

Give all servers the same agent, the same `secret` and the same `store`. Any of them can then continue any chat. The
rest is up to your load balancer:

- **Send all requests of a chat to the same server.** The stream is open on one server, which only finds out about a
  message if the message arrives there too. The chat's id is the part of the path after `/chat`, and most load balancers
  can route by that. The request that opens a chat has no id yet, so it can go anywhere.
- When a server goes away, send its chats to another one. The clients reconnect by themselves, and the chats are loaded
  from the store.

When you add a server, some chats move to it while their streams are still open on the old one. The next message or
button press then doesn't show up in the stream. The client notices this within 15 seconds and reconnects. You can call
`handler.tell` on any server.

If two servers have the same chat for a moment, the store decides, because `append` refuses entries that don't continue
from the end of the log. The server that was refused drops the chat, tells the client to try again, and doesn't start
any acts.

## The protocol

This section has everything you need to write your own client. The server sends [server-sent
events](https://html.spec.whatwg.org/multipage/server-sent-events.html), and the client sends what the user does as
`POST` requests with JSON.

| Request | Body | Response |
|---|---|---|
| `POST /chat` | `{ given?, language?, metadata? }` | 201 with `{ id, token }` |
| `GET /chat/{id}/stream` | | the events, for as long as the chat lasts |
| `POST /chat/{id}/messages` | `{ text, key, seen? }` | 202 |
| `POST /chat/{id}/press` | `{ id, yes }` | 202 |
| `POST /chat/{id}/heard` | `{ id }` | 202 |
| `POST /chat/{id}/language` | `{ language }` | 202 |
| `POST /chat/{id}/end` | | 202 |

All requests except the first need the header `Authorization: Bearer {token}`. The browser's `EventSource` can't send
headers, so read the stream with `fetch`.

A 202 means that the request has been stored. The result arrives as events. If you don't get a response, send the same
request again. Nothing is counted twice. For messages, this works through the `key`, so create a new one for every
message, with at most 100 characters. The `you` event includes it.

An utterance is something the agent says, and its `id` is the number from the `say` event. `heard` means that this
utterance and all earlier ones are on the user's screen. `seen` is the last utterance the user had seen when they
started writing.

### Events

Every event is a JSON object with a number `n`, which is also its `id:` in the stream. The numbers start at one and have
no gaps. To continue after a disconnect, send the last number you have in the `Last-Event-ID` header or as `?after=`,
and you'll get everything after it.

Lines that begin with a colon only show that the connection is alive. The server sends one at the start and then one
every 15 seconds. If you haven't had one for much longer than that, reconnect. Also reconnect if one of the later ones
arrives and there's still no `you` event for a message that was answered with 202, because your stream is then on a
server that no longer has the chat.

| `type` | Fields | |
|---|---|---|
| `say` | `id`, `text` | The next words of utterance `id`. Add them to what you already have. |
| `close` | `id` | Utterance `id` is complete. Report it as `heard` when the user can see it. |
| `you` | `id`, `text`, `key` | What the user wrote, at its place in the conversation. |
| `press` | `id`, `yes` | The button the user pressed for the question in utterance `id`. |
| `ask` | `id`, `button` | Utterance `id` is waiting for a yes, so show two buttons. If `button` is true, words don't count. If `id` is 0, remove the buttons. |
| `choices` | `fact`, `choices` | The texts the user can pick from now. To pick one, send its text as a message. An empty list means that there's nothing to pick anymore. |
| `busy` | `busy` | Whether the agent is preparing an answer. |
| `language` | `language` | The language of the conversation. You only get this if the agent speaks several. |
| `person` | `reason` | A person takes over. This is the last event. |
| `end` | `reason` | The conversation is over. This is the last event. `done`: the agent said goodbye. `gone`: the user ended it, and their last message may still be worked on. `limit`: it reached its maximum length. `quiet`: the user said nothing for too long. |

Two utterances can be open at the same time. For example, "One moment." can come between two sentences of a reply, so
always go by the `id`. The server closes the stream after the last event. If it closes earlier, reconnect.

A conversation begins like this:

```text
: 

id: 1
data: {"n":1,"type":"say","id":1,"text":"Hi, I'm Robin, the shop's AI assistant. How can I help?"}

id: 2
data: {"n":2,"type":"close","id":1}

id: 3
data: {"n":3,"type":"you","id":2,"text":"Tell the team that I love the new tea.","key":"f3a1"}

id: 4
data: {"n":4,"type":"busy","busy":true}

id: 5
data: {"n":5,"type":"say","id":4,"text":"Your message is: I love the new tea. Shall I pass it on?"}

id: 6
data: {"n":6,"type":"close","id":4}

id: 7
data: {"n":7,"type":"ask","id":4,"button":false}

id: 8
data: {"n":8,"type":"busy","busy":false}
```

### Errors

The body of an error response is `{ "error": { "code", "message" } }`. Use `code` in your program. `message` is for the
developer of the page and may change.

| Status | `code` | What it means |
|---|---|---|
| 400 | `not_json` | The body isn't JSON. |
| 401 | `unauthorized` | The token is missing, wrong or older than 24 hours. |
| 403 | `forbidden` | The token is for another chat, or `authorize` said no. |
| 403 | `wrong_origin` | The page is on a site that isn't in `origins`. |
| 404 | `not_found` | There's no such chat, or nothing at this address. |
| 405 | `wrong_method` | The `Allow` header has the right method. |
| 409 | `ended` | The message was sent after the end of the conversation. |
| 409 | `not_asked` | The button is for a question that isn't open anymore. |
| 410 | `changed` | The agent has changed since the chat began. |
| 413 | `too_large` | The body has too many bytes. |
| 422 | `invalid` | Something in the body is missing or makes no sense. |
| 422 | `too_long` | The text has too many characters. |
| 429 | `too_fast` | Too many messages. `Retry-After` has the number of seconds to wait. |
| 500 | `failed` | Something went wrong on the server. |
| 503 | `try_again` | The chat has just moved to another server. |

The same request can succeed later if you got a 408, a 429, a 500 or above, or no response at all. Wait a little longer
before each retry. For the other errors, trying again doesn't help.

### Events from a stored log

You only need the log and the agent to get the events. `feedOf` works them out, for example for a page that shows old
conversations or a script that searches them:

```ts
import { feedOf } from "decorum-ai/chat";

const old = await fileStore("./chats").load("0b9d2c8e4f7a4c1fa3e6d5b8c7a90e12");
for (const event of feedOf(helper.spec, old?.log ?? [])) console.log(event);
```

### Writing your own server

If your server runs the conversations itself, it can still speak this protocol and work with `decorum-ai/client`. A
`Feed` creates the events, and `actionsFor` has the functions for what users do. They check what a page has sent, count
everything only once and limit how fast a page can send messages:

```ts
import { type Conversation } from "decorum-ai";
import { actionsFor, Refusal } from "decorum-ai/chat";

const actions = actionsFor(helper, { message: 4000, perMinute: 20 });

/** Does what a request to `/chat/{id}/messages` asks for, where `what` is `messages`. */
export function take(talk: Conversation, what: string, body: Record<string, unknown>): Response {
  const action = actions.get(what);
  if (action === undefined) return new Response(null, { status: 404 });
  try {
    action(body)(talk, Date.now());
    return new Response(null, { status: 202 });
  } catch (error) {
    if (error instanceof Refusal) return error.response;
    throw error;
  }
}
```
