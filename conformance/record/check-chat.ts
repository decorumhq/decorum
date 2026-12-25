/*
 * Plays the recordings of the website chat back and compares every step:
 *
 *   node conformance/record/check-chat.ts [the copy of the repository to check] [recordings …]
 *   node conformance/record/check-chat.ts --spoil 300        changes one value at a time, and has to notice it
 */
import { fileURLToPath } from "node:url";
import { isDeepStrictEqual } from "node:util";
import { differenceIn, partsOf, read } from "./chat/replay.ts";
import { random } from "./chat/stage.ts";
import { agentOf, type Json, load } from "./chat/world.ts";
import { frozenCopy } from "./places.ts";

const args = process.argv.slice(2);
const spoil = args.includes("--spoil") ? Number(args.splice(args.indexOf("--spoil"), 2)[1]) : 0;
const [root = frozenCopy, ...files] = args;
const paths = files.length > 0 ? files : ["chat", "chat-client"].map((name) => fileURLToPath(new URL(`../${name}.jsonl.gz`, import.meta.url)));
await load(root);

let wrong = 0;
for (const path of paths) {
  const { agents, parts } = partsOf(read(path));
  for (const agent of agents.values()) {
    if (isDeepStrictEqual(agent, JSON.parse(JSON.stringify(agentOf(agent.agent, agent.config))))) continue;
    wrong++;
    process.stdout.write(`${path}: the compiled form or the version of the agent \`${agent.agent}\` is another one\n`);
  }
  let steps = 0;
  for (const part of parts) {
    const found = await differenceIn(part, agents);
    steps += part.lines.length;
    if (found === undefined) continue;
    wrong++;
    if (wrong <= 10) process.stdout.write(`${path}:${found.line} (${found.case})\n  recorded: ${found.recorded.slice(0, 3000)}\n  now:      ${found.now.slice(0, 3000)}\n`);
  }
  process.stdout.write(`${path}: ${parts.length} parts with ${steps} lines, ${wrong} differences\n`);
  if (spoil > 0) await spoiled(partsOf(read(path)));
}
if (wrong > 0) process.exitCode = 1;

/** Changes single values in a recording. A changed output has to be noticed every time. A changed input may make no difference. */
async function spoiled({ agents, parts }: ReturnType<typeof partsOf>): Promise<void> {
  const { below, one } = random(7);
  const tried = { in: 0, out: 0 };
  const seen = { in: 0, out: 0 };
  while (tried.in + tried.out < spoil) {
    const part = one(parts);
    const at = below(part.lines.length);
    const line = structuredClone(part.lines[at]!);
    const side = "result" in line ? "result" : "end" in line ? undefined : one(["in", "out"]);
    if (side === undefined) continue;
    const change = changeOne(line[side], below);
    if (change === undefined) continue;
    line[side] = change;
    const kind = side === "in" ? "in" : "out";
    tried[kind]++;
    const found = await differenceIn({ ...part, lines: part.lines.with(at, line) }, agents).catch((error: unknown) => error);
    if (found !== undefined) seen[kind]++;
    else if (kind === "out") {
      wrong++;
      process.stdout.write(`not noticed: ${part.name}, line ${part.from + at}\n  ${JSON.stringify(line)}\n`);
    }
  }
  process.stdout.write(`changed outputs that were noticed: ${seen.out} of ${tried.out}; changed inputs: ${seen.in} of ${tried.in}\n`);
}

/** The same value with one text, number or flag in it changed. */
function changeOne(value: unknown, below: (n: number) => number): unknown {
  const places: (() => void)[] = [];
  const copy = { value: structuredClone(value) } as Json;
  const walk = (holder: Json, name: string): void => {
    const x = holder[name];
    if (typeof x === "string") places.push(() => (holder[name] = x === "" ? "?" : x.slice(0, -1) + (x.endsWith("x") ? "y" : "x")));
    else if (typeof x === "number") places.push(() => (holder[name] = x + 1));
    else if (typeof x === "boolean") places.push(() => (holder[name] = !x));
    else if (typeof x === "object" && x !== null) for (const key of Object.keys(x)) walk(x as Json, key);
  };
  walk(copy, "value");
  if (places.length === 0) return undefined;
  places[below(places.length)]!();
  return copy["value"];
}
