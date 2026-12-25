import { readdirSync, readFileSync } from "node:fs";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { extname } from "node:path";
import type { Source } from "../project.ts";
import type { Report } from "./messages.ts";
import { type Event, Session } from "./session.ts";

const page = new URL("../../../templates/dev/", import.meta.url);
const types: Readonly<Record<string, string>> = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".svg": "image/svg+xml" };

/** The longest report, in characters. */
const longest = 20_000;

/** Creates the server for the page and its conversations. It has to listen on 127.0.0.1, and only accepts requests from its own
 * page. */
export function serverFor(sources: readonly Source[]): Server {
  const sessions = new Map<string, Session>();
  const files = new Set(readdirSync(page));

  /** Opens a session, and closes it when the page disconnects. */
  const listen = (name: string, request: IncomingMessage, response: ServerResponse): void => {
    const source = sources.find((s) => s.name === name) ?? sources[0]!;
    response.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-store" });
    const send = (event: Event): void => void response.write(`data: ${JSON.stringify(event)}\n\n`);
    const session = new Session(source, send);
    sessions.set(session.id, session);
    request.on("close", () => {
      session.close();
      sessions.delete(session.id);
    });
  };

  /** Passes a report on to its session. Resolves with the status code. */
  const report = async (request: IncomingMessage): Promise<number> => {
    let body = "";
    try {
      for await (const chunk of request.setEncoding("utf8")) if ((body += chunk as string).length > longest) return 413;
      const { talk, run, ...rest } = JSON.parse(body) as Report & { talk: string; run: number };
      sessions.get(talk)?.report(run, rest);
      return 204;
    } catch {
      return 400; // It isn't JSON, or the page was closed before all of it was sent.
    }
  };

  return createServer((request, response) => {
    if (!isOurs(request)) return void response.writeHead(403).end("This page can only be opened on the computer it runs on.");
    const { pathname, searchParams } = URL.parse(request.url ?? "", "http://localhost") ?? new URL("http://localhost/none");
    const file = pathname === "/" ? "index.html" : pathname.slice(1);
    if (request.method === "POST" && pathname === "/report") void report(request).then((status) => response.writeHead(status, { connection: status === 413 ? "close" : "keep-alive" }).end());
    else if (request.method !== "GET") response.writeHead(405).end();
    else if (pathname === "/agents") response.writeHead(200, { "content-type": "application/json", "cache-control": "no-store" }).end(JSON.stringify(sources.map((s) => s.name)));
    else if (pathname === "/talk") listen(searchParams.get("agent") ?? "", request, response);
    else if (files.has(file)) response.writeHead(200, { "content-type": `${types[extname(file)] ?? "text/plain"}; charset=utf-8`, ...guards }).end(readFileSync(new URL(file, page)));
    else response.writeHead(404).end();
  });
}

/** Headers for the files of the page. It can only load files from this server, and no other page can show it in a frame. */
const guards = {
  "cache-control": "no-store",
  "content-security-policy": "default-src 'self'; img-src 'self' data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  "referrer-policy": "no-referrer",
  "x-content-type-options": "nosniff",
};

/** Whether a request comes from our own page. Other websites in the same browser must not be able to talk to the agent, even if
 * they let their domain point to 127.0.0.1. */
function isOurs({ headers, socket }: IncomingMessage): boolean {
  const { host = "", origin, "sec-fetch-site": site = "none" } = headers;
  const port = String(socket.localPort);
  const known = ["localhost", "127.0.0.1"].map((name) => (port === "80" ? name : `${name}:${port}`));
  return known.includes(host) && (site === "same-origin" || site === "none") && (origin === undefined || origin === `http://${host}`);
}
