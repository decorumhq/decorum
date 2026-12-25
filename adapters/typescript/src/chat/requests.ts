import type { Opening, Refused } from "./events.ts";

/* Checks what a page sends, field by field. The error messages are for the developer of the page. */

/** Thrown if a request can't be carried out. `response` has the complete response for it. */
export class Refusal extends Error {
  readonly status: number;
  readonly code: string;
  readonly headers: Readonly<Record<string, string>>;
  constructor(status: number, code: string, message: string, headers: Readonly<Record<string, string>> = {}) {
    super(message);
    this.status = status;
    this.code = code;
    this.headers = headers;
  }

  get response(): Response {
    const body: Refused = { error: { code: this.code, message: this.message } };
    return Response.json(body, { status: this.status, headers: this.headers });
  }
}

const invalid = (message: string): Refusal => new Refusal(422, "invalid", message);

export type Body = Readonly<Record<string, unknown>>;

const isRecord = (x: unknown): x is Body => typeof x === "object" && x !== null && !Array.isArray(x);

/** Returns the JSON object in a request, and refuses a body of more than `limit` bytes. A missing body counts as `{}`. */
export async function bodyOf(request: Request, limit: number): Promise<Body> {
  const decoder = new TextDecoder();
  let text = "";
  let size = 0;
  for await (const part of request.body ?? []) {
    size += part.length;
    if (size > limit) throw new Refusal(413, "too_large", `The body is too large. The limit is ${limit} bytes.`);
    text += decoder.decode(part, { stream: true });
  }
  let body: unknown = {};
  try {
    if (text !== "") body = JSON.parse(text);
  } catch {
    throw new Refusal(400, "not_json", "The body isn't valid JSON.");
  }
  if (!isRecord(body)) throw invalid("The body must be a JSON object.");
  return body;
}

export function openingOf({ given, language, metadata }: Body): Opening {
  if (given !== undefined && !isRecord(given)) throw invalid("`given` must be an object with a value for each fact.");
  if (language !== undefined && typeof language !== "string") throw invalid("`language` must be a string, such as \"en\".");
  return { ...(given && { given }), ...(language !== undefined && { language }), ...(metadata !== undefined && { metadata }) };
}

/** Returns a text field. It can't be empty, and can have at most `limit` characters. */
export function textIn(body: Body, name: string, limit: number): string {
  const text = body[name];
  if (typeof text !== "string" || text.trim() === "") throw invalid(`\`${name}\` must be a string and can't be empty.`);
  if (text.length > limit) throw new Refusal(422, "too_long", `\`${name}\` can have at most ${limit} characters.`);
  return text;
}

export function flagIn(body: Body, name: string): boolean {
  const flag = body[name];
  if (typeof flag !== "boolean") throw invalid(`\`${name}\` must be true or false.`);
  return flag;
}

/** Returns a field with a whole number from 0, such as the `id` of an utterance or the number of an event. */
export function countIn(body: Body, name: string): number {
  const count = body[name];
  if (typeof count !== "number" || !Number.isSafeInteger(count) || count < 0) throw invalid(`\`${name}\` must be a whole number.`);
  return count;
}
