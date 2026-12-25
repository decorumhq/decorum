import type { Opened } from "../chat/events.ts";
import type { Client, ConnectOptions, Snapshot } from "../client.ts";
import type { Clock } from "../conversation.ts";
import { Attempts } from "./attempts.ts";
import { drawn, inView, Note, systemClock, watchNetwork } from "./browser.ts";
import { keyOfPress, Screen } from "./screen.ts";
import { accepted, eventsIn, isFinal, Refusal } from "./wire.ts";

/** How long a stream can be silent before we reconnect, in milliseconds. The server sends something every 15 seconds. */
const silence = 40_000;
/** How long the response to a small request may take, in milliseconds. */
const patience = 30_000;

/** Something that the user has done, on its way to the server. */
interface Outgoing {
  readonly what: "messages" | "press" | "heard" | "language" | "end";
  readonly body: Readonly<Record<string, unknown>>;
  /** The key of the message that shows it on the page. */
  readonly key?: string;
}

export class Connection implements Client {
  readonly #options: ConnectOptions;
  readonly #clock: Clock;
  readonly #attempts: Attempts;
  /** Where the browser remembers the chat. */
  readonly #note: Note;
  readonly #screen = new Screen();
  #now: Snapshot = { ...this.#screen.view, status: "connecting", problem: null };
  readonly #listeners = new Set<() => void>();
  #opened: Promise<Opened> | undefined;
  #id: string | null = null;
  /** Aborted when there are no listeners anymore. */
  #following: AbortController | undefined;
  readonly #outbox: Outgoing[] = [];
  #delivering = false;
  #unfolded = true;
  #drawing = false;
  /** The last utterance that we have reported as heard. */
  #heard: number | undefined;

  constructor(options: ConnectOptions) {
    this.#options = options;
    this.#clock = options.clock ?? systemClock;
    this.#attempts = new Attempts(this.#clock);
    this.#note = new Note(`decorum ${options.url}`, options.remember);
  }

  get messages() { return this.#now.messages; }
  get asking() { return this.#now.asking; }
  get choices() { return this.#now.choices; }
  get busy() { return this.#now.busy; }
  get status() { return this.#now.status; }
  get ending() { return this.#now.ending; }
  get problem() { return this.#now.problem; }
  get language() { return this.#now.language; }
  get id() { return this.#id; }
  get seen() { return this.#screen.seen; }

  readonly snapshot = (): Snapshot => this.#now;

  readonly subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    void this.#follow();
    void this.#deliver();
    return () => {
      this.#listeners.delete(listener);
      // Wait a moment first, because a page that renders again may unsubscribe and subscribe right after each other.
      this.#clock.at(this.#clock.now(), () => {
        if (this.#listeners.size > 0) return;
        this.#following?.abort();
        this.#attempts.hurry();
      });
    };
  };

  readonly send = (text: string, seen = this.seen): void => {
    if (text.trim() === "") return;
    const key = Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, "0")).join("");
    this.#screen.write({ key, from: "you", text, state: "sending" });
    this.#post({ what: "messages", key, body: { text, key, ...(seen !== undefined && { seen }) } });
  };

  readonly press = (yes: boolean): void => {
    if (this.asking === null) return;
    const { id } = this.asking;
    const key = keyOfPress(id);
    this.#screen.write({ key, from: "you", text: "", yes, state: "sending" });
    this.#post({ what: "press", key, body: { id, yes } });
  };

  readonly speak = (language: string): void => this.#post({ what: "language", body: { language } });

  readonly end = (): void => this.#post({ what: "end", body: {} });

  readonly show = (visible: boolean): void => {
    this.#unfolded = visible;
    this.#look();
  };

  /** Updates the snapshot, and calls the listeners if something has changed. Anything that hasn't changed stays the same object,
   * so that a page doesn't have to draw it again. */
  #update(status = this.status, problem = this.problem): void {
    const view = this.#screen.view;
    const same = view.messages.length === this.messages.length && view.messages.every((m, i) => m === this.messages[i]);
    const next: Snapshot = { ...view, messages: same ? this.messages : view.messages, status, problem };
    if (Object.entries(next).every(([name, value]) => value === this.#now[name as keyof Snapshot])) return;
    this.#now = next;
    for (const listener of [...this.#listeners]) {
      try {
        listener();
      } catch (error) {
        console.error("decorum: error while showing the chat:", error); // This is no reason to reconnect.
      }
    }
    this.#look();
  }

  get #over(): boolean {
    return this.status === "ended" || this.status === "failed";
  }

  /* Receiving events. */

  /** Follows the events until the conversation is over or there are no listeners. If the connection breaks, it reconnects. */
  async #follow(): Promise<void> {
    if (this.#following?.signal.aborted === false || this.#over) return;
    this.#following = new AbortController();
    const { signal } = this.#following;
    const stop = watchNetwork({
      back: () => {
        this.#attempts.hurry();
        this.#look();
      },
      gone: () => {
        this.#update("offline");
        this.#attempts.giveUp();
      },
    });
    let failures = 0;
    while (!signal.aborted && !this.#over) {
      let wait = 0;
      try {
        await this.#read(signal, () => (failures = 0));
      } catch (error) {
        if (!signal.aborted && isFinal(error)) this.#finish("failed", { code: error.code, message: error.message });
        else if (error instanceof Refusal) wait = error.wait;
      }
      if (signal.aborted || this.#over) break;
      // Connections break all the time, so the page only shows `offline` if reconnecting has failed as well.
      if (failures > 0) this.#update("offline");
      await this.#attempts.pause(failures++, wait);
    }
    stop();
  }

  /** Reads one stream until it ends or can't be used anymore. Calls `alive` with every sign that the server still has the chat. */
  async #read(signal: AbortSignal, alive: () => void): Promise<void> {
    const { id, token } = await this.#enter();
    if (signal.aborted) return;
    await this.#attempts.run(silence, async (request, listen) => {
      const leave = (): void => request.abort();
      signal.addEventListener("abort", leave);
      try {
        const response = await accepted(await this.#fetch(`/${id}/stream`, {
          headers: { authorization: `Bearer ${token}`, "last-event-id": String(this.#screen.last) },
          signal: request.signal, cache: "no-store",
        }));
        this.#update("open");
        let beats = 0;
        for await (const events of eventsIn(response.body!)) {
          listen();
          if (events.length === 0) {
            if (beats++ === 0) continue; // Every stream begins with one, even if the server can't continue the chat.
            // Anything that the server accepts shows up in its stream at once. If something is missing, another server has
            // accepted it, so we have to reconnect.
            if (this.#screen.expecting) return;
          }
          alive();
          for (const event of events) this.#screen.take(event);
          if (this.#screen.ending !== null) return this.#finish("ended");
          this.#update();
        }
      } finally {
        signal.removeEventListener("abort", leave);
        request.abort();
      }
    });
  }

  #finish(status: "ended" | "failed", problem: Snapshot["problem"] = null): void {
    this.#note.remove();
    this.#update(status, problem);
  }

  /** Reports the last complete utterance as heard, once it has been drawn on a page that the user can see. */
  #look(): void {
    const unheard = (): boolean =>
      this.#screen.complete !== this.#heard && this.#following?.signal.aborted === false && this.#unfolded && inView();
    if (this.#drawing || !unheard()) return;
    this.#drawing = true;
    drawn(() => {
      this.#drawing = false;
      if (!unheard()) return;
      this.#heard = this.#screen.complete;
      this.#post({ what: "heard", body: { id: this.#heard } });
    });
  }

  /* Opening the chat. */

  /** Returns the chat that we're connected to. If there is none yet, this opens one. */
  async #enter(): Promise<Opened> {
    const opening = this.#opened ??= this.#open();
    try {
      const opened = await opening;
      this.#id = opened.id;
      return opened;
    } catch (error) {
      if (!isFinal(error)) this.#opened = undefined;
      throw error;
    }
  }

  async #open(): Promise<Opened> {
    const { id, token, start = {} } = this.#options;
    if (id !== undefined && token !== undefined) return { id, token };
    const kept = this.#note.read();
    if (kept !== null) {
      const remembered = JSON.parse(kept) as Opened;
      if (await this.#exists(remembered)) return remembered;
      this.#note.remove();
    }
    const opened = await (await this.#ask("", start)).json() as Opened;
    this.#note.write(JSON.stringify(opened));
    return opened;
  }

  /** Whether the server still accepts requests for a chat. It reports utterance 0 as heard, which doesn't exist, so this changes
   * nothing. */
  async #exists({ id, token }: Opened): Promise<boolean> {
    try {
      await this.#ask(`/${id}/heard`, { id: 0 }, token);
      return true;
    } catch (error) {
      if (isFinal(error)) return false;
      throw error;
    }
  }

  /* Sending requests. */

  #post(outgoing: Outgoing): void {
    this.#outbox.push(outgoing);
    this.#update();
    void this.#deliver();
  }

  /** Sends the requests in the outbox one after the other, so that they arrive in the right order. A request that gets no
   * response is sent again as long as there are listeners. That's safe, because the server counts everything only once. */
  async #deliver(): Promise<void> {
    if (this.#delivering) return;
    this.#delivering = true;
    let failures = 0;
    for (let next = this.#outbox[0]; next !== undefined; next = this.#outbox[0]) {
      const { what, body, key = "" } = next;
      try {
        const { id, token } = await this.#enter();
        await this.#ask(`/${id}/${what}`, body, token);
        this.#screen.sent(key);
      } catch (error) {
        if (!isFinal(error)) {
          if (this.#listeners.size === 0) break;
          await this.#attempts.pause(failures++, error instanceof Refusal ? error.wait : 0);
          continue;
        }
        this.#screen.refuse(key, error.code);
      }
      failures = 0;
      this.#outbox.shift();
      this.#update();
    }
    this.#delivering = false;
  }

  /** Sends a small request, and fails if there's no response within `patience`. */
  #ask(path: string, body: unknown, token?: string): Promise<Response> {
    const text = JSON.stringify(body);
    return this.#attempts.run(patience, async ({ signal }) => accepted(await this.#fetch(path, {
      method: "POST", body: text, signal,
      keepalive: text.length < 20_000, // It still arrives if the user leaves the page now. Browsers allow this up to 64 kB.
      headers: { "content-type": "application/json", ...(token !== undefined && { authorization: `Bearer ${token}` }) },
    })));
  }

  #fetch(path: string, init: RequestInit): Promise<Response> {
    return (this.#options.fetch ?? fetch)(this.#options.url + path, init);
  }
}
