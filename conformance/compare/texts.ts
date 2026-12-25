/**
 * Compares the functions about texts, JSON and values in Lean with the frozen TypeScript:
 *
 *     lake -d core build texts
 *     node conformance/compare/texts.ts ../frozen
 *     node conformance/compare/texts.ts ../frozen values among
 *
 * It needs a Node with ICU 78.3, because the dates of the frozen library come from there. Every difference has to be one that is described in
 * `conformance/differences.md`, under the name that is printed here. The cases are the same for the same `SEED`. The second example only
 * compares one of the groups of cases, and only one function. To check a printed core in another language, set `ANSWERS` to a command that
 * answers the same calls, with `Decorum.Texts.answer` for each line. Every answer has to be the same as in Lean then.
 *
 * With `RECORD=file MOST=100`, up to 100 cases of each function are written as a recording. `conformance/README.texts.md` says more.
 */
import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { type Case, Cases } from "./base.ts";
import { jsonCases } from "./json-cases.ts";
import { moreCases } from "./more-cases.ts";
import { textCases } from "./text-cases.ts";
import { valueCases } from "./value-cases.ts";

const [frozen, group, only] = process.argv.slice(2);
if (frozen === undefined) throw new Error("say where the frozen copy is: node conformance/compare/texts.ts ../frozen");
if (process.versions.icu !== "78.3") throw new Error(`this Node has ICU ${process.versions.icu}, but the comparison needs 78.3, like in Node 24.18 or 25.9`);

const load = (file: string): Promise<any> => import(pathToFileURL(resolve(frozen, "typescript/src", file)).href);
const made = new Cases({
  text: await load("text.ts"), kinds: await load("kinds.ts"), languages: await load("languages.ts"), claims: await load("claims.ts"), model: await load("model.ts"),
}, Number(process.env["SEED"] ?? 1));
for (const [name, make] of Object.entries({ texts: textCases, json: jsonCases, values: valueCases, more: moreCases })) if (group === undefined || name === group) make(made);
const all = made.all.filter((x) => only === undefined || x.call[0] === only);

const answersOf = (calls: readonly Case["call"][], program = resolve(import.meta.dirname, "../../core/.lake/build/bin/texts"), ...args: string[]): string[] => {
  const input = calls.map((call) => `${JSON.stringify(call)}\n`).join("");
  const run = spawnSync(program, args, { input, maxBuffer: 2 ** 30, encoding: "utf8" });
  if (run.status !== 0) throw new Error(run.stderr || String(run.error));
  return run.stdout.split("\n");
};
const answers = answersOf(all.map((x) => x.call));
const unknown = answers.find((answer) => answer.startsWith('"there\'s no function'));
if (unknown !== undefined) throw new Error(unknown);

const other = process.env["ANSWERS"]?.split(" ");
if (other !== undefined) {
  // This also compares the messages for mistakes, which the frozen library doesn't have.
  const theirs = answersOf(all.map((x) => x.call), ...(other as [string]));
  const at = all.findIndex((_, i) => theirs[i] !== answers[i]);
  if (at !== -1) throw new Error(`${JSON.stringify(all[at]!.call)}\n  Lean  ${answers[at]}\n  other ${theirs[at]}`);
  console.log(`${all.length} answers of the other program are the same as in Lean`);
}

const recording = process.env["RECORD"];
if (recording !== undefined) {
  const most = Number(process.env["MOST"] ?? Infinity);
  const [always, others] = [all.filter((x) => x.always), all.filter((x) => !x.always)].map((cases) => cases.map((x) => x.call)) as [Case["call"][], Case["call"][]];
  // Each kind of value has rules of its own.
  const groups = Map.groupBy(others, ([f, first]) => (f === "value" ? JSON.stringify(typeof first === "object" ? Object.keys(first!) : first) : f));
  const chosen = [...always, ...[...groups.values()].flatMap((calls) => {
    // Every locale, but only two of its days.
    if (calls[0]![0] === "moments" && most < Infinity) return calls.map(([f, tag, days], i) => [f, tag, [i * 2, i * 2 + 1].map((n) => (days as string[])[n % (days as string[]).length])] as const);
    // Evenly from all cases of a group, because neighbours are often alike.
    return calls.length <= most ? calls : Array.from({ length: most }, (_, n) => calls[Math.floor((n * calls.length) / most)]!);
  })];
  const values = answersOf(chosen);
  const lines = chosen.map((call, i) => JSON.stringify({ args: [JSON.stringify(call)], kind: "call", name: "Texts.answer", value: values[i] }));
  writeFileSync(recording, `${lines.join("\n")}\n`);
  console.log(`${lines.length} calls are in ${recording}`);
}

const documented = new Set([...readFileSync(resolve(import.meta.dirname, "../differences.md"), "utf8").matchAll(/^### `([\w-]+)`/gm)].map(([, name]) => name));
const counts = new Map<string, number>();
const accepted = new Map<string, number>();
let wrong = 0;
all.forEach(({ call, expected, fits, known }: Case, i) => {
  const [f] = call;
  counts.set(f, (counts.get(f) ?? 0) + 1);
  const actual: unknown = JSON.parse(answers[i]!);
  if (fits === undefined ? JSON.stringify(actual) === JSON.stringify(expected) : fits(actual)) return;
  const difference = known?.(actual);
  if (difference !== undefined && documented.has(difference)) {
    accepted.set(difference, (accepted.get(difference) ?? 0) + 1);
    return;
  }
  wrong++;
  // Of two lists, only the first item that differs is shown.
  const at = Array.isArray(expected) && Array.isArray(actual) ? expected.findIndex((x, n) => JSON.stringify(x) !== JSON.stringify(actual[n])) : -1;
  const shown = (value: unknown): string => (JSON.stringify(at === -1 ? value : (value as unknown[])[at]) ?? "nothing").slice(0, 300);
  if (wrong <= 20) console.log(`${JSON.stringify(call).slice(0, 200)}\n  frozen ${shown(expected)}\n  Lean   ${shown(actual)}`);
});
for (const [f, count] of counts) console.log(f.padEnd(14), String(count).padStart(7));
for (const [name, count] of accepted) console.log(`accepted: ${name}`.padEnd(40), String(count).padStart(7));
console.log(`${all.length} cases, ${wrong} that nobody expects`);
process.exitCode = wrong === 0 ? 0 : 1;
