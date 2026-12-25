import type * as core from "../src/core/index.ts";
import {
  type Agent, Conversation, type ConversationOptions, type Entry, type Line, type Model, type Output, type Request, ScriptedModel, Voice, voicePace,
} from "../src/index.ts";
import { FakeClock } from "../src/clock.ts";

export { FakeClock };

export interface StageOptions {
  readonly script?: readonly (Line | ((request: Request) => Line))[];
  readonly read?: (exchange: core.Exchange) => core.Reading | Promise<core.Reading>;
  readonly given?: Record<string, unknown>;
  readonly watch?: NonNullable<Model["watch"]>;
  /** Milliseconds of speech per character. Without it, text is shown right away, as in a chat. */
  readonly speed?: number;
  /** How long the mouth takes to stop after it was told to, in milliseconds. */
  readonly lag?: number;
  /** The log from before a restart. If it's set, the conversation is resumed from it. */
  readonly log?: readonly Entry[];
  readonly options?: Partial<ConversationOptions>;
}

/** A conversation with a scripted model, a fake clock, and a record of what was heard. */
export class Stage implements Output {
  readonly clock = new FakeClock();
  readonly model: ScriptedModel;
  readonly talk: Conversation;
  /** What was said, as `decorum: …` and `them: …`, with the time in milliseconds since the start. */
  readonly heard: { at: number; who: "decorum" | "them" | "-"; text: string }[] = [];
  readonly errors: unknown[] = [];
  /** All tests use the pace of a phone call, even without speech, so that they can check the times. */
  readonly pace = voicePace;
  readonly #start = this.clock.now();
  readonly #voice: Voice | undefined;

  constructor(agent: Agent, { script = [], read, watch, given = {}, speed, lag = 0, log, options: more }: StageOptions = {}) {
    this.model = new ScriptedModel(script, { sleep: this.clock.sleep, ...(read && { read }), ...(watch && { watch }) });
    if (speed !== undefined) this.#voice = new Voice({ speak: (text, signal) => this.#speak(text, signal, speed, lag) }, this);
    const options: ConversationOptions = {
      model: this.model,
      output: this,
      clock: this.clock,
      id: "test",
      today: "2026-12-22",
      given,
      onError: (error) => this.errors.push(error),
      ...more,
    };
    this.talk = log === undefined ? new Conversation(agent, options) : Conversation.resume(agent, log, options);
    this.#voice?.attach(this.talk);
  }

  get state(): core.State {
    return this.talk.state;
  }

  async begin(): Promise<this> {
    this.talk.begin();
    await this.pass(0);
    return this;
  }

  pass(ms: number): Promise<void> {
    return this.clock.pass(ms);
  }

  /** The user writes a message. Then `wait` milliseconds of fake time pass. */
  async says(text: string, wait = 0): Promise<void> {
    this.#note("them", text);
    this.talk.said(text);
    await this.pass(wait);
  }

  /** The conversation as text. */
  get transcript(): string {
    return this.heard.map((h) => `${h.who}: ${h.text}`).join("\n");
  }

  /** What Decorum has said since the user's last message. */
  get reply(): string {
    const last = this.heard.findLastIndex((h) => h.who === "them");
    return this.heard.slice(last + 1).filter((h) => h.who === "decorum").map((h) => h.text).join(" ");
  }

  #note(who: "decorum" | "them" | "-", text: string): void {
    this.heard.push({ at: this.clock.now() - this.#start, who, text: text.trim() });
  }

  /** Works like a speaker: it takes time to say something, and when it's stopped, it reports how far it got. */
  #speak(text: string, signal: AbortSignal, speed: number, lag: number): Promise<string> {
    const began = this.clock.now();
    return new Promise((done) => {
      const cancel = this.clock.at(began + text.length * speed, () => done(text));
      signal.addEventListener("abort", () => {
        cancel();
        const heard = text.slice(0, Math.floor((this.clock.now() - began) / speed));
        if (lag === 0) done(heard);
        else this.clock.at(this.clock.now() + lag, () => done(heard));
      });
    });
  }

  say(id: number, text: string): void {
    this.#note("decorum", text);
    if (this.#voice) this.#voice.say(id, text);
    else this.talk.heard(id);
  }

  close(id: number): void {
    this.#voice?.close(id);
  }

  hush(): void {
    this.#voice?.hush();
  }

  handoff(reason: string): void {
    this.#note("-", `[handed to a person: ${reason}]`);
  }

  leave(): void {
    this.#note("-", "[the end]");
  }
}
