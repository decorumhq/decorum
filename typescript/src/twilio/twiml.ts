import { type Element, element, write } from "./xml.ts";

/*
 * TwiML, the instructions that tell Twilio what to do with a call. `response` turns the other elements in this file into a
 * complete document: `response(say("Goodbye."), hangup())`.
 */

/** The answer to a webhook. Twilio carries out the elements one after the other, and hangs up after the last one. */
export const response = (...verbs: (Element | readonly Element[])[]): string => write(element("Response", {}, ...verbs.flat()));

/** The voice and the speech recognition for a language. For anything you leave out, Twilio uses its default. */
export interface Language {
  /** Such as "en-US". With "multi", Twilio detects the language itself. Only ElevenLabs and Deepgram can do that, so they're
   * the default then. */
  readonly code: string;
  readonly ttsProvider?: "ElevenLabs" | "Google" | "Amazon";
  /** The provider's name for the voice, such as "21m00Tcm4TlvDq8ikWAM-v4". */
  readonly voice?: string;
  readonly transcriptionProvider?: "Deepgram" | "Google";
  /** The model for the speech recognition, such as "nova-3-general". */
  readonly speechModel?: string;
}

export interface ConnectOptions {
  /** The URL of the WebSocket. It starts with `wss:`. */
  readonly url: string;
  /** The URL where Twilio asks what to do next when the connection has ended, for whatever reason. */
  readonly action: string;
  /** Twilio says this at the start, and the caller can't interrupt it. Leave it out if the agent has an `opening`. */
  readonly greeting?: string;
  /** The call begins in the first one, and you can switch to the others. Defaults to US English. */
  readonly languages?: readonly Language[];
  /** Words that the speech recognition may not know, such as names. */
  readonly hints?: readonly string[];
  /** Twilio sends these back in the first message over the WebSocket. */
  readonly parameters?: Readonly<Record<string, string>>;
}

/** The attributes for "multi", which Twilio doesn't accept as a `language`. The providers are set because only these two can do
 * it, and older accounts have other defaults. */
const multilingual = { ttsLanguage: "multi", transcriptionLanguage: "multi", ttsProvider: "ElevenLabs", transcriptionProvider: "Deepgram" };

/** Connects the call to a conversation over a WebSocket. Twilio also listens while the agent is talking, and it reports what
 * was played and which keys were pressed. */
export function connect({ url, action, greeting, languages = [], hints = [], parameters = {} }: ConnectOptions): Element {
  const [{ code, ...sound } = { code: "en-US" }, ...others] = languages;
  return element("Connect", { action }, element("ConversationRelay", {
    url,
    welcomeGreeting: greeting, welcomeGreetingInterruptible: greeting && "none",
    ...(code === "multi" ? multilingual : { language: code }), ...sound,
    hints: hints.map((hint) => hint.replaceAll(",", " ").trim()).filter((hint) => hint !== "").join(",") || undefined,
    interruptible: "any",
    interruptSensitivity: "medium", // At "high", street noise is enough to interrupt the agent.
    ignoreBackchannel: true,
    reportInputDuringAgentSpeech: "any",
    partialPrompts: true,
    dtmfDetection: true,
    events: "tokens-played",
  },
  ...others.map((language) => element("Language", { ...language })),
  ...Object.entries(parameters).map(([name, value]) => element("Parameter", { name, value }))));
}

export interface DialOptions {
  readonly to: string;
  /** The URL where Twilio asks what to do next when the two have finished talking, or if nobody answered. */
  readonly action: string;
  /** How long it rings, in seconds. Defaults to 20. */
  readonly ring?: number;
  /** How long the two can talk, in seconds. After that, Twilio ends the call between them. */
  readonly limit?: number;
  readonly callerId?: string;
  /** The URL where Twilio asks what to do when someone picks up, before the two are connected. See `whisper`. */
  readonly screen?: string;
}

/** Calls a number and connects the caller to whoever picks up. The caller hears it ring. */
export const dial = ({ to, action, ring = 20, limit, callerId, screen }: DialOptions): Element =>
  element("Dial", { action, answerOnBridge: true, timeout: ring, timeLimit: limit, callerId }, element("Number", { url: screen }, to));

export interface WhisperOptions {
  readonly announce?: string;
  /** The text that asks the person to press 1, and the URL that the key is sent to. */
  readonly accept?: { readonly prompt: string; readonly action: string };
}

/** What the person who picks up hears before they're connected to the caller. If they have to press a key, they're asked twice.
 * After that, Twilio hangs up on them, which counts as a no. */
export function whisper({ announce, accept }: WhisperOptions, voice?: SayOptions): Element[] {
  const announcement = announce === undefined ? [] : [say(announce, voice)];
  if (accept === undefined) return announcement;
  const ask = element("Gather", { input: "dtmf", numDigits: 1, action: accept.action }, say(accept.prompt, voice));
  return [...announcement, ask, ask, hangup()];
}

export interface RecordOptions {
  /** The URL where Twilio asks what to do next when the recording has finished. */
  readonly action: string;
  /** The URL that Twilio calls when the recording can be downloaded. */
  readonly done: string;
  /** The maximum length, in seconds. Defaults to 120. */
  readonly seconds?: number;
}

/** Plays a tone and records what the caller says after it. */
export const record = ({ action, done, seconds = 120 }: RecordOptions): Element =>
  element("Record", { action, recordingStatusCallback: done, maxLength: seconds, playBeep: true, trim: "trim-silence" });

export interface SayOptions {
  /** One of Twilio's voices, such as "Polly.Joanna-Neural". */
  readonly voice?: string;
  readonly language?: string;
}

/** Has Twilio say something while no conversation is connected. */
export const say = (text: string, { voice, language }: SayOptions = {}): Element => element("Say", { voice, language }, text);

export const pause = (seconds = 1): Element => element("Pause", { length: seconds });

export const hangup = (): Element => element("Hangup");

/** Rejects the call, so it costs nothing. The caller hears that the number isn't in service, or with `busy` that it's busy. */
export const reject = (busy = false): Element => element("Reject", { reason: busy ? "busy" : undefined });
