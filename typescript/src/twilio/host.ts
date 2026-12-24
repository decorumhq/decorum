import type { Clock, Conversation, ConversationOptions, Entry } from "../conversation.ts";
import type { Words } from "../languages.ts";
import type { Settings, Store } from "../store.ts";
import type { TransferOptions } from "../transfer.ts";
import type { Call } from "./call.ts";
import type { Language, SayOptions } from "./twiml.ts";
import type { Element } from "./xml.ts";

/** Who is calling. Numbers have their country code. If there's no number, Twilio sends a word such as "anonymous". */
export interface Caller {
  /** Twilio's id for the call, the `CallSid`. It's also the id of the conversation. */
  readonly id: string;
  readonly from: string;
  readonly to: string;
  /** The number that the caller dialed, if the call was forwarded and the carrier reports it. */
  readonly forwardedFrom?: string;
}

/** Why the caller and the agent stopped talking. `done`: the agent said goodbye. `gone`: the caller hung up. `limit`: the call
 * reached its time limit. `quiet`: the caller said nothing for too long. `transferred`: someone else took the call. `failed`:
 * the model didn't respond, or something was wrong with the line. */
export type EndReason = "done" | "gone" | "limit" | "quiet" | "transferred" | "failed";

/** A call that is over, with all of its work finished. */
export interface Ended {
  readonly caller: Caller;
  readonly reason: EndReason;
  /** How long the caller and the agent talked, until one of them left or someone else took over. Work that was finished after
   * that isn't included. */
  readonly seconds: number;
  /** The conversation. `talk.state.deeds` has the acts that were done, and `transcript(talk.spec, talk.log)` returns what was
   * said. */
  readonly talk: Conversation;
}

/** What a call needs from the server that handles it. It's the same for all calls. */
export interface Host extends Pick<ConversationOptions, "model" | "reader"> {
  readonly store: Store;
  readonly clock: Clock;
  /** The voice and the speech recognition for each language. */
  readonly languages: readonly Language[];
  /** Words that the speech recognition may not know. */
  readonly hints: readonly string[];
  /** The voice for announcements. */
  readonly say: SayOptions;
  /** The maximum length of a call, in milliseconds. */
  readonly longest: number;
  /** What the agent says when a call reaches that length. */
  readonly goodbye: Words;
  /** Who to call if the agent hands over to a person. */
  readonly person: TransferOptions | undefined;
  /** Returns the URL of a webhook. */
  readonly at: (name: string, query: Readonly<Record<string, string>>) => string;
  readonly socketUrl: string;
  /** What Twilio should do if the agent can't talk with the caller: take a message, or apologize and hang up. */
  readonly failure: () => Element[];
  readonly onError: (error: unknown, where: string) => void;
  readonly onEnd: (ended: Ended) => void;
  /** The calls that have started a transfer. */
  readonly transfers: Set<Call>;
  /** Called when another server has taken over the call. */
  readonly onLeave: (id: string) => void;
}

/** What a server knows when it starts to handle a call: how the conversation should begin, or its log so far. */
export interface Beginning extends Settings, Pick<ConversationOptions, "given" | "language"> {
  readonly log?: readonly Entry[];
  /** Whether the server that handled the call before had started a transfer. */
  readonly transferring?: boolean;
}
