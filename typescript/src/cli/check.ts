import { basename } from "node:path";
import { styleText } from "node:util";
import { type AgentConfig, toConfig } from "../config.ts";
import { type Agent, AgentError } from "../define.ts";
import { command, Problem } from "./command.ts";
import { load, readEnv, type Source, sourceAt } from "./project.ts";
import { type Settings, settingsIn } from "./settings.ts";

/** The result of checking an agent. `--json` prints it in this form. */
export interface Findings {
  /** Whether the agent and decorum.json have no problems, so that the agent can run. */
  readonly ok: boolean;
  readonly problems: readonly { readonly file: string; readonly message: string }[];
  /** Whether Decorum Cloud could run the agent, and what has to be done first. Left out if there are `problems`. */
  readonly cloud?: { readonly ok: boolean; readonly problems: readonly string[] };
}

export default command({
  summary: "List all problems in the agent and its settings",
  takes: "[agent]",
  options: { json: { type: "boolean", about: "Print the result as JSON" } },
  more: "This doesn't call a model, so you don't need a key. The exit code is 1 if there are problems in the agent or in decorum.json.",
  async run({ json }, given) {
    const source = sourceAt(given, "check");
    const findings = await findingsOn(source);
    if (json) console.log(JSON.stringify(findings, null, 2));
    else print(source, findings);
    return findings.ok ? 0 : 1;
  },
});

export async function findingsOn(source: Source): Promise<Findings> {
  readEnv(source);
  const problems: { file: string; message: string }[] = [];
  const attempt = async <T>(file: string, work: () => T | Promise<T>): Promise<T | undefined> => {
    try {
      return await work();
    } catch (error) {
      const messages = error instanceof AgentError ? error.problems
        : error instanceof Problem ? (error.points.length > 0 ? error.points : [error.message]) : undefined;
      if (messages === undefined) throw error;
      problems.push(...messages.map((message) => ({ file, message })));
      return undefined;
    }
  };
  const settings = await attempt("decorum.json", () => settingsIn(source.folder));
  const agent = await attempt(basename(source.file), async () => (await load(source)).make());
  if (agent === undefined || settings === undefined || problems.length > 0) return { ok: false, problems };
  const { problems: inTheWay } = forCloud(agent, settings);
  return { ok: true, problems, cloud: { ok: inTheWay.length === 0, problems: inTheWay } };
}

/** Returns the agent as plain data for the cloud, and everything that has to be fixed before it can run there. */
export function forCloud(agent: Agent, settings: Settings): { readonly config?: AgentConfig; readonly problems: readonly string[] } {
  const problems: string[] = [];
  const own = [...agent.makers].flatMap(([name, { made }]) => (made.how === "run" ? [name] : []));
  if (own.length > 0 && settings.tools === undefined) {
    problems.push(`${among(own)} ${own.length === 1 ? "runs" : "run"} your own code, so the cloud needs an address to call. Run a server with serve() from decorum-ai, like the server.ts that init creates, and add its URL to decorum.json: "tools": { "url": "https://…" }`);
  }
  if (settings.name === undefined) problems.push('the agent has no name yet. Add one to decorum.json: "name": "front-desk"');
  try {
    return { config: toConfig(agent), problems };
  } catch (error) {
    if (!(error instanceof AgentError)) throw error;
    return { problems: [...error.problems, ...problems] };
  }
}

const among = (names: readonly string[]): string => new Intl.ListFormat("en").format(names);

function print({ name }: Source, { ok, problems, cloud }: Findings): void {
  const list = (lines: readonly string[]): void => lines.forEach((line) => console.log(`  - ${line}`));
  if (ok) console.log(`${styleText("green", "✓")} No problems found in ${name}.`);
  else {
    console.log(`${styleText("red", "✗")} Problems in ${name}:`);
    list(problems.map(({ file, message }) => (message.startsWith(file) ? message : `${file}: ${message}`)));
  }
  if (cloud?.ok) console.log(`${styleText("green", "✓")} It looks ready for Decorum Cloud, too. To have the cloud check it, run: decorum-ai deploy --check`);
  else if (cloud !== undefined) {
    console.log("\nBefore you can deploy it to Decorum Cloud:");
    list(cloud.problems);
  }
}
