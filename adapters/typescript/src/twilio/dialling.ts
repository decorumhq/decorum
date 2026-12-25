import type { TransferOptions } from "../transfer.ts";
import type { Refusal } from "./acts.ts";
import type { Caller, Host } from "./host.ts";
import * as twiml from "./twiml.ts";
import type { Element } from "./xml.ts";

/** How long the caller can talk with the person who took the call, in seconds. */
const longest = 2 * 60 * 60;

/** A transfer in progress: a person is being called for the caller, or is already talking with them. */
export class Dialling {
  readonly settle: (refusal: Refusal) => void;
  /** Whether that person has picked up, and has pressed 1 if they had to. */
  taken = false;
  readonly #caller: Caller;
  readonly #host: Host;
  /** Who is being called. It's missing if another server started the transfer and then went down. */
  readonly #transfer: TransferOptions | undefined;

  constructor(caller: Caller, host: Host, settle: (refusal: Refusal) => void, transfer?: TransferOptions) {
    this.#caller = caller;
    this.#host = host;
    this.settle = settle;
    this.#transfer = transfer;
  }

  /** Returns the instruction to call the person, or `undefined` if we don't know who it is. Twilio asks `action` what to do
   * afterwards. */
  ring(action: string): Element | undefined {
    if (this.#transfer === undefined) return undefined;
    const { to, ring, callerId } = this.#transfer;
    return twiml.dial({
      to, ...(ring !== undefined && { ring }), ...(callerId !== undefined && { callerId }), action, screen: this.#screen, limit: longest,
    });
  }

  /** What the person hears after picking up, or after pressing `key` if they were asked to. */
  screen(key: string | null): Element[] {
    if (this.#transfer === undefined) return [twiml.hangup()];
    const { announce, accept = false } = this.#transfer;
    const { say } = this.#host;
    if (accept !== false && key === null) {
      const prompt = accept === true ? "Press 1 to take the call." : accept;
      return twiml.whisper({ ...(announce !== undefined && { announce }), accept: { prompt, action: this.#screen } }, say);
    }
    if (accept !== false && key !== "1") return [twiml.hangup()];
    this.taken = true;
    return accept === false && announce !== undefined ? twiml.whisper({ announce }, say) : [];
  }

  /** Whether an incoming call is this transfer, because the person's phone forwards it to our number. Such a call comes from
   * the number that we've shown them, or from their own. `forwardedFrom` alone isn't enough, because they may forward every
   * call to us that they don't answer. */
  returnsAs({ from, forwardedFrom }: Caller): boolean {
    if (this.#transfer === undefined || this.taken) return false;
    const { to, callerId = this.#caller.from } = this.#transfer;
    // Two callers can both be "anonymous", so without a real number, the forwarding phone has to match as well.
    return from === to || (from === callerId && (from.startsWith("+") || forwardedFrom === to));
  }

  get #screen(): string {
    return this.#host.at("screen", { call: this.#caller.id });
  }
}

export const hungUp = "they hung up";

/** Why nobody took the call, by the `DialCallStatus` that Twilio sends. */
const refusals: Readonly<Record<string, string>> = {
  "no-answer": "nobody answered",
  busy: "the line was busy",
  completed: "they did not take the call", // The person or their voicemail picked up, but didn't press 1.
};

export const refusalIn = (form: URLSearchParams): string => refusals[form.get("DialCallStatus")!] ?? "the call could not be connected";
