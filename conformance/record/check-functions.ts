/**
 * Plays recordings of functions back with the frozen TypeScript, and compares every line. It only uses what's in the recording, so this also shows
 * that nothing is missing there.
 *
 *   node conformance/record/check-functions.ts [frozen] [--from conformance] [--only agents] [--change]
 *
 * With `--change`, one value in each line is changed first, and every change has to be noticed.
 */
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { gunzipSync } from "node:zlib";
import { load, usual } from "./functions/frozen.ts";
import { answer, type Line } from "./functions/lines.ts";
import { parts } from "./functions/parts.ts";
import { random } from "./functions/random.ts";
import { World } from "./functions/world.ts";

const { values, positionals: [folder = usual] } = parseArgs({
  allowPositionals: true,
  options: { only: { type: "string", multiple: true }, from: { type: "string", default: resolve(import.meta.dirname, "..") }, change: { type: "boolean", default: false } },
});
const world = new World();
const frozen = await load(folder);
const r = random(1);

/** Changes one value in what came out. */
function changed(line: Line): Line {
  const { do: name, in: input, ...result } = JSON.parse(JSON.stringify(line)) as Line;
  const places: [object: any, key: string | number][] = [];
  const visit = (x: any): void => {
    for (const key of Object.keys(x)) {
      if (typeof x[key] === "object" && x[key] !== null) visit(x[key]);
      else places.push([x, key]);
    }
  };
  visit(result);
  const place = r.one(places);
  if (place === undefined) return { do: name, in: input, out: "changed" };
  const [object, key] = place;
  const value = object[key];
  object[key] = typeof value === "boolean" ? !value : typeof value === "number" ? (value + 1 === value ? 0 : value + 1) : typeof value === "string" ? `${value}.` : false;
  return { do: name, in: input, ...result };
}

const about = JSON.parse(readFileSync(join(values.from, "functions.json"), "utf8"));
const { icu, cldr, tz } = process.versions;
if (icu !== about.icu || cldr !== about.cldr || tz !== about.tz) console.log(`recorded with ICU ${about.icu}, CLDR ${about.cldr} and tz ${about.tz}, but this is ICU ${icu}, CLDR ${cldr} and tz ${tz}`);

let lines = 0, wrong = 0;
for (const [name, { table }] of Object.entries(parts)) {
  if (values.only && !values.only.includes(name)) continue;
  const run = table(frozen, world);
  const all = gunzipSync(readFileSync(join(values.from, `functions-${name}.jsonl.gz`))).toString("utf8").trimEnd().split("\n");
  if (all.length !== about.lines[name]) {
    console.log(`${name}: ${all.length} lines, but there should be ${about.lines[name]}`);
    wrong++;
  }
  for (const [i, text] of all.entries()) {
    const line = JSON.parse(text) as Line;
    const expected = values.change ? JSON.stringify(changed(line)) : text;
    const found = JSON.stringify(await answer(run, world, line));
    lines++;
    if (found === expected) {
      if (!values.change) continue;
      console.log(`${name}, line ${i + 1}: nobody noticed the change`);
    } else if (values.change) continue;
    else console.log(`${name}, line ${i + 1}: ${line.do}\n  recorded ${difference(expected, found)}\n  now      ${difference(found, expected)}`);
    wrong++;
  }
}
console.log(values.change ? `${lines - wrong} of ${lines} changes were noticed` : `${lines} lines, ${wrong} of them different`);
process.exit(wrong > 0 || lines === 0 ? 1 : 0);

/** The part of a text where it starts to be different from another one. */
function difference(text: string, other: string): string {
  let i = 0;
  while (i < text.length && text[i] === other[i]) i++;
  return `…${text.slice(Math.max(0, i - 60), i + 120)}`;
}
