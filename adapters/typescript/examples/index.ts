import { readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { Agent, Eval } from "../src/index.ts";

/** Every example is a folder. `agent.ts` defines the agent, and `evals.ts` has conversations to test it with. */
export interface Example {
  readonly name: string;
  readonly make: () => Agent;
  /** The `given` values that an app would pass in at the start. */
  readonly start: Readonly<Record<string, unknown>>;
  readonly evals: readonly Eval[];
}

export const names: readonly string[] = readdirSync(new URL(".", import.meta.url)).filter((name) => /^\d\d-/.test(name)).toSorted();

/** Finds an example by its number or its name: "05", "choices" or "05-choices". */
const find = (wanted: string): string | undefined => names.find((n) => [n, n.slice(0, 2), n.slice(3)].includes(wanted));

export function folderOf(wanted: string): string | undefined {
  const name = find(wanted);
  return name === undefined ? undefined : fileURLToPath(new URL(name, import.meta.url));
}

export async function load(wanted: string): Promise<Example> {
  const name = find(wanted);
  if (name === undefined) throw new Error(`There's no example "${wanted}". Use one of ${names.join(", ")}.`);
  const [{ default: made, start = {} }, { default: evals }] = await Promise.all([
    import(`./${name}/agent.ts`) as Promise<{ default: Agent | (() => Agent); start?: Record<string, unknown> }>,
    import(`./${name}/evals.ts`) as Promise<{ default: readonly Eval[] }>,
  ]);
  return { name, make: typeof made === "function" ? () => made() : () => made, start, evals };
}
