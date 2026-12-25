import { Conversation, type ConversationOptions, type Entry, replay } from "../conversation.ts";
import * as core from "../core/index.ts";
import type { Agent } from "../define.ts";
import { Elsewhere, Journal } from "../journal.ts";
import { among } from "../languages.ts";
import { same } from "../remote.ts";
import type { TransferOptions } from "../transfer.ts";
import { onLine, type Refusal } from "./acts.ts";
import { Dialling, hungUp, refusalIn } from "./dialling.ts";
import type { Beginning, Caller, EndReason, Host } from "./host.ts";
import { Relay } from "./relay.ts";
import * as twiml from "./twiml.ts";
import type { Element } from "./xml.ts";

/** We give up after this many failed model calls in a row. The engine hands over to a person after the same number. */
const losses = 4;
/** How long after its time limit a call is ended in any case, even if a transfer or an act hasn't finished, in milliseconds. */
const forever = 3 * 60 * 60_000;

/** One phone call, from the first ring until the last act has finished. A relay can break, or end because of a transfer. The
 * next relay then continues the same conversation. */
export class Call {
  readonly caller: Caller;
  readonly #host: Host;
  readonly #talk: Conversation;
  readonly #journal: Journal;
  /** The `given` values that the conversation begins with. */
  readonly #given: Record<string, unknown>;
  readonly #language: string | undefined;
  /** The code of the language that Twilio is set to now. */
  #tuned: string | undefined;
  /** When the call reaches its time limit. */
  readonly #due: number;
  readonly #timers: (() => void)[] = [];
  /** The current relay. Before the first connection, it's one that sends nothing. After a connection has ended, it's closed. */
  #relay: Relay;
  /** The secret that the next WebSocket has to send, so that nobody else can speak for the caller. */
  #secret: string | undefined;
  /** How many times in a row we've connected the caller without them hearing anything. */
  #vain = 0;
  #dialling: Dialling | undefined;
  /** Resolves when no transfer is in progress anymore. */
  #free: Promise<unknown> = Promise.resolve();
  /** Passes on the result of a failed transfer. Called once the caller can hear us again, or has hung up. */
  #news: (() => void) | undefined;
  #reason: EndReason | undefined;
  #ended = false;
  /** The log can't be stored anymore, so nothing more is said or done. */
  #broken = false;

  constructor(agent: Agent, caller: Caller, host: Host, { log = [], transferring = false, given, ...options }: Beginning = {}) {
    this.caller = caller;
    this.#host = host;
    this.#given = { ...given };
    this.#language = options.language ?? agent.options.languages?.[0];
    this.#relay = new Relay(() => {}, host);
    const { model, reader, clock, onError } = host;
    this.#journal = new Journal({
      store: host.store, id: caller.id, clock, stored: log.length, onError: (error) => onError(error, "storing a call"),
    });
    const phoned = onLine(agent, {
      dial: (transfer) => this.#dial(transfer),
      left: (key) => replay(this.#talk.spec, log).runs.some((run) => key === `${caller.id}-${run.id}`),
      transfer: transferring ? this.#transferred() : undefined,
    });
    const talking: ConversationOptions = {
      ...options, given: this.#given, id: caller.id, model, ...(reader && { reader }), clock, onError,
      output: {
        pace: this.#relay.pace,
        say: (id, text) => this.#relay.say(id, text),
        close: (id) => this.#relay.close(id),
        hush: () => this.#relay.hush(),
        leave: () => this.#relay.leave(),
        handoff: () => this.#relay.handoff(),
      },
      ready: this.#journal.written,
      onStep: (entry, state) => {
        this.#journal.keep(entry);
        queueMicrotask(() => this.#stepped(entry, state)); // After the rest of the step.
      },
    };
    this.#talk = log.length === 0 ? new Conversation(phoned, talking) : Conversation.resume(phoned, log, talking);
    this.#relay.attach(this.#talk);
    this.#disconnect();
    if (log.length > 0) this.#talk.interrupted();
    this.#due = (log[0]?.time ?? clock.now()) + host.longest;
    if (this.#talk.state.gone !== null) this.#reason = "gone";
    // If there was nothing left to do at the end of the log, another server has already reported the end of the call.
    this.#ended = !transferring && finished(this.#talk.spec, replay(this.#talk.spec, log));
    if (!this.#ended) this.#timers.push(clock.at(this.#due, () => this.#stop()), clock.at(this.#due + forever, () => this.#end()));
  }

  get #over(): boolean {
    return this.#talk.state.over;
  }

  /** Whether a transfer or an act is in progress. The call isn't over until it has finished. */
  get #working(): boolean {
    if (this.#broken) return false;
    return this.#dialling !== undefined || this.#talk.state.runs.some((run) => core.agentIsAct(this.#talk.spec, run.fact));
  }

  /** Sets a `given` fact. `undefined` takes it back. */
  tell(fact: string, value: unknown): void {
    if (this.#talk.log.length === 0) this.#given[fact] = value;
    else this.#talk.tell(fact, value);
  }

  /** Whether another call is this one's transfer, forwarded back to our number by the phone we called. */
  returnsAs(other: Caller): boolean {
    return this.#dialling?.returnsAs(other) ?? false;
  }

  /** Connects the caller to the agent. If that has just failed twice, or if the log can't be stored, the call fails instead. */
  connect(): Element[] {
    if (this.#vain === 2 || this.#broken) return this.#fail();
    this.#vain++;
    this.#secret = crypto.randomUUID();
    const { languages, hints, socketUrl } = this.#host;
    const [first, ...others] = languages.toSorted((a, b) => Number(b.code === this.#code) - Number(a.code === this.#code));
    this.#tuned = first!.code;
    return [twiml.connect({ languages: [first!, ...others], hints, url: socketUrl, action: this.#next(), parameters: { secret: this.#secret } })];
  }

  /** Twilio's code for the language that the caller speaks now. */
  get #code(): string | undefined {
    return among(this.#host.languages.map(({ code }) => code), this.#talk.language ?? this.#language);
  }

  #tune(): void {
    const code = this.#code;
    if (code === undefined || code === this.#tuned || !this.#relay.open) return;
    this.#tuned = code;
    this.#relay.language(code);
  }

  /** Called when a WebSocket has connected. Returns its relay, or `undefined` if the secret is wrong or was used before. */
  open(secret: unknown, send: (message: string) => void): Relay | undefined {
    if (typeof secret !== "string" || this.#secret === undefined || !same(secret, this.#secret)) return undefined;
    this.#secret = undefined;
    this.#relay = new Relay(send, this.#host);
    this.#relay.attach(this.#talk);
    this.#tune();
    if (this.#talk.ended) this.#relay.leave();
    else if (this.#dialling !== undefined) this.#relay.end({ reason: "transfer" });
    else if (this.#talk.log.length === 0) this.#begin();
    else if (this.#news !== undefined) this.#news();
    else this.#talk.said(""); // While nobody was connected, the engine waited as if the caller were talking. This ends the wait.
    this.#news = undefined;
    if (this.#host.clock.now() >= this.#due) this.#stop();
    return this.#relay;
  }

  /** Called when a relay or a transfer has ended. Returns what Twilio should do next. */
  next(form: URLSearchParams): Element[] {
    this.#disconnect();
    if (form.has("DialCallStatus")) return this.#dialled(form);
    if (form.get("CallStatus") === "completed") {
      this.gone();
      return [];
    }
    const dial = this.#dialling?.ring(this.#next());
    if (dial !== undefined) return [dial];
    if (this.#reason === "failed") return this.#fail();
    return this.#talk.ended ? [twiml.hangup()] : this.connect();
  }

  /** Called when the person we're transferring to has picked up, and again with their `key` if they had to press one. */
  screen(key: string | null): Element[] {
    return this.#dialling?.screen(key) ?? [twiml.hangup()];
  }

  /** Called when the caller has hung up. What they said last still counts, and an act that's running can finish. */
  gone(): void {
    const dialling = this.#dialling;
    this.#dialling = undefined;
    this.#reason ??= dialling?.taken ? "transferred" : "gone";
    dialling?.settle(dialling.taken ? undefined : hungUp);
    this.#news?.();
    this.#news = undefined;
    // If the log can't be stored, nothing more is done. If the conversation never began, there's nothing to do.
    if (this.#broken || this.#talk.log.length === 0) void this.#talk.end({ atOnce: true });
    this.#relay.hungUp();
    this.#check();
  }

  /** Closes the relay, because the caller can't hear us anymore. */
  #disconnect(): void {
    if (this.#talk.log.length > 0) this.#relay.closed();
  }

  /** The URL where Twilio asks what to do next. It's different every time, so that we notice when a request is repeated. */
  #next(): string {
    return this.#host.at("next", { step: crypto.randomUUID() });
  }

  #begin(): void {
    try {
      this.#talk.begin();
    } catch (error) {
      // What `start` returned doesn't fit the agent.
      this.#host.onError(error, "starting a call");
      this.#reason = "failed";
      this.#relay.end({ reason: "failed" });
    }
  }

  /** Registers a transfer, and resolves when it's over. Without `transfer`, it's one that another server has started. */
  #transferred(transfer?: TransferOptions): Promise<Refusal> {
    return new Promise((settle) => {
      this.#dialling = new Dialling(this.caller, this.#host, settle, transfer);
      this.#host.transfers.add(this);
    });
  }

  /** Transfers the caller. If two acts want to do that at the same time, the second one waits for the first. */
  #dial(transfer: TransferOptions): Promise<Refusal> {
    const refusal = this.#free.then(() => {
      if (this.#talk.ended) return hungUp;
      const over = this.#transferred(transfer);
      this.#relay.end({ reason: "transfer" });
      return over;
    });
    this.#free = refusal;
    return refusal;
  }

  #dialled(form: URLSearchParams): Element[] {
    const dialling = this.#dialling;
    this.#dialling = undefined;
    if (form.get("DialBridged") === "true") {
      this.#reason ??= "transferred";
      dialling?.settle(undefined);
      void this.#talk.end();
      this.#check();
      return [twiml.hangup()];
    }
    if (this.#talk.state.gone !== null) return [twiml.hangup()];
    const refusal = refusalIn(form);
    // If something else went wrong, the act may not be waiting for this anymore.
    if (dialling !== undefined && this.#working) this.#news = () => dialling.settle(refusal);
    return this.#over ? this.#fail() : this.connect();
  }

  #fail(): Element[] {
    this.#reason = "failed";
    this.gone();
    return this.#host.failure();
  }

  #stepped({ event }: Entry, state: core.State): void {
    this.#journal.written().catch((error: unknown) => this.#unstored(error));
    this.#tune();
    if (event.kind === "heard") this.#vain = 0;
    // The caller can't hear us, for example during a transfer. The engine waits with anything new, as if they were talking.
    if (!this.#relay.open && !this.#talk.state.person) this.#talk.speaking();
    if (state.out.some((effect) => effect.kind === "handoff")) void this.#transferred(this.#host.person);
    if (state.out.some((effect) => effect.kind === "leave")) {
      // The last check-in is the goodbye.
      this.#reason ??= state.nudged > this.#talk.spec.pace.nudges ? "quiet" : "done";
    }
    if (state.lost >= losses && !this.#talk.ended && this.#reason === undefined) {
      this.#reason = "failed";
      void this.#talk.quiet().then(() => this.#relay.end({ reason: "failed" }));
    }
    this.#check();
  }

  /** The log couldn't be stored. Another server couldn't know what has happened since, so the call stops here. */
  #unstored(error: unknown): void {
    if (this.#ended || this.#broken) return;
    this.#broken = true;
    if (!(error instanceof Elsewhere)) {
      if (this.#talk.state.gone !== null) void this.#talk.end({ atOnce: true });
      // If a transfer is in progress, the other person can still take the call.
      if (this.#dialling === undefined) this.#reason ??= "failed";
      this.#relay.end({ reason: "failed" });
      return this.#check();
    }
    this.#ended = true;
    this.#close();
    // If the caller is still on the line, Twilio asks what to do next, and the server that has the call now continues it.
    this.#relay.end({ reason: "elsewhere" });
    this.#host.onLeave(this.caller.id);
  }

  /** The call has reached its time limit, so the agent says goodbye. A transfer isn't cut short. */
  #stop(): void {
    if (this.#talk.ended || this.#dialling !== undefined) return;
    this.#reason ??= "limit";
    const { goodbye } = this.#host;
    this.#talk.finish(typeof goodbye === "string" ? goodbye : goodbye[this.#talk.language ?? ""] ?? Object.values(goodbye)[0]!);
  }

  /** Ends the call if no work is left and the log is stored. If another server has taken over the call, that server has to end
   * it. */
  #check(): void {
    if (!this.#over || this.#working) return;
    if (this.#broken) this.#end();
    else this.#journal.written().then(() => this.#end(), () => {});
  }

  #end(): void {
    if (this.#ended) return;
    this.#ended = true;
    this.#close();
    this.#host.onEnd({ caller: this.caller, reason: this.#reason ?? "failed", seconds: talked(this.#talk), talk: this.#talk });
  }

  #close(): void {
    for (const cancel of this.#timers) cancel();
    this.#host.transfers.delete(this);
    void this.#talk.end({ atOnce: true });
  }
}

/** Whether the conversation is over and no act is running. */
const finished = (spec: core.Agent, { over, runs }: core.State): boolean => over && !runs.some((run) => core.agentIsAct(spec, run.fact));

/** How long the caller and the agent talked, in seconds, until one of them left. If the call was transferred, only the time
 * before the transfer counts. */
function talked({ spec, log }: Conversation): number {
  let state = core.makeState({});
  const last = log.find(({ time, event }) => {
    state = core.step(spec, time, event, state);
    return state.over || state.gone !== null;
  }) ?? log.at(-1);
  if (last === undefined) return 0;
  const transfer = state.runs.find((run) => core.agentIsAway(spec, run.fact));
  return Math.round(((transfer?.since ?? last.time) - log[0]!.time) / 1000);
}
