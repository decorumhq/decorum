import { execFile } from "node:child_process";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after } from "node:test";
import { pathToFileURL } from "node:url";
import { stripVTControlCharacters } from "node:util";

/* Creates projects in temporary folders, and runs the command line in them. */

const src = join(import.meta.dirname, "../src");
const folders: string[] = [];
after(() => folders.forEach((folder) => rmSync(folder, { recursive: true, force: true, maxRetries: 5 })));

/** What the files of a project import, so that they use the library's source without a build. It's a URL, because `D:\…` can't be imported. */
export const library = JSON.stringify(pathToFileURL(join(src, "index.ts")).href);

/** Creates a temporary folder with these files. */
export function project(files: Readonly<Record<string, string | object>> = {}): string {
  const folder = realpathSync(mkdtempSync(join(tmpdir(), "decorum-")));
  folders.push(folder);
  for (const [name, content] of Object.entries(files)) put(folder, name, content);
  return folder;
}

export function put(folder: string, name: string, content: string | object): void {
  mkdirSync(dirname(join(folder, name)), { recursive: true });
  writeFileSync(join(folder, name), typeof content === "string" ? content : JSON.stringify(content));
}

export interface Outcome {
  readonly code: number;
  readonly out: string;
  readonly err: string;
}

/** Runs a program in a folder. Its stdin is closed, and it only has an API key if `env` contains one. */
export const start = (program: string, args: readonly string[], cwd: string, env: Readonly<Record<string, string>> = {}): Promise<Outcome> =>
  new Promise((resolve) => {
    execFile(program, args, { cwd, timeout: 60_000, env: { PATH: process.env["PATH"], HOME: process.env["HOME"], ...env } }, (error, out, err) => {
      resolve({ code: typeof error?.code === "number" ? error.code : error === null ? 0 : -1, out: stripVTControlCharacters(out), err: stripVTControlCharacters(err) });
    }).stdin!.end();
  });

/** Runs `decorum-ai` in a folder. If one of the arguments contains a space, pass them as a list. */
export const decorum = (cwd: string, args: string | readonly string[], env?: Readonly<Record<string, string>>): Promise<Outcome> =>
  start(process.execPath, [join(src, "cli/main.ts"), ...(typeof args === "string" ? args.split(" ") : args)], cwd, env);
