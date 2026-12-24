/*
 * The data that goes between a chat and its page. Everything the server tells the page is an event, and everything the page
 * does is a small request.
 */

/** What an event tells the page. */
export type Happening =
  /** The next words of utterance `id`. */
  | { readonly type: "say"; readonly id: number; readonly text: string }
  /** Utterance `id` is complete. */
  | { readonly type: "close"; readonly id: number }
  /** What the user wrote. `key` is the one that the page sent with the message. */
  | { readonly type: "you"; readonly id: number; readonly text: string; readonly key?: string }
  /** The user answered the question in utterance `id` with a button. */
  | { readonly type: "press"; readonly id: number; readonly yes: boolean }
  /** Utterance `id` is waiting for a yes, so show buttons. If `button` is true, words don't count. If `id` is 0, remove the
   * buttons. */
  | { readonly type: "ask"; readonly id: number; readonly button: boolean }
  /** What the user can pick from now. An empty list means that there's nothing to pick anymore. */
  | { readonly type: "choices"; readonly fact: string; readonly choices: readonly string[] }
  /** Whether the agent is preparing an answer. */
  | { readonly type: "busy"; readonly busy: boolean }
  /** The language of the conversation. Only sent if the agent speaks several. */
  | { readonly type: "language"; readonly language: string }
  /** A person takes over. This is the last event. */
  | { readonly type: "person"; readonly reason: string }
  /** The conversation is over. This is the last event. */
  | { readonly type: "end"; readonly reason: EndReason };

/** How a chat ended. `done`: the agent said goodbye. `gone`: the user ended it. `limit`: it reached its maximum length.
 * `quiet`: the user said nothing for too long. */
export type EndReason = "done" | "gone" | "limit" | "quiet";

/** An event with its number. The numbers start at 1 and have no gaps, so a page that reconnects can ask for everything after
 * the last one it has. */
export type ChatEvent = { readonly n: number } & Happening;

/** What a page sends to open a chat. Anyone can send anything here, so `start` has to check it. */
export interface Opening {
  readonly given?: Readonly<Record<string, unknown>>;
  readonly language?: string;
  readonly metadata?: unknown;
}

/** The response to that. The token only works for this chat, and expires after 24 hours. */
export interface Opened {
  readonly id: string;
  readonly token: string;
}

/** The body of every error response. `code` is for programs and doesn't change. */
export interface Refused {
  readonly error: { readonly code: string; readonly message: string };
}
