import makeAgent, { makeOffice } from "../examples/22-phone-line/agent.ts";
import { FakeCall, type LineOptions } from "../examples/22-phone-line/twilio/index.ts";
import type * as core from "../src/core/index.ts";
import { type Agent, type Line as ScriptLine, ScriptedModel } from "../src/index.ts";
import { type Ended, type Message, phone, type PhoneHandler, type PhoneOptions } from "../src/twilio/index.ts";
import { FakeClock, type StageOptions } from "./stage.ts";
import { round } from "./threads.ts";

export interface LineSetup extends Pick<StageOptions, "script" | "read"> {
  readonly agent?: Agent;
  /** Options for `phone` that replace the ones below. Set one to `undefined` to remove it. */
  readonly phone?: { readonly [Name in keyof PhoneOptions]?: PhoneOptions[Name] | undefined };
  readonly call?: Partial<LineOptions>;
}

/** A call to the plumber from example 22, with a scripted model and a fake clock. */
export class Line {
  readonly clock = new FakeClock(1_000_000, 20, round);
  readonly office = makeOffice();
  readonly model: ScriptedModel;
  readonly options: PhoneOptions;
  readonly ended: Ended[] = [];
  readonly messages: Message[] = [];
  readonly errors: string[] = [];
  handler: PhoneHandler;
  readonly call: FakeCall;

  constructor({ script = [], read = () => "yes", agent, phone: more = {}, call = {} }: LineSetup = {}) {
    // After the end of the script, the model says nothing.
    this.model = new ScriptedModel([...script, ...Array<ScriptLine>(50).fill({})], { sleep: this.clock.sleep, read });
    this.options = {
      url: "https://example.com/phone",
      authToken: "secret",
      model: this.model,
      clock: this.clock,
      voicemail: { greeting: "Please leave a message.", onMessage: (message) => void this.messages.push(message) },
      onEnd: (ended) => void this.ended.push(ended),
      onError: (error, where) => void this.errors.push(`${where}: ${(error as Error).message}`),
      ...more,
    } as PhoneOptions;
    this.handler = phone(agent ?? makeAgent(this.office), this.options);
    this.call = new FakeCall({
      handler: Object.assign((request: Request) => this.handler(request), {
        upgrade: (...args: Parameters<PhoneHandler["upgrade"]>) => this.handler.upgrade(...args),
        tell: (...args: Parameters<PhoneHandler["tell"]>) => this.handler.tell(...args),
      }),
      url: this.options.url, authToken: "secret", clock: this.clock, ...call,
    });
  }

  /** The server crashes and loses its memory, and a new one takes its place. */
  restarts(agent = makeAgent(this.office)): void {
    this.handler = phone(agent, this.options);
  }

  /** The phone rings, and the agent says its opening. */
  async ring(wait = 6000): Promise<this> {
    void this.call.ring();
    await this.pass(wait);
    return this;
  }

  pass(ms: number): Promise<void> {
    return this.clock.pass(ms);
  }

  /** The caller says something, and then `wait` milliseconds of fake time pass. */
  async says(text: string, wait = 8000): Promise<void> {
    void this.call.says(text);
    await this.pass(wait);
  }

  async presses(keys: string, wait = 8000): Promise<void> {
    void this.call.presses(keys);
    await this.pass(wait);
  }

  /** What was heard since the caller last did something. */
  get reply(): string {
    const { heard } = this.call;
    return heard.slice(heard.findLastIndex(({ who }) => who === "caller") + 1).map(({ who, text }) => (who === "agent" ? text : `(${who}: ${text})`)).join(" ");
  }

  get reading(): readonly core.Exchange[] {
    return this.model.exchanges;
  }
}
