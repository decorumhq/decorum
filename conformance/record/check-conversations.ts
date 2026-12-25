/**
 * Tells the frozen TypeScript what a recording says has happened, and compares what it does. It uses nothing but the recording.
 *
 *     node conformance/record/check-conversations.ts [recording] [frozen]
 *     node conformance/record/check-conversations.ts [recording] [frozen] --tamper    changes one value at a time, which has to be noticed
 */
import { fork } from "node:child_process";
import { createReadStream } from "node:fs";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { createGunzip } from "node:zlib";
import { replayPart } from "./conversations/parts.ts";
import type { PartHeld } from "./conversations/parts.ts";
import { libraryIn, Made, pacesOf, Stand } from "./conversations/stand.ts";
import type { Library } from "./conversations/stand.ts";
import type { Effect, Held, Report, Step } from "./conversations/types.ts";
import { offsetAt } from "./conversations/world.ts";
import { frozenCopy } from "./places.ts";

const { positionals: [recording = fileURLToPath(new URL("../conversations.jsonl.gz", import.meta.url)), frozen = frozenCopy], values: { part, tamper = false, first = false } } =
  parseArgs({ allowPositionals: true, options: { part: { type: "string" }, tamper: { type: "boolean" }, first: { type: "boolean" } } });
// With --first, one process looks for the first difference.
const workers = first ? 1 : 8;

/** Does everything in `held` again, and returns what is different. */
async function differences(library: Library, agents: ReadonlyMap<string, Made>, held: Held | PartHeld): Promise<string[]> {
  const found: string[] = [];
  const compare = (where: string, then: unknown, now: unknown): void => {
    const [a, b] = [JSON.stringify(then) ?? "nothing", JSON.stringify(now) ?? "nothing"];
    if (a === b) return;
    let at = 0;
    while (a[at] === b[at]) at++;
    found.push(`${held.name} ${where}\n  recorded: …${a.slice(Math.max(0, at - 60), at + 120)}\n  now:      …${b.slice(Math.max(0, at - 60), at + 120)}`);
  };
  if ("part" in held) {
    (await replayPart(library, held)).forEach((step, i) => compare(`step ${i}`, held.steps[i]!.out, step.out));
    return found;
  }
  const { setup, steps, spec } = held;
  const made = agents.get(setup.agent);
  if (made === undefined) return [`${held.name}: there is no agent ${setup.agent}`];
  let expected: readonly Effect[] = [];
  const stand: Stand = new Stand(made, setup, function* () {
    // What was reported during an effect is written right behind it.
    for (let next = expected[stand.count]; next?.kind === "reported"; next = expected[stand.count]) yield next.report;
  });
  for (const [i, { now, offset, in: report, out }] of (steps as Step[]).entries()) {
    expected = out;
    compare(`step ${i} (${report.kind})`, out, await stand.report(now, report as Report));
    if (offset !== offsetAt(now, setup.timeZone)) found.push(`${held.name} step ${i}: the offset isn't ${offset}`);
  }
  compare("spec", spec, stand.spec);
  return found;
}

/** Every place in a recording that holds a single value. */
function* leaves(x: unknown, path: readonly (string | number)[] = []): Generator<readonly (string | number)[]> {
  if (typeof x !== "object" || x === null) yield path;
  else for (const [key, inside] of Object.entries(x)) yield* leaves(inside, [...path, Array.isArray(x) ? Number(key) : key]);
}

/** Changes the value at `path`. */
function changed<T>(held: T, path: readonly (string | number)[]): T {
  const copy = structuredClone(held) as any;
  const inside = path.slice(0, -1).reduce((x, key) => x[key], copy), last = path.at(-1)!;
  const value = inside[last];
  inside[last] = typeof value === "number" ? value + 1 : typeof value === "boolean" ? !value : value === null ? "something" : `${value}x`;
  return copy;
}

if (part === undefined && !first) {
  const self = fileURLToPath(import.meta.url);
  const codes = await Promise.all(Array.from({ length: workers }, (_, i) =>
    new Promise((done) => fork(self, [recording, frozen, "--part", String(i), ...(tamper ? ["--tamper"] : [])]).on("exit", done))));
  process.exitCode = codes.every((code) => code === 0) ? 0 : 1;
  console.log(process.exitCode === 0 ? "no difference" : "DIFFERENT");
} else {
  const library = await libraryIn(frozen);
  const agents = new Map<string, Made>();
  let [n, steps, different, name] = [0, 0, 0, ""];
  if (first) process.on("uncaughtException", (error) => { console.log(name, error.message); process.exit(1); });
  const [seen, missed] = [new Map<string, number>(), new Map<string, string[]>()];
  for await (const line of createInterface({ input: createReadStream(recording).pipe(createGunzip()), crlfDelay: Infinity })) {
    const whole = line.startsWith('{"kind":') ? JSON.parse(line) : undefined;
    if (whole?.kind === "about") {
      const { chatPace, voicePace } = whole;
      if (JSON.stringify({ chatPace, voicePace }) !== JSON.stringify(pacesOf(library))) { console.log("the paces are different"); different++; }
    }
    if (whole?.kind === "agent") {
      const made = new Made(library, whole);
      agents.set(whole.name, made);
      if (JSON.stringify(made.spec) !== JSON.stringify(whole.spec)) { console.log(`the spec of ${whole.name} is different`); different++; }
    }
    if (whole !== undefined || n++ % workers !== Number(part ?? 0)) continue;
    const held = JSON.parse(line) as Held | PartHeld;
    name = held.name;
    steps += held.steps.length;
    const found = await differences(library, agents, held);
    if (found.length > 0 && different++ < 5) console.log(found[0]);
    if (found.length > 0 && first) { process.exitCode = 1; break; }
    if (!tamper) continue;
    // Some of all places, and never the same ones.
    const places = [...leaves(held.steps, ["steps"])].filter((_, i) => (i + n) % Math.ceil(held.steps.length / 4) === 0);
    for (const path of places.slice(0, 60)) {
      const input = path[2] === "in" || path[2] === "now" || path.includes("report");
      const what = input ? `input ${path[2] === "now" ? "now" : path.slice(path.includes("report") ? path.indexOf("report") : 2).filter((x) => typeof x === "string").slice(0, 3).join(".")}` : path[2] === "offset" ? "offset" : "output";
      const noticed = await differences(library, agents, changed(held, path)).then((x) => x.length > 0, () => true);
      if (noticed) seen.set(what, (seen.get(what) ?? 0) + 1);
      else missed.set(what, [...(missed.get(what) ?? []), `${held.name} ${path.join(".")}`]);
    }
  }
  if (first) process.exit(different > 0 ? 1 : 0);
  if (different > 0 || (missed.get("output") ?? missed.get("offset")) !== undefined) process.exitCode = 1;
  if (!tamper) console.log(`part ${part}: ${steps} steps, ${different} different`);
  else {
    const sum = (of: Iterable<number>): number => [...of].reduce((a, b) => a + b, 0);
    console.log(`part ${part}: ${sum(seen.values())} changes noticed, ${sum([...missed.values()].map((x) => x.length))} without any consequence\n${[...missed].map(([what, where]) => `  ${what}: ${where.length} of ${where.length + (seen.get(what) ?? 0)}, such as ${where[0]}`).join("\n")}`);
  }
}
