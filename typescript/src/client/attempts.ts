import type { Clock } from "../conversation.ts";

/** The first and the longest wait before a retry, in milliseconds. */
const soonest = 500;
const latest = 15_000;

/** Runs the requests of a page, with timeouts and with pauses between retries. */
export class Attempts {
  readonly #clock: Clock;
  readonly #running = new Set<AbortController>();
  /** For each pause that's in progress, a function that ends it. */
  readonly #waiting = new Set<() => void>();
  constructor(clock: Clock) {
    this.#clock = clock;
  }

  /** Runs a request. It's aborted when `patience` milliseconds have passed since it started or last called `listen`. */
  async run<T>(patience: number, send: (request: AbortController, listen: () => void) => Promise<T>): Promise<T> {
    const request = new AbortController();
    let cancel = (): void => {};
    const listen = (): void => {
      cancel();
      cancel = this.#clock.at(this.#clock.now() + patience, () => request.abort());
    };
    listen();
    this.#running.add(request);
    try {
      return await send(request, listen);
    } finally {
      cancel();
      this.#running.delete(request);
    }
  }

  /** Aborts all running requests, for example because the network is gone. */
  giveUp(): void {
    for (const request of this.#running) request.abort();
  }

  /** Waits before a retry, about twice as long after every failure, and for at least `least` milliseconds. The time is partly
   * random, so that not all clients come back at the same moment after a server was down. */
  pause(failures: number, least = 0): Promise<void> {
    const wait = Math.max(least, Math.min(latest, soonest * 2 ** failures) * (0.5 + Math.random() / 2));
    return new Promise((resolve) => {
      const go = (): void => {
        cancel();
        this.#waiting.delete(go);
        resolve();
      };
      const cancel = this.#clock.at(this.#clock.now() + wait, go);
      this.#waiting.add(go);
    });
  }

  /** Ends all pauses, so that everything is retried now. */
  hurry(): void {
    for (const go of [...this.#waiting]) go();
  }
}
