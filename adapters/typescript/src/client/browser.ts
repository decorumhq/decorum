import type { Clock } from "../conversation.ts";

/** The parts of a browser that we use. Other environments may not have them. */
interface Browser extends Partial<Listening> {
  readonly document?: Listening & { readonly visibilityState: string };
  requestAnimationFrame?(call: () => void): void;
}
interface Listening {
  addEventListener(name: string, listener: () => void): void;
  removeEventListener(name: string, listener: () => void): void;
}
const browser = globalThis as unknown as Browser;

/** The time of this computer. */
export const systemClock: Clock = {
  now: () => Date.now(),
  at(time, call) {
    const timer = setTimeout(call, time - Date.now());
    return () => clearTimeout(timer);
  },
};

/** Whether the user can see the page, as far as the browser can tell. */
export const inView = (): boolean => (browser.document?.visibilityState ?? "visible") === "visible";

/** Calls back once everything that's on the page now has been drawn. Browsers don't draw a page while it's hidden. */
export function drawn(call: () => void): void {
  // The next frame draws it, so it's on the screen by the one after that.
  if (browser.requestAnimationFrame) browser.requestAnimationFrame(() => browser.requestAnimationFrame!(call));
  else queueMicrotask(call);
}

/** Calls `back` when the user returns to the page or the network is back, and `gone` when the computer has lost its network.
 * `back` is also called when the page is hidden. Returns a function that stops this. */
export function watchNetwork({ back, gone }: { readonly back: () => void; readonly gone: () => void }): () => void {
  browser.document?.addEventListener("visibilitychange", back);
  browser.addEventListener?.("online", back);
  browser.addEventListener?.("offline", gone);
  return () => {
    browser.document?.removeEventListener("visibilitychange", back);
    browser.removeEventListener?.("online", back);
    browser.removeEventListener?.("offline", gone);
  };
}

/** A text that the browser stores under a name, for one tab or for all of them. */
export class Note {
  readonly #name: string;
  readonly #where: "tab" | "browser" | undefined;
  constructor(name: string, where: "tab" | "browser" | undefined) {
    this.#name = name;
    this.#where = where;
  }

  read = (): string | null => this.#try((storage) => storage.getItem(this.#name)) ?? null;
  write = (text: string): void => this.#try((storage) => storage.setItem(this.#name, text));
  remove = (): void => this.#try((storage) => storage.removeItem(this.#name));

  /** Some pages aren't allowed to store anything, for example in a frame on another site. Then there's nothing to read. */
  #try<T>(use: (storage: Storage) => T): T | undefined {
    if (this.#where === undefined) return undefined;
    try {
      return use(this.#where === "tab" ? sessionStorage : localStorage);
    } catch {
      return undefined;
    }
  }
}
