import type { Clock } from "../../../src/index.ts";
import type { Frame, RelayMessage, Socket } from "../../../src/twilio/index.ts";

/** The next words to play. */
interface Token {
  readonly text: string;
  readonly interruptible: boolean;
}

export interface FakeRelayOptions {
  readonly clock: Clock;
  /** How long a character takes to say, in milliseconds. */
  readonly speed: number;
  /** Called with what the caller hears. */
  readonly onHeard: (text: string) => void;
}

/** One session of ConversationRelay, and the WebSocket it uses. */
export class FakeRelay implements Socket {
  /** Every message it was sent. */
  readonly received: RelayMessage[] = [];
  /** Resolves with what Twilio sends to the `action` when the session is over. */
  readonly ended: Promise<Record<string, string>>;
  #end!: (fields: Record<string, string>) => void;
  readonly #options: FakeRelayOptions;
  readonly #listeners: { readonly type: string; readonly call: (event: { data: unknown }) => void }[] = [];
  #queue: Token[] = [];
  #playing: { readonly since: number; readonly cancel: () => void } | undefined;
  #open = true;

  constructor(options: FakeRelayOptions) {
    this.#options = options;
    this.ended = new Promise((resolve) => this.#end = resolve);
  }

  addEventListener(type: string, call: (event: { data: unknown }) => void): void {
    this.#listeners.push({ type, call });
  }

  /** Your app says something. */
  send(json: string): void {
    if (!this.#open) return;
    const message = JSON.parse(json) as RelayMessage;
    this.received.push(message);
    if (message.type === "end") return this.over({ SessionStatus: "ended", HandoffData: message.handoffData });
    if (message.type !== "text") return;
    if (message.token !== "") this.#queue.push({ text: message.token, interruptible: message.interruptible !== false });
    this.#play();
  }

  /** Your app hangs up. */
  close(): void {
    this.over({ SessionStatus: "failed" });
  }

  /** Sends a message to your app. */
  tell(frame: Frame): void {
    if (this.#open) this.#emit("message", JSON.stringify(frame));
  }

  /** Ends the session, whoever caused it. Anything that hasn't been played by now is dropped. */
  over(fields: Record<string, string>): void {
    if (!this.#open) return;
    this.#stop();
    this.#open = false;
    this.#emit("close", undefined);
    this.#end(fields);
  }

  /** The caller makes a sound. If that interrupts the agent, the rest of what it was going to say isn't played. For the
   * words that were being played, Twilio reports twice how far they got. */
  interrupt(): void {
    const [token] = this.#queue;
    if (token === undefined || !token.interruptible) return;
    const played = this.#stop();
    this.tell({ type: "info", name: "tokensPlayed", value: played });
    this.tell({ type: "interrupt", utteranceUntilInterrupt: played });
  }

  #emit(type: string, data: unknown): void {
    for (const listener of this.#listeners) if (listener.type === type) listener.call({ data });
  }

  #play(): void {
    const [token] = this.#queue;
    if (token === undefined || this.#playing !== undefined) return;
    const { clock, speed, onHeard } = this.#options;
    const cancel = clock.at(clock.now() + token.text.length * speed, () => {
      this.#playing = undefined;
      this.#queue.shift();
      onHeard(token.text);
      this.tell({ type: "info", name: "tokensPlayed", value: token.text });
      this.#play();
    });
    this.#playing = { since: clock.now(), cancel };
  }

  /** Stops, even in the middle of a word, and returns the part of the current words that was played. */
  #stop(): string {
    const [token] = this.#queue;
    let heard = "";
    if (token !== undefined && this.#playing !== undefined) {
      this.#playing.cancel();
      const { clock, speed, onHeard } = this.#options;
      heard = token.text.slice(0, Math.floor((clock.now() - this.#playing.since) / speed));
      if (heard !== "") onHeard(`${heard} …`);
    }
    this.#playing = undefined;
    this.#queue = [];
    return heard;
  }
}
