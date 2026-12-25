/**
 * Makes the frozen `Conversation` look like the function that will replace it: it's told one thing that has happened,
 * and returns what has to be done. The recorder and the checker both use it, so nothing gets into a conversation that isn't
 * in the recording.
 */
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import type { Agent, Answer, Effect, Json, Report, Setup } from "./types.ts";

export type Library = Awaited<ReturnType<typeof libraryIn>>;

/** The frozen TypeScript. Its default locale decides how words are split, so it always has to be the same. */
export async function libraryIn(frozen: string) {
  if (new Intl.DateTimeFormat().resolvedOptions().locale !== "en-US") throw new Error("set LANG=en_US.UTF-8, because the recordings depend on it");
  process.env["TZ"] = "America/New_York"; // The zone of this machine, for conversations without a `timeZone`.
  const load = (name: string): Promise<any> => import(pathToFileURL(join(resolve(frozen), "typescript/src", name)).href);
  const [conversation, define, config, model, remote, core, voice, journal, fallback] = await Promise.all(
    ["conversation", "define", "config", "model", "remote", "core", "voice", "journal", "fallback"].map((name) => load(`${name}.ts`)));
  return { conversation, define, config, model, remote, core, voice, journal, fallback };
}

/** The pace of a chat, which is the default, and the one of a voice. */
export const pacesOf = ({ define, voice }: Library) => ({ chatPace: define.chatPace, voicePace: voice.voicePace });

/** Lets everything run that isn't waiting for a report. */
export const settle = async (): Promise<void> => {
  for (let i = 0; i < 2; i++) await new Promise<void>((done) => setImmediate(done));
};

/** The texts that a model or a function sends, one after the other. */
class Mailbox {
  readonly #items: ({ readonly text: string } | { readonly over: Error | undefined })[] = [];
  #more: () => void = () => {};

  put(item: { readonly text: string } | { readonly over: Error | undefined }): void {
    this.#items.push(item);
    this.#more();
  }

  async *[Symbol.asyncIterator](): AsyncGenerator<string> {
    for (;;) {
      const item = this.#items.shift();
      if (item === undefined) await new Promise<void>((more) => (this.#more = more));
      else if ("text" in item) yield item.text;
      else if (item.over) throw item.over;
      else return;
    }
  }
}

const jsonOf = (x: unknown): Json => JSON.parse(JSON.stringify(x)) as Json;

/** The reason of an error. The words for broken JSON and for an unknown time zone differ in each language. */
const reasonOf = (error: unknown): string | null =>
  error instanceof SyntaxError || error instanceof RangeError || error instanceof TypeError ? null : error instanceof Error ? error.message : String(error);

/** The number of a run or of a call that the engine gave to an adapter. */
interface Call {
  readonly box: Mailbox;
  live: boolean;
}

/** Makes an agent from its JSON. This is `fromConfig` with the two additions that the plan has: `as: { custom: "…" }` for a
 * kind with code, and `text: true` for a function that writes the text of a result. */
export class Made {
  readonly agent: any;
  readonly library: Library;
  /** Where the code of the agent goes. Each conversation puts itself here. */
  stand: Stand | undefined;

  constructor(library: Library, { config }: Agent) {
    this.library = library;
    const { facts, ...rest } = config;
    const customs = new Map<string, string>();
    const texts = new Set<string>();
    const plain = Object.fromEntries(Object.entries<any>(facts).map(([name, { text, as, ...fact }]) => {
      if (text === true) texts.add(name);
      if (typeof as !== "object" || !("custom" in as)) return [name, { ...fact, ...(typeof text === "string" && { text }), ...(as !== undefined && { as }) }];
      customs.set(name, as.custom);
      return [name, fact];
    }));
    const first = library.config.fromConfig({ ...rest, facts: plain }, (name: string, values: unknown, call: unknown) => this.stand!.run(name, values, call));
    for (const [name, maker] of first.makers) {
      const hint = customs.get(name);
      if (hint !== undefined) {
        maker.made = { ...maker.made, kind: { hint, read: (written: string, language?: string, quote?: string) => this.stand!.read(name, written, language, quote) } };
      }
      if (texts.has(name)) maker.made = { ...maker.made, work: { ...maker.made.work, text: (_: unknown, language?: string) => this.stand!.textIn(language) } };
    }
    this.agent = customs.size + texts.size === 0 ? first : library.define.agent(first.options);
  }

  get spec(): any {
    return this.agent.spec;
  }

  /** Whether the text for a result comes from code. */
  writes(tool: string): boolean {
    return this.agent.makers.get(tool)?.made.work?.text !== undefined;
  }
}

/** What the world says to an effect while it's being carried out. */
export type During = (effect: Effect) => Iterable<Report>;

export class Stand {
  readonly #library: Library;
  readonly #made: Made;
  readonly #setup: Setup;
  readonly #during: During;
  readonly #options: any;
  #talk: any;
  #now = 0;
  #out: Effect[] = [];
  #timers: { readonly time: number; readonly call: () => void }[] = [];
  /** The last `wake` that was sent, until it has come. */
  #wake: number | null = null;
  #last = "";
  readonly #calls = new Map<number, Call>();
  readonly #runs = new Map<number, { readonly tool: string; readonly done: (x: any) => void; readonly fail: (error: Error) => void; live: boolean }>();
  /** The text that a function has written for the result that is being handled. */
  #texts: unknown;
  #entries = 0;
  #stored = 0;
  #lost = false;
  #waiting: { readonly count: number; readonly done: () => void; readonly fail: (error: Error) => void }[] = [];

  constructor(made: Made, setup: Setup, during: During) {
    this.#library = made.library;
    this.#made = made;
    this.#setup = setup;
    this.#during = during;
    const { agent: _, stores, pace, given, reader, watcher, watches = true, handoff = true, ...options } = setup;
    const model = this.#model("model", watches);
    this.#options = {
      ...options, model,
      ...(reader && { reader: this.#model("reader", watches) }), ...(watcher && { watcher: this.#model("watcher", watches) }),
      ...(given && { given: Object.fromEntries(given.map(([name, to]) => [name, this.#valueOf(to)])) }),
      clock: {
        now: () => this.#now,
        at: (time: number, call: () => void) => {
          const timer = { time, call };
          this.#timers.push(timer);
          return () => void (this.#timers = this.#timers.filter((t) => t !== timer));
        },
      },
      output: {
        ...(pace && { pace }),
        say: (id: number, text: string) => this.#tell({ kind: "say", id, text }),
        close: (id: number) => this.#tell({ kind: "close", id }),
        hush: () => this.#tell({ kind: "hush" }),
        leave: () => this.#tell({ kind: "leave" }),
        ...(handoff && { handoff: (reason: string) => this.#tell({ kind: "handoff", reason }) }),
      },
      onStep: (entry: unknown) => {
        this.#entries++;
        this.#tell({ kind: "record", entry: jsonOf(entry) });
      },
      onError: (error: unknown, during: string) => this.#tell({ kind: "error", during, reason: reasonOf(error) }),
      ...(stores && {
        ready: () => this.#lost ? Promise.reject(new Error("the log can't be stored")) : this.#stored >= this.#entries ? Promise.resolve()
          : new Promise<void>((done, fail) => this.#waiting.push({ count: this.#entries, done, fail })),
      }),
    };
  }

  /** The engine's state, which decides what the world can sensibly do next. */
  get talk(): any {
    return this.#talk;
  }

  /** How many effects there are so far. */
  get count(): number {
    return this.#out.length;
  }

  /** The spec of this conversation, if an option other than the pace has changed the agent. */
  get spec(): Json | undefined {
    return this.#talk !== undefined && (this.#setup.without !== undefined || this.#setup.opening !== undefined) ? jsonOf(this.#talk.spec) : undefined;
  }

  /** Reports one thing, and returns what has to be done now. */
  async report(now: number, report: Report): Promise<Effect[]> {
    this.#now = now;
    this.#out = [];
    this.#made.stand = this;
    this.#take(report);
    await settle();
    if (report.kind === "tick") this.#wake = null;
    const wake = this.#timers.reduce<number | null>((soonest, { time }) => (soonest === null || time < soonest ? time : soonest), null);
    if (wake !== this.#wake) this.#out.push({ kind: "wake", time: this.#wake = wake });
    if (this.#talk !== undefined) {
      const { asking, ended, language = null } = this.#talk;
      const standing = JSON.stringify([asking, ended, language]);
      if (standing !== this.#last) this.#out.push({ kind: "now", asking, ended, language });
      this.#last = standing;
    }
    return this.#out;
  }

  /** Writes an effect down, and carries out what is reported meanwhile. */
  #tell(effect: Effect): Report | undefined {
    this.#out.push(effect);
    let last: Report | undefined;
    for (const report of this.#during(effect)) {
      this.#out.push({ kind: "reported", report });
      if (report.kind === "broke" && effect.kind !== "abort" && effect.kind !== "cancel") throw new Error(report.reason);
      if (report.kind === "value") last = report;
      else this.#take(report);
    }
    return last;
  }

  #take(report: Report): void {
    try {
      this.#carry(report);
    } catch (error) {
      this.#out.push({ kind: "refused", reason: reasonOf(error) });
    }
  }

  #new(talk: any): any {
    if (talk.ignored.length > 0) this.#out.push({ kind: "ignored", names: [...talk.ignored] });
    return talk;
  }

  #carry(report: Report): void {
    const { Conversation } = this.#library.conversation;
    if (report.kind === "resume") {
      this.#entries = this.#stored = report.log.length;
      this.#new(this.#talk = Conversation.resume(this.#made.agent, report.log, this.#options));
      return;
    }
    if (this.#talk === undefined) this.#talk = this.#new(new Conversation(this.#made.agent, this.#options));
    const talk = this.#talk;
    switch (report.kind) {
      case "begin": return talk.begin();
      case "interrupted": return talk.interrupted();
      case "speaking": return talk.speaking();
      case "maybe": return talk.maybe(report.text);
      case "said": return talk.said(report.text, report.seen, report.key);
      case "press": return report.id === undefined ? talk.press(report.yes) : talk.press(report.yes, report.id);
      case "heard": return talk.heard(report.id);
      case "cut": return talk.cut(report.id, report.text);
      case "tell": return talk.tell(report.fact, this.#valueOf(report.to));
      case "speak": return talk.speak(report.language);
      case "finish": return talk.finish(report.text);
      case "gone": return void talk.end({ atOnce: report.atOnce }).then(() => this.#out.push({ kind: "over" }));
      case "piece": return this.#calls.get(report.call)?.box.put({ text: report.text });
      case "done": return this.#end(report.call, undefined);
      case "lost": return this.#end(report.call, report.declined ? new this.#library.model.Declined(report.reason) : new Error(report.reason));
      case "returned": {
        const run = this.#runs.get(report.run)!;
        run.live = false;
        let { answer } = report;
        if (this.#made.writes(run.tool) && typeof answer === "object" && answer !== null && "text" in answer) {
          const { text, ...rest } = answer as Answer;
          this.#texts = text;
          answer = rest;
        }
        try {
          return run.done(this.#library.remote.returned(run.tool, answer));
        } catch (error) {
          return run.fail(error as Error);
        }
      }
      case "threw": {
        const run = this.#runs.get(report.run)!;
        run.live = false;
        return run.fail(new Error(report.reason));
      }
      case "stored":
        this.#stored = report.count;
        for (const w of this.#waiting.splice(0)) if (w.count <= report.count) w.done(); else this.#waiting.push(w);
        return;
      case "unstored":
        this.#lost = true;
        for (const w of this.#waiting.splice(0)) w.fail(new Error("the log can't be stored"));
        return;
      case "tick": {
        const soonest = Math.min(...this.#timers.map(({ time }) => time));
        const due = this.#timers.filter(({ time }) => time <= Math.max(soonest, this.#now)).toSorted((a, b) => a.time - b.time);
        this.#timers = this.#timers.filter((t) => !due.includes(t));
        for (const { call } of due) call();
        return;
      }
      default:
        throw new Error(`${report.kind} can't be reported by itself`);
    }
  }

  #end(call: number, over: Error | undefined): void {
    const found = this.#calls.get(call);
    if (found === undefined) return;
    found.live = false;
    found.box.put({ over });
  }

  /** A value as the application would pass it. */
  #valueOf(to: Answer): unknown {
    const { Choices, worded } = this.#library.define;
    if ("choices" in to) return new Choices(to["choices"], to["note"] ?? "");
    return "text" in to ? worded(to["value"], to["text"]) : to["value"];
  }

  #ask(role: "reply" | "read" | "watch", by: string, signal: AbortSignal, request: Record<string, unknown>): Mailbox {
    if (signal.aborted) throw new Error("the call was cancelled before it began");
    const id = this.#calls.size + 1;
    const call: Call = { box: new Mailbox(), live: true };
    this.#calls.set(id, call);
    signal.addEventListener("abort", () => {
      if (call.live) this.#tell({ kind: "cancel", call: id });
      call.live = false;
    });
    this.#tell({ kind: "ask", call: id, role, ...(by !== "model" && { by }), ...(jsonOf(request) as object) });
    return call.box;
  }

  #model(by: string, watches: boolean): any {
    const { chunksOf, withoutThoughts, reader, readingPrompt, watchingPrompt } = this.#library.model;
    const whole = async (box: Mailbox): Promise<string> => {
      let text = "";
      for await (const piece of box) text += piece;
      return text;
    };
    return {
      reply: ({ prompt }: any, signal: AbortSignal) => chunksOf(withoutThoughts(this.#ask("reply", by, signal, prompt))),
      read: (exchange: any, signal: AbortSignal) =>
        reader(() => whole(this.#ask("read", by, signal, { exchange, prompt: readingPrompt(exchange) }))).read(exchange, signal),
      ...(watches && {
        watch: (lookout: any, signal: AbortSignal) =>
          reader(() => whole(this.#ask("watch", by, signal, { lookout, prompt: watchingPrompt(lookout) }))).watch(lookout, signal),
      }),
    };
  }

  /** The code of a lookup or an act. */
  run(tool: string, values: any, { key, signal, said, language, consent }: any): Promise<unknown> {
    const { isChoices } = this.#library.define;
    const id = Number(key.slice(key.lastIndexOf("-") + 1));
    const lists: string[] = [];
    const plain = (record: Record<string, any>, before: string): Json => Object.fromEntries(Object.entries(record).map(([name, x]) => {
      if (isChoices(x)) {
        lists.push(before + name);
        return [name, jsonOf(x.items)];
      }
      // The values of an `either` are one level down.
      return [name, before === "" && typeof x === "object" && x !== null && Object.values(x).some(isChoices) ? plain(x, `${name}.`) : jsonOf(x)];
    }));
    return new Promise((done, fail) => {
      const run = { tool, done, fail, live: true };
      this.#runs.set(id, run);
      signal.addEventListener("abort", () => {
        if (run.live) this.#tell({ kind: "abort", run: id });
      }, { once: true });
      const sent = plain(values, "");
      this.#tell({ kind: "run", run: id, tool, key, values: sent, ...(lists.length > 0 && { lists }), said, ...(language !== undefined && { language }), ...(consent && { consent }) });
    });
  }

  /** The code of a kind. */
  read(fact: string, written: string, language: string | undefined, quote = ""): unknown {
    const answer = this.#tell({ kind: "read", fact, written, language: language ?? null, quote });
    if (answer?.kind !== "value") throw new Error(`nobody has read the value for ${fact}`);
    return answer.problem !== undefined ? { problem: answer.problem } : answer.text === undefined ? undefined : { value: answer.value, text: answer.text };
  }

  /** The code that writes the text of a result. */
  textIn(language: string | undefined): string {
    return typeof this.#texts === "string" ? this.#texts : (this.#texts as Record<string, string>)[language ?? ""] ?? "";
  }
}
