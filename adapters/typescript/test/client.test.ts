import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { memoryStore, type Store } from "../src/chat/index.ts";
import { type Client, connect, type ConnectOptions, type Snapshot } from "../src/client.ts";
import { booking, Hosted, type HostedOptions, studio } from "./hosted.ts";

/* Tests the client with the real handler. A test can break the network between them, and hide the page. */

type Answer = (url: string, init: RequestInit) => Promise<Response>;

/** A browser with one page, connected to a server. Both use the server's fake clock. */
class Browser {
  readonly server: Hosted;
  /** The last part of the URL of every request, and its body. */
  readonly requests: { what: string; body: string }[] = [];
  /** Wraps every request, so that a test can break the network. */
  network: (send: Answer) => Answer = (send) => send;

  constructor(options?: HostedOptions, server = new Hosted(studio(), { script: booking, ...options })) {
    this.server = server;
  }

  connect(options: Partial<ConnectOptions> = {}): Client {
    const send: Answer = (url, init) => this.server.request(url, init);
    return connect({
      url: "/chat", clock: this.server.clock, ...options,
      fetch: async (url, init = {}) => {
        this.requests.push({ what: String(url).split("/").at(-1)!, body: String(init.body ?? "") });
        return this.network(send)(String(url), init);
      },
    });
  }

  sent(what: string): unknown[] {
    return this.requests.flatMap((r) => (r.what === what ? [JSON.parse(r.body)] : []));
  }

  /** Advances the fake clock in small steps until `done` returns true. */
  async until(done: () => boolean, problem = () => "it never happened"): Promise<void> {
    for (let i = 0; i < 2000 && !done(); i++) await this.server.clock.pass(50);
    if (!done()) assert.fail(problem());
  }
}

/** Creates a fake `document`, so that a test can show and hide the page. */
function putPage(visible: boolean): { look(at: boolean): void } {
  const listeners = new Set<() => void>();
  const document = {
    visibilityState: visible ? "visible" : "hidden",
    addEventListener: (_: string, call: () => void) => listeners.add(call),
    removeEventListener: (_: string, call: () => void) => listeners.delete(call),
  };
  Object.assign(globalThis, { document });
  return {
    look(at) {
      document.visibilityState = at ? "visible" : "hidden";
      for (const call of listeners) call();
    },
  };
}
/** Creates the browser events that report whether the computer is online. */
function putNetwork(): { turn(on: boolean): void } {
  const events = new EventTarget();
  Object.assign(globalThis, {
    addEventListener: events.addEventListener.bind(events),
    removeEventListener: events.removeEventListener.bind(events),
  });
  return { turn: (on) => void events.dispatchEvent(new Event(on ? "online" : "offline")) };
}

afterEach(() => {
  for (const name of ["document", "sessionStorage", "addEventListener", "removeEventListener"]) Reflect.deleteProperty(globalThis, name);
});

/** The messages as they appear on the screen. */
const read = ({ messages }: Snapshot): string[] =>
  messages.map((m) => `${m.from}: ${m.yes === undefined ? m.text : m.yes ? "(yes)" : "(no)"}${m.state === "sent" ? "" : ` [${m.state}]`}`);

const whole = [
  "agent: Hello, this is Robin, an AI.", "you: I'd like to join a class", "agent: Let me see.", "agent: Which one would you like?",
  "you: Friday at 6 PM", "agent: Friday it is. What is your name?", "you: Kim", "agent: Thank you, Kim.",
  "agent: A place on Friday at 6 PM for Kim. Shall I book it?", "you: (yes)", "agent: You're in.",
];

/** Goes through the conversation that `booking` is for, like a user who only sees what's on the screen. */
async function book(browser: Browser, chat: Client): Promise<void> {
  const until = (done: () => boolean): Promise<void> => browser.until(done, () => JSON.stringify(chat.snapshot(), null, 1));
  await until(() => chat.messages.length === 1);
  chat.send("I'd like to join a class");
  assert.deepEqual(read(chat).at(-1), "you: I'd like to join a class [sending]", "shown right away");
  await until(() => chat.choices.length > 0);
  chat.send(chat.choices[1]!);
  assert.deepEqual(chat.choices, [], "removed right away");
  await until(() => read(chat).at(-1) === whole[5] && !chat.busy);
  chat.send("Kim");
  await until(() => chat.asking !== null);
  chat.press(true);
  assert.equal(chat.asking, null, "nobody can press twice");
  await until(() => read(chat).at(-1) === whole.at(-1));
}

test("a complete conversation through the client", async () => {
  const browser = new Browser({ script: [...booking, { say: "" }] });
  const chat = browser.connect();
  assert.deepEqual(browser.requests, [], "nothing is requested before the first `subscribe`");
  let changes = 0;
  chat.subscribe(() => changes++);
  await book(browser, chat);
  assert.deepEqual(read(chat), whole);
  assert.equal(chat.status, "open");
  assert.equal(new Set(chat.messages.map((m) => m.key)).size, whole.length);

  await browser.server.clock.pass(1000);
  const before = chat.snapshot();
  changes = 0;
  await browser.server.clock.pass(20_000);
  assert.equal(chat.snapshot(), before, "the same object as long as nothing has changed");
  assert.equal(changes, 0);

  chat.end();
  await browser.until(() => chat.status === "ended");
  assert.equal(chat.ending, "gone");
  assert.equal(chat.messages, before.messages);
  assert.deepEqual(browser.server.errors, []);
});

test("the conversation is the same even if the network keeps failing", async () => {
  const store = memoryStore();
  const browser = new Browser({ store, script: [...booking, { say: "" }] });
  let requests = 0;
  browser.network = (send) => async (url, init) => {
    const fate = requests++ % 4;
    if (fate === 0) throw new TypeError("fetch failed");
    const response = await send(url, init);
    // The server has processed the request, but the client doesn't find out.
    if (fate === 1 && init.method === "POST" && !url.endsWith("/chat")) throw new TypeError("fetch failed");
    if (fate === 2 && init.method === "POST") return Response.json({ error: { code: "x", message: "x" } }, { status: 502 });
    return url.endsWith("/stream") ? new Response(cutOff(response.body!, 150), response) : response;
  };
  const chat = browser.connect();
  chat.subscribe(() => {});
  await book(browser, chat);
  assert.deepEqual(read(chat), whole);
  const streams = browser.requests.filter((r) => r.what === "stream").length;
  assert.ok(streams > 5, `${streams} streams`);
  assert.ok(browser.sent("messages").length > 3, "some were sent again");
  const { log } = (await store.load(chat.id!))!;
  assert.equal(log.filter(({ event }) => event.kind === "said").length, 3);
});

/** A connection that breaks after this many bytes, even in the middle of an event. */
function cutOff(body: ReadableStream<Uint8Array>, bytes: number): ReadableStream<Uint8Array> {
  let left = bytes;
  return body.pipeThrough(new TransformStream<Uint8Array, Uint8Array>({
    transform(part, controller) {
      controller.enqueue(part.slice(0, left));
      left -= part.length;
      if (left <= 0) controller.error(new TypeError("network error"));
    },
  }));
}

test("a message only counts as heard while the page is visible", async () => {
  const page = putPage(false);
  const browser = new Browser();
  const chat = browser.connect();
  chat.subscribe(() => {});
  await browser.until(() => read(chat).length === 1);
  await browser.server.clock.pass(1000);
  assert.deepEqual(browser.sent("heard"), [], "the page is hidden");

  chat.show(false);
  page.look(true);
  await browser.server.clock.pass(1000);
  assert.deepEqual(browser.sent("heard"), [], "the chat is collapsed on the page");

  chat.show(true);
  await browser.server.clock.pass(1000);
  assert.deepEqual(browser.sent("heard"), [{ id: chat.seen }]);
  page.look(false);
  page.look(true);
  await browser.server.clock.pass(1000);
  assert.equal(browser.sent("heard").length, 1, "it's only reported once");
});

test("a message is only reported as heard after the browser has drawn it", async () => {
  const frames: (() => void)[] = [];
  Object.assign(globalThis, { requestAnimationFrame: (call: () => void) => frames.push(call) });
  try {
    const browser = new Browser();
    const chat = browser.connect();
    chat.subscribe(() => {});
    await browser.until(() => frames.length === 1);
    frames.shift()!();
    await browser.server.clock.pass(1000);
    assert.deepEqual(browser.sent("heard"), []);
    frames.shift()!();
    await browser.server.clock.pass(1000);
    assert.equal(browser.sent("heard").length, 1);
  } finally {
    Reflect.deleteProperty(globalThis, "requestAnimationFrame");
  }
});

test("a message says what the user had seen last when they started to write it", async () => {
  const browser = new Browser();
  const chat = browser.connect();
  chat.subscribe(() => {});
  await browser.until(() => chat.seen !== undefined);
  const seen = chat.seen!;
  chat.send("I'd like to join a class");
  await browser.until(() => chat.choices.length > 0);
  chat.send("Friday at 6 PM", seen);
  chat.send("  ");
  await browser.until(() => browser.sent("messages").length === 2);
  assert.deepEqual(browser.sent("messages").map((m) => (m as { seen: number }).seen), [seen, seen]);
});

test("a message that the server refuses is marked, and the ones after it still arrive", async () => {
  const browser = new Browser({ limits: { message: 20 }, script: [{ say: "Hm." }] });
  const chat = browser.connect();
  chat.subscribe(() => {});
  chat.send("This is much longer than it may be.");
  chat.send("Short.");
  assert.equal(chat.messages.length, 2, "both wait until the chat is open");
  await browser.until(() => read(chat).includes("agent: Hm."));
  assert.deepEqual(read(chat).filter((m) => m.startsWith("you")), ["you: This is much longer than it may be. [refused]", "you: Short."]);
  assert.equal(chat.messages.find((m) => m.state === "refused")!.problem, "too_long");
});

test("messages above the limit wait as long as the server says, and stay in order", async () => {
  const browser = new Browser({ limits: { perMinute: 2 }, script: Array(9).fill({ say: "Hm." }) });
  const chat = browser.connect();
  chat.subscribe(() => {});
  for (const text of ["one", "two", "three"]) chat.send(text);
  await browser.server.clock.pass(30_000);
  assert.equal(chat.messages.at(-1)!.state, "sending");
  await browser.server.clock.pass(40_000);
  assert.deepEqual(read(chat).filter((m) => m.startsWith("you")), ["you: one", "you: two", "you: three"]);
  assert.equal(browser.sent("messages").length, 4, "only one request was refused");
});

test("the client reports a lost connection, and reconnects right away when the user returns to the page", async () => {
  const page = putPage(true);
  const browser = new Browser();
  const chat = browser.connect();
  const statuses = new Set<string>();
  chat.subscribe(() => statuses.add(chat.status));
  let breakDown!: () => void;
  browser.network = (send) => async (url, init) => {
    const response = await send(url, init);
    if (!url.endsWith("/stream")) return response;
    const down = new TransformStream<Uint8Array, Uint8Array>({
      start: (controller) => void (breakDown = () => controller.error(new TypeError("network error"))),
    });
    return new Response(response.body!.pipeThrough(down), response);
  };
  await browser.until(() => read(chat).length === 1);
  const online = browser.network;
  browser.network = () => async () => { throw new TypeError("fetch failed"); };
  breakDown();
  chat.send("I'd like to join a class");
  await browser.server.clock.pass(120_000);
  assert.deepEqual([chat.status, chat.messages.at(-1)!.state], ["offline", "sending"]);
  const tries = browser.requests.length;
  await browser.server.clock.pass(60_000);
  assert.ok(browser.requests.length - tries <= 16, "it doesn't retry too often");

  browser.network = online;
  page.look(true);
  await browser.server.clock.pass(100);
  assert.equal(chat.status, "open", "it doesn't wait for the next retry when the user comes back");
  await browser.until(() => chat.choices.length > 0);
  assert.deepEqual(read(chat), whole.slice(0, 4));

  statuses.clear();
  breakDown();
  await browser.server.clock.pass(2000);
  assert.deepEqual([...statuses], [], "a short interruption isn't reported");
});

test("when the computer goes offline, the client reports it right away and doesn't wait for pending responses", async () => {
  const network = putNetwork();
  const browser = new Browser();
  const online = browser.network;
  /** If true, responses stop in the middle without an error. */
  let gone = false;
  browser.network = (send) => async (url, init) => {
    if (gone) return new Promise<never>((_, reject) => init.signal!.addEventListener("abort", () => reject(new Error("aborted"))));
    const response = await send(url, init);
    const { readable, writable } = new TransformStream<Uint8Array, Uint8Array>({ transform: (part, out) => { if (!gone) out.enqueue(part); } });
    if (response.body === null) return response;
    void response.body.pipeTo(writable, { signal: init.signal! }).catch(() => {});
    return new Response(readable, response);
  };
  const chat = browser.connect();
  chat.subscribe(() => {});
  await browser.until(() => read(chat).length === 1);

  gone = true;
  chat.send("I'd like to join a class");
  await browser.server.clock.pass(1000);
  assert.equal(chat.status, "open", "the client can't know yet");
  network.turn(false);
  assert.equal(chat.status, "offline");
  browser.network = () => async () => { throw new TypeError("fetch failed"); };
  await browser.server.clock.pass(20_000);
  browser.network = online;
  network.turn(true);
  await browser.server.clock.pass(100);
  assert.deepEqual([chat.status, read(chat)[1]], ["open", whole[1]]);
});

test("the client works in older versions of Safari, which don't have AbortSignal.any", async (t) => {
  t.mock.method(AbortSignal, "any", () => { throw new TypeError("AbortSignal.any is not a function"); });
  const browser = new Browser();
  const chat = browser.connect();
  const leave = chat.subscribe(() => {});
  await browser.until(() => read(chat).length === 1);
  assert.equal(chat.status, "open");
  leave();
});

test("a connection that sends nothing is given up and opened again", async () => {
  const browser = new Browser();
  browser.network = (send) => async (url, init) => {
    if (!url.endsWith("/stream") || browser.requests.filter((r) => r.what === "stream").length > 1) return send(url, init);
    return new Response(new ReadableStream({ start: (controller) => init.signal!.addEventListener("abort", () => controller.error(new Error("aborted"))) }));
  };
  const chat = browser.connect();
  chat.subscribe(() => {});
  await browser.server.clock.pass(39_000);
  assert.deepEqual(read(chat), []);
  await browser.server.clock.pass(3000);
  assert.deepEqual(read(chat), whole.slice(0, 1));
});

test("the client doesn't retry constantly if the server can't continue the chat", async () => {
  const inner = memoryStore();
  let down = false;
  const store: Store = { ...inner, append: async (...entries) => { if (down) throw new Error("the disk is full"); return inner.append(...entries); } };
  const browser = new Browser({ store, script: Array(99).fill({ say: "Hm." }) });
  const chat = browser.connect();
  const statuses = new Set<string>();
  chat.subscribe(() => statuses.add(chat.status));
  await browser.until(() => read(chat).length === 1);
  await browser.server.clock.pass(1000);
  down = true;
  chat.send("Hello?");
  const before = browser.requests.length;
  await browser.server.clock.pass(120_000);
  assert.ok(browser.requests.length - before < 40, `${browser.requests.length - before} requests in two minutes`);
  assert.ok(statuses.has("offline"));
  down = false;
  await browser.until(() => read(chat).at(-1) === "agent: Hm.");
  assert.equal(read(chat).filter((line) => line.startsWith("you")).length, 1);
});

test("if a sent message doesn't show up in the stream, the stream is on the wrong server and is opened again", async () => {
  const store = memoryStore();
  const made = studio();
  const browser = new Browser({}, new Hosted(made, { store, script: booking }));
  const other = new Hosted(made, { store, script: booking, clock: browser.server.clock });
  const chat = browser.connect();
  chat.subscribe(() => {});
  await browser.until(() => read(chat).length === 1);
  await browser.server.clock.pass(1000);
  browser.network = () => (url, init) => other.request(url, init); // A second server was added, and it now gets the requests of this chat.
  chat.send("I'd like to join a class");
  await browser.server.clock.pass(20_000);
  assert.deepEqual(read(chat), whole.slice(0, 4));
});

test("the client handles errors from a proxy, and a page that throws while drawing", async (t) => {
  const logged = t.mock.method(console, "error", () => {});
  const browser = new Browser({ script: [{ say: "Hm." }] });
  let busy = true;
  browser.network = (send) => async (url, init) => {
    const date = { "retry-after": "Wed, 23 Dec 2026 12:00:00 GMT" };
    return busy && url.endsWith("/messages") ? new Response("<h1>Busy</h1>", { status: 503, headers: date }) : send(url, init);
  };
  const chat = browser.connect();
  chat.subscribe(() => { throw new Error("no such element"); });
  chat.send("Hello?");
  await browser.server.clock.pass(20_000);
  const tries = browser.sent("messages").length;
  assert.ok(tries > 2 && tries < 10, `${tries} tries in 20 seconds`);
  busy = false;
  await browser.until(() => read(chat).at(-1) === "agent: Hm.");
  assert.equal(browser.requests.filter((r) => r.what === "stream").length, 1);
  assert.match(String(logged.mock.calls[0]!.arguments[1]), /no such element/);

  for (const body of ["null", '{"error":"Sign in first"}']) {
    browser.network = () => async () => new Response(body, { status: 401 });
    const refused = browser.connect();
    refused.subscribe(() => {});
    refused.send("Hello?");
    await browser.until(() => refused.status === "failed");
    assert.deepEqual(refused.problem, { code: "refused", message: "The server responded with status 401." });
    await browser.until(() => read(refused)[0] === "you: Hello? [refused]");
  }
});

/** Creates a fake `sessionStorage`, and returns its contents. */
function putStorage(): Map<string, string> {
  const items = new Map<string, string>();
  const sessionStorage = {
    getItem: (name: string) => items.get(name) ?? null,
    setItem: (name: string, value: string) => void items.set(name, value), removeItem: (name: string) => void items.delete(name),
  };
  Object.defineProperty(globalThis, "sessionStorage", { value: sessionStorage, configurable: true });
  return items;
}

test("after a reload, the page shows the same chat, as long as it hasn't ended", async () => {
  const browser = new Browser();
  const kept = putStorage();
  const chat = browser.connect({ remember: "tab" });
  const leave = chat.subscribe(() => {});
  await browser.until(() => read(chat).length === 1);
  leave();

  const again = browser.connect({ remember: "tab" });
  again.subscribe(() => {});
  await browser.until(() => read(again).length === 1);
  assert.equal(again.id, chat.id);
  again.end();
  await browser.until(() => again.status === "ended");
  assert.equal(kept.size, 0);
});

test("if the server no longer has the chat, a new one is opened", async () => {
  putStorage();
  const before = new Browser();
  const chat = before.connect({ remember: "tab" });
  chat.subscribe(() => {});
  await before.until(() => read(chat).length === 1);

  const after = new Browser();
  const next = after.connect({ remember: "tab" });
  next.subscribe(() => {});
  next.send("I'd like to join a class");
  await after.until(() => next.choices.length > 0);
  assert.notEqual(next.id, chat.id);
  assert.deepEqual(read(next), whole.slice(0, 4), "what the user wrote right away isn't lost");
});

test("the client doesn't retry if the token is invalid", async () => {
  const browser = new Browser();
  const chat = browser.connect({ id: "abc", token: "dct_wrong" });
  chat.subscribe(() => {});
  await browser.server.clock.pass(60_000);
  assert.deepEqual([chat.status, chat.problem?.code, browser.requests.length], ["failed", "unauthorized", 1]);
});

test("there is only a stream while something is subscribed", async () => {
  const browser = new Browser();
  const streams: AbortSignal[] = [];
  browser.network = (send) => (url, init) => {
    if (url.endsWith("/stream")) streams.push(init.signal!);
    return send(url, init);
  };
  const chat = browser.connect();
  const draw = (): (() => void) => chat.subscribe(() => {});
  draw()();
  const leave = draw(); // In development, React subscribes twice like this.
  await browser.until(() => read(chat).length === 1);
  assert.equal(streams.length, 1);
  leave();
  await browser.server.clock.pass(100);
  assert.equal(streams[0]!.aborted, true);
  draw();
  await browser.server.clock.pass(100);
  assert.equal(streams.length, 2);
  assert.deepEqual(read(chat), whole.slice(0, 1));
});

test("without a subscriber, unsent messages are kept until there is one again", async () => {
  const browser = new Browser();
  const chat = browser.connect();
  const leave = chat.subscribe(() => {});
  await browser.until(() => read(chat).length === 1);
  const online = browser.network;
  browser.network = () => async () => { throw new TypeError("fetch failed"); };
  chat.send("I'd like to join a class");
  await browser.server.clock.pass(20_000);
  leave();
  await browser.server.clock.pass(100);
  const tries = browser.sent("messages").length;
  await browser.server.clock.pass(600_000);
  assert.equal(browser.sent("messages").length, tries);

  browser.network = online;
  await browser.server.clock.pass(60_000);
  chat.subscribe(() => {});
  await browser.until(() => chat.choices.length > 0);
  assert.deepEqual(read(chat), whole.slice(0, 4));
});

test("an action just before the page closes still arrives", async () => {
  const browser = new Browser();
  const chat = browser.connect();
  const leave = chat.subscribe(() => {});
  await browser.until(() => read(chat).length === 1);
  chat.end();
  leave();
  await browser.server.clock.pass(1000);
  assert.equal(browser.sent("end").length, 1);
});

test("two tabs show the same chat, and the first answer counts", async () => {
  const browser = new Browser({ script: [...booking, { say: "Fine, I won't." }] });
  putStorage();
  const chat = browser.connect({ remember: "tab" });
  chat.subscribe(() => {});
  await browser.until(() => read(chat).length === 1);
  const tab = browser.connect({ remember: "tab" });
  tab.subscribe(() => {});
  chat.press(true);
  assert.equal(chat.messages.length, 1, "nothing is being asked");
  tab.send("I'd like to join a class");
  await browser.until(() => chat.choices.length > 0);
  chat.send("Friday at 6 PM");
  await browser.until(() => read(tab).at(-1) === whole[5] && !tab.busy);
  tab.send("Kim");
  await browser.until(() => chat.asking !== null && tab.asking !== null);
  let last: Promise<unknown> = Promise.resolve();
  browser.network = (send) => (url, init) => { // What was sent first arrives first.
    const answer = last.then(() => send(url, init));
    last = answer;
    return answer;
  };
  tab.press(false);
  chat.press(true);
  await browser.until(() => [chat, tab].every((one) => read(one).at(-1) === "agent: Fine, I won't."));
  assert.deepEqual(read(chat), [...whole.slice(0, 9), "you: (no)", "agent: Fine, I won't."]);
  assert.deepEqual(chat.messages, tab.messages);
});

test("a question disappears together with its answer, even if the events arrive one by one", async () => {
  const browser = new Browser({ script: [...booking, { say: "" }] });
  browser.network = (send) => async (url, init) => {
    const response = await send(url, init);
    if (!url.endsWith("/stream")) return response;
    const apart = new TransformStream<string, string>({
      transform: (part, controller) => { for (const frame of part.split(/(?<=\n\n)/)) controller.enqueue(frame); },
    });
    return new Response(response.body!.pipeThrough(new TextDecoderStream()).pipeThrough(apart).pipeThrough(new TextEncoderStream()), response);
  };
  const chat = browser.connect();
  const asking = new Set<unknown>();
  chat.subscribe(() => { if (chat.messages.some((m) => m.yes !== undefined && m.state === "sent")) asking.add(chat.asking); });
  await book(browser, chat);
  assert.deepEqual(read(chat), whole);
  assert.deepEqual([...asking], [null]);
});
