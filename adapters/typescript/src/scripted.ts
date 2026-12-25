import type * as core from "./core/index.ts";
import { type Chunk, Declined, type Model, type Request } from "./model.ts";

/** What a scripted model does in one call: say something, note something, or both. */
export interface Line {
  readonly say?: string;
  /** The note, with the fields that the prompt describes: `facts`, `want`, `asked` and so on. */
  readonly note?: unknown;
  /** Milliseconds until the first word. */
  readonly after?: number;
  /** The call fails, after the words in `say` if there are any. */
  readonly fail?: boolean;
  /** The model declines to answer, like a provider does after a safety check. */
  readonly decline?: boolean;
}

/** A model that follows a script, for tests and for trying things out without a provider. Each reply takes the next
 * line of the script, and it's an error if none is left. */
export class ScriptedModel implements Model {
  /** Every request for a reply, with its prompt. */
  readonly requests: Request[] = [];
  /** Every question and reply that `read` got. */
  readonly exchanges: core.Exchange[] = [];
  readonly #lines: (Line | ((request: Request) => Line))[];
  readonly #read: (exchange: core.Exchange) => core.Reading | Promise<core.Reading>;
  readonly #sleep: (ms: number) => Promise<void>;
  readonly watch?: NonNullable<Model["watch"]>;

  constructor(
    lines: readonly (Line | ((request: Request) => Line))[],
    options: {
      /** Decides whether a reply is a yes. You need this if the user answers a `confirm` question in words. */
      readonly read?: (exchange: core.Exchange) => core.Reading | Promise<core.Reading>;
      /** Looks for signs in what the user said, for an agent with `watch` facts. */
      readonly watch?: NonNullable<Model["watch"]>;
      /** Waits for the `after` of a line. By default, this takes real time. */
      readonly sleep?: (ms: number) => Promise<void>;
    } = {},
  ) {
    this.#lines = [...lines];
    if (options.watch) this.watch = options.watch;
    this.#read = options.read ?? (() => {
      throw new Error("this script needs a `read` to say whether the reply to a question was a yes");
    });
    this.#sleep = options.sleep ?? ((ms) => new Promise((done) => setTimeout(done, ms)));
  }

  /** How many lines of the script are left. */
  get left(): number {
    return this.#lines.length;
  }

  async *reply(request: Request, signal: AbortSignal): AsyncGenerator<Chunk> {
    this.requests.push(request);
    const next = this.#lines.shift();
    if (next === undefined) throw new Error("the script has ended");
    const line = typeof next === "function" ? next(request) : next;
    if (line.after !== undefined) await this.#sleep(line.after);
    if (signal.aborted) return;
    if (line.say !== undefined) yield { kind: "text", text: line.say };
    if (line.fail) throw new Error("the model failed, as scripted");
    if (line.decline) throw new Declined();
    yield { kind: "spoken" };
    if (line.note !== undefined) yield { kind: "note", input: line.note };
  }

  async read(exchange: core.Exchange): Promise<core.Reading> {
    this.exchanges.push(exchange);
    return this.#read(exchange);
  }
}
