import assert from "node:assert/strict";
import { test } from "node:test";
import makeAgent from "../examples/22-phone-line/agent.ts";
import { type Callee, FakeCall } from "../examples/22-phone-line/twilio/index.ts";
import { FakeRelay } from "../examples/22-phone-line/twilio/relay.ts";
import { readTwiml } from "../examples/22-phone-line/twilio/twiml.ts";
import { act, agent, fromConfig, remote, serve, toConfig } from "../src/index.ts";
import { memoryStore, transfer } from "../src/twilio/index.ts";
import { signatureOf } from "../src/twilio/signature.ts";
import { Line, type LineSetup } from "./line.ts";

/* Complete calls, from the first ring to the last webhook. The mock of Twilio is the one from example 22. */

const drip = {
  say: "Oh dear.",
  note: { want: "visit", facts: [{ fact: "problem", value: "a dripping tap" }, { fact: "address", value: "4 Mill Road", quote: "4 mill road" }] },
};
const slots = { say: "Tuesday at 8 AM, Tuesday at 1 PM or Thursday at 10 AM?" };
const thursday = { note: { facts: [{ fact: "time", value: "Thursday at 10 AM", quote: "thursday" }] } };
const burst = { note: { want: "connect", facts: [{ fact: "problem", value: "a burst pipe" }] } };
const bye = { say: "Goodbye.", note: { bye: "bye" } };
/** The reply that is prepared while the yes is being read. After a yes, the engine speaks first, so it's never said. */
const overtaken = { say: "One moment." };
const question = "A plumber comes to 4 Mill Road on Thursday at 10 AM, for a dripping tap. Shall I book it? Say yes, or press one.";

/** A call up to the question whether to book the visit, of which the caller has heard `heard` characters. */
async function untilQuestion(setup: LineSetup, heard = question.length): Promise<Line> {
  const line = await new Line({ ...setup, script: [drip, slots, thursday, ...(setup.script ?? [])] }).ring();
  await line.says("My tap drips, at 4 Mill Road");
  await line.says("Thursday is fine", "Thursday is fine".length * 60 + 60 * heard);
  return line;
}

test("a visit is booked, and the call ends when both have said goodbye", async () => {
  const line = await untilQuestion({ script: [overtaken, { say: "Anything else?" }, bye] });
  assert.equal(line.reply, question);
  assert.deepEqual(line.office.visits, []);
  await line.says("Yes, please");
  assert.equal(line.reply, "It's booked. We'll see you on Thursday at 10 AM. Anything else?");
  await line.says("No, bye");
  assert.equal(line.reply, "Goodbye. (-: the call ends)");
  assert.deepEqual(line.office.visits, [{ time: "Thursday at 10 AM", address: "4 Mill Road", problem: "a dripping tap" }]);
  assert.deepEqual(line.ended.map(({ reason, caller }) => [reason, caller.id, caller.from]), [["done", line.call.sid, "+15550100"]]);
  assert.deepEqual(line.errors, []);
});

test("a yes in the middle of the question doesn't count, and the question is asked again", async () => {
  const line = await untilQuestion({ script: [{ say: "Sorry, go on." }, { say: "All right." }] }, 20);
  await line.says("Yes yes");
  assert.match(line.call.transcript, /agent: A plumber comes to 4? …/);
  assert.equal(line.reading.length, 0, "the values weren't heard, so the yes isn't read as an answer");
  assert.deepEqual(line.office.visits, []);
  assert.ok(line.reply.endsWith(question), line.reply);
  await line.says("Yes");
  assert.equal(line.office.visits.length, 1);
});

test("a yes over the last words of the question counts, because the caller has heard the values", async () => {
  const line = await untilQuestion({ script: [{ say: "Anything else?" }] }, question.length - 15);
  await line.says("Yes");
  assert.match(line.call.transcript, /Shall I book it\? Say yes …/);
  assert.deepEqual([line.reading.length, line.office.visits.length], [1, 1]);
});

test("the key 1 is a yes, and 2 is a no", async () => {
  for (const [key, visits] of [["1", 1], ["2", 0]] as const) {
    const line = await untilQuestion({ script: [{ say: "Anything else?" }] });
    await line.presses(key);
    assert.deepEqual([line.office.visits.length, line.reading.length], [visits, 0]);
    assert.match(line.reply, /Anything else\?/);
  }
});

test("a key press is ignored if the values in the question weren't heard yet", async () => {
  const line = await untilQuestion({}, 20);
  await line.presses("1");
  assert.deepEqual(line.office.visits, []);
  assert.ok(line.reply.endsWith(` … ${question}`), line.reply);
  await line.presses("1");
  assert.equal(line.office.visits.length, 1);
});

test("a number that begins with 1 isn't a yes, but counts as the caller's words", async () => {
  const line = await untilQuestion({ read: () => "other", script: [{ say: "Which house number?" }] });
  await line.presses("12#");
  assert.deepEqual(line.office.visits, []);
  assert.deepEqual(line.reading.map(({ reply }) => reply), ["12"]);
});

test("pressing 1 doesn't count as a yes if the caller says something right after it", async () => {
  const line = await untilQuestion({ read: () => "no", script: [{ say: "All right, not then." }] });
  line.call.tell({ type: "dtmf", digit: "1" });
  await line.pass(300);
  await line.says("No, wait, that is wrong");
  assert.deepEqual(line.office.visits, []);
  assert.deepEqual(line.reading.map(({ reply }) => reply), ["No, wait, that is wrong 1"]);
});

/** A call that is transferred to the plumber on duty. `callee` is what the plumber does when the phone rings. */
async function transferred(callee: Callee, wait: number, setup: LineSetup = {}): Promise<Line> {
  const line = await new Line({ script: [burst, { say: "She can't come to the phone." }], call: { callees: { "+15550123": callee } }, ...setup }).ring();
  await line.says("A pipe has burst!", wait);
  return line;
}

test("if the callee takes the call, the two are connected, and the conversation with the agent ends", async () => {
  const line = await transferred({ when: "answers", presses: "1", talks: 20_000 }, 40_000);
  assert.match(line.call.transcript, /agent: I'll connect you.*\n-: ringing \+15550123\ncallee: Somebody needs help now: a burst pipe\./);
  assert.match(line.call.transcript, /callee: Press 1 to take the call\.\n-: the two are connected\n-: the call ends$/);
  assert.deepEqual(line.ended.map(({ reason, talk }) => [reason, talk.state.deeds.map(({ fact }) => fact)]), [["transferred", ["connect"]]]);
  assert.ok(line.ended[0]!.seconds < 15, `the time with the callee must not count, but it's ${line.ended[0]!.seconds} seconds`);
  const [dial] = readTwiml(line.call.asked.find(({ twiml }) => twiml.includes("<Dial"))!.twiml);
  assert.equal(dial!.attributes["timeout"], "25");
  assert.deepEqual(line.errors, []);
});

test("if the call isn't taken, the caller is back with the agent, and the prompt says why", async () => {
  for (const [callee, wait, reason] of [
    [{ when: "no-answer" }, 35_000, "nobody answered"], [{ when: "busy" }, 15_000, "the line was busy"],
    [{ when: "answers" }, 30_000, "they did not take the call"], [{ when: "answers", presses: "3" }, 20_000, "they did not take the call"],
    [{ when: "hangs up" }, 30_000, "they did not take the call"], [{ when: "failed" }, 15_000, "the call could not be connected"],
  ] as const) {
    const line = await transferred(callee, wait);
    assert.match(line.call.transcript, /agent: She can't come to the phone\./);
    assert.ok(line.model.requests.at(-1)!.prompt.situation.includes(reason), reason);
    assert.deepEqual([line.call.over, line.ended.length, line.errors.length], [false, 0, 0]);
  }
});

/** A call with two transfers at once. The callees aren't asked whether they take the call. */
async function twoCalled(first: Callee, second: Callee): Promise<Line> {
  const call = (to: string) => act(`call ${to}`, { confirm: false, away: true, do: () => transfer({ to, announce: "A call for you." }) });
  const line = await new Line({
    agent: agent({ role: "You are a test.", opening: "Hello.", can: { first: call("+15550001"), second: call("+15550002") } }),
    script: [{ note: { want: ["first", "second"] } }, { say: "Nobody is there." }],
    call: { callees: { "+15550001": first, "+15550002": second } },
  }).ring();
  await line.says("Call them", 20_000);
  return line;
}

test("a callee who hangs up during the announcement hasn't taken the call", async () => {
  const line = await twoCalled({ when: "hangs up" }, { when: "busy" });
  assert.match(line.call.transcript, /ringing \+15550001\ncallee: A call for you\.\n-: ringing \+15550002\nagent: Nobody is there\.$/);
  assert.deepEqual(line.ended, []);
});

test("if there are two transfers at once, the second number is called after the first", async () => {
  const line = await twoCalled({ when: "busy" }, { when: "answers" });
  assert.match(line.call.transcript, /ringing \+15550001\n-: ringing \+15550002\ncallee: .*\n-: the two are connected\n-: the call ends$/);
  assert.deepEqual(line.ended.map(({ reason }) => reason), ["transferred"]);
});

test("if the phone that is being called forwards to our number, that call is rejected, and other calls aren't", async () => {
  const line = await transferred({ when: "no-answer" }, 10_000);
  const calls = async (from: string, forwardedFrom?: string) => {
    const call = new FakeCall({ handler: line.handler, url: line.options.url, authToken: "secret", clock: line.clock, from });
    const answer = await call.post(`${line.options.url}/voice`, { ...(forwardedFrom && { ForwardedFrom: forwardedFrom }) });
    return readTwiml(answer)[0]!.name;
  };
  assert.deepEqual([await calls("+15550100", "+15550123"), await calls("+15550123")], ["Reject", "Reject"]);
  assert.deepEqual([await calls("+15550188"), await calls("+15550188", "+15550123")], ["Connect", "Connect"]);
  await line.pass(20_000);
  assert.equal(await calls("+15550100"), "Connect", "the transfer is over");
});

test("a remote tool can start a transfer", async () => {
  const here = makeAgent();
  const tools = serve(here, { secret: "s3cret" });
  const far = remote({ url: "https://example.com/tools", secret: "s3cret", fetch: (to, init) => tools(new Request(to, init)) });
  const line = await transferred({ when: "answers", presses: "1" }, 40_000, { agent: fromConfig(toConfig(here), far) });
  assert.deepEqual(line.ended.map(({ reason }) => reason), ["transferred"]);
});

test("the call ends right away if the caller hangs up while the callee's phone rings", async () => {
  const line = await transferred({ when: "no-answer" }, 10_000);
  assert.match(line.reply, /ringing/);
  await line.call.hangsUp();
  await line.pass(0);
  assert.deepEqual(line.ended.map(({ reason, talk }) => [reason, talk.state.deeds]), [["gone", []]]);
});

test("a handover calls `person`, and goes to voicemail if they don't answer", async () => {
  const make = () => agent({ role: "You are a test.", opening: "Hello.", human: true });
  const human = { agent: make(), script: [{ note: { human: true } }], phone: { person: { to: "+15550177" } } };
  assert.throws(() => new Line({ agent: make() }), /set the number to call/);

  const taken = await new Line({ ...human, call: { callees: { "+15550177": { when: "answers" } } } }).ring();
  await taken.says("A person, please", 30_000);
  assert.deepEqual(taken.ended.map(({ reason }) => reason), ["transferred"]);

  const missed = await new Line(human).ring();
  await missed.says("A person, please", 40_000);
  assert.match(missed.call.transcript, /twilio: Please leave a message\.\n-: \(a tone\)/);
  assert.deepEqual([missed.ended.map(({ reason }) => reason), missed.messages.length], [["failed"], 1]);
});

test("if the connection breaks, the conversation continues over a new one", async () => {
  const line = await untilQuestion({}, 20);
  line.call.drops();
  await line.pass(10_000);
  assert.equal(line.call.messages.length, 2);
  assert.equal(line.call.heard.at(-1)!.text, question, "what the caller hasn't heard is said again");
  await line.says("Yes");
  assert.equal(line.office.visits.length, 1);
});

test("if the server goes down, another one continues the call", async () => {
  const line = await untilQuestion({ phone: { store: memoryStore() } });
  line.restarts();
  line.call.drops();
  await line.pass(10_000);
  await line.says("Yes");
  assert.equal(line.office.visits.length, 1);
  assert.doesNotMatch(line.call.transcript.split("breaks")[1]!, /What can I do for you/);
});

test("another server doesn't connect a callee who hasn't taken the call", async () => {
  const line = await transferred({ when: "answers" }, 5000, { phone: { store: memoryStore() } });
  assert.match(line.call.heard.at(-1)!.text, /ringing/);
  line.restarts();
  await line.pass(15_000);
  assert.doesNotMatch(line.call.transcript, /connected/);
  assert.match(line.call.transcript, /agent: She can't come to the phone\./);
});

test("another server finds out how a transfer has ended", async () => {
  for (const [callee, reason] of [[{ when: "answers", presses: "1", talks: 20_000 }, "transferred"], [{ when: "no-answer" }, undefined]] as const) {
    const line = await transferred(callee, 16_000, { phone: { store: memoryStore() } });
    assert.match(line.call.heard.at(-1)!.text, reason ? /connected/ : /ringing/);
    line.restarts();
    await line.pass(40_000);
    assert.deepEqual(line.ended.map((ended) => ended.reason), reason ? [reason] : []);
    if (!reason) assert.match(line.call.transcript, /agent: She can't come to the phone\./);
  }
});

test("a webhook that is sent twice gets the same response, and nothing is done twice", async () => {
  const line = await untilQuestion({ script: [overtaken, { say: "Anything else?" }, bye], call: { twice: true } });
  await line.says("Yes, please");
  await line.says("No, bye");
  for (const name of ["voice", "next", "status"]) {
    const asked = line.call.asked.filter((one) => one.name === name);
    assert.deepEqual([asked.length, new Set(asked.map(({ twiml }) => twiml)).size], [2, 1], name);
  }
  assert.deepEqual([line.office.visits.length, line.ended.length, line.errors.length], [1, 1, 0]);
});

test("requests without a valid signature are refused, and a WebSocket needs the secret of its call", async () => {
  const line = new Line();
  const post = async (name: string, body: string) =>
    (await line.handler(new Request(`https://example.com/phone/${name}`, { method: "POST", body, headers: { "x-twilio-signature": "AAAA" } }))).status;
  assert.deepEqual([await post("voice", "CallSid=CA1"), await post("voice", "x".repeat(200_000)), await post("toString", "")], [403, 413, 404]);
  assert.match(line.errors[0]!, /check `url` and `authToken`/);

  await line.ring();
  const secret = /name="secret" value="(.*?)"/.exec(line.call.asked[0]!.twiml)![1]!;
  const connect = async (customParameters: Record<string, string>, signature?: string) => {
    const socket = new FakeRelay({ clock: line.clock, speed: 60, onHeard: () => assert.fail("nothing is said on a connection without the secret") });
    line.handler.upgrade(socket, { headers: { "x-twilio-signature": signature ?? await signatureOf("wss://example.com/phone/relay", undefined, "secret") } });
    socket.tell({ type: "setup", callSid: line.call.sid, customParameters });
    await line.pass(1000);
    return socket.received.map((message) => message.type);
  };
  assert.deepEqual(await connect({ secret }), ["end"], "the secret has been used");
  assert.deepEqual(await connect({}), ["end"]);
  assert.deepEqual(await connect({ secret }, "AAAA"), ["end"]);
  assert.equal(line.call.over, false);
});

test("a call is over when the caller hangs up", async () => {
  const line = await new Line().ring();
  await line.call.hangsUp();
  await line.pass(0);
  assert.deepEqual(line.ended.map(({ caller, reason }) => [caller.from, reason]), [["+15550100", "gone"]]);
});

test("an act that is running when the caller hangs up is finished and reported", async () => {
  const line = await untilQuestion({});
  const { book } = line.office;
  line.office.book = async (...visit) => {
    await line.clock.sleep(3000);
    await book.apply(line.office, visit);
  };
  await line.says("Yes", 1000);
  await line.call.hangsUp();
  await line.pass(1000);
  assert.deepEqual([line.office.visits.length, line.ended.length], [0, 0]);
  await line.pass(3000);
  assert.equal(line.office.visits.length, 1);
  assert.deepEqual(line.ended.map(({ reason, talk }) => [reason, talk.state.deeds.map(({ fact }) => fact)]), [["gone", ["visit"]]]);
});

const reception = () => agent({
  role: "You are a test.", languages: ["en", "es"],
  opening: { en: "Hello.", es: "Hola." }, fillers: { en: ["One moment."], es: ["Un momento."] },
  fallback: { en: "Sorry, I missed that.", es: "Perdón, no le he oído." },
});
const inTwo = { languages: [{ code: "en-US" }, { code: "es-US", voice: "abc" }], goodbye: { en: "Our time is up.", es: "Se acabó el tiempo." } };
const tuned = (line: Line) => line.call.messages.flat().flatMap((m) => (m.type === "language" ? [m.ttsLanguage] : []));

test("speech and transcription switch to the user's language before anything is said in it", async () => {
  const line = await new Line({ agent: reception(), script: [{ say: "Claro que sí.", note: { language: "es" } }, {}], phone: { ...inTwo, minutes: 0.5, store: memoryStore() } }).ring();
  assert.deepEqual(tuned(line), [], "the call starts in the first language");
  await line.says("¿Habla español?");
  const { messages } = line.call;
  const flat = messages.flat();
  assert.deepEqual(tuned(line), ["es-US"]);
  assert.ok(flat.findIndex((m) => m.type === "language") < flat.findIndex((m) => m.type === "text" && m.token.includes("Claro")));

  line.restarts(reception());
  line.call.drops();
  await line.pass(3000);
  assert.match(line.call.asked.at(-1)!.twiml, /<ConversationRelay [^>]*language="es-US"[^>]*voice="abc".*<Language code="en-US"/s, "a new relay starts in that language");
  await line.pass(60_000);
  assert.match(line.call.transcript, /Se acabó el tiempo\./);
});

test("a call can start in the language that `start` returns", async () => {
  const line = await new Line({ agent: reception(), phone: { ...inTwo, start: () => ({ language: "es" }) } }).ring();
  assert.match(line.call.asked[0]!.twiml, /<ConversationRelay [^>]*language="es-US"/);
  assert.equal(line.call.heard[0]!.text, "Hola.");
});

test("a language without a voice is refused when the server starts", () => {
  assert.throws(() => new Line({ agent: reception() }), /this agent also speaks es, so add a voice for each language/);
  assert.doesNotThrow(() => new Line({ agent: reception(), phone: { languages: [{ code: "multi" }] } }));
});
