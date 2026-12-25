/**
 * Chooses the small set from the large one: those that reach the most places in the frozen code, and the most different
 * reactions to a report, for the least space. Writes chosen.json.
 *
 *     node conformance/record/conversations/choose.ts [frozen] [kilobytes]
 *
 * The kilobytes count each recording as if it was compressed alone. Together they take about half of that.
 */
import { fork } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { Session } from "node:inspector/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { names, record } from "./sources.ts";
import { libraryIn } from "./stand.ts";
import { frozenCopy } from "../places.ts";

const [frozen = frozenCopy, space = "512", part] = process.argv.slice(2);
const mine = ["conversation", "model", "voice", "languages", "journal", "fallback", "remote", "kinds", "text"];
const workers = 8;
interface Candidate { readonly name: string; readonly size: number; readonly reaches: readonly string[] }
const worth = (what: string): number => (what.startsWith("core") ? 2 : what.startsWith("in ") ? 1 : 100);

if (part === undefined) {
  const parts = await Promise.all(Array.from({ length: workers }, (_, i) => new Promise<Candidate[]>((done, fail) => {
    const all: Candidate[] = [];
    // The last message may come after "exit", and never after "disconnect". The last one has no candidates.
    let complete = false;
    fork(fileURLToPath(import.meta.url), [frozen, space, String(i)])
      .on("message", (some: Candidate[]) => { all.push(...some); complete = some.length === 0; })
      .on("disconnect", () => complete ? done(all) : fail(new Error(`part ${i} broke off after ${all.length}`)));
  })));
  let left = parts.flat();
  console.log(`${left.length} to choose from`);
  const everything = new Set(left.flatMap(({ reaches }) => reaches)), reached = new Set<string>(), chosen: Candidate[] = [];
  const add = (one: Candidate): void => {
    chosen.push(one);
    one.reaches.forEach((x) => reached.add(x));
  };
  // The conversations that were written by hand are all in, and so are those that notice mistakes which no other does.
  const killers = JSON.parse(readFileSync(new URL("killers.json", import.meta.url), "utf8")) as string[];
  for (const one of left) if (one.name.startsWith("case/") || killers.includes(one.name)) add(one);
  let used = chosen.reduce((sum, { size }) => sum + size, 0);
  while (left.length > 0) {
    left = left.filter((one) => !chosen.includes(one) && used + one.size <= Number(space) * 1000);
    let best: Candidate | undefined, most = 0;
    for (const one of left) {
      const gain = one.reaches.reduce((sum, x) => sum + (reached.has(x) ? 0 : worth(x)), 0) / (one.size + 300);
      if (gain > most) [best, most] = [one, gain];
    }
    if (best === undefined) break;
    add(best);
    used += best.size;
  }
  const order = new Map(parts.flat().map(({ name }, i) => [name, i]));
  const sorted = chosen.map(({ name }) => name).toSorted((a, b) => order.get(a)! - order.get(b)!);
  writeFileSync(new URL("chosen.json", import.meta.url), `${JSON.stringify(sorted, null, 1)}\n`);
  const share = (which: (x: string) => boolean): string => `${[...reached].filter(which).length} of ${[...everything].filter(which).length}`;
  console.log(`${sorted.length} conversations, ${used} bytes one by one. They reach ${share((x) => worth(x) === 100)} places in the files around the engine, ${share((x) => worth(x) === 2)} in the engine, and ${share((x) => worth(x) === 1)} kinds of steps.`);
} else {
  const library = await libraryIn(frozen);
  const session = new Session();
  session.connect();
  await session.post("Profiler.enable");
  await session.post("Profiler.startPreciseCoverage", { callCount: true, detailed: true });
  /** The places of a file where something may be decided. */
  const probes = new Map([...mine, "core"].map((file) => {
    const text = readFileSync(join(frozen, "typescript/src", `${file}.ts`), "utf8");
    return [file, { size: text.length, at: [...text.matchAll(/=>\s*|[{?:]\s*|&&\s*|\|\|\s*|\bif \(.*?\) (?=\S)|\b(?=(?:throw|return|continue|break)\b)/g)].map((m) => m.index + m[0].length) }] as const;
  }));
  const every: string[] = [];
  for await (const name of names(library)) every.push(name);
  let found: Candidate[] = [];
  for (const [i, name] of every.entries()) {
    if (i % workers !== Number(part)) continue;
    const begins = () => session.post("Profiler.takePreciseCoverage"); // This also sets all counts to 0.
    await begins();
    const held = await record(library, name, begins);
    const { result } = await session.post("Profiler.takePreciseCoverage");
    const reaches = new Set<string>();
    for (const { url, functions } of result) {
      const file = /typescript\/src\/(\w+)\.ts$/.exec(url)?.[1] ?? "";
      const probe = probes.get(file);
      if (probe === undefined) continue;
      const ran = new Uint8Array(probe.size);
      for (const { startOffset, endOffset, count } of functions.flatMap(({ ranges }) => ranges).toSorted((a, b) => a.startOffset - b.startOffset || b.endOffset - a.endOffset)) ran.fill(count > 0 ? 1 : 0, startOffset, endOffset);
      for (const at of probe.at) if (ran[at]) reaches.add(`${file} ${at}`);
    }
    for (const { in: report, out } of held.steps as { in: any; out: any[] }[]) {
      const did = out.map((e) => e.kind === "record" ? e.entry.event.kind : e.kind === "reported" ? `<${e.report.kind}>` : e.kind === "ask" ? e.role : e.kind);
      reaches.add(`in ${report.kind} ${did.filter((x, k) => x !== did[k - 1]).join(" ")}`);
    }
    found.push({ name, size: gzipSync(JSON.stringify(held), { level: 9 }).length, reaches: [...reaches] });
    if (found.length === 100) { process.send!(found); found = []; }
  }
  process.send!(found);
  process.send!([], () => process.disconnect());
}
