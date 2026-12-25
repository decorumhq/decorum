import type { Item, World } from "./world.ts";

/*
 * Stands between the phone code and the conversation. What the phone code calls is recorded as `talk.…`, and what the
 * conversation does as `talked.…`. For the checker, the conversation can also come from a recording. Then only the phone code
 * runs, and this shows whether a recording has everything that the phone code has to know about the conversation.
 */

let real: any;
let core: any;

export function use(conversation: any, engine: any): void {
  real = conversation;
  core = engine;
}

export const replay = (...args: any[]): any => real.replay(...args);

/** The settings that a conversation is made with. The values for `given` facts are recorded when it begins, because `tell` can
 * still change them until then. */
const settingsOf = ({ id, opening, language, without, today, timeZone }: any) => ({ id, opening, language, without, today, timeZone });

export class Conversation {
  readonly #world: World;
  readonly #number: string;
  readonly #talk: any;
  readonly #given: any;

  constructor(agent: any, options: any, log: readonly any[] = []) {
    this.#world = options.clock.world;
    this.#number = this.#world.next("talk");
    this.#given = options.given;
    const kind = log.length === 0 ? "talk.start" : "talk.resume";
    this.#talk = this.#noted({ kind, talk: this.#number, ...settingsOf(options), entries: log.length, spec: null }, (item) => {
      const inner = this.#made(this.#listened(agent), this.#watched(options), log);
      (item as any).spec = this.#world.nameOf(inner.spec);
      return inner;
    });
  }

  static resume(agent: any, log: readonly any[], options: any): Conversation {
    return new Conversation(agent, options, log);
  }

  #made(agent: any, options: any, log: readonly any[]): any {
    const { alone } = this.#world;
    if (alone !== undefined) return new Puppet(this.#number, agent, options, log, alone);
    return log.length === 0 ? new real.Conversation(agent, options) : real.Conversation.resume(agent, log, options);
  }

  get spec() { return this.#talk.spec; }
  get log() { return this.#talk.log; }
  get state() { return this.#talk.state; }
  get ended() { return this.#talk.ended; }
  get asking() { return this.#talk.asking; }
  get language() { return this.#talk.language; }

  /* What the phone code calls. */

  begin(): void { this.#called("begin", { given: this.#given }, () => this.#talk.begin()); }
  speaking(): void { this.#called("speaking", {}, () => this.#talk.speaking()); }
  interrupted(): void { this.#called("interrupted", {}, () => this.#talk.interrupted()); }
  said(text: string, seen?: number): void { this.#called("said", { text, seen }, () => this.#talk.said(text, seen)); }
  press(yes: boolean, id: number | null): void { this.#called("press", { yes, id }, () => this.#talk.press(yes, id)); }
  heard(id: number): void { this.#called("heard", { id }, () => this.#talk.heard(id)); }
  cut(id: number, text: string): void { this.#called("cut", { id, text }, () => this.#talk.cut(id, text)); }
  tell(fact: string, value: unknown): void { this.#called("tell", { fact, value }, () => this.#talk.tell(fact, value)); }
  finish(text: string): void { this.#called("finish", { text }, () => this.#talk.finish(text)); }
  end({ atOnce = false } = {}): void { this.#called("end", { atOnce }, () => void this.#talk.end({ atOnce })); }
  quiet(): Promise<void> {
    return this.#called("quiet", {}, () => this.#until(this.#talk.quiet(), () => ({ kind: "talked.quiet" }), () => ({ kind: "talked.quiet" })));
  }

  #called<T>(name: string, fields: object, work: () => T): T {
    return this.#noted({ kind: `talk.${name}`, talk: this.#number, ...fields }, work);
  }

  /** Records what the phone code calls, also when it fails. */
  #noted<T>(item: Item, work: (kept: Item) => T): T {
    return this.#world.within(item, (kept) => {
      try {
        return work(kept);
      } catch (error) {
        (kept as any).threw = (error as Error).message;
        throw error;
      }
    });
  }

  /* What the conversation does. */

  #watched(options: any): any {
    const { clock: { world }, output, ready, onStep, onError } = options;
    const pass = (name: string, ...fields: string[]) => (...args: unknown[]) =>
      this.#happened(name, Object.fromEntries(fields.map((field, i) => [field, args[i]])), () => output[name](...args));
    return {
      ...options,
      clock: world.clock("wait", (item: Item) => world.talked({ ...item, talk: this.#number }, () => {})),
      output: {
        pace: output.pace, say: pass("say", "id", "text"), close: pass("close", "id"),
        hush: pass("hush"), leave: pass("leave"), handoff: pass("handoff", "reason"),
      },
      onStep: (entry: unknown, state: unknown) => this.#happened("step", { entry }, () => onStep(entry, state)),
      onError: (error: Error, where: string) => this.#happened("error", { where, message: error.message }, () => onError(error, where)),
      ready: () => {
        const id = world.next("ready");
        return this.#until(this.#happened("ready", { ready: id }, () => ready()), () => ({ kind: "talk.stored", ready: id }), () => ({ kind: "talk.unstored", ready: id }));
      },
    };
  }

  /** The agent, with a note about each act that the phone code runs and how it ended. */
  #listened(agent: any): any {
    const makers = new Map([...agent.makers].map(([name, maker]) => {
      const { made } = maker;
      if (made.how !== "run" || !made.act) return [name, maker];
      const run = (values: unknown, { signal, ...call }: any) => this.#until(this.#happened("run", { name, values, ...call }, () => made.work.do(values, { signal, ...call })),
        (value) => ({ kind: "talk.ran", key: call.key, value }),
        ({ reason, more, message }) => ({ kind: "talk.ran", key: call.key, ...(reason === undefined ? { error: message } : { no: { reason, ...more } }) }));
      return [name, { ...maker, made: { ...made, work: { ...made.work, do: run } } }];
    }));
    return { ...agent, makers };
  }

  #happened<T>(name: string, fields: object, work: () => T): T {
    return this.#world.talked({ kind: `talked.${name}`, talk: this.#number, ...fields }, work);
  }

  /** Notes how a promise ends. It returns the same promise, so that everything keeps its order. */
  #until<T>(promise: Promise<T>, done: (value: T) => Item, failed: (error: any) => Item): Promise<T> {
    const note = ({ kind, ...more }: Item) => void this.#world.put({ kind, talk: this.#number, ...more });
    promise.then((value) => note(done(value)), (error) => note(failed(error)));
    return promise;
  }
}

/** What the conversations of a recording did. */
export interface Recorded {
  spec(name: string): any;
  /** Finds a call that the recording has, and returns what the conversation did then. Each one can be used once. */
  take(call: Item): Item;
  readonly puppets: Map<string, Puppet>;
}

/** A conversation that only repeats what a recording says. Its state comes from the log, because every language has the engine. */
export class Puppet {
  readonly spec: any;
  readonly log: any[];
  state: any;
  readonly #number: string;
  readonly #agent: any;
  readonly #options: any;
  readonly #recorded: Recorded;
  readonly #waiting: (() => void)[] = [];

  constructor(number: string, agent: any, options: any, log: readonly any[], recorded: Recorded) {
    this.#number = number;
    this.#agent = agent;
    this.#options = options;
    this.#recorded = recorded;
    this.log = [...log];
    const { spec, then } = this.#take({ kind: log.length === 0 ? "talk.start" : "talk.resume", talk: number, ...settingsOf(options), entries: log.length });
    this.spec = recorded.spec(spec);
    this.state = real.replay(this.spec, log);
    recorded.puppets.set(number, this);
    this.play(then);
  }

  play(items: readonly Item[] = []): void {
    const { output, onStep, onError, ready } = this.#options;
    for (const { kind, ...item } of items) {
      switch (kind) {
        case "talked.step":
          this.log.push(item["entry"]);
          this.state = core.step(this.spec, item["entry"].time, item["entry"].event, this.state);
          onStep(item["entry"], this.state);
          break;
        case "talked.say": output.say(item["id"], item["text"]); break;
        case "talked.close": output.close(item["id"]); break;
        case "talked.hush": output.hush(); break;
        case "talked.leave": output.leave(); break;
        case "talked.handoff": output.handoff(item["reason"]); break;
        case "talked.error": onError(new Error(item["message"]), item["where"]); break;
        case "talked.ready": ready().catch(() => {}); break;
        case "talked.run": {
          const { name, values, then: _, talk: __, ...call } = item;
          this.#agent.makers.get(name).made.work.do(values, call).catch(() => {});
          break;
        }
      }
    }
  }

  #answer(kind: string, fields: object = {}): void {
    this.play(this.#take({ kind: `talk.${kind}`, talk: this.#number, ...fields }).then);
  }

  #take(call: Item): Item {
    const { threw, ...item } = this.#recorded.take(call);
    if (threw === undefined) return item as Item;
    this.play(item["then"]);
    throw new Error(threw);
  }

  get ended(): boolean { return this.state.over || this.state.gone !== null; }

  get asking(): number | null {
    const { question, talk } = this.state;
    if (question !== null) return question.turn;
    const line = talk.findLast((t: any) => t.hearing === "saying" && t.line !== null);
    return line !== undefined && core.agentIsConfirm(this.spec, line.line) ? line.id : null;
  }

  get language(): string | undefined {
    const known = this.#agent.options.languages === undefined ? null : core.look(this.state.known, "language");
    return known === null ? undefined : JSON.parse(known.value.data);
  }

  begin(): void { this.#answer("begin", { given: this.#options.given }); }
  speaking(): void { this.#answer("speaking"); }
  interrupted(): void { this.#answer("interrupted"); }
  said(text: string, seen?: number): void { this.#answer("said", { text, seen }); }
  press(yes: boolean, id: number | null): void { this.#answer("press", { yes, id }); }
  heard(id: number): void { this.#answer("heard", { id }); }
  cut(id: number, text: string): void { this.#answer("cut", { id, text }); }
  tell(fact: string, value: unknown): void { this.#answer("tell", { fact, value }); }
  finish(text: string): void { this.#answer("finish", { text }); }
  end({ atOnce }: { readonly atOnce: boolean }): void { this.#answer("end", { atOnce }); }
  quiet(): Promise<void> {
    this.#answer("quiet");
    return new Promise((done) => this.#waiting.push(done));
  }

  /** Nothing is running any more. */
  rest(): void {
    this.#waiting.shift()!();
  }
}
