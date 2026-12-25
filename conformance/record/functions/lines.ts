import type { Frozen } from "./frozen.ts";
import type { Random } from "./random.ts";
import { Stuck, type World } from "./world.ts";

/** One line of a recording: what is done, with what, and what came out. If it throws, there's an `error` instead of `out`, or `failed` if the
 * message isn't Decorum's own, but comes from JavaScript or from a provider's library. */
export interface Line {
  readonly do: string;
  readonly in: unknown;
  readonly out?: unknown;
  readonly error?: string;
  readonly failed?: string;
}

export type Case = Pick<Line, "do" | "in"> & {
  /** Made at random, so the small set only keeps it if its result has something new. */
  readonly random?: true;
};

/** What each kind of line does with its input. The names are the ones in `do`. */
export type Table = Readonly<Record<string, (input: any) => unknown>>;

export interface Part {
  /** What the frozen TypeScript does for each kind of line. */
  readonly table: (frozen: Frozen, world: World) => Table;
  /** The cases to record. `much` is 1 for the small set and more for the large one. */
  readonly cases: (frozen: Frozen, r: Random, much: number) => readonly Case[] | Promise<readonly Case[]>;
}

const json = (x: unknown): unknown => JSON.parse(JSON.stringify(x));

/** Runs a case. Only what survives JSON goes in and comes out, so the line contains everything that counts. */
export async function answer(table: Table, world: World, { do: name, in: input }: Case): Promise<Line> {
  const run = table[name];
  if (run === undefined) throw new Error(`there is nothing called ${name}`);
  world.reset();
  const given = json(input);
  try {
    const work = run(json(input));
    const out = work instanceof Promise ? await world.run(work) : work;
    return { do: name, in: given, out: json(out ?? null) };
  } catch (error) {
    if (error instanceof Stuck) throw new Error(`${name}: ${error.message}\n${JSON.stringify(given).slice(0, 2000)}`);
    return { do: name, in: given, ...failure(error) };
  }
}

/** What's recorded about an error. Decorum only throws plain errors and its own two classes. */
export const failure = (error: unknown): { readonly error: string } | { readonly failed: string } | { readonly declined: true } => {
  if (!(error instanceof Error)) return { failed: String(error) };
  if (error.name === "Declined") return { declined: true };
  return error.constructor === Error || error.name === "AgentError" ? { error: error.message } : { failed: `${error.constructor.name}: ${error.message}` };
};

export const cases = (name: string, inputs: readonly unknown[]): Case[] => inputs.map((input) => ({ do: name, in: input }));

/** The same, for cases that were made at random. */
export const randomCases = (name: string, inputs: readonly unknown[]): Case[] => inputs.map((input) => ({ do: name, in: input, random: true }));
