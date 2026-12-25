/**
 * Lists the code of the frozen TypeScript that no case reaches. Record with NODE_V8_COVERAGE set to an empty folder first, and pass it here:
 *
 *   NODE_V8_COVERAGE=/tmp/reached node conformance/record/record-functions.ts --small none --large /tmp/large
 *   node conformance/record/reached.ts /tmp/reached [claims,claude,...]
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const usual = "claims,claude,clock,config,define,delays,evals,explain,fallback,gemini,kinds,languages,model,openai,players,remote,schema,stand-ins,store,test,text,transcript,transfer";
const [folder, names = usual] = process.argv.slice(2) as [string, string?];

interface Script {
  readonly url: string;
  readonly functions: readonly { readonly ranges: readonly { readonly startOffset: number; readonly endOffset: number; readonly count: number }[] }[];
}
const scripts = readdirSync(folder).filter((name) => name.endsWith(".json")).flatMap((name): Script[] => JSON.parse(readFileSync(join(folder, name), "utf8")).result);

for (const name of names.split(",")) {
  const found = scripts.filter(({ url }) => url.endsWith(`/typescript/src/${name}.ts`));
  if (found.length === 0) {
    console.log(`${name}.ts: never loaded`);
    continue;
  }
  const source = readFileSync(fileURLToPath(found[0]!.url), "utf8");
  const reached = new Uint8Array(source.length);
  for (const { functions } of found) {
    const now = new Uint8Array(source.length).fill(1);
    // The ranges of a function come before the ones inside of them.
    for (const { ranges } of functions) for (const { startOffset, endOffset, count } of ranges) now.fill(count > 0 ? 1 : 0, startOffset, endOffset);
    now.forEach((yes, i) => yes && (reached[i] = 1));
  }
  const missing: string[] = [];
  let characters = 0;
  for (let i = 0; i < source.length; i++) {
    if (reached[i]) continue;
    const from = i;
    while (i < source.length && !reached[i]) i++;
    const text = source.slice(from, i).replaceAll(/\s+/g, " ").trim();
    if (/^[\s})\];,]*$/.test(text)) continue;
    characters += i - from;
    missing.push(`  ${source.slice(0, from).split("\n").length}: ${text.slice(0, 160)}`);
  }
  console.log(`${name}.ts: ${(100 * (1 - characters / source.length)).toFixed(1)}% reached`);
  for (const line of missing) console.log(line);
}
