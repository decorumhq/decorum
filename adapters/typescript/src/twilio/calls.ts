import type { Agent } from "../define.ts";
import { versionOf } from "../store.ts";
import { Call } from "./call.ts";
import type { Beginning, Caller, Host } from "./host.ts";

/** How long an ended call stays in memory, in case Twilio still sends a request about it. */
const hour = 60 * 60_000;

/** The calls of an agent. The ones in memory are handled by this server. The store has all of them. */
export class Calls {
  readonly #agent: Agent;
  readonly #host: Host;
  readonly #version: Promise<string>;
  readonly #here = new Map<string, Promise<Call | undefined>>();
  /** Ended calls, oldest first. */
  readonly #over: { readonly id: string; readonly since: number }[] = [];

  constructor(agent: Agent, host: Omit<Host, "onLeave" | "transfers">) {
    this.#agent = agent;
    this.#version = versionOf(agent);
    this.#host = {
      ...host,
      transfers: new Set(),
      onEnd: (ended) => {
        this.#over.push({ id: ended.caller.id, since: host.clock.now() });
        host.onEnd(ended);
      },
      onLeave: (id) => void this.#here.delete(id),
    };
  }

  /** Creates a new call. Its log is still empty. */
  async create(caller: Caller, beginning: Beginning): Promise<Call> {
    while (this.#over[0] !== undefined && this.#over[0].since + hour < this.#host.clock.now()) this.#here.delete(this.#over.shift()!.id);
    const { given: _, language: __, ...settings } = beginning; // These two end up in the log.
    await this.#host.store.create(caller.id, { agent: await this.#version, settings, metadata: caller });
    const call = new Call(this.#agent, caller, this.#host, beginning);
    this.#here.set(caller.id, Promise.resolve(call));
    return call;
  }

  /** Whether an incoming call is one of our own transfers, forwarded back to our number by the phone we called. */
  isOurs(caller: Caller): boolean {
    return [...this.#host.transfers].some((call) => call.returnsAs(caller));
  }

  /** Finds a call. If it isn't in memory, it's loaded from the store and continues on this server. Set `transferring` if Twilio's
   * request is about a transfer. */
  find(id: string, transferring = false): Promise<Call | undefined> {
    const known = this.#here.get(id);
    if (known !== undefined) return known;
    const loading = this.#load(id, transferring);
    this.#here.set(id, loading);
    loading.then((call) => call ?? this.#here.delete(id), () => this.#here.delete(id));
    return loading;
  }

  async #load(id: string, transferring: boolean): Promise<Call | undefined> {
    const stored = await this.#host.store.load(id);
    // Without a log, the conversation hadn't begun, and the values it should have begun with are lost.
    if (stored === undefined || stored.log.length === 0) return undefined;
    // A log only works with the agent it was written with. Otherwise a yes could end up counting for something else.
    if (stored.about.agent !== await this.#version) throw new Error("the agent has changed since this call started, so the call can't continue");
    return new Call(this.#agent, stored.about.metadata as Caller, this.#host, { ...stored.about.settings, log: stored.log, transferring });
  }
}
