import type { Clock } from "./conversation.ts";

/** A clock for tests that you move forward with `pass`. Everything that's ready runs before the time changes, so tests
 * are exact and don't have to wait. */
export class FakeClock implements Clock {
  #now: number;
  readonly #rounds: number;
  readonly #round: () => Promise<unknown>;
  #timers: { readonly time: number; readonly call: () => void }[] = [];

  /** `round` lets everything that's ready run once, and `rounds` is how many times that happens before the time changes. */
  constructor(now: Date | number = 1_000_000, rounds = 20, round: () => Promise<unknown> = () => new Promise<void>((done) => setImmediate(done))) {
    this.#now = Number(now);
    this.#rounds = rounds;
    this.#round = round;
  }

  now = (): number => this.#now;

  at = (time: number, call: () => void): (() => void) => {
    const timer = { time, call };
    this.#timers.push(timer);
    return () => {
      this.#timers = this.#timers.filter((t) => t !== timer);
    };
  };

  sleep = (ms: number): Promise<void> => new Promise((done) => this.at(this.#now + ms, done));

  /** Moves the time forward by `ms`, and calls the timers that are due on the way, one after another. */
  async pass(ms: number): Promise<void> {
    const end = this.#now + ms;
    await this.#settle();
    for (;;) {
      const next = this.#timers.toSorted((a, b) => a.time - b.time)[0];
      if (next === undefined || next.time > end) break;
      this.#timers = this.#timers.filter((t) => t !== next);
      this.#now = Math.max(this.#now, next.time);
      next.call();
      await this.#settle();
    }
    this.#now = end;
  }

  /** Runs everything that isn't waiting for a timer. */
  async #settle(): Promise<void> {
    for (let i = 0; i < this.#rounds; i++) await this.#round();
  }
}
