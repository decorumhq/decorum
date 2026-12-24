import assert from "node:assert/strict";
import { test } from "node:test";
import { readTwiml } from "../examples/22-phone-line/twilio/twiml.ts";
import { act, agent, given } from "../src/index.ts";
import { type Caller, memoryStore, type PhoneOptions, type Socket, transfer } from "../src/twilio/index.ts";
import { Line } from "./line.ts";

/* What callers hear when something fails, and what your code is told about it. */

const store = memoryStore();
const down = () => Promise.reject(new Error("the store is down"));
const message = /twilio: Please leave a message\.\n-: \(a tone\)\ncaller: Please call me back\.\n-: the call ends$/;

const greeter = (can = {}) => agent({ role: "You are a test.", opening: "Hello.", can });
const lock = (work: () => unknown, away = false) => act("lock the door", { confirm: false, away, do: work, done: "It is locked." });
const wanted = { note: { want: "lock" } };

test("callers can leave a message if the conversation can't start", async () => {
  for (const phone of [
    { store: { ...store, create: down } },
    { store: { ...store, create: () => new Promise<void>(() => {}) } },
    { start: () => { throw new Error("your code has failed"); } },
  ] satisfies Partial<PhoneOptions>[]) {
    const line = await new Line({ phone }).ring(30_000);
    assert.match(line.call.transcript, message);
    assert.deepEqual(line.messages.map(({ caller, seconds }) => [caller.from, seconds]), [["+15550100", 4]]);
    assert.equal(line.errors.length, 1);
  }
});

test("without a voicemail, callers hear an apology", async () => {
  const line = await new Line({ phone: { store: { ...store, create: down }, voicemail: undefined } }).ring();
  assert.equal(line.call.transcript, "twilio: I'm sorry, something is wrong on our side. Please call again later.\n-: the call ends");
});

test("every webhook sends a response that Twilio understands, even if the store fails", async () => {
  const line = await new Line({ phone: { store: { ...memoryStore(), load: down } } }).ring();
  line.restarts();
  const callee = { step: "none", call: line.call.sid };
  for (const [name, status, first] of [
    ["next", 200, "Say"], ["screen", 200, "Hangup"], ["done", 200, "Hangup"], ["voice", 200, "Say"],
    ["status", 500, undefined], // The call is already over.
  ] as const) {
    const answer = await line.call.post(`https://example.com/phone/${name}?${new URLSearchParams(callee)}`, { CallStatus: "completed" });
    assert.deepEqual([line.call.asked.at(-1)!.status, readTwiml(answer)[0]?.name], [status, first], name);
  }
});

test("a message isn't lost if `onMessage` fails", async () => {
  let tries = 0;
  const onMessage = () => { if (++tries < 3) throw new Error("the mailbox is full"); };
  const line = await new Line({ phone: { store: { ...store, create: down }, voicemail: { greeting: "Please leave a message.", onMessage } } }).ring(30_000);
  assert.equal(tries, 3);
  assert.deepEqual(line.call.asked.filter(({ name }) => name === "recording").map(({ status }) => status), [500, 500, 200]);
});

test("if the model keeps failing, callers are told, and can leave a message", async () => {
  const line = await new Line({ script: Array(8).fill({ fail: true }) }).ring();
  await line.says("Hello?", 8000);
  assert.match(line.reply, /^Sorry, I missed that/);
  await line.says("I said hello", 30_000);
  assert.match(line.call.transcript, message);
  await line.pass(30_000); // The model is still called for what the caller has said.
  assert.deepEqual(line.ended.map(({ reason }) => reason), ["failed"]);
});

test("if the relay can't be reached, it's tried once more", async () => {
  const line = new Line();
  line.handler = Object.assign(line.handler, { upgrade: (socket: Socket) => socket.close() });
  await line.ring(20_000);
  assert.equal(line.call.asked.filter(({ twiml }) => twiml.includes("<Connect")).length, 2);
  assert.match(line.call.transcript, message);
});

/** A call during which the store is down for `outage` milliseconds. */
async function without(outage: number) {
  let locked = 0;
  const memory = memoryStore();
  let broken = false;
  const line = await new Line({
    agent: greeter({ lock: lock(() => void locked++) }), script: [wanted],
    phone: { store: { ...memory, append: (...entries) => (broken ? down() : memory.append(...entries)) } },
  }).ring();
  broken = true;
  await line.says("Lock it", 1000);
  assert.deepEqual([locked, line.reply], [0, ""], "nothing is said or done before it's stored");
  await line.pass(outage);
  broken = false;
  await line.pass(5000);
  return { line, locked, stored: (await memory.load(line.call.sid))!.log };
}

test("if the store is down for a moment, the call waits and then continues", async () => {
  const { line, locked, stored } = await without(2000);
  assert.deepEqual([locked, line.call.heard.at(-1)!.text], [1, "It is locked."]);
  await line.call.hangsUp();
  await line.pass(0);
  assert.deepEqual(line.ended[0]!.talk.log.slice(0, stored.length), stored);
});

test("if the store stays down, the call goes to voicemail, and nothing is done", async () => {
  const { line, locked } = await without(60_000);
  assert.equal(locked, 0);
  assert.match(line.call.transcript, message);
  assert.deepEqual(line.ended.map(({ reason }) => reason), ["failed"]);
  assert.match(line.errors.join(), /storing a call: the store is down/);
});

test("if the server goes down during an act, the agent says that the result is unknown", async () => {
  let begun = 0;
  const make = () => greeter({ lock: lock(() => new Promise(() => void begun++)) });
  const unsure = { say: "I'm not sure whether it is locked." };
  const line = await new Line({ agent: make(), script: [wanted, unsure, unsure], phone: { store: memoryStore() } }).ring();
  await line.says("Lock it", 3000);
  line.restarts(make());
  line.call.drops();
  await line.pass(8000);
  assert.deepEqual([begun, line.call.heard.at(-1)!.text], [1, unsure.say]);
});

test("a call can't continue with a different agent", async () => {
  const line = await new Line({ agent: greeter(), phone: { store: memoryStore() } }).ring();
  line.restarts(agent({ role: "You are another test." }));
  line.call.drops();
  await line.pass(30_000);
  assert.match(line.call.transcript, message);
  assert.match(line.errors.join(), /the agent has changed since this call started/);
});

const knowing = () => agent({ role: "You are a test.", opening: "Hello.", always: { customer: given("their name") } });
/** Hangs up, and returns the name that the agent knew. */
async function nameIn(line: Line): Promise<string | undefined> {
  await line.call.hangsUp();
  await line.pass(0);
  assert.equal(line.ended.length, 1);
  return line.ended[0]!.talk.known.find(({ fact }) => fact === "customer")?.value.text;
}

test("if another server has taken over a call, the first one drops it, and the caller continues with the other", async () => {
  const line = await new Line({ agent: knowing(), script: Array(3).fill({ say: "I see." }), phone: { store: memoryStore() } }).ring();
  line.restarts(knowing());
  await line.handler.tell(line.call.sid, "customer", "Ada");
  await line.says("Are you there?");
  assert.equal(line.call.messages.length, 2, "with a new relay connection");
  assert.match(line.reply, /I see\./);
  assert.equal(await nameIn(line), "Ada");
});

test("a value from `tell` is known from the start if it's sent before the relay connects", async () => {
  const line = new Line({ agent: knowing() });
  const { handler } = line;
  line.handler = Object.assign(async (request: Request) => {
    const answer = await handler(request);
    if (request.url.endsWith("/voice")) await handler.tell(line.call.sid, "customer", "Ada");
    return answer;
  }, handler);
  await line.ring();
  assert.equal(line.reply, "Hello.");
  assert.equal(await nameIn(line), "Ada");
});

test("only an act with `away` can transfer the call", async () => {
  const line = await new Line({ agent: greeter({ lock: lock(() => transfer({ to: "+15550123" })) }), script: [wanted, { say: "Sorry." }] }).ring();
  await line.says("Lock it");
  assert.match(line.errors.join(), /lock returns a transfer, so it needs `away: true`/);
  assert.doesNotMatch(line.call.transcript, /ringing/);
});

test("a call ends when its time is up", async () => {
  const line = await new Line({ agent: greeter(), phone: { minutes: 0.5, goodbye: "Our time is up." }, script: Array(9).fill({ say: "I see." }) }).ring();
  await line.says("I have a long story");
  await line.says("It goes on and on", 20_000);
  assert.match(line.call.transcript, /agent: Our time is up\.\n-: the call ends$/);
  assert.deepEqual(line.ended.map(({ reason }) => reason), ["limit"]);
});

test("a silent caller is asked twice, and then the call ends", async () => {
  const line = await new Line({ agent: greeter(), script: [{ say: "Are you there?" }, { say: "Hello?" }, { say: "Goodbye." }] }).ring(60_000);
  assert.match(line.call.transcript, /Are you there\?\nagent: Hello\?\nagent: Goodbye\.\n-: the call ends$/);
  assert.deepEqual(line.ended.map(({ reason }) => reason), ["quiet"]);
});

test("`start` decides which calls to take, and what the agent knows about the caller", async () => {
  const seen: Caller[] = [];
  const known = await new Line({ agent: knowing(), phone: { start: (caller) => (seen.push(caller), { given: { customer: "Ada" } }) } }).ring();
  assert.deepEqual(seen, [{ id: known.call.sid, from: "+15550100", to: "+15550199" }]);
  assert.equal(await nameIn(known), "Ada");

  const wrong = await new Line({ agent: knowing(), phone: { start: () => ({ given: { costumer: "Ada" } }) } }).ring();
  assert.equal(await nameIn(wrong), undefined);
  assert.match(wrong.errors.join(), /starting the conversation: .*costumer isn't a given fact/);

  const refused = await new Line({ phone: { start: () => ({ reject: "busy" }) } }).ring();
  assert.equal(refused.call.transcript, "-: the call is rejected");
  assert.match(refused.call.asked[0]!.twiml, /<Reject reason="busy"\/>/);
});
