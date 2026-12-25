/** What the cases are made of. The same seed gives the same cases. */

export interface Case {
  readonly call: readonly [f: string, ...args: unknown[]];
  readonly expected: unknown;
  /** Whether an answer is right, if it can be written in several ways. */
  readonly fits?: (actual: any) => boolean;
  /** Whether it's always in the recording. */
  readonly always?: boolean;
  /** The name of the difference in `conformance/differences.md`, if this answer is one that has been accepted. */
  readonly known?: Known;
}

export type Known = (actual: any) => string | undefined;
type Read = { readonly value: unknown; readonly text: string } | { readonly problem: string } | undefined;

/** The modules of the frozen library. */
export interface Frozen {
  readonly text: { plain(text: string): string; oneLine(text: string): string; upTo(text: string, heard: string): string; readonly Sentences: new () => { push(text: string): string[]; end(): string[] } };
  readonly kinds: { kindOf(config: any): { readonly hint: string; readonly config: unknown; read(written: string, language?: string, quote?: string): Read }; phoneIn(home: string): unknown; dayOf(day: Date): string };
  readonly languages: { languageName(tag: string): string; among(languages: readonly string[], written: string | undefined): string | undefined };
  readonly claims: { matches(expected: unknown, actual: unknown): boolean };
  readonly model: { readingOf(answer: string): string };
}

/** Collects the cases, and makes things up for them. */
export class Cases {
  readonly all: Case[] = [];
  readonly #common = [..." .,!?'’\"-_:;()\n\t\r aAbBéß1239٣א״ק'ก่าあアー漢二十百点周한각🇩👍👨\u200d\u0301\u094dकष़\u200b각、。１ΣςⅨ"];
  /** The code points that have a meaning, up to the last ideographs. */
  readonly assigned = this.some(0x32000, (i) => i).filter((code) => /[^\p{Cn}\p{Cs}\p{Co}]/u.test(String.fromCodePoint(code)));
  readonly frozen: Frozen;
  readonly seed: number;
  #state: number;

  constructor(frozen: Frozen, seed: number) {
    this.frozen = frozen;
    this.seed = this.#state = seed;
  }

  add(call: Case["call"], expected: unknown, known?: Known): void {
    this.all.push({ call, expected: expected ?? null, ...(known && { known }) });
  }

  check(call: Case["call"], expected: unknown, fits: NonNullable<Case["fits"]>, known?: Known): void {
    this.all.push({ call, expected, fits, ...(known && { known }) });
  }

  /** Only for the recording. */
  also(call: Case["call"]): void {
    this.all.push({ call, expected: null, fits: () => true, always: true });
  }

  /** A number from 0 to `below - 1`. */
  random = (below: number): number => {
    this.#state = (Math.imul(this.#state, 1103515245) + 12345) >>> 0;
    return (this.#state >>> 8) % below;
  };

  one<T>(list: readonly T[]): T {
    return list[this.random(list.length)]!;
  }

  some<T>(count: number, make: (i: number) => T): T[] {
    return Array.from({ length: count }, (_, i) => make(i));
  }

  /** Mostly characters for which there are rules, and sometimes any other. */
  character(): string {
    if (this.random(3) > 0) return this.one(this.#common);
    return String.fromCodePoint(this.random(40) === 0 ? 0xe0000 + this.random(0x200) : this.one(this.assigned));
  }

  /** A text that nobody would write. */
  strange(length: number): string {
    return this.some(1 + this.random(length), () => this.character()).join("");
  }
}
