#!/usr/bin/env node
/* The entry point of `npx decorum-ai`. It only loads run.ts after checking that this version of Node can run it. */

import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";

const needed = 24;
if (Number.parseInt(process.versions.node, 10) < needed) {
  console.error(`Decorum needs Node ${needed} or later, and this is Node ${process.versions.node}. Get it at https://nodejs.org.`);
  process.exit(1);
}

/** Returns the folder of the `decorum-ai` package that the agent uses, if it isn't this one. An agent and the engine that runs it
 * have to come from the same copy of the package. */
function copyOfProject(): string | undefined {
  const here = join(import.meta.dirname, "../..");
  const agent = resolve(process.argv.slice(3).find((arg) => !arg.startsWith("-") && existsSync(arg)) ?? ".", "agent.ts");
  try {
    const root = join(dirname(createRequire(agent).resolve("decorum-ai")), "..");
    return root === here ? undefined : root;
  } catch {
    return undefined; // It isn't installed there. If the agent needs it, the user gets an error when the agent is loaded.
  }
}

const copy = copyOfProject();
const { run } = copy === undefined ? await import("./run.ts") : createRequire(import.meta.url)(join(copy, "dist/cli/run.js")) as typeof import("./run.ts");
const code = await run(process.argv.slice(2));
// An agent may keep something open, such as a database connection, and Node would wait for that. So we exit ourselves, once
// everything that was printed has been written.
process.stdout.write("", () => process.stderr.write("", () => process.exit(code)));
