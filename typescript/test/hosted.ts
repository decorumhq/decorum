import assert from "node:assert/strict";
import { type ChatEvent, type ChatHandler, type ChatOptions, chat, type Opened, type Opening } from "../src/chat/index.ts";
import { act, type Agent, agent, ask, choices, type Line, lookup, pick, ScriptedModel } from "../src/index.ts";
import { FakeClock } from "./stage.ts";
import { round } from "./threads.ts";

/* A chat on a server, used the way a web page uses it: only through requests and responses. */

export const site = "https://shop.example";

/** A studio with two classes. `book` runs for every booking, so each test can decide what happens then. */
export const studio = (book: (key: string) => unknown = () => true, again = false): Agent => {
  const classes = lookup("the classes this week", { do: () => choices(["Monday at 9 AM", "Friday at 6 PM"], (at) => at) });
  const chosen = pick("which class they want", { classes });
  const name = ask("their name");
  const join = act("book a place in a class", {
    needs: { chosen, name }, confirm: "A place on {chosen} for {name}. Shall I book it?", done: "You're in.", again,
    do: (_, { key }) => book(key),
  });
  return agent({ role: "You are Robin.", opening: "Hello, this is Robin, an AI.", can: { join } });
};

/** What a model does with "I'd like to join a class", "Friday at 6 PM", "Kim" and a yes. */
export const booking: readonly Line[] = [
  { say: "Let me see.", note: { want: "join" } },
  { say: "Which one would you like?", note: { asked: ["chosen"] } },
  { say: "Friday it is. What is your name?", note: { facts: [{ fact: "chosen", value: "Friday at 6 PM", quote: "Friday at 6 PM" }], asked: ["name"] } },
  { say: "Thank you, Kim.", note: { facts: [{ fact: "name", value: "Kim", quote: "Kim" }] } },
];

export interface HostedOptions extends Partial<ChatOptions> {
  readonly script?: readonly Line[];
}

/** A server with a scripted model and a fake clock. */
export class Hosted {
  readonly clock = new FakeClock(undefined, 20, round);
  readonly model: ScriptedModel;
  readonly handler: ChatHandler;
  readonly errors: unknown[] = [];

  constructor(agent: Agent, { script = [], ...options }: HostedOptions = {}) {
    this.model = new ScriptedModel(script, { read: ({ reply }) => (reply === "yes" ? "yes" : "other"), sleep: this.clock.sleep });
    this.handler = chat(agent, { model: this.model, secret: "s3cret", clock: this.clock, onError: (error) => this.errors.push(error), ...options });
  }

  async open(body: Opening = {}): Promise<Page> {
    const response = await this.request("/chat", { method: "POST", body: JSON.stringify(body) });
    assert.equal(response.status, 201);
    return new Page(this, await response.json() as Opened);
  }

  request(path: string, init?: RequestInit): Promise<Response> {
    return this.handler(new Request(site + path, init));
  }
}

/** One web page: what it sends, and the events it receives. */
export class Page {
  readonly opened: Opened;
  readonly #server: Hosted;
  readonly events: ChatEvent[] = [];
  #hangUp = new AbortController();
  #from = 0;

  constructor(server: Hosted, opened: Opened) {
    this.#server = server;
    this.opened = opened;
  }

  /** The same page, connected to another server. */
  at(server: Hosted): Page {
    return new Page(server, this.opened);
  }

  request(what: string, init: RequestInit = {}): Promise<Response> {
    const { id, token } = this.opened;
    return this.#server.request(`/chat/${id}/${what}`, { ...init, headers: { authorization: `Bearer ${token}`, ...init.headers } });
  }

  async post(what: string, body: unknown = {}): Promise<number> {
    return (await this.request(what, { method: "POST", body: JSON.stringify(body) })).status;
  }

  /** Listens to the events after number `after`, until the stream ends or `hangUp` is called. */
  async listen(after = 0): Promise<this> {
    const response = await this.request("stream", { headers: { "last-event-id": String(after) } });
    assert.equal(response.status, 200);
    const reader = response.body!.pipeThrough(new TextDecoderStream()).getReader();
    this.#hangUp = new AbortController();
    this.#hangUp.signal.addEventListener("abort", () => void reader.cancel());
    const read = async (): Promise<void> => {
      for (let part = await reader.read(); !part.done; part = await reader.read()) {
        for (const [, n, data] of part.value.matchAll(/^id: (\d+)\ndata: (.+)\n\n/gm)) {
          const event = JSON.parse(data!) as ChatEvent;
          assert.equal(event.n, Number(n));
          this.events.push(event);
        }
      }
    };
    void read();
    return this;
  }

  hangUp(): void {
    this.#hangUp.abort();
  }

  /** Waits for an event with these fields, after the last one that was waited for. */
  async until(wanted: Partial<Record<string, unknown>>): Promise<ChatEvent> {
    const fits = (event: ChatEvent): boolean => Object.entries(wanted).every(([name, value]) => event[name as keyof ChatEvent] === value);
    let at = -1;
    await soon(
      () => (at = this.events.findIndex((event, i) => i >= this.#from && fits(event))) >= 0,
      () => `no ${JSON.stringify(wanted)} in\n${this.events.slice(this.#from).map((e) => JSON.stringify(e)).join("\n")}`,
    );
    this.#from = at + 1;
    return this.events[at]!;
  }

  /** The conversation as text. */
  get transcript(): string {
    const lines: { id: number; text: string }[] = [];
    for (const event of this.events) {
      const last = lines.at(-1);
      if (event.type === "say" && last?.id === event.id) last.text += event.text;
      else if (event.type === "say") lines.push({ id: event.id, text: `robin: ${event.text}` });
      else if (event.type === "you") lines.push({ id: event.id, text: `them: ${event.text}` });
      else if (event.type === "press") lines.push({ id: 0, text: `them: (${event.yes ? "yes" : "no"})` });
    }
    return lines.map(({ text }) => text.trim()).join("\n");
  }
}

/** Waits until `done` returns true, without advancing the fake clock. */
export async function soon(done: () => boolean, problem: () => string = () => "it never happened"): Promise<void> {
  const end = performance.now() + 5000;
  while (!done()) {
    if (performance.now() > end) assert.fail(problem());
    await new Promise((resolve) => setTimeout(resolve, 1));
  }
}
