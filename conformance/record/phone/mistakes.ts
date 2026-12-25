import { execFile } from "node:child_process";
import { readFileSync } from "node:fs";
import { createRequire, stripTypeScriptTypes } from "node:module";
import type { Mistake } from "./world.ts";
import { frozenCopy } from "../places.ts";

/*
 * Plants mistakes in the phone code, one at a time, and lists those that the recordings don't notice. The frozen files stay as
 * they are, because a mistake is only made while a file is loaded.
 *
 *   node --expose-internals mistakes.ts [frozen copy] [places] [part/parts] [recordings]
 *
 * The places are separated by commas. Each one is a file, or a line in a file: twilio/call,twilio/relay:90
 */

const [path = frozenCopy, places = "", share = "1/1", ...recordings] = process.argv.slice(2);
const [part, all] = share.split("/").map(Number) as [number, number];
const jobs = 6;
/** The parser that comes with Node. */
const { parse } = createRequire(import.meta.url)("internal/deps/acorn/acorn/dist/acorn");

const phone = ["acts", "call", "calls", "dialling", "frames", "phone", "playback", "recent", "relay", "signature", "socket", "twiml", "webhooks", "xml"];
const wanted = (places === "" ? ["transfer", "journal", ...phone.map((name) => `twilio/${name}`)] : places.split(",")).map((place) => place.split(":") as [string, string?]);

const swaps: Readonly<Record<string, string>> = { "===": "!==", "!==": "===", "<": "<=", "<=": "<", ">": ">=", ">=": ">", "+": "-", "-": "+", "*": "+", "/": "*", "+=": "=", "??=": "=" };

interface Planted extends Mistake {
  readonly line: number;
  readonly was: string;
}

function mistakesIn(file: string): Planted[] {
  // Without the types, everything is still in the same place.
  const source = stripTypeScriptTypes(readFileSync(`${path}/typescript/${file}`, "utf8"));
  const found: Planted[] = [];
  const text = ({ start, end }: any): string => source.slice(start, end);
  const put = (from: number, to: number, text: string): void => {
    found.push({ file, from, to, text, line: source.slice(0, from).split("\n").length, was: source.slice(from, to) });
  };
  const change = (node: any, to: string): void => put(node.start, node.end, to);
  const visit = (node: any, parent: any): void => {
    const { type } = node;
    if (type === "ImportDeclaration" || type === "ExportNamedDeclaration" && node.source !== null) return;
    if (type === "BinaryExpression" || type === "AssignmentExpression") {
      const from = source.indexOf(node.operator, node.left.end);
      if (node.operator in swaps) put(from, from + node.operator.length, swaps[node.operator]!);
    }
    if (type === "LogicalExpression") for (const one of [node.left, node.right]) change(node, `(${text(one)})`);
    if (type === "ConditionalExpression") for (const one of [node.consequent, node.alternate]) change(node, `(${text(one)})`);
    if (type === "UnaryExpression" && node.operator === "!") change(node, `(${text(node.argument)})`);
    if (type === "Literal" && !(parent.type === "Property" && parent.key === node)) {
      if (typeof node.value === "number") change(node, `(${node.raw} + 1)`);
      if (typeof node.value === "boolean") change(node, String(!node.value));
      if (typeof node.value === "string") change(node, JSON.stringify(`${node.value}x`));
    }
    if (type === "TemplateElement" && node.value.raw.trim() !== "") change(node, `${node.value.raw}x`);
    if (type === "ExpressionStatement") change(node, ";");
    if (type === "IfStatement") for (const to of ["true", "false"]) change(node.test, to);
    for (const [key, child] of Object.entries(node)) {
      if (key === "parent" || typeof child !== "object" || child === null) continue;
      for (const one of Array.isArray(child) ? child : [child]) if (typeof one?.type === "string") visit(one, node);
    }
  };
  visit(parse(source, { ecmaVersion: "latest", sourceType: "module" }), undefined);
  return found;
}

const planted = [...new Set(wanted.map(([name]) => name))].flatMap((name) => mistakesIn(`src/${name}.ts`)
  .filter(({ line }) => wanted.some(([file, only = line]) => file === name && +only === line))).filter((_, i) => i % all === part - 1);
console.log(`${planted.length} mistakes`);
/** What became of the mistakes. A mistake that isn't JavaScript says nothing, and one that takes too long may only have met a busy machine. */
const found = { noticed: [] as string[], missed: [] as string[], "too slow": [] as string[], "not JavaScript": [] as string[] };
async function work(): Promise<void> {
  for (let one = planted.shift(); one !== undefined; one = planted.shift()) {
    const { file, line, was, from, to, text } = one;
    const how = await new Promise<keyof typeof found>((resolve) => {
      const args = [`${import.meta.dirname}/../check-phone.ts`, `--mistake=${JSON.stringify({ file, from, to, text })}`, path, ...recordings];
      execFile(process.execPath, args, { timeout: 90_000, maxBuffer: 2 ** 28 }, (error, stdout, stderr) =>
        resolve(error === null ? "missed" : error.killed ? "too slow" : /^SyntaxError|ERR_INVALID_TYPESCRIPT_SYNTAX/m.test(stderr) ? "not JavaScript" : "noticed"));
    });
    const what = `${file}:${line}: ${was.replaceAll(/\s+/g, " ").slice(0, 120)}  ->  ${text.replaceAll(/\s+/g, " ").slice(0, 120)}`;
    found[how].push(what);
  }
}
await Promise.all(Array.from({ length: jobs }, work));
for (const [how, all] of Object.entries(found)) {
  if (how !== "noticed") for (const one of all.sort()) console.log(`${how}: ${one}`);
  console.log(`${how}: ${all.length}`);
}
