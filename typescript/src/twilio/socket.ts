import type { Clock } from "../conversation.ts";
import { type Frame, frameOf, type Message } from "./frames.ts";
import type { Relay } from "./relay.ts";
import { signed } from "./signature.ts";

/** The parts of a WebSocket that we use. The ones of browsers, Deno and the `ws` package all fit. */
export interface Socket {
  send(message: string): void;
  close(): void;
  addEventListener(type: "message", listener: (event: { readonly data: unknown }) => void): void;
  addEventListener(type: "close" | "error", listener: () => void): void;
}

/** The part that we use of the request that opened a WebSocket. It can be Node's request or a web `Request`. */
export interface Handshake {
  readonly headers: Headers | Readonly<Record<string, string | readonly string[] | undefined>>;
}

export interface SocketOptions {
  /** The URL that Twilio connects to. It's part of what Twilio signs. */
  readonly url: string;
  readonly authToken: string | readonly string[];
  readonly clock: Clock;
  readonly onError: (error: unknown, where: string) => void;
  /** Opens the relay for the call with this `CallSid`. The secret proves that the WebSocket really belongs to the call. Resolves
   * with `undefined` if there's no such call or the secret is wrong. */
  readonly open: (callSid: string, secret: unknown, send: (message: string) => void) => Promise<Relay | undefined>;
}

/** How long a WebSocket can stay open without saying which call it belongs to, in milliseconds. */
const patience = 10_000;

/** Connects a WebSocket to the call it belongs to. */
export function connect(socket: Socket, { headers }: Handshake, { url, authToken, clock, onError, open }: SocketOptions): void {
  let relay: Relay | undefined;
  const send = (message: string): void => socket.send(message);
  const refuse = (why: string): void => {
    cancel();
    onError(new Error(why), "connecting a call");
    // If it was Twilio after all, this makes it ask us what to do next.
    send(JSON.stringify({ type: "end", handoffData: JSON.stringify({ reason: "refused" }) } satisfies Message));
    socket.close();
  };
  const cancel = clock.at(clock.now() + patience, () => refuse("a WebSocket didn't say which call it belongs to"));

  const take = async (frame: Frame | undefined): Promise<void> => {
    if (frame?.type !== "setup") return frame && relay?.receive(frame);
    if (relay !== undefined) return;
    try {
      relay = await open(frame.callSid, frame.customParameters?.["secret"], send);
    } catch (error) {
      onError(error, "finding a call");
    }
    if (relay === undefined) refuse("a WebSocket couldn't be matched to the call it named, possibly because its secret was wrong");
    else cancel();
  };

  const signature = headers instanceof Headers ? headers.get("x-twilio-signature") : headers["x-twilio-signature"]?.toString();
  const trusted = signed({ url, signature }, authToken);
  void trusted.then((yes) => yes || refuse(`a WebSocket for ${url} wasn't signed by Twilio. If it did come from Twilio, check \`url\` and \`authToken\``));

  // Messages are handled one at a time, and only after the signature has been checked.
  let line: Promise<void> = Promise.resolve();
  const then = (work: () => unknown): void => {
    line = line.then(async () => {
      if (await trusted) await work();
    }).catch((error: unknown) => onError(error, "handling a message from Twilio"));
  };
  const closed = (): void => {
    cancel();
    then(() => relay?.closed());
  };
  socket.addEventListener("message", ({ data }) => then(() => take(frameOf(data))));
  socket.addEventListener("close", closed);
  socket.addEventListener("error", closed);
}
