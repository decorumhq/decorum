import type { ConversationOptions, Entry } from "./conversation.ts";
import type { Agent } from "./define.ts";

/** What's stored for a conversation besides its log. */
export interface About {
  /** Identifies the configuration that the agent had. */
  readonly agent?: string;
  /** The options that were set for this conversation, such as a different opening. */
  readonly settings?: Settings;
  /** Your application's own data for it, such as the page or the phone number that the user came from. */
  readonly metadata?: unknown;
}

/** What a server needs besides the agent and the log to continue the conversation in the same way. */
export type Settings = Pick<ConversationOptions, "opening" | "without" | "today" | "timeZone">;

export interface Stored {
  readonly about: About;
  readonly log: readonly Entry[];
}

/** Where conversations are stored, so that they can continue if a server goes down. Everything is plain JSON. If a method
 * throws, it's unknown whether anything was written. */
export interface Store {
  create(id: string, about: About): Promise<void>;
  /**
   * Adds entries to a log that has `from` entries so far. If it has a different number, another server has continued the
   * conversation. In that case, write nothing and return `false`. Only return `true` when the entries would survive a
   * crash, because what follows from them goes out right after that. Write all of the entries or none.
   */
  append(id: string, entries: readonly Entry[], from: number): Promise<boolean>;
  load(id: string): Promise<Stored | undefined>;
}

/** @internal A hash that identifies a configuration. A log is only valid for the agent it was written with, because
 * otherwise something the user said yes to could turn into something else. */
export async function versionOf({ spec }: Agent): Promise<string> {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(spec)));
  return [...new Uint8Array(hash)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

const day = 24 * 60 * 60_000;

/** Stores conversations in memory for a day. They're lost when the server stops. */
export function memoryStore({ now = Date.now }: { readonly now?: () => number } = {}): Store {
  const all = new Map<string, { readonly about: About; readonly log: Entry[]; readonly since: number }>();
  return {
    async create(id, about) {
      for (const [old, { since }] of all) {
        if (now() - since < day) break; // The oldest ones come first.
        all.delete(old);
      }
      all.set(id, { about, log: [], since: now() });
    },
    async append(id, entries, from) {
      const one = all.get(id);
      if (one?.log.length !== from) return false;
      one.log.push(...entries);
      return true;
    },
    async load(id) {
      const one = all.get(id);
      return one && { about: one.about, log: [...one.log] };
    },
  };
}
