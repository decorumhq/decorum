/*
 * Shows which parts of the TypeScript library a program has not reached:
 *
 *   NODE_V8_COVERAGE=<folder> node conformance/record/check-chat.ts
 *   node conformance/record/coverage.ts <folder> chat/ client/ store.ts journal.ts
 *
 * Node measures this in JavaScript, and it only removes types without moving anything, so the places are right.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

interface Range { startOffset: number; endOffset: number; count: number }

const [folder = "", ...wanted] = process.argv.slice(2);
/** For each file, the blocks of all runs. */
const files = new Map<string, Range[][]>();
for (const name of readdirSync(folder)) {
  const { result } = JSON.parse(readFileSync(join(folder, name), "utf8")) as { result: { url: string; functions: { ranges: Range[] }[] }[] };
  for (const { url, functions } of result) {
    const path = url.split("/typescript/src/")[1];
    if (path === undefined || !wanted.some((part) => path.startsWith(part))) continue;
    files.set(url, [...files.get(url) ?? [], functions.flatMap(({ ranges }) => ranges)]);
  }
}

let [blocks, missed] = [0, 0];
for (const [url, runs] of [...files].toSorted()) {
  const text = readFileSync(fileURLToPath(url), "utf8");
  // The smallest block around a place tells how often it ran.
  const ran = new Uint8Array(text.length);
  for (const ranges of runs) {
    const count = new Int32Array(text.length);
    for (const { startOffset, endOffset, count: n } of ranges.toSorted((a, b) => (b.endOffset - b.startOffset) - (a.endOffset - a.startOffset))) count.fill(n, startOffset, endOffset);
    count.forEach((n, i) => { if (n > 0) ran[i] = 1; });
  }
  const all = new Set(runs.flat().map(({ startOffset, endOffset }) => `${startOffset}-${endOffset}`));
  const gaps: string[] = [];
  for (const one of all) {
    const [from, to] = one.split("-").map(Number) as [number, number];
    blocks++;
    if (ran.subarray(from, to).some((x) => x === 1)) continue;
    missed++;
    gaps.push(`  ${text.slice(0, from).split("\n").length}: ${text.slice(from, to).trim().replaceAll(/\s+/g, " ").slice(0, 200)}`);
  }
  process.stdout.write(`${url.split("/typescript/src/")[1]}: ${gaps.length} of ${[...runs.flat()].length === 0 ? 0 : all.size} blocks not reached\n${gaps.map((gap) => `${gap}\n`).join("")}`);
}
process.stdout.write(`${blocks - missed} of ${blocks} blocks reached\n`);
