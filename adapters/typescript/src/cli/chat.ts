import { createInterface } from "node:readline";
import { setTimeout } from "node:timers/promises";
import { styleText } from "node:util";
import { Conversation } from "../conversation.ts";
import { command, Problem } from "./command.ts";
import { modelsFromEnv } from "./models.ts";
import { load, readEnv, sourceAt } from "./project.ts";
import { whatFailed } from "./reasons.ts";
import { settingsIn } from "./settings.ts";

export default command({
  summary: "Talk to the agent in the terminal",
  takes: "[agent]",
  options: {},
  more: `During the conversation:
  /yes, /no             Press the button for the current question
  /tell <name> <value>  Set a given fact, as your app would
  /quit                 Leave the conversation`,
  async run(_, given) {
    const source = sourceAt(given, "chat");
    readEnv(source);
    const { make, start } = await load(source);
    const agent = make();
    const { model: named, timeZone } = settingsIn(source.folder);
    const { name, model, reader } = await modelsFromEnv(named);
    console.log(styleText("dim", `${source.name}, using ${name}. Type /quit to leave.\n`));

    const input = createInterface({ input: process.stdin, output: process.stdout, prompt: "" });
    /** The utterance that is on the current line. */
    let current: number | undefined;
    const newline = (): void => {
      if (current !== undefined) process.stdout.write("\n");
      current = undefined;
    };
    const talk: Conversation = new Conversation(agent, {
      model, ...(reader && { reader }), ...(timeZone !== undefined && { timeZone }), given: start,
      output: {
        say(id, text) {
          if (id !== current) newline();
          current = id;
          process.stdout.write(styleText("cyan", `${text.trim()} `));
          talk.heard(id);
        },
        close(id) {
          if (id === current) newline();
        },
        hush() {},
        handoff(reason) {
          newline();
          console.log(`(Handed over to a person: ${reason}.)`);
          input.close();
        },
        leave: () => input.close(),
      },
      onError: (error, where) => console.error(`(${whatFailed(error, where)})`),
    });

    talk.begin();
    for await (const line of input) {
      try {
        if (line.trim() === "/quit") break;
        obey(talk, line);
      } catch (error) {
        console.log(`(${(error as Error).message})`);
      }
    }
    input.close();
    await finished(talk.end());
  },
});

/** How long we wait for unfinished work after the user has left, in milliseconds. */
export const patience = 10_000;

/** Resolves when the conversation has ended, or after `patience` if that takes longer. */
export async function finished(ended: Promise<void>): Promise<void> {
  const waiting = new AbortController();
  await Promise.race([ended, setTimeout(patience, undefined, waiting).catch(() => {})]);
  waiting.abort();
}

/** Handles a line of input. If it begins with a slash, it's a command. Everything else goes to the agent. */
function obey(talk: Conversation, line: string): void {
  if (!line.startsWith("/")) return talk.said(line);
  const [, command, name, value] = /^\/(yes|no|tell)(?: (\S+) (.+))?$/.exec(line.trim()) ?? [];
  if (command === "yes" || command === "no") {
    if (talk.asking === null) throw new Problem("There's no question to answer right now.");
    return talk.press(command === "yes");
  }
  if (name === undefined) throw new Problem("Unknown command. You can use /yes, /no, /tell <name> <value> and /quit.");
  talk.tell(name, valueFrom(value!));
}

/** Reads a value as JSON if possible, like `true`, `4` or `["a", "b"]`, and as text otherwise. */
export function valueFrom(text: string): unknown {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return text;
  }
}
