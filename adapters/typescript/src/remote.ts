import { type Agent, type Call, Choices, type Consent, isChoices, isNo, isWorded, namesOf, no, type NoOptions, worded } from "./define.ts";
import type { Tools } from "./config.ts";
import type { Words } from "./languages.ts";
import { isTransfer, type Transfer } from "./transfer.ts";

/*
 * Lets the conversation run on one server and your functions on another. The server with the conversation sends a signed
 * request for each lookup and act (`remote`), and `serve` answers it with the functions of your agent.
 */

/** The body of a request to run a lookup or an act. */
export interface ToolCall {
  /** The name of the lookup or act. */
  readonly tool: string;
  /** The values it needs, by name. The needs of an `either` are in a nested object. */
  readonly values: Readonly<Record<string, unknown>>;
  /** The names of the values that are lists of choices. Each of those is an array of `{ value, text }`. For a list in an
   * `either`, the name of the `either` comes first, as in `place.shops`. */
  readonly lists?: readonly string[];
  /** An idempotency key. It's different for each piece of work, and the same if this request is sent again. */
  readonly key: string;
  /** The user's own words for each value, by name. */
  readonly said?: Readonly<Record<string, string>>;
  /** The language that the user is speaking, if the agent has several. */
  readonly language?: string;
  /** The yes that this act was waiting for. */
  readonly consent?: Consent;
  /** Whatever the sender adds with `about`, such as the names of the conversation and the agent. */
  readonly [more: string]: unknown;
}

/** The body of the response. If an act worked and has nothing to return, send `{}`. `text` is what's said aloud and shown to
 * the model, as one text or one for each language of the agent. In a `no`, `stale` has the names of the facts that are out
 * of date. */
export type ToolAnswer =
  | { readonly value?: unknown; readonly text?: Words }
  | Transfer
  | { readonly choices: Items; readonly text?: Words; readonly note?: string }
  | { readonly no: string | ({ readonly reason: string; readonly stale?: readonly string[] } & Omit<NoOptions, "stale">) };

type Items = Choices<unknown>["items"];

export const signatureHeader = "decorum-signature";

/** How old a signed request may be, in milliseconds. Older ones are refused, because someone could have recorded them and be
 * sending them again. */
const fresh = 5 * 60_000;

const hex = (bytes: ArrayBuffer): string => [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, "0")).join("");

async function hmac(secret: string, text: string): Promise<string> {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(await crypto.subtle.sign("HMAC", key, encoder.encode(text)));
}

/** @internal Compares two texts in a time that doesn't depend on where they differ, so that nobody can guess a signature piece
 * by piece. */
export const same = (a: string, b: string): boolean => {
  let difference = a.length ^ b.length;
  for (let i = 0; i < a.length; i++) difference |= a.charCodeAt(i) ^ b.charCodeAt(i % Math.max(1, b.length));
  return difference === 0;
};

/** Returns the value of the signature header for a request with this body. `now` is in milliseconds. */
export async function sign(body: string, secret: string, now = Date.now()): Promise<string> {
  const at = Math.floor(now / 1000);
  return `t=${at},v1=${await hmac(secret, `${at}.${body}`)}`;
}

/** Returns the parsed body of a request if it was signed with one of the secrets within the last five minutes, and otherwise
 * `undefined`. Pass several secrets while you're replacing one. */
export async function verified(request: Request, secret: string | readonly string[], now = Date.now()): Promise<unknown> {
  const body = await request.text();
  const parts = (request.headers.get(signatureHeader) ?? "").split(",").map((part) => part.split("=", 2));
  const at = Number(parts.find(([name]) => name === "t")?.[1]);
  if (!Number.isSafeInteger(at) || Math.abs(now - at * 1000) > fresh) return undefined;
  const given = parts.filter(([name]) => name === "v1").map(([, value]) => value ?? "");
  for (const one of typeof secret === "string" ? [secret] : secret) {
    const expected = await hmac(one, `${at}.${body}`);
    if (one !== "" && given.some((signature) => same(expected, signature))) {
      try {
        return JSON.parse(body);
      } catch {
        return undefined;
      }
    }
  }
  return undefined;
}

export interface ServeOptions {
  /** The secret that the requests are signed with. Pass several while you're replacing one. */
  readonly secret: string | readonly string[];
  /** Called with errors from your code. Without it, they go to the console. The response only says that something went wrong. */
  readonly onError?: (error: unknown, call: ToolCall) => void;
}

/** Answers the signed requests of `remote` with the functions of an agent, or with an object that has your functions by name.
 * Returns a function from a web `Request` to a `Response`, like the route handlers of many frameworks. */
export function serve(from: Agent | Tools, { secret, onError }: ServeOptions): (request: Request) => Promise<Response> {
  const answer = (body: ToolAnswer | { error: string }, status = 200) => Response.json(body, { status });
  return async (request) => {
    if (request.method !== "POST") return answer({ error: "send a POST request" }, 405);
    const call = await verified(request, secret);
    if (!isCall(call)) return answer({ error: "the signature or the body isn't valid" }, 401);
    const work = workOf(from, call.tool);
    if (work === undefined) return answer({ error: `there's no tool called ${call.tool}` }, 404);
    try {
      const { tool: _, values: __, lists: ___, key, said, language, consent, ...about } = call;
      const result = await work.run(received(call), {
        key, signal: request.signal, about, ...(said && { said }), ...(language !== undefined && { language }), ...(consent && { consent }),
      });
      if (isTransfer(result)) return answer({ transfer: result.transfer });
      if (isWorded(result)) return answer({ value: result.value, text: result.text });
      const text = work.text && result !== undefined && result !== null ? { text: work.text(result) } : {};
      if (!isChoices(result)) return answer({ value: result, ...text });
      return answer({ choices: result.items, ...text, ...(result.note !== "" && { note: result.note }) });
    } catch (error) {
      if (isNo(error)) {
        const { reason, more: { stale, ...more } } = error;
        const names = stale?.flatMap((x) => namesOf(x, isAgent(from) ? from.makers : undefined));
        return answer({ no: names || Object.keys(more).length > 0 ? { reason, ...more, ...(names && { stale: names }) } : reason });
      }
      if (onError) onError(error, call);
      else console.error(`decorum: error while running ${call.tool}:`, error);
      return answer({ error: "something went wrong" }, 500);
    }
  };
}

interface Piece {
  readonly text?: ((value: any) => Words) | undefined;
  run(values: any, call: Call): unknown;
}

function workOf(from: Agent | Tools, name: string): Piece | undefined {
  if (typeof from === "function") return { run: (values, call) => from(name, values, call) };
  if (!isAgent(from)) return Object.hasOwn(from, name) ? { run: from[name]! } : undefined;
  const made = from.makers.get(name)?.made;
  if (made?.how !== "run") return undefined;
  const { work } = made;
  const { languages = [] } = from.options;
  const text = work.text && ((value: any): Words =>
    languages.length < 2 ? work.text!(value, languages[0]) : Object.fromEntries(languages.map((l) => [l, work.text!(value, l)])));
  return { text, run: (values, call) => work.do(values, call) };
}

const isAgent = (from: Agent | Tools): from is Agent => typeof from === "object" && "makers" in from && from.makers instanceof Map;

const isCall = (x: unknown): x is ToolCall =>
  typeof x === "object" && x !== null && "tool" in x && typeof x.tool === "string" && "key" in x && typeof x.key === "string"
  && "values" in x && typeof x.values === "object" && x.values !== null;

/** The values in the form that `do` expects, with lists turned back into `Choices`. Values of an `either` are one level down. */
function received({ values, lists = [] }: ToolCall): Record<string, unknown> {
  const inside = (record: object, before: string): Record<string, unknown> =>
    Object.fromEntries(Object.entries(record).map(([name, x]) => {
      const path = before + name;
      if (lists.includes(path)) return [name, new Choices(x as Items)];
      return [name, isPlain(x) && lists.some((list) => list.startsWith(`${path}.`)) ? inside(x, `${path}.`) : x];
    }));
  return inside(values, "");
}

export interface RemoteOptions {
  readonly url: string;
  /** The secret to sign the requests with. */
  readonly secret: string;
  /** Extra fields for every request, such as the names of the conversation and the agent. */
  readonly about?: Readonly<Record<string, unknown>>;
  readonly fetch?: (url: string, init: RequestInit) => Promise<Response>;
}

/** Tools for `fromConfig` that run on another server. Each call is sent to `url` as a signed POST request. */
export function remote({ url, secret, about = {}, fetch = globalThis.fetch }: RemoteOptions) {
  return async (tool: string, values: Record<string, unknown>, { key, signal, said, language, consent }: Call): Promise<unknown> => {
    const lists: string[] = [];
    const plain = (record: Record<string, unknown>, before = ""): Record<string, unknown> =>
      Object.fromEntries(Object.entries(record).map(([name, x]) => {
        if (!isChoices(x)) return [name, before === "" && isPlain(x) ? plain(x, `${name}.`) : x];
        lists.push(before + name);
        return [name, x.items];
      }));
    const call: ToolCall = {
      ...about, tool, values: plain(values), key, ...(lists.length > 0 && { lists }),
      ...(said && Object.keys(said).length > 0 && { said }), ...(language !== undefined && { language }), ...(consent && { consent }),
    };
    const body = JSON.stringify(call);
    const response = await fetch(url, {
      method: "POST", body, signal,
      headers: { "content-type": "application/json", [signatureHeader]: await sign(body, secret) },
    });
    if (!response.ok) throw new Error(`the server responded to ${tool} with status ${response.status}`);
    return returned(tool, await response.json());
  };
}

const isPlain = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);

/** @internal Turns a `ToolAnswer` into what `do` would have returned. Like `do`, it throws for a `no`. */
export function returned(tool: string, answer: unknown): unknown {
  if (!isPlain(answer)) throw new Error(`the answer for ${tool} isn't an object`);
  const { no: refused, choices: items, note } = answer;
  const text = answer["text"] ?? undefined; // Some languages write `null` for a missing field.
  if (typeof refused === "string") return no(refused);
  if (isPlain(refused)) {
    const { reason, say, stale, free } = refused;
    if (typeof reason !== "string") throw new Error(`the no for ${tool} needs a reason`);
    return no(reason, {
      ...(typeof say === "string" && { say }), ...(free === true && { free }),
      ...(Array.isArray(stale) && { stale: stale.filter((x) => typeof x === "string") }),
    });
  }
  if (isTransfer(answer)) return { transfer: answer.transfer };
  if (items !== undefined && !isList(answer)) {
    throw new Error(`the choices for ${tool} must be a list of objects with a value and a text`);
  }
  if (text !== undefined && !isWords(text)) throw new Error(`the text for ${tool} must be a string, or an object with one for each language`);
  const value = items === undefined ? answer["value"] : new Choices(items as Items, typeof note === "string" ? note : "");
  return text !== undefined && value !== undefined && value !== null ? worded(value, text) : value;
}

/** @internal Whether this is a list to pick from, as JSON. */
export const isList = (x: unknown): boolean =>
  isPlain(x) && Array.isArray(x["choices"]) && x["choices"].every((item) => isPlain(item) && isWords(item["text"]));

const isWords = (x: unknown): x is Words =>
  typeof x === "string" || (isPlain(x) && Object.keys(x).length > 0 && Object.values(x).every((text) => typeof text === "string"));
