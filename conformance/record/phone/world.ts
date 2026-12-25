import { createHash, createHmac } from "node:crypto";
import { createHook } from "node:async_hooks";
import { registerHooks } from "node:module";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import * as talk from "./talk.ts";

/*
 * Today's phone code, seen from outside. Whatever reaches it is an input, and whatever it does is an output. It gets one input
 * at a time, and the next one only when it has nothing left to do, like the pure function that will replace it. The recorder and
 * the checker share this file, so a recording can only contain what is passed in here as data.
 */

/** Something that the phone code did. `then` has what happened because of it before it returned. */
export interface Item {
  readonly kind: string;
  then?: Item[];
  readonly [field: string]: any;
}

export interface Input {
  readonly kind: string;
  readonly [field: string]: any;
}

/** One input with its time, and everything that it led to. */
export interface Step {
  readonly at: number;
  /** The server that the input is for. Each one has its own memory. */
  readonly server: number;
  readonly in: Input;
  readonly out: Item[];
}

/** What is known before a call begins. */
export interface Setup {
  readonly agent: string;
  /** The options of `phone` that are data. */
  readonly phone: Readonly<Record<string, any>>;
  /** What else the application passes to `phone`. The store and `onError` are there unless they're `false`. */
  readonly app?: { readonly start?: true; readonly onEnd?: boolean; readonly reader?: true; readonly store?: false; readonly onError?: false };
}

export interface Timer {
  readonly server: number;
  readonly id: string;
  readonly time: number;
  /** When it was set. That can be after its time, and then it's due at once. */
  readonly since: number;
  readonly order: number;
  readonly call: () => void;
}

interface Answers {
  readonly server: number;
  readonly resolve: (value: any) => void;
  readonly reject: (error: Error) => void;
}

/** The parts of the frozen copy that are needed here. */
export interface Frozen {
  readonly phone: any;
  readonly fromConfig: any;
  readonly returned: any;
  readonly Declined: any;
  /** Imports another file, such as `src/twilio/xml.ts`. */
  readonly load: (file: string) => Promise<any>;
}

/** Counts the jobs that JavaScript runs, to know which events of a conversation happened in one go. */
let job = 0;

/** A change to one of the frozen files while it's being loaded, to see whether the recordings would notice it. */
export interface Mistake {
  /** Such as "src/twilio/call.ts". */
  readonly file: string;
  readonly from: number;
  readonly to: number;
  readonly text: string;
}

export async function thaw(path: string, mistake?: Mistake): Promise<Frozen> {
  process.env["TZ"] = "UTC";
  const root = pathToFileURL(`${resolve(path)}/typescript/`).href;
  const load = (file: string) => import(new URL(file, root).href);
  // The conversation is on the other side of the border, so what the phone code says to it and hears from it is recorded.
  registerHooks({
    resolve: (specifier, context, next) => specifier === "../conversation.ts" && context.parentURL === `${root}src/twilio/call.ts`
      ? { url: new URL("./talk.ts", import.meta.url).href, shortCircuit: true } : next(specifier, context),
    load(url, context, next) {
      const loaded = next(url, context);
      if (mistake === undefined || url !== `${root}${mistake.file}`) return loaded;
      const source = String(loaded.source);
      return { ...loaded, source: source.slice(0, mistake.from) + mistake.text + source.slice(mistake.to) };
    },
  });
  talk.use(await load("src/conversation.ts"), await load("src/core.ts"));
  createHook({ init() {}, before: () => void job++ }).enable();
  pretend();
  const [{ phone }, { fromConfig }, { returned }, { Declined }] = await Promise.all(["src/twilio/phone.ts", "src/config.ts", "src/remote.ts", "src/model.ts"].map(load));
  return { phone, fromConfig, returned, Declined, load };
}

/** The world whose turn it is. Without one, a single function is running, and signatures are made at once. */
let current: World | undefined;

/** Replaces what an adapter will do in the future: random texts, signatures and the console. */
function pretend(): void {
  const { subtle } = crypto;
  const text = (bytes: Uint8Array) => new TextDecoder().decode(bytes);
  const replace = (on: object, name: string, value: unknown) => Object.defineProperty(on, name, { value });
  replace(crypto, "randomUUID", () => current!.random());
  replace(subtle, "importKey", async (_: string, token: Uint8Array) => ({ token: text(token) }));
  replace(subtle, "sign", async (_: string, { token }: { token: string }, data: Uint8Array) =>
    Buffer.from(current === undefined ? signatureOf(token, text(data)) : await current.ask("sign", { token, text: text(data) }), "base64"));
  replace(subtle, "digest", async (_: string, data: Uint8Array) => createHash("sha256").update(data).digest());
  const { error } = console;
  console.error = (...args) => current?.quiet === false ? void current.put({ kind: "console", text: args.map(messageOf).join(" ") }) : error(...args);
}

const messageOf = (error: unknown): string => error instanceof Error ? error.message : String(error);

export const signatureOf = (token: string, text: string): string => createHmac("sha1", token).update(text).digest("base64");

const plain = <T>(x: T): T => x === undefined ? x : JSON.parse(JSON.stringify(x));

/** All servers of one recording. */
export class World {
  now: number;
  readonly steps: Step[] = [];
  readonly timers = new Map<string, Timer>();
  /** Counts everything that can happen, so that things with the same time keep their order. */
  order = 0;
  /** Called with every output, at once. */
  watch: (item: Item) => void = () => {};
  /** The specifications of the conversations, by a name that comes from their content. */
  readonly specs = new Map<string, any>();
  /** Whether the application has its own `onError`. Otherwise errors go to the console. */
  readonly quiet: boolean;
  /** If it's set, the conversations come from the recording. */
  readonly alone: talk.Recorded | undefined;
  readonly #frozen: Frozen;
  readonly #setup: Setup;
  readonly #config: any;
  readonly #handlers = new Map<number, any>();
  readonly #sockets = new Map<number, { readonly server: number; readonly listeners: { readonly type: string; readonly call: (event: any) => void }[] }>();
  readonly #asked = new Map<string, Answers>();
  readonly #counts = new Map<string, number>();
  /** The server that has the turn. */
  #server = 0;
  #out: Item[] = [];
  /** Where the next output goes. */
  #list = this.#out;
  #burst: { readonly job: number; readonly item: Item } | undefined;

  constructor(frozen: Frozen, setup: Setup, config: any, now: number, alone?: talk.Recorded) {
    this.#frozen = frozen;
    this.#setup = setup;
    this.#config = config;
    this.now = now;
    this.quiet = setup.app?.onError !== false;
    this.alone = alone;
  }

  /** The server that an input is for, or `undefined` if nobody is waiting for it, for example because the server has crashed. */
  serverFor({ kind, server, socket, timer, call }: Input): number | undefined {
    if (kind === "server") return server;
    const found = server ?? this.#sockets.get(socket)?.server ?? this.timers.get(timer)?.server ?? this.#asked.get(call)?.server;
    return this.#handlers.has(found) ? found : undefined;
  }

  /** Passes in one input, and waits until everything that follows from it at this moment has happened. */
  async deliver({ server: _, ...input }: Input, server: number, then?: (step: Step) => Promise<void>): Promise<Step> {
    current = this;
    this.#server = server;
    this.#out = [];
    this.#list = this.#out;
    this.#burst = undefined;
    const step: Step = { at: this.now, server, in: input as Input, out: this.#out };
    this.steps.push(step);
    try {
      this.#take(input as Input, server);
      await settled();
      await then?.(step);
    } finally {
      current = undefined;
    }
    return step;
  }

  #take(input: Input, server: number): void {
    switch (input.kind) {
      case "server":
        return this.#start(server);
      case "crash":
        this.#handlers.delete(server);
        for (const all of [this.timers, this.#sockets, this.#asked]) for (const [id, one] of all) if (one.server === server) (all as Map<unknown, unknown>).delete(id);
        return;
      case "request":
        return this.#request(input, server);
      case "socket": {
        const { socket, headers } = input;
        const listeners: { type: string; call: (event: any) => void }[] = [];
        this.#sockets.set(socket, { server, listeners });
        this.#handlers.get(server).upgrade({
          send: (data: string) => void this.put({ kind: "send", socket, data }),
          close: () => void this.put({ kind: "close", socket }),
          addEventListener: (type: string, call: (event: any) => void) => void listeners.push({ type, call }),
        }, { headers: Array.isArray(headers) ? new Headers(headers) : headers });
        return;
      }
      case "frame":
        return this.#emit(input["socket"], "message", { data: input["data"] });
      case "closed":
        return this.#emit(input["socket"], input["error"] ? "error" : "close", {});
      case "tell": {
        const { tell, id, fact, value } = input;
        void this.#handlers.get(server).tell(id, fact, value).then(
          () => this.put({ kind: "told", tell }), (error: Error) => this.put({ kind: "told", tell, error: error.message }));
        return;
      }
      case "timer": {
        const timer = this.timers.get(input["timer"]);
        this.timers.delete(input["timer"]);
        return timer?.call();
      }
      case "answered":
        return this.#answers(input["call"])?.resolve(input["value"]);
      case "failed":
        return this.#answers(input["call"])?.reject(Object.assign(new Error(input["error"]), { declined: input["declined"] === true }));
      case "chunk":
        return this.#asked.get(input["call"])?.resolve(input["chunk"]);
      case "nothing":
        return;
      default:
        throw new Error(`there's no input called ${input.kind}`);
    }
  }

  #answers(call: string): Answers | undefined {
    const answers = this.#asked.get(call);
    this.#asked.delete(call);
    return answers;
  }

  #emit(socket: number, type: string, event: object): void {
    for (const listener of this.#sockets.get(socket)!.listeners) if (listener.type === type) listener.call(event);
  }

  /* What the phone code does. */

  put(item: Item): Item {
    const kept = plain(item);
    this.#list.push(kept);
    this.watch(kept);
    return kept;
  }

  /** Records something, and puts what `work` leads to behind it. */
  within<T>(item: Item, work: (kept: Item) => T): T {
    const kept = this.put(item);
    const before = this.#list;
    this.#list = kept.then = [];
    try {
      return work(kept);
    } finally {
      this.#list = before;
      if (kept.then.length === 0) delete kept.then;
    }
  }

  /** Something that a conversation does. If the phone code hasn't just called it, that's an input for the phone code, together
   * with everything else that the conversation does in the same go. */
  talked<T>(item: Item, work: () => T): T {
    if (this.#list !== this.#out) return this.within(item, work);
    if (this.#burst?.job !== job || this.#out.at(-1) !== this.#burst.item) {
      this.#burst = { job, item: this.put({ kind: "talked", then: [] }) };
    }
    this.#list = this.#burst.item.then!;
    try {
      return this.within(item, work);
    } finally {
      this.#list = this.#out;
    }
  }

  next(kind: string): string {
    const count = (this.#counts.get(kind) ?? 0) + 1;
    this.#counts.set(kind, count);
    return `${kind}:${count}`;
  }

  nameOf(spec: unknown): string {
    const name = createHash("sha256").update(JSON.stringify(spec)).digest("hex").slice(0, 12);
    this.specs.set(name, spec);
    return name;
  }

  random(): string {
    const [, count] = this.next("random").split(":");
    const value = `00000000-0000-4000-8000-${count!.padStart(12, "0")}`;
    this.put({ kind: "random", value });
    return value;
  }

  /** Asks the world for something, and resolves with its answer. */
  ask(kind: string, fields: object, put = (item: Item): unknown => this.put(item)): Promise<any> {
    const call = this.next(kind);
    const answer = new Promise<any>((resolve, reject) => this.#asked.set(call, { server: this.#server, resolve, reject }));
    put({ kind, call, ...fields });
    return answer;
  }

  clock(kind: string, put = (item: Item): unknown => this.put(item)) {
    return {
      world: this,
      now: () => this.now,
      at: (time: number, call: () => void) => {
        const id = this.next(kind);
        this.timers.set(id, { server: this.#server, id, time, since: this.now, order: this.order++, call });
        put({ kind: "timer", timer: id, time });
        return () => {
          if (this.timers.delete(id)) put({ kind: "cancel", timer: id });
        };
      },
    };
  }

  #start(server: number): void {
    const { phone, fromConfig, returned } = this.#frozen;
    const { app = {}, phone: options } = this.#setup;
    const { voicemail, ...data } = options;
    const say = (put: (item: Item) => unknown) => ({
      reply: (_: unknown, signal: AbortSignal) => this.#reply(signal, put),
      read: (exchange: unknown, signal: AbortSignal) => this.#until(signal, "read", { exchange }, put),
      watch: ({ exchange, signs, languages, language }: any, signal: AbortSignal) => this.#until(signal, "watch", { exchange, signs, languages, language }, put),
    });
    const talked = (item: Item) => this.talked(item, () => {});
    const store = {
      create: (id: string, about: unknown) => this.ask("create", { id, about }),
      append: (id: string, entries: unknown, from: number) => this.ask("append", { id, from, entries }),
      load: (id: string) => this.ask("load", { id }),
    };
    try {
      const agent = fromConfig(this.#config, async (name: string, values: unknown, { signal: _, ...call }: any) => {
        // Only acts pass through the phone code. The conversation looks things up on its own.
        const act = "act" in this.#config.facts[name];
        return returned(name, await this.ask(act ? "run" : "look", { name, values, ...call }, act ? undefined : talked));
      });
      this.#handlers.set(server, phone(agent, {
        ...data,
        model: say(talked), clock: this.clock("timer"),
        ...(app.reader && { reader: { ...say(talked), reply: undefined } }),
        ...(app.store !== false && { store }),
        ...(app.start && { start: (caller: unknown) => this.ask("start", { caller }) }),
        ...(app.onEnd && { onEnd: ({ caller, reason, seconds }: any) => this.ask("end", { caller, reason, seconds }) }),
        ...(voicemail && { voicemail: { ...voicemail, onMessage: (message: unknown) => this.ask("message", { message }) } }),
        ...(app.onError !== false && { onError: (error: unknown, where: string) => void this.put({ kind: "error", where, message: messageOf(error) }) }),
      }));
    } catch (error) {
      this.put({ kind: "refused", message: messageOf(error) });
    }
  }

  #request({ request, method, url, headers, body, bytes }: Input, server: number): void {
    const content = bytes === undefined ? body : Buffer.from(bytes, "base64");
    void this.#handlers.get(server)(new Request(url, { method, headers, ...(content !== undefined && { body: content }) })).then(async (response: Response) => {
      const { status, headers } = response;
      this.put({ kind: "respond", request, status, headers: Object.fromEntries(headers), body: await response.text() });
    }).catch((error: unknown) => this.put({ kind: "crashed", request, message: messageOf(error) }));
  }

  async *#reply(signal: AbortSignal, put: (item: Item) => unknown): AsyncGenerator<unknown> {
    // One question to the model can have many answers, so they wait here until they're needed.
    const call = this.next("reply");
    const waiting: any[] = [];
    let wake = () => {};
    const add = (x: unknown) => { waiting.push(x); wake(); };
    this.#asked.set(call, { server: this.#server, resolve: (chunk) => add({ chunk }), reject: (error) => add({ error }) });
    this.#aborting(signal, call, put);
    put({ kind: "reply", call });
    for (;;) {
      while (waiting.length === 0) await new Promise<void>((done) => wake = done);
      const { chunk, error } = waiting.shift();
      if (error !== undefined) throw error.declined ? new this.#frozen.Declined() : error;
      if (chunk === undefined) return;
      yield chunk;
    }
  }

  #until(signal: AbortSignal, kind: string, fields: object, put: (item: Item) => unknown): Promise<any> {
    return this.ask(kind, fields, (item) => {
      this.#aborting(signal, item["call"], put);
      put(item);
    });
  }

  #aborting(signal: AbortSignal, call: string, put: (item: Item) => unknown): void {
    signal.addEventListener("abort", () => {
      const answers = this.#answers(call);
      if (answers === undefined) return;
      put({ kind: "abort", call });
      answers.reject(new Error("aborted"));
    }, { once: true });
  }
}

/** Resolves when nothing is left that could run without another input. */
export const settled = async (): Promise<void> => {
  for (let i = 0; i < 2; i++) await new Promise<void>((done) => setImmediate(done));
};
