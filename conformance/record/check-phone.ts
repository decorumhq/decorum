import { read } from "./phone/file.ts";
import { dice } from "./phone/many.ts";
import { runner } from "./phone/parts.ts";
import { alone, type Recording, type Tables, whole } from "./phone/replay.ts";
import { thaw } from "./phone/world.ts";
import { frozenCopy } from "./places.ts";

/*
 * Replays recordings of phone calls against the frozen code.
 *
 *   node check-phone.ts [frozen copy] [files]                 finds differences
 *   node check-phone.ts --change=<n> [frozen copy] [files]    changes one value in each of n lines, and has to notice that
 *
 * With --mistake, the frozen code is changed while it's loaded, and the first difference is enough. phone/mistakes.ts uses that.
 */

const args = process.argv.slice(2);
const option = (name: string): string | undefined => args.find((arg) => arg.startsWith(`--${name}=`))?.slice(name.length + 3);
const changes = Number(option("change") ?? 0);
const mistake = option("mistake");
const [path = frozenCopy, ...files] = args.filter((arg) => !arg.startsWith("--"));
if (files.length === 0) files.push(`${import.meta.dirname}/../phone.jsonl.gz`);

const frozen = await thaw(path, mistake === undefined ? undefined : JSON.parse(mistake));
const run = await runner(frozen);

/** Returns the first difference. */
async function compare(line: any, tables: Tables, ways = [whole, alone]): Promise<string | undefined> {
  if (line.kind === "agent" || line.kind === "spec") return undefined;
  if (line.kind !== "call") {
    const [now, before] = [await run(line), line.out].map((x) => JSON.stringify(x));
    return now === before ? undefined : `${line.kind} of ${JSON.stringify(line.in)}\n  recorded: ${before}\n  now:      ${now}`;
  }
  for (const way of ways) {
    const difference = await way(frozen, tables, line as Recording).catch((error: Error) => error.stack!);
    if (difference !== undefined) return `"${line.name}", ${way.name}, ${difference}`;
  }
  return undefined;
}

let wrong = 0;
for (const file of files) {
  const lines = read(file);
  const table = (kind: string) => new Map(lines.filter((line) => line.kind === kind).map((line) => [line.name, line[kind]]));
  const tables: Tables = { agents: table("agent"), specs: table("spec") };
  if (changes > 0) await change(lines, tables);
  else {
    for (const line of lines) {
      const difference = await compare(line, tables, mistake === undefined ? undefined : [whole]);
      if (difference === undefined) continue;
      wrong++;
      console.log(difference, "\n");
      if (mistake !== undefined) process.exit(1);
    }
    console.log(`${file}: ${lines.length} lines, ${wrong} differences so far`);
  }
}
process.exitCode = wrong > 0 ? 1 : 0;

/* Changing a value. */

/** Every place in a line where a value or an empty list is, as a list of keys. */
function* leaves(x: unknown, path: readonly string[] = []): Generator<readonly string[]> {
  if (typeof x !== "object" || x === null || Object.keys(x).length === 0) yield path;
  else for (const [key, value] of Object.entries(x)) yield* leaves(value, [...path, key]);
}

function other(x: unknown): unknown {
  if (typeof x === "number") return x + 1;
  if (typeof x === "boolean") return !x;
  return typeof x === "string" ? `${x}x` : "x";
}

/** Changes one value in some of the lines. An output that has changed always has to be noticed. An input may not matter, for
 * example a field that Twilio sends and nobody reads, so those that nobody noticed are listed. */
async function change(lines: readonly any[], tables: Tables): Promise<void> {
  const { pick } = dice(1);
  const calls = lines.filter(({ kind }) => kind !== "agent" && kind !== "spec");
  const silent = new Map<string, number>();
  let noticed = 0;
  for (let i = 0; i < changes; i++) {
    const line = structuredClone(pick(calls));
    const place = pick([...leaves(line)].filter(([first]) => first === "steps" || first === "out"));
    const last = place.at(-1)!;
    const owner = place.slice(0, -1).reduce((x, key) => x[key], line);
    const before = owner[last];
    owner[last] = other(before);
    if (await compare(line, tables, [whole]) !== undefined) noticed++;
    else {
      const output = line.kind !== "call" || place[2] === "out";
      const where = output ? `an output: ${place.join(".")} of ${line.name ?? JSON.stringify(line.in)}` : `${line.steps[Number(place[1])].in.kind}: ${place.slice(2).join(".")}`;
      if (output) wrong++;
      silent.set(where, (silent.get(where) ?? 0) + 1);
    }
  }
  console.log(`${noticed} of ${changes} changes were noticed. The others:`);
  for (const [where, count] of [...silent].sort(([, a], [, b]) => b - a)) console.log(`  ${count} × ${where}`);
}
