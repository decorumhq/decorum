import { type Input, type Item, type Setup, signatureOf, settled, type Timer, World, type Frozen } from "./world.ts";

/*
 * Plays everybody around the phone code: Twilio, callers, the people that calls are transferred to, the model, the store and the
 * application. It decides what happens and when. Only the inputs that come out of it are recorded.
 */

/** What the model does in one call. */
export interface Line {
  readonly say?: string | readonly string[];
  readonly note?: unknown;
  /** Milliseconds until the first word. */
  readonly after?: number;
  /** Milliseconds between the pieces of `say`, and before the note. */
  readonly between?: number;
  readonly fail?: boolean;
  readonly decline?: boolean;
}

/** An answer to a question of the phone code: a value, an error, or nothing at all with `never`. */
export interface Answer {
  readonly value?: unknown;
  readonly error?: string;
  readonly never?: true;
  readonly after?: number;
}

type Answering = Answer | ((item: Item, count: number) => Answer);

export interface Callee {
  /** With "hangs up", they pick up first and hear the announcement. */
  readonly when: "answers" | "hangs up" | "busy" | "no-answer" | "failed" | "canceled";
  /** The keys they press when they're asked, one for each time. */
  readonly presses?: readonly string[];
  readonly talks?: number;
}

/** How Twilio and the caller behave. */
export interface LineOptions {
  readonly from?: string;
  readonly to?: string;
  readonly forwardedFrom?: string;
  readonly callees?: Readonly<Record<string, Callee>>;
  /** Milliseconds for each character that the agent or the caller says. */
  readonly speed?: number;
  /** How Twilio reports what it has played. */
  readonly reports?: "whole" | "words" | "total" | "bare" | "late" | "never";
  /** Whether what was heard until an interruption is also reported as played, just before it. */
  readonly twiceHeard?: boolean;
  /** Milliseconds after which every request comes once more. */
  readonly repeats?: number;
  /** Sends all the fields that Twilio sends, and not only those that we use. */
  readonly full?: boolean;
  readonly message?: string;
  /** Milliseconds until a webhook arrives. */
  readonly lag?: number;
  /** Milliseconds until a WebSocket sends its first message. */
  readonly pause?: number;
  /** Which of the servers gets the requests and the WebSockets of this call. */
  readonly server?: () => number;
}

export interface Play {
  /** What the model does in each call. After the end of the list, it says nothing. */
  readonly script?: readonly Line[] | ((count: number) => Line);
  /** How replies to a question are read, such as "yes". */
  readonly read?: string;
  readonly watch?: Answering;
  readonly tools?: Readonly<Record<string, Answering>>;
  readonly start?: Answering;
  readonly onEnd?: Answering;
  readonly onMessage?: Answering;
  /** How the store answers, by the kind of the question. Without an answer, it does what a store that works does, and `keep` does
   * that too. */
  readonly store?: Partial<Record<"create" | "append" | "load", ((item: Item, count: number, now: number, keep: (item: Item) => Answer) => Answer | undefined) | undefined>>;
  /** Milliseconds that the signatures take. */
  readonly signing?: number;
}

export const began = Date.UTC(2026, 2, 2, 15);
export const url = "https://example.com/phone";
export const token = "a-made-up-token";

/** The header of a request that Twilio has signed. */
export function signs(address: string, body = "", by = token): Record<string, string> {
  const fields = [...new URLSearchParams(body)].toSorted(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return { "x-twilio-signature": signatureOf(by, address + fields.flat().join("")) };
}

interface Kept { readonly about: any; readonly log: any[] }

export class Stage {
  readonly world: World;
  readonly play: Play;
  readonly setup: Setup;
  server = 0;
  /** What the store has. */
  readonly stored = new Map<string, Kept>();
  readonly outputs: Item[] = [];
  readonly ends: Item[] = [];
  #servers = 0;
  #requests = 0;
  #sockets = 0;
  #calls = 0;
  readonly #counts = new Map<string, number>();
  #queue: Pick<Timer, "time" | "order" | "call">[] = [];
  readonly #listeners = new Map<string, (item: Item) => void>();

  constructor(frozen: Frozen, setup: Setup, config: any, play: Play) {
    this.setup = setup;
    this.play = play;
    this.world = new World(frozen, setup, config, began);
    this.world.watch = (item) => this.#seen(item);
  }

  get now(): number {
    return this.world.now;
  }

  /* Time. */

  at(time: number, call: () => unknown): () => void {
    const event = { time: Math.max(time, this.now), order: this.world.order++, call };
    this.#queue.push(event);
    return () => void (this.#queue = this.#queue.filter((other) => other !== event));
  }

  sleep = (ms: number): Promise<void> => new Promise((done) => this.at(this.now + ms, done));

  /** Lets time pass. What happens on the way is handled one after another. */
  async pass(ms: number): Promise<void> {
    const end = this.now + ms;
    for (;;) {
      await settled();
      const next = [...this.#queue, ...this.world.timers.values()].reduce<any>((first, one) =>
        first === undefined || one.time < first.time || (one.time === first.time && one.order < first.order) ? one : first, undefined);
      if (next === undefined || next.time > end) break;
      this.world.now = Math.max(this.now, next.time);
      if ("id" in next) await this.#deliver({ kind: "timer", timer: next.id });
      else {
        this.#queue = this.#queue.filter((other) => other !== next);
        await next.call();
      }
    }
    this.world.now = end;
  }

  /** Passes in an input as soon as everything that's already waiting is done. If the server has crashed by then, it's lost. */
  input(input: Input, after = 0): void {
    this.at(this.now + after, () => this.#deliver(input));
  }

  #deliver(input: Input): unknown {
    const server = this.world.serverFor(input);
    return server === undefined ? undefined : this.world.deliver(input, server);
  }

  /* Servers. */

  /** Starts a server. The one before keeps running, unless it crashes. */
  start(): number {
    this.server = ++this.#servers;
    this.input({ kind: "server", server: this.server });
    return this.server;
  }

  /** The server loses everything that it has in memory, and a new one takes its place. */
  restart(): void {
    this.input({ kind: "crash", server: this.server });
    this.start();
  }

  /* What the servers ask for. */

  #seen(item: Item): void {
    this.outputs.push(item);
    if (item.kind === "end") this.ends.push(item);
    const { call } = item;
    this.#listeners.get(`${item.kind} ${item["request"] ?? item["socket"]}`)?.(item);
    const { script = [], read = "yes", watch = { value: { shows: {} } }, tools = {}, start = {}, onEnd = {}, onMessage = {}, signing = 0 } = this.play;
    switch (item.kind) {
      case "sign":
        return this.#answer(item, { value: signatureOf(item["token"], item["text"]), after: signing });
      case "create": case "append": case "load":
        return this.#answer(item, this.play.store?.[item.kind]?.(item, this.#count(item.kind), this.now, (one) => this.#keep(one)) ?? this.#keep(item));
      case "read": return this.#answer(item, { value: read });
      case "watch": return this.#answer(item, watch);
      case "start": return this.#answer(item, start);
      case "end": return this.#answer(item, onEnd);
      case "message": return this.#answer(item, onMessage);
      case "run": case "look": return this.#answer(item, tools[item["name"]] ?? { value: {} });
      case "reply": {
        const count = this.#count("reply");
        return this.#speak(call, (typeof script === "function" ? script(count) : script[count - 1]) ?? {});
      }
    }
  }

  #count(kind: string): number {
    const count = (this.#counts.get(kind) ?? 0) + 1;
    this.#counts.set(kind, count);
    return count;
  }

  /** What a store that works answers. It does its work when the question arrives. */
  #keep(item: Item): Answer {
    const { id, about, from, entries } = item;
    const kept = this.stored.get(id);
    if (item.kind === "create") this.stored.set(id, { about, log: [] });
    if (item.kind === "load") return kept === undefined ? {} : { value: { about: kept.about, log: [...kept.log] } };
    if (item.kind === "append") {
      if (kept?.log.length !== from) return { value: false };
      kept!.log.push(...entries);
      return { value: true };
    }
    return {};
  }

  #answer(item: Item, answering: Answering): void {
    const { value, error, never, after = 0 } = typeof answering === "function" ? answering(item, this.#count(`${item.kind} ${item["name"] ?? ""}`)) : answering;
    const { call } = item;
    if (never) return;
    this.input(error === undefined ? { kind: "answered", call, ...(value !== undefined && { value }) } : { kind: "failed", call, error }, after);
  }

  #speak(call: string, { say = [], note, after = 0, between = 0, fail, decline }: Line): void {
    let time = after;
    const tell = (input: Input) => {
      this.input(input, time);
      time += between;
    };
    for (const text of typeof say === "string" ? [say] : say) tell({ kind: "chunk", call, chunk: { kind: "text", text } });
    if (fail || decline) return tell({ kind: "failed", call, error: "the model failed", ...(decline && { declined: true }) });
    tell({ kind: "chunk", call, chunk: { kind: "spoken" } });
    if (note !== undefined) tell({ kind: "chunk", call, chunk: { kind: "note", input: note } });
    tell({ kind: "answered", call });
  }

  /* What reaches the servers. */

  /** Sends a request, and resolves with the response. */
  request(server: number, request: Omit<Input, "kind" | "server" | "request">, after = 0): Promise<Item> {
    const number = ++this.#requests;
    return new Promise((done) => {
      this.#listeners.set(`respond ${number}`, done);
      this.input({ kind: "request", server, request: number, ...request }, after);
    });
  }

  /** Sends a request as Twilio does. */
  post(server: number, address: string, fields: readonly (readonly [string, string])[] | Readonly<Record<string, string>>, { after = 0, by = token } = {}): Promise<Item> {
    const [to = ""] = address.split("#");
    const body = `${new URLSearchParams(fields as any)}`;
    return this.request(server, { method: "POST", url: to, headers: { "content-type": "application/x-www-form-urlencoded", ...signs(to, body, by) }, body }, after);
  }

  /** Opens a WebSocket, and returns its number. */
  connect(server: number, headers: unknown, heard: (item: Item) => void, closed: () => void): number {
    const socket = ++this.#sockets;
    this.#listeners.set(`send ${socket}`, heard);
    this.#listeners.set(`close ${socket}`, closed);
    this.input({ kind: "socket", server, socket, headers });
    return socket;
  }

  tell(id: string, fact: string, value: unknown): void {
    this.input({ kind: "tell", server: this.server, tell: this.#count("tell"), id, fact, value });
  }

  sid(prefix: string): string {
    return `${prefix}${String(++this.#calls).padStart(32, "0")}`;
  }
}

type Fields = Readonly<Record<string, string>>;

export interface Sound {
  readonly at: number;
  readonly who: "agent" | "twilio" | "caller" | "callee" | "-";
  readonly text: string;
}

/** One phone call, seen by Twilio. */
export class Call {
  readonly sid: string;
  readonly heard: Sound[] = [];
  /** Every response, with the name of the webhook. */
  readonly responses: { readonly name: string; readonly status: number; readonly body: string }[] = [];
  over = false;
  session: Session | undefined;
  /** What Twilio reports if the caller hangs up during a transfer. */
  #dialling: (() => Promise<unknown>) | undefined;
  readonly #stage: Stage;
  readonly #options: LineOptions;
  readonly #read: (xml: string) => readonly Verb[];

  constructor(stage: Stage, read: (xml: string) => readonly Verb[], options: LineOptions = {}) {
    this.#stage = stage;
    this.#read = read;
    this.#options = options;
    this.sid = stage.sid("CA");
  }

  get transcript(): string {
    return this.heard.map(({ who, text }) => `${who}: ${text}`).join("\n");
  }

  hear(who: Sound["who"], text: string): void {
    this.heard.push({ at: this.#stage.now - began, who, text: text.trim() });
  }

  get speed(): number {
    return this.#options.speed ?? 60;
  }

  /* What the caller does. */

  async ring(): Promise<void> {
    const { forwardedFrom } = this.#options;
    await this.#ask(`${url}/voice`, { CallStatus: "ringing", ...(forwardedFrom && { ForwardedFrom: forwardedFrom }) });
  }

  /** The caller says something. With `quietly`, Twilio doesn't take it as an interruption. */
  async says(text: string, { quietly = false } = {}): Promise<void> {
    this.hear("caller", text);
    const { session } = this;
    const words = text.split(" ");
    const time = text.length * this.speed;
    if (!quietly) session?.interrupt();
    if (words.length > 1) session?.tell({ type: "prompt", voicePrompt: words[0]!, lang: "en-US", last: false });
    if (words.length > 5) {
      await this.#stage.sleep(time / 2);
      session?.tell({ type: "prompt", voicePrompt: words.slice(0, words.length / 2).join(" "), lang: "en-US", last: false });
    }
    await this.#stage.sleep(words.length > 5 ? time / 2 : time);
    session?.tell({ type: "prompt", voicePrompt: text, lang: "en-US", last: true });
  }

  /** With `quietly`, Twilio doesn't take the key as an interruption. */
  async presses(keys: string, pause = 200, { quietly = false } = {}): Promise<void> {
    this.hear("caller", `(presses ${keys})`);
    for (const digit of keys) {
      this.session?.tell({ type: "dtmf", digit });
      if (!quietly) this.session?.interrupt();
      await this.#stage.sleep(pause);
    }
  }

  /** The caller hangs up. Twilio reports that with the `status` webhook and with the `action` of what was going on, in any order. */
  async hangsUp({ reports = ["action", "status"] }: { readonly reports?: readonly ("action" | "status")[] } = {}): Promise<void> {
    if (this.over) return;
    this.over = true;
    this.hear("-", "the caller hangs up");
    const { session } = this;
    this.session = undefined;
    session?.over();
    for (const report of reports) {
      if (report === "status") void this.post(`${url}/status`, { CallStatus: "completed" });
      else if (session === undefined) void this.#dialling?.();
      else void this.post(session.action, { CallStatus: "completed", SessionStatus: "completed", SessionDuration: "20" });
    }
  }

  /** The connection between Twilio and the server breaks. */
  drops(error = false): void {
    this.hear("-", "the connection breaks");
    this.session?.fails(error);
  }

  /* What Twilio does. */

  get server(): number {
    return this.#options.server?.() ?? this.#stage.server;
  }

  /** Calls a webhook, and returns its response. */
  async post(address: string, fields: Fields): Promise<string> {
    const { from = "+13125550100", to = "+13125550199", repeats, lag: after = 0, full = false } = this.#options;
    const more = full ? {
      AccountSid: "AC00000000000000000000000000000001", ApiVersion: "2010-04-01", Called: to, CalledCity: "", CalledCountry: "US", CalledState: "IL",
      Caller: from, CallerCity: "CHICAGO", CallerName: "O'NEIL & SONS", Direction: "inbound", FromCity: "CHICAGO", FromCountry: "US", FromZip: "", ToZip: "60601",
    } : {};
    const form = Object.entries({ CallSid: this.sid, CallStatus: "in-progress", From: from, To: to, ...more, ...fields });
    const send = async (tries: number, after: number): Promise<Item> => {
      const answer = await this.#stage.post(this.server, address, form, { after });
      this.responses.push({ name: new URL(address).pathname.split("/").at(-1)!, status: answer["status"], body: answer["body"] });
      return answer["status"] >= 500 && tries > 0 ? send(tries - 1, 0) : answer;
    };
    const tries = Number(/#rc=(\d)/.exec(address)?.[1] ?? 0);
    const first = send(tries, after);
    if (repeats !== undefined) void send(0, after + repeats);
    return (await first)["body"];
  }

  /** Calls a webhook and does what it says. */
  async #ask(address: string, fields: Fields): Promise<void> {
    for (const { name, text, attributes, children } of this.#read(await this.post(address, fields))) {
      if (this.over) return;
      switch (name) {
        case "Say":
          this.hear("twilio", text);
          await this.#stage.sleep(text.length * this.speed);
          break;
        case "Connect":
          return this.#connect(attributes["action"]!, children[0]!);
        case "Dial":
          return this.#dial(attributes, children[0]!);
        case "Record":
          return this.#record(attributes);
        case "Reject":
          this.over = true;
          return this.hear("-", "the call is rejected");
        case "Hangup":
          return this.#hangup();
      }
    }
    if (!this.over) await this.#hangup();
  }

  async #hangup(): Promise<void> {
    this.over = true;
    this.hear("-", "the call ends");
    await this.post(`${url}/status`, { CallStatus: "completed" });
  }

  async #connect(action: string, relay: Verb): Promise<void> {
    const { reports = "whole", twiceHeard = true, pause = 0, full = false } = this.#options;
    const fields = await new Promise<Fields | undefined>((done) => {
      this.session = new Session(this.#stage, this, { action, relay, reports, twiceHeard, pause, full, done });
    });
    if (fields === undefined || this.over) return;
    this.session = undefined;
    await this.#ask(action, { SessionId: "VX00000000000000000000000000000001", ...fields });
  }

  async #dial({ action, timeout }: Fields, number: Verb): Promise<void> {
    const { when, presses = [], talks = 5000 }: Callee = this.#options.callees?.[number.text] ?? { when: "no-answer" };
    this.hear("-", `ringing ${number.text}`);
    let bridged = false;
    this.#dialling = () => this.post(action!, { CallStatus: "completed", DialCallStatus: bridged ? "completed" : "canceled", DialBridged: String(bridged) });
    await this.#stage.sleep(when === "no-answer" ? Number(timeout) * 1000 : 2000);
    if (this.over) return;
    const picksUp = when === "answers" || when === "hangs up";
    const child = this.#stage.sid("CA");
    if (picksUp && await this.#screen(number.attributes["url"], child, [...presses], {}) && when === "answers") {
      this.hear("-", "the two are connected");
      bridged = true;
      await this.#stage.sleep(talks);
    }
    this.#dialling = undefined;
    if (!this.over) await this.#ask(action!, { DialCallSid: child, DialCallStatus: picksUp ? "completed" : when, DialBridged: String(bridged) });
  }

  /** Tells the person who picked up what the call is about. Resolves with whether to connect them. */
  async #screen(address: string | undefined, child: string, presses: string[], fields: Fields): Promise<boolean> {
    if (address === undefined) return true;
    const hear = async ({ text }: Verb): Promise<void> => {
      this.hear("callee", text);
      await this.#stage.sleep(text.length * this.speed);
    };
    for (const verb of this.#read(await this.post(address, { CallSid: child, ParentCallSid: this.sid, ...fields }))) {
      if (this.over || verb.name === "Hangup") return false;
      if (verb.name === "Say") await hear(verb);
      if (verb.name !== "Gather") continue;
      for (const said of verb.children) await hear(said);
      const key = presses.shift();
      if (key !== undefined) return this.#screen(verb.attributes["action"], child, [], { Digits: key });
      await this.#stage.sleep(5000);
    }
    return !this.over;
  }

  async #record({ action, recordingStatusCallback }: Fields): Promise<void> {
    const { message = "Please call me back." } = this.#options;
    this.hear("-", "(a tone)");
    this.hear("caller", message);
    await this.#stage.sleep(message.length * this.speed);
    const recording = { RecordingSid: this.#stage.sid("RE"), RecordingUrl: `https://api.twilio.com/recordings/${this.sid}`, RecordingDuration: "4" };
    await this.#ask(action!, recording);
    await this.post(recordingStatusCallback!, { ...recording, RecordingStatus: "completed" });
  }
}

/** An element of TwiML. */
export interface Verb {
  readonly name: string;
  readonly attributes: Fields;
  readonly children: readonly Verb[];
  readonly text: string;
}

interface SessionOptions {
  readonly action: string;
  readonly relay: Verb;
  readonly reports: NonNullable<LineOptions["reports"]>;
  readonly twiceHeard: boolean;
  readonly pause: number;
  readonly full: boolean;
  /** Called when the session is over, unless the caller has hung up. */
  readonly done: (fields: Fields) => void;
}

/** One session of ConversationRelay. It plays what it's sent, one text after another. */
export class Session {
  readonly action: string;
  readonly socket: number;
  readonly #stage: Stage;
  readonly #call: Call;
  readonly #options: SessionOptions;
  #open = true;
  /** The texts to play, with the number of the utterance that they're part of. */
  #queue: { readonly text: string; readonly part: number; readonly interruptible: boolean }[] = [];
  #part = 0;
  /** What was played of an utterance. */
  #before = { part: 0, text: "" };
  #playing: { readonly since: number; readonly cancel: () => void } | undefined;

  constructor(stage: Stage, call: Call, options: SessionOptions) {
    this.#stage = stage;
    this.#call = call;
    this.#options = options;
    this.action = options.action;
    const { relay: { attributes, children }, pause, full } = options;
    const address = attributes["url"]!;
    this.socket = stage.connect(call.server, signs(address), (item) => this.#receives(item["data"]), () => this.#ends({ SessionStatus: "failed" }));
    const customParameters = Object.fromEntries(children.filter(({ name }) => name === "Parameter").map(({ attributes: a }) => [a["name"]!, a["value"]!]));
    this.tell({ type: "setup", ...(full && { sessionId: "VX1", accountSid: "AC1", from: "+13125550100", to: "+13125550199", direction: "inbound", callType: "PSTN" }), callSid: call.sid, customParameters }, pause);
  }

  /** Sends a message to the server. */
  tell(frame: unknown, after = 0): void {
    this.raw(JSON.stringify(frame), after);
  }

  raw(data: string, after = 0): void {
    if (!this.#open) return;
    if (after === 0) this.#stage.input({ kind: "frame", socket: this.socket, data });
    else this.#stage.at(this.#stage.now + after, () => this.raw(data));
  }

  #receives(data: string): void {
    if (!this.#open) return;
    const message = JSON.parse(data);
    if (message.type === "end") return this.#ends({ SessionStatus: "ended", HandoffData: message.handoffData });
    if (message.type !== "text") return;
    if (message.token !== "") this.#queue.push({ text: message.token, part: this.#part, interruptible: message.interruptible !== false });
    if (message.last) this.#part++;
    this.#play();
  }

  #play(): void {
    const [next] = this.#queue;
    if (next === undefined || this.#playing !== undefined) return;
    const { speed } = this.#call;
    const { reports } = this.#options;
    const { text, part } = next;
    const before = this.#before.part === part ? this.#before.text : "";
    const since = this.#stage.now;
    const cancels: (() => void)[] = [];
    if (reports === "words" || reports === "total") {
      const parts = text.split(/(?<=\s)/);
      let length = 0;
      for (const words of parts.slice(0, -1)) {
        length += words.length;
        const value = reports === "total" ? before + text.slice(0, length) : words;
        cancels.push(this.#stage.at(since + length * speed, () => this.#played(value)));
      }
      cancels.push(this.#stage.at(since + text.length * speed, () => done(reports === "total" ? before + text : parts.at(-1)!)));
    } else {
      const value = reports === "bare" ? text.replace(/[^\p{L}\p{N}]+$/u, "") : text;
      cancels.push(this.#stage.at(since + text.length * speed, () => done(value)));
    }
    const done = (value: string) => {
      this.#playing = undefined;
      this.#queue.shift();
      this.#call.hear("agent", text);
      this.#played(value);
      this.#before = { part, text: before + text };
      this.#play();
    };
    this.#playing = { since, cancel: () => cancels.forEach((cancel) => cancel()) };
  }

  #played(value: string): void {
    const { reports } = this.#options;
    if (reports !== "never") this.tell({ type: "info", name: "tokensPlayed", value }, reports === "late" ? 700 : 0);
  }

  /** The caller makes a sound. If that interrupts the agent, the rest of what it was going to say isn't played. */
  interrupt(): void {
    const [next] = this.#queue;
    if (next === undefined || !next.interruptible) return;
    const heard = this.#stop();
    if (this.#options.twiceHeard) this.#played(heard);
    this.tell({ type: "interrupt", utteranceUntilInterrupt: heard, durationUntilInterruptMs: "460" });
  }

  #stop(): string {
    const [next] = this.#queue;
    let heard = "";
    if (next !== undefined && this.#playing !== undefined) {
      this.#playing.cancel();
      heard = next.text.slice(0, Math.floor((this.#stage.now - this.#playing.since) / this.#call.speed));
      if (heard !== "") this.#call.hear("agent", `${heard} …`);
    }
    this.#playing = undefined;
    this.#queue = [];
    return heard;
  }

  /** Ends the session because the call is over. */
  over(): void {
    this.#stop();
    this.#closed(false);
  }

  fails(error: boolean): void {
    if (this.#open) this.#ends({ SessionStatus: "failed", ErrorCode: "64105" }, error);
  }

  #ends(fields: Fields, error = false): void {
    if (!this.#open) return;
    this.#stop();
    this.#closed(error);
    this.#options.done(fields);
  }

  #closed(error: boolean): void {
    if (!this.#open) return;
    this.#open = false;
    this.#stage.input({ kind: "closed", socket: this.socket, ...(error && { error }) });
  }
}
