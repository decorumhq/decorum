/**
 * Prints what a recording doesn't reach in the frozen TypeScript.
 *
 *     NODE_V8_COVERAGE=<folder> node conformance/record/conversations.ts …
 *     node conformance/record/conversations/coverage.ts <folder> [file.ts …]
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

interface Range { readonly startOffset: number; readonly endOffset: number; readonly count: number }
const [folder = "", ...wanted] = process.argv.slice(2);
const files = wanted.length > 0 ? wanted : ["conversation.ts", "model.ts", "voice.ts", "languages.ts", "journal.ts", "transfer.ts", "fallback.ts", "remote.ts", "kinds.ts", "text.ts"];
/** The characters of each file that ran in at least one process. */
const reached = new Map<string, { readonly text: string; readonly ran: Uint8Array }>();
for (const name of readdirSync(folder)) {
  for (const { url, functions } of JSON.parse(readFileSync(join(folder, name), "utf8")).result as { url: string; functions: { ranges: Range[] }[] }[]) {
    const file = files.find((f) => url.endsWith(`typescript/src/${f}`));
    if (file === undefined) continue;
    const text = readFileSync(fileURLToPath(url), "utf8");
    const ran = new Uint8Array(text.length);
    for (const { startOffset, endOffset, count } of functions.flatMap(({ ranges }) => ranges).toSorted((a, b) => a.startOffset - b.startOffset || b.endOffset - a.endOffset)) ran.fill(count > 0 ? 1 : 0, startOffset, endOffset);
    const all = reached.get(file) ?? { text, ran: new Uint8Array(text.length) };
    ran.forEach((x, i) => { if (x) all.ran[i] = 1; });
    reached.set(file, all);
  }
}
for (const file of files) {
  const { text, ran } = reached.get(file) ?? { text: "", ran: new Uint8Array() };
  const missed: string[] = [];
  for (let i = 0; i < text.length; i++) {
    if (ran[i]) continue;
    const from = i;
    while (i < text.length && !ran[i]) i++;
    if (text.slice(from, i).trim() !== "") missed.push(`  ${file}:${text.slice(0, from).split("\n").length}  ${text.slice(from, i).replaceAll(/\s+/g, " ").trim().slice(0, 220)}`);
  }
  console.log(`${file}: ${missed.length} places not reached\n${missed.join("\n")}`);
}
