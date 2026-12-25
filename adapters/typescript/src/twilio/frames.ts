/* The messages of Twilio's ConversationRelay. Each one is a JSON object. */

/** A message from Twilio. */
export type Frame =
  /** The first message. */
  | { readonly type: "setup"; readonly callSid: string; readonly customParameters?: Readonly<Record<string, string>> }
  /** What the caller has said so far. With `last`, they've finished. */
  | { readonly type: "prompt"; readonly voicePrompt: string; readonly last: boolean }
  /** The caller interrupted the agent. This is how much of the utterance was played. Twilio doesn't play the rest of it, or
   * anything that was sent after it. */
  | { readonly type: "interrupt"; readonly utteranceUntilInterrupt: string }
  /** The caller pressed a key. */
  | { readonly type: "dtmf"; readonly digit: string }
  /** With the name "tokensPlayed", the value is the text that was just played. */
  | { readonly type: "info"; readonly name: string; readonly value: unknown }
  | { readonly type: "error"; readonly description: string };

/** A message to Twilio. Unknown fields count as errors, and Twilio ends the connection after ten errors. */
export type Message =
  /** The next words of an utterance. `last` ends it. */
  | { readonly type: "text"; readonly token: string; readonly last: boolean; readonly interruptible?: false }
  | { readonly type: "language"; readonly ttsLanguage: string; readonly transcriptionLanguage: string }
  /** Ends the relay but not the call. Twilio sends `handoffData` to the `action` URL of `connect`. */
  | { readonly type: "end"; readonly handoffData: string };

const text = (x: unknown): string => (typeof x === "string" ? x : "");

/** Parses a message from Twilio. Returns `undefined` if it isn't JSON, or if it's of a type that we don't use. */
export function frameOf(data: unknown): Frame | undefined {
  let frame: Record<string, unknown> | null;
  try {
    frame = JSON.parse(String(data));
  } catch {
    return undefined;
  }
  switch (frame?.["type"]) {
    case "setup":
      return { type: "setup", callSid: text(frame["callSid"]), customParameters: { ...frame["customParameters"] as Record<string, string> } };
    case "prompt":
      return { type: "prompt", voicePrompt: text(frame["voicePrompt"]), last: frame["last"] !== false };
    case "interrupt":
      return { type: "interrupt", utteranceUntilInterrupt: text(frame["utteranceUntilInterrupt"]) };
    case "dtmf":
      return { type: "dtmf", digit: text(frame["digit"]) };
    case "info":
      return { type: "info", name: text(frame["name"]), value: frame["value"] };
    case "error":
      return { type: "error", description: text(frame["description"]) };
  }
  return undefined;
}
