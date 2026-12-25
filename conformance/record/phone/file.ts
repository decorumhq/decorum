import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";

/* Recordings are files with one JSON object in each line. */

export const read = (path: string): any[] => gunzipSync(readFileSync(path)).toString().trimEnd().split("\n").map((line) => JSON.parse(line));

export function write(path: string, lines: readonly unknown[]): void {
  const text = lines.map((line) => JSON.stringify(line)).join("\n");
  // Other languages can't keep half a character, so a recording mustn't have any.
  for (const line of lines) if (!whole(line)) throw new Error(`this has half a character: ${JSON.stringify(line).slice(0, 300)}`);
  const bytes = execFileSync("gzip", ["-n", "-9"], { input: `${text}\n`, maxBuffer: 2 ** 30 });
  writeFileSync(path, bytes);
  console.log(`${path}: ${lines.length} lines, ${text.length} characters, ${bytes.length} bytes`);
}

function whole(x: unknown): boolean {
  if (typeof x === "string") return x.isWellFormed();
  return typeof x !== "object" || x === null || Object.entries(x).every(([key, value]) => key.isWellFormed() && whole(value));
}
