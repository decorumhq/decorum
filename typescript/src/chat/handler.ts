import { type ConversationOptions, systemClock } from "../conversation.ts";
import type { Agent } from "../define.ts";
import { memoryStore, type Store } from "../store.ts";
import { actionsFor, type Limits } from "./actions.ts";
import { Chats } from "./chats.ts";
import type { Opened, Opening } from "./events.ts";
import { type Beginning, type HandedOver, Left } from "./live.ts";
import { admit } from "./origins.ts";
import { bodyOf, countIn, openingOf, Refusal } from "./requests.ts";
import { streamOf } from "./stream.ts";
import { chatOf, issue } from "./token.ts";

export interface ChatOptions extends Pick<ConversationOptions, "model" | "reader" | "clock" | "onError"> {
  /** Signs the chat tokens. Use 32 random bytes in hex, for example. Pass several while you're replacing one: new tokens are
   * signed with the first, and all of them are accepted. */
  readonly secret: string | readonly string[];
  /** Where chats are stored. Defaults to the server's memory. */
  readonly store?: Store;
  /** Called for each new chat. Returns what it begins with, or a `Response` to refuse it. Check what the page has sent, because
   * it can be anything. Without a `start`, a page can't supply values for `given` facts. */
  readonly start?: (request: Request, opening: Opening) => Start | Response | Promise<Start | Response>;
  /** Called for every request to a chat, after its token has been checked. Return `false` to refuse the request. For example,
   * you can check that the chat belongs to the user who is signed in. */
  readonly authorize?: (request: Request, chat: { readonly id: string; readonly metadata?: unknown }) => boolean | Promise<boolean>;
  /** Called when a person has to take over a chat, so that you can tell your team. The page is told automatically. */
  readonly handoff?: (chat: HandedOver, reason: string) => void;
  /** The path of the chat on your site. Defaults to `/chat`. */
  readonly path?: string;
  /** Other sites whose pages can use the chat, like `https://www.example.com`. `*` allows every site. */
  readonly origins?: readonly string[];
  /** The limits for each chat. Defaults to 4000 characters per message, 20 messages per minute, and 32,768 bytes per request. */
  readonly limits?: Partial<Limits>;
  /** How long a chat stays in memory when nobody is connected to it, in milliseconds. If the user comes back later, it's loaded
   * from the store. Defaults to five minutes. */
  readonly idle?: number;
}

/** How a chat begins. A `language` here takes precedence over the one that the page has asked for. */
export interface Start extends Beginning {
  /** Stored with the chat, and passed to `authorize` and `handoff`. The agent doesn't see it. */
  readonly metadata?: unknown;
}

/** Handles the requests of the pages that show the chat. */
export interface ChatHandler {
  (request: Request): Promise<Response>;
  /** Sets a `given` fact during a chat. `undefined` takes it back. */
  tell(id: string, fact: string, value: unknown): Promise<void>;
}

/**
 * Serves chats with an agent over HTTP. The handler takes a web `Request` and returns a `Response`, like the route handlers of
 * most frameworks. `decorum-ai/client` is the browser side, and docs/build/chat.md describes the protocol between them.
 */
export function chat(agent: Agent, options: ChatOptions): ChatHandler {
  const { model, reader, store = memoryStore(), clock = systemClock, idle = 5 * 60_000 } = options;
  const { start = unchecked, authorize = () => true, handoff = () => {}, origins = [], path = "/chat" } = options;
  const { onError = (error, where) => console.error(`decorum: error while ${where}:`, error) } = options;
  const limits = { message: 4000, perMinute: 20, body: 32_768, ...options.limits };
  const secrets = [options.secret].flat();
  // It often comes from an environment variable, which can be missing even if the type says otherwise.
  if (secrets.length === 0 || secrets.some((secret) => !secret)) {
    throw new Error("decorum: chat() signs its tokens, so it needs a `secret`, such as 32 random bytes in hex");
  }
  const chats = new Chats(agent, { model, ...(reader && { reader }), store, clock, idle, handoff, onError });
  const actions = actionsFor(agent, limits);

  const open = async (request: Request): Promise<Response> => {
    const opening = openingOf(await bodyOf(request, limits.body));
    const started = await start(request, opening);
    if (started instanceof Response) return started;
    const { metadata, language = opening.language, ...rest } = started;
    const chat = await chats.create({ ...rest, ...(language !== undefined && { language }) }, metadata);
    await chat.take((talk) => talk.begin());
    const opened: Opened = { id: chat.id, token: await issue(chat.id, secrets[0]!, clock.now()) };
    return Response.json(opened, { status: 201 });
  };

  /** Refuses a request that doesn't have a valid token for chat `id`. */
  const checkToken = async (request: Request, id: string): Promise<void> => {
    const [, token = ""] = /^Bearer (\S+)$/i.exec(request.headers.get("authorization") ?? "") ?? [];
    const granted = await chatOf(token, secrets, clock.now());
    if (granted === undefined) throw new Refusal(401, "unauthorized", "The token is missing, invalid or expired.");
    if (granted !== id) throw new Refusal(403, "forbidden", "This token is for another chat.");
  };

  const answer = async (request: Request): Promise<Response> => {
    const { pathname, searchParams } = new URL(request.url);
    const expect = (method: string): void => {
      if (request.method !== method) throw new Refusal(405, "wrong_method", `Send a ${method} request.`, { allow: method });
    };
    if (pathname === path) {
      expect("POST");
      return open(request);
    }
    const [, id, what] = (pathname.startsWith(path) && /^\/([A-Za-z0-9]{1,64})\/(\w+)$/.exec(pathname.slice(path.length))) || [];
    const action = actions.get(what ?? "");
    if (id === undefined || (action === undefined && what !== "stream")) {
      throw new Refusal(404, "not_found", "There's nothing at this URL.");
    }
    expect(action === undefined ? "GET" : "POST");
    await checkToken(request, id);
    const act = action?.(await bodyOf(request, limits.body));
    const chat = await chats.find(id);
    if (!(await authorize(request, { id, metadata: chat.about.metadata }))) {
      throw new Refusal(403, "forbidden", "You don't have access to this chat.");
    }
    if (act !== undefined) {
      await chat.take((talk) => act(talk, clock.now()));
      return new Response(null, { status: 202 });
    }
    const after = countIn({ after: Number(request.headers.get("last-event-id") ?? searchParams.get("after") ?? 0) }, "after");
    return new Response(streamOf(chat, after, clock), {
      headers: { "content-type": "text/event-stream", "cache-control": "no-store, no-transform", "x-accel-buffering": "no" },
    });
  };

  const refused = (error: unknown): Response => {
    if (error instanceof Refusal) return error.response;
    if (error instanceof Left) return new Refusal(503, "try_again", "The chat has just moved to another server. Send this again.").response;
    onError(error, "answering a request");
    return new Refusal(500, "failed", "Something went wrong.").response;
  };

  const handler = async (request: Request): Promise<Response> => {
    let cors: Readonly<Record<string, string>> = {};
    const reply = async (): Promise<Response> => {
      cors = admit(request, origins);
      return request.method === "OPTIONS" ? new Response(null, { status: 204 }) : answer(request);
    };
    const { body, status, headers: own } = await reply().catch(refused);
    const headers = new Headers(own);
    for (const [name, value] of Object.entries(cors)) headers.set(name, value);
    return new Response(body, { status, headers });
  };
  return Object.assign(handler, {
    async tell(id: string, fact: string, value: unknown) {
      const tell = async (): Promise<void> => (await chats.find(id)).take((talk) => talk.tell(fact, value));
      try {
        await tell();
      } catch (error) {
        if (!(error instanceof Left)) throw error;
        await tell(); // Another server had taken over the chat. This time, it's loaded from the store.
      }
    },
  });
}

/** Used if there's no `start`. Nothing checks what the page has sent, so it can't supply values for `given` facts. */
function unchecked(_: Request, { given, metadata }: Opening): Start {
  if (given !== undefined) throw new Refusal(422, "invalid", "This chat doesn't accept `given`, because it has no `start` to check it.");
  return metadata === undefined ? {} : { metadata };
}
