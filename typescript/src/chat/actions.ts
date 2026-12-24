import type { Conversation, Entry } from "../conversation.ts";
import type { Agent } from "../define.ts";
import { among } from "../languages.ts";
import { type Body, countIn, flagIn, Refusal, textIn } from "./requests.ts";

/** The limits for a chat. */
export interface Limits {
  /** How many characters a message can have. */
  readonly message: number;
  /** How many messages the user can send per minute. */
  readonly perMinute: number;
  /** How many bytes the body of a request can have. */
  readonly body: number;
}

/** Carries out a request in a conversation, or throws a `Refusal`. The body has already been checked. */
export type Action = (talk: Conversation, now: number) => void;

/** Returns the functions for everything that a page can do, by the last part of the URL. You can also use them in a server of your
 * own. Each one checks the body of a request, and throws a `Refusal` if something is wrong with it. A page can send the same
 * request again if the response got lost, because nothing is counted twice. */
export function actionsFor({ options }: Agent, limits: Pick<Limits, "message" | "perMinute">): ReadonlyMap<string, (body: Body) => Action> {
  return new Map<string, (body: Body) => Action>([
    ["messages", (body) => {
      const text = textIn(body, "text", limits.message);
      const key = textIn(body, "key", 100);
      const seen = body["seen"] === undefined ? undefined : countIn(body, "seen");
      return (talk, now) => {
        if (talk.log.some((entry) => entry.key === key)) return;
        if (talk.ended) throw new Refusal(409, "ended", "This conversation is over.");
        slowDown(talk, now, limits.perMinute);
        talk.said(text, seen, key);
      };
    }],
    ["press", (body) => {
      const id = countIn(body, "id");
      const yes = flagIn(body, "yes");
      return (talk) => {
        if (talk.log.some(({ event }) => event.kind === "pressed" && event.turn === id)) return;
        if (talk.asking === id) shown(talk, id); // A user who presses the button of a question has seen it.
        if (talk.ended || talk.state.question?.turn !== id) {
          throw new Refusal(409, "not_asked", "This question is no longer open.");
        }
        talk.press(yes, id);
      };
    }],
    ["heard", (body) => {
      const id = countIn(body, "id");
      return (talk) => shown(talk, id);
    }],
    ["language", (body) => {
      const language = textIn(body, "language", 100);
      if (among(options.languages ?? [], language) === undefined) throw new Refusal(422, "invalid", `This agent doesn't speak "${language}".`);
      return (talk, now) => {
        slowDown(talk, now, limits.perMinute);
        talk.speak(language);
      };
    }],
    ["end", () => (talk) => void talk.end()],
  ]);
}

/** Reports that utterance `id` is on the user's screen. */
function shown(talk: Conversation, id: number): void {
  if (talk.state.talk.some((t) => t.id === id && t.hearing === "saying")) talk.heard(id);
}

/** Refuses a message or a change of language if there have been `most` in the last minute. It counts them in the log, so the limit
 * still applies if the chat moves to another server. */
function slowDown({ log }: Conversation, now: number, most: number): void {
  const minute = 60_000;
  const theirs = ({ event }: Entry): boolean => (event.kind === "said" ? event.text !== "" : event.kind === "told" && event.fact === "language");
  const recent = log.filter((entry) => entry.time > now - minute && theirs(entry));
  if (recent.length < most) return;
  const wait = Math.ceil((recent.at(-most)!.time + minute - now) / 1000);
  throw new Refusal(429, "too_fast", `Too many messages. Wait ${wait} seconds.`, { "retry-after": String(wait) });
}
