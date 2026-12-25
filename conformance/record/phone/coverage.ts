import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/* Lists what the phone code never ran. Usage: node coverage.ts <the folder that NODE_V8_COVERAGE named> [which files] */

const [, , folder = "", which = "/src/(twilio/|transfer|journal)"] = process.argv;
/** For each file, how often each character ran. The most of all runs counts. */
const files = new Map<string, { readonly source: string; readonly ran: Uint8Array }>();
for (const name of readdirSync(folder)) {
  for (const { url, functions } of JSON.parse(readFileSync(`${folder}/${name}`, "utf8")).result) {
    if (!new RegExp(which).test(url)) continue;
    const source = files.get(url)?.source ?? readFileSync(fileURLToPath(url), "utf8");
    const now = new Uint8Array(source.length).fill(1);
    // Inner ranges come after the ones around them.
    for (const { ranges } of functions) for (const { startOffset, endOffset, count } of ranges) now.fill(Math.min(count, 1), startOffset, endOffset);
    const before = files.get(url)?.ran;
    files.set(url, { source, ran: before === undefined ? now : now.map((x, i) => x | before[i]!) });
  }
}
let [all, missed] = [0, 0];
for (const [url, { source, ran }] of [...files].sort()) {
  const gaps: string[] = [];
  for (let from = ran.indexOf(0); from >= 0;) {
    const next = ran.indexOf(1, from);
    const to = next < 0 ? source.length : next;
    const text = source.slice(from, to).trim();
    if (/\w/.test(text)) {
      gaps.push(`  line ${source.slice(0, from).split("\n").length}: ${text.replaceAll(/\s+/g, " ").slice(0, 200)}`);
      missed += to - from;
    }
    from = ran.indexOf(0, to);
  }
  all += source.length;
  console.log(`${url.split("/src/")[1]}: ${gaps.length === 0 ? "everything ran" : `${gaps.length} gaps`}`);
  for (const gap of gaps) console.log(gap);
}
console.log(`${(100 - 100 * missed / all).toFixed(2)}% of the characters ran`);
