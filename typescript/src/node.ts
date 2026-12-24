import { mkdir, open, readFile } from "node:fs/promises";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { join } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { Entry } from "./conversation.ts";
import type { About, Store } from "./store.ts";

/* What you need to run a handler for web requests on Node without a framework: a server, and a store for chats. */

export interface ListenOptions {
  /** The address to listen on. Defaults to all of them. With `127.0.0.1`, only this machine can connect. */
  readonly host?: string;
  /** Set this if the server is behind your own proxy, and the proxy adds the address of the sender to `X-Forwarded-For`. */
  readonly proxy?: boolean;
}

/** The address that each request came from. */
const senders = new WeakMap<Request, string>();

/** Returns the network address that a request to `listen` came from. Many people can share the same address. */
export const addressOf = (request: Request): string | undefined => senders.get(request);

/**
 * Starts a server for a handler that takes a `Request` and returns a `Response`, such as the one from `chat`. Resolves
 * when the server accepts connections. Responses are streamed as they come in, and `request.signal` is aborted when the
 * client disconnects.
 */
export function listen(
  handler: (request: Request) => Response | Promise<Response>, port: number, { host, proxy = false }: ListenOptions = {},
): Promise<Server> {
  const server = createServer((incoming, outgoing) => {
    answer(handler, proxy, incoming, outgoing).catch((error: unknown) => {
      if (outgoing.destroyed) return; // The client has disconnected.
      console.error("decorum: error while answering a request:", error);
      if (outgoing.headersSent) return void outgoing.destroy();
      outgoing.writeHead(500, { "content-type": "application/json" });
      outgoing.end(JSON.stringify({ error: { code: "failed", message: "Something went wrong." } }));
    });
  });
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, host, () => resolve(server));
  });
}

async function answer(
  handler: (request: Request) => Response | Promise<Response>, proxy: boolean, incoming: IncomingMessage, outgoing: ServerResponse,
): Promise<void> {
  const gone = new AbortController();
  outgoing.once("close", () => gone.abort());
  const { method = "GET", url = "/" } = incoming;
  const address = `http://${incoming.headers.host}`;
  if (!URL.canParse(url, address)) return void outgoing.writeHead(400).end();
  const headers = new Headers();
  for (const [name, values] of Object.entries(incoming.headersDistinct)) for (const value of values ?? []) headers.append(name, value);
  const bare = method === "GET" || method === "HEAD";
  const request = new Request(new URL(url, address), {
    method, headers, signal: gone.signal, ...(!bare && { body: Readable.toWeb(incoming) as ReadableStream, duplex: "half" as const }),
  });
  // The last address is the one that the proxy saw. The ones before it come from the sender and can be made up.
  const sender = proxy ? headers.get("x-forwarded-for")?.split(",").at(-1)?.trim() : incoming.socket.remoteAddress;
  if (sender) senders.set(request, sender);

  const response = await handler(request);
  if (outgoing.destroyed) { // The client has already disconnected, so a stream has to be stopped.
    await response.body?.cancel();
    return;
  }
  outgoing.writeHead(response.status, [...response.headers].flat());
  outgoing.flushHeaders();
  if (response.body === null) return void outgoing.end();
  await pipeline(Readable.fromWeb(response.body as Parameters<typeof Readable.fromWeb>[0]), outgoing);
}

/**
 * A store that writes each chat to its own file in `folder`, for a single server with its own disk. The first line of a file
 * is the `About` of the chat, and every other line is a log entry. Ids can only contain letters and digits. Files are never
 * deleted, so you have to do that yourself.
 */
export function fileStore(folder: string): Store {
  const pathOf = (id: string): string => {
    if (!/^[A-Za-z0-9]{1,64}$/.test(id)) throw new Error("decorum: a chat id can only contain letters and digits, and at most 64 of them");
    return join(folder, `${id}.jsonl`);
  };
  /** Reads the complete lines of a file. After a crash, there may be half a line at the end, which is left out. */
  const written = async (id: string): Promise<{ lines: string[]; size: number } | undefined> => {
    try {
      const bytes = await readFile(pathOf(id));
      const size = bytes.lastIndexOf("\n") + 1;
      return { lines: bytes.toString("utf8", 0, size).split("\n").slice(0, -1), size };
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return undefined;
      throw error;
    }
  };
  /** Writes lines after the first `size` bytes, and waits until they're on the disk. */
  const write = async (id: string, flags: "a" | "ax", size: number, lines: readonly unknown[]): Promise<void> => {
    const file = await open(pathOf(id), flags, 0o600);
    try {
      await file.truncate(size);
      await file.writeFile(lines.map((line) => `${JSON.stringify(line)}\n`).join(""));
      await file.sync();
    } finally {
      await file.close();
    }
  };
  return {
    async create(id, about) {
      await mkdir(folder, { recursive: true });
      await write(id, "ax", 0, [about]);
    },
    async append(id, entries, from) {
      const file = await written(id);
      if (file === undefined || file.lines.length - 1 !== from) return false;
      await write(id, "a", file.size, entries);
      return true;
    },
    async load(id) {
      const file = await written(id);
      const [about, ...log] = file?.lines ?? [];
      if (about === undefined) return undefined;
      return { about: JSON.parse(about) as About, log: log.map((line) => JSON.parse(line) as Entry) };
    },
  };
}
