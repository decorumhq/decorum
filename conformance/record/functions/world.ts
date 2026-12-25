import { createHash, createHmac } from "node:crypto";
import { random } from "./random.ts";

/*
 * Replaces everything that's different each time a program runs: the time, timers, random numbers and ids. Timers fire in order, without
 * waiting. Signatures are computed at once, because the usual ones come back from another thread at an unpredictable moment.
 */

/** Tuesday, December 22, 2026, 3 PM in UTC. Every case starts then. */
export const start = Date.UTC(2026, 11, 22, 15);

const real = { Date, setImmediate };
const turn = (): Promise<void> => new Promise((done) => real.setImmediate(done));

/** The replaced functions only know one way to be called. */
const only = (found: readonly string[], known: string): void => {
  if (found.join(" ") !== known) throw new Error(`the crypto functions here only do ${known}`);
};

/** How many rounds in a row nothing may be waiting for the next one before the time moves on. */
const rounds = 40;

/** The case itself is broken, so there's nothing to record. */
export class Stuck extends Error {}

export class World {
  now = start;
  #timers: { readonly id: number; readonly time: number; readonly call: () => void }[] = [];
  #ids = 0;
  #random = random(1);
  /** How many calls of `setImmediate` wait for the next round. The fake clock of a rehearsal needs many rounds in a row. */
  #waiting = 0;

  constructor() {
    const { locale, timeZone } = Intl.DateTimeFormat().resolvedOptions();
    if (locale !== "en-US" || timeZone !== "UTC" || !process.version.startsWith("v24.")) {
      throw new Error(`this needs Node 24, LANG=en_US.UTF-8 and TZ=UTC, but it's ${process.version} with ${locale} and ${timeZone}`);
    }
    const world = this;
    class FakeDate extends real.Date {
      constructor(...args: any[]) {
        super(...(args.length === 0 ? [world.now] : args) as [number]);
      }
      static override now = (): number => world.now;
    }
    const later = (call: (...args: unknown[]) => void, ms = 0, ...args: unknown[]) => {
      const id = ++world.#ids;
      world.#timers.push({ id, time: world.now + Math.max(0, Number(ms) || 0), call: () => call(...args) });
      return Object.assign(Object(id) as object, { unref() {}, ref() {}, hasRef: () => true });
    };
    const never = (timer: unknown): void => void (world.#timers = world.#timers.filter(({ id }) => id !== Number(timer)));
    const replace = (name: string, value: unknown) => Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
    replace("Date", FakeDate);
    replace("setTimeout", later);
    replace("clearTimeout", never);
    replace("setImmediate", (call: (...args: unknown[]) => void, ...args: unknown[]) => {
      world.#waiting++;
      return real.setImmediate(() => { world.#waiting--; call(...args); });
    });
    replace("performance", { timeOrigin: 0, now: () => world.now });
    replace("crypto", {
      randomUUID: () => `00000000-0000-4000-8000-${String(++world.#ids).padStart(12, "0")}`,
      subtle: {
        importKey: async (format: string, key: Uint8Array, { name, hash }: { name: string; hash: string }, _: boolean, uses: string[]) => (only([format, name, hash, ...uses], "raw HMAC SHA-256 sign"), key),
        sign: async (name: string, key: Uint8Array, data: Uint8Array) => (only([name], "HMAC"), bytesOf(createHmac("sha256", key).update(data).digest())),
        digest: async (name: string, data: Uint8Array) => (only([name], "SHA-256"), bytesOf(createHash("sha256").update(data).digest())),
      },
    });
    Math.random = () => this.#random.below(2 ** 32) / 2 ** 32;
  }

  /** Forgets everything, so that a case doesn't depend on the ones before it. */
  reset(now = start): void {
    this.now = now;
    this.#timers = [];
    this.#ids = 0;
    this.#random = random(1);
  }

  /** Milliseconds since the start of the case. */
  get at(): number {
    return this.now - start;
  }

  after = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));

  /** Lets everything run that isn't waiting for a timer. */
  async settle(): Promise<void> {
    for (let quiet = 0; quiet < rounds; quiet = this.#waiting > 0 ? 0 : quiet + 1) await turn();
  }

  /** Moves the time from timer to timer until the work is done. */
  async run<T>(work: Promise<T>, patience = 100 * 24 * 60 * 60_000): Promise<T> {
    let over = false;
    work.then(() => (over = true), () => (over = true));
    const end = this.now + patience;
    for (let idle = 0; !over;) {
      await this.settle();
      if (over) break;
      const next = this.#timers.toSorted((a, b) => a.time - b.time || a.id - b.id)[0];
      if (next === undefined ? ++idle > 50 : next.time > end) throw new Stuck("nothing can happen anymore, and the work isn't done");
      if (next === undefined) continue;
      this.#timers = this.#timers.filter((timer) => timer !== next);
      this.now = Math.max(this.now, next.time);
      next.call();
      idle = 0;
    }
    return work;
  }
}

const bytesOf = (buffer: Buffer): ArrayBuffer => new Uint8Array(buffer).buffer as ArrayBuffer;
