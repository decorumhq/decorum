import { FakeClock } from "./clock.ts";
import type * as core from "./core/index.ts";
import { Conversation, type ConversationOptions } from "./conversation.ts";
import type { Agent } from "./define.ts";
import { doneIn, valuesIn } from "./evals.ts";
import { explain } from "./explain.ts";
import type { Chunk, Model, Sighting } from "./model.ts";
import { transcript } from "./transcript.ts";

export { FakeClock };

/*
 * Tests an agent without a model. You write what the user says and what the model makes of it, right or wrong. Everything
 * else is real: the engine, your functions, your lines, and what the agent asks next.
 */

/** What the model makes of something the user says. All fields are optional. */
export interface Understood {
  /** What the user wants, by its name in `can`. */
  readonly want?: string | readonly string[];
  /** The facts that the model notes, by name. Write each value like a model would: `4`, `true`, `"2026-12-25"`, or the text
   * of a choice. Everything the user said counts as the quote. */
  readonly facts?: Readonly<Record<string, string | number | boolean>>;
  /** The names of `optional` facts that the user leaves out. Everything the user said counts as the quote. */
  readonly without?: string | readonly string[];
  /** What the model replies, in its own words. */
  readonly say?: string;
  /** The `watch` facts that the message shows, by name. Use `{ danger: false }` if the user makes clear that it isn't true or
   * is over. */
  readonly shows?: string | readonly string[] | Readonly<Record<string, boolean>>;
  /** Anything else that can be in a note, such as `drop`, `language`, `human` or `bye`. The model that checks for `watch` facts
   * gets the `language` too. */
  readonly note?: Readonly<Record<string, unknown>>;
}

export interface RehearsalOptions extends Partial<Omit<ConversationOptions, "output" | "clock" | "model" | "reader" | "watcher">> {
  /** The date and time of the conversation. Defaults to now. */
  readonly now?: Date;
}

/** Starts a conversation with an agent for a test. Time only passes when you call `pass`. */
export async function rehearse(agent: Agent, options: RehearsalOptions = {}): Promise<Rehearsal> {
  const rehearsal = new Rehearsal(agent, options);
  rehearsal.talk.begin();
  await rehearsal.pass(0);
  return rehearsal;
}

const all = <T>(x: T | readonly T[] | undefined): readonly T[] => (x === undefined ? [] : Array.isArray(x) ? x : [x as T]);

/** How long to wait for your functions in real time before the test continues without them, in milliseconds. */
const patience = 500;

/** A conversation in a test. `rehearse` creates one. */
export class Rehearsal {
  readonly talk: Conversation;
  readonly clock: FakeClock;
  /** The errors from your functions, and any others that the conversation reported. */
  readonly errors: unknown[] = [];
  /** Why the conversation was handed over to a person, or `undefined` if it wasn't. */
  handedOver: string | undefined;
  readonly #heard: { readonly who: "them" | "agent"; readonly text: string }[] = [];
  /** What the model still has to note about the user's last words, one entry for each call. */
  #understood: Understood[] = [];
  #sighting: Sighting = { shows: {} };
  #reading: core.Reading = "other";
  /** What the model has asked for or told the user since they last spoke. */
  #said = new Set<string>();
  /** The results of lookups that the model has already told the user, as `name: text`. */
  readonly #seen = new Set<string>();

  constructor(agent: Agent, { now = new Date(), ...options }: RehearsalOptions) {
    this.clock = new FakeClock(now);
    this.talk = new Conversation(agent, {
      id: "rehearsal",
      onError: (error) => this.errors.push(error),
      ...options,
      clock: this.clock,
      model: this.#model(agent.spec.facts.some((f) => f.how.kind === "watch")),
      output: {
        say: (id, text) => {
          this.#heard.push({ who: "agent", text: text.trim() });
          this.talk.heard(id);
        },
        hush() {},
        handoff: (reason) => void (this.handedOver = reason),
      },
    });
  }

  /** The user says something, and `understood` is what the model makes of it. If the model is called again before the user
   * says more, for example because a lookup returned something, it uses the next `understood`. */
  async says(text: string, ...understood: readonly Understood[]): Promise<void> {
    await this.#speak(text, understood, "other");
  }

  /** The user says yes to the current question. Anything else that the model notes goes into `understood`. */
  async agrees(text = "Yes, please.", ...understood: readonly Understood[]): Promise<void> {
    await this.#speak(text, understood, "yes");
  }

  /** The user says no to the current question. */
  async refuses(text = "No, thanks.", ...understood: readonly Understood[]): Promise<void> {
    await this.#speak(text, understood, "no");
  }

  /** The user presses a button of the current question. */
  async presses(yes: boolean): Promise<void> {
    this.#said.clear();
    this.#heard.push({ who: "them", text: yes ? "(presses yes)" : "(presses no)" });
    this.talk.press(yes);
    await this.pass(0);
  }

  /** The user hangs up. To have them leave before their last message is processed, don't await that message:
   * `void talk.agrees("Yes. Bye!"); await talk.hangsUp();` */
  async hangsUp(): Promise<void> {
    void this.talk.end();
    await this.pass(0);
  }

  /** Your app sets a `given` fact. `undefined` takes it back. */
  async tell(fact: string, value: unknown): Promise<void> {
    this.talk.tell(fact, value);
    await this.pass(0);
  }

  /** Lets time pass, in milliseconds. The test doesn't really wait. */
  async pass(ms: number): Promise<void> {
    await this.#work();
    await this.clock.pass(ms);
    await this.#work();
  }

  /** What the user has heard since they last spoke. What a model would put into its own words is in parentheses. */
  get reply(): string {
    const last = this.#heard.findLastIndex((h) => h.who === "them");
    return this.#heard.slice(last + 1).map((h) => h.text).join(" ");
  }

  /** The question that's waiting for a yes, or `undefined`. */
  get asking(): string | undefined {
    const { question, talk } = this.talk.state;
    return question === null ? undefined : talk.find((t) => t.id === question.turn)?.text;
  }

  /** The values an act was done with, one entry for each time. */
  done(act: string): Record<string, unknown>[] {
    return doneIn(this.talk, act);
  }

  /** Everything that's known, by name. */
  get known(): Readonly<Record<string, unknown>> {
    return valuesIn(this.talk.known);
  }

  /** Everything that was said and done, as text. */
  get transcript(): string {
    return transcript(this.talk.spec, this.talk.log).map(({ who, text }) => `${who}: ${text}`).join("\n");
  }

  async #speak(text: string, understood: readonly Understood[], reading: core.Reading): Promise<void> {
    this.#understood = understood.length === 0 ? [{}] : [...understood];
    const { shows, note } = this.#understood[0]!;
    this.#sighting = {
      shows: typeof shows === "object" && !Array.isArray(shows) ? shows as Record<string, boolean>
        : Object.fromEntries(all(shows as string | string[] | undefined).map((name) => [name, true])),
      ...(typeof note?.["language"] === "string" && { language: note["language"] }),
    };
    this.#reading = reading;
    this.#said.clear();
    this.#heard.push({ who: "them", text });
    this.talk.said(text);
    await this.pass(0);
  }

  /** Waits in real time until your functions are done, for up to `patience`. */
  async #work(): Promise<void> {
    const start = performance.now();
    await this.clock.pass(0);
    while (this.talk.state.runs.length > 0 && performance.now() - start < patience) {
      await new Promise((done) => setTimeout(done, 1));
      await this.clock.pass(0);
    }
  }

  #model(watches: boolean): Model {
    return {
      reply: () => this.#reply(),
      read: async () => this.#reading,
      ...(watches && { watch: async () => this.#sighting }),
    };
  }

  async *#reply(): AsyncGenerator<Chunk> {
    const understood = this.#understood.shift();
    const words = this.#heard.findLast((h) => h.who === "them")?.text ?? "";
    if (understood !== undefined) {
      if (understood.say !== undefined) yield { kind: "text", text: understood.say };
      yield { kind: "spoken" };
      const facts = Object.entries(understood.facts ?? {}).map(([fact, value]) => ({ fact, value: String(value), quote: words }));
      const without = all(understood.without).map((fact) => ({ fact, quote: words }));
      yield { kind: "note", input: { want: understood.want ?? [], facts, without, ...understood.note } };
      return;
    }
    const { goals, facts } = explain(this.talk.spec, this.talk.state);
    const watched = new Set(facts.filter((f) => f.how === "watch").map((f) => f.name));
    // New results of lookups are something to tell the user.
    const news = facts.filter((f) => f.how === "lookup" && f.state === "known" && f.text !== undefined && !this.#seen.has(`${f.name}: ${f.text}`));
    const next = goals.flatMap((g) => g.next).find((s) => ["ask", "outside", "fix", "stuck"].includes(s.kind) && !watched.has(s.fact));
    const lines = [...news.map((f) => `${f.name}: ${f.text}`), ...(next === undefined ? [] : [next.text])].filter((line) => !this.#said.has(line));
    for (const { name, text } of news) this.#seen.add(`${name}: ${text}`);
    for (const line of lines) {
      this.#said.add(line);
      yield { kind: "text", text: `(${line}) ` };
    }
    // If the model said nothing, the agent would use its fallback, as if it hadn't understood the user.
    if (lines.length === 0 && this.reply === "") yield { kind: "text", text: "(in its own words)" };
    yield { kind: "spoken" };
    if (next !== undefined) yield { kind: "note", input: { asked: [next.fact] } };
  }
}
