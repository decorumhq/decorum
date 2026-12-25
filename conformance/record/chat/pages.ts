/* The cases in `conformance/chat-client.jsonl.gz`: a page with the browser client, and everything that can happen to its requests. */
import { booking, type Case, classes } from "./cases.ts";
import { type Fate, type Network, type Outside, type Say, Stage } from "./stage.ts";
import type { Json } from "./world.ts";

const hm = (n: number): Say[] => Array.from({ length: n }, (_, i) => ({ say: `Answer ${i + 1}.` }));

/** One page and a server, which works unless something else is said. */
async function open(stage: Stage, agent: string, outside: Outside, { setup = {}, network = {}, options = {}, ...page }: {
  setup?: Json; network?: Partial<Network>; options?: Json; has?: readonly string[]; kept?: Json; listen?: boolean;
} = {}): Promise<Network> {
  await stage.server(agent, setup, outside);
  const way: Network = { server: "s1", ...network };
  await stage.page("p1", way, options, page);
  return way;
}

/** The page draws what's new. It takes two frames until that's on the screen. */
const draw = async (stage: Stage, who = "p1"): Promise<void> => {
  for (let i = 0; i < 2; i++) await stage.on(who, "frame");
};

/** Requests to this part of the address get these fates, one after the other. The others work. */
const fates = (path: string, ...list: Fate[]): Partial<Network> => {
  let n = 0;
  return { fate: ({ url }) => ((path === "" ? url === "/chat" : (url as string).endsWith(path)) ? list[n++] : undefined) };
};

const json = (status: number, body: unknown, more: Json = {}): Fate => ({ status, headers: [["content-type", "application/json"]], body: typeof body === "string" ? body : JSON.stringify(body), ...more });
const refusal = (status: number, code: string, more: Json = {}): Fate => json(status, { error: { code, message: `This is ${code}.` } }, more);
const frame = (event: Json): string => `id: ${event["n"]}\ndata: ${JSON.stringify(event)}\n\n`;
const opened = json(201, { id: "c1", token: "t1" });
/** A stream that isn't from a real server. */
const stream = (pieces: readonly (string | { hex: string })[], more: Json = {}): Fate => ({ status: 200, headers: [["content-type", "text/event-stream"]], pieces, ...more });
/** Nobody has to answer here, because every request has its fate. */
const alone = async (stage: Stage, fate: (request: Json, nth: number) => Fate, options: Json = {}, more: Json = {}, who = "p1"): Promise<void> =>
  stage.page(who, { server: "nobody", fate }, options, more);

export const pages: Case[] = [
  ["a complete chat on a page", "It shows what the user has done right away, and reports an utterance as heard once it's on the screen, which takes two frames.", async (stage) => {
    await open(stage, "studio", { script: [...booking(), { say: "" }], tools: { classes } });
    await draw(stage);
    await stage.on("p1", "send", { text: "I'd like to join a class" });
    await draw(stage);
    await stage.on("p1", "send", { text: "Friday at 6 PM", seen: 3 });
    await stage.on("p1", "send", { text: "Kim" });
    await draw(stage);
    await stage.on("p1", "press", { yes: true });
    await stage.on("p1", "press", { yes: false });
    await draw(stage);
    await stage.pass(20_000);
    await stage.on("p1", "end");
    await stage.on("p1", "send", { text: "Hello?" });
    await stage.pass(20_000);
  }],

  ["a slow network", "Everything takes 300 ms. What the user does in the meantime is sent one after the other, and its buttons are gone at once.", async (stage) => {
    await open(stage, "studio", { script: booking(), tools: { classes, join: () => ({ answer: { kind: "returned", answer: {} }, after: 2000 }) } }, { network: { delay: () => 300 } });
    await stage.pass(100);
    await stage.on("p1", "send", { text: "I'd like to join a class" });
    await stage.on("p1", "send", { text: "Friday at 6 PM" });
    await stage.pass(5000);
    await draw(stage);
    await stage.on("p1", "send", { text: "Kim" });
    await stage.pass(5000);
    await draw(stage);
    await stage.on("p1", "press", { yes: true });
    await stage.pass(100);
    await stage.on("p1", "press", { yes: true });
    await stage.on("p1", "send", { text: "Is it done?" });
    await stage.pass(10_000);
  }],

  ["a page that isn't in a browser", "Without frames and without a document, everything counts as seen.", async (stage) => {
    await open(stage, "hello", { script: hm(2) }, { has: [] });
    await stage.on("p1", "send", { text: "Hi" });
  }],

  ["a page that's hidden or collapsed", "What the user can't see isn't reported as heard. It's reported when they're back.", async (stage) => {
    await open(stage, "hello", { script: hm(9) });
    await stage.on("p1", "look", { visible: false });
    await draw(stage);
    await stage.on("p1", "send", { text: "one" });
    await draw(stage);
    await stage.on("p1", "look", { visible: true });
    await draw(stage);
    await stage.on("p1", "show", { visible: false });
    await stage.on("p1", "send", { text: "two" });
    await draw(stage);
    await stage.on("p1", "look", { visible: false });
    await stage.on("p1", "show", { visible: true });
    await draw(stage);
    await stage.on("p1", "look", { visible: true });
    await stage.on("p1", "frame");
    await stage.on("p1", "show", { visible: false }); // Between the two frames.
    await draw(stage);
    await stage.on("p1", "show", { visible: true });
    await draw(stage);
  }],

  ["answers in pieces", "Two utterances can be open at the same time. The rest of one that was interrupted becomes a new message.", async (stage) => {
    await open(stage, "studio", {
      script: [{ say: "Let me see.", note: { want: "join" }, after: 5000, pause: 700, pieces: 9 }, { say: "  There are two. One is on Monday, and one is on Friday.  ", after: 4000, pause: 900, pieces: 9 }, { say: "Fine." }],
      tools: { classes: () => ({ answer: { kind: "returned", answer: classes() }, after: 6000 }) },
    }, { has: [] });
    await stage.on("p1", "send", { text: "What do you have?" });
    await stage.pass(17_000);
    await stage.on("p1", "send", { text: "Friday" });
    await stage.pass(9000);
  }],

  ["languages", "The page changes the language. If the server refuses that, nothing is shown.", async (stage) => {
    await open(stage, "clinic", { script: hm(4) }, { options: { start: { language: "es", metadata: { page: 1 } } } });
    await stage.on("p1", "speak", { language: "en" });
    await stage.on("p1", "speak", { language: "fr" });
    await stage.on("p1", "send", { text: "Hi" });
  }],

  ["messages that are refused", "They stay on the page with the reason. A message that's empty isn't sent, and a refused button press disappears.", async (stage) => {
    await open(stage, "studio", { script: booking(), tools: { classes } }, { setup: { limits: { message: 30 } } });
    await stage.on("p1", "send", { text: " \n " });
    await stage.on("p1", "press", { yes: true });
    await stage.on("p1", "send", { text: "This text is much longer than it may be." });
    for (const text of ["I'd like to join a class", "Friday at 6 PM", "Kim"]) await stage.on("p1", "send", { text });
    stage.networks.set("p1", { server: "s1", ...fates("/press", refusal(409, "not_asked")) });
    await stage.on("p1", "press", { yes: false });
    await stage.on("p1", "press", { yes: false });
  }],

  ["too many messages", "The server says how long to wait, and the client sends the message again by itself.", async (stage) => {
    await open(stage, "hello", { script: hm(9) }, { setup: { limits: { perMinute: 1 } } });
    await stage.on("p1", "send", { text: "one" });
    await stage.pass(10_000);
    await stage.on("p1", "send", { text: "two" });
    await stage.pass(60_000);
  }],

  ["a large message", "Browsers only send a request after the page is gone if it's small.", async (stage) => {
    await alone(stage, ({ url }) => (url === "/chat" ? opened : url.endsWith("/stream") ? stream([": \n\n"], { ends: false }) : { status: 202 }));
    await stage.on("p1", "send", { text: "x".repeat(19_947) });
    await stage.on("p1", "send", { text: "x".repeat(19_948) });
  }],

  ["the stream breaks", "The page doesn't show that it's offline until the next attempt has failed too. It continues after the last event it has.", async (stage) => {
    const way = await open(stage, "hello", { script: hm(9) }, { network: fates("/stream", { parts: 2, then: "the connection broke" }, { fails: "no network" }, { fails: "no network" }, { fails: "no network" }) });
    await stage.pass(200);
    await stage.on("p1", "send", { text: "one" });
    await stage.pass(6000);
    await stage.stop("s1");
    await stage.pass(2000);
    await stage.server("hello", {}, { script: hm(3) }, "s2");
    way.server = "s2";
    await stage.pass(5000);
    await stage.on("p1", "send", { text: "two" });
  }],

  ["the stream says nothing", "The server sends a comment every 15 seconds. After 40 seconds without one, the client connects again.", async (stage) => {
    await open(stage, "hello", { script: hm(9) }, { network: fates("/stream", undefined, { parts: 3 }, "never arrives") });
    await stage.pass(50_000);
    await stage.on("p1", "network", { on: false });
    await stage.pass(1000);
    await stage.on("p1", "network", { on: true });
    await stage.pass(110_000);
  }],

  ["the network goes and comes back", "The browser tells the page. It gives up all requests, and tries again at once when the network is back.", async (stage) => {
    await open(stage, "hello", { script: hm(9) }, { network: { delay: () => 200 } });
    await stage.pass(1000);
    await stage.on("p1", "send", { text: "one" });
    await stage.pass(100);
    await stage.on("p1", "network", { on: false });
    await stage.on("p1", "send", { text: "two" });
    await stage.pass(100);
    await stage.on("p1", "network", { on: true });
    await stage.pass(3000);
  }],

  ["a response that's lost", "The client sends the same message again with the same key, and the server counts it once.", async (stage) => {
    await open(stage, "hello", { script: hm(9) }, { network: fates("/messages", { loses: "the connection broke" }, { fails: "no network", after: 100 }, undefined, { loses: "the connection broke" }) });
    await stage.on("p1", "send", { text: "one" });
    await stage.on("p1", "send", { text: "two" });
    await stage.pass(10_000);
    await stage.on("p1", "end");
    await stage.pass(10_000);
  }],

  ["a request without a response", "After 30 seconds, the client gives up and tries again.", async (stage) => {
    await open(stage, "hello", { script: hm(9) }, { network: fates("/messages", "never arrives") });
    await stage.on("p1", "send", { text: "one" });
    await stage.pass(35_000);
  }],

  ["a chat that can't be opened yet", "The pauses between the attempts get longer, up to 15 seconds. The user can already write.", async (stage) => {
    await open(stage, "hello", { script: hm(9) }, { network: fates("", ...Array.from({ length: 8 }, (_, i): Fate => ({ fails: `attempt ${i + 1}` }))) });
    await stage.on("p1", "send", { text: "Hello?" });
    await stage.pass(120_000);
  }],

  ["a chat that may not be opened", "The status is `failed`, and the reason is the one from the server.", async (stage) => {
    await open(stage, "desk", { start: () => ({ refusal: { status: 401, code: "sign_in", message: "Sign in first." } }) }, { options: { start: { given: { customer: "kim" } } } });
    await stage.on("p1", "send", { text: "Hello?" });
    await stage.pass(5000);
  }],

  ["responses from something in between", "A proxy answers with its own pages. The client looks at the status, and at `Retry-After` if it's a number.", async (stage) => {
    const html = { headers: [["content-type", "text/html"]] as const, body: "<h1>Bad gateway</h1>" };
    const list: Fate[] = [
      { status: 502, ...html }, { status: 503, headers: [["retry-after", "3"]], body: "" }, { status: 429, headers: [["retry-after", "Thu, 24 Dec 2026 12:10:00 GMT"]], body: "slow down" },
      { status: 408 }, json(500, { error: { code: "failed", message: "Something went wrong." } }), json(503, null), json(503, "[1]"), json(503, { error: "down" }), json(503, { error: { message: "no code" } }),
      { status: 429, headers: [["retry-after", "2.5"]], body: "{\"error\":{\"code\":\"too_fast\",\"message\":\"Wait.\"}}" }, { status: 429, headers: [["retry-after", "-4"]] },
    ];
    await open(stage, "hello", { script: hm(9) }, { network: fates("/messages", ...list, undefined, { status: 404, ...html }, { status: 302, headers: [["location", "/login"]] }, json(400, { error: {} }), json(413, { error: { code: "too_large", message: "Too large." } })) });
    await stage.on("p1", "send", { text: "one" });
    await stage.pass(150_000);
    for (const text of ["two", "three", "four", "five", "six"]) await stage.on("p1", "send", { text });
    await stage.pass(1000);
  }],

  ["a stream that's refused", "If trying again may help, the client does that. Otherwise, the status is `failed`.", async (stage) => {
    await open(stage, "hello", { script: hm(9) }, { network: fates("/stream", { status: 502, body: "x" }, refusal(503, "try_again", { headers: [["retry-after", "4"]] }), { parts: 2, then: "gone" }, refusal(410, "changed")) });
    await stage.pass(20_000);
    await stage.on("p1", "send", { text: "Hello?" });
    await stage.pass(5000);
    await alone(stage, ({ url }) => (url === "/chat" ? opened : { status: 404, headers: [["content-type", "text/html"]], body: "<h1>Not found</h1>" }), {}, {}, "p2");
  }],

  ["the chat ended elsewhere", "The server refuses a message because the conversation is over. The page has missed how it ended, so it connects again.", async (stage) => {
    await open(stage, "hello", { script: hm(9) }, { network: fates("/stream", { parts: 2 }) });
    await stage.page("p2", { server: "s1" }, { id: stage.shown("p1")["id"], token: stage.tokenFor(stage.shown("p1")["id"]) });
    await stage.on("p2", "end");
    await stage.on("p1", "send", { text: "Hello?" });
    await stage.pass(60_000);
  }],

  ["another server has the chat", "Its stream only gets comments, because another server has accepted the message. The client notices that an event is missing, and connects again.", async (stage) => {
    const way = await open(stage, "hello", { script: hm(9) });
    await stage.server("hello", {}, { script: hm(2) }, "s2");
    way.server = "s2";
    await stage.on("p1", "send", { text: "one" });
    await stage.pass(31_000);
    await stage.on("p1", "send", { text: "two" });
    await stage.pass(31_000);
  }],

  ["two pages with the same chat", "Both show the same events. What the user does on one of them also appears on the other.", async (stage) => {
    await open(stage, "studio", { script: booking(), tools: { classes } });
    const id = stage.shown("p1")["id"] as string;
    await stage.page("p2", { server: "s1", delay: () => 100 }, { id, token: stage.tokenFor(id) }, { has: [] });
    await stage.on("p1", "send", { text: "I'd like to join a class" });
    await stage.on("p2", "send", { text: "Friday at 6 PM" });
    await stage.pass(1000);
    await stage.on("p1", "send", { text: "Kim" });
    await stage.pass(1000);
    await stage.on("p2", "press", { yes: true });
    await stage.on("p1", "press", { yes: false });
    await stage.pass(1000);
    await stage.on("p1", "end");
    await stage.pass(1000);
  }],

  ["a chat that the browser remembers", "It's still there after the page was reloaded, unless the server doesn't have it anymore or it's over.", async (stage) => {
    await open(stage, "hello", { script: hm(9) }, { options: { remember: "tab" } });
    await stage.on("p1", "send", { text: "one" });
    const note = { "decorum /chat": JSON.stringify({ id: stage.shown("p1")["id"], token: stage.tokenFor(stage.shown("p1")["id"]) }) };
    const [tab, browser] = [{ kept: { tab: note } }, { kept: { browser: note } }];
    await stage.close("p1");
    await stage.page("p2", { server: "s1", ...fates("/heard", { fails: "no network" }, { status: 502 }) }, { remember: "tab" }, tab);
    await stage.pass(5000);
    await stage.on("p2", "end");
    await stage.page("p3", { server: "s1" }, { remember: "tab" }, tab);
    await stage.page("p4", { server: "s1", ...fates("/heard", refusal(410, "changed")) }, { remember: "browser" }, browser);
    await stage.page("p5", { server: "s1" }, { remember: "tab" }, { ...tab, has: ["document"] });
    await stage.page("p6", { server: "s1" }, {}, { kept: { tab: note, browser: note } });
    await stage.page("p7", { server: "s1", ...fates("/heard", { fails: "no network" }) }, { remember: "browser" }, browser);
    await stage.on("p7", "kept", { where: "browser", name: "decorum /chat" });
    await stage.pass(1000);
  }],

  ["a chat that the application has opened", "The page gets its id and its token. With only one of them, it opens a chat of its own.", async (stage) => {
    await stage.server("hello", {}, { script: hm(2) });
    const got = await stage.request("/chat", { method: "POST" });
    const { id, token } = JSON.parse(got.body!) as Json;
    await stage.page("p1", { server: "s1" }, { id, token, remember: "tab" });
    await stage.page("p2", { server: "s1" }, { id, start: { metadata: 1 } });
    await stage.page("p3", { server: "s1" }, { id, token: `${token.slice(0, -2)}xx` });
    await stage.page("p4", { server: "s1" }, { id: "", token: "" });
  }],

  ["listeners", "The client is connected while there's at least one. A listener that throws doesn't stop the others, and unsubscribing twice makes no difference.", async (stage) => {
    await open(stage, "hello", { script: hm(9) }, { listen: false, has: [] });
    await stage.pass(1000);
    await stage.on("p1", "send", { text: "one" });
    await stage.on("p1", "subscribe", { n: 1, throws: true });
    await stage.on("p1", "subscribe", { n: 2 });
    await stage.on("p1", "send", { text: "two" });
    await stage.on("p1", "leave", { n: 1 });
    await stage.on("p1", "leave", { n: 1 });
    await stage.on("p1", "send", { text: "three" });
    await stage.on("p1", "leave", { n: 2 });
    await stage.on("p1", "send", { text: "four" });
    await stage.pass(1000);
    await stage.on("p1", "subscribe", { n: 3 });
    await stage.world.give("p1", { kind: "leave", n: 3 });
    await stage.on("p1", "subscribe", { n: 4 });
    await stage.pass(1000);
  }],

  ["a listener that removes another one", "The other one still gets this change, and nothing after it.", async (stage) => {
    await open(stage, "hello", { script: hm(9) }, { listen: false, has: [] });
    await stage.world.give("p1", { kind: "subscribe", n: 1, drops: 2 });
    await stage.on("p1", "subscribe", { n: 2 });
    await stage.on("p1", "send", { text: "one" });
  }],

  ["nobody listens while something is being sent", "A request that fails then waits until somebody listens again.", async (stage) => {
    await open(stage, "hello", { script: hm(9) }, { network: { delay: () => 100, ...fates("/messages", { fails: "no network", after: 500 }, { fails: "no network" }) } });
    await stage.pass(1000);
    await stage.on("p1", "send", { text: "one" });
    await stage.on("p1", "send", { text: "two" });
    await stage.on("p1", "leave", { n: 1 });
    await stage.pass(5000);
    await stage.on("p1", "subscribe", { n: 2 });
    await stage.pass(300);
    await stage.on("p1", "leave", { n: 2 }); // Now it waits between two attempts.
    await stage.pass(5000);
    await stage.on("p1", "subscribe", { n: 3 });
    await stage.pass(5000);
  }],

  ["leaving while the chat is being opened", "The chat is opened anyway, and its stream only when somebody listens again.", async (stage) => {
    await open(stage, "hello", { script: hm(9) }, { network: { delay: () => 100 } });
    await stage.on("p1", "leave", { n: 1 });
    await stage.pass(1000);
    await stage.on("p1", "subscribe", { n: 2 });
    await stage.pass(1000);
  }],

  ["leaving before a chat is refused", "Nobody sees the reason, and the client doesn't ask again. The next listener gets it.", async (stage) => {
    await open(stage, "hello", {}, { network: fates("", refusal(403, "forbidden", { after: 100 })) });
    await stage.on("p1", "leave", { n: 1 });
    await stage.pass(1000);
    await stage.on("p1", "look", { visible: false });
    await stage.on("p1", "look", { visible: true });
    await stage.on("p1", "network", { on: true });
    await stage.on("p1", "subscribe", { n: 2 });
    await stage.pass(1000);
  }],

  ["the ending of a chat", "Afterwards, the page doesn't connect again, and the browser forgets the chat.", async (stage) => {
    await open(stage, "desk", { script: [{ say: "I'll get somebody.", note: { human: true } }] }, { options: { remember: "tab" } });
    await stage.on("p1", "send", { text: "A person, please" });
    await stage.on("p1", "send", { text: "Hello?" });
    await stage.on("p1", "leave", { n: 1 });
    await stage.pass(1000);
    await stage.on("p1", "subscribe", { n: 2 });
    await stage.on("p1", "network", { on: false });
    await stage.pass(20_000);
  }],

  ["how a stream is written", "Lines can end with CRLF. Comments, other fields and events that were there before are skipped, and a letter can be split between two parts.", async (stage) => {
    const tea = Buffer.from(frame({ n: 3, type: "say", id: 1, text: "🍵 ünd" }));
    const cup = tea.indexOf("🍵");
    await alone(stage, ({ url }, nth) => (url === "/chat" ? opened : !url.endsWith("/stream") ? { status: 202 } : nth > 1 ? "never arrives" : stream([
      ": \n\n",
      "id: 1\r\ndata: {\"n\":1,\"type\":\"say\",\"id\":1,\"text\":\" Hello\"}\r\n\r\n",
      "event: message\nretry: 5\ndata:{\"n\":2,\ndata:\"type\":\"say\",\"id\":1,\"text\":\", \"}\n\n",
      { hex: tea.subarray(0, cup + 1).toString("hex") }, { hex: tea.subarray(cup + 1, cup + 3).toString("hex") }, { hex: tea.subarray(cup + 3).toString("hex") },
      frame({ n: 2, type: "say", id: 1, text: "again" }) + frame({ n: 4, type: "close", id: 1 }),
      "id: 5\ndata: {\"n\":5,\"type\":\"busy\",\"busy\":true}\n", "\n",
      ": \n", "\n: \n\n: \n\n",
      frame({ n: 6, type: "something new", id: 9 }), frame({ n: 9, type: "you", id: 2, text: "from elsewhere" }),
      frame({ n: 10, type: "ask", id: 1, button: true }) + frame({ n: 11, type: "choices", fact: "x", choices: ["a", "b"] }), frame({ n: 12, type: "press", id: 1, yes: false }),
      frame({ n: 13, type: "language", language: "es" }) + frame({ n: 14, type: "say", id: 3, text: "  \n New " }) + frame({ n: 15, type: "say", id: 4, text: "One moment." }) + frame({ n: 16, type: "say", id: 3, text: "words" }),
      frame({ n: 17, type: "close", id: 3 }) + frame({ n: 18, type: "close", id: 99 }) + frame({ n: 19, type: "ask", id: 0, button: false }) + "id: 20\ndata: {\"n\":20,\"type\":\"bu",
    ], { pause: 10 })));
    await draw(stage);
    await stage.pass(2000);
    await draw(stage);
  }],

  ["a stream that isn't one", "An event that isn't valid JSON breaks the stream, and so does a body that ends right away. The client connects again. The first comment may be missing.", async (stage) => {
    const bad: Fate[] = [stream([": \n\n", "data: {oops\n\n"]), stream([]), stream([`data: ${JSON.stringify({ n: 1, type: "say", id: 1, text: "At once." })}\n\n`]), stream([": \n\n", frame({ n: 1, type: "say", id: 1, text: "Hi." })]), { status: 200, body: "" }, { status: 204 }, stream([": \n\n", frame({ n: 2, type: "end", reason: "done" }) + frame({ n: 3, type: "busy", busy: true })])];
    let n = 0;
    await alone(stage, ({ url }) => (url === "/chat" ? opened : url.endsWith("/stream") ? bad[n++] ?? "never arrives" : { status: 202 }));
    await stage.pass(60_000);
  }],

  ["a stream that only sends its first comment", "Every stream begins with one, so it doesn't show that the server still has the chat. The page is offline, and the pauses get longer.", async (stage) => {
    await alone(stage, ({ url }) => (url === "/chat" ? opened : url.endsWith("/stream") ? stream([": \n\n"]) : { status: 202 }));
    await stage.pass(20_000);
  }],

  ["an opening that isn't JSON", "The client tries again, because something in between may have answered.", async (stage) => {
    const list: Fate[] = [{ status: 200, body: "<h1>Hello</h1>" }, json(201, "{\"id\":\"c1\",\"token\":\"t1\"}")];
    await alone(stage, ({ url }) => (url === "/chat" ? list.shift() : url.endsWith("/stream") ? stream([": \n\n"], { ends: false }) : { status: 202 }));
    await stage.pass(2000);
  }],

  ["beats after a refusal", "If a message was refused because the conversation is over, the client doesn't trust the stream anymore. After any other refusal, it does.", async (stage) => {
    let n = 0;
    await alone(stage, ({ url }) => (url === "/chat" ? opened : url.endsWith("/stream") ? stream([": \n\n", frame({ n: 1, type: "say", id: 1, text: "Hi." }), ": \n\n", ": \n\n", ": \n\n"], { pause: 15_000, ends: false })
      : url.endsWith("/messages") ? (n++ === 0 ? refusal(422, "too_long") : refusal(409, "ended")) : { status: 202 }));
    await stage.on("p1", "send", { text: "one" });
    await stage.pass(50_000);
    await stage.on("p1", "send", { text: "two" });
    await stage.pass(20_000);
  }],

  ["beats without news", "After a message was accepted, its event should arrive before the next comment. Without that, the client doesn't trust the stream anymore.", async (stage) => {
    await alone(stage, ({ url }) => (url === "/chat" ? opened : url.endsWith("/stream") ? stream([": \n\n", frame({ n: 1, type: "say", id: 1, text: "Hi." }), ": \n\n", ": \n\n", ": \n\n", ": \n\n"], { pause: 15_000 }) : url.endsWith("/end") ? refusal(409, "ended") : { status: 202 }));
    await stage.pass(35_000);
    await stage.on("p1", "send", { text: "one" });
    await stage.pass(40_000);
    await stage.on("p1", "end");
    await stage.pass(1000);
  }],
];
