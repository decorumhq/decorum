import * as core from "./core/index.ts";
import { type Agent, chatPace, type Consent, decode, isChoices, isNo, isWorded, outcomeOf, refusal, textsIn, valueOf, valuesOf, Worded } from "./define.ts";
import { date, dayOf, midnight } from "./kinds.ts";
import { among, languageName } from "./languages.ts";
import { Declined, type Model, type Sighting } from "./model.ts";
import { isList, returned } from "./remote.ts";
import { oneLine, plain, Sentences } from "./text.ts";

/**
 * Plays or shows what the agent says. The output has to report back to the conversation: `heard(id)` whenever
 * everything it got for an utterance so far has been played or shown, and `cut(id, text)` if it was stopped before
 * that. Without these reports, an act that needs a yes never runs, and neither does anything that needs a line to be
 * heard first. After a `cut`, no more text comes for that utterance.
 */
export interface Output {
  /** More text for utterance `id`. Play or show it after everything that came before. */
  say(id: number, text: string): void;
  /** Utterance `id` is complete. */
  close?(id: number): void;
  /** Stop talking now. */
  hush(): void;
  /** A person has to take over. Required if the agent has `human: true`. */
  handoff?(reason: string): void;
  /** The conversation is over. Hang up once everything has been played. */
  leave?(): void;
  /** The pace that suits this output, such as `voicePace`. The agent's own `pace` overrides it. */
  readonly pace?: Partial<core.Pace>;
}

/** Tells the time and sets timers. Tests can use their own instead of `systemClock`. */
export interface Clock {
  now(): number;
  /** Calls `call` at `time`, and returns a function that cancels it. */
  at(time: number, call: () => void): () => void;
}

/** The longest delay that `setTimeout` supports, in milliseconds. With a longer one, it would fire immediately. */
const longest = 2 ** 31 - 1;

/** The clock of this machine. It never goes backwards, even if the system time is changed. */
export const systemClock: Clock = {
  now: () => performance.timeOrigin + performance.now(),
  at(time, call) {
    // It's fine if the timer fires too early, because the core then sets another one.
    const timer = setTimeout(call, Math.min(Math.max(0, time - this.now()), longest));
    return () => clearTimeout(timer);
  },
};

/** One entry of a conversation's log. */
export interface Entry {
  /** When it happened, in milliseconds since 1970. */
  readonly time: number;
  readonly event: core.Event;
  /** The key that the sender gave this message. Look for it in the log if a message may be delivered twice. */
  readonly key?: string;
}

export interface ConversationOptions {
  readonly model: Model;
  /** Decides whether a reply is a yes. Defaults to `model`, but it can be a smaller one. */
  readonly reader?: Pick<Model, "read" | "watch">;
  /** Checks what the user says for `watch` facts. Defaults to `reader`. */
  readonly watcher?: Pick<Model, "watch">;
  readonly output: Output;
  /** Values for `given` facts. Names that the agent doesn't have are ignored, here and in `without`, because the code that
   * sets them may be written for another version of the agent. `onError` is called for each one, and `ignored` lists them. */
  readonly given?: Readonly<Record<string, unknown>>;
  /** Replaces the agent's opening in this conversation. Write it in the language that the conversation starts in. */
  readonly opening?: string;
  /** The language to start in, such as `es` or `es-MX`. If the agent doesn't speak it, the conversation starts in the
   * agent's first language. */
  readonly language?: string;
  /** What this agent can do but shouldn't offer in this conversation, by name. */
  readonly without?: readonly string[];
  readonly id?: string;
  readonly clock?: Clock;
  /** A fixed date for the agent, such as `2026-12-22`, or with a time, `2026-12-22T18:00`. Without it, the agent goes by
   * the clock. */
  readonly today?: string;
  /** The user's time zone, such as `America/New_York`. Defaults to that of the machine your program runs on. */
  readonly timeZone?: string;
  /** Has to resolve when every entry that `onStep` has been called with so far is stored. Until then, the agent says nothing,
   * asks nothing and starts no act. That way, the log always contains everything the user has seen, and another server can
   * continue from it. If it rejects, nothing more goes out, because another server may already have continued. */
  readonly ready?: () => Promise<void>;
  /** Called after every step, before any of its effects are carried out. Use it for logs and live views. */
  readonly onStep?: (entry: Entry, state: core.State) => void;
  /** Called with errors from the model, the output and your code. The conversation continues. Without this, errors go to
   * the console. */
  readonly onError?: (error: unknown, where: string) => void;
}

const start: core.State = core.makeState({});

/** The pause before a failed check is repeated. It doubles each time, up to the longest one. */
const firstPause = 1000, longestPause = 10_000;

/** A check for `watch` facts, by the id of its effect. */
type Look = Pick<core.Effect & { kind: "watch" }, "id" | "exchange">;

interface Utterance {
  /** How many pieces of its text are waiting for the log to be stored. */
  waiting: number;
  /** The text that the output has accepted so far. */
  given: string;
  /** The part of `given` that the user is known to have heard. */
  heard: string;
  /** The output threw an error, so it doesn't get the rest. */
  torn: boolean;
  /** It was interrupted, so no more text follows. */
  cut: boolean;
  closed: boolean;
}

/**
 * A single conversation with one user. The core makes all the decisions, and this class carries them out: it calls the
 * model, runs your code, sets timers and passes text to the output.
 */
export class Conversation {
  readonly id: string;
  /** The agent in the form that the core uses, with the options of this conversation and the pace of its output applied. */
  readonly spec: core.Agent;
  /** Every event so far, in order. `replay` computes the same state from it. */
  readonly log: Entry[] = [];

  readonly #agent: Agent;
  readonly #options: ConversationOptions;
  readonly #clock: Clock;
  /** The facts whose values are used in a line that the agent says. */
  readonly #aloud: ReadonlySet<string>;
  readonly #thoughts = new Map<number, AbortController>();
  readonly #closing = new AbortController();
  /** Checks for `watch` facts that have failed and are repeated until they work. */
  #unchecked: Look[] = [];
  /** Ends the pause before the next repetition. It's undefined if there's nothing to repeat. */
  #hurry: AbortController | undefined;
  /** Utterances that may still get more text, and those that the output hasn't fully reported yet. */
  readonly #utterances = new Map<number, Utterance>();
  readonly #queue: { readonly event: core.Event; readonly key?: string }[] = [];
  /** Callbacks of `quiet()`, called when everything has been played or nothing more can be. */
  #listeners: (() => void)[] = [];
  /** Callbacks of `end()`, called when nothing is running anymore. */
  #patient: (() => void)[] = [];
  /** Acts that weren't started because the log couldn't be stored. `end()` doesn't wait for them. */
  readonly #dropped = new Set<number>();
  #state = start;
  #time = 0;
  /** When the engine was last told the date. */
  #dated = -Infinity;
  #busy = false;
  /** Settles when everything that waited for the log has gone out. Resolves to `false` if the log couldn't be stored, and
   * then nothing else goes out either. */
  #gate: Promise<boolean> = Promise.resolve(true);
  #cancelAlarm: (() => void) | undefined;
  /** A button or key that was pressed while the question was still being read out. */
  #early: { readonly yes: boolean; readonly id: number } | undefined;
  /** The text passed to `finish`, until it's said. */
  #last: string | undefined;
  readonly #languages: readonly string[];
  /** What was ignored of `given`, `without` and `language`, because this agent doesn't have it or can't use it. */
  readonly ignored: readonly string[];
  /** The next free id when the language was last set. A `watch` call with a lower id is older and can't change it back. */
  #spoken = 0;
  /** The replies that were checked for a yes, by the id of the call. */
  readonly #exchanges = new Map<number, core.Exchange>();
  /** How the user said yes to each question, by the name of its fact. */
  readonly #yeses = new Map<string, Consent>();

  constructor(agent: Agent, options: ConversationOptions) {
    this.id = options.id ?? crypto.randomUUID();
    this.#agent = agent;
    this.#options = options;
    this.#clock = options.clock ?? systemClock;
    this.#aloud = new Set(agent.spec.facts.flatMap(({ how }) => linesOf(how)).flatMap((p) => (p.kind === "value" ? p.facts : [])));
    this.#languages = agent.options.languages ?? [];
    const { given = {}, without = [], language } = options;
    this.ignored = [
      ...Object.keys(given).filter((name) => this.#wrongWith(name, given[name]) !== undefined),
      ...without.filter((name) => !agent.spec.can.includes(name)),
      ...(language !== undefined && among(this.#languages, language) === undefined ? [language] : []),
    ];
    const spec = lessen(agent.spec, without);
    if (options.today !== undefined) dayIn(options.today); // Throws if it isn't a valid date.
    const { opening } = options;
    this.spec = {
      ...spec, pace: { ...chatPace, ...options.output.pace, ...agent.options.pace },
      // It's used as it is, whatever language the conversation starts in.
      ...(opening !== undefined && { opening, tongues: spec.tongues.map((t) => ({ ...t, opening })) }),
    };
    const problems = core.agentAllProblems(this.spec);
    if (problems.length > 0) throw new Error(`decorum: this output can't be used:\n- ${problems.join("\n- ")}`);
    if (agent.spec.human && !options.output.handoff) {
      throw new Error("decorum: this agent can hand over to a person, so the output needs a `handoff`");
    }
  }

  get state(): core.State {
    return this.#state;
  }

  /** Everything that's known now, and where it came from. */
  get known(): readonly core.Known[] {
    const { known } = this.#state;
    return known.filter((k) => core.look(known, k.fact) !== null);
  }

  /** Whether the user has left or the agent has said goodbye. The engine may still be working on what the user said last,
   * until `state.over` is set. */
  get ended(): boolean {
    return this.#state.over || this.#state.gone !== null;
  }

  /** The language that the user speaks now, if the agent has `languages`. */
  get language(): string | undefined {
    const known = this.#languages.length > 0 ? core.look(this.#state.known, "language") : null;
    return known === null ? undefined : (decode(known.value.data) as string);
  }

  /** Changes the language, for example because the user chose it in a menu. If the user switches while talking, the model
   * notes that by itself. Throws if the agent doesn't speak the language. */
  speak(language: string): void {
    const found = among(this.#languages, language);
    if (found === undefined) throw new Error(`decorum: this agent doesn't speak ${language}`);
    this.#spoken = this.#state.nextId;
    if (found !== this.language) this.tell("language", new Worded(found, languageName(found)));
  }

  /** Tells the engine the date and time. It's repeated at most every 10 minutes, so that they stay correct in a conversation
   * that continues the next day. A fixed `today` is only told once. */
  #date(): void {
    const { today, timeZone } = this.#options;
    const now = this.#clock.now();
    const told = core.look(this.#state.known, "today") !== null;
    if (told && (today !== undefined || now < this.#dated + 10 * 60_000)) return;
    this.#dated = now;
    const { day, textIn } = today === undefined ? dayAt(new Date(now), timeZone) : dayIn(today);
    // Models are bad at counting days.
    const dates = this.spec.facts.some((f) => f.about.endsWith(date.hint));
    const coming = Array.from({ length: 14 }, (_, i) => dayOf(new Date(day.getTime() + i * 86_400_000))).join(", ");
    const note = dates ? `today and the days after it, for your notes: ${coming}. Aloud, say them as people do.` : "";
    this.#take({ kind: "told", fact: "today", value: { ...valueOf(textIn()), ...textsIn(this.#languages, textIn), note } });
  }

  /** Starts the conversation. The agent says its opening right away. */
  begin(): void {
    this.#date();
    const [main] = this.#languages;
    if (main !== undefined) this.speak(among(this.#languages, this.#options.language) ?? main);
    const { given = {}, without = [] } = this.#options;
    for (const [name, value] of Object.entries(given)) {
      const wrong = this.#wrongWith(name, value);
      if (wrong === undefined) this.tell(name, value);
      else this.#fail(new Error(`${wrong}, so it was ignored`), "starting the conversation");
    }
    for (const name of without.filter((name) => !this.#agent.spec.can.includes(name))) {
      this.#fail(new Error(`without contains ${name}, which this agent can't do anyway, so it was ignored`), "starting the conversation");
    }
    this.#take({ kind: "begin" });
  }

  /**
   * Continues a conversation from its log, for example on another server because the first one went down. Lookups that
   * were running are started again, and so are checks for `watch` facts that weren't finished. An act that was running is
   * only started again if it has `again: true`, and it gets the same key as before. For any other act, there's no way to
   * tell whether it was done, and the agent says so. The options have to be the same as before.
   *
   * Every entry has to be stored before anything that follows from it leaves your server (see `ready`). If the last ones
   * are missing, their ids are given out again, and a button for an old question could answer a new one.
   */
  static resume(agent: Agent, log: readonly Entry[], options: ConversationOptions): Conversation {
    const talk = new Conversation(agent, options);
    talk.#resume(log);
    return talk;
  }

  #resume(log: readonly Entry[]): void {
    const watched = new Map<number, core.Effect & { kind: "watch" }>();
    for (const entry of log) {
      const before = this.#state;
      this.#state = core.step(this.spec, entry.time, entry.event, before);
      this.#witness(before, entry);
      this.#time = entry.time;
      this.log.push(entry);
      this.#follow(entry.event);
      for (const effect of this.#state.out) {
        if (effect.kind === "say") this.#utterance(effect.id).given += effect.text;
        else if (effect.kind === "close" || effect.kind === "forget") this.#shut(effect.id);
        else if (effect.kind === "watch") watched.set(effect.id, effect);
      }
      if (entry.event.kind === "cut") this.#utterances.delete(entry.event.id);
    }
    const { runs, lookouts, over, gone } = this.#state;
    if (over) this.#closing.abort();
    this.#take({ kind: "resumed" });
    // Restart what can be restarted before reporting what was lost, because that can start something else.
    for (const { id } of lookouts.filter((w) => w.found === null)) {
      const effect = watched.get(id);
      if (effect !== undefined && !over) void this.#watch(effect);
    }
    const lost: number[] = [];
    let away = false;
    for (const { id, fact, inputs } of runs) {
      const { made } = this.#agent.makers.get(fact)!;
      if (made.how !== "run" || (made.act ? made.work.again !== true || (made.away && gone !== null) : over)) {
        lost.push(id);
        continue;
      }
      away ||= made.away;
      void this.#run({ kind: "run", id, fact, inputs });
    }
    for (const run of lost) this.#take({ kind: "ran", run, outcome: { kind: "broke", reason: "it was interrupted" } });
    if (!away) this.#fallSilent();
    this.#take({ kind: "tick" });
  }

  /** The connection dropped. Of what was still on its way to the user, only the part that the output has reported counts as
   * heard. The engine repeats what matters. */
  interrupted(): void {
    for (const [id, { heard }] of [...this.#utterances]) this.cut(id, heard);
    this.#wake();
  }

  /** The user has started to talk. */
  speaking(): void {
    this.#early = undefined; // What the user says now counts instead of the key they pressed before.
    this.#take({ kind: "speaking" });
  }

  /** The user has probably finished, and this is what they said. The engine prepares a reply, but holds it back until `said`. */
  maybe(text: string): void {
    this.#early = undefined;
    this.#take({ kind: "maybe", text, plain: plain(text) });
  }

  /** The user has finished saying this. `seen` is the id of the last utterance they had seen when they began to write. `key`
   * is your own name for this message, and it's kept in the log. */
  said(text: string, seen?: number, key?: string): void {
    this.#early = undefined;
    this.#date();
    this.#take({ kind: "said", text, plain: plain(text), seen: seen ?? null }, key);
  }

  /** The id of the question that a button or a key would answer now, or `null`. The question may still be on its way to the
   * user. */
  get asking(): number | null {
    const { question, talk } = this.#state;
    if (question !== null) return question.turn;
    const line = talk.findLast((t) => t.hearing === "saying" && t.line !== null);
    return line !== undefined && core.agentIsConfirm(this.spec, line.line!) ? line.id : null;
  }

  /** The user pressed a button or a key. For a button, pass the `id` of its question. Leave it out for a key on a phone,
   * which answers whatever is being asked. If the question is still being read out, the agent stops, and the answer counts
   * if the user had heard all the values in it. Otherwise the question is asked again. */
  press(yes: boolean, id: number | null = this.asking): void {
    if (id === null) return;
    if (!this.#state.talk.some((t) => t.id === id && t.hearing === "saying")) {
      return this.#take({ kind: "pressed", yes, turn: id });
    }
    this.#early = { yes, id };
    this.#take({ kind: "speaking" });
  }

  /** Handles an early press once it's known how much of the question the user had heard. */
  #settle(event: core.Event): void {
    if (this.#early === undefined || (event.kind !== "heard" && event.kind !== "cut")) return;
    const { yes, id } = this.#early;
    if (event.id !== id) return;
    this.#early = undefined;
    if (this.#state.question?.turn === id) this.press(yes, id);
    else this.said("");
  }

  /** Everything the output got for utterance `id` so far has been played or shown, and so has everything before it. */
  heard(id: number): void {
    const { talk } = this.#state;
    const at = talk.findIndex((t) => t.id === id);
    for (const t of talk.slice(0, Math.max(at, 0))) if (t.hearing === "saying") this.#take({ kind: "heard", id: t.id });
    this.#take({ kind: "heard", id });
  }

  /** Utterance `id` was interrupted, and `text` is the part that was heard. */
  cut(id: number, text: string): void {
    this.#take({ kind: "cut", id, text });
  }

  /** Sets a `given` fact. `undefined` takes it back. */
  tell(name: string, value: unknown): void {
    const wrong = this.#wrongWith(name, value);
    if (wrong !== undefined) throw new Error(`decorum: ${wrong}`);
    const known = isList(value) && this.#pickFrom(name) !== undefined ? returned(name, value) : value;
    this.#take({ kind: "told", fact: name, value: known === undefined ? null : valueOf(known, this.#languages) });
  }

  /** Why a `given` fact can't have this value. */
  #wrongWith(name: string, value: unknown): string | undefined {
    if (this.#agent.makers.get(name)?.made.how !== "given") return `${name} isn't a given fact of this agent`;
    const pick = this.#pickFrom(name);
    if (pick === undefined || value === undefined || value === null || isChoices(value) || isList(value)) return undefined;
    return `${name} isn't a list, but ${pick} picks from it`;
  }

  /** The name of a `pick` that chooses from this fact. */
  #pickFrom(name: string): string | undefined {
    return this.#agent.spec.facts.find(({ how }) => how.kind === "pick" && how.list === name)?.name;
  }

  /** Ends the conversation with exactly these words, for example because the time is up. If the user is talking, the agent
   * waits until they've finished. */
  finish(text: string): void {
    this.#last = text;
    this.#conclude();
  }

  #conclude(): void {
    if (this.#last === undefined || this.#state.person || this.ended) return;
    const text = this.#last;
    this.#last = undefined;
    this.#take({ kind: "finish", text });
  }

  /**
   * The user has left, because they hung up or closed the page. The agent doesn't say anything else, but what the user said
   * last still counts. The engine works on it for up to 30 seconds: it checks for a yes, notes facts and does what the user
   * agreed to. Set `atOnce` to skip that, for example because the conversation continues elsewhere. An act that's already
   * running can finish in any case.
   *
   * Resolves when nothing is running anymore.
   */
  end({ atOnce = false }: { readonly atOnce?: boolean } = {}): Promise<void> {
    this.#take({ kind: "gone", atOnce });
    this.#fallSilent();
    return new Promise((resolve) => {
      this.#patient.push(resolve);
      if (!this.#busy) this.#wake();
    });
  }

  /** Ends the user's turn if they were still talking, because no `said` will come for it. If they've left, the text of the
   * last `maybe` counts as what they said. */
  #fallSilent(): void {
    if (!this.#state.person) return;
    const last = this.log.findLast(({ event: { kind } }) => kind === "maybe" || kind === "said" || kind === "pressed")?.event;
    this.said(this.ended && last?.kind === "maybe" ? last.text : "");
  }

  #take(event: core.Event, key?: string): void {
    this.#queue.push({ event, ...(key !== undefined && { key }) });
    if (!this.#busy) this.#proceed();
  }

  /** Handles the queued events in order. What an output reports while it's being called is handled after that call. */
  #proceed(first?: () => void): void {
    this.#busy = true;
    try {
      first?.();
      for (let next = this.#queue.shift(); next !== undefined; next = this.#queue.shift()) {
        this.#step(next.event, next.key);
        this.#settle(next.event);
      }
    } finally {
      this.#busy = false;
    }
    this.#wake();
    this.#conclude();
  }

  #step(happened: core.Event, key?: string): void {
    if (this.#state.over && happened.kind !== "ran") return;
    // The conversation has already ended, so nobody can talk or leave.
    if (this.ended && (happened.kind === "speaking" || happened.kind === "maybe" || (happened.kind === "gone" && !happened.atOnce))) return;
    const partly = happened.kind === "heard" ? this.#utterances.get(happened.id) : undefined;
    if (partly !== undefined && partly.waiting > 0) {
      partly.heard = partly.given; // There's more text waiting for the log. The output will report again after that.
      return;
    }
    const event = this.#report(happened);
    this.#time = Math.max(this.#time, Math.round(this.#clock.now()));
    const entry: Entry = { time: this.#time, event, ...(key !== undefined && { key }) };
    this.log.push(entry);
    const before = this.#state;
    this.#state = core.step(this.spec, entry.time, event, before);
    this.#witness(before, entry);
    this.#try("reporting a step", () => this.#options.onStep?.(entry, this.#state));
    for (const effect of this.#state.out) this.#do(effect);
    if (event.kind === "cut") {
      const utterance = this.#utterances.get(event.id);
      if (utterance !== undefined) utterance.cut = true;
      this.#close(event.id);
      this.#utterances.delete(event.id);
    }
    if (this.#state.over) {
      this.#cancelAlarm?.();
      this.#closing.abort();
      for (const thought of this.#thoughts.values()) thought.abort();
    }
  }

  /** Remembers how the user said yes, for the `consent` that the act gets. */
  #witness({ question, thought }: core.State, { time, event }: Entry): void {
    for (const effect of this.#state.out) {
      if (effect.kind === "think" && effect.exchange !== null) this.#exchanges.set(effect.id, effect.exchange);
    }
    const at = new Date(time).toISOString();
    if (event.kind === "pressed" && event.yes && question?.turn === event.turn) {
      this.#yeses.set(question.fact, { question: question.text, by: "button", at });
    }
    const exchange = event.kind === "read" && event.reading === "yes" ? this.#exchanges.get(event.call) : undefined;
    if (exchange !== undefined && thought?.question) {
      const { question, reply } = exchange;
      this.#yeses.set(thought.question.fact, { question, reply, by: "words", at });
    }
  }

  /** The words with which the user gave these values, by the name of the fact. */
  #saidOf(inputs: readonly core.Input[]): Record<string, string> {
    const notes = this.log.flatMap(({ event }) => (event.kind === "noted" ? event.notes.facts : [])).reverse();
    return Object.fromEntries(inputs.flatMap(({ fact, value, trust }) => {
      const quote = trust === "heard" && notes.find((n) => n.fact === fact && n.value.text === value.text)?.quote;
      return quote ? [[fact, quote]] : [];
    }));
  }

  /** Keeps track of what has been heard. If the output failed partway through an utterance, `heard` turns into a `cut`,
   * because the user didn't get all of it. */
  #report(event: core.Event): core.Event {
    const utterance = this.#follow(event);
    return event.kind === "heard" && utterance?.torn ? { kind: "cut", id: event.id, text: utterance.heard } : event;
  }

  #follow(event: core.Event): Utterance | undefined {
    const utterance = event.kind === "heard" ? this.#utterances.get(event.id) : undefined;
    if (event.kind !== "heard" || utterance === undefined) return undefined;
    utterance.heard = utterance.given;
    if (utterance.closed) this.#utterances.delete(event.id);
    return utterance;
  }

  #utterance(id: number): Utterance {
    const utterance = this.#utterances.get(id) ?? { waiting: 0, given: "", heard: "", torn: false, cut: false, closed: false };
    this.#utterances.set(id, utterance);
    return utterance;
  }

  /** Resolves `quiet()` if nothing is being said anymore, and `end()` if nothing is running anymore. */
  #wake(): void {
    const { over, talk, runs } = this.#state;
    if (over || !talk.some((t) => t.hearing === "saying")) for (const listener of this.#listeners.splice(0)) listener();
    if (over && !runs.some((r) => this.#act(r.fact) && !this.#dropped.has(r.id))) for (const patient of this.#patient.splice(0)) patient();
  }

  /** Resolves when everything that was said has been played or interrupted. */
  quiet(): Promise<void> {
    return new Promise((resolve) => {
      this.#listeners.push(resolve);
      if (!this.#busy) this.#wake();
    });
  }

  /** Calls `leave` once the log is stored up to this point. The calls keep their order. */
  #release(leave: () => void): void {
    if (this.#options.ready === undefined) return leave();
    this.#gate = Promise.all([this.#gate, this.#stored()]).then(([open, stored]) => {
      if (open && stored) this.#proceed(leave);
      return open && stored;
    });
  }

  /** Waits for `ready`. Resolves to `false` if the log couldn't be stored. */
  async #stored(): Promise<boolean> {
    try {
      await this.#options.ready!();
      return true;
    } catch {
      return false; // Not reported, because the code that stores the log already knows why.
    }
  }

  #say(id: number, text: string): void {
    const utterance = this.#utterance(id);
    if (utterance.torn) return;
    utterance.waiting++;
    this.#release(() => {
      utterance.waiting--;
      if (utterance.torn || utterance.cut) return;
      if (this.#try("using the output", () => this.#options.output.say(id, text))) utterance.given += text;
      else this.#tear(id, utterance);
    });
  }

  /** The output threw an error when it got more of an utterance. If it hasn't reported all of the text from before yet, we
   * wait for that, so that it can still be told to stop. Otherwise the utterance is cut now. */
  #tear(id: number, utterance: Utterance): void {
    utterance.torn = true;
    if (utterance.heard === utterance.given) this.cut(id, utterance.heard);
  }

  /** Tells the output to stop. This doesn't wait for the log, because it tells the user nothing new. Text that's still
   * waiting is never said. */
  #hush(): void {
    for (const [id, { waiting, given, heard }] of this.#utterances) {
      if (waiting > 0 && heard === given) this.cut(id, heard); // The output has nothing left to report about it.
    }
    this.#try("using the output", () => this.#options.output.hush());
  }

  #close(id: number): void {
    const utterance = this.#utterances.get(id);
    if (utterance === undefined || utterance.closed) return;
    this.#release(() => {
      if (this.#shut(id, utterance)) this.#try("using the output", () => this.#options.output.close?.(id));
    });
  }

  #shut(id: number, utterance = this.#utterances.get(id)): boolean {
    if (utterance === undefined || utterance.closed) return false;
    utterance.closed = true;
    if (utterance.heard === utterance.given) this.#utterances.delete(id);
    return true;
  }

  /** Calls application code. If it throws, the error is reported and the rest of the step still runs. */
  #try(where: string, call: () => void): boolean {
    try {
      call();
      return true;
    } catch (error) {
      this.#fail(error, where);
      return false;
    }
  }

  #do(effect: core.Effect): void {
    const { output } = this.#options;
    switch (effect.kind) {
      case "think":
        void this.#think(effect);
        return;
      case "forget":
        this.#thoughts.get(effect.id)?.abort();
        this.#thoughts.delete(effect.id);
        this.#unchecked = this.#unchecked.filter(({ id }) => id !== effect.id);
        this.#close(effect.id);
        return;
      case "say":
        this.#say(effect.id, effect.text);
        return;
      case "close":
        this.#close(effect.id);
        return;
      case "hush":
        this.#hush();
        return;
      case "run":
        void this.#run(effect);
        return;
      case "watch":
        void this.#watch(effect);
        return;
      case "missed":
        // If the check has failed, that was already reported.
        if (this.#thoughts.has(effect.id)) this.#fail(new Error("it took too long, so the agent answered without waiting for it"), "watching what they say");
        return;
      case "wake":
        this.#cancelAlarm?.();
        this.#cancelAlarm = this.#clock.at(effect.time, () => this.#take({ kind: "tick" }));
        return;
      case "handoff":
        this.#release(() => this.#try("using the output", () => output.handoff?.(effect.reason)));
        return;
      case "leave":
        this.#release(() => this.#try("using the output", () => output.leave?.()));
        if (!this.#state.over) this.#take({ kind: "gone", atOnce: false });
        return;
    }
  }

  async #think({ id, prompt, exchange }: core.Effect & { kind: "think" }): Promise<void> {
    const { model, reader = model } = this.#options;
    const abort = new AbortController();
    const { signal } = abort;
    this.#thoughts.set(id, abort);
    const read = exchange && this.#insist("reading a reply", signal, () => reader.read(exchange, signal)).then((reading = "other") => {
      if (!signal.aborted) this.#take({ kind: "read", call: id, reading });
    });
    const say = (sentences: string[]) => {
      for (const text of sentences) this.#take({ kind: "spoke", call: id, text });
    };
    try {
      const sentences = new Sentences();
      for await (const chunk of model.reply({ prompt }, signal)) {
        if (signal.aborted) return;
        if (chunk.kind === "text") {
          say(sentences.push(chunk.text));
          continue;
        }
        say(sentences.end());
        if (chunk.kind === "note") {
          const language = among(this.#languages, languageIn(chunk.input));
          if (language !== undefined) this.speak(language); // Before `noted`, because this note may already trigger a line.
          this.#take({ kind: "noted", call: id, notes: notesOf(this.#agent, chunk.input, chunk.stray, this.#state.known, this.language) });
        }
      }
      if (signal.aborted) return;
      say(sentences.end());
      this.#take({ kind: "thought", call: id });
    } catch (error) {
      if (signal.aborted) return;
      this.#fail(error, "calling the model");
      this.#take({ kind: "lost", call: id, declined: error instanceof Declined });
    } finally {
      await read; // Until then, `forget` can still abort it.
      this.#thoughts.delete(id);
    }
  }

  /** Calls the reader. If that fails, it's tried once more. If the user has left, they can't say it again, so it's repeated
   * until the `signal` says that the time is up, with a pause from the third try on. */
  async #insist<T>(where: string, signal: AbortSignal, read: () => Promise<T>): Promise<T | undefined> {
    for (let tries = 0; !signal.aborted && (tries < 2 || this.#state.gone !== null); tries++) {
      if (tries >= 2) await this.#sleep(core.pause, signal);
      if (signal.aborted) break;
      try {
        return await read();
      } catch (error) {
        if (!signal.aborted) this.#fail(error, where);
      }
    }
    return undefined;
  }

  /** Waits, but not longer than until the `signal` is aborted. */
  async #sleep(milliseconds: number, signal: AbortSignal): Promise<void> {
    await new Promise<void>((done) => {
      const cancel = this.#clock.at(this.#clock.now() + milliseconds, done);
      signal.addEventListener("abort", () => { cancel(); done(); }, { once: true });
    });
  }

  /** Checks what the user said for the `watch` facts. If that fails twice, it's repeated for as long as the conversation lasts,
   * because the user may have reported a fire. Meanwhile, the engine waits for it no longer than `pace.watch`. */
  async #watch(look: Look): Promise<void> {
    const abort = new AbortController();
    this.#thoughts.set(look.id, abort);
    const found = await this.#look(look, abort.signal) ?? await this.#look(look, abort.signal);
    if (abort.signal.aborted) return;
    this.#thoughts.delete(look.id);
    if (found === undefined) {
      this.#unchecked.push(look);
      if (this.#hurry === undefined) void this.#recheck();
      return;
    }
    this.#hurry?.abort(); // The model works again.
    this.#take({ kind: "sensed", lookout: look.id, found });
  }

  /** Repeats the checks that have failed, one at a time. */
  async #recheck(): Promise<void> {
    const { signal } = this.#closing;
    let pause = firstPause;
    while (this.#unchecked.length > 0 && !signal.aborted) {
      this.#hurry = new AbortController();
      await this.#sleep(pause, AbortSignal.any([signal, this.#hurry.signal]));
      const look = this.#unchecked.shift();
      if (look === undefined || signal.aborted) break;
      // What the user has said since then belongs to it, because it may have been a false alarm.
      const later = this.#state.talk.filter(({ id, who, plain }) => id > look.id && who === "person" && plain !== "");
      const reply = [look.exchange.reply, ...later.map(({ text }) => text)].join(" ");
      const found = await this.#look({ id: look.id, exchange: { ...look.exchange, reply } }, signal);
      if (found === undefined) this.#unchecked.push(look);
      else this.#take({ kind: "sensed", lookout: look.id, found });
      pause = found === undefined ? Math.min(2 * pause || firstPause, longestPause) : 0;
    }
    this.#hurry = undefined;
  }

  /** Returns what the check has found, or undefined if it failed. */
  async #look({ id, exchange }: Look, signal: AbortSignal): Promise<core.Note[] | undefined> {
    const { model, reader = model, watcher = reader } = this.#options;
    const { known } = this.#state;
    const signs = this.spec.facts.filter((f) => f.how.kind === "watch").map(({ name, about }) =>
      ({ name, about, now: core.look(known, name)?.value.data === "true" }));
    const languages = this.#languages.length > 1 ? this.#languages : [];
    let sighting: Sighting = { shows: {} };
    try {
      if (watcher.watch === undefined) this.#fail(new Error("this model has no `watch`, so it can't check messages for watch facts"), "watching what they say");
      else sighting = await watcher.watch({ exchange, signs, languages, ...(languages.length > 0 && { language: this.language! }) }, signal);
    } catch (error) {
      if (!signal.aborted) this.#fail(error, "watching what they say");
      return undefined;
    }
    if (signal.aborted) return undefined;
    const { shows, language: spoken } = sighting;
    // The language only counts if something new was found, because a line may then be said before the reply, and the user has
    // to understand it. In all other cases the main model decides, since small models mistake a foreign name or address for
    // a change of language.
    const news = signs.some(({ name, now }) => (shows[name] ?? now) !== now);
    const language = news ? among(languages, spoken) : undefined;
    // If the language was set after this call began, for example by a faster reply, that one counts.
    if (language !== undefined && id >= this.#spoken) {
      this.speak(language);
      this.#spoken = id;
    }
    return Object.entries(shows).map(([fact, value]) => core.makeNote({ fact, value: valueOf(value) }));
  }

  async #run({ id, fact, inputs }: core.Effect & { kind: "run" }): Promise<void> {
    const { made } = this.#agent.makers.get(fact)!;
    const away = made.how === "run" && made.away;
    if (away) {
      // The user first hears that they're being connected, and is then no longer on our line. We report this to the engine
      // as if the user were talking, so that it says nothing and ignores the silence.
      await this.quiet();
      if (this.#state.gone !== null) {
        const outcome = { kind: "no", reason: "they left before it began", tell: "", stale: [], free: false } as const;
        return this.#take({ kind: "ran", run: id, outcome });
      }
      this.#take({ kind: "speaking" });
    }
    const outcome = await this.#work(id, fact, inputs);
    if (away) this.#take({ kind: "said", text: "", plain: "", seen: null });
    this.#take({ kind: "ran", run: id, outcome });
  }

  async #work(id: number, fact: string, inputs: readonly core.Input[]): Promise<core.Outcome> {
    const maker = this.#agent.makers.get(fact)!;
    try {
      if (maker.made.how !== "run") throw new Error(`${fact} isn't a lookup or an act`);
      const { work, act } = maker.made;
      const signal = act ? new AbortController().signal : this.#closing.signal;
      if (act && this.#options.ready && !await this.#stored()) {
        this.#dropped.add(id);
        this.#wake();
        return new Promise(() => {});
      }
      const consent = inputs.flatMap((i) => this.#yeses.get(i.fact) ?? [])[0];
      const { language } = this;
      const call = {
        key: `${this.id}-${id}`, signal, said: this.#saidOf(inputs),
        ...(language !== undefined && { language }), ...(consent && { consent }),
      };
      const result: unknown = await work.do(valuesOf(maker.needs, inputs), call);
      if (typeof result === "object" && result !== null && !isChoices(result) && !isWorded(result) && !work.text && this.#aloud.has(fact)) {
        this.#fail(new Error(`${fact} is used in a line and returns an object, so it needs a \`text\``), `running ${fact}`);
      }
      return outcomeOf(result, act, this.#languages, work.text);
    } catch (error) {
      if (isNo(error)) return refusal(error, this.#agent.makers);
      if (this.#act(fact) || !this.#closing.signal.aborted) this.#fail(error, `running ${fact}`);
      return { kind: "broke", reason: "something went wrong" };
    }
  }

  #act(fact: string): boolean {
    return core.agentIsAct(this.spec, fact);
  }

  #fail(error: unknown, where: string): void {
    const { onError } = this.#options;
    try {
      if (onError) return onError(error, where);
    } catch (another) {
      console.error("decorum: error in onError:", another);
    }
    console.error(`decorum: error while ${where}:`, error);
  }
}

/** Computes the state after a log. The core is a pure function, so it's identical to the state the conversation had then. */
export function replay(spec: core.Agent, log: readonly Entry[]): core.State {
  return log.reduce((state, { time, event }) => core.step(spec, time, event, state), start);
}

/** The agent without these entries of `can`, and without the facts that only they needed. */
function lessen(spec: core.Agent, without: readonly string[]): core.Agent {
  const can = spec.can.filter((name) => !without.includes(name));
  if (can.length === spec.can.length) return spec;
  const used = new Set(["today", ...(spec.language === null ? [] : [spec.language]), ...can, ...spec.always, ...spec.facts.flatMap((f) => (f.how.kind === "know" ? [f.name] : []))]);
  for (const name of used) { // The loop also visits names that are added while it runs.
    const fact = core.agentFind(spec, name);
    for (const need of fact === null ? [] : core.factNeeded(fact)) used.add(need);
  }
  const facts = spec.facts.filter((f) => used.has(f.name)).map((f): core.Fact =>
    f.how.kind !== "run" ? f : { ...f, how: { kind: "run", work: { ...f.how.work, changes: f.how.work.changes?.filter((x) => used.has(x)) ?? null } } });
  const tongues = spec.tongues.map((tongue) => ({ ...tongue, lines: tongue.lines.filter((line) => used.has(line.fact)) }));
  return { ...spec, can, facts, tongues };
}

/** Midnight of that day, to count the next days from, and a function that writes the date and the time in a language. */
const dayAt = (time: Date, timeZone: string | undefined, timed = true): { readonly day: Date; textIn(language?: string): string } => {
  const zone = timeZone === undefined ? {} : { timeZone };
  return {
    day: midnight(time.toLocaleDateString("sv", zone))!, // Swedish dates are `YYYY-MM-DD`.
    textIn: (language = "en-US") => time.toLocaleString(language, { dateStyle: "full", ...(timed && { timeStyle: "short" }), ...zone }),
  };
};

/** The same for a `today` that the application has set. */
const dayIn = (today: string): ReturnType<typeof dayAt> => {
  const [, day, time] = /^(\d{4}-\d{2}-\d{2})(?:T((?:[01]\d|2[0-3]):[0-5]\d))?$/.exec(today) ?? [];
  if (day === undefined || midnight(day) === undefined) {
    throw new Error(`decorum: today must be a date like "2026-12-22" or a date and time like "2026-12-22T18:00", but is "${today}"`);
  }
  return dayAt(new Date(`${day}T${time ?? "00:00"}Z`), "UTC", time !== undefined);
};

const linesOf = (how: core.How): core.Line => {
  if (how.kind === "run") return [...how.work.wait, ...how.work.done, ...how.work.unsure];
  return how.kind === "say" || how.kind === "confirm" ? how.line : [];
};

/* Checks the model's note field by field. What's wrong with it is reported back to the model. */

const isRecord = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);
const textOf = (x: unknown): string =>
  typeof x === "string" ? x : typeof x === "number" || typeof x === "boolean" ? String(x) : "";
const isText = (x: unknown): boolean => ["string", "number", "boolean"].includes(typeof x);

/** Finds the choice that the model has written down, and returns the text that the core knows it by. The model may have
 * shortened the text, as long as it only fits one choice, or copied it from before the user changed the language. */
function choiceIn(items: readonly core.Item[], written: string, language: string | undefined): string {
  const padded = (text: string): string => ` ${plain(text)} `;
  const now = (i: core.Item): string[] => [core.itemTextIn(i, JSON.stringify(language) ?? null)];
  const ever = (i: core.Item): string[] => [i.text, ...i.also.map((other) => other.text)];
  for (const textsOf of written === "" ? [] : [now, ever]) {
    const same = items.filter((i) => textsOf(i).includes(written));
    const fitting = same.length > 0 ? same : items.filter((i) => textsOf(i).some((text) => padded(text).includes(padded(written))));
    if (fitting.length === 1) return fitting[0]!.text;
  }
  return written;
}

const languageIn = (note: unknown): string | undefined =>
  isRecord(note) && typeof note["language"] === "string" ? note["language"] : undefined;

/** @internal */
export function notesOf(agent: Agent, input: unknown, stray = false, known: readonly core.Known[] = [], language?: string): core.Notes {
  const { languages = [] } = agent.options;
  const faults: string[] = [];
  const record = isRecord(input) ? input : {};
  if (!isRecord(input)) faults.push("The note was not a JSON object.");
  if (stray) faults.push("They did not hear what you wrote behind the note. Words come before it.");
  const rest = new Set(Object.keys(record));

  /** Reads a list from the note. A single item without a list is accepted too. */
  const listOf = (from: Record<string, unknown>, name: string, fits: (x: unknown) => boolean, what: string): unknown[] => {
    rest.delete(name);
    const value = from[name];
    const all = value === undefined || value === null || value === "" ? [] : Array.isArray(value) ? value : [value];
    if (!all.every(fits)) faults.push(`"${name}" has to be a list of ${what}.`);
    return all.filter(fits);
  };
  const namesOf = (name: string): string[] => listOf(record, name, isText, "names").map(textOf).filter((x) => x !== "");
  const flag = (name: string): boolean => {
    rest.delete(name);
    const value = record[name] ?? false;
    if (![true, false, "true", "false"].includes(value as boolean)) faults.push(`"${name}" has to be true or left out.`);
    return value === true || value === "true";
  };
  const asked = namesOf("asked");
  const isNote = (x: unknown): boolean => isRecord(x) && isText(x["fact"]) && isText(x["value"]);
  const isOmission = (x: unknown): boolean => isRecord(x) && isText(x["fact"]) && isText(x["quote"]);

  const factsOf = (from: Record<string, unknown>, name: string): core.Note[] =>
    (listOf(from, name, isNote, 'objects with "fact", "value" and "quote"') as Record<string, unknown>[]).flatMap((note): core.Note[] => {
      const fact = textOf(note["fact"]);
      let written = textOf(note["value"]);
      const quote = plain(textOf(note["quote"]));
      const maker = agent.makers.get(fact);
      if (maker === undefined) {
        faults.push(`There is nothing called "${fact}" to note.`);
        return [];
      }
      const { made, secret } = maker;
      if (written === "" && quote !== "" && !asked.includes(fact)) {
        faults.push(`You quote what they said for ${fact}, but the value is empty. Note it again with the value.`);
        return [];
      }
      if (made.how !== "ask") {
        if (oneLine(written) === "") return []; // The model had nothing to note.
        const items = made.how === "pick" ? known.find((k) => k.fact === made.list)?.value.items : undefined;
        return [{ fact, value: core.makeValue({ data: "", text: choiceIn(items ?? [], oneLine(written), language) }), quote }];
      }
      let read = made.kind.read(written, language, quote);
      if (read === undefined || !("value" in read)) {
        // For "the number I'm calling from", a model may write the name of the fact that has it, like callerNumber.
        const named = known.find((k) => k.fact === written && !agent.makers.get(k.fact)?.secret)?.value.text;
        const there = named === undefined ? undefined : made.kind.read(named, language, quote);
        if (there !== undefined && "value" in there) [written, read] = [named!, there];
      }
      if (read !== undefined && "value" in read) {
        const value = valueOf(read.value);
        /** The text for the same value in another language. */
        const textIn = (other: string | undefined): string => {
          const there = other === language ? read : made.kind.read(written, other, quote);
          return there !== undefined && "value" in there && valueOf(there.value).data === value.data ? there.text : read.text;
        };
        return [{ fact, value: { ...value, ...textsIn(languages, textIn) }, quote }];
      }
      if (written === "") return []; // Here too.
      const why = read === undefined ? made.kind.hint && `write ${made.kind.hint}` : read.problem;
      // If the model asks the user for it in the same reply, there's nothing to correct, because the user will say it now.
      if (!asked.includes(fact)) faults.push(`${secret ? "What you wrote" : `"${written}"`} does not work for ${fact}${why === "" ? "" : `: ${why}`}.`);
      return [];
    });
  if (languages.length > 0 && rest.delete("language") && among(languages, textOf(record["language"])) === undefined) {
    faults.push(`"language" has to be one of ${languages.join(", ")}.`);
  }
  rest.delete("bye");
  // If the model only writes `true`, the quote is missing, and the engine asks for it.
  const parting = plain(textOf(record["bye"]));
  const bye = parting === "true" ? "" : parting === "false" || parting === "" ? null : parting;
  const notes = {
    facts: factsOf(record, "facts"),
    want: namesOf("want"),
    drop: namesOf("drop"),
    asked,
    without: (listOf(record, "without", isOmission, 'objects with "fact" and "quote"') as Record<string, unknown>[])
      .map((x) => ({ fact: textOf(x["fact"]), quote: plain(textOf(x["quote"])) })),
    suppose: (listOf(record, "suppose", isRecord, 'objects with "fact" and "given"') as Record<string, unknown>[])
      .map((x) => ({ fact: textOf(x["fact"]), given: factsOf(x, "given") })),
    wait: flag("wait"),
    human: flag("human"),
    bye,
    faults,
  };
  for (const name of rest) faults.push(`A note has no "${name}".`);
  return notes;
}
