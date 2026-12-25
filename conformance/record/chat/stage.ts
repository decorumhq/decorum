/*
 * What's around the chat in a recording: a store, a model with a script, the functions of an application, and pages. It
 * answers whatever the chat asks for, right away or later, and it can fail at any point. All of this is in the recording,
 * so playing it back needs nothing from here.
 */
import { createHmac } from "node:crypto";
import type { Agent, Bytes, Happening, Json, Line } from "./world.ts";
import { World } from "./world.ts";

/** Random choices that are the same for the same seed. */
export const random = (seed: number) => {
  let x = seed;
  const next = (): number => {
    x = (x + 0x6d2b79f5) | 0;
    let t = Math.imul(x ^ (x >>> 15), 1 | x);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    chance: (p: number) => next() < p,
    below: (n: number) => Math.floor(next() * n),
    one: <T>(xs: readonly T[]): T => xs[Math.floor(next() * xs.length)]!,
  };
};
export type Random = ReturnType<typeof random>;

/** Thursday, December 24, 2026, noon. */
export const noon = Date.UTC(2026, 11, 24, 12);
export const site = "https://shop.example";

/** What a model does in one call. */
export interface Say {
  readonly say?: string;
  readonly note?: unknown;
  /** Milliseconds until the first piece, and between two pieces. */
  readonly after?: number;
  readonly pause?: number;
  /** The text arrives in pieces of this many characters. */
  readonly pieces?: number;
  readonly fail?: boolean;
  readonly decline?: boolean;
  /** It never answers. */
  readonly never?: boolean;
}

/** An answer to a question of the chat: what it is, and after how many milliseconds it comes. `undefined` means never. */
export type Reply = { readonly after?: number; readonly answer: Happening } | undefined;

/** Everything that a scenario can decide for a server. Whatever it leaves out works, and right away. */
export interface Outside {
  /** What the model does in one call after the other. A function returns this for each chat. */
  readonly script?: (Say | ((question: Json) => Say))[] | (() => Say[]);
  readonly read?: (exchange: Json) => string | Reply;
  readonly watch?: (question: Json) => Json;
  readonly tools?: Readonly<Record<string, (question: Json) => Json | Reply>>;
  readonly start?: (question: Json) => Json;
  readonly authorize?: (question: Json) => boolean;
  /** Gets every question first. It returns `null` for the ones that it leaves to the others. */
  readonly answer?: (question: Json, usual: () => Happening) => Reply | null;
}

/** What happens to a request of a page on its way. */
export type Fate =
  /** It arrives, and the response gets back to the page. */
  | undefined
  /** It doesn't arrive, and the page notices that, or it doesn't. */
  | { readonly fails: string; readonly after?: number } | "never arrives"
  /** It arrives, and the response is lost. */
  | { readonly loses: string }
  /** It arrives, but after this many parts of the response there's an error, or nothing at all. */
  | { readonly parts: number; readonly then?: string }
  /** Something else answers, such as a proxy or a server that somebody has written. The parts of a body come one after the other. */
  | { readonly status: number; readonly headers?: readonly (readonly [string, string])[]; readonly body?: Bytes; readonly after?: number; readonly pieces?: readonly Bytes[]; readonly pause?: number; readonly ends?: boolean };

/** The way between a page and its server. */
export interface Network {
  /** The server it leads to. */
  server: string;
  /** How many milliseconds everything takes, in each direction. */
  readonly delay?: () => number;
  readonly fate?: (request: Json, nth: number) => Fate;
}

/** One response as it arrives. */
export interface Received {
  readonly r: number;
  status?: number;
  headers?: Record<string, string>;
  body?: string;
  text: string;
  readonly events: Json[];
  closed: boolean;
}

interface Kept { readonly about: Json; log: Json[] }

/** Something that will be reported. What has the same lane arrives in order. */
interface Due { readonly time: number; readonly who: string; readonly c?: number; readonly lane: string; readonly give: () => Happening | undefined }

/** A request that a page has sent. */
interface Sent { readonly page: string; readonly c: number; readonly lane: string; readonly server: string; readonly fate: Fate; r?: number; parts: number; over: boolean }

const isReply = (x: unknown): x is Exclude<Reply, undefined> => typeof x === "object" && x !== null && "answer" in x && typeof x.answer === "object" && x.answer !== null && "kind" in x.answer;

export const hmac = (secret: string, text: string): Buffer => createHmac("sha256", secret).update(text).digest();
export const mark = "<decorum-note>";

export class Stage {
  readonly world: World;
  readonly random: Random;
  readonly lines: Line[] = [];
  /** What the servers have in common. */
  readonly store = new Map<string, Kept>();
  /** Questions of these kinds wait for `release`. */
  readonly held = new Set<string>();
  readonly waiting: { readonly who: string; readonly question: Json }[] = [];
  /** If this is set, answers that are due at the same moment come in a random order. */
  shuffled = false;
  readonly #outside = new Map<string, Outside>();
  readonly #setups = new Map<string, Json>();
  readonly #received = new Map<string, Received>();
  #due: Due[] = [];
  readonly #scripts = new Map<string, Say[]>();
  #requests = 0;
  #lanes = 0;
  /** What the user has said last in each chat. */
  readonly said = new Map<string, string>();
  /** The log of each chat on each server. */
  readonly #logs = new Map<string, Json[]>();
  readonly networks = new Map<string, Network>();
  readonly #down = new Set<string>();
  /** The requests of the pages, by their question. */
  readonly #sent = new Map<string, Sent>();
  readonly #fetches = new Map<string, number>();
  /** The last view of each page. */
  readonly views = new Map<string, Json>();

  constructor(agents: ReadonlyMap<string, Agent>, seed: number) {
    this.random = random(seed);
    const { below } = this.random;
    this.world = new World(noon, agents, {
      // The shape of a random UUID, without the dashes.
      text: () => Array.from({ length: 32 }, (_, i) => (i === 12 ? "4" : i === 16 ? "89ab"[below(4)]! : below(16).toString(16))).join(""),
      number: () => below(250) / 250, // So that all times are whole numbers.
    }, (line) => this.#look(line));
  }

  get now(): number {
    return this.world.now;
  }

  /* Time. */

  /** Lets time pass, and everything that's due on the way happen. */
  async pass(ms = 0): Promise<void> {
    const end = this.now + ms;
    for (;;) {
      const time = Math.min(...this.#due.map((d) => d.time));
      const timer = this.world.next ?? Infinity;
      if (Math.min(time, timer) > end) break;
      if (timer <= time) {
        await this.world.advance(timer);
        continue;
      }
      const now = this.#due.filter((d, i, all) => d.time === time && all.findIndex((other) => other.lane === d.lane) === i);
      const next = this.shuffled ? this.random.one(now) : now[0]!;
      this.#due = this.#due.filter((d) => d !== next);
      await this.world.advance(time);
      const input = next.give();
      if (input !== undefined) await this.world.give(next.who, input);
    }
    await this.world.advance(end);
  }

  /** Lets time pass in steps until something is true. */
  async until(done: () => unknown, most = 120_000): Promise<void> {
    await this.pass();
    for (let passed = 0; !done(); passed += 250) {
      if (passed > most) throw new Error(`it never happened: ${done}`);
      await this.pass(250);
    }
  }

  later(who: string, after: number, give: () => Happening | undefined, c?: number, lane = c === undefined ? `${this.#lanes++}` : `${who} ${c}`): void {
    const last = this.#due.findLast((d) => d.lane === lane)?.time ?? 0;
    this.#due.push({ time: Math.max(this.now + after, last), who, give, lane, ...(c !== undefined && { c }) });
  }

  /** Answers the question that waits at this place. */
  async release(place = 0): Promise<void> {
    const { who, question } = this.waiting.splice(place, 1)[0]!;
    await this.#answer(who, question, true);
    await this.pass();
  }

  /* Servers. */

  async server(agent: string, setup: Json = {}, outside: Outside = {}, who = "s1"): Promise<this> {
    const { start, authorize } = outside;
    const all = { agent, secrets: ["s3cret"], ...(start && { start: true }), ...(authorize && { authorize: true }), handoff: true, ...setup };
    this.#outside.set(who, outside);
    this.#setups.set(who, all);
    await this.world.give(who, { kind: "server", ...all });
    return this;
  }

  /** The server stops without a word, for example because of a crash. Its connections break. */
  async stop(who = "s1"): Promise<void> {
    this.#due = this.#due.filter((d) => d.who !== who);
    this.#down.add(who);
    await this.world.give(who, { kind: "stop" });
    for (const sent of this.#sent.values()) if (sent.server === who && !sent.over) this.#break(sent, "the server is gone");
    for (const [name, got] of this.#received) if (name.startsWith(`${who} `)) got.closed = true;
  }

  /** Sends a request, and lets everything happen that's due right now. */
  async request(path: string, { method = "GET", headers = {}, body, who = "s1", wait = true, host = site }: {
    method?: string; headers?: Readonly<Record<string, string>> | readonly (readonly [string, string])[]; body?: Bytes; who?: string; wait?: boolean; host?: string;
  } = {}): Promise<Received> {
    const got: Received = { r: ++this.#requests, text: "", events: [], closed: false };
    this.#received.set(`${who} ${got.r}`, got);
    const list = Array.isArray(headers) ? headers : Object.entries(headers);
    // The way a server sees it, after the address has been put in its usual form.
    const url = new URL(host + path).href;
    await this.world.give(who, { kind: "request", r: got.r, method, url, headers: list, ...(body !== undefined && { body }) });
    if (wait) await this.pass();
    return got;
  }

  /** The client has disconnected. */
  async gone({ r }: Received, who = "s1"): Promise<void> {
    await this.world.give(who, { kind: "gone", r });
    await this.pass();
  }

  async tell(n: number, id: string, fact: string, value?: unknown, who = "s1"): Promise<void> {
    await this.world.give(who, { kind: "tell", n, id, fact, ...(value !== undefined && { value }) });
    await this.pass();
  }

  tokenFor(id: string, { secret = "s3cret", now = this.now, payload = { c: id, e: Math.floor((now + 86_400_000) / 1000) } as unknown }: { secret?: string; now?: number; payload?: unknown } = {}): string {
    const text = `dct_${Buffer.from(typeof payload === "string" ? payload : JSON.stringify(payload)).toString("base64url")}`;
    return `${text}.${hmac(secret, text).toString("base64url")}`;
  }

  /* Pages with the browser client. */

  /** Opens a page with a client, and shows the chat on it. */
  async page(who: string, network: Network, options: Json = {}, { has = ["document", "network", "frames", "storage"], kept, listen = true }: { has?: readonly string[]; kept?: Json; listen?: boolean } = {}): Promise<void> {
    this.networks.set(who, network);
    await this.world.give(who, { kind: "page", options: { url: "/chat", ...options }, has, ...(kept !== undefined && { kept }) });
    if (listen) await this.on(who, "subscribe", { n: 1 });
  }

  /** The user or the browser does something on a page. */
  async on(who: string, kind: string, more: Json = {}): Promise<void> {
    await this.world.give(who, { kind, ...more });
    await this.pass();
  }

  /** The user closes the page. */
  async close(who: string): Promise<void> {
    await this.world.give(who, { kind: "stop" });
    this.#due = this.#due.filter((d) => d.who !== who);
    for (const sent of this.#sent.values()) if (sent.page === who && !sent.over) this.#hangUp(sent);
  }

  /** What a page shows, with everything that has changed since it was opened. */
  shown(who: string): Json {
    return this.views.get(who) ?? {};
  }

  #delay(page: string): number {
    return this.networks.get(page)!.delay?.() ?? 0;
  }

  #fetch(page: string, question: Json): void {
    const { c, method, url, headers, body } = question;
    const network = this.networks.get(page)!;
    const nth = this.#fetches.get(page) ?? 0;
    this.#fetches.set(page, nth + 1);
    const fate = network.fate?.(question, nth);
    const lane = `${page} ${c}`;
    const sent: Sent = { page, c, lane, server: network.server, fate, parts: 0, over: false };
    this.#sent.set(lane, sent);
    if (fate === "never arrives") return;
    if (fate !== undefined && "fails" in fate) return this.#break(sent, fate.fails, fate.after ?? 0);
    if (fate !== undefined && "status" in fate) {
      const { status, headers: own = [], body: text, after = 0, pieces, pause = 0, ends = true } = fate;
      this.#back(sent, () => ({ kind: "response", c, status, headers: own, ...(pieces ? { body: "in parts" } : text !== undefined && { body: text }) }), pieces === undefined, after);
      for (const [i, part] of (pieces ?? []).entries()) this.#back(sent, () => ({ kind: "part", c, part }), false, after + pause * (i + 1));
      if (pieces !== undefined && ends) this.#back(sent, () => ({ kind: "ended", c }), true, after + pause * (pieces.length + 1));
      return;
    }
    this.later(sent.server, this.#delay(page), () => {
      if (sent.over) return undefined;
      if (this.#down.has(sent.server)) return void this.#break(sent, "nobody is listening");
      sent.r = ++this.#requests;
      this.#sent.set(`${sent.server} ${sent.r}`, sent);
      return { kind: "request", r: sent.r, method, url: new URL(site + url).href, headers: [...headers, ...(method === "POST" ? [["origin", site]] : [])], ...(body !== undefined && { body }) };
    }, undefined, lane);
  }

  /** Something gets to the page, unless it has given up. */
  #back(sent: Sent, give: () => Happening, last: boolean, after = this.#delay(sent.page)): void {
    this.later(sent.page, after, () => {
      if (sent.over) return undefined;
      sent.over = last;
      return give();
    }, sent.c, `${sent.lane} back`);
  }

  #break(sent: Sent, error: string, after?: number): void {
    this.#back(sent, () => ({ kind: "failed", c: sent.c, error }), true, after);
  }

  /** The page doesn't want the response anymore, so its server hears about it later. */
  #hangUp(sent: Sent): void {
    sent.over = true;
    this.later(sent.server, this.#delay(sent.page), () => (sent.r === undefined || this.#down.has(sent.server) ? undefined : { kind: "gone", r: sent.r }), undefined, sent.lane);
  }

  /** Passes on what a server sends to a page. */
  #forward(sent: Sent, out: Json): void {
    const { c, fate } = sent;
    if (sent.over || (typeof fate === "object" && "loses" in fate && sent.parts > 0)) return;
    if (typeof fate === "object" && "loses" in fate) {
      sent.parts = 1;
      return this.#break(sent, fate.loses);
    }
    if (typeof fate === "object" && "parts" in fate && out["kind"] !== "open" && ++sent.parts > fate.parts) {
      if (sent.parts === fate.parts + 1 && fate.then !== undefined) this.#break(sent, fate.then);
      return;
    }
    const { status, headers, body, text } = out;
    if (out["kind"] === "respond") this.#back(sent, () => ({ kind: "response", c, status, headers, ...(body !== undefined && { body }) }), true);
    else if (out["kind"] === "open") this.#back(sent, () => ({ kind: "response", c, status, headers, body: "in parts" }), false);
    else if (out["kind"] === "write") this.#back(sent, () => ({ kind: "part", c, part: text }), false);
    else if (out["kind"] === "close") this.#back(sent, () => ({ kind: "ended", c }), true);
  }

  /* What comes out. */

  #look(line: Line): void {
    this.lines.push(line);
    if (line.who.startsWith("p")) {
      for (const { kind, ...rest } of line.out) {
        if (kind === "view") this.views.set(line.who, { ...this.views.get(line.who), ...rest });
        else if (kind === "fetch") this.#fetch(line.who, rest);
        else if (kind === "cancel") this.#hangUp(this.#sent.get(`${line.who} ${rest["c"]}`)!);
      }
      return;
    }
    for (const out of line.out) {
      const name = `${line.who} ${out["chat"]}`;
      if (out.kind === "talk" && out["do"] === "resume") this.#logs.set(name, [...line.in["stored"].log]);
      if (out.kind === "talk" && out["do"] === "said") this.said.set(out["chat"], out["text"]);
      if (out.kind === "entry") this.#logs.set(name, [...this.#logs.get(name) ?? [], out["entry"]]);
      const got = this.#received.get(`${line.who} ${out["r"]}`);
      if (got !== undefined && out.kind === "respond") Object.assign(got, { status: out["status"], headers: Object.fromEntries(out["headers"]), body: out["body"] ?? "", closed: true });
      if (got !== undefined && out.kind === "open") Object.assign(got, { status: out["status"], headers: Object.fromEntries(out["headers"]) });
      if (got !== undefined && out.kind === "write") {
        got.text += out["text"];
        got.events.push(...eventsIn(out["text"]));
      }
      if (got !== undefined && out.kind === "close") got.closed = true;
      const sent = this.#sent.get(`${line.who} ${out["r"]}`);
      if (sent !== undefined) this.#forward(sent, out);
      if (out.kind === "cancel") this.#due = this.#due.filter((d) => d.c !== out["c"] || d.who !== line.who);
      else if (out["c"] !== undefined) this.#answer(line.who, out);
    }
  }

  #answer(who: string, question: Json, released = false): void | Promise<void> {
    if (!released && this.held.has(question["kind"])) return void this.waiting.push({ who, question });
    const outside = this.#outside.get(who)!;
    const c = question["c"] as number;
    const usual = (): Happening => numbered(c, this.#usual(who, question));
    const special = outside.answer?.(question, usual);
    if (special === undefined && outside.answer !== undefined) return;
    if (special) {
      return this.later(who, special.after ?? 0, () => numbered(c, special.answer), c);
    }
    if (question["kind"] === "think") return this.#think(who, c, question);
    const custom = question["kind"] === "run" ? outside.tools?.[question["fact"]]?.(question)
      : question["kind"] === "read" ? outside.read?.(question["exchange"]) : null;
    if (custom === undefined && (question["kind"] === "run" && question["fact"] in (outside.tools ?? {}))) return; // It never answers.
    if (isReply(custom)) {
      return this.later(who, custom.after ?? 0, () => numbered(c, custom.answer), c);
    }
    if (question["kind"] === "run") return this.later(who, 0, () => ({ kind: "returned", c, answer: custom ?? {} }), c);
    if (question["kind"] === "read") return this.later(who, 0, () => ({ kind: "reading", c, reading: custom ?? (/^(yes|sí)\b/i.test(question["exchange"].reply) ? "yes" : "other") }), c);
    this.later(who, 0, () => usual(), c);
  }

  /** What happens if everything works. The store does its work at the moment when it answers. */
  #usual(who: string, question: Json): Json {
    const outside = this.#outside.get(who)!;
    const { id } = question;
    const kept = this.store.get(id);
    switch (question["kind"]) {
      case "create":
        this.store.set(id, { about: question["about"], log: [] });
        return { kind: "created" };
      case "append": {
        const ok = kept !== undefined && kept.log.length === question["from"];
        if (ok) kept.log.push(...this.#logs.get(`${who} ${id}`)!.slice(question["from"], question["from"] + question["count"]));
        return { kind: "appended", ok };
      }
      case "load":
        return { kind: "loaded", ...(kept && { stored: { about: kept.about, log: [...kept.log] } }) };
      case "start":
        return { kind: "started", ...outside.start!(question) };
      case "authorize":
        return { kind: "authorized", ok: outside.authorize!(question) };
      case "sign":
        return { kind: "signed", signature: hmac(this.#setups.get(who)!["secrets"][question["secret"]], question["text"]).toString("base64url") };
      case "verify":
        return { kind: "verified", ok: hmac(this.#setups.get(who)!["secrets"][question["secret"]], question["text"]).toString("base64url") === question["signature"] };
      case "watch":
        return { kind: "sighting", ...(outside.watch?.(question) ?? { shows: {} }) };
      default:
        throw new Error(`nobody answers ${question["kind"]}`);
    }
  }

  #think(who: string, c: number, question: Json): void {
    const { script } = this.#outside.get(who)!;
    const name = `${who} ${question["chat"]}`;
    if (typeof script === "function" && !this.#scripts.has(name)) this.#scripts.set(name, script());
    const next = typeof script === "function" ? this.#scripts.get(name)!.shift() : script?.shift();
    if (next === undefined) return this.later(who, 0, () => ({ kind: "failed", c, error: "the script has ended" }), c);
    const { say = "", note, after = 0, pause = 0, pieces, fail, decline, never } = typeof next === "function" ? next(question) : next;
    if (never) return;
    const text = say + (note === undefined ? "" : `${mark}${JSON.stringify(note)}`);
    const parts = text === "" ? [] : pieces === undefined ? [text] : text.match(new RegExp(`[^]{1,${pieces}}`, "gu"))!;
    let time = after;
    for (const part of parts) {
      this.later(who, time, () => ({ kind: "piece", c, text: part }), c);
      time += pause;
    }
    this.later(who, time, () => (decline ? { kind: "declined", c } : fail ? { kind: "failed", c, error: "the model can't be reached" } : { kind: "ended", c }), c);
  }
}

export const eventsIn = (text: string): Json[] => text.split("\n\n").flatMap((frame) => {
  const data = frame.split("\n").find((line) => line.startsWith("data: "));
  return data === undefined ? [] : [JSON.parse(data.slice(6)) as Json];
});

const numbered = (c: number, { kind, ...rest }: Json): Happening => ({ kind, c, ...rest });

/** One page, as a program that speaks the protocol by itself. */
export class Visitor {
  readonly stage: Stage;
  readonly id: string;
  readonly token: string;
  who: string;
  /** Everything that it has got from its streams. */
  stream: Received | undefined;
  /** The server that it's connected to. */
  #from = "";
  readonly events: Json[] = [];
  #keys = 0;

  constructor(stage: Stage, { id, token }: Json, who = "s1") {
    this.stage = stage;
    this.id = id;
    this.token = token;
    this.who = who;
  }

  static async open(stage: Stage, body: unknown = {}, who = "s1"): Promise<Visitor> {
    const got = await stage.request("/chat", { method: "POST", body: JSON.stringify(body), who });
    if (got.status !== 201) throw new Error(`the chat wasn't opened: ${got.status} ${got.body}`);
    return new Visitor(stage, JSON.parse(got.body!) as Json, who);
  }

  get last(): number {
    return this.all.at(-1)?.["n"] ?? 0;
  }

  get all(): Json[] {
    return [...this.events, ...this.stream?.events ?? []];
  }

  async listen(after: number | string = this.last): Promise<Received> {
    if (this.stream !== undefined) this.events.push(...this.stream.events);
    this.#from = this.who;
    this.stream = await this.stage.request(`/chat/${this.id}/stream`, { headers: { authorization: `Bearer ${this.token}`, "last-event-id": String(after) }, who: this.who });
    return this.stream;
  }

  async hangUp(): Promise<void> {
    if (this.stream !== undefined && !this.stream.closed) await this.stage.gone(this.stream, this.#from);
  }

  post(what: string, body: unknown = {}, wait = true): Promise<Received> {
    return this.stage.request(`/chat/${this.id}/${what}`, {
      method: "POST", body: typeof body === "string" ? body : JSON.stringify(body), headers: { authorization: `Bearer ${this.token}`, "content-type": "application/json" }, who: this.who, wait,
    });
  }

  say(text: string, more: Json = {}, wait = true): Promise<Received> {
    return this.post("messages", { text, key: `k${++this.#keys}`, ...more }, wait);
  }

  /** Reports everything that's complete as seen. */
  async look(): Promise<void> {
    const ids = this.all.flatMap((event) => (event["type"] === "close" ? [event["id"] as number] : []));
    if (ids.length > 0) await this.post("heard", { id: Math.max(...ids) });
  }

  /** The id of the question that's open now, or 0. */
  get asked(): number {
    return this.all.findLast((event) => event["type"] === "ask")?.["id"] ?? 0;
  }
}
