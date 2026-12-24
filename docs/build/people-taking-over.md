---
title: Human handoff
description: Let the agent hand a conversation to a person when the user asks for one or the model is down, and pass on what has been said and done so far.
order: 26
---

If the user asks for a person, or the model is down, someone on your team can take over. In a chat, the agent leaves
and your colleague continues. On the phone, the agent can transfer the call, and it comes back if nobody picks up.

## Handing over

With `human: true`, the model is allowed to hand over. Your output then needs a `handoff` function:

```ts
import { agent, Conversation, transcript } from "decorum-ai";
import { claude } from "decorum-ai/claude";

const robin = agent({
  role: "You are Robin, the AI assistant of a bookshop.",
  opening: "Hi, I'm Robin, the shop's AI assistant.",
  human: true,
  guidance: ["Hand over if they are upset, or ask for a refund. Say that a colleague will take over."],
});

const talk: Conversation = new Conversation(robin, {
  model: claude(),
  output: {
    say(id, text) {
      page.show(text);
      talk.heard(id);
    },
    hush() {},
    handoff: (reason) => inbox.add(reason, transcript(talk.spec, talk.log)),
  },
});
```

<!-- ts
declare const page: { show(text: string): void };
declare const inbox: { add(reason: string, said: object): void };
-->

`handoff` is called once, in one of these cases:

| | `reason` |
|---|---|
| The model notes that the user needs a person. | `they need a person` |
| The model has failed several times in a row, and the agent could only say its `fallback`. | `the model does not answer` |

That ends the conversation for the agent. It doesn't say anything else or start anything new. An act that's already
running can finish.

If the user hangs up, there's no handoff, even if the last thing they said was that they want a person. The transcript
isn't sent anywhere by itself in that case. If your team should know about it, give the agent an act such as "ask the
team to call them back", with `confirm: false`. Acts [still run](running-it.md#when-the-user-leaves) after the user has
left.

The model decides when to hand over, and `guidance` tells it what you prefer. If it has to happen in a certain case,
check for that in your own code and end the conversation there with [`finish`](running-it.md#ending-the-conversation).

`transcript` leaves out secret values, but it includes everything the user said, so be careful where you send it.

With a [chat over HTTP](chat.md), the page is told that a person is taking over. To tell your team, use the `handoff`
option of `chat`:

```ts
import { chat } from "decorum-ai/chat";

const handler = chat(robin, {
  model: claude(),
  secret: process.env["CHAT_SECRET"]!,
  handoff: ({ spec, log }, reason) => inbox.add(reason, transcript(spec, log)),
});
```

If your server goes down at exactly that moment, nobody is told. If that would be a problem, let the agent [leave a
message for your team](#when-nobody-is-available) with an act that can be repeated (`again: true`).

## When nobody is available

`human` is part of the agent and can't change during a conversation. If your team is only there at certain hours, create
the agent when a conversation begins, and offer something else the rest of the time:

```ts
import { act, ask } from "decorum-ai";

const message = ask("the message");
const leave = act("leave a message for the team", {
  needs: { message },
  confirm: "Your message is: {message} Shall I pass it on?",
  do: async ({ message }) => office.save(message),
  done: "I've passed it on.",
});

const makeRobin = () =>
  agent({ role: "You are Robin, the AI assistant of a bookshop.", can: { leave }, human: office.isOpen() });
```

<!-- ts
declare const office: { save(message: string): Promise<void>; isOpen(): boolean };
-->

## Transferring a phone call

If a transfer fails, the caller should get the agent back. So write it as an act with
[`away: true`](acting.md#transfers). The caller leaves the conversation while the act runs, and a `no` brings them back.
See [Phone](phone.md#transferring-a-call) for how to do this with Twilio.

## Next

- [Running a conversation](running-it.md): the other functions of an output.
- [Logs and replay](../test/logs-and-replay.md): get more out of a conversation than its transcript.
