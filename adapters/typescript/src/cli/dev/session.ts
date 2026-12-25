import { type ChildProcess, fork } from "node:child_process";
import { statSync } from "node:fs";
import { basename, join } from "node:path";
import { fileURLToPath } from "node:url";
import { patience } from "../chat.ts";
import type { Source } from "../project.ts";
import type { News, Report } from "./messages.ts";
import type { FromTalk } from "./talk.ts";
import { Watch } from "./watch.ts";

/** Everything that's sent to a page: news from a conversation, with the run that it belongs to. */
export type Event = { readonly run: number } & (
  | News
  /** A process for the conversation has been started. `changed` is the file that has changed, if that was the reason. */
  | { readonly kind: "run"; readonly talk: string; readonly changed?: string }
);

/** If a file changes within `soon` milliseconds after the agent was loaded, and that happens `often` times in a row, we assume that
 * the agent writes it. */
const [soon, often] = [500, 5];

/** The running conversations. They're all killed when this process exits, even if one is stuck in a loop and can't react to
 * anything. */
const children = new Set<ChildProcess>();
process.on("exit", () => children.forEach((child) => child.kill("SIGKILL")));

const program = fileURLToPath(new URL(import.meta.url.endsWith(".ts") ? "./talk.ts" : "./talk.js", import.meta.url));

/** The conversation of one page. It runs in its own process, and starts over in a new one whenever a file has changed. */
export class Session {
  readonly id = crypto.randomUUID();
  readonly #source: Source;
  readonly #send: (event: Event) => void;
  readonly #watch: Watch;
  #child: ChildProcess | undefined;
  #run = 0;
  /** When the agent's files were last loaded, and how many times in a row one has changed right after that. */
  #loaded = 0;
  #hasty = 0;

  constructor(source: Source, send: (event: Event) => void) {
    this.#source = source;
    this.#send = send;
    this.#watch = new Watch((file) => this.#changed(file));
    for (const file of [source.file, join(source.folder, ".env"), join(source.folder, "decorum.json")]) this.#watch.add(file);
    this.#start();
  }

  #changed(file: string): void {
    const { mtimeMs: written = Infinity } = statSync(file, { throwIfNoEntry: false }) ?? {};
    this.#hasty = written - this.#loaded < soon ? this.#hasty + 1 : 0;
    if (this.#hasty < often) return this.#start(basename(file));
    // Users don't save files that fast, so the agent must be writing it, and would be restarted forever.
    this.#hasty = 0;
    this.#watch.leave(file);
    this.#send({ run: this.#run, kind: "note", text: `${basename(file)} changes every time the agent loads, so this page has stopped watching it.` });
  }

  #start(changed?: string): void {
    this.#stop();
    const run = ++this.#run;
    this.#send({ run, kind: "run", talk: this.id, ...(changed !== undefined && { changed }) });
    const child = fork(program, [this.#source.file]);
    this.#child = child;
    children.add(child);
    /** Whether the process has already reported why it can't continue. */
    let failed = false;
    child.on("message", (message: FromTalk) => {
      if (message.kind === "file") {
        this.#loaded = Date.now();
        return this.#watch.add(message.file, message.stamp);
      }
      failed ||= message.kind === "failed";
      if (run === this.#run) this.#send({ run, ...message });
    });
    // This is called if a message can't be sent because the process has just ended. The `exit` handler takes care of that.
    child.on("error", () => {});
    child.on("exit", (code) => {
      children.delete(child);
      if (run !== this.#run || this.#child !== child) return;
      this.#child = undefined;
      if (!failed) this.#send({ run, kind: "failed", message: `The agent's process stopped with exit code ${code}. Check the terminal for more.`, points: [] });
    });
  }

  /** Ends the conversation. An act that is already running can still finish. */
  #stop(): void {
    const child = this.#child;
    this.#child = undefined;
    if (!child?.connected) return;
    child.disconnect();
    // The process should have exited by then, unless it's stuck in a loop.
    const timer = setTimeout(() => child.kill("SIGKILL"), patience + 1000).unref();
    child.on("exit", () => clearTimeout(timer));
  }

  /** Passes on a report from the page. Reports for an earlier run are ignored. */
  report(run: number, report: Report): void {
    if (run === this.#run && this.#child?.connected) this.#child.send(report);
  }

  close(): void {
    this.#run++;
    this.#watch.close();
    this.#stop();
  }
}
