/** Everything around a conversation: the person, the models, the functions, the output, the store and the clock. It decides what
 * is reported, and when. Nothing in here is part of a recording, only what comes out of it. */
import { Stand } from "./stand.ts";
import type { Made } from "./stand.ts";
import type { Effect, Held, Json, Report, Setup, Step } from "./types.ts";

/** How a model answers one call for a reply. */
export interface Script {
  readonly text: string;
  /** Milliseconds until the first piece, and between two pieces. */
  readonly first: number;
  readonly step: number;
  /** How many characters a piece has. */
  readonly size: number;
  readonly end: "ok" | "fail" | "decline" | "hang";
}
/** How a model answers a short question. `null` means that it fails. */
export interface Short {
  readonly delay: number;
  readonly text: string | null;
  readonly end?: "decline" | "hang";
}
export interface Work {
  readonly delay: number;
  readonly answer?: Json;
  readonly threw?: string;
  readonly hangs?: boolean;
}

export type Output =
  /** A page, which shows everything at once and says so after `delay` milliseconds, or at once. */
  | { readonly kind: "page"; readonly delay: number }
  /** A voice that needs `speed` milliseconds for a character. After `hush`, it says `lag` milliseconds later how far it got. */
  | { readonly kind: "line"; readonly speed: number; readonly lag: number }
  /** Never says what was heard. */
  | { readonly kind: "deaf" };

type Doing = Report | ((world: Running) => Report | undefined);
/** Something that happens at a certain moment: `after` milliseconds after the effect with number `nth` of a kind, or during it. */
export interface Cue {
  readonly on: (effect: Effect) => boolean;
  readonly nth?: number;
  readonly after?: number;
  readonly do: readonly Doing[];
}

export interface World {
  readonly start: number;
  /** Nothing happens later than this many milliseconds after the start. */
  readonly until: number;
  readonly user: readonly { readonly at: number; readonly do: Doing }[];
  readonly cues?: readonly Cue[];
  readonly output: Output;
  /** How long it takes to store the log, and with which entry that fails for good. */
  readonly store?: { readonly delay: () => number; readonly lostAt?: number };
  /** How late timers are. */
  readonly late?: () => number;
  /** Whether an aborted lookup fails at once, returns as if nothing had happened, or is never heard of again. */
  readonly aborted?: "threw" | "late" | "never";
  /** Whether models go on after they were cancelled. */
  readonly stubborn?: boolean;
  readonly reply: (request: any, world: Running) => Script;
  readonly read: (request: any) => Short;
  readonly watch: (request: any) => Short;
  readonly work: (tool: string, run: any) => Work;
  readonly kinds?: Readonly<Record<string, (written: string, language: string | null, quote: string) => { value?: Json; text?: string; problem?: string } | string>>;
  /** Stops after this many steps, for the next server to go on. */
  readonly steps?: number;
  /** One more thing right after a certain step. */
  readonly extra?: { readonly after: number; readonly do: readonly Doing[] };
}

const zones = new Map<string, Intl.DateTimeFormat>();
/** How many minutes a time zone is ahead of UTC. */
export function offsetAt(now: number, timeZone = "America/New_York"): number {
  let format = zones.get(timeZone);
  if (format === undefined) {
    format = new Intl.DateTimeFormat("en-US", { timeZone, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric" });
    zones.set(timeZone, format);
  }
  const part = Object.fromEntries(format.formatToParts(now).map(({ type, value }) => [type, Number(value)]));
  const local = Date.UTC(part["year"]!, part["month"]! - 1, part["day"], part["hour"], part["minute"]);
  return local / 60_000 - Math.floor(now / 60_000);
}

const most = 600;

export class Running {
  now: number;
  readonly stand: Stand;
  readonly steps: Step[] = [];
  /** The lines that the output got, in order. */
  readonly said: { readonly id: number; readonly text: string }[] = [];
  readonly #world: World;
  readonly #setup: Setup;
  #queue: { readonly at: number; readonly order: number; readonly what: () => Report | undefined; live: boolean }[] = [];
  #order = 0;
  #tick: { live: boolean } | undefined;
  readonly #calls = new Map<number, { live: boolean }[]>();
  readonly #runs = new Map<number, { live: boolean }>();
  readonly #counts = new Map<Cue, number>();
  #entries = 0;
  #storing = false;
  #stored = 0;
  /** What the voice still has to say. The first one is being said. */
  #line: { readonly id: number; readonly text: string; began?: number; over?: { live: boolean } }[] = [];
  readonly #heard = new Map<number, string>();

  constructor(made: Made, setup: Setup, world: World, before?: readonly Json[]) {
    this.#world = world;
    this.#setup = setup;
    this.now = world.start;
    this.stand = new Stand(made, setup, (effect) => this.#react(effect));
    this.#entries = this.#stored = before?.length ?? 0;
    for (const { at, do: what } of world.user) this.#later(at, what);
  }

  get talk(): any {
    return this.stand.talk;
  }

  /** How many entries of the log are stored. */
  get stored(): number {
    return this.#stored;
  }

  #later(ms: number, what: Doing): { live: boolean } {
    const item = { at: this.now + ms, order: this.#order++, what: () => (typeof what === "function" ? what(this) : what), live: true };
    this.#queue.push(item);
    return item;
  }

  async run(first: readonly Report[]): Promise<this> {
    for (const report of first) await this.#step(report);
    const end = this.#world.start + this.#world.until;
    for (;;) {
      this.#queue = this.#queue.filter(({ live }) => live);
      const next = this.#queue.toSorted((a, b) => a.at - b.at || a.order - b.order)[0];
      if (next === undefined || next.at > end || this.steps.length >= (this.#world.steps ?? most)) return this;
      next.live = false;
      this.now = Math.max(this.now, next.at);
      const report = next.what();
      if (report !== undefined) await this.#step(report);
    }
  }

  async #step(report: Report): Promise<void> {
    const now = this.now;
    const out = await this.stand.report(now, report);
    this.steps.push({ now, offset: offsetAt(now, this.#setup.timeZone), in: report, out });
    const wake = out.findLast((effect) => effect.kind === "wake");
    if (report.kind === "tick" || wake !== undefined) {
      if (this.#tick) this.#tick.live = false;
      if (wake?.time != null) {
        const late = this.#world.late?.() ?? 0, wait = Math.max(0, wake.time - now);
        this.#tick = this.#later(wait + (late < 0 && wait <= -late ? 0 : late), { kind: "tick" });
      }
    }
    const { extra } = this.#world;
    if (extra?.after === this.steps.length) for (const what of extra.do) {
      const more = typeof what === "function" ? what(this) : what;
      if (more !== undefined) await this.#step(more);
    }
  }

  /** What follows from an effect. Returns what is reported while it's still being carried out. */
  #react(effect: Effect): Report[] {
    const now: Report[] = [];
    for (const cue of this.#world.cues ?? []) {
      if (!cue.on(effect)) continue;
      const n = (this.#counts.get(cue) ?? 0) + 1;
      this.#counts.set(cue, n);
      if (cue.nth !== undefined && cue.nth !== n) continue;
      for (const what of cue.do) {
        if (cue.after !== undefined) this.#later(cue.after, what);
        else {
          const report = typeof what === "function" ? what(this) : what;
          if (report !== undefined) now.push(report);
        }
      }
    }
    if (now.some(({ kind }) => kind === "broke")) return now;
    switch (effect.kind) {
      case "record":
        this.#entries++;
        this.#store();
        break;
      case "ask":
        this.#calls.set(effect.call, this.#answer(effect));
        break;
      case "cancel":
        if (!this.#world.stubborn) for (const item of this.#calls.get(effect.call) ?? []) item.live = false;
        break;
      case "run": {
        const { delay, answer, threw, hangs } = this.#world.work(effect.tool, effect);
        if (!hangs) this.#runs.set(effect.run, this.#later(delay, threw === undefined ? { kind: "returned", run: effect.run, answer: answer ?? {} } : { kind: "threw", run: effect.run, reason: threw }));
        break;
      }
      case "abort": {
        const { aborted = "threw" } = this.#world;
        const item = this.#runs.get(effect.run);
        if (item === undefined || aborted === "late") break;
        item.live = false;
        if (aborted === "threw") this.#runs.set(effect.run, this.#later(0, { kind: "threw", run: effect.run, reason: "aborted" }));
        break;
      }
      case "read": {
        const value = this.#world.kinds?.[effect.fact]?.(effect.written, effect.language, effect.quote) ?? {};
        now.push(typeof value === "string" ? { kind: "broke", reason: value } : { kind: "value", ...value });
        break;
      }
      case "say":
        this.said.push({ id: effect.id, text: effect.text });
        now.push(...this.#play(effect.id, effect.text));
        break;
      case "hush":
        now.push(...this.#hush());
        break;
    }
    return now;
  }

  #store(): void {
    const { store } = this.#world;
    if (store === undefined || this.#storing) return;
    this.#storing = true;
    let count = this.#entries;
    this.#later(0, () => { // Everything from the same moment is stored together.
      count = this.#entries;
      this.#later(store.delay(), () => {
        if (store.lostAt !== undefined && count >= store.lostAt) return { kind: "unstored" };
        this.#storing = false;
        this.#stored = count;
        if (this.#entries > count) this.#store();
        return { kind: "stored", count };
      });
      return undefined;
    });
  }

  #answer({ call, role, ...request }: Effect & { kind: "ask" }): { live: boolean }[] {
    if (role !== "reply") {
      const { delay, text, end } = role === "read" ? this.#world.read(request) : this.#world.watch(request);
      if (end === "hang") return [];
      if (text === null || end === "decline") return [this.#later(delay, { kind: "lost", call, reason: "the model failed", declined: end === "decline" })];
      return [this.#later(delay, { kind: "piece", call, text }), this.#later(delay, { kind: "done", call })];
    }
    const { text, first, step, size, end } = this.#world.reply(request, this);
    const items: { live: boolean }[] = [];
    let at = first;
    const all = [...text]; // Nothing is cut in the middle of a character.
    for (let from = 0; from < all.length; from += size, at += step) items.push(this.#later(at, { kind: "piece", call, text: all.slice(from, from + size).join("") }));
    if (all.length > 0) at -= step;
    if (end === "ok") items.push(this.#later(at, { kind: "done", call }));
    if (end === "fail" || end === "decline") items.push(this.#later(at, { kind: "lost", call, reason: end === "fail" ? "the model failed" : "the model declined to answer", declined: end === "decline" }));
    return items;
  }

  #play(id: number, text: string): Report[] {
    const { output } = this.#world;
    if (output.kind === "deaf") return [];
    if (output.kind === "page") {
      if (output.delay === 0) return [{ kind: "heard", id }];
      this.#later(output.delay, { kind: "heard", id });
      return [];
    }
    this.#line.push({ id, text });
    if (this.#line.length === 1) this.#next(output.speed);
    return [];
  }

  #next(speed: number): void {
    const piece = this.#line[0];
    if (piece === undefined) return;
    piece.began = this.now;
    piece.over = this.#later([...piece.text].length * speed, () => {
      this.#line.shift();
      this.#heard.set(piece.id, (this.#heard.get(piece.id) ?? "") + piece.text);
      const more = this.#line.some(({ id }) => id === piece.id);
      this.#next(speed);
      return more ? undefined : { kind: "heard", id: piece.id };
    });
  }

  #hush(): Report[] {
    const { output } = this.#world;
    if (output.kind !== "line") return [];
    const [playing] = this.#line;
    const cuts: Report[] = [...new Set(this.#line.map(({ id }) => id))].map((id) => {
      const before = this.#heard.get(id) ?? "";
      const part = id === playing!.id ? [...playing!.text].slice(0, Math.floor((this.now - playing!.began!) / output.speed)).join("") : "";
      return { kind: "cut", id, text: before + part };
    });
    if (playing?.over) playing.over.live = false;
    this.#line = [];
    if (output.lag === 0) return cuts;
    for (const cut of cuts) this.#later(output.lag, cut);
    return [];
  }
}

/** Holds one conversation. If it can't even begin, there's one step that says why. */
export async function hold(name: string, made: Made, setup: Setup, world: World, first: readonly Report[] = [{ kind: "begin" }]): Promise<Held & { readonly running: Running }> {
  const [start] = first;
  const running = new Running(made, setup, world, start?.kind === "resume" ? start.log : undefined);
  await running.run(first);
  const { spec } = running.stand;
  return { name, setup, ...(spec !== undefined && { spec }), steps: running.steps, running };
}
