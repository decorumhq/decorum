import type * as core from "../../core/index.ts";
import { plain } from "../../text.ts";

/** Values with fewer characters aren't hidden, because they'd be found in the middle of ordinary words. */
const shortest = 4;

/**
 * Remembers every value that a secret fact has had, and removes these values from everything that's shown. The view of the engine
 * already leaves out the facts themselves. This covers all other places where a value can end up, like an error from your code.
 */
export class Secrets {
  readonly #names: ReadonlySet<string>;
  readonly #values = new Set<string>();

  constructor(spec: core.Agent) {
    this.#names = new Set(spec.facts.filter((f) => f.secret).map((f) => f.name));
  }

  has(fact: string): boolean {
    return this.#names.has(fact);
  }

  learn({ known }: core.State): void {
    if (this.#names.size === 0) return;
    for (const { fact, value } of known) {
      // `true` and `false` are ordinary words, so they aren't hidden.
      if (!this.#names.has(fact) || value.data === "true" || value.data === "false") continue;
      const parts = [value.text, ...value.items.map((item) => item.text), ...(value.data === "" ? [] : partsOf(JSON.parse(value.data)))];
      // The log also has the user's words in lower case and without punctuation.
      for (const text of parts.flatMap((part) => [part, plain(part)])) if (text.length >= shortest) this.#values.add(text);
    }
  }

  /** Returns a copy without these values, at any depth. */
  hide<T>(shown: T): T {
    if (this.#values.size === 0) return shown;
    if (typeof shown === "string") return [...this.#values].reduce((text, value) => text.replaceAll(value, "(secret)"), shown as string) as T;
    if (Array.isArray(shown)) return shown.map((item) => this.hide<unknown>(item)) as T;
    if (typeof shown === "object" && shown !== null) return Object.fromEntries(Object.entries(shown).map(([key, value]) => [key, this.hide<unknown>(value)])) as T;
    return shown;
  }
}

/** Returns all texts and numbers in a value, at any depth. */
const partsOf = (value: unknown): string[] =>
  typeof value === "object" && value !== null ? Object.values(value).flatMap(partsOf)
    : typeof value === "string" || typeof value === "number" ? [String(value)]
    : [];
