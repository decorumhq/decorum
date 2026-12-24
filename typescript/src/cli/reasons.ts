import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { AgentError } from "../define.ts";
import { Problem } from "./command.ts";

/*
 * Turns errors into short messages that say where something went wrong, what it was, and what to do about it.
 */

/** Explains why a file of the project couldn't be loaded. An `AgentError` is returned as it is, because it already has a list of
 * problems. */
export function whyNotLoaded(error: unknown, file: string): AgentError | Problem {
  if (error instanceof AgentError || error instanceof Problem) return error;
  if (!(error instanceof Error)) return new Problem(`${near(file)}: ${String(error)}`);
  const { code } = error as NodeJS.ErrnoException;
  const place = placeOf(error);
  const problem = code === "ERR_MODULE_NOT_FOUND" ? notFound(error)
    // A syntax error that the user's code throws, for example in JSON.parse, has a place in the stack.
    : error instanceof SyntaxError && place === undefined ? notRead(error, file)
    : new Problem(`${place ?? near(file)}: ${String(error)}`);
  problem.cause = error;
  return problem;
}

function notFound(error: Error): Problem {
  const [, kind, what = "", by = ""] = /^Cannot find (module|package) '(.+?)' imported from (.+)$/s.exec(error.message) ?? [];
  if (kind === undefined) return new Problem(error.message);
  if (kind === "package") return new Problem(`${near(by)} imports "${what}", which isn't installed. Run: npm install ${what}`);
  const path = (to: string): string => relative(dirname(by), to).replaceAll("\\", "/").replace(/^(?!\.)/, "./");
  const meant = [`${what}.ts`, `${what}.js`, what.replace(/\.js$/, ".ts")].find(existsSync);
  const hint = meant === undefined ? "" : ` Write "${path(meant)}" instead, because Node needs the file extension.`;
  return new Problem(`${near(by)} imports "${path(what)}", which doesn't exist.${hint}`);
}

function notRead(error: SyntaxError, file: string): Problem {
  // Before the stack, Node prints the file and the line number, then the code, and a ^ under the part that's wrong.
  const marked = /^(.+):(\d+)\n([^]+?)\n *\^/m;
  const [, at, line, code = ""] = marked.exec(error.stack ?? "") ?? marked.exec(lastWordsOf(file)) ?? [];
  const place = at === undefined ? near(file) : `${near(at.startsWith("file:") ? fileURLToPath(at) : at)}:${line}`;
  const wrong = code.split("\n").at(-1)!.trim();
  const shown = wrong === "" ? "" : `\n    ${wrong.length > 100 ? `${wrong.slice(0, 100)}…` : wrong}`;
  const hint = (error as NodeJS.ErrnoException).code === "ERR_UNSUPPORTED_TYPESCRIPT_SYNTAX" ? " Node runs TypeScript by removing the types, so syntax that has to be compiled, like enums, doesn't work."
    : /does not provide an export named '(.+)'/.test(error.message) ? " If it's a type, import it with: import type"
    : /import statement outside a module/.test(error.message) ? ' Add this to your package.json: "type": "module"'
    : "";
  // The parser's message about an unexpected token can be several lines long. The place is more helpful, so we cut the rest.
  const what = error.message.replace(/^(Unexpected token) .+$/s, "$1").replace(/\.?$/, ".");
  return new Problem(`${place}: ${what}${hint}${shown}`);
}

/** Runs a file in a new process and returns the error it prints. For some mistakes, Node only shows the place when a process ends
 * because of them. None of the code in the file runs before that. */
const lastWordsOf = (file: string): string => spawnSync(process.execPath, [file], { encoding: "utf8", timeout: 5000 }).stderr;

/** Returns the first place in the stack that's in a file of the project, and not in a package or in Node. */
function placeOf(error: Error): string | undefined {
  const engine = resolve(import.meta.dirname, "..");
  for (const [, url, line] of (error.stack ?? "").matchAll(/(file:\/\/[^\s)]+?):(\d+):\d+/g)) {
    const file = fileURLToPath(url!);
    if (!file.startsWith(engine) && !file.includes("node_modules")) return `${near(file)}:${line}`;
  }
  return undefined;
}

/** Returns a path relative to the current folder, or the full path if the file is somewhere else. */
export const near = (file: string): string => {
  const path = relative(process.cwd(), file);
  return path.startsWith("..") ? file : path;
};

/** Describes an error in a conversation in one sentence. `where` is the second argument of `onError`. */
export function whatFailed(error: unknown, where: string): string {
  if (!where.startsWith("running ")) return `Error while ${where}: ${whyNoAnswer(error)}`;
  const place = error instanceof Error ? placeOf(error) : undefined;
  return `Error while ${where}: ${String(error)}${place === undefined ? "" : ` (${place})`}`;
}

/** Explains why a model doesn't respond, and what to do about it. */
export function whyNoAnswer(error: unknown): string {
  const { name, status, cause } = error as { name?: string; status?: number; cause?: unknown };
  if (name === "CredentialsError" || status === 401) {
    return "The provider didn't accept your key, or there isn't one. For Claude, run `ant auth login` or set ANTHROPIC_API_KEY. For Gemini, set GEMINI_API_KEY. For other providers, set OPENAI_API_KEY.";
  }
  if (status === undefined && cause !== undefined) return `Can't reach the provider: ${rootOf(error)}.`;
  // The provider's own message is somewhere in the JSON of its response.
  const [, said] = /"message":\s*("(?:[^"\\]|\\.)*")/.exec(String(error)) ?? [];
  return said === undefined ? String(error) : `The provider says: ${JSON.parse(said)} (${status})`;
}

/** Returns the message of the original cause, such as `connect ECONNREFUSED 127.0.0.1:80`. */
export function rootOf(error: unknown): string {
  const { message, code, cause } = error as NodeJS.ErrnoException;
  return cause === undefined ? message || String(code) : rootOf(cause);
}
