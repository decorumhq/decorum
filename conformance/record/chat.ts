/*
 * Records the website chat of the TypeScript library:
 *
 *   node conformance/record/chat.ts [the copy of the repository to record from]
 *
 * It writes the small files into `conformance/` and the large ones into `../decorum-recordings/`. The same copy
 * always gives the same files. `README.chat.md` explains what's in them.
 */
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { configs } from "./chat/agents.ts";
import { type Case, cases } from "./chat/cases.ts";
import { agentsOfStories, story } from "./chat/crowd.ts";
import { answered, languages, stores, strange, tokens, unusual } from "./chat/functions.ts";
import { atOnce, sound } from "./chat/orders.ts";
import { pages } from "./chat/pages.ts";
import { random, Stage } from "./chat/stage.ts";
import { type Agent, agentOf, type Json, load, whole } from "./chat/world.ts";
import { frozenCopy, largeRecordings } from "./places.ts";

const [frozen = frozenCopy, part] = process.argv.slice(2);
const { feedOf } = await load(frozen);
const agents = new Map<string, Agent>(Object.entries(configs).map(([name, config]) => [name, agentOf(name, config)]));

/** The logs of all chats so far, with the name of the agent. */
const logs: (readonly [agent: string, log: readonly Json[]])[] = [];

/** Plays the cases and returns their lines, or only the ones of the servers or of the pages. With `check`, everything has to be
 * the way that a chat guarantees it. */
async function linesOf(list: readonly Case[], { only = "", check = false, seed = () => 1 }: { only?: string; check?: boolean; seed?: (nth: number) => number } = {}): Promise<unknown[]> {
  const lines: unknown[] = [];
  for (const [nth, [name, about, run]] of list.entries()) {
    const stage = new Stage(agents, seed(nth));
    try {
      await run(stage);
      if (check) sound(stage, agents, feedOf);
    } catch (error) {
      process.stderr.write(`${name}\n${stage.lines.slice(-6).map((line) => JSON.stringify(line).slice(0, 1500)).join("\n")}\n`);
      throw error;
    }
    lines.push({ case: name, about }, ...stage.lines.filter(({ who }) => who.startsWith(only)), { end: stage.now });
    for (const { about: { agent }, log } of stage.store.values()) logs.push([[...agents.values()].find(({ version }) => version === agent)!.agent, log]);
  }
  return lines;
}

const stories = (numbers: readonly number[]): Promise<unknown[]> =>
  linesOf(numbers.map((n): Case => {
    const agent = agentsOfStories[n % agentsOfStories.length]!;
    return [`story ${n}`, `A random chat with \`${agent}\`.`, story(agent)];
  }), { check: true, seed: (nth) => numbers[nth]! });

/** Calls of single functions. The logs are from the chats before. */
function functions(seed: number, some: number): Promise<Json[]> {
  const chance = random(seed);
  const long = logs.filter(([, log]) => log.length > 4);
  return answered([...tokens(chance, some), ...Array.from({ length: some }, () => strange(...chance.one(long), chance))], agents);
}

function write(path: string, lines: readonly unknown[]): void {
  for (const line of lines) if (JSON.stringify(whole(line)) !== JSON.stringify(line)) throw new Error(`other languages can't read this: ${JSON.stringify(line).slice(0, 300)}`);
  const text = lines.map((line) => `${JSON.stringify(line)}\n`).join("");
  const bytes = gzipSync(text, { level: 9 });
  writeFileSync(path, bytes);
  process.stdout.write(`${path}: ${lines.length} lines, ${text.length} characters, ${bytes.length} bytes\n`);
}

const large = largeRecordings;
if (part !== undefined) {
  const first = 1000 * Number(part);
  write(join(large, `chat-${part}.jsonl.gz`), [...agents.values(), ...await stories(Array.from({ length: 200 }, (_, i) => first + i)), ...await functions(first, 500)]);
} else {
  const here = (name: string): string => fileURLToPath(new URL(`../${name}`, import.meta.url));
  mkdirSync(large, { recursive: true });
  // The large files are recorded at the same time, each by a process of its own.
  const parts = [1, 2, 3, 4].map((n) => new Promise<void>((done, fail) =>
    spawn(process.execPath, [fileURLToPath(import.meta.url), frozen, String(n)], { stdio: "inherit" }).on("exit", (code) => (code === 0 ? done() : fail(new Error(`part ${n} failed`))))));
  write(here("chat-client.jsonl.gz"), await linesOf(pages, { only: "p" }));
  write(here("chat.jsonl.gz"), [
    ...agents.values(), ...await linesOf(cases), ...await linesOf(atOnce, { check: true }), ...await stories([1, 2, 3, 4, 5, 6, 7, 8]), ...await answered([...stores, ...languages, ...unusual(...logs[0]!)], agents), ...await functions(1, 40),
  ]);
  await Promise.all(parts);
}
