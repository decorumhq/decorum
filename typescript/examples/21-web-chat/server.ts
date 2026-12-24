/* A web page with a chat. Run `node examples/21-web-chat/server.ts`, then open http://localhost:7367. */

import { randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";
import { stripTypeScriptTypes } from "node:module";
import { chat } from "../../src/chat/index.ts";
import { listen } from "../../src/node.ts";
import { modelsFromEnv, setUp } from "../models.ts";
import makeAgent from "./agent.ts";

const { model, reader } = await setUp(modelsFromEnv);

// This server keeps the chats in memory, so they're gone when it stops, and it can use a random secret each time. If you
// want to keep yours, pass a `store` to `chat`, and a `secret` that stays the same.
const talk = chat(makeAgent(), { model, ...(reader && { reader }), secret: randomBytes(32).toString("hex") });

/** The page has no build step, so this strips the types from its TypeScript. In your own project, a bundler does that. */
async function script(path: string): Promise<Response> {
  const code = stripTypeScriptTypes(await readFile(new URL(path, import.meta.url), "utf8"));
  return new Response(code, { headers: { "content-type": "text/javascript; charset=utf-8" } });
}

const file = async (path: string, type: string): Promise<Response> =>
  new Response(await readFile(new URL(path, import.meta.url)), { headers: { "content-type": `${type}; charset=utf-8` } });

const answer = async (request: Request): Promise<Response> => {
  const { pathname } = new URL(request.url);
  if (pathname === "/") return file("index.html", "text/html");
  if (pathname === "/style.css") return file("style.css", "text/css");
  if (pathname === "/page.ts") return script("page.ts");
  if (/^\/src\/client(\/\w+)?\.ts$/.test(pathname)) return script(`../..${pathname}`);
  return talk(request);
};

// Only this computer can reach the page. Otherwise, anyone could use it and spend your model credits.
const port = Number(process.env["PORT"] ?? 7367);
await listen(answer, port, { host: "127.0.0.1" });
console.log(`Harbor Street Bikes is at http://localhost:${port}`);
