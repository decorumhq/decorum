import type { Clock } from "../conversation.ts";
import type { ChatEvent } from "./events.ts";
import type { LiveChat } from "./live.ts";

/** How often a stream shows that it's still alive, in milliseconds. Many proxies close a stream that is silent for a minute. */
const beat = 15_000;

const frame = (event: ChatEvent): string => `id: ${event.n}\ndata: ${JSON.stringify(event)}\n\n`;

/** Returns the events of a chat after number `after`, including future ones, as server-sent events. */
export function streamOf(chat: LiveChat, after: number, clock: Clock): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  let sent = Math.min(after, chat.events.length);
  let stop = (): void => {};
  return new ReadableStream({
    start(controller) {
      const write = (text: string): void => controller.enqueue(encoder.encode(text));
      const send = (): void => {
        const events = chat.events.slice(sent);
        sent += events.length;
        if (events.length > 0) write(events.map(frame).join(""));
        if (!chat.closed) return;
        stop();
        controller.close();
      };
      let cancelBeat: () => void;
      const live = (): void => {
        write(": \n\n"); // An empty comment. The first one also makes sure that the headers are sent.
        cancelBeat = clock.at(clock.now() + beat, live);
      };
      const unwatch = chat.watch(send);
      stop = () => {
        unwatch();
        cancelBeat();
      };
      live();
      send();
    },
    cancel: () => stop(),
  });
}
