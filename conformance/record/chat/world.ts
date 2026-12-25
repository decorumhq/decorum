/*
 * Runs the website chat of a copy of the TypeScript library, and replaces everything around it: the network, the store, the
 * clock, signatures, random numbers, the model and the functions of the application. Whatever the chat asks for becomes an
 * `out`, and it only goes on when it gets an `in`. So the same inputs always lead to the same outputs.
 *
 * `../chat.ts` uses this to record, and `../check-chat.ts` to play a recording back.
 */
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { registerHooks } from "node:module";
import { join, resolve } from "node:path";
import { isDeepStrictEqual } from "node:util";
import { pathToFileURL } from "node:url";

process.env["TZ"] = "UTC"; // The engine tells the model the date and the time in the zone of the machine.

export type Json = Record<string, any>;
/** Something that's reported to the chat, or something that it wants done. */
export type Happening = { readonly kind: string } & Json;

/** One step: what was reported at which time to which server or page, and what it did about it. */
export interface Line {
  readonly now: number;
  /** `s1` is the first server, and `p1` the first page with the browser client. */
  readonly who: string;
  readonly in: Happening;
  /** The random texts and numbers that were used in this step. */
  readonly random?: readonly (string | number)[];
  readonly out: readonly Happening[];
}

/** An agent as JSON, with its compiled form and the hash that a store keeps with each chat. */
export interface Agent {
  readonly agent: string;
  readonly config: Json;
  /** With the pace of a chat filled in. */
  readonly spec: Json;
  readonly version: string;
}

/** An error that came from outside, so its message is the same in every language. */
class Outside extends Error {}

/* The library. */

/** The modules of the copy that's being recorded. There's only one per process. */
let lib: Json;
let original: any;
/** The world whose turn it is. The library calls global functions, and they have to know whom to ask. */
let active: World;
/** Set while a single function runs without a world. It gets real signatures then. */
let alone = false;

export async function load(root: string): Promise<Json> {
  const src = ["typescript/src", "adapters/typescript/src"].map((path) => join(resolve(root), path)).find(existsSync);
  if (src === undefined) throw new Error(`there's no TypeScript library in ${root}`);
  const at = (path: string): string => pathToFileURL(join(src, path)).href;
  original = (await import(at("conversation.ts"))).Conversation;
  // A chat makes its conversations itself, so this is the only way to see what goes on between the two.
  registerHooks({
    resolve(specifier, context, next) {
      const found = next(specifier, context);
      return context.parentURL === at("chat/live.ts") && found.url === at("conversation.ts")
        ? { ...found, url: new URL("./watched.ts", import.meta.url).href } : found;
    },
  });
  const modules = await Promise.all([
    "chat/index.ts", "client.ts", "config.ts", "remote.ts", "model.ts", "store.ts", "core.ts", "define.ts",
    "chat/token.ts", "client/wire.ts", "client/screen.ts", "conversation.ts", "clock.ts", "languages.ts",
  ].map((path) => import(at(path))));
  lib = Object.assign({}, ...modules);
  // Several modules have something called `Refusal`, and these two are different.
  lib["ServerRefusal"] = modules[0].Refusal;
  lib["ClientRefusal"] = modules[9].Refusal;
  return lib;
}

/** Runs a function of the library on its own. */
export async function onItsOwn(call: (lib: Json) => unknown): Promise<unknown> {
  alone = true;
  try {
    return await call(lib);
  } finally {
    alone = false;
  }
}

export function agentOf(agent: string, config: Json): Agent {
  const { spec } = made(config);
  return {
    agent, config, spec: { ...spec, pace: { ...lib["chatPace"], ...config["pace"] } },
    version: createHash("sha256").update(JSON.stringify(spec)).digest("hex"),
  };
}

const made = (config: Json): Json =>
  lib["fromConfig"](config, (fact: string, values: Json, call: Json) => active.run(fact, values, call));

/** The class that `chat/live.ts` gets instead of `Conversation`. */
export function watched(): unknown {
  const settingsOf = ({ given, language, opening, without, today, timeZone }: Json): Json => ({ given, language, opening, without, today, timeZone });
  const cover = (id: string, how: Json, agent: Json, options: Json, make: (options: Json) => any): unknown => {
    const world = active;
    const told: Json = world.out({ kind: "talk", chat: id, ...how, settings: settingsOf(options) });
    const talk = make({
      ...options, model: world.modelOf(id), ...(options["reader"] && { reader: world.modelOf(id, "reader") }),
      onStep(entry: Json, state: unknown) {
        world.entered(id, entry);
        options["onStep"](entry, state);
      },
    });
    // The recording has the compiled agent once, so it's only repeated if the settings have changed it.
    const base = { ...agent["spec"], pace: talk.spec.pace };
    if (!isDeepStrictEqual(talk.spec, base)) told["spec"] = talk.spec;
    return new Proxy(talk, {
      get(target, name: string) {
        const value = target[name];
        if (typeof value !== "function") return value;
        return (...args: any[]) => {
          active.out({ kind: "talk", chat: id, do: name, ...namesFor[name]!(...args) });
          return value.apply(target, args);
        };
      },
    });
  };
  function Conversation(agent: Json, options: Json) {
    return cover(options["id"], { do: "new" }, agent, options, (watched) => new original(agent, watched));
  }
  Conversation.resume = (agent: Json, log: Json[], options: Json) => {
    active.resumed(options["id"], log);
    return cover(options["id"], { do: "resume", from: log.length }, agent, options, (watched) => original.resume(agent, log, watched));
  };
  return Conversation;
}

/** The names of the arguments of what a chat does in a conversation. */
const namesFor: Readonly<Record<string, (...args: any[]) => Json>> = {
  begin: () => ({}),
  said: (text, seen, key) => ({ text, seen, key }),
  press: (yes, id) => ({ yes, id }),
  heard: (id) => ({ id }),
  speak: (language) => ({ language }),
  tell: (fact, value) => ({ fact, value }),
  end: ({ atOnce = false } = {}) => ({ atOnce }),
};

/* The global functions that the library calls. */

const { subtle } = crypto;
const real = { importKey: subtle.importKey.bind(subtle), sign: subtle.sign.bind(subtle), verify: subtle.verify.bind(subtle) } as Json;
const replace = (on: object, name: string, value: unknown): void => void Object.defineProperty(on, name, { value, configurable: true, writable: true });
const textOf = (bytes: Uint8Array): string => new TextDecoder().decode(bytes);
const base64 = (bytes: Uint8Array): string => Buffer.from(bytes).toString("base64url");

replace(subtle, "importKey", async (format: string, bytes: Uint8Array, ...rest: unknown[]) =>
  (alone ? real["importKey"](format, bytes, ...rest) : { secret: textOf(bytes) }));
replace(subtle, "sign", (how: string, key: Json, text: Uint8Array) =>
  (alone ? real["sign"](how, key, text) : active.ask({ kind: "sign", secret: active.secretAt(key["secret"]), text: textOf(text) })));
replace(subtle, "verify", (how: string, key: Json, signature: Uint8Array, text: Uint8Array) =>
  (alone ? real["verify"](how, key, signature, text)
    : active.ask({ kind: "verify", secret: active.secretAt(key["secret"]), text: textOf(text), signature: base64(signature) })));
replace(subtle, "digest", async (_: string, text: Uint8Array) => new Uint8Array(createHash("sha256").update(text).digest()).buffer);
replace(crypto, "randomUUID", () => active.randomText().replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5"));
replace(crypto, "getRandomValues", (bytes: Uint8Array) => {
  bytes.set(Buffer.from(active.randomText(), "hex"));
  return bytes;
});
Math.random = () => active.randomNumber();
console.error = (...args: unknown[]) => void active.out({ kind: "console", text: args.map((x) => (x instanceof Error ? `${x.name}: ${x.message}` : String(x))).join(" ") });

/* The world. */

/** Where random texts and numbers come from. */
export interface Chance {
  /** 32 hexadecimal digits. */
  text(): string;
  /** From 0 up to 1. */
  number(): number;
}

interface Server {
  readonly handler: Json & ((request: Request) => Promise<Response>);
  readonly secrets: readonly string[];
}

interface Page {
  readonly client: Json;
  readonly globals: Json;
  /** What the browser stores for the tab, and what for all tabs. */
  readonly items: Readonly<Record<string, Map<string, string>>>;
  readonly frames: (() => void)[];
  readonly hear: (name: string) => void;
  readonly leave: Map<number, () => void>;
  last: Json;
}

interface Exchange {
  readonly gone: AbortController;
  body?: ReadableStreamDefaultController<Uint8Array>;
  reader?: ReadableStreamDefaultReader<Uint8Array>;
}

/** The text of a body, or its bytes in hex if it isn't valid text. */
export type Bytes = string | { readonly hex: string };
export const bytesOf = (bytes: Bytes): Uint8Array<ArrayBuffer> => Uint8Array.from(typeof bytes === "string" ? Buffer.from(bytes) : Buffer.from(bytes.hex, "hex"));
export function writtenOf(bytes: Uint8Array): Bytes {
  const text = Buffer.from(bytes).toString();
  return Buffer.from(text).equals(bytes) ? text : { hex: Buffer.from(bytes).toString("hex") };
}

/** The same value with U+FFFD in the place of every half of a surrogate pair. Many languages can't read JSON that has one. */
export function whole(x: unknown): unknown {
  if (typeof x === "string") return x.toWellFormed();
  if (Array.isArray(x)) return x.map(whole);
  return typeof x === "object" && x !== null ? Object.fromEntries(Object.entries(x).map(([name, value]) => [name.toWellFormed(), whole(value)])) : x;
}

const noNames = ["document", "addEventListener", "removeEventListener", "sessionStorage", "localStorage", "requestAnimationFrame"];

export class World {
  now: number;
  readonly #agents: ReadonlyMap<string, Agent>;
  readonly #chance: Chance;
  readonly #emit: (line: Line) => void;
  /** The log of each chat on each server, as the conversations have reported it. */
  readonly #logs = new Map<string, Json[]>();
  readonly #servers = new Map<string, Server>();
  readonly #pages = new Map<string, Page>();
  #timers: { readonly time: number; readonly who: string; readonly call: () => void }[] = [];
  /** What each question that's still open does with its answer. Each server and page counts its own questions. */
  readonly #open = new Map<string, (answer: Happening) => void>();
  readonly #exchanges = new Map<string, Exchange>();
  readonly #numbers = new WeakMap<Request, number>();
  readonly #asked = new Map<string, number>();
  #who = "";
  #out: Json[] = [];
  #random: (string | number)[] = [];
  /** Goes up with everything that happens, so that we notice when nothing happens anymore. */
  #pulse = 0;

  constructor(now: number, agents: ReadonlyMap<string, Agent>, chance: Chance, emit: (line: Line) => void) {
    this.now = now;
    this.#agents = agents;
    this.#chance = chance;
    this.#emit = emit;
  }

  /** The time of the next timer. */
  get next(): number | undefined {
    return this.#timers.length === 0 ? undefined : Math.min(...this.#timers.map(({ time }) => time));
  }

  /** Moves the time forward. Timers that are due on the way get a line of their own if they do something. */
  async advance(to: number): Promise<void> {
    for (let time = this.next; time !== undefined && time <= to; time = this.next) {
      const timer = this.#timers.find((t) => t.time === time)!;
      this.#timers = this.#timers.filter((t) => t !== timer);
      this.now = Math.max(this.now, time);
      await this.#turn(timer.who, { kind: "time" }, timer.call);
    }
    this.now = Math.max(this.now, to);
  }

  /** Reports something at a time. Whatever is due by then comes first. */
  async give(who: string, input: Happening, now = this.now): Promise<void> {
    await this.advance(now);
    await this.#turn(who, input, () => this.#take(who, input));
    await this.advance(now);
  }

  async #turn(who: string, input: Happening, act: () => void): Promise<void> {
    active = this;
    this.#who = who;
    this.#out = [];
    this.#random = [];
    const globals = this.#pages.get(who)?.globals ?? {};
    for (const name of noNames) {
      if (name in globals) replace(globalThis, name, globals[name]);
      else Reflect.deleteProperty(globalThis, name);
    }
    act();
    for (let quiet = 0, seen = -1; quiet < 3; quiet = this.#pulse === seen ? quiet + 1 : 0) {
      seen = this.#pulse;
      await new Promise<void>((done) => setImmediate(done));
    }
    if (input.kind === "time" && this.#out.length === 0) return;
    // What comes out goes through JSON at once, because the library may still change it.
    this.#emit(whole(JSON.parse(JSON.stringify({ now: this.now, who, in: input, ...(this.#random.length > 0 && { random: this.#random }), out: this.#out }))) as Line);
  }

  /* What the library asks for. */

  out<T extends Happening>(out: T): T {
    this.#pulse++;
    this.#out.push(out);
    return out;
  }

  /** The number of the next question, and its name in `#open`. */
  #question(): readonly [c: number, name: string] {
    const c = (this.#asked.get(this.#who) ?? 0) + 1;
    this.#asked.set(this.#who, c);
    return [c, `${this.#who} ${c}`];
  }

  /** Asks for something with an answer. */
  ask(what: Happening, signal?: AbortSignal): Promise<any> {
    const { kind, ...rest } = what;
    const [c, name] = this.#question();
    this.out({ kind, c, ...rest });
    return new Promise((done, fail) => {
      this.#open.set(name, (answer) => {
        this.#open.delete(name);
        if (answer.kind === "failed") return fail(new Outside(answer["error"]));
        const { refusal } = answer as Json;
        if (refusal) fail(new lib["ServerRefusal"](refusal.status, refusal.code, refusal.message, refusal.headers));
        else done(resultOf(answer));
      });
      signal?.addEventListener("abort", () => {
        if (!this.#open.delete(name)) return;
        this.out({ kind: "cancel", c });
        fail(new Outside("aborted"));
      });
    });
  }

  randomText(): string {
    const text = this.#chance.text();
    this.#random.push(text);
    return text;
  }

  randomNumber(): number {
    const number = this.#chance.number();
    this.#random.push(number);
    return number;
  }

  secretAt(secret: string): number {
    return this.#servers.get(this.#who)!.secrets.indexOf(secret);
  }

  resumed(chat: string, log: readonly Json[]): void {
    this.#logs.set(`${this.#who} ${chat}`, [...log]);
  }

  entered(chat: string, entry: Json): void {
    const name = `${this.#who} ${chat}`;
    this.#logs.set(name, [...this.#logs.get(name) ?? [], entry]);
    this.out({ kind: "entry", chat, entry });
  }

  /** `by` is set for the smaller model that only reads, if the server has one. */
  modelOf(chat: string, by?: "reader"): Json {
    return {
      reply: (_: unknown, signal: AbortSignal) => {
        const [c, name] = this.#question();
        this.out({ kind: "think", c, chat });
        return lib["chunksOf"](this.#pieces(c, name, signal));
      },
      read: (exchange: Json, signal: AbortSignal) => this.ask({ kind: "read", chat, by, exchange }, signal),
      watch: ({ exchange, signs, languages, language }: Json, signal: AbortSignal) =>
        this.ask({ kind: "watch", chat, by, exchange, signs, languages, language }, signal),
    };
  }

  /** The text of a reply, piece by piece. */
  async *#pieces(c: number, name: string, signal: AbortSignal): AsyncGenerator<string> {
    const ready: Happening[] = [];
    let wake = (): void => {};
    const push = (piece: Happening): void => {
      ready.push(piece);
      wake();
    };
    this.#open.set(name, push);
    signal.addEventListener("abort", () => {
      if (!this.#open.delete(name)) return;
      this.out({ kind: "cancel", c });
      push({ kind: "failed", error: "aborted" });
    });
    for (;;) {
      while (ready.length === 0) await new Promise<void>((done) => (wake = done));
      const piece = ready.shift()!;
      this.#pulse++;
      if (piece.kind === "piece") {
        yield piece["text"];
        continue;
      }
      this.#open.delete(name);
      if (piece.kind === "ended") return;
      throw piece.kind === "declined" ? new lib["Declined"]() : new Outside(piece["error"]);
    }
  }

  run(fact: string, values: Json, { key, signal, said, language, consent }: Json): Promise<unknown> {
    // Lists are written the way they were returned.
    const plain = (x: any): any => (x?.items === undefined ? x : { choices: x.items });
    const seen = Object.fromEntries(Object.entries(values).map(([name, x]) => [name, plain(x)]));
    return this.ask({ kind: "run", chat: key.split("-")[0], fact, key, values: seen, said, language, consent }, signal)
      .then((answer) => lib["returned"](fact, answer));
  }

  /* What's reported. */

  #take(who: string, input: Happening): void {
    const c = input["c"] as number | undefined;
    if (c !== undefined) return this.#open.get(`${who} ${c}`)?.(input); // Answers to questions that were cancelled can still arrive.
    if (who.startsWith("p")) return this.#act(who, input);
    const exchange = this.#exchanges.get(`${who} ${input["r"]}`);
    switch (input.kind) {
      case "server":
        try {
          this.#start(who, input);
        } catch (error) {
          this.out({ kind: "crash", ...problemOf(error) });
        }
        return;
      case "stop":
        return this.#stop(who);
      case "request":
        return this.#request(who, input);
      case "body":
        try {
          if (input["part"] !== undefined) exchange!.body!.enqueue(bytesOf(input["part"]));
          else if (input["error"] !== undefined) exchange!.body!.error(new Outside(input["error"]));
          else exchange!.body!.close();
        } catch { /* The request has already been refused, so nobody reads the rest. */ }
        return;
      case "gone":
        exchange!.gone.abort();
        void exchange!.reader?.cancel();
        return;
      case "tell": {
        const { n, id, fact, value } = input;
        this.#servers.get(who)!.handler["tell"](id, fact, value).then(
          () => this.out({ kind: "told", n }), (error: unknown) => this.out({ kind: "told", n, ...problemOf(error) }));
        return;
      }
      default:
        throw new Error(`nobody knows what ${input.kind} is`);
    }
  }

  /** From now on, nothing happens there anymore. */
  #stop(who: string): void {
    this.#timers = this.#timers.filter((timer) => timer.who !== who);
    for (const name of [...this.#open.keys()]) if (name.startsWith(`${who} `)) this.#open.delete(name);
  }

  #clockOf(who: string): Json {
    return {
      now: () => this.now,
      at: (time: number, call: () => void) => {
        const timer = { time, who, call };
        this.#timers.push(timer);
        return () => void (this.#timers = this.#timers.filter((t) => t !== timer));
      },
    };
  }

  #start(who: string, setup: Json): void {
    const { agent, secrets, path, origins, limits, idle, start, authorize, handoff, reader, onError = true } = setup;
    const numberOf = (request: Request): number => this.#numbers.get(request)!;
    const handler = lib["chat"](made(this.#agents.get(agent)!.config), {
      model: {}, ...(reader && { reader: {} }), clock: this.#clockOf(who), secret: typeof secrets === "string" ? secrets : [...secrets],
      ...(path !== undefined && { path }), ...(origins && { origins }), ...(limits && { limits }), ...(idle !== undefined && { idle }),
      store: {
        create: (id: string, about: Json) => this.ask({ kind: "create", id, about }),
        append: (id: string, entries: Json[], from: number) => {
          // They're the same entries as in the `entry` lines, so the recording only has their number.
          const log = this.#logs.get(`${who} ${id}`) ?? [];
          if (!isDeepStrictEqual(entries, log.slice(from, from + entries.length))) throw new Error("the chat stores something else than what happened");
          return this.ask({ kind: "append", id, from, count: entries.length });
        },
        load: (id: string) => this.ask({ kind: "load", id }),
      },
      ...(start && { start: (request: Request, opening: Json) => this.ask({ kind: "start", r: numberOf(request), opening }) }),
      ...(authorize && { authorize: (request: Request, { id, metadata }: Json) => this.ask({ kind: "authorize", r: numberOf(request), id, metadata }) }),
      ...(handoff && { handoff: ({ id, metadata, log }: Json, reason: string) => {
        this.out({ kind: "handoff", id, metadata, reason, count: log.length });
        if (handoff === "throws") throw new Outside("nobody is in the office");
      } }),
      ...(onError && { onError: (error: unknown, where: string) => void this.out({ kind: "error", where, ...problemOf(error) }) }),
    });
    this.#servers.set(who, { secrets, handler });
  }

  #request(who: string, { r, method, url, headers, body }: Json): void {
    const exchange: Exchange = { gone: new AbortController() };
    this.#exchanges.set(`${who} ${r}`, exchange);
    const request = new Request(url, {
      method, headers, signal: exchange.gone.signal, duplex: "half",
      ...(body !== undefined && { body: body === "in parts" ? new ReadableStream<Uint8Array>({ start: (part) => void (exchange.body = part) }) : bytesOf(body) }),
    } as RequestInit);
    this.#numbers.set(request, r);
    this.#servers.get(who)!.handler(request).then(
      (response) => this.#respond(r, exchange, response), (error: unknown) => void this.out({ kind: "crash", r, ...problemOf(error) }));
  }

  async #respond(r: number, exchange: Exchange, response: Response): Promise<void> {
    const { status } = response;
    const headers = [...response.headers];
    if (exchange.gone.signal.aborted) return void await response.body?.cancel(); // Like `listen` in node.ts.
    if (response.headers.get("content-type") !== "text/event-stream") {
      this.out({ kind: "respond", r, status, headers, ...(response.body !== null && { body: await response.text() }) });
      return;
    }
    this.out({ kind: "open", r, status, headers });
    exchange.reader = response.body!.getReader();
    for (let part = await exchange.reader.read(); !part.done; part = await exchange.reader.read()) this.out({ kind: "write", r, text: textOf(part.value) });
    if (!exchange.gone.signal.aborted) this.out({ kind: "close", r });
  }

  /* Pages with the browser client. */

  #act(who: string, input: Json): void {
    if (input["kind"] === "page") return this.#show(who, input);
    if (input["kind"] === "stop") return this.#stop(who);
    const page = this.#pages.get(who)!;
    const { client } = page;
    switch (input["kind"]) {
      case "subscribe":
        page.leave.set(input["n"], client["subscribe"](() => {
          this.#view(page, input["n"]);
          if (input["drops"] !== undefined) page.leave.get(input["drops"])!();
          if (input["throws"]) throw new Outside("no such element");
        }));
        return;
      case "leave":
        return page.leave.get(input["n"])!();
      case "send":
        return input["seen"] === undefined ? client["send"](input["text"]) : client["send"](input["text"], input["seen"]);
      case "press":
        return client["press"](input["yes"]);
      case "speak":
        return client["speak"](input["language"]);
      case "end":
        return client["end"]();
      case "show":
        return client["show"](input["visible"]);
      case "look":
        page.globals["document"].visibilityState = input["visible"] ? "visible" : "hidden";
        return page.hear("visibilitychange");
      case "network":
        return page.hear(input["on"] ? "online" : "offline");
      case "kept": { // Another tab has changed what the browser stores.
        const items = page.items[input["where"] as string]!;
        if (input["text"] === undefined) items.delete(input["name"]);
        else items.set(input["name"], input["text"]);
        return;
      }
      case "frame":
        for (const call of page.frames.splice(0)) call();
        return;
      default:
        throw new Error(`a page doesn't know what ${input["kind"]} is`);
    }
  }

  #show(who: string, { options, kept = {}, has = [] }: Json): void {
    const listeners = new Map<string, Set<() => void>>();
    const hear = (name: string): void => {
      for (const call of [...listeners.get(name) ?? []]) call();
    };
    const listening = {
      addEventListener: (name: string, call: () => void) => void listeners.set(name, new Set([...listeners.get(name) ?? [], call])),
      removeEventListener: (name: string, call: () => void) => void listeners.get(name)?.delete(call),
    };
    const frames: (() => void)[] = [];
    const items = Object.fromEntries(["tab", "browser"].map((where) => [where, new Map<string, string>(Object.entries(kept[where] ?? {}))]));
    const storage = (where: string): Json => ({
      getItem: (name: string) => items[where]!.get(name) ?? null,
      setItem: (name: string, text: string) => {
        items[where]!.set(name, text);
        this.out({ kind: "keep", where, name, text });
      },
      removeItem: (name: string) => {
        items[where]!.delete(name);
        this.out({ kind: "forget", where, name });
      },
    });
    const globals = {
      ...(has.includes("document") && { document: { visibilityState: "visible", ...listening } }),
      ...(has.includes("network") && listening),
      ...(has.includes("frames") && { requestAnimationFrame: (call: () => void) => {
        this.out({ kind: "draw" });
        frames.push(call);
      } }),
      ...(has.includes("storage") && { sessionStorage: storage("tab"), localStorage: storage("browser") }),
    };
    const client = lib["connect"]({ ...options, clock: this.#clockOf(who), fetch: (url: string, init: RequestInit) => this.#fetch(url, init) });
    this.#pages.set(who, { client, globals, items, frames, hear, leave: new Map(), last: {} });
  }

  /** Reports that the client has called listener `n`, and what has changed since the last call of any listener. */
  #view(page: Page, n: number): void {
    const { client } = page;
    const now = Object.fromEntries([...Object.keys(client["snapshot"]()), "id", "seen"].map((name) => [name, client[name]]));
    const news = Object.fromEntries(Object.entries(now).filter(([name, value]) => JSON.stringify(value) !== JSON.stringify(page.last[name])));
    page.last = now;
    this.out({ kind: "view", n, ...news });
  }

  #fetch(url: string, { method = "GET", headers, body, keepalive, cache, signal }: RequestInit): Promise<Response> {
    const [c, name] = this.#question();
    this.out({ kind: "fetch", c, method, url, headers: Object.entries(headers as Record<string, string>), body, keepalive, cache });
    return new Promise((done, fail) => {
      let parts: ReadableStreamDefaultController<Uint8Array> | undefined;
      const lose = (error: string): void => {
        this.#open.delete(name);
        try {
          if (parts === undefined) fail(new Outside(error));
          else parts.error(new Outside(error));
        } catch { /* The page doesn't read it anymore. */ }
      };
      signal!.addEventListener("abort", () => {
        if (!this.#open.has(name)) return;
        this.out({ kind: "cancel", c });
        lose("aborted");
      });
      this.#open.set(name, (answer) => {
        this.#pulse++;
        if (answer.kind === "failed") return lose(answer["error"]);
        if (answer.kind === "part") return parts?.enqueue(bytesOf(answer["part"]));
        if (answer.kind === "ended") {
          this.#open.delete(name);
          return parts?.close();
        }
        const { status, headers, body } = answer;
        if (body !== "in parts") this.#open.delete(name);
        done(new Response(body === "in parts" ? new ReadableStream<Uint8Array>({ start: (part) => void (parts = part) }) : body ?? null, { status, headers }));
      });
    });
  }
}

/** What the function that was asked returns, or an error that it throws. */
function resultOf(answer: Happening): unknown {
  switch (answer.kind) {
    case "created":
      return undefined;
    case "appended":
      return answer["ok"];
    case "loaded":
      return answer["stored"] ?? undefined;
    case "started": {
      const { start, response } = answer;
      return response ? new Response(response.body ?? null, { status: response.status, headers: response.headers }) : start;
    }
    case "authorized":
      return answer["ok"];
    case "signed":
      return Uint8Array.from(Buffer.from(answer["signature"], "base64url")).buffer;
    case "verified":
      return answer["ok"];
    case "reading":
      return answer["reading"];
    case "sighting":
      return { shows: answer["shows"], ...(answer["language"] !== undefined && { language: answer["language"] }) };
    case "returned":
      return answer["answer"];
    default:
      throw new Error(`nobody asked for ${answer.kind}`);
  }
}

/** The message of an error. If JavaScript wrote it and not the library, other languages have another one, so this says so. */
function problemOf(error: unknown): Json {
  const { name, message } = error as Error;
  if (error instanceof lib["ServerRefusal"]) return { code: (error as Error & Json)["code"], message };
  return error instanceof Outside || (error as Error).constructor === Error || name === "Error" || name === "Declined" ? { message } : { message, script: name };
}
