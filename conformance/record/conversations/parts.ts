/** `Voice`, `Journal` and `fallback` by themselves, each told one thing at a time like a conversation. */
import { settle } from "./stand.ts";
import type { Library } from "./stand.ts";
import { random } from "./random.ts";
import type { Dice } from "./random.ts";
import type { Json } from "./types.ts";

export type Said = { readonly kind: string; readonly [more: string]: Json };
export interface PartStep { readonly now: number; readonly in: Said; readonly out: Said[] }
export interface PartHeld { readonly name: string; readonly part: Part; readonly options: Said; readonly steps: PartStep[] }
export type Part = "voice" | "journal" | "fallback";

/** What is reported while an effect is carried out. The number is the place of the effect in the list. */
type During = (effect: Said) => Iterable<Said>;
const reason = (error: unknown): string => (error instanceof Error ? error.message : String(error));

abstract class Rig {
  now = 0;
  out: Said[] = [];
  readonly during: During;
  #timers: { readonly time: number; readonly call: () => void }[] = [];
  #wake: number | null = null;

  constructor(during: During) {
    this.during = during;
  }

  abstract take(report: Said): void;

  readonly at = (time: number, call: () => void): (() => void) => {
    const timer = { time, call };
    this.#timers.push(timer);
    return () => void (this.#timers = this.#timers.filter((t) => t !== timer));
  };

  tell(effect: Said): void {
    this.out.push(effect);
    for (const report of this.during(effect)) {
      this.out.push({ kind: "reported", report });
      this.take(report);
    }
  }

  async report(now: number, report: Said): Promise<Said[]> {
    this.now = now;
    this.out = [];
    if (report.kind === "tick") {
      const due = this.#timers.filter(({ time }) => time <= now).toSorted((a, b) => a.time - b.time);
      this.#timers = this.#timers.filter((t) => !due.includes(t));
      for (const { call } of due) call();
      this.#wake = null;
    } else this.take(report);
    await settle();
    const wake = this.#timers.reduce<number | null>((soonest, { time }) => (soonest === null || time < soonest ? time : soonest), null);
    if (wake !== this.#wake) this.out.push({ kind: "wake", time: this.#wake = wake });
    return this.out;
  }
}

/** A promise that a report settles. */
class Answers<T> {
  readonly #open = new Map<number, { done(x: T): void; fail(error: Error): void }>();
  #last = 0;

  wait(tell: (number: number) => void): Promise<T> {
    const number = ++this.#last;
    const answer = new Promise<T>((done, fail) => this.#open.set(number, { done, fail }));
    tell(number);
    return answer;
  }

  get open(): number[] {
    return [...this.#open.keys()];
  }

  done(number: number, x: T): void {
    this.#open.get(number)?.done(x);
    this.#open.delete(number);
  }

  fail(number: number, error: Error): void {
    this.#open.get(number)?.fail(error);
    this.#open.delete(number);
  }
}

class VoiceRig extends Rig {
  readonly parts = new Answers<string>();
  readonly #voice: any;

  constructor({ voice }: Library, _: Said, during: During) {
    super(during);
    this.#voice = new voice.Voice({
      speak: (text: string, signal: AbortSignal) => this.parts.wait((part) => {
        signal.addEventListener("abort", () => this.tell({ kind: "stop", part }));
        this.tell({ kind: "speak", part, text });
      }),
    }, { leave: () => this.tell({ kind: "leave" }), broken: (error: unknown) => this.tell({ kind: "broken", reason: reason(error) }) });
    this.#voice.attach({
      heard: (id: number) => this.tell({ kind: "heard", id }), cut: (id: number, text: string) => this.tell({ kind: "cut", id, text }),
      end: () => { this.tell({ kind: "end" }); return Promise.resolve(); },
    });
  }

  take(report: any): void {
    switch (report.kind) {
      case "say": return this.#voice.say(report.id, report.text);
      case "close": return this.#voice.close(report.id);
      case "hush": return this.#voice.hush();
      case "leave": return this.#voice.leave();
      case "spoken": return this.parts.done(report.part, report.text);
      case "failed": return this.parts.fail(report.part, new Error(report.reason));
    }
  }
}

class JournalRig extends Rig {
  readonly calls = new Answers<any>();
  readonly asked = new Map<number, Said>();
  readonly #journal: any;
  #waits = 0;

  constructor({ journal }: Library, { kind: _, ...options }: Said, during: During) {
    super(during);
    const ask = ({ kind, ...more }: Said): Promise<any> => this.calls.wait((call) => {
      const whole = JSON.parse(JSON.stringify({ kind, call, ...more }));
      this.asked.set(call, whole);
      this.tell(whole);
    });
    this.#journal = new journal.Journal({
      ...options, id: "x", clock: { now: () => this.now, at: this.at }, onError: (error: unknown) => this.tell({ kind: "error", reason: reason(error) }),
      store: { append: (_id: string, entries: Json, after: number) => ask({ kind: "append", after, entries }), load: () => ask({ kind: "load" }) },
    });
  }

  take(report: any): void {
    switch (report.kind) {
      case "keep": return report.entries.forEach((entry: Json) => this.#journal.keep(entry)); // They come at once if there are several.
      case "written": {
        const wait = ++this.#waits;
        return void this.#journal.written().then(
          () => this.tell({ kind: "stored", wait, count: this.#journal.stored }),
          (error: Error) => this.tell({ kind: "unstored", wait, reason: reason(error), elsewhere: error.constructor.name === "Elsewhere" }));
      }
      case "appended": return this.calls.done(report.call, report.ok);
      case "loaded": return this.calls.done(report.call, report.log === null ? undefined : { log: report.log });
      case "failed": return this.calls.fail(report.call, new Error(report.reason));
    }
  }
}

/** `fallback` uses the clock of the machine, so that one is replaced while it runs. */
class FallbackRig extends Rig {
  readonly #model: any;
  readonly #library: Library;
  readonly attempts = new Map<number, { live: boolean; put(x: any): void; end(): void; fail(error: Error): void }>();
  readonly #calls = new Map<number, AbortController>();

  constructor(library: Library, { models, after, rest, watches = true }: any, during: During) {
    super(during);
    this.#library = library;
    const begin = (model: number, role: string, signal: AbortSignal) => {
      const items: (() => unknown)[] = [];
      let more: () => void = () => {};
      const attempt = this.attempts.size + 1;
      const add = (item: () => unknown): void => { items.push(item); more(); };
      const over = new Error("over");
      const open = {
        live: true,
        put: (x: unknown) => { if (role !== "reply") open.live = false; add(() => x); },
        end: () => { open.live = false; add(() => { throw over; }); }, fail: (error: Error) => { open.live = false; add(() => { throw error; }); },
      };
      this.attempts.set(attempt, open);
      signal.addEventListener("abort", () => { if (open.live) this.tell({ kind: "cancel", attempt }); });
      this.tell({ kind: "ask", attempt, model, role });
      const next = async (): Promise<unknown> => {
        while (items.length === 0) await new Promise<void>((done) => (more = done));
        return items.shift()!();
      };
      return { next, over };
    };
    const one = (model: number) => ({
      async *reply(_: unknown, signal: AbortSignal) {
        const { next, over } = begin(model, "reply", signal);
        try {
          for (;;) yield await next();
        } catch (error) {
          if (error !== over) throw error;
        }
      },
      read: (_: unknown, signal: AbortSignal) => begin(model, "read", signal).next(),
      ...((watches === true || watches === "some" && model === 0) && { watch: (_: unknown, signal: AbortSignal) => begin(model, "watch", signal).next() }),
    });
    this.#model = library.fallback.fallback(Array.from({ length: models }, (_, i) => one(i)), {
      ...(after !== undefined && { after }), ...(rest !== undefined && { rest }), onError: (error: unknown, model: number) => this.tell({ kind: "error", model, reason: reason(error) }),
    });
  }

  override async report(now: number, report: Said): Promise<Said[]> {
    const { setTimeout, clearTimeout } = globalThis, { now: clock } = Date;
    Object.assign(globalThis, { setTimeout: (call: () => void, ms: number) => this.at(this.now + ms, call), clearTimeout: (cancel: () => void) => cancel() });
    Date.now = () => this.now;
    try {
      return await super.report(now, report);
    } finally {
      Object.assign(globalThis, { setTimeout, clearTimeout });
      Date.now = clock;
    }
  }

  take(report: any): void {
    const attempt = this.attempts.get(report.attempt);
    switch (report.kind) {
      case "call": {
        const stop = new AbortController();
        const { call, role } = report;
        this.#calls.set(call, stop);
        const model = this.#model;
        const hold = async (): Promise<void> => {
          try {
            if (role === "reply") for await (const piece of model.reply({}, stop.signal)) this.tell({ kind: "give", call, piece });
            else this.tell({ kind: "give", call, piece: await model[role]({}, stop.signal) });
            this.tell({ kind: "end", call });
          } catch (error) {
            this.tell({ kind: "lost", call, reason: stop.signal.aborted ? null : reason(error), declined: error instanceof this.#library.model.Declined });
          }
        };
        return void hold();
      }
      case "stop": return this.#calls.get(report.call)?.abort();
      case "piece": return attempt?.put(report.piece);
      case "done": return attempt?.end();
      case "failed": return attempt?.fail(report.declined ? new this.#library.model.Declined(report.reason) : new Error(report.reason));
    }
  }
}

const rigs = { voice: VoiceRig, journal: JournalRig, fallback: FallbackRig };

/** Tells a part what was recorded, and returns what it does now. */
export async function replayPart(library: Library, { part, options, steps }: PartHeld): Promise<PartStep[]> {
  if (steps[0]?.in.kind === "begin") return refusedPart(library, options);
  let expected: readonly Said[] = [];
  const rig: Rig = new rigs[part](library, options, function* () {
    for (;;) {
      const next = expected[rig.out.length];
      if (next?.kind !== "reported") return;
      yield next["report"] as unknown as Said;
    }
  });
  const again: PartStep[] = [];
  for (const { now, in: report, out } of steps) {
    expected = out;
    again.push({ now, in: report, out: await rig.report(now, report) });
  }
  return again;
}

class Timeline {
  now = 1_000_000;
  readonly steps: PartStep[] = [];
  #items: { readonly at: number; readonly order: number; readonly what: () => Said | undefined }[] = [];
  #order = 0;
  #tick: number | null = null;

  add(ms: number, what: Said | (() => Said | undefined)): void {
    this.#items.push({ at: this.now + ms, order: this.#order++, what: typeof what === "function" ? what : () => what });
  }

  async run(rig: Rig): Promise<PartStep[]> {
    while (this.steps.length < 400) {
      const next = this.#items.toSorted((a, b) => a.at - b.at || a.order - b.order)[0];
      const tick = this.#tick;
      if (next === undefined && tick === null) break;
      let report: Said | undefined;
      if (tick !== null && (next === undefined || tick < next.at)) {
        this.now = Math.max(this.now, tick);
        this.#tick = null;
        report = { kind: "tick" };
      } else {
        this.#items = this.#items.filter((i) => i !== next);
        this.now = next!.at;
        report = next!.what();
      }
      if (report === undefined) continue;
      const out = await rig.report(this.now, report);
      this.steps.push({ now: this.now, in: report, out });
      const wake = out.findLast(({ kind }) => kind === "wake");
      if (wake !== undefined) this.#tick = wake["time"] as number | null;
    }
    return this.steps;
  }
}

const lines = ["Hello there. ", "One, two, three. ", "Das kostet 20 €. ", "はい、そうです。", "Well...  yes. ", "Ok ", "A.\n\nB.", "👍🏽 Sure. ", ""];

function voice(library: Library, dice: Dice): Promise<PartStep[]> {
  const time = new Timeline();
  let id = 0;
  const say = (): Said => ({ kind: "say", id: dice.chance(0.5) || id === 0 ? ++id : id, text: dice.one(lines) });
  const speed = 5 + dice.below(60), clumsy = dice.chance(0.3);
  const rig: VoiceRig = new VoiceRig(library, { kind: "options" }, (effect) => {
    const part = effect["part"] as number, text = [...((effect["text"] as string | undefined) ?? "")];
    if (effect.kind === "speak") {
      const lost = dice.chance(0.04);
      const part_ = dice.chance(0.1) ? text.slice(0, dice.below(text.length + 1)).join("") : text.join("");
      // Speech providers return the words with other spaces, or nothing at the end.
      const heard = clumsy ? dice.one([part_.trim(), part_.replaceAll(/\s+/g, " "), ` ${part_}`, `${part_}!`, part_.toLowerCase(), part_]) : part_;
      const over: Said = lost ? { kind: "failed", part, reason: "no sound" } : { kind: "spoken", part, text: heard };
      if (dice.chance(0.05)) return [];
      time.add(dice.chance(0.05) ? 0 : text.length * speed, over);
    }
    if (effect.kind === "stop") {
      const heard = text.slice(0, dice.below(8)).join("");
      time.add(dice.below(3) * 20, dice.chance(0.15) ? { kind: "failed", part, reason: "stopped" } : { kind: "spoken", part, text: dice.one(["", heard, "One, ", "Hello", "は"]) });
    }
    if ((effect.kind === "heard" || effect.kind === "cut") && dice.chance(0.25)) return [dice.chance(0.8) ? say() : dice.one<Said>([{ kind: "leave" }, { kind: "hush" }, { kind: "close", id: id || 1 }])];
    return [];
  });
  let at = 0;
  for (let i = 0; i < 5 + dice.below(30); i++) {
    time.add(at, () => dice.chance(0.55) ? say() : dice.chance(0.6) ? { kind: "close", id: Math.max(1, id - dice.below(2)) } : dice.chance(0.75) ? { kind: "hush" } : { kind: "leave" });
    at += dice.chance(0.5) ? 0 : dice.below(1500);
  }
  return time.run(rig);
}

function journal(library: Library, dice: Dice, options: Said): Promise<PartStep[]> {
  const time = new Timeline();
  const before = (options["stored"] as number | undefined) ?? 0;
  const stored: Json[] = Array.from({ length: before }, (_, i) => ({ time: i, event: { kind: "tick" } }));
  const bad = dice.one([0, 0.3, 0.7, 1]), elsewhere = dice.chance(0.15), quick = dice.chance(0.3);
  /** Some databases return the keys of an object in another order. */
  const turned = (x: any): Json => typeof x !== "object" || x === null ? x : Array.isArray(x) ? x.map(turned) : Object.fromEntries(Object.entries(x).reverse().map(([k, v]) => [k, turned(v)]));
  const rig: JournalRig = new JournalRig(library, options, ({ kind, call, after, entries }) => {
    if (kind === "append") {
      const fails = dice.chance(bad), wrote = fails && dice.chance(0.4);
      time.add(quick ? 0 : dice.below(200), () => {
        if (elsewhere && dice.chance(0.2)) stored.push({ time: 5, event: { kind: "speaking" } });
        const fits = stored.length === after;
        if ((!fails || wrote) && fits) stored.push(...(entries as Json[]));
        return fails ? { kind: "failed", call: call!, reason: "no connection" } : { kind: "appended", call: call!, ok: fits };
      });
    }
    if (kind === "load") time.add(quick ? 0 : dice.below(100), () => dice.chance(bad * 0.4) ? { kind: "failed", call: call!, reason: "still no connection" }
      : { kind: "loaded", call: call!, log: stored.length === 0 && dice.chance(0.5) ? null : dice.chance(0.5) ? stored.map(turned) : [...stored] });
    return [];
  });
  let at = 0;
  for (let i = 0; i < 2 + dice.below(12); i++) {
    const entries = Array.from({ length: 1 + (dice.chance(0.3) ? dice.below(4) : 0) }, () => dice.one<Json>([{ time: i, event: { kind: "said", text: `n° ${i}` } }, { time: i, event: { kind: "noted", notes: { want: ["b", "a"], facts: [{ fact: "x", quote: "" }] } } }, { key: "k", time: i, event: { kind: "tick" } }]));
    time.add(at, dice.chance(0.7) ? { kind: "keep", entries } : { kind: "written" });
    if (dice.chance(0.5)) time.add(at, { kind: "written" });
    at += dice.chance(0.4) ? 0 : dice.below(1500);
  }
  return time.run(rig);
}

function models(library: Library, dice: Dice, options: Said): Promise<PartStep[]> {
  const time = new Timeline();
  const bad = dice.one([0.1, 0.4, 0.9]);
  let calls = 0;
  const roles = options["watches"] === false ? ["reply", "read"] : ["reply", "reply", "read", "watch"];
  const call = (): Said => ({ kind: "call", call: ++calls, role: dice.one(roles) });
  const rig: FallbackRig = new FallbackRig(library, options, ({ kind, attempt, role }) => {
    // Another call when the model has rested for just long enough, or is about to have.
    if (kind === "error" && calls < 12 && dice.chance(0.5)) time.add(((options["rest"] as number | undefined) ?? 30_000) + dice.below(3) - 1, call);
    if (kind === "end" && calls < 12 && dice.chance(0.3)) time.add(dice.below(300), call);
    if (kind !== "ask") return [];
    const slow = dice.chance(0.3) ? 1500 + dice.below(5000) : dice.below(1200);
    const failed: Said = { kind: "failed", attempt: attempt!, reason: `attempt ${attempt} failed`, declined: dice.chance(0.2) };
    if (dice.chance(0.05)) return [];
    if (role !== "reply") {
      time.add(slow, dice.chance(bad) ? failed : { kind: "piece", attempt: attempt!, piece: `answer ${attempt}` });
      return [];
    }
    const pieces = dice.below(4);
    for (let i = 0; i < pieces; i++) time.add(slow + i * 90, { kind: "piece", attempt: attempt!, piece: `${attempt}-${i}` });
    time.add(slow + pieces * 90, dice.chance(bad) ? failed : { kind: "done", attempt: attempt! });
    return [];
  });
  let at = 0;
  for (let i = 1; i <= 1 + dice.below(4); i++) {
    time.add(at, call);
    if (dice.chance(0.2)) time.add(at + dice.below(4000), () => ({ kind: "stop", call: calls }));
    at += dice.chance(0.2) ? 40_000 : dice.below(6000);
  }
  return time.run(rig);
}

/** These models can't be combined, which shows as soon as they are. */
async function refusedPart(library: Library, options: Said): Promise<PartStep[]> {
  let why = "";
  try {
    new FallbackRig(library, options, () => []);
  } catch (error) {
    why = reason(error);
  }
  return [{ now: 0, in: { kind: "begin" }, out: [{ kind: "refused", reason: why }] }];
}

/** Records one part by itself, for example `voice/12`. */
export async function recordPart(library: Library, part: Part, seed: number): Promise<PartHeld> {
  const dice = random(seed * 104_729 + 11);
  let options: Said = { kind: "options" };
  if (part === "journal") options = { ...options, ...(dice.chance(0.4) && { stored: 1 + dice.below(5) }), ...(dice.chance(0.4) && { patience: dice.one([0, 50, 150, 20_000]) }) };
  if (part === "fallback") options = { ...options, models: 1 + dice.below(3), ...(dice.chance(0.3) && { after: 400 }), ...(dice.chance(0.3) && { rest: 5000 }), ...(dice.chance(0.1) && { watches: false }), ...(seed % 100 === 98 && { models: 2, watches: "some" }), ...(seed % 100 === 99 && { models: 0 }) };
  if (options["watches"] === "some" || options["models"] === 0) {
    const [step] = await refusedPart(library, options);
    return { name: `${part}/${seed}`, part, options, steps: [step!] };
  }
  const steps = await (part === "voice" ? voice(library, dice) : part === "journal" ? journal(library, dice, options) : models(library, dice, options));
  return { name: `${part}/${seed}`, part, options, steps };
}
