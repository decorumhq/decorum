/**
 * Records conversations with the frozen TypeScript. README.conversations.md explains the lines.
 *
 *     node conformance/record/conversations.ts [frozen]                    the small set, into conformance/conversations.jsonl.gz
 *     node conformance/record/conversations.ts [frozen] --large <folder>   the large set, into <folder>/conversations.jsonl.gz
 */
import { fork, spawnSync } from "node:child_process";
import { closeSync, mkdtempSync, openSync, readFileSync, rmSync, writeSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { people } from "./conversations/agents.ts";
import { names, record } from "./conversations/sources.ts";
import { libraryIn, Made, pacesOf } from "./conversations/stand.ts";
import { frozenCopy } from "./places.ts";

const { positionals: [frozen = frozenCopy], values: { large, part, into, only } } =
  parseArgs({ allowPositionals: true, options: { large: { type: "string" }, part: { type: "string" }, into: { type: "string" }, only: { type: "string" } } });
const workers = 8;
const here = fileURLToPath(new URL(".", import.meta.url));

if (part === undefined) {
  const folder = mkdtempSync(join(tmpdir(), "conversations-"));
  const parts = Array.from({ length: workers }, (_, i) => join(folder, `${i}.jsonl`));
  const args = [frozen, ...(large === undefined ? [] : ["--large", large]), ...(only === undefined ? [] : ["--only", only])];
  const codes = await Promise.all(parts.map((file, i) => new Promise((done) => fork(fileURLToPath(import.meta.url), [...args, "--part", String(i), "--into", file]).on("exit", done))));
  if (codes.some((code) => code !== 0)) throw new Error("a part failed");
  const file = join(large === undefined ? resolve(here, "..") : large, "conversations.jsonl.gz");
  const to = openSync(file, "w");
  const { status } = spawnSync("sh", ["-c", 'cat "$@" | gzip -n -9', "sh", ...parts], { stdio: ["ignore", to, "inherit"] });
  closeSync(to);
  rmSync(folder, { recursive: true });
  if (status !== 0) throw new Error("gzip failed");
} else {
  const library = await libraryIn(frozen);
  const to = openSync(into!, "w");
  // Some languages take these three for the end of a line.
  const escaped = (line: string): string => line.replaceAll(/[\u0085\u2028\u2029]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, "0")}`);
  const write = (line: unknown): void => void writeSync(to, `${escaped(JSON.stringify(line))}\n`);
  if (part === "0") {
    const { node, icu, cldr, tz, unicode } = process.versions;
    write({ kind: "about", commit: "2627fe4", node, icu, cldr, tz, unicode, locale: "en-US", timeZone: "America/New_York", ...pacesOf(library) });
    for (const person of people) write({ kind: "agent", name: person.name, config: person.config, spec: new Made(library, person).spec });
  }
  let all: string[] = only !== undefined ? only.split(",") : large === undefined ? JSON.parse(readFileSync(join(here, "conversations/chosen.json"), "utf8")) as string[] : [];
  if (all.length === 0) for await (const name of names(library)) all.push(name);
  // Neighbours are alike, so they stay together and compress well.
  const size = Math.ceil(all.length / workers);
  for (const name of all.slice(Number(part) * size, (Number(part) + 1) * size)) write(await record(library, name));
  closeSync(to);
}
