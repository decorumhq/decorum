import type { ChatEvent, Refused } from "../chat/events.ts";

/** The server has refused a request. */
export class Refusal extends Error {
  readonly code: string;
  /** Whether the same request may succeed later. */
  readonly passing: boolean;
  /** How long the server wants us to wait before the next request, in milliseconds. */
  readonly wait: number;
  constructor(status: number, { code, message }: Refused["error"], wait: number) {
    super(message);
    this.code = code;
    this.passing = status >= 500 || status === 408 || status === 429;
    this.wait = wait;
  }
}

/** Whether the server has refused a request for good, so that trying again doesn't help. */
export const isFinal = (error: unknown): error is Refusal => error instanceof Refusal && !error.passing;

/** Throws a `Refusal` unless the response is a success. Its body may not be in our format, because it can come from a proxy. */
export async function accepted(response: Response): Promise<Response> {
  if (response.ok) return response;
  const body = await response.json().catch(() => null) as Partial<Refused> | null;
  const unknown = { code: "refused", message: `The server responded with status ${response.status}.` };
  const seconds = Number(response.headers.get("retry-after")) || 0; // It can also be a date. We ignore that and use our own pause.
  throw new Refusal(response.status, body?.error?.code === undefined ? unknown : body.error, seconds * 1000);
}

/** Returns the events of a stream in batches, as they arrive. An empty batch only shows that the server is still there. */
export async function* eventsIn(stream: ReadableStream<Uint8Array>): AsyncGenerator<ChatEvent[]> {
  const reader = stream.getReader();
  const decoder = new TextDecoder();
  let rest = "";
  for (let part = await reader.read(); !part.done; part = await reader.read()) {
    rest += decoder.decode(part.value, { stream: true });
    const frames = rest.split(/\r?\n\r?\n/);
    rest = frames.pop()!;
    yield frames.flatMap((frame) => {
      const data = frame.split(/\r?\n/).filter((line) => line.startsWith("data:")).map((line) => line.slice(5));
      return data.length === 0 ? [] : [JSON.parse(data.join("\n")) as ChatEvent];
    });
  }
}
