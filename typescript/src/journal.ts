import type { Clock, Entry } from "./conversation.ts";
import type { Store } from "./store.ts";

/** Thrown if another server has taken over this conversation. */
export class Elsewhere extends Error {
  constructor() {
    super("another server has taken over this conversation");
  }
}

export interface JournalOptions {
  readonly store: Store;
  /** The id of the conversation. */
  readonly id: string;
  readonly clock: Clock;
  /** How many entries of the log are already stored. Defaults to 0. */
  readonly stored?: number;
  /** How long to retry if the store fails, in milliseconds. Defaults to 5,000, because the user is waiting. */
  readonly patience?: number;
  /** Called with every error from the store, even if the next attempt succeeds. */
  readonly onError?: (error: unknown) => void;
}

/** The longest pause between two attempts, in milliseconds. */
const longestPause = 1000;

/** A `JSON.stringify` replacer that sorts the keys of an object, because some databases return them in a different order. */
const inOrder = (_: string, value: unknown): unknown =>
  value instanceof Object && !Array.isArray(value) ? Object.fromEntries(Object.entries(value).toSorted(([a], [b]) => (a < b ? -1 : 1))) : value;

/**
 * Stores the log of a conversation while it grows. Pass `keep` to `onStep` and `written` to `ready`. Entries that arrive
 * during a write are written together afterwards, so a fast conversation doesn't cause more writes than a slow one.
 */
export class Journal {
  readonly #options: JournalOptions;
  /** The entries that aren't stored yet. */
  readonly #entries: Entry[] = [];
  #stored: number;
  #writing: Promise<void> | undefined;
  /** The error after which nothing else is stored here. */
  #failure: unknown;

  constructor(options: JournalOptions) {
    this.#options = options;
    this.#stored = options.stored ?? 0;
  }

  /** How many entries are known to be stored. */
  get stored(): number {
    return this.#stored;
  }

  /** Stores an entry in the background. */
  keep = (entry: Entry): void => {
    this.#entries.push(entry);
    this.written().catch(() => {}); // Callers of `written` get the error.
  };

  /** Resolves when every entry passed to `keep` so far is stored. If it rejects, with `Elsewhere` or with the error of the
   * store, it rejects every time from then on. */
  written = async (): Promise<void> => {
    const length = this.#stored + this.#entries.length;
    while (this.#stored < length) {
      if (this.#failure !== undefined) throw this.#failure;
      await (this.#writing ??= this.#write().catch((error: unknown) => {
        this.#failure = error;
      }).finally(() => {
        this.#writing = undefined;
      }));
    }
  };

  async #write(): Promise<void> {
    await undefined; // Several entries can arrive at once, so wait for all of them.
    const { store, id, clock, patience = 5000, onError } = this.#options;
    const entries = [...this.#entries];
    const until = clock.now() + patience;
    for (let pause = 50, failed = false; ; pause = Math.min(2 * pause, longestPause)) {
      try {
        if (!(failed && await this.#arrived(entries)) && !await store.append(id, entries, this.#stored)) throw new Elsewhere();
        break;
      } catch (error) {
        if (error instanceof Elsewhere) throw error;
        onError?.(error);
        if (clock.now() + pause > until) throw error;
        failed = true;
        await new Promise<void>((done) => clock.at(clock.now() + pause, done));
      }
    }
    this.#entries.splice(0, entries.length);
    this.#stored += entries.length;
  }

  /** Checks whether the entries were written after all, since a store that fails may still have written them. */
  async #arrived(entries: readonly Entry[]): Promise<boolean> {
    const { log } = await this.#options.store.load(this.#options.id) ?? { log: [] };
    if (log.length === this.#stored) return false;
    const [theirs, ours] = [log.slice(this.#stored), entries].map((some) => JSON.stringify(some, inOrder));
    if (theirs !== ours) throw new Elsewhere();
    return true;
  }
}
