import { type Clock, systemClock } from "../../../src/index.ts";
import type { Frame, PhoneHandler, RelayMessage } from "../../../src/twilio/index.ts";
import { signatureOf } from "../../../src/twilio/signature.ts";
import { FakeRelay } from "./relay.ts";
import { readTwiml, type Verb } from "./twiml.ts";

/*
 * The parts of Twilio that a phone line needs, all on your own computer. It calls the webhooks, does what they respond,
 * and speaks the protocol of the relay. Speech is plain text here, but it takes time like real speech.
 */

/** Someone who can be called. */
export interface Callee {
  /** With "hangs up", they pick up first and hear the announcement. */
  readonly when: "answers" | "hangs up" | "busy" | "no-answer" | "failed";
  /** The key they press if they're asked to. */
  readonly presses?: string;
  /** How long they talk to the caller, in milliseconds. */
  readonly talks?: number;
}

export interface LineOptions {
  /** The handler, and the `url` and `authToken` that `phone` was given for it. */
  readonly handler: PhoneHandler;
  readonly url: string;
  readonly authToken: string;
  readonly from?: string;
  readonly to?: string;
  /** Who can be called, by number. Nobody answers at any other number. */
  readonly callees?: Readonly<Record<string, Callee>>;
  /** The message that the caller leaves on voicemail. */
  readonly message?: string;
  /** Sends every request twice, as Twilio may do when a response gets lost. */
  readonly twice?: boolean;
  readonly clock?: Clock;
  /** How long a character takes to say, in milliseconds. */
  readonly speed?: number;
  readonly onSound?: (sound: Sound) => void;
}

/** Something that was heard. For `callee` it's the announcement. Everything else is what the caller hears and says. */
export interface Sound {
  /** Milliseconds since the call began. */
  readonly at: number;
  readonly who: "agent" | "twilio" | "caller" | "callee" | "-";
  readonly text: string;
}

/** A webhook that was called, and its response. */
export interface Asked {
  readonly name: string;
  readonly status: number;
  readonly twiml: string;
}

const sid = (prefix: string): string => prefix + crypto.randomUUID().replaceAll("-", "");

/** One phone call. */
export class FakeCall {
  readonly sid = sid("CA");
  readonly heard: Sound[] = [];
  readonly asked: Asked[] = [];
  readonly messages: RelayMessage[][] = [];
  over = false;
  readonly #options: LineOptions;
  readonly #clock: Clock;
  readonly #speed: number;
  readonly #start: number;
  #relay: FakeRelay | undefined;

  constructor(options: LineOptions) {
    this.#options = options;
    this.#clock = options.clock ?? systemClock;
    this.#speed = options.speed ?? 60;
    this.#start = this.#clock.now();
  }

  get transcript(): string {
    return this.heard.map(({ who, text }) => `${who}: ${text}`).join("\n");
  }

  /** Starts the call, and resolves after someone has hung up. */
  async ring(): Promise<void> {
    await this.#ask(this.#address("voice"), { CallStatus: "ringing" });
  }

  /* What the caller does. */

  async says(text: string): Promise<void> {
    this.#hear("caller", text);
    this.tell({ type: "prompt", voicePrompt: text.split(" ")[0]!, last: false });
    this.#relay?.interrupt();
    await this.#sleep(text.length * this.#speed);
    this.tell({ type: "prompt", voicePrompt: text, last: true });
  }

  async presses(keys: string): Promise<void> {
    this.#hear("caller", `(presses ${keys})`);
    for (const digit of keys) {
      this.tell({ type: "dtmf", digit });
      this.#relay?.interrupt();
      await this.#sleep(200);
    }
  }

  async hangsUp(): Promise<void> {
    if (this.over) return;
    this.#finish("the caller hangs up");
    this.#relay?.over({ CallStatus: "completed", SessionStatus: "completed" });
    await this.post(this.#address("status"), { CallStatus: "completed" });
  }

  /** The connection between Twilio and your app breaks. The caller is still there. */
  drops(): void {
    this.#hear("-", "the connection breaks");
    this.#relay?.over({ SessionStatus: "failed" });
  }

  /** Sends a message over the WebSocket, as Twilio does. */
  tell(frame: Frame): void {
    this.#relay?.tell(frame);
  }

  /* What Twilio does. */

  #address(webhook: string): string {
    return `${this.#options.url}/${webhook}`;
  }

  #sleep(ms: number): Promise<void> {
    return new Promise((done) => this.#clock.at(this.#clock.now() + ms, done));
  }

  #hear(who: Sound["who"], text: string): void {
    const sound = { at: this.#clock.now() - this.#start, who, text: text.trim() };
    this.heard.push(sound);
    this.#options.onSound?.(sound);
  }

  #finish(why: string): void {
    this.over = true;
    this.#hear("-", why);
  }

  /** Calls a webhook and returns its response. */
  async post(url: string, fields: Readonly<Record<string, string>>): Promise<string> {
    const { handler, authToken, from: From = "+15550100", to: To = "+15550199", twice = false } = this.#options;
    const [address = ""] = url.split("#");
    const form = new URLSearchParams({ CallSid: this.sid, CallStatus: "in-progress", From, To, ...fields });
    const headers = { "x-twilio-signature": await signatureOf(address, form, authToken) };
    const send = async (tries: number): Promise<string> => {
      const response = await handler(new Request(address, { method: "POST", headers, body: new URLSearchParams(form) }));
      const twiml = await response.text();
      this.asked.push({ name: new URL(address).pathname.split("/").at(-1)!, status: response.status, twiml });
      // The URL can say how often Twilio should try again.
      return response.status >= 500 && tries > 0 ? send(tries - 1) : twiml;
    };
    const tries = Number(/#rc=(\d)/.exec(url)?.[1] ?? 0);
    const [answer] = await Promise.all([send(tries), twice ? send(tries) : ""]);
    return answer;
  }

  /** Calls a webhook and does what it says. */
  async #ask(url: string, fields: Readonly<Record<string, string>>): Promise<void> {
    for (const verb of readTwiml(await this.post(url, fields))) {
      if (this.over) return;
      const { action = "", length = "1" } = verb.attributes;
      switch (verb.name) {
        case "Say":
          this.#hear("twilio", verb.text);
          await this.#sleep(verb.text.length * this.#speed);
          break;
        case "Pause":
          await this.#sleep(Number(length) * 1000);
          break;
        case "Connect":
          return this.#ask(action, await this.#connect(verb.children[0]!));
        case "Dial":
          return this.#dial(verb);
        case "Record":
          return this.#record(verb);
        case "Reject":
          return this.#finish("the call is rejected");
        case "Hangup":
          return this.#hangup();
        default:
          throw new Error(`the mock of Twilio doesn't support <${verb.name}>`);
      }
    }
    if (!this.over) await this.#hangup();
  }

  async #hangup(): Promise<void> {
    this.#finish("the call ends");
    await this.post(this.#address("status"), { CallStatus: "completed" });
  }

  /** Resolves with the fields for the `action` once the session is over. */
  async #connect({ attributes, children }: Verb): Promise<Record<string, string>> {
    const relay = new FakeRelay({ clock: this.#clock, speed: this.#speed, onHeard: (text) => this.#hear("agent", text) });
    this.#relay = relay;
    this.messages.push(relay.received);
    const url = attributes["url"]!;
    this.#options.handler.upgrade(relay, { headers: { "x-twilio-signature": await signatureOf(url, undefined, this.#options.authToken) } });
    const parameters = children.filter((child) => child.name === "Parameter").map(({ attributes: a }) => [a["name"]!, a["value"]!]);
    relay.tell({ type: "setup", callSid: this.sid, customParameters: Object.fromEntries(parameters) });
    const fields = await relay.ended;
    this.#relay = undefined;
    return { SessionId: sid("VX"), ...fields };
  }

  async #dial({ attributes, children }: Verb): Promise<void> {
    const { action = "", timeout = "30" } = attributes;
    const [number] = children;
    const { when, presses, talks = 5000 }: Callee = this.#options.callees?.[number!.text] ?? { when: "no-answer" };
    this.#hear("-", `ringing ${number!.text}`);
    await this.#sleep(when === "no-answer" ? Number(timeout) * 1000 : 2000);
    if (this.over) return;
    const picksUp = when === "answers" || when === "hangs up";
    const result = { DialCallSid: sid("CA"), DialCallStatus: picksUp ? "completed" : when, DialBridged: "false" };
    if (picksUp && await this.#screen(number!.attributes["url"], presses) && when === "answers") {
      this.#hear("-", "the two are connected");
      await this.#sleep(talks);
      if (this.over) return;
      result.DialBridged = "true";
    }
    if (!this.over) await this.#ask(action, result);
  }

  /** Tells the person who picked up what the call is about. Resolves with whether to connect them. */
  async #screen(url: string | undefined, presses: string | undefined, fields: Readonly<Record<string, string>> = {}): Promise<boolean> {
    if (url === undefined) return true;
    const hear = async (verb: Verb): Promise<void> => {
      this.#hear("callee", verb.text);
      await this.#sleep(verb.text.length * this.#speed);
    };
    for (const verb of readTwiml(await this.post(url, { CallSid: sid("CA"), ParentCallSid: this.sid, ...fields }))) {
      if (this.over || verb.name === "Hangup") return false;
      if (verb.name === "Say") await hear(verb);
      if (verb.name !== "Gather") continue;
      for (const said of verb.children) await hear(said);
      if (presses !== undefined) return this.#screen(verb.attributes["action"], undefined, { Digits: presses });
      await this.#sleep(5000);
    }
    return !this.over;
  }

  async #record({ attributes }: Verb): Promise<void> {
    const { message = "Please call me back." } = this.#options;
    this.#hear("-", "(a tone)");
    this.#hear("caller", message);
    await this.#sleep(message.length * this.#speed);
    const recording = { RecordingSid: sid("RE"), RecordingUrl: `https://api.twilio.com/recordings/${this.sid}`, RecordingDuration: "4" };
    await this.#ask(attributes["action"]!, recording);
    await this.post(attributes["recordingStatusCallback"]!, { ...recording, RecordingStatus: "completed" });
  }
}
