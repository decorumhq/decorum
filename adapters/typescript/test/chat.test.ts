import assert from "node:assert/strict";
import { test } from "node:test";
import { actionsFor, type ChatEvent, feedOf, issue, memoryStore, Refusal, type Store } from "../src/chat/index.ts";
import { act, agent, Conversation, given, type Line, lookup, say, ScriptedModel } from "../src/index.ts";
import { booking, Hosted, type Page, site, soon, studio } from "./hosted.ts";
import { Stage } from "./stage.ts";

/* Chats over HTTP. The tests send the requests that a web page would send, and check what the page would receive. */

/** Sends the messages that `booking` expects, up to the question. The model's replies arrive sentence by sentence. */
async function upToTheQuestion(page: Page): Promise<ChatEvent> {
  const says = async (text: string, reply: string): Promise<void> => {
    assert.equal(await page.post("messages", { text, key: text }), 202);
    await page.until({ type: "say", text: reply });
  };
  await says("I'd like to join a class", "Which one would you like?");
  await page.until({ type: "busy", busy: false });
  await says("Friday at 6 PM", "What is your name?");
  await page.until({ type: "busy", busy: false });
  await says("Kim", "A place on Friday at 6 PM for Kim. Shall I book it?");
  return page.until({ type: "ask", button: false });
}

test("your own server can handle the same actions with `actionsFor`", async () => {
  const hello = agent({ role: "x", opening: "Hi.", can: { join: act("joins", { confirm: "Shall I?", button: true, do: () => {}, done: "You're in." }) } });
  const stage = await new Stage(hello, { script: [{ note: { want: "join" } }] }).begin();
  const actions = actionsFor(hello, { message: 100, perMinute: 1 });
  assert.deepEqual([...actions.keys()], ["messages", "press", "heard", "language", "end"]);
  const take = (what: string, body: object): void => actions.get(what)!({ ...body })(stage.talk, stage.clock.now());
  take("messages", { text: "I want to join", key: "1" });
  take("messages", { text: "I want to join", key: "1" });
  await stage.pass(1000);
  const refused = (code: string) => (error: unknown) => error instanceof Refusal && error.code === code && error.response.status === error.status;
  assert.throws(() => take("messages", { text: "Now!", key: "2" }), refused("too_fast"));
  assert.throws(() => take("messages", { text: "x".repeat(101), key: "3" }), refused("too_long"));
  const { asking } = stage.talk;
  take("press", { id: asking, yes: true });
  assert.throws(() => take("press", { id: 99, yes: true }), refused("not_asked"));
  await stage.pass(1000);
  assert.equal(stage.transcript, "decorum: Hi.\ndecorum: Shall I?\ndecorum: You're in.");
});

test("a complete chat with choices, a question, a button press and an end", async () => {
  const server = new Hosted(studio(), { script: [...booking, { say: "" }] });
  const page = await (await server.open()).listen();
  assert.equal((await page.until({ type: "say" }) as { text: string }).text, "Hello, this is Robin, an AI.");

  const { id } = await upToTheQuestion(page) as { id: number };
  assert.equal(await page.post("press", { id, yes: true }), 202);
  await page.until({ type: "say", text: "You're in." });
  assert.equal(await page.post("end"), 202);
  assert.equal((await page.until({ type: "end" }) as { reason: string }).reason, "gone");

  assert.equal(page.transcript, [
    "robin: Hello, this is Robin, an AI.", "them: I'd like to join a class", "robin: Let me see.", "robin: Which one would you like?",
    "them: Friday at 6 PM", "robin: Friday it is. What is your name?", "them: Kim", "robin: Thank you, Kim.",
    "robin: A place on Friday at 6 PM for Kim. Shall I book it?", "them: (yes)", "robin: You're in.",
  ].join("\n"));
  const offers = page.events.flatMap((e) => (e.type === "choices" ? [e.choices] : []));
  assert.deepEqual(offers, [["Monday at 9 AM", "Friday at 6 PM"], []], "choices are offered when it's the user's turn, and removed once they've picked one");
  const asks = page.events.flatMap((e) => (e.type === "ask" ? [e.id] : []));
  assert.deepEqual(asks, [id, 0]);
  assert.deepEqual(page.events.map((e) => e.n), page.events.map((_, i) => i + 1));
  assert.equal(await page.post("messages", { text: "One more thing", key: "late" }), 409);
  const again = await page.at(server).listen();
  await again.until({ type: "end" });
  assert.deepEqual(again.events, page.events, "an ended chat can still be read");
  assert.deepEqual(server.errors, []);
});

test("the last event says how the chat ended", async () => {
  const last = async (reply: Line, said: string, options: Partial<Parameters<typeof agent>[0]> = {}): Promise<object> => {
    const quiet = Array<Line>(5).fill({ say: "Are you still there?" });
    const server = new Hosted(agent({ role: "x", opening: "Hello.", ...options }), { script: [reply, ...quiet] });
    const page = await (await server.open()).listen();
    await page.post("messages", { text: said, key: "k" });
    for (let i = 0; i < 20; i++) {
      await server.clock.pass(10_000);
      for (const event of page.events) if (event.type === "close") await page.post("heard", { id: event.id });
    }
    const { n, ...event } = page.events.at(-1)!;
    assert.equal(n, page.events.length);
    assert.equal((await page.request("messages", { method: "POST", body: '{"text":"Hi","key":"x"}' })).status, 409);
    return event;
  };
  assert.deepEqual(await last({ say: "Goodbye.", note: { bye: "bye" } }, "That was all, bye."), { type: "end", reason: "done" });
  assert.deepEqual(await last({ say: "I'll get someone.", note: { human: true } }, "A person, please.", { human: true }), { type: "person", reason: "they need a person" });
  assert.deepEqual(await last({ say: "Sure." }, "One moment.", { pace: { quiet: 9000, nudges: 1 } }), { type: "end", reason: "quiet" });
});

test("a yes in words counts if the user has seen the question", async () => {
  const server = new Hosted(studio(), { script: [...booking, { say: "Great!" }, { say: "" }] });
  const page = await (await server.open()).listen();
  const { id } = await upToTheQuestion(page) as { id: number };
  assert.equal(await page.post("heard", { id }), 202);
  assert.equal(await page.post("messages", { text: "yes", key: "yes", seen: id }), 202);
  await page.until({ type: "say", text: "You're in." });
  assert.doesNotMatch(page.transcript, /Great!/, "the model said this before the act was done, so it's dropped");
});

test("a page that reconnects gets every event exactly once", async () => {
  const server = new Hosted(studio(), { script: [...booking, { say: "" }] });
  const page = await (await server.open()).listen();
  const other = await page.at(server).listen();
  await page.until({ type: "say" });
  page.hangUp();
  const { id } = await upToTheQuestion(other) as { id: number };
  await page.listen(page.events.at(-1)!.n);
  await page.until({ type: "ask", id });
  assert.deepEqual(page.events, other.events);
  await page.post("press", { id, yes: false });
  await Promise.all([page.until({ type: "press", yes: false }), other.until({ type: "press", yes: false })]);
  assert.deepEqual(page.events, other.events);

  const late = await other.request(`stream?after=${id}`);
  const first = (await late.body!.pipeThrough(new TextDecoderStream()).getReader().read()).value;
  assert.equal(first, ": \n\n", "the server sends something right away, so that the headers get through");
});

test("another server with the same store continues the chat with the same events", async () => {
  const store = memoryStore();
  const made = studio();
  const before = new Hosted(made, { store, script: [...booking, { say: "Hello!" }] });
  const page = await (await before.open()).listen();
  const { id } = await upToTheQuestion(page) as { id: number };
  await page.post("heard", { id });

  const after = new Hosted(made, { store, script: [{ say: "" }] });
  const same = await page.at(after).listen();
  await same.until({ type: "ask", id });
  assert.deepEqual(same.events, page.events);
  assert.equal(await same.post("press", { id, yes: true }), 202);
  await same.until({ type: "say", text: "You're in." });

  // The first server doesn't know that yet. When it tries to store something, it notices, and drops the chat.
  assert.equal(await page.post("messages", { text: "Hello?", key: "x" }), 503);
  const { log } = (await store.load(page.opened.id))!;
  assert.deepEqual(feedOf(made.spec, log), same.events, "nothing from the first server got into the log");
  assert.deepEqual(before.errors, []);
});

test("a message that is sent twice only counts once", async () => {
  const server = new Hosted(studio(), { script: [{ say: "Sure." }] });
  const page = await (await server.open()).listen();
  const once = { text: "Can you help me?", key: "k1" };
  assert.deepEqual(await Promise.all([page.post("messages", once), page.post("messages", once)]), [202, 202]);
  await page.until({ type: "say", text: "Sure." });
  assert.equal(await page.post("messages", once), 202);
  assert.deepEqual(page.events.filter((e) => e.type === "you").map(({ text, key }) => ({ text, key })), [once]);
  assert.equal(server.model.requests.length, 1);
});

for (const again of [true, false]) {
  test(`after a crash during an act, the act ${again ? "with `again` is run once more" : "without `again` isn't run a second time"}`, async () => {
    const store = memoryStore();
    const keys: string[] = [];
    const made = studio((key) => { keys.push(key); return keys.length === 1 ? new Promise(() => {}) : true; }, again);
    const before = new Hosted(made, { store, script: booking });
    const page = await (await before.open()).listen();
    const { id } = await upToTheQuestion(page) as { id: number };
    await page.post("press", { id, yes: true });
    await soon(() => keys.length === 1);

    const after = new Hosted(made, { store, script: [{ say: "I cannot tell whether it went through." }, { say: "" }] });
    const same = await page.at(after).listen(page.events.at(-1)!.n);
    await same.until({ type: "say", text: again ? "You're in." : "I cannot tell whether it went through." });
    assert.deepEqual(keys, again ? [keys[0], keys[0]] : [keys[0]]);
  });
}

test("an act only runs once the log up to it is stored, and doesn't run if that fails", async () => {
  const inner = memoryStore();
  let hold: Promise<void> | undefined;
  const store: Store = { ...inner, append: async (...entries) => { await hold; return inner.append(...entries); } };
  const booked: string[] = [];
  const server = new Hosted(studio((key) => { booked.push(key); return true; }), { store, script: booking });
  const page = await (await server.open()).listen();
  const { id } = await upToTheQuestion(page) as { id: number };
  let fail!: (error: Error) => void;
  hold = new Promise((_, reject) => (fail = reject));
  const pressed = page.post("press", { id, yes: true });
  await server.clock.pass(1000);
  assert.deepEqual(booked, []);
  fail(new Error("the disk is full"));
  await server.clock.pass(5000); // The server keeps trying for a while.
  assert.equal(await pressed, 503);
  assert.deepEqual(booked, []);
  assert.deepEqual([...new Set(server.errors.map(String))], ["Error: the disk is full"]);

  // The chat continues from what's stored, and there the question is still open.
  hold = undefined;
  assert.equal(await page.post("press", { id, yes: true }), 202);
  await soon(() => booked.length === 1);
});

test("an idle chat is removed from memory, and loaded again when the user is back", async () => {
  let loads = 0;
  const inner = memoryStore();
  const store: Store = { ...inner, load: (id) => { loads++; return inner.load(id); } };
  const server = new Hosted(studio(), { store, idle: 60_000, script: [{ say: "Sure." }] });
  const page = await (await server.open()).listen();
  await page.until({ type: "say" });
  await server.clock.pass(300_000);
  assert.equal(await page.post("heard", { id: 0 }), 202);
  assert.equal(loads, 0, "a page was connected");
  page.hangUp();
  await server.clock.pass(61_000);
  assert.equal(await page.post("messages", { text: "Still there?", key: "k" }), 202);
  assert.equal(loads, 1);
  await page.listen(page.events.at(-1)!.n);
  await page.until({ type: "say", text: "Sure." });
});

test("an act that waits until its line was heard isn't started after the chat was removed from memory", async () => {
  const calls: string[] = [];
  const connect = act("connect them to the owner", {
    confirm: false, away: true, wait: "Connecting you now.", limit: 60_000, do: (_, { key }) => { calls.push(key); return true; },
  });
  const server = new Hosted(agent({ role: "x", opening: "Hello.", can: { connect } }), { idle: 60_000, script: [{ note: { want: "connect" } }] });
  const page = await (await server.open()).listen();
  await page.post("messages", { text: "Can I talk to the owner?", key: "k" });
  await page.until({ type: "say", text: "Connecting you now." });
  page.hangUp(); // Nobody has reported the line as heard.
  await server.clock.pass(300_000);
  assert.deepEqual(calls, []);
});

test("a stream regularly sends something to keep the connection open", async () => {
  const server = new Hosted(studio());
  const page = await server.open();
  const reader = (await page.request("stream")).body!.pipeThrough(new TextDecoderStream()).getReader();
  const parts: string[] = [];
  void (async () => { for (let part = await reader.read(); !part.done; part = await reader.read()) parts.push(part.value); })();
  await server.clock.pass(45_000);
  assert.equal(parts.filter((part) => part === ": \n\n").length, 4);
  await reader.cancel();
});

test("a request needs a valid token for its chat, and `authorize` can refuse it", async () => {
  const server = new Hosted(studio(), { authorize: (request, { metadata }) => request.headers.get("cookie") !== "user=2" || metadata === "2" });
  const page = await server.open();
  const other = await server.open();
  const status = async (token: string, headers: Record<string, string> = {}): Promise<number> =>
    (await page.request("heard", { method: "POST", body: '{"id":1}', headers: { authorization: token, ...headers } })).status;
  const { id, token } = page.opened;
  assert.match(token, /^dct_[\w-]+\.[\w-]{43}$/);
  assert.equal(await status(`Bearer ${token}`), 202);
  assert.equal(await status(`Bearer ${token}`, { cookie: "user=2" }), 403);
  assert.equal(await status(`Bearer ${other.opened.token}`), 403);
  const now = server.clock.now();
  for (const bad of ["", "Bearer", "Bearer dct_", `Bearer ${token}x`, `Bearer ${token.slice(4)}`, `Bearer ${await issue(id, "other", now)}`, `Bearer ${await issue(id, "s3cret", now - 25 * 60 * 60_000)}`]) {
    assert.equal(await status(bad), 401, bad);
  }
  assert.equal((await new Hosted(studio()).request(`/chat/${id}/stream`, { headers: { authorization: `Bearer ${token}` } })).status, 404);
  const rotated = new Hosted(studio(), { secret: ["n3w", "s3cret"] });
  assert.equal((await rotated.request(`/chat/${id}/stream`, { headers: { authorization: `Bearer ${token}` } })).status, 404, "the old secret still counts");
  for (const missing of ["", [], undefined as unknown as string]) {
    assert.throws(() => new Hosted(studio(), { secret: missing }), /needs a `secret`/);
  }
});

test("invalid requests are refused with a code and a message", async () => {
  const server = new Hosted(studio(), { limits: { message: 10, body: 200 } });
  const page = await server.open();
  const refusal = async (what: string, body: string): Promise<[number, string]> => {
    const response = await page.request(what, { method: "POST", body });
    const { error } = await response.json() as { error: { code: string; message: string } };
    assert.match(error.message, /\.$/);
    return [response.status, error.code];
  };
  assert.deepEqual(await refusal("messages", "{"), [400, "not_json"]);
  assert.deepEqual(await refusal("messages", "[]"), [422, "invalid"]);
  assert.deepEqual(await refusal("messages", '{"text":" ","key":"a"}'), [422, "invalid"]);
  assert.deepEqual(await refusal("messages", '{"text":"Hi"}'), [422, "invalid"]);
  assert.deepEqual(await refusal("messages", '{"text":"Hi","key":"a","seen":-1}'), [422, "invalid"]);
  assert.deepEqual(await refusal("messages", '{"text":"Hello there","key":"a"}'), [422, "too_long"]);
  assert.deepEqual(await refusal("messages", JSON.stringify({ text: "Hi", key: "a", more: "x".repeat(200) })), [413, "too_large"]);
  assert.deepEqual(await refusal("press", '{"id":1,"yes":true}'), [409, "not_asked"]);
  assert.deepEqual(await refusal("press", '{"id":1}'), [422, "invalid"]);
  assert.deepEqual(await refusal("language", '{"language":"fr"}'), [422, "invalid"]);
  assert.deepEqual(await refusal("stream", "{}"), [405, "wrong_method"]);
  assert.deepEqual(await refusal("toString", "{}"), [404, "not_found"]);
  assert.equal((await server.request("/elsewhere")).status, 404);
  assert.equal((await server.request("/chat", { method: "POST", body: '{"given":{"customer":1}}' })).status, 422);
  assert.deepEqual(server.errors, []);
});

test("messages above the limit per minute are refused until the minute is over", async () => {
  const server = new Hosted(studio(), { limits: { perMinute: 2 }, script: Array(4).fill({ say: "Hm." }) });
  const page = await server.open();
  const send = (key: string) => page.request("messages", { method: "POST", body: JSON.stringify({ text: "Hi", key }) });
  assert.deepEqual([(await send("1")).status, (await send("2")).status], [202, 202]);
  const refused = await send("3");
  assert.deepEqual([refused.status, refused.headers.get("retry-after")], [429, "60"]);
  assert.equal((await send("2")).status, 202, "this message has already arrived");
  await server.clock.pass(61_000);
  assert.equal((await send("3")).status, 202);
});

test("pages from other origins can only use the chat if they're listed in `origins`", async () => {
  const server = new Hosted(studio(), { origins: ["https://friend.example"] });
  const from = (origin: string, method = "POST") => server.request("/chat", { method, headers: { origin }, ...(method === "POST" && { body: "{}" }) });
  assert.equal((await from(site)).status, 201);
  assert.equal((await from("https://stranger.example")).status, 403);
  assert.equal((await from("null")).status, 403);
  const friend = await from("https://friend.example");
  assert.deepEqual([friend.status, friend.headers.get("access-control-allow-origin")], [201, "https://friend.example"]);
  const asked = await from("https://friend.example", "OPTIONS");
  assert.equal(asked.status, 204);
  assert.match(asked.headers.get("access-control-allow-headers")!, /authorization/);
  const open = await new Hosted(studio(), { origins: ["*"] }).request("/chat", { method: "POST", headers: { origin: "https://stranger.example" } });
  assert.equal(open.headers.get("access-control-allow-origin"), "https://stranger.example");
});

test("`start` decides how a chat begins, and `tell` supplies values later", async () => {
  const customer = given<string>("the customer who is signed in");
  const orders = lookup("their orders", { needs: { customer }, do: ({ customer }) => `orders of ${customer}` });
  const server = new Hosted(agent({ role: "x", can: { orders } }), {
    start: (request, { given = {} }) => (request.headers.has("cookie") ? { given: { customer: `checked ${String(given["customer"])}` } }
      : Response.json({ error: { code: "sign_in", message: "Sign in first." } }, { status: 401 })),
    script: [{ note: { want: "orders" } }, { say: "Here they are." }, { note: { want: "orders" } }, { say: "And here." }],
  });
  assert.equal((await server.request("/chat", { method: "POST" })).status, 401);
  const response = await server.request("/chat", { method: "POST", headers: { cookie: "user=1" }, body: '{"given":{"customer":"kim"}}' });
  const { id, token } = await response.json() as { id: string; token: string };
  const says = (text: string) => server.request(`/chat/${id}/messages`, {
    method: "POST", headers: { authorization: `Bearer ${token}` }, body: JSON.stringify({ text, key: text }),
  });
  await says("My orders?");
  await soon(() => server.model.requests.length === 2);
  assert.match(server.model.requests[1]!.prompt.situation, /orders of checked kim/);
  await server.handler.tell(id, "customer", "sam");
  await says("And now?");
  await soon(() => server.model.requests.length === 4);
  assert.match(server.model.requests[3]!.prompt.situation, /orders of sam/);
  await assert.rejects(server.handler.tell("nobody", "customer", "x"), /chat doesn't exist/);
});

test("a value from `tell` arrives even if another server has continued the chat", async () => {
  const store = memoryStore();
  const made = agent({ role: "x", can: { customer: given<string>("the customer who is signed in") } });
  const [one, other] = [new Hosted(made, { store }), new Hosted(made, { store })];
  const { id } = (await one.open()).opened;
  for (const [server, value] of [[one, "kim"], [other, "sam"], [one, undefined]] as const) await server.handler.tell(id, "customer", value);
  const told = (await store.load(id))!.log.flatMap(({ event }) => (event.kind === "told" && event.fact === "customer" ? [event.value?.text] : []));
  assert.deepEqual(told, ["kim", "sam", undefined]);
});

test("the page can set the language of a chat, and change it later", async () => {
  const made = agent({
    role: "x", languages: ["en", "es"], opening: { en: "Hello.", es: "Hola." },
    fillers: { en: [], es: [] }, fallback: { en: "Once more?", es: "¿Otra vez?" },
  });
  const server = new Hosted(made, { limits: { perMinute: 3 } });
  const page = await (await server.open({ language: "es-MX" })).listen();
  await page.until({ type: "say", text: "Hola." });
  assert.deepEqual(page.events.filter((e) => e.type === "language").map((e) => e.language), ["es"]);

  assert.equal(await page.post("language", { language: "en" }), 202);
  await page.until({ type: "language", language: "en" });
  const { length } = page.events;
  assert.equal(await page.post("language", { language: "en" }), 202);
  assert.equal(page.events.length, length, "nothing has changed");
  assert.equal(await page.post("language", { language: "fr" }), 422);
  assert.equal(await page.post("language", { language: "es" }), 202);
  assert.equal(await page.post("language", { language: "en" }), 429, "changes count toward the limit, because each one makes the log longer");
});

test("`handoff` is called once, and only when the log is stored", async () => {
  const told: string[] = [];
  const store = memoryStore();
  const server = new Hosted(agent({ role: "x", opening: "Hello.", human: true }), {
    store, start: () => ({ metadata: "page 3" }), script: [{ say: "I'll get someone.", note: { human: true } }],
    handoff: ({ id, metadata, spec, log }, reason) => {
      assert.ok(log.length > 0);
      void store.load(id).then((kept) => told.push(`${metadata}: ${reason}, ${kept!.log.length === log.length}, ${feedOf(spec, log).at(-1)!.type}`));
    },
  });
  const page = await (await server.open()).listen();
  await page.post("messages", { text: "A person, please", key: "k" });
  for (const { id } of page.events.filter((e) => e.type === "say")) await page.post("heard", { id });
  await page.until({ type: "say", text: "I'll get someone." });
  await page.post("heard", { id: page.events.filter((e) => e.type === "say").at(-1)!.id });
  await page.until({ type: "person" });
  assert.deepEqual(told, ["page 3: they need a person, true, person"]);
});

test("the page gets an `end` event when the app ends the conversation", async () => {
  const stage = await new Stage(agent({ role: "x", opening: "Hello." })).begin();
  stage.talk.finish("Our time is up. Goodbye.");
  await stage.pass(0);
  assert.deepEqual(feedOf(stage.talk.spec, stage.talk.log).at(-1), { n: 5, type: "end", reason: "limit" });
});

test("what `start` returned for a chat still applies on another server", async () => {
  const store = memoryStore();
  const start = () => ({ opening: "Welcome back.", without: ["join"], given: {}, timeZone: "Asia/Tokyo" });
  const server = new Hosted(studio(), { store, start });
  const page = await (await server.open()).listen();
  await page.until({ type: "say", text: "Welcome back." });
  const [first] = page.events;

  const after = new Hosted(studio(), { store, script: [{ note: { want: "join" } }, { say: "I can't do that." }] });
  const same = await page.at(after).listen();
  await same.until({ type: "say" });
  assert.deepEqual(same.events[0], first);
  const asked = after.model.requests.length;
  await same.post("messages", { text: "Can I join?", key: "k" });
  await same.until({ type: "say" });
  assert.ok(after.model.requests.length > asked);
  assert.doesNotMatch(JSON.stringify(after.model.requests[asked]!.prompt), /book a place/);
});

test("a chat can't continue if the agent has changed", async () => {
  const store = memoryStore();
  const page = await new Hosted(studio(), { store }).open();
  const changed = new Hosted(agent({ role: "You are somebody else." }), { store });
  const response = await page.at(changed).request("stream");
  assert.equal(response.status, 410);
  assert.equal((await response.json() as { error: { code: string } }).error.code, "changed");
});

test("a page only reports the last line it shows, and the lines before it count as seen too", async () => {
  const notice = say("Payments are final.");
  const refund = say("There are no refunds.");
  const pay = act("pay", { needs: { notice, refund }, confirm: "Pay?", do: () => {} });
  const shown: number[] = [];
  const talk = new Conversation(agent({ role: "x", can: { pay } }), {
    model: new ScriptedModel([{ note: { want: "pay" } }]), today: "2026-12-22", output: { say: (id) => void shown.push(id), hush: () => {} },
  });
  talk.begin();
  talk.said("Pay");
  await new Promise((done) => setTimeout(done, 20));
  assert.ok(shown.length > 1);
  talk.heard(shown.at(-1)!);
  assert.deepEqual(["notice", "refund"].filter((name) => !talk.state.known.some((k) => k.fact === name)), []);
});
