/*
 * 26 · An agent in JSON with Python tools
 *
 * This library assistant renews books. Apart from your code, the whole agent is plain data in `agent.json`. That means
 * the code can run somewhere else, and you can write it in any language. Here it's in `tools.py`, which gets a signed
 * request for every lookup and act.
 *
 * New: fromConfig, remote
 */

import { type ChildProcess, spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { type AgentConfig, fromConfig, remote, type Tools } from "../../src/index.ts";

// You can write this by hand, keep it in a database, or generate it from an agent in TypeScript with `toConfig`.
const config = JSON.parse(readFileSync(new URL("agent.json", import.meta.url), "utf8")) as AgentConfig;

/** Checks the data and makes an agent from it. If your tools are already running, this is all you need:
 * `makeAgent(remote({ url: "https://example.com/tools", secret }))`. */
export default function makeAgent(tools: Tools = python()) {
  return fromConfig(config, tools);
}

/** Starts tools.py when one of the tools is needed, so you don't have to start anything yourself. Needs Python 3.9 or
 * later. */
function python(): Tools {
  const secret = randomBytes(32).toString("hex"); // New each time, because this program also starts tools.py. Yours has to stay the same.
  let url: Promise<string> | undefined;
  return async (name, values, call) => remote({ url: await (url ??= startPython(secret)), secret })(name, values, call);
}

const running: ChildProcess[] = [];
process.once("exit", () => running.forEach((child) => child.kill()));

/** Returns the address of tools.py, once it's ready. */
export async function startPython(secret: string): Promise<string> {
  const child = spawn("python3", [fileURLToPath(new URL("tools.py", import.meta.url))], {
    env: { ...process.env, DECORUM_SECRET: secret, PORT: "0" }, // Any free port.
    stdio: ["ignore", "pipe", "inherit"],
  });
  await once(child, "spawn");
  running.push(child);
  child.unref(); // This program can end while tools.py is still running. The handler above then stops it.
  for await (const address of child.stdout) return String(address).trim(); // The address is the first thing it prints.
  throw new Error("tools.py did not start");
}
