---
title: Phone
description: Put your agent on a phone number with Twilio and your own server, with voices, transfers and voicemail. Includes costs and testing without a phone.
order: 29
---

Your agent can answer a phone number with [Twilio](https://www.twilio.com) and a server of your own. Twilio takes care
of speech recognition and text to speech, and the conversation runs on your server.

If you'd like to try it in a terminal first, you [don't need a phone or a Twilio account](#testing-without-a-phone) for
that.

## The code

`phone` turns an agent into a function that takes a web `Request` from Twilio and returns a `Response`. Its `upgrade`
takes the WebSocket that Twilio opens for each call.

```ts
import { act, agent, ask, given, transcript } from "decorum-ai";
import { claude } from "decorum-ai/claude";
import { phone, transfer } from "decorum-ai/twilio";

declare const office: { // Your own system.
  save(key: string, message: string): Promise<void>;
  customerWith(phone: string): Promise<{ name: string } | undefined>;
  isBlocked(phone: string): Promise<boolean>;
  message(phone: string, recording: string, seconds: number): Promise<void>;
  file(call: string, reason: string, said: unknown): Promise<void>;
};

const message = ask("the message");
const leave = act("leave a message for the team", {
  needs: { message },
  confirm: "Your message is: {message} Shall I pass it on?",
  do: ({ message }, { key }) => office.save(key, message),
  done: "I've passed it on.",
});

const reception = agent({
  role: "You are Robin, the AI assistant of Brook Street Plumbing, on the phone.",
  opening: "Brook Street Plumbing, this is Robin, the AI assistant. How can I help?",
  can: { leave },
});

const line = phone(reception, {
  url: "https://example.com/phone", // Where Twilio reaches this server.
  authToken: process.env["TWILIO_AUTH_TOKEN"]!,
  model: claude(),
});
```

Your server has to accept HTTP requests and WebSockets on the same port. This one uses Node and the `ws` package:

```ts
import { createServer } from "node:http";
import { text } from "node:stream/consumers";
import { WebSocketServer } from "ws";

const server = createServer(async (request, response) => {
  try {
    const { method = "GET", url, headers } = request;
    const answer = await line(new Request(`http://localhost${url}`, {
      method, headers: headers as Record<string, string>, ...(method === "POST" && { body: await text(request) }),
    }));
    response.writeHead(answer.status, Object.fromEntries(answer.headers)).end(await answer.text());
  } catch {
    response.writeHead(400).end();
  }
});
new WebSocketServer({ server }).on("connection", line.upgrade);
server.listen(8080);
```

The process has to keep running for the whole call, so this doesn't work on platforms that stop your code between
requests.

`authToken` is the auth token on the first page of the Twilio console. Twilio signs its requests with it, and anything
that isn't signed for exactly your `url` is rejected. While you're replacing the token, pass a list with both.

## Setting up the number

1. **Create a Twilio account** and buy a number that can take voice calls. With a trial account, only phones that you've
   verified there can call it or be called by it.
2. **Allow ConversationRelay.** It only works after you've accepted Twilio's addendum on AI features. In the console it's
   under *Communications*, *Voice*, *Settings*, *Privacy & Security*. In the older console, look under *Voice*,
   *Settings*, *General*.
3. **Make your server reachable** over HTTPS. To try it on your own computer, use a tunnel, such as `ngrok http 8080` or
   `cloudflared tunnel --url http://localhost:8080`. Put the address it prints into `url`, with `/phone` at the end.
4. **Set two addresses** in the voice settings of the number, both with POST:

   | | |
   |---|---|
   | A call comes in | `https://example.com/phone/voice` |
   | Call status changes | `https://example.com/phone/status` |

5. **Call the number.**

Don't leave out the second address. If a caller hangs up while a transfer is ringing, your server has no other way of
finding out.

If you hear that an application error has occurred, check what `onError` printed. "Not signed by Twilio" nearly always
means that `url` isn't the address you set for the number. Look for a different host, `http` instead of `https`, or a
missing path.

## Voices and languages

By default, the agent speaks and understands US English, with Twilio's default voice for it. You can change that with
`languages`. `hints` are words that the speech recognition may not know:

```ts
export const german = phone(reception, {
  url: "https://example.com/german", authToken: process.env["TWILIO_AUTH_TOKEN"]!, model: claude(),
  languages: [{
    code: "de-DE",
    ttsProvider: "ElevenLabs",
    voice: "NYC9WEgkq1u4jiqBseQ9-flash_v2_5", // The voice at ElevenLabs, and the model that speaks it.
    transcriptionProvider: "Deepgram",
    speechModel: "nova-3-general",
  }],
  hints: ["Brook Street", "Robin"],
  say: { language: "de-DE", voice: "Polly.Vicki-Neural" },
});
```

`say` is for what Twilio says when the agent isn't on the line, such as the announcement of a transfer or the voicemail
greeting. Twilio has a list of the [voices for
ConversationRelay](https://www.twilio.com/docs/voice/conversationrelay/voice-configuration) and one of the [voices for
`say`](https://www.twilio.com/docs/voice/twiml/say/text-speech).

`languages` only covers speech recognition and voices. If your agent [speaks several
languages](../concepts/languages.md), add an entry for each, such as `languages: [{ code: "en-US" }, { code: "es-US" }]`
for `en` and `es`. When a caller switches to another language, the voice and the speech recognition switch too. If you
already know which language a caller speaks, return `language` from [`start`](#before-and-after-a-call), and the call
begins in it.

With `code: "multi"`, Twilio detects the language itself. Only ElevenLabs and Deepgram can do that, so they're used
unless you say otherwise.

## Confirming by voice or keypad

Callers can say yes, or press 1 for yes and 2 for no. If you want them to know about the keys, mention them in the
question: `confirm: "… Shall I book it? Say yes, or press one."` With `button: true`, only the key counts, whatever they
say.

Any other keys are treated as something the caller said. The number is complete when they press `#`, or when they
haven't pressed anything for 2.5 seconds. If they press 1 and also say something, such as "no, wait", it isn't taken as
a yes, and the agent gets both.

Callers can interrupt the agent, except during a `say` fact, which has to be heard in full. If they answer a question
early, a yes only counts if they'd already heard all the values in it. Otherwise the question is asked again. Twilio
reports what it has played, and anything it doesn't report counts as not heard.

## Transferring a call

An act with `away: true` can return a `transfer`. The caller then hears it ring:

```ts
const urgent = act("connect them with the plumber on duty", {
  confirm: false,
  wait: "I'll connect you with the plumber on duty.",
  away: true,
  do: () => transfer({ to: "+15550123", ring: 25, announce: "Someone has called about a burst pipe.", accept: true }),
});
export const withTransfer = agent({ role: "You are Robin, the AI assistant of Brook Street Plumbing.", can: { leave, urgent } });
```

| | |
|---|---|
| `to` | The number to call, with its country code. |
| `ring` | How many seconds it rings. The default is 20. |
| `announce` | Said to whoever picks up. The caller doesn't hear it. |
| `accept` | Whoever picks up has to press 1 to take the call. Without this, a voicemail that picks up counts as having taken the call. If you give a text, it replaces "Press 1 to take the call." |
| `callerId` | The number that's shown on their phone. The default is the caller's number. Any other number has to be a Twilio number of yours, or one you've verified at Twilio. |

If someone takes the call, the act is done and the agent is finished. If nobody does, the caller is back with the agent.
The agent gets a `no` with a reason, such as "nobody answered" or "the line was busy", so it can offer something else. It
still has everything it learned before the transfer.

If the phone you're transferring to forwards the call to your agent's number, the agent doesn't answer it and the line
counts as busy. If two acts want to call someone at the same time, the second one waits for the first.

An agent with `human: true` hands over for good. Set the number to call with `person: { to: "+1…" }`. If that person
doesn't take the call, the caller can leave a message.

A tool that runs on another server returns the same thing as JSON:
`{ "transfer": { "to": "+15550123", "accept": true } }`.

## Before and after a call

```ts
const caller = given<{ name: string }>("the customer who is calling");
const knowing = agent({ role: "You are Robin, the AI assistant of Brook Street Plumbing.", always: { caller }, can: { leave } });

export const complete = phone(knowing, {
  url: "https://example.com/phone", authToken: process.env["TWILIO_AUTH_TOKEN"]!, model: claude(),
  start: async ({ from }) => {
    if (await office.isBlocked(from)) return { reject: true };
    return { given: { caller: await office.customerWith(from) } };
  },
  minutes: 15,
  goodbye: "I'm sorry, but I have to end our call here. Please call again.",
  voicemail: {
    greeting: "Brook Street Plumbing. We cannot take your call at the moment. Please leave a message after the tone.",
    onMessage: ({ caller, url, seconds }) => office.message(caller.from, url, seconds),
  },
  onEnd: ({ caller, reason, talk }) => office.file(caller.id, reason, transcript(talk.spec, talk.log)),
});
```

- **`start`** is called before the call is answered, so keep it short. After eight seconds the caller gets the
  voicemail. If you return `reject`, the call isn't taken and costs nothing. Phone numbers can be faked, so don't treat
  them as proof of who's calling.
- **`start`** can also return `opening`, `without`, `language`, `timeZone` and `today` for this one call.
- **`minutes`** is the longest a call can take. The default is 30. The agent then says `goodbye`.
- **`onEnd`** is called once per call, when all work is finished. If a caller says "Yes. Bye!" and hangs up, the agent
  [still works on that](running-it.md#when-the-user-leaves) for up to 30 seconds first. `reason` is `done` (the agent
  said goodbye), `gone` (the caller hung up), `quiet` (the caller said nothing for too long), `limit`, `transferred` or
  `failed`. `seconds` is how long the caller talked with the agent, until one of them hung up or someone else took
  over.
- If the server goes down after the caller has hung up, `onEnd` isn't called and any remaining work isn't done, because
  Twilio doesn't ask again. The log is still in the store.
- **`line.tell(id, fact, value)`** supplies a `given` fact at any time after the call has been answered.

## When something fails

| What fails | What the caller hears |
|---|---|
| `start`, or the store when a call begins | The voicemail. |
| the model | The call to the model is retried. If that fails too, the caller hears "Sorry, I missed that. Could you say it again?", or your `fallback`. |
| the model, four times in a row | The voicemail. |
| the WebSocket can't be opened, or breaks before the caller has heard anything | The voicemail, after a second try. |
| the WebSocket breaks in the middle of a call | The conversation continues over a new one. Anything the caller didn't hear is said again. |
| the server goes down | The same, if the server that Twilio reaches next uses the same [store](#more-than-one-server). Otherwise the voicemail. |
| the store, in the middle of a call | Nothing until the store responds again. After five seconds, the voicemail. |
| one of your acts | Your `unsure` line, or the model's own words. The model is told that nobody knows whether the act was done. |
| a transfer | The agent again, which knows why it failed. |
| none of your servers responds | Twilio's own message that an application error has occurred. You can set another address for this case in the number's settings, under *Primary handler fails*. |

If you don't set a `voicemail`, callers hear the `apology` instead: "I'm sorry, something is wrong on our side. Please
call again later."

Messages are stored at Twilio, and `onMessage` gets the address of the recording. You need your account SID and auth
token to download it. If `onMessage` fails, Twilio retries up to three times. After that, the recording at Twilio is the
only copy.

Twilio may send a request twice. The second one gets the same answer, and nothing is done twice.

## More than one server

A call belongs to the server that answered it. Its WebSocket, the requests about it and `line.tell` all have to reach
that server, so route them by call, or run one server per number. If one of them does reach another server, that server
takes over the call. The caller stays on the line, but what they're saying at that moment can be lost.

The log of a call is kept in a `Store`. By default that's the memory of the server. If you give `phone` a store with a
database behind it, another server can continue a call when the first one goes down. Chats use the same kind of store,
and there's [one for PostgreSQL](chat.md#storing-chats) on that page.

`append` has to compare and write in one step. This prevents two servers from continuing the same call, because the one
whose write is refused drops it. The agent doesn't say anything or start an act until the log entries that led to it are
stored, so after a crash you can tell what may have been done. The agent then says that it isn't sure, and doesn't do it
again unless the act has `again: true`.

**A log contains everything that was said, the caller's number, and the values of secret facts.** Protect the store like
your customer database.

The other server needs the same agent. If the configuration has changed, the call can't continue and the caller gets the
voicemail. Otherwise a yes could end up counting for something else.

## What it costs

Twilio's [list prices for the US](https://www.twilio.com/en-us/voice/pricing/us) on December 23, 2026 were:

| | |
|---|---|
| A local number | $1.15 a month |
| An incoming call | $0.0085 a minute |
| ConversationRelay | $0.07 a minute |
| A transfer, for the second call on top of the first | $0.0140 a minute |
| A voicemail recording | $0.0025 a minute, and $0.0005 a minute for each month it's kept |

That makes $0.0785 for a minute with the agent, before the model. A thousand calls of three minutes are 3,000 minutes, or
$235.50. The model costs extra, depending on which one you use and how much your agent knows. Prices are different in
other countries.

We couldn't confirm whether the $0.07 includes speech recognition and every voice. Twilio's documentation lists both as
parts of ConversationRelay, but the price list doesn't say so. Ask Twilio before you rely on that number.

## Testing without a phone

[Example 22](../../adapters/typescript/examples/22-phone-line) is a plumber's phone line, with a transfer. It includes a
simulated Twilio that calls the webhooks, signs its requests, does what the TwiML says and speaks the WebSocket
protocol. You need a model for it, but no phone and no account:

```bash
node examples/22-phone-line/call.ts
```

Type what the caller says, at any time. Digits press keys, `/drop` breaks the connection, and `/bye` hangs up. If you set
`DECORUM_ON_DUTY=yes`, the plumber on duty takes the call. The other values are `voicemail`, `busy` and `no`.

The [tests](../../adapters/typescript/test/phone.test.ts) use the same simulation with its own clock, so a ten-minute call takes
a few milliseconds. We built it from Twilio's documentation, and version 0.1 hasn't been tried with anything else yet,
so call your agent on a real number before other people do. That's also the only way to find out how it sounds, how fast
it answers and how well it understands people.

## Using the parts separately

`phone` is built from parts that you can also use on their own:

- **`signed`** tells you whether a request or a WebSocket comes from Twilio.
- **`twiml`** writes instructions for Twilio: `twiml.response(twiml.say("Goodbye."), twiml.hangup())`. It escapes all
  text.
- **`Relay`** connects a conversation to one WebSocket, in both directions:

```ts
import { Conversation } from "decorum-ai";
import { frameOf, Relay } from "decorum-ai/twilio";

export function hold(socket: import("ws").WebSocket) {
  const relay = new Relay((message) => socket.send(message));
  const talk = relay.attach(new Conversation(reception, { model: claude(), output: relay }));
  socket.on("message", (data) => {
    const frame = frameOf(data);
    if (frame?.type === "setup") talk.begin();
    else if (frame !== undefined) relay.receive(frame);
  });
  socket.on("close", () => relay.hungUp());
}
```

`Relay` tells the conversation what the caller has heard, which is never more than Twilio has reported as played. When
the caller hangs up, call `hungUp()`. What they were just saying then counts as finished, and the conversation ends. If
only the connection is lost, call `closed()` instead.