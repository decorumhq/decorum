import { agentsOf } from "./phone/agents.ts";
import { type Case, cases, play } from "./phone/cases.ts";
import { write } from "./phone/file.ts";
import { random, sweeps } from "./phone/many.ts";
import { parts, runner } from "./phone/parts.ts";
import { alone } from "./phone/replay.ts";
import { thaw } from "./phone/world.ts";
import { frozenCopy } from "./places.ts";

/*
 * Records phone calls from the frozen code.
 *
 *   node record-phone.ts [frozen copy]                          writes ../phone.jsonl.gz
 *   node record-phone.ts [frozen copy] <folder> <part>/<parts>  writes one part of the large set
 */

const [path = frozenCopy, folder, share = "1/1"] = process.argv.slice(2);
const [part, all] = share.split("/").map(Number) as [number, number];
const randoms = 3000;

const frozen = await thaw(path);
const agents = await agentsOf(frozen);
const run = await runner(frozen);

const lines: unknown[] = [];
const known = new Set<string>();
/** Adds something that calls refer to, before the first call that does. */
const introduce = (kind: string, name: string, value: unknown): void => {
  if (known.has(name)) return;
  known.add(name);
  lines.push({ kind, name, [kind]: value });
};

function* large(): Generator<Case> {
  yield* cases;
  yield* sweeps();
  for (let seed = 0; seed < randoms; seed++) yield random(seed);
}

// Of 3,000 random calls, only this one has words that are dropped while they wait for the store and an earlier utterance is still open.
// It ends right after that, because the rest shows nothing new and takes a lot of room.
const rare = random(2875);
const untilThen = 283;
const small = [...cases, rare];
let count = 0;
for (const one of folder === undefined ? small : large()) {
  if (count++ % all !== part - 1) continue;
  const { setup, stage: { world } } = await play(frozen, agents, one);
  // If several messages waited for a slow signature, it can depend on the jobs of JavaScript which one comes before the result of an
  // act. Such a call says nothing about another language, so it's left out.
  const steps = folder === undefined && one === rare ? world.steps.slice(0, untilThen) : world.steps;
  const line = { kind: "call", name: one.name, setup, steps };
  const difference = await alone(frozen, { agents: new Map(Object.entries(agents)), specs: world.specs }, line);
  if (difference !== undefined) {
    if (folder === undefined || cases.includes(one)) throw new Error(`${one.name}: ${difference}`);
    console.log(`left out: ${one.name}`);
    continue;
  }
  introduce("agent", setup.agent, agents[setup.agent]);
  for (const [name, spec] of world.specs) introduce("spec", name, spec);
  lines.push(line);
}
if (part === 1) for (const one of parts(folder === undefined ? 1 : 20)) lines.push({ ...one, out: await run(one) });
write(folder === undefined ? `${import.meta.dirname}/../phone.jsonl.gz` : `${folder}/phone-${part}.jsonl.gz`, lines);
