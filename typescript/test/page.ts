import assert from "node:assert/strict";
import type { Report, View } from "../src/cli/dev/messages.ts";
import type { Event } from "../src/cli/dev/session.ts";

type Kind<K extends Event["kind"]> = Extract<Event, { kind: K }>;
/** A report without its number, which `report` adds. */
type Said = Report extends infer R ? (R extends Report ? Omit<R, "n"> : never) : never;

/** The page of `decorum-ai dev` without a browser. It receives the events, and reports what a user would do. */
export class Page {
  readonly #url: string;
  readonly #leaving = new AbortController();
  readonly #events: Event[] = [];
  #wake: () => void = () => {};
  #talk = "";
  #run = 0;
  #sent = 0;
  /** Everything received from the server, as text. */
  raw = "";

  private constructor(url: string) {
    this.#url = url;
  }

  static async open(url: string, agent = ""): Promise<Page> {
    const page = new Page(url);
    const { body } = await fetch(`${url}/talk?${new URLSearchParams({ agent })}`, { signal: page.#leaving.signal });
    void page.#hear(body!).catch(() => {});
    return page;
  }

  async #hear(body: ReadableStream<Uint8Array>): Promise<void> {
    let rest = "";
    for await (const chunk of body.pipeThrough(new TextDecoderStream())) {
      this.raw += chunk;
      const whole = (rest + chunk).split("\n\n");
      rest = whole.pop()!;
      for (const text of whole) this.#take(JSON.parse(text.slice("data: ".length)) as Event);
      this.#wake();
    }
  }

  #take(event: Event): void {
    if (event.kind === "run") [this.#talk, this.#run, this.#sent] = [event.talk, event.run, 0];
    this.#events.push(event);
    // On a page, a text counts as heard as soon as it's displayed.
    if (event.kind === "close") void this.report({ kind: "heard", turn: event.turn });
  }

  /** The next event of this kind for which `holds` is true. Events before it are skipped. */
  async next<K extends Event["kind"]>(kind: K, holds: (event: Kind<K>) => boolean = () => true): Promise<Kind<K>> {
    const deadline = AbortSignal.timeout(10_000);
    for (;;) {
      const i = this.#events.findIndex((event) => event.kind === kind && holds(event as Kind<K>));
      if (i >= 0) return this.#events.splice(0, i + 1).at(-1) as Kind<K>;
      await new Promise<void>((resolve, reject) => {
        this.#wake = resolve;
        deadline.addEventListener("abort", () => reject(new Error(`no ${kind} came, only ${JSON.stringify(this.#events)}`)), { once: true });
      });
    }
  }

  async report(report: Said): Promise<void> {
    const { status } = await fetch(`${this.#url}/report`, { method: "POST", body: JSON.stringify({ talk: this.#talk, run: this.#run, n: ++this.#sent, ...report }) });
    assert.equal(status, 204);
  }

  /** Reports something, and waits until the conversation has finished processing it. */
  async does(report: Said): Promise<View> {
    await this.report(report);
    return (await this.next("view", ({ view }) => view.taken === this.#sent && !view.busy)).view;
  }

  leave(): void {
    this.#leaving.abort();
  }
}
