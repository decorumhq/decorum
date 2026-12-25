import { parseArgs, styleText } from "node:util";
import { AgentError } from "../define.ts";
import { type Command, Problem } from "./command.ts";
import { version } from "./version.ts";

/** The commands by name. Only the file of the command that's used is loaded. */
export const commands: Readonly<Record<string, () => Promise<{ default: Command }>>> = {
  init: () => import("./init.ts"),
  dev: () => import("./dev.ts"),
  chat: () => import("./chat.ts"),
  check: () => import("./check.ts"),
  evals: () => import("./evals.ts"),
  deploy: () => import("./deploy.ts"),
};

/** Runs a command, prints an error if it fails, and resolves with the exit code. */
export async function run(args: readonly string[]): Promise<number> {
  const debug = args.includes("--debug");
  const [name, ...rest] = args.filter((arg) => arg !== "--debug");
  try {
    if (name === undefined || name === "--help" || name === "-h" || (name === "help" && rest.length === 0)) return print(await overview());
    if (name === "--version" || name === "-v") return print(version());
    const wanted = name === "help" ? rest[0]! : name;
    if (!Object.hasOwn(commands, wanted)) throw new Problem(`Unknown command "${wanted}". The commands are ${Object.keys(commands).join(", ")}.`);
    const { default: command } = await commands[wanted]!();
    if (name === "help" || rest.includes("--help") || rest.includes("-h")) return print(helpOn(wanted, command));
    const { values, positionals } = parsed(wanted, command, rest);
    return await command.run(values, positionals) ?? 0;
  } catch (error) {
    console.error(debug ? error : inWords(error));
    return 1;
  }
}

function print(text: string): number {
  console.log(text);
  return 0;
}

function parsed(name: string, { options }: Command, args: string[]) {
  try {
    return parseArgs({ args, allowPositionals: true, options: Object.fromEntries(Object.entries(options).map(([key, { about: _, value: __, ...option }]) => [key, option])) });
  } catch (error) {
    // The first sentence says what's wrong. The rest is general advice from Node that doesn't help here.
    const [what] = (error as Error).message.split(". ");
    throw new Problem(`${what!.replace(/\.?$/, ".")} See: decorum-ai ${name} --help`);
  }
}

/** Returns an error the way we show it in the terminal. */
function inWords(error: unknown): string {
  const cross = styleText("red", "✗", { stream: process.stderr });
  const list = (points: readonly string[]): string => points.map((point) => `\n  - ${point}`).join("");
  if (error instanceof Problem) return `${cross} ${error.message}${list(error.points)}`;
  if (error instanceof AgentError) return `${cross} The agent can't start:${list(error.problems)}`;
  return `${cross} ${String(error)}\n  Run it again with --debug to see the stack trace.`;
}

const columns = (rows: readonly (readonly [string, string])[]): string => {
  const width = Math.max(...rows.map(([left]) => left.length));
  return rows.map(([left, right]) => `  ${styleText("cyan", left.padEnd(width))}  ${right}`).join("\n");
};

async function overview(): Promise<string> {
  const all = await Promise.all(Object.entries(commands).map(async ([name, get]) => [name, (await get()).default] as const));
  return `${styleText("bold", "decorum-ai")} ${version()}: voice and chat agents that follow your rules

${styleText("bold", "Commands")}
${columns(all.map(([name, { summary }]) => [name, summary]))}

${styleText("bold", "Options")}
${columns([["--help", "Show the help, also for a single command"], ["--version", "Show the version of this package"], ["--debug", "Show the stack trace of an error"]])}

[agent] is a file whose default export is an agent, or a function that returns one. If you leave it out, the command
uses the file set in decorum.json, or agent.ts. To talk to the agent, set ANTHROPIC_API_KEY, GEMINI_API_KEY or OPENAI_API_KEY.

To get started, run ${styleText("cyan", "npx decorum-ai init my-agent")}. The docs are at https://decorumhq.com/docs.`;
}

function helpOn(name: string, { summary, takes, options, more }: Command): string {
  const rows = Object.entries(options).map(([key, { about, value, default: usual }]): [string, string] =>
    [`--${key}${value === undefined ? "" : ` ${value}`}`, `${about}${usual === undefined ? "" : ` (${usual})`}`]);
  return [
    `${styleText("bold", `decorum-ai ${name}`)}${takes === undefined ? "" : ` ${takes}`}\n${summary}.`,
    ...(rows.length > 0 ? [`${styleText("bold", "Options")}\n${columns(rows)}`] : []),
    ...(more === undefined ? [] : [more]),
  ].join("\n\n");
}
