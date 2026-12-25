/**
 * Records what the frozen TypeScript decides outside of conversations, as cases of input and output. README.functions.md explains the lines.
 *
 *   node conformance/record/record-functions.ts [frozen] [--only agents] [--small conformance] [--large ../decorum-recordings]
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { chooser } from "./functions/choose.ts";
import { load, usual } from "./functions/frozen.ts";
import { answer, type Line } from "./functions/lines.ts";
import { parts } from "./functions/parts.ts";
import { random } from "./functions/random.ts";
import { World } from "./functions/world.ts";
import { largeRecordings } from "./places.ts";

const { values, positionals: [folder = usual] } = parseArgs({
  allowPositionals: true,
  options: {
    only: { type: "string", multiple: true },
    small: { type: "string", default: resolve(import.meta.dirname, "..") },
    large: { type: "string", default: largeRecordings },
    much: { type: "string", default: "10" },
  },
});

const clock = performance.now.bind(performance);
const world = new World();
const frozen = await load(folder);
/** Texts that must not be in a recording. The name comes from the machine, so that it isn't written here. */
const forbidden = [homedir(), /sk-(ant-)?[A-Za-z0-9_-]{16}/, /AIza[A-Za-z0-9_-]{20}/];

for (const [name, { table, cases }] of Object.entries(parts)) {
  if (values.only && !values.only.includes(name)) continue;
  for (const [much, to] of [[1, values.small], [Number(values.much), values.large]] as const) {
    if (to === "none") continue;
    const started = clock();
    const run = table(frozen, world);
    const lines: Line[] = [];
    world.reset();
    const todo = await cases(frozen, random(1), much);
    const keep = chooser(1);
    for (const one of todo) {
      const line = await answer(run, world, one);
      if (much > 1 || keep(line, one.random === true)) lines.push(line);
    }
    const text = lines.map((line) => `${JSON.stringify(line)}\n`).join("");
    for (const x of forbidden) if (typeof x === "string" ? text.includes(x) : x.test(text)) throw new Error(`the recording of ${name} contains ${x}`);
    mkdirSync(to, { recursive: true });
    const file = join(to, `functions-${name}.jsonl.gz`);
    writeFileSync(file, execFileSync("gzip", ["-n", "-9"], { input: text, maxBuffer: 2 ** 30 }));
    // The checker compares this, so that it notices if lines are missing.
    const about = join(to, "functions.json");
    const { lines: others } = existsSync(about) ? JSON.parse(readFileSync(about, "utf8")) : { lines: {} };
    const { node, icu, cldr, tz, unicode } = process.versions;
    const all = Object.fromEntries(Object.keys(parts).flatMap((x) => (x === name ? [[x, lines.length]] : x in others ? [[x, others[x]]] : [])));
    writeFileSync(about, `${JSON.stringify({ commit: "2627fe4", node, icu, cldr, tz, unicode, lines: all }, null, 2)}\n`);
    const counts = new Map<string, number>();
    for (const { do: what } of lines) counts.set(what, (counts.get(what) ?? 0) + 1);
    console.log(`${file}: ${lines.length} lines of ${todo.length} cases, ${(text.length / 1e6).toFixed(1)} MB, in ${((clock() - started) / 1000).toFixed(1)} s`);
    for (const [what, count] of counts) console.log(`  ${what}: ${count}`);
  }
}
