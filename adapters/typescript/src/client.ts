import type { EndReason, Opening, Refused } from "./chat/events.ts";
import { Connection } from "./client/connection.ts";
import type { Clock } from "./conversation.ts";

/*
 * The browser side of `decorum-ai/chat`. It has the data that a page needs to show a chat, but no user interface. It stays
 * connected, shows the user's messages right away, and reports what has really been on their screen.
 */

export interface Message {
  /** Unique for each message, and never changes. */
  readonly key: string;
  readonly from: "agent" | "you";
  readonly text: string;
  /** Set if the user pressed a button: `true` for yes. The `text` is empty in that case. */
  readonly yes?: boolean;
  /** `writing`: the agent is still writing it. `sending`: it hasn't reached the server yet. `refused`: the server didn't
   * accept it. */
  readonly state: "writing" | "sending" | "sent" | "refused";
  /** Why it was refused, such as `too_long`. */
  readonly problem?: string;
  /** The id of the utterance, for a message from the agent. `asking.id` refers to one of these. */
  readonly id?: number;
}

/** The state of a chat at one moment. */
export interface Snapshot {
  readonly messages: readonly Message[];
  /** The question that's waiting for a yes, or null. Show two buttons that call `press`. If `button` is set, a yes in words
   * doesn't count. */
  readonly asking: { readonly id: number; readonly button: boolean } | null;
  /** What the user can pick right now. Show a button for each one that sends its text. */
  readonly choices: readonly string[];
  /** The agent is preparing an answer, and there's nothing to show of it yet. */
  readonly busy: boolean;
  /** `offline`: the connection is lost, and the client keeps trying. `ended` and `failed` are final. */
  readonly status: "connecting" | "open" | "offline" | "ended" | "failed";
  /** How the conversation ended, or null. `person`: a person takes over from the agent. */
  readonly ending: EndReason | "person" | null;
  /** Why it failed, or null. */
  readonly problem: Refused["error"] | null;
  /** The language of the conversation, if the agent speaks several. */
  readonly language: string | null;
}

/** What the user can do. You can pass each of these functions on without the client. */
export interface Actions {
  /** Sends a message, and shows it right away. For `seen`, pass the `seen` that the client had when the user began to write.
   * That way, a "yes" isn't taken as the answer to a question that appeared in the meantime. Defaults to the current one. */
  readonly send: (text: string, seen?: number) => void;
  /** Answers the question in `asking`. Does nothing if there is none. */
  readonly press: (yes: boolean) => void;
  /** Switches to another language that the agent speaks. */
  readonly speak: (language: string) => void;
  /** Ends the conversation. */
  readonly end: () => void;
  /** Call this with `false` when the chat is collapsed on your page, and with `true` when it's open again. What the user can't
   * see doesn't count as heard. */
  readonly show: (visible: boolean) => void;
}

export interface Client extends Snapshot, Actions {
  /** The id of the chat, or null until it's open. */
  readonly id: string | null;
  /** The id of the last utterance on the user's screen. */
  readonly seen: number | undefined;
  /** Calls `listener` after every change, and returns a function that stops it. The client is only connected while there's
   * at least one listener. */
  readonly subscribe: (listener: () => void) => () => void;
  /** Returns the current state. It's the same object until something changes. */
  readonly snapshot: () => Snapshot;
}

export interface ConnectOptions {
  /** The address where your server runs `chat()`, such as `/chat`. */
  readonly url: string;
  /** What the page sends to open a new chat. */
  readonly start?: Opening;
  /** The id of a chat that your server has already opened. Also pass its `token`. */
  readonly id?: string;
  readonly token?: string;
  /** Where the browser stores the chat until it has ended. With `tab`, it's still there after the page is reloaded. With
   * `browser`, it's also there in other tabs and after the browser was closed. By default, it isn't stored. */
  readonly remember?: "tab" | "browser";
  readonly fetch?: typeof fetch;
  /** @internal */
  readonly clock?: Clock;
}

/** Creates a client for a chat that's served by `chat()`. It connects when you subscribe. */
export const connect = (options: ConnectOptions): Client => new Connection(options);
