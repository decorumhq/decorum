import { useState, useSyncExternalStore } from "react";
import { type Actions, type Client, connect, type ConnectOptions, type Snapshot } from "./client.ts";

export type { ConnectOptions, Message, Snapshot } from "./client.ts";

/** What `useConversation` returns: the current state of the chat, and what the user can do. */
export interface UsedConversation extends Snapshot, Actions {
  /** The client itself, for what isn't part of the snapshot, such as `client.seen` and `client.id`. */
  readonly client: Client;
}

/**
 * Connects a component to a chat for as long as it's mounted. The options are only read when it mounts. To start a new
 * conversation, give the component another `key`.
 */
export function useConversation(options: ConnectOptions): UsedConversation {
  const [client] = useState(() => connect(options));
  const now = useSyncExternalStore(client.subscribe, client.snapshot, client.snapshot);
  const { send, press, speak, end, show } = client;
  return { ...now, send, press, speak, end, show, client };
}
