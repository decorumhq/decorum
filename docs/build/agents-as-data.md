---
title: Agents as data
description: Write an agent as JSON, store it in a database and run its tools in any language. Includes the format of the signed requests and responses.
order: 32
---

An agent can also be written as JSON, for example to keep it in a database. The code for its lookups and acts runs in
the same program, or on a server in any language.

## An agent in JSON

This is a complete agent, apart from the code for its lookup and its act:

```json
{
  "role": "You are Robin, the AI host of Trattoria Verde.",
  "facts": {
    "guests": { "ask": "how many guests", "as": "number" },
    "day": { "ask": "which day", "as": "date" },
    "tables": { "lookup": "free tables", "needs": ["guests", "day"] },
    "time": { "pick": "the time they chose", "from": "tables" },
    "book": {
      "act": "book a table",
      "needs": ["guests", "day", "time"],
      "confirm": "A table for {guests} on {day} at {time}. Shall I book it?",
      "done": "It's booked."
    }
  },
  "can": ["book"]
}
```

`fromConfig` turns it into an agent. The second argument has your functions, each under the name of its fact:

```ts
import { type AgentConfig, choices, fromConfig, remote, serve } from "decorum-ai";

const robin = fromConfig(config, {
  tables: async ({ guests, day }) => choices(await freeTimes(guests, day), (time) => time),
  book: async ({ guests, day, time }, { key }) => reserve(guests, day, time, key),
});
```

<!-- ts
declare const config: AgentConfig;
declare function freeTimes(guests: number, day: string): Promise<string[]>;
declare function reserve(guests: number, day: string, time: string, key: string): Promise<void>;
-->

The functions get the same arguments as a [`do`](acting.md#what-your-function-gets) and return the same things. If you'd
rather have one function for all of them, pass `(name, values, call) => …` instead of the object.

If there's something wrong with the JSON, `fromConfig` throws an `AgentError` that tells you [what it
is](../troubleshooting.md#the-agent-does-not-start).

You'll find every field in the [configuration reference](../reference/configuration.md). There's also a JSON schema at
`https://decorumhq.com/schema/agent.json`. Add that address to your file as `"$schema"`, and your editor will complete
and explain the fields. In code, the schema is `agentSchema`.

### Converting an agent to JSON

`toConfig(agent)` turns any agent into this format, so you can write it in TypeScript, where the types help you, and
store or send the JSON. The JSON doesn't include your functions, and that goes for the `text` functions of lookups and
acts too. An agent with a [custom kind](asking.md#custom-kinds) can't be converted, and
a changed copy of a built-in kind counts as one.

## Tools on another server

The conversation can run in one place and your functions in another. On the side that runs the conversation, use
`remote` for the tools:

```ts
const hosted = fromConfig(config, remote({ url: "https://example.com/tools", secret: process.env["TOOLS_SECRET"]! }));
```

Every lookup and every act is sent to that address as a signed POST request. In TypeScript, `serve` answers these
requests. It takes an agent and returns a function from a web `Request` to a `Response`, which is what the route
handlers of many frameworks look like:

```ts
const handler = serve(robin, { secret: process.env["TOOLS_SECRET"]!, onError: (error, call) => console.error(call.tool, error) });
```

It uses the `do` and `text` functions of that agent. You can also give it an object with your functions. On Node,
[`listen`](chat.md#the-server) from `decorum-ai/node` runs it as a server. If you created your project with
`npx decorum-ai init`, you already have one in `server.ts`:

```ts
import { listen } from "decorum-ai/node";

await listen(handler, 8080);
```

The rest of this page is for servers in other languages.

## The request

```http
POST /tools HTTP/1.1
content-type: application/json
decorum-signature: t=1798000000,v1=5c1f…

{"tool":"book","values":{"guests":4,"day":"2027-01-14","time":"8:30 PM"},"key":"c1-17","said":{"guests":"four of us","day":"january fourteenth","time":"the later one"},"consent":{"question":"A table for 4 on Thursday, January 14, 2027 at 8:30 PM. Shall I book it?","reply":"Yes, please.","by":"words","at":"2026-12-23T04:26:38.000Z"}}
```

| Field | |
|---|---|
| `tool` | The name of the lookup or act. |
| `values` | The values it needs, by name. An `either` is a nested object. Anything the user left out is `null`. |
| `key` | An idempotency key, different for every piece of work. If you get the same one twice, only do the work once. |
| `lists` | The names of the values that are lists. Each of those is an array of `{"value": …, "text": "…"}`. A list in an `either` is written as `either.name`. |
| `said` | [The user's own words](acting.md#evidence) for each value, by name. |
| `consent` | The yes that an act was waiting for, with `question`, `reply`, `by` and `at`. |
| `language` | The language the user is speaking, if the agent has several. |

`lists`, `said`, `consent` and `language` are left out when there's nothing in them. There can be other fields too,
because the sender can add some with the `about` option of `remote`. Decorum Cloud uses it to send the names of the
`agent` and the `conversation`. In a function behind `serve`, you'll find them in `call.about`. Ignore any field you
don't know.

## The signature

The `decorum-signature` header has the time in seconds since 1970 as `t` and a signature as `v1`. The signature is the
HMAC-SHA256 of the time, a dot and the body, in hexadecimal, with your secret as the key. While a secret is being
replaced there's one `v1` for each secret, and it's enough if one of them matches.

Check the signature against the raw body, before you parse it. Refuse any request that's more than five minutes old, so
that nobody can send it again later.

In Python:

```python
import hashlib, hmac, time

def is_signed(secret: bytes, header: str, body: bytes) -> bool:
    parts = [part.partition("=")[::2] for part in header.split(",")]
    at = next((value for name, value in parts if name == "t"), "")
    if not at.isdecimal() or len(at) > 12 or abs(time.time() - int(at)) > 300:
        return False
    expected = hmac.new(secret, at.encode() + b"." + body, hashlib.sha256).hexdigest()
    return any(name == "v1" and hmac.compare_digest(expected.encode(), value.encode()) for name, value in parts)
```

In JavaScript, `sign(body, secret)` creates a signature and `verified(request, secret)` checks it. `serve` calls
`verified` for you. Both `serve` and `verified` also accept a list of secrets, for when you're replacing one.

## The response

Respond with status 200 and one of these:

| Body | What it means |
|---|---|
| `{"value": …}` | The result. |
| `{"value": …, "text": "…"}` | The result, and the text that's said aloud and shown to the model. |
| `{"choices": [{"value": …, "text": "…"}, …]}` | A list to [pick from](looking-things-up.md#lists-to-choose-from). You can add `text` and `note`. |
| `{"no": "there is no table that day"}` | [No](looking-things-up.md#when-the-answer-is-no), with the reason. |
| `{"no": {"reason": "…", "say": "…", "stale": ["tables"], "free": true}}` | No, with options. Only `reason` is required. |
| `{"transfer": {"to": "+15551234567"}}` | For an act with `away` on a phone line: [call this number](phone.md#transferring-a-call). |
| `{}` | For an act, it's done. For a lookup, nothing was found. |

`{"value": null}` means that a lookup found nothing or that an act wasn't done. For an act, `{"value": false}` means the
same.

If the agent has [several languages](../concepts/languages.md), `text` can have one text for each of them:
`{"value": 45, "text": {"en": "45 dollars", "es": "45 dólares"}}`. This works for the choices too. Send all the
languages, because the user can switch later and your tool isn't called again when they do.

Any other status is an [error](acting.md#when-it-fails). For an act, this means that nobody knows whether it was done.
If you know that it wasn't, respond with a `no`.

## Next

- [Configuration](../reference/configuration.md): every field of the JSON format.
- [Troubleshooting](../troubleshooting.md): what the error messages mean.
