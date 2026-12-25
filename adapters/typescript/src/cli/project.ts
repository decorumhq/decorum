import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { basename, dirname, extname, join, relative, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { parseEnv } from "node:util";
import type { Agent } from "../define.ts";
import type { Eval } from "../evals.ts";
import { Problem } from "./command.ts";
import { whyNotLoaded } from "./reasons.ts";
import { settingsIn } from "./settings.ts";

/** Where to find an agent. */
export interface Source {
  /** The name that we show for it: the name of its file, or of the folder if the file is just called `agent`. */
  readonly name: string;
  readonly file: string;
  /** The folder of its project, which can have a decorum.json and a .env. It's the nearest folder, from the file upwards, with a
   * decorum.json or a package.json. */
  readonly folder: string;
}

export interface Loaded extends Source {
  /** Returns the agent. If its file exports a function, every call creates a new one, and they share nothing. */
  readonly make: () => Agent;
  /** Whether the file exports a function that creates the agent, and not the agent itself. */
  readonly makes: boolean;
  /** The values that your app would provide at the beginning, by the name of the `given` fact. */
  readonly start: Readonly<Record<string, unknown>>;
}

const endings = [".ts", ".js", ".mjs"];

/** Returns the agents at these paths. Each path can be a file, a project folder, or a folder with several project folders in it. */
export const sourcesAt = (paths: readonly string[]): Source[] => (paths.length > 0 ? paths : ["."]).flatMap(filesAt).map(sourceOf);

/** Returns the agent for a command that can only work with one. */
export function sourceAt(paths: readonly string[], command: string): Source {
  const [first, second] = sourcesAt(paths);
  if (second === undefined) return first!;
  throw new Problem(`There are several agents here. Pass the one you want, for example: decorum-ai ${command} ${relative(process.cwd(), first!.file)}`);
}

function filesAt(path: string): string[] {
  const at = resolve(path);
  if (!existsSync(at)) throw new Problem(`${path} doesn't exist.`);
  if (!statSync(at).isDirectory()) return [at];
  const own = agentIn(at);
  if (own !== undefined) return [own];
  const inside = readdirSync(at, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && !entry.name.startsWith(".") && entry.name !== "node_modules")
    .map((entry) => join(at, entry.name)).toSorted().flatMap((folder) => agentIn(folder) ?? []);
  if (inside.length > 0) return inside;
  throw new Problem(`No agent found in ${path === "." ? "this folder" : path}. It has no agent.ts, and no decorum.json that points to another file. Pass the path of the agent, or create a project with: npx decorum-ai init`);
}

/** Returns the file with the agent of a project: the one set in its decorum.json, or agent.ts. */
function agentIn(folder: string): string | undefined {
  let agent: string | undefined;
  let wrong: unknown;
  try {
    ({ agent } = settingsIn(folder));
  } catch (error) {
    wrong = error;
  }
  if (agent === undefined) {
    const usual = endings.map((ending) => join(folder, `agent${ending}`)).find(existsSync);
    // If there is an agent, the commands that need the settings report what's wrong with them, along with all other problems.
    if (usual === undefined && wrong !== undefined) throw wrong;
    return usual;
  }
  const file = resolve(folder, agent);
  if (!existsSync(file)) throw new Problem(`decorum.json says the agent is in ${agent}, but that file doesn't exist.`);
  return file;
}

function sourceOf(file: string): Source {
  const name = basename(file, extname(file));
  return { name: name === "agent" ? basename(dirname(file)) : name, file, folder: projectOf(dirname(file)) };
}

function projectOf(folder: string): string {
  for (let at = folder; ; at = dirname(at)) {
    if (["decorum.json", "package.json"].some((name) => existsSync(join(at, name)))) return at;
    if (at === dirname(at)) return folder;
  }
}

/** Reads the variables in the .env of a project. Variables that are already set take precedence, and empty ones are ignored. */
export function readEnv({ folder }: Source): void {
  const file = join(folder, ".env");
  if (!existsSync(file)) return;
  for (const [name, value] of Object.entries(parseEnv(readFileSync(file, "utf8")))) if (value) process.env[name] ??= value;
}

export async function load(source: Source): Promise<Loaded> {
  const { default: made, start = {}, ...others } = await moduleAt(source.file) as { default?: unknown; start?: Record<string, unknown> };
  const name = basename(source.file);
  if (made === undefined) {
    const [named] = Object.entries(others).find(([, value]) => isAgent(value)) ?? [];
    throw new Problem(`${name} has no default export. ${named === undefined ? "Export the agent like this: export default agent({ … });" : `Add this at the end: export default ${named};`}`);
  }
  const make = (): Agent => {
    const agent = typeof made === "function" ? madeBy(made as () => unknown, source) : made;
    if (isAgent(agent)) return agent;
    const hint = agent instanceof Promise ? " The function can't be async, so await what it needs at the top of the file." : "";
    throw new Problem(`The default export of ${name} must be an agent, or a function that returns one.${hint}`);
  };
  return { ...source, start, make, makes: typeof made === "function" };
}

function madeBy(make: () => unknown, { file }: Source): unknown {
  try {
    return make();
  } catch (error) {
    throw whyNotLoaded(error, file);
  }
}

const isAgent = (value: unknown): value is Agent => typeof value === "object" && value !== null && "spec" in value && "makers" in value;

/** Returns the evals of an agent, if there are any. They're the default export of `evals.ts` next to it, or the export `evals` of
 * its own file. */
export async function evalsOf({ file }: Source): Promise<{ readonly evals: readonly Eval[]; readonly today?: string } | undefined> {
  const beside = endings.map((ending) => join(dirname(file), `evals${ending}`)).find(existsSync);
  const { default: main, evals = beside && main, today } = await moduleAt(beside ?? file) as { default?: unknown; evals?: unknown; today?: string };
  if (evals === undefined && beside === undefined) return undefined;
  if (!Array.isArray(evals)) throw new Problem(`The ${beside === undefined ? "export evals" : "default export"} of ${basename(beside ?? file)} must be an array of evals: [ … ]`);
  return { evals: evals as Eval[], ...(today !== undefined && { today }) };
}

export async function moduleAt(file: string): Promise<Record<string, unknown>> {
  try {
    return await import(pathToFileURL(file).href) as Record<string, unknown>;
  } catch (error) {
    throw whyNotLoaded(error, file);
  }
}
