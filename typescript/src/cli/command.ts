/** A command: what `--help` shows about it, and what it does. */
export interface Command {
  readonly summary: string;
  /** The arguments that it takes, such as `[agent]`. */
  readonly takes?: string;
  readonly options: Options;
  /** More help, which is shown below the options. */
  readonly more?: string;
  /** Runs the command. Resolves with the exit code if it isn't 0. */
  run(options: Record<string, string | boolean | undefined>, given: readonly string[]): Promise<number | void>;
}

export type Options = Readonly<Record<string, {
  readonly type: "string" | "boolean";
  readonly about: string;
  /** The placeholder for its value in the help, such as `<n>`. */
  readonly value?: string;
  readonly default?: string;
}>>;

type Values<O extends Options> = {
  readonly [K in keyof O]: O[K]["type"] extends "boolean" ? boolean | undefined : O[K] extends { default: string } ? string : string | undefined;
};

/** Creates a command. The types of what `run` receives come from its `options`. */
export const command = <const O extends Options>(
  about: Omit<Command, "options" | "run"> & { readonly options: O; run(options: Values<O>, given: readonly string[]): Promise<number | void> },
): Command => about as unknown as Command;

/** Reads a whole number from the command line. Throws a `Problem` if it's anything else, or out of range. */
export function numberFrom(text: string, option: string, least = 1, most = Infinity): number {
  const value = Number(text);
  if (!Number.isSafeInteger(value) || value < least || value > most) {
    throw new Problem(`${option} must be a whole number${most === Infinity ? ` of at least ${least}` : ` from ${least} to ${most}`}, but got ${JSON.stringify(text)}.`);
  }
  return value;
}

/** An error that users can fix themselves. The message tells them how, so it's shown without a stack trace. */
export class Problem extends Error {
  override readonly name = "Problem";
  /** A list to show below the message. */
  readonly points: readonly string[];
  constructor(message: string, points: readonly string[] = []) {
    super(message);
    this.points = points;
  }
}
