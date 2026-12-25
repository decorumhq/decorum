import { type Clock, Conversation, type ConversationOptions, type Entry } from "../conversation.ts";
import * as core from "../core/index.ts";
import type { Agent } from "../define.ts";
import { Journal } from "../journal.ts";
import type { About, Settings, Store, Stored } from "../store.ts";
import type { ChatEvent } from "./events.ts";
import { Feed } from "./feed.ts";

/** How a conversation begins. `given` and `language` end up in the log, and the settings are stored next to it. */
export type Beginning = Settings & Pick<ConversationOptions, "given" | "language">;

export interface Hosting extends Pick<ConversationOptions, "model" | "reader"> {
  readonly store: Store;
  readonly clock: Clock;
  /** How long a chat stays in memory when nobody is connected to it, in milliseconds. */
  readonly idle: number;
  readonly onError: (error: unknown, where: string) => void;
  readonly handoff: (chat: HandedOver, reason: string) => void;
  /** Called when a chat has been removed from this server's memory. */
  readonly onLeave: (chat: LiveChat) => void;
}

/** A chat that a person has to take over. `transcript(spec, log)` returns what was said. */
export interface HandedOver {
  readonly id: string;
  /** The `metadata` that `start` returned. */
  readonly metadata?: unknown;
  readonly spec: core.Agent;
  readonly log: readonly Entry[];
}

/** Thrown if the chat isn't in this server's memory anymore. If you look it up again, it's loaded from the store. */
export class Left extends Error {
  constructor() {
    super("decorum: this server has released the chat, because another server continued it or it couldn't be stored. Try again");
  }
}

/**
 * A chat in the memory of this server. Its log is stored as it grows, and pages only get events that are based on what is
 * stored. So all servers agree on which event has number `n`, and if this server goes down, another one can continue.
 */
export class LiveChat {
  readonly id: string;
  readonly about: About;
  readonly #talk: Conversation;
  readonly #host: Hosting;
  readonly #journal: Journal;
  readonly #feed: Feed;
  /** Entries that aren't stored yet, so pages haven't been told about them. Each one comes with the state after it. */
  readonly #unshown: { readonly entry: Entry; readonly state: core.State }[] = [];
  /** How many entries of the log the pages have been told about. */
  #shown: number;
  #left = false;
  /** The callbacks of the connected pages. */
  readonly #pages = new Set<() => void>();
  #cancelRest: (() => void) | undefined;

  /** Begins a chat, or continues it if there is a log. */
  constructor(agent: Agent, id: string, { about, log }: Stored, host: Hosting, beginning: Beginning = {}) {
    this.id = id;
    this.about = about;
    this.#host = host;
    this.#shown = log.length;
    const { model, reader, clock, store, onError } = host;
    this.#journal = new Journal({ store, id, clock, stored: log.length, onError: (error) => onError(error, "storing a chat") });
    const options: ConversationOptions = {
      ...about.settings, ...beginning, id, model, ...(reader && { reader }), clock, onError,
      // Pages get their events from the feed, and report what they have shown. There's nothing to interrupt.
      output: { say() {}, hush() {}, handoff: (reason) => this.#handOver(reason) },
      // This rejects once the chat has left this server. No new work is started here then, because the server that continues the
      // chat does that.
      ready: () => this.#written(),
      onStep: (entry, state) => this.#keep(entry, state),
    };
    this.#talk = log.length > 0 ? Conversation.resume(agent, log, options) : new Conversation(agent, options);
    this.#feed = new Feed(this.#talk.spec);
    for (const entry of log) this.#feed.take(entry);
    this.#rest();
  }

  /** The events that pages can have by now. */
  get events(): readonly ChatEvent[] {
    return this.#feed.events;
  }

  /** Whether there will be no more events from here, because the conversation is over or continues on another server. */
  get closed(): boolean {
    const last = this.events.at(-1)?.type;
    return this.#left || last === "end" || last === "person";
  }

  /** Does something in the conversation, and resolves once everything that has happened by then is stored. */
  async take(action: (talk: Conversation) => void): Promise<void> {
    if (this.#left) throw new Left();
    action(this.#talk);
    await this.#written();
  }

  /** Calls back whenever `events` or `closed` may have changed. Returns a function that stops this. */
  watch(page: () => void): () => void {
    this.#pages.add(page);
    return () => {
      this.#pages.delete(page);
      this.#rest();
    };
  }

  #handOver(reason: string): void {
    const { spec, log } = this.#talk;
    this.#host.handoff({ id: this.id, metadata: this.about.metadata, spec, log }, reason);
  }

  #tell(): void {
    for (const page of [...this.#pages]) page();
  }

  #keep(entry: Entry, state: core.State): void {
    if (this.#left) return;
    this.#unshown.push({ entry, state });
    this.#journal.keep(entry);
    this.#written().catch(() => {}); // The error goes to whoever is waiting for `#written`.
    this.#rest();
  }

  /** Resolves once everything that has happened by now is stored, and tells the pages about it. Rejects if the chat has left this
   * server. */
  async #written(): Promise<void> {
    await this.#journal.written().catch(() => this.#leave());
    if (this.#left) throw new Left();
    const news = this.#unshown.splice(0, this.#journal.stored - this.#shown);
    if (news.length === 0) return;
    this.#shown += news.length;
    for (const { entry, state } of news) this.#feed.take(entry, state);
    this.#tell();
  }

  /** Restarts the timer that removes the chat from memory when nobody is using it. */
  #rest(): void {
    this.#cancelRest?.();
    if (this.#left) return;
    const { clock, idle } = this.#host;
    this.#cancelRest = clock.at(clock.now() + idle, () => {
      const { thought, runs, gone, over } = this.#talk.state;
      const working = thought !== null || (gone !== null && !over) || runs.some((r) => clock.now() < core.runDue(r, this.#talk.spec));
      if (this.#pages.size > 0 || this.#unshown.length > 0 || working) this.#rest();
      else this.#leave();
    });
  }

  #leave(): void {
    if (this.#left) return;
    this.#left = true;
    this.#cancelRest?.();
    void this.#talk.end({ atOnce: true }); // The conversation only ends on this server, so that isn't stored.
    this.#tell();
    this.#host.onLeave(this);
  }
}
