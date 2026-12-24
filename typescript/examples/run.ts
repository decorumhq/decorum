/*
 * Runs a command of decorum-ai with an example, by its number or name: `npm run chat -- 05`, or `npm run web`.
 */

import { fileURLToPath } from "node:url";
import { run } from "../src/cli/run.ts";
import { folderOf } from "./index.ts";

const [command = "", ...given] = process.argv.slice(2);
const args = given.map((arg) => folderOf(arg) ?? arg);
// Without a name, `dev` lists all examples to choose from, and the other commands use example 13.
const usual = command === "dev" ? fileURLToPath(new URL(".", import.meta.url)) : folderOf("support")!;
const named = given.some((arg) => folderOf(arg) !== undefined);
process.exitCode = await run([command, ...args, ...(named ? [] : [usual])]);
