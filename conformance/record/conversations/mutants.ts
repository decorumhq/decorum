/**
 * Changes the frozen code in one place at a time, in a copy, and counts how many of these mistakes the small set notices.
 *
 *     node conformance/record/conversations/mutants.ts <empty folder> [--frozen <folder>] [--large <recording>] [file.ts …]
 *
 * With --large, it looks there for a conversation that notices what the small set doesn't, and adds it to killers.json.
 * `choose.ts` then takes it. The recording should be sorted by length, so that the first one is the shortest.
 */
import { spawn } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { frozenCopy } from "../places.ts";

const { positionals: [folder = "", ...wanted], values: { frozen = frozenCopy, large } } =
  parseArgs({ allowPositionals: true, options: { frozen: { type: "string" }, large: { type: "string" } } });
const files = wanted.length > 0 ? wanted : ["conversation.ts", "model.ts", "voice.ts", "languages.ts", "journal.ts", "transfer.ts", "fallback.ts"];
interface Mutant { readonly file: string; readonly line: number; readonly from: number; readonly to: number; readonly text: string; readonly was: string; readonly killer?: string | undefined }

const operators: Readonly<Record<string, string>> = { "===": "!==", "!==": "===", "<": "<=", "<=": "<", ">": ">=", ">=": ">", "&&": "||", "||": "&&", "+": "-", "-": "+", true: "false", false: "true" };
/** The code with everything in comments, texts and patterns replaced by dots. */
const masked = (text: string): string => text.replace(/\/\*[^]*?\*\/|\/\/.*|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|(?<=[(,=?&|] ?)\/(?![/*\s])(?:\\.|\[(?:\\.|[^\]\\\n])*\]|[^/\\\n])+\/\w*/g, (all) => all.replaceAll(/[^\n]/g, "."));
const closing = (code: string, open: number): number => {
  let depth = 0;
  for (let i = open; i < code.length; i++) if (code[i] === "(") depth++; else if (code[i] === ")" && --depth === 0) return i;
  return open;
};
const mutants: Mutant[] = [];
for (const file of files) {
  const text = readFileSync(join(frozen, "typescript/src", file), "utf8"), code = masked(text);
  const add = (from: number, to: number, by: string): void => {
    try {
      stripTypeScriptTypes(text.slice(0, from) + by + text.slice(to));
    } catch {
      return; // It isn't a program anymore.
    }
    mutants.push({ file, line: text.slice(0, from).split("\n").length, from, to, text: by, was: text.slice(Math.max(text.lastIndexOf("\n", from) + 1, from - 50), to + 40).replaceAll(/\s+/g, " ") });
  };
  for (const m of code.matchAll(/(?<= )(?:===|!==|<=|>=|<|>|&&|\|\||\+|-)(?= )|\b(?:true|false)\b/g)) add(m.index, m.index + m[0].length, operators[m[0]]!);
  for (const m of code.matchAll(/(?<![\w.#"])\d[\d_]*(?![\w.])/g)) add(m.index, m.index + m[0].length, String(Number(m[0].replaceAll("_", "")) + 1));
  for (const m of code.matchAll(/(?<=[( ])!(?=[\w(#.])/g)) add(m.index, m.index + 1, "");
  for (const m of code.matchAll(/\b(?:if|while) (?=\()/g)) {
    const from = m.index + m[0].length, to = closing(code, from) + 1;
    if (m[0] === "if ") add(from, to, "(true)");
    add(from, to, "(false)");
  }
  for (const m of code.matchAll(/^ +(?!(?:const|let|return|import|export|type|case|throw|readonly|static|async|if|for|else|break|continue)\b)(?:void |await )?[\w#.][^\n{}]*;$|\breturn;/gm)) add(m.index + (m[0].length - m[0].trimStart().length), m.index + m[0].length, ";");
}

const check = fileURLToPath(new URL("../check-conversations.ts", import.meta.url)), recording = fileURLToPath(new URL("../../conversations.jsonl.gz", import.meta.url));
const survivors: Mutant[] = [];
const killersFile = new URL("killers.json", import.meta.url);
const killers = new Set(existsSync(killersFile) ? JSON.parse(readFileSync(killersFile, "utf8")) as string[] : []);
/** How many didn't end in time. They count as noticed, but on a busy computer the time may just have been too short. */
let late = 0;
/** The name of the first conversation that is different. */
const differs = (copy: string, against: string): Promise<string | undefined> => new Promise((done) => {
  const child = spawn(process.execPath, ["--no-warnings", check, against, copy, "--first"], { stdio: ["ignore", "pipe", "ignore"], timeout: 240_000 });
  let text = "";
  child.stdout.on("data", (some) => (text += some));
  child.on("close", (code) => {
    if (code === null) late++;
    done(code === 0 || (code === null && against === large) ? undefined : text.split(/[ \n]/, 1)[0]!);
  });
});
const todo = [...mutants.entries()];
await Promise.all(Array.from({ length: 8 }, async () => {
  for (let next = todo.shift(); next !== undefined; next = todo.shift()) {
    const [i, mutant] = next;
    const copy = join(folder, String(i)), src = join(copy, "typescript/src");
    mkdirSync(src, { recursive: true });
    cpSync(join(frozen, "typescript/src"), src, { recursive: true });
    const text = readFileSync(join(src, mutant.file), "utf8");
    writeFileSync(join(src, mutant.file), text.slice(0, mutant.from) + mutant.text + text.slice(mutant.to));
    if (await differs(copy, recording) === undefined) {
      const killer = large === undefined ? undefined : await differs(copy, large);
      if (killer?.includes("/")) killers.add(killer);
      survivors.push({ ...mutant, killer });
    }
    rmSync(copy, { recursive: true });
  }
}));
if (large !== undefined) writeFileSync(killersFile, `${JSON.stringify([...killers].toSorted(), null, 1)}\n`);
for (const file of files) {
  const [all, left] = [mutants, survivors].map((some) => some.filter((m) => m.file === file));
  console.log(`${file}: ${all!.length - left!.length} of ${all!.length} noticed`);
  for (const { line, was, text, killer } of left!.toSorted((a, b) => a.line - b.line)) console.log(`  ${file}:${line}  ${was}  ->  ${text.replaceAll(/\s+/g, " ").slice(0, 70)}${killer === undefined ? "" : `  (${killer} notices)`}`);
}
console.log(`${late} didn't end within four minutes`);
