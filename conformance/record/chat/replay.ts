/* Plays a recording back: gives the library the same inputs, and compares everything it does with the recording. */
import { gunzipSync } from "node:zlib";
import { readFileSync } from "node:fs";
import { functionOf } from "./functions.ts";
import { type Agent, type Json, type Line, World } from "./world.ts";

export const read = (path: string | URL): Json[] =>
  gunzipSync(readFileSync(path)).toString().split("\n").filter((line) => line !== "").map((line) => JSON.parse(line) as Json);

/** Where a recording and the library differ. */
export interface Difference {
  readonly case: string;
  readonly line: number;
  readonly recorded: string;
  readonly now: string;
}

/** The parts of a recording that can be played back on their own: each case, and each line about a single function. */
export function partsOf(lines: readonly Json[]): { readonly agents: Map<string, Agent>; readonly parts: { readonly name: string; readonly from: number; readonly lines: Json[] }[] } {
  const agents = new Map<string, Agent>();
  const parts: { name: string; from: number; lines: Json[] }[] = [];
  lines.forEach((line, i) => {
    if ("agent" in line && "config" in line) agents.set(line["agent"], line as unknown as Agent);
    else if ("case" in line) parts.push({ name: line["case"], from: i + 2, lines: [] });
    else if ("function" in line) parts.push({ name: line["function"], from: i + 1, lines: [line] });
    else parts.at(-1)!.lines.push(line);
  });
  return { agents, parts };
}

/** Plays one part back, and returns the first difference if there is one. */
export async function differenceIn({ name, from, lines }: ReturnType<typeof partsOf>["parts"][number], agents: ReadonlyMap<string, Agent>): Promise<Difference | undefined> {
  const differs = (at: number, now: unknown): Difference => ({ case: name, line: from + at, recorded: JSON.stringify(lines[at] ?? null), now: JSON.stringify(now ?? null) });
  if (lines[0] !== undefined && "function" in lines[0]) {
    const { result, ...asked } = lines[0];
    const now = JSON.parse(JSON.stringify({ ...asked, result: await functionOf(asked, agents) })) as unknown;
    return JSON.stringify(now) === JSON.stringify(lines[0]) ? undefined : differs(0, now);
  }
  const end = lines.at(-1)!["end"] as number;
  const steps = lines.slice(0, -1) as unknown as Line[];
  let at = 0;
  let found: Difference | undefined;
  let used = 0;
  const chanceOf = (): any => steps[at]?.random?.[used++];
  const world = new World(steps[0]!.now, agents, { text: () => String(chanceOf() ?? "0".repeat(32)), number: () => Number(chanceOf() ?? 0) }, (line) => {
    if (found === undefined && JSON.stringify(line) !== JSON.stringify(steps[at])) found = differs(at, line);
    at++;
    used = 0;
  });
  // Lines with the time as their only input have to come by themselves.
  while (found === undefined && at < steps.length) {
    const { now, who, in: input } = steps[at]!;
    if (input.kind !== "time") await world.give(who, input, now);
    else {
      const before = at;
      await world.advance(now);
      if (at === before) found = differs(at, undefined);
    }
  }
  if (found === undefined) await world.advance(end);
  return found;
}
