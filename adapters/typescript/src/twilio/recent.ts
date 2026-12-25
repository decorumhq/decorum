/** Twilio doesn't send requests about anything that's older. */
const hour = 60 * 60_000;

/** A map that keeps its entries for an hour. Older ones are deleted when a new one is added. */
export class Recent<T> {
  readonly #now: () => number;
  /** Oldest first. */
  readonly #things = new Map<string, { readonly thing: T; readonly since: number }>();

  constructor(now: () => number) {
    this.#now = now;
  }

  get(key: string): T | undefined {
    return this.#things.get(key)?.thing;
  }

  set(key: string, thing: T): void {
    for (const [old, { since }] of this.#things) {
      if (this.#now() - since < hour) break;
      this.#things.delete(old);
    }
    this.#things.set(key, { thing, since: this.#now() });
  }

  delete(key: string): void {
    this.#things.delete(key);
  }
}
