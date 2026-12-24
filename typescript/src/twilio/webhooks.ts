import type { Clock } from "../conversation.ts";
import { Recent } from "./recent.ts";
import { signed } from "./signature.ts";
import { response } from "./twiml.ts";
import type { Element } from "./xml.ts";

/** What Twilio sends with a request. */
export interface Asked {
  readonly form: URLSearchParams;
  readonly query: URLSearchParams;
}

export interface Webhook {
  readonly answer: (asked: Asked) => Promise<Element[]>;
  /** The answer if `answer` fails or takes too long. Leave it out if nobody is on the line. Twilio then gets an error and can
   * try again. */
  readonly fallback?: () => Element[];
  /** Something that stays the same when Twilio repeats a request, so that it gets the same answer again. */
  readonly key?: (asked: Asked) => string | null;
}

export interface WebhookOptions {
  /** The URL that Twilio calls, without the name of the webhook. */
  readonly base: string;
  readonly authToken: string | readonly string[];
  readonly clock: Clock;
  readonly onError: (error: unknown, where: string) => void;
}

/** How long an answer may take, in milliseconds. Twilio waits for 15 seconds, and then the caller hears an error message. */
const patience = 8000;
/** The largest body we read, in bytes. It's more than ten times what Twilio sends. */
const largest = 100_000;

/** Answers Twilio's requests. The last part of the URL is the name of the webhook. If a webhook fails, Twilio gets its
 * `fallback`, so that a caller always hears something. */
export function serve(webhooks: Readonly<Record<string, Webhook>>, { base, authToken, clock, onError }: WebhookOptions) {
  const answers = new Recent<Promise<string>>(clock.now);

  const once = (key: string | null | undefined, work: () => Promise<string>): Promise<string> => {
    if (!key) return work();
    const known = answers.get(key);
    if (known !== undefined) return known;
    const answer = work();
    answers.set(key, answer);
    answer.catch(() => answers.delete(key));
    return answer;
  };

  const inTime = (work: Promise<string>): Promise<string> => new Promise((resolve, reject) => {
    const cancel = clock.at(clock.now() + patience, () => reject(new Error("it took too long")));
    work.then(resolve, reject).finally(cancel);
  });

  return async (request: Request): Promise<Response> => {
    const { pathname, search, searchParams: query } = new URL(request.url);
    const name = pathname.split("/").at(-1)!;
    const webhook = Object.hasOwn(webhooks, name) ? webhooks[name] : undefined;
    if (webhook === undefined) return new Response("There's nothing here.", { status: 404 });
    if (request.method !== "POST") return new Response("Set the phone number to call this URL with POST.", { status: 405 });

    const form = await formOf(request);
    if (form === undefined) return new Response("This is too large to be from Twilio.", { status: 413 });
    const address = `${base}/${name}${search}`;
    if (!await signed({ url: address, signature: request.headers.get("x-twilio-signature"), form }, authToken)) {
      onError(new Error(`a request to ${base}/${name} wasn't signed by Twilio. If it did come from Twilio, check \`url\` and \`authToken\``), "answering Twilio");
      return new Response("The signature isn't valid.", { status: 403 });
    }

    const { answer, fallback, key } = webhook;
    const asked = { form, query };
    const reply = (twiml: string, status = 200) => new Response(twiml, { status, headers: { "content-type": "text/xml" } });
    try {
      return reply(await inTime(once(key && `${name} ${key(asked)}`, async () => response(await answer(asked)))));
    } catch (error) {
      onError(error, `answering Twilio's "${name}" request`);
      return fallback === undefined ? reply(response(), 500) : reply(response(fallback()));
    }
  };
}

/** Reads the form in the body, or returns `undefined` if it's too large. We need the form to check the signature, so at this
 * point the request can still be from anyone. */
async function formOf(request: Request): Promise<URLSearchParams | undefined> {
  const decoder = new TextDecoder();
  let text = "";
  let size = 0;
  for await (const part of request.body ?? []) {
    size += part.length;
    if (size > largest) return undefined;
    text += decoder.decode(part, { stream: true });
  }
  return new URLSearchParams(text);
}
