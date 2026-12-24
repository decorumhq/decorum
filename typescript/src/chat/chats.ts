import type { Agent } from "../define.ts";
import { type About, versionOf } from "../store.ts";
import { type Beginning, type Hosting, LiveChat } from "./live.ts";
import { Refusal } from "./requests.ts";

/** The chats of an agent. The ones in use are in this server's memory. The store has all of them. */
export class Chats {
  readonly #agent: Agent;
  readonly #host: Hosting;
  readonly #version: Promise<string>;
  readonly #live = new Map<string, Promise<LiveChat>>();

  constructor(agent: Agent, host: Omit<Hosting, "onLeave">) {
    this.#agent = agent;
    this.#version = versionOf(agent);
    this.#host = { ...host, onLeave: ({ id }) => void this.#live.delete(id) };
  }

  /** Creates a new chat. Its log is still empty. */
  async create(beginning: Beginning, metadata: unknown): Promise<LiveChat> {
    const id = crypto.randomUUID().replaceAll("-", "");
    const { given: _, language: __, ...settings } = beginning; // These two end up in the log.
    const about: About = { agent: await this.#version, settings, ...(metadata !== undefined && { metadata }) };
    await this.#host.store.create(id, about);
    const chat = new LiveChat(this.#agent, id, { about, log: [] }, this.#host, beginning);
    this.#live.set(id, Promise.resolve(chat));
    return chat;
  }

  /** Finds a chat. If it isn't in memory, it's loaded from the store and continues on this server. */
  find(id: string): Promise<LiveChat> {
    const known = this.#live.get(id);
    if (known !== undefined) return known;
    const loading = this.#load(id);
    this.#live.set(id, loading);
    loading.catch(() => this.#live.delete(id));
    return loading;
  }

  async #load(id: string): Promise<LiveChat> {
    const stored = await this.#host.store.load(id);
    if (stored === undefined || stored.log.length === 0) throw new Refusal(404, "not_found", "This chat doesn't exist.");
    if (stored.about.agent !== await this.#version) {
      throw new Refusal(410, "changed", "The agent has changed since this chat started. Start a new one.");
    }
    return new LiveChat(this.#agent, id, stored, this.#host);
  }
}
