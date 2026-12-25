import { type ConversationOptions, systemClock } from "../conversation.ts";
import type { Agent } from "../define.ts";
import { among, type Words } from "../languages.ts";
import { memoryStore, type Settings, type Store } from "../store.ts";
import type { TransferOptions } from "../transfer.ts";
import { Calls } from "./calls.ts";
import type { Caller, Ended } from "./host.ts";
import { Recent } from "./recent.ts";
import { connect, type Handshake, type Socket } from "./socket.ts";
import * as twiml from "./twiml.ts";
import { serve } from "./webhooks.ts";
import type { Element } from "./xml.ts";

export interface PhoneOptions extends Pick<ConversationOptions, "model" | "reader" | "clock" | "onError"> {
  /** The URL where Twilio reaches the handler, such as "https://example.com/phone". It has to be exact, because it's part of what
   * Twilio signs. In the settings of your number, enter "https://example.com/phone/voice" for incoming calls, and
   * "https://example.com/phone/status" for status changes. */
  readonly url: string;
  /** The auth token of your Twilio account. Twilio signs its requests with it. Pass several while you're replacing one. */
  readonly authToken: string | readonly string[];
  /** The voice and the speech recognition for each language that the agent speaks. Defaults to US English, with Twilio's default
   * voice for it. */
  readonly languages?: readonly twiml.Language[];
  /** Words that the speech recognition may not know, such as names. */
  readonly hints?: readonly string[];
  /** Called before a call is answered. Returns how the call begins, or rejects it. */
  readonly start?: (caller: Caller) => Start | Promise<Start>;
  /** The maximum length of a call, in minutes. Defaults to 30. */
  readonly minutes?: number;
  /** What the agent says when a call reaches that length. Can be one text for each of its languages. */
  readonly goodbye?: Words;
  /** Who to call if the agent hands over to a person. Required for an agent with `human: true`. */
  readonly person?: TransferOptions;
  /** Lets callers leave a message if the agent can't talk with them. Without it, they hear the `apology`. */
  readonly voicemail?: VoicemailOptions;
  readonly apology?: string;
  /** The voice for announcements, the voicemail greeting and the apology. Defaults to the first of the `languages`. */
  readonly say?: twiml.SayOptions;
  /** Where calls are stored, so that another server can continue them if this one goes down. Defaults to the server's memory. */
  readonly store?: Store;
  /** Called once for each call, when it's over and all of its work is finished. */
  readonly onEnd?: (ended: Ended) => unknown;
}

/** How a call begins. */
export interface Start extends Settings, Pick<ConversationOptions, "given" | "language"> {
  /** Rejects the call. With `true`, the caller hears that the number isn't in service, and with "busy" that it's busy. */
  readonly reject?: true | "busy";
}

export interface VoicemailOptions {
  /** Said before the tone. */
  readonly greeting: string;
  /** The maximum length of a message, in seconds. Defaults to 120. */
  readonly seconds?: number;
  /** Called with each message. If it fails, Twilio tries again, up to three times. */
  readonly onMessage: (message: Message) => unknown;
}

export interface Message {
  readonly caller: Caller;
  /** The URL of the recording. To download it, you need your account SID and auth token, unless you've turned that off at
   * Twilio. */
  readonly url: string;
  readonly seconds: number;
}

/** Handles the requests that Twilio makes about your calls. */
export interface PhoneHandler {
  (request: Request): Promise<Response>;
  /** Takes the WebSocket of a call and the request that opened it: `sockets.on("connection", handler.upgrade)`. */
  readonly upgrade: (socket: Socket, request: Handshake) => void;
  /** Sets a `given` fact during a call. `undefined` takes it back. `id` is the `CallSid`. */
  tell(id: string, fact: string, value: unknown): Promise<void>;
}

/** Added to a URL, this makes Twilio repeat a request that failed, up to three times. */
const retry = "#rc=3&rp=5xx,ct,rt";

/** Puts an agent on the phone. Returns a function that answers Twilio's requests about the calls to your number. */
export function phone(agent: Agent, options: PhoneOptions): PhoneHandler {
  const {
    authToken, model, reader, clock = systemClock, store = memoryStore({ now: clock.now }), person, voicemail, start, onEnd,
    languages = [{ code: "en-US" }], hints = [], minutes = 30,
    goodbye = "I'm sorry, but our time is up. Goodbye.", apology = "I'm sorry, something is wrong on our side. Please call again later.",
    onError = (error, where) => console.error(`decorum: error while ${where}:`, error),
  } = options;
  if (agent.spec.human && person === undefined) {
    throw new Error('decorum: this agent can hand over to a person, so set the number to call: `person: { to: "+1…" }`');
  }
  const codes = languages.map(({ code }) => code);
  const mute = codes.includes("multi") ? [] : (agent.options.languages ?? []).filter((spoken) => among(codes, spoken) === undefined);
  if (mute.length > 0) throw new Error(`decorum: this agent also speaks ${mute.join(", ")}, so add a voice for each language: \`languages: [{ code: "en-US" }, { code: "es-US" }]\``);
  const say = options.say ?? (codes[0] === "multi" ? {} : { language: codes[0]! });
  const base = options.url.replace(/\/+$/, "");
  const socketUrl = `${base.replace(/^http/, "ws")}/relay`;
  const at = (name: string, query: Readonly<Record<string, string>> = {}): string => {
    const search = new URLSearchParams(query).toString();
    return `${base}/${name}${search && `?${search}`}`;
  };

  const failure = (): Element[] => {
    if (voicemail === undefined) return [twiml.say(apology, say), twiml.hangup()];
    const { greeting, seconds } = voicemail;
    const record = twiml.record({ action: at("done"), done: at("recording") + retry, ...(seconds !== undefined && { seconds }) });
    return [twiml.say(greeting, say), record, twiml.hangup()];
  };
  const calls = new Calls(agent, {
    model, ...(reader && { reader }), store, clock, languages, hints, say, longest: minutes * 60_000, goodbye, person,
    at, socketUrl, failure, onError,
    onEnd: (ended) => void Promise.resolve(ended).then(onEnd).catch((error: unknown) => onError(error, "reporting the end of a call")),
  });
  /** The callers of the last hour, so that we still know who left a message if the store is down. */
  const callers = new Recent<Caller>(clock.now);

  const answer = serve({
    voice: {
      key: ({ form }) => form.get("CallSid"),
      fallback: failure,
      async answer({ form }) {
        const caller = callerOf(form);
        callers.set(caller.id, caller);
        const known = await calls.find(caller.id);
        if (known !== undefined) return known.connect();
        // Our own transfer was forwarded back to us. If we answered, the caller would be talking to the agent again, and that
        // could repeat forever. If we reject the call as busy, the transfer fails, and the caller goes back to the agent.
        if (calls.isOurs(caller)) return [twiml.reject(true)];
        const { reject, ...beginning } = await start?.(caller) ?? {};
        if (reject !== undefined) return [twiml.reject(reject === "busy")];
        return (await calls.create(caller, beginning)).connect();
      },
    },
    /** A relay or a transfer has ended. */
    next: {
      key: ({ query }) => query.get("step"),
      fallback: failure,
      async answer({ form }) {
        const call = await calls.find(textIn(form, "CallSid"), form.has("DialCallStatus"));
        if (call === undefined) throw new Error("Twilio asked about a call that isn't in the store");
        return call.next(form);
      },
    },
    /** The person that a caller is being transferred to has picked up, or has pressed a key. */
    screen: {
      fallback: () => [twiml.hangup()],
      answer: async ({ form, query }) => (await calls.find(textIn(query, "call"), true))?.screen(form.get("Digits")) ?? [twiml.hangup()],
    },
    /** The caller has left a message. */
    done: { answer: async () => [twiml.hangup()] },
    /** The recording of the message can be downloaded. */
    recording: {
      key: ({ form }) => form.get("RecordingSid"),
      async answer({ form }) {
        const id = textIn(form, "CallSid");
        const caller = callers.get(id) ?? (await store.load(id))?.about.metadata as Caller | undefined ?? { id, from: "", to: "" };
        await voicemail?.onMessage({ caller, url: textIn(form, "RecordingUrl"), seconds: Number(form.get("RecordingDuration")) });
        return [];
      },
    },
    /** The status of the call has changed. We only need to know when the call has ended. */
    status: {
      async answer({ form }) {
        const going = ["queued", "initiated", "ringing", "in-progress"].includes(textIn(form, "CallStatus"));
        if (!going) (await calls.find(textIn(form, "CallSid")))?.gone();
        return [];
      },
    },
  }, { base, authToken, clock, onError });

  return Object.assign(answer, {
    upgrade: (socket: Socket, request: Handshake) => connect(socket, request, {
      url: socketUrl, authToken, clock, onError, open: async (id, secret, send) => (await calls.find(id))?.open(secret, send),
    }),
    async tell(id: string, fact: string, value: unknown) {
      const call = await calls.find(id);
      if (call === undefined) throw new Error(`decorum: there's no call ${id}`);
      call.tell(fact, value);
    },
  });
}

const textIn = (fields: URLSearchParams, name: string): string => fields.get(name) ?? "";

function callerOf(form: URLSearchParams): Caller {
  const forwardedFrom = form.get("ForwardedFrom");
  return { id: textIn(form, "CallSid"), from: textIn(form, "From"), to: textIn(form, "To"), ...(forwardedFrom && { forwardedFrom }) };
}
