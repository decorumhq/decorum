import assert from "node:assert/strict";
import { appendFile, mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { request as send, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { connect } from "../src/client.ts";
import { chat, issue } from "../src/chat/index.ts";
import { type Clock, type Entry, ScriptedModel } from "../src/index.ts";
import { addressOf, fileStore, listen, type ListenOptions } from "../src/node.ts";
import { booking, soon, studio } from "./hosted.ts";

/* A real server on this computer, and real files. */

const cleanUps: (() => unknown)[] = [];
after(async () => { for (const cleanUp of cleanUps) await cleanUp(); });

async function serve(handler: Parameters<typeof listen>[0], options: ListenOptions = {}): Promise<string> {
  const server: Server = await listen(handler, 0, { host: "127.0.0.1", ...options });
  cleanUps.push(() => { server.closeAllConnections(); server.close(); });
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}

async function folder(): Promise<string> {
  const path = await mkdtemp(join(tmpdir(), "decorum-"));
  cleanUps.push(() => rm(path, { recursive: true }));
  return path;
}

/** The real time. Its timers don't keep the process running when the tests are done. */
const clock: Clock = {
  now: Date.now,
  at(time, call) {
    const timer = setTimeout(call, time - Date.now()).unref();
    return () => clearTimeout(timer);
  },
};

const line = (n: number): Entry => ({ time: n, event: { kind: "tick" } });

test("a chat over real HTTP, stored in files, continues on a second server", async () => {
  const store = fileStore(await folder());
  const made = studio();
  const model = new ScriptedModel(booking);
  const first = await serve(chat(made, { model, store, clock, secret: "s3cret" }));
  const chatting = connect({ url: `${first}/chat` });
  const leave = chatting.subscribe(() => {});
  await soon(() => chatting.messages.length === 1);
  chatting.send("I'd like to join a class");
  await soon(() => chatting.choices.length === 2 && !chatting.busy);
  const { id, messages } = chatting;
  leave();

  const refused = await fetch(`${first}/chat/${id}/messages`, { method: "POST", body: "{}" });
  assert.deepEqual([refused.status, refused.headers.get("content-type")], [401, "application/json"]);
  const huge = await fetch(`${first}/chat`, { method: "POST", body: "x".repeat(1_000_000) });
  assert.deepEqual([huge.status, (await huge.json() as { error: { code: string } }).error.code], [413, "too_large"]);

  const { log } = (await store.load(id!))!;
  assert.ok(log.length > 3);
  const second = await serve(chat(made, { model, store, clock, secret: "s3cret" }));
  const again = connect({ url: `${second}/chat`, id: id!, token: await issue(id!, "s3cret", Date.now()) });
  cleanUps.push(again.subscribe(() => {}));
  await soon(() => again.messages.length === messages.length && again.choices.length === 2);
  assert.deepEqual(again.messages.map((m) => m.text), messages.map((m) => m.text));
});

test("a handler gets the client's address and learns when it disconnects, and its response is streamed", async () => {
  let gone = false;
  const seen: (string | undefined)[] = [];
  const address = await serve((request) => {
    seen.push(addressOf(request));
    request.signal.addEventListener("abort", () => (gone = true));
    return new Response(new ReadableStream({ start: (controller) => controller.enqueue(new TextEncoder().encode("first")) }));
  });
  const leave = new AbortController();
  const response = await fetch(address, { signal: leave.signal });
  const { value } = await response.body!.getReader().read();
  assert.equal(new TextDecoder().decode(value), "first");
  assert.equal(gone, false);
  leave.abort();
  await soon(() => gone);
  assert.deepEqual(seen, ["127.0.0.1"]);
});

test("a response that comes after the client has disconnected is cancelled", async () => {
  let asked = false;
  let cancelled = false;
  const body = new ReadableStream({ cancel: () => { cancelled = true; } });
  const address = await serve((request) => new Promise((resolve) => {
    asked = true;
    request.signal.addEventListener("abort", () => resolve(new Response(body)));
  }));
  const leave = new AbortController();
  const response = fetch(address, { signal: leave.signal });
  await soon(() => asked);
  leave.abort();
  await assert.rejects(response);
  await soon(() => cancelled);
});

test("with `proxy`, `addressOf` returns the last address in x-forwarded-for", async () => {
  const headers = { "x-forwarded-for": "1.1.1.1, 203.0.113.7" };
  const handler = (request: Request): Response => new Response(addressOf(request));
  assert.equal(await (await fetch(await serve(handler), { headers })).text(), "127.0.0.1");
  assert.equal(await (await fetch(await serve(handler, { proxy: true }), { headers })).text(), "203.0.113.7");
});

test("if a handler throws, the client gets a 500, and the server keeps running", async (t) => {
  t.mock.method(console, "error", () => {});
  let calls = 0;
  const address = await serve(() => { if (calls++ === 0) throw new Error("secret details"); return new Response("ok"); });
  const failed = await fetch(address);
  assert.equal(failed.status, 500);
  assert.doesNotMatch(await failed.text(), /secret/);
  assert.equal(await (await fetch(address)).text(), "ok");
  const status = await new Promise((resolve) => {
    const { hostname, port } = new URL(address);
    send({ hostname, port, path: "http://[", method: "GET" }, (response) => { response.resume(); resolve(response.statusCode); }).end();
  });
  assert.equal(status, 400);
});

test("the file store only appends at the right position, and ignores a half-written last line", async () => {
  const path = await folder();
  const store = fileStore(join(path, "chats"));
  assert.equal(await store.load("a1"), undefined);
  assert.equal(await store.append("a1", [line(1)], 0), false);
  await store.create("a1", { metadata: { campaign: "spring" } });
  await assert.rejects(store.create("a1", {}), /EEXIST/);
  assert.equal(await store.append("a1", [line(1), line(2)], 0), true);
  assert.equal(await store.append("a1", [line(9)], 0), false, "another server has written in the meantime");

  const file = join(path, "chats", "a1.jsonl");
  await appendFile(file, '{"time":3,"event":{"ki'); // The server crashed while it was writing.
  const same = fileStore(join(path, "chats"));
  assert.deepEqual(await same.load("a1"), { about: { metadata: { campaign: "spring" } }, log: [line(1), line(2)] });
  assert.equal(await same.append("a1", [line(3)], 2), true);
  assert.deepEqual((await same.load("a1"))!.log, [line(1), line(2), line(3)]);
  assert.equal((await readFile(file, "utf8")).split("\n").length, 5);
  for (const name of ["../a1", "", "a/b", "a.b"]) await assert.rejects(store.load(name), /only contain letters and digits/);
  assert.deepEqual(await readdir(path), ["chats"]);
});
