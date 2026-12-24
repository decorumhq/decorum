import { statSync } from "node:fs";

/** How often the files are checked, in milliseconds. */
const often = 100;

/**
 * Calls back when one of its files has changed, or has been created or deleted. It checks the files at short intervals, which
 * takes almost no time for the few files of an agent. We don't use the events of the operating system, because some of them get
 * lost, and then the page wouldn't notice a change.
 */
export class Watch {
  /** For each file, its stamp at the last check, and the stamp that was last reported. */
  readonly #files = new Map<string, { seen: string; told: string }>();
  readonly #left = new Set<string>();
  readonly #timer: NodeJS.Timeout;

  constructor(changed: (file: string) => void) {
    this.#timer = setInterval(() => {
      const [first] = this.#look();
      if (first !== undefined) changed(first);
    }, often);
  }

  /** Watches a file. `stamp` is the one that it had when it was read, so that a change right after that isn't missed. */
  add(file: string, stamp = stampOf(file)): void {
    if (this.#files.has(file) || this.#left.has(file)) return;
    this.#files.set(file, { seen: stamp, told: stamp });
  }

  /** Stops watching a file, even if it's added again. */
  leave(file: string): void {
    this.#files.delete(file);
    this.#left.add(file);
  }

  /** Returns the files that have changed. An editor may write a file in several steps, so a change only counts once the file has
   * stayed the same between two checks. */
  #look(): string[] {
    return [...this.#files].flatMap(([file, { seen, told }]) => {
      const stamp = stampOf(file);
      const rests = stamp === seen;
      this.#files.set(file, { seen: stamp, told: rests ? stamp : told });
      return rests && stamp !== told ? [file] : [];
    });
  }

  close(): void {
    clearInterval(this.#timer);
  }
}

export function stampOf(file: string): string {
  const stats = statSync(file, { throwIfNoEntry: false });
  return stats === undefined ? "" : `${stats.mtimeMs} ${stats.size}`;
}
