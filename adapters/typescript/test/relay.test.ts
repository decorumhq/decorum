import assert from "node:assert/strict";
import { test } from "node:test";
import { act, agent, ask, Conversation, say, ScriptedModel, type Agent, type Line } from "../src/index.ts";
import { type Frame, Relay, type RelayMessage } from "../src/twilio/index.ts";
import { FakeClock } from "./stage.ts";

/* How the relay handles the messages from Twilio, one by one. */

const opening = "Hello, this is Robin. How can I help?";
const simple = (more: object = {}) => agent({ role: "You are a test.", opening, ...more });
const played = (value: string): Frame => ({ type: "info", name: "tokensPlayed", value });
const prompt = (voicePrompt: string, last = true): Frame => ({ type: "prompt", voicePrompt, last });

async function connected(made: Agent = simple(), script: readonly Line[] = []) {
  const clock = new FakeClock();
  const sent: RelayMessage[] = [];
  const errors: string[] = [];
  const onError = (error: unknown, where: string) => void errors.push(`${where}: ${(error as Error).message}`);
  const relay = new Relay((message) => sent.push(JSON.parse(message)), { clock, onError });
  const model = new ScriptedModel(script, { sleep: clock.sleep, read: () => "yes" });
  const talk = relay.attach(new Conversation(made, { model, output: relay, clock, onError }));
  talk.begin();
  await clock.pass(0);
  const receive = async (...frames: Frame[]) => {
    for (const frame of frames) relay.receive(frame);
    await clock.pass(0);
  };
  /** The agent's texts, and whether they count as heard. */
  const heard = () => talk.state.talk.filter(({ who }) => who === "agent").map(({ hearing, text }) => [hearing, text]);
  return { clock, sent, errors, relay, model, talk, receive, heard };
}

test("an utterance counts as heard when Twilio has played all of it, whatever parts it reports", async () => {
  for (const reports of [
    [opening], ["Hello, this is Robin.", " How can I help?"], ["Hello, this is Robin.", opening],
    ["Hello,", "this", "is", "Robin.", "How", "can", "I", "help"],
  ]) {
    const { receive, heard } = await connected();
    await receive(...reports.slice(0, -1).map(played));
    assert.deepEqual(heard(), [["saying", opening]]);
    await receive(played(reports.at(-1)!));
    assert.deepEqual(heard(), [["heard", opening]], reports.join("|"));
  }
});

test("a text that wasn't reported as played doesn't count as heard", async () => {
  const cases: [Frame[], [string, string][]][] = [
    [[{ type: "interrupt", utteranceUntilInterrupt: "Hello, this" }], [["cut", "Hello, this"]]],
    [[played("Hello, this is Robin."), { type: "interrupt", utteranceUntilInterrupt: "" }], [["cut", "Hello, this is Robin."]]],
    [[{ type: "interrupt", utteranceUntilInterrupt: "Something else" }], []],
    [[played("Goodbye."), { type: "interrupt", utteranceUntilInterrupt: opening }], [["cut", opening]]],
  ];
  for (const [frames, expected] of cases) {
    const { receive, heard } = await connected();
    await receive(...frames);
    assert.deepEqual(heard(), expected);
  }
  const { receive, relay, heard } = await connected();
  await receive(played("Hello, this is Robin."));
  relay.closed();
  assert.deepEqual(heard(), [["cut", "Hello, this is Robin."]], "the call ended in the middle");
});

test("a part that Twilio reports twice only counts once", async () => {
  const { receive, heard } = await connected(simple({ opening: "Your number is 5, 5, 5, 1." }));
  await receive(played("Your number is"), played(" 5,"), { type: "interrupt", utteranceUntilInterrupt: " 5," });
  assert.deepEqual(heard(), [["cut", "Your number is 5,"]]);
});

test("if Twilio never reports anything, the text doesn't count as heard, and the agent starts again", async () => {
  const { clock, sent, heard } = await connected(simple(), [{ say: "Hello, are you there?" }]);
  await clock.pass(12_000);
  assert.deepEqual(heard(), [["saying", "Hello, are you there?"]]);
  assert.deepEqual(sent.at(-2), { type: "text", token: "Hello, are you there?", last: false });
});

test("texts are sent as they arrive, and every utterance is closed", async () => {
  const { sent, receive } = await connected(simple(), [{ say: "We are open. Until five." }]);
  await receive(played(opening), prompt("When are you open?"));
  assert.deepEqual(sent, [
    { type: "text", token: opening, last: false }, { type: "text", token: "", last: true },
    { type: "text", token: "We are open. ", last: false }, { type: "text", token: "Until five.", last: false }, { type: "text", token: "", last: true },
  ]);
});

test("only `say` lines can't be interrupted", async () => {
  const made = simple({ always: { notice: say("This call is recorded.") } });
  const { sent } = await connected(made);
  const tokens = sent.flatMap((message) => (message.type === "text" ? [[message.token, message.interruptible]] : []));
  assert.deepEqual(tokens, [["This call is recorded.", false], ["", false], [opening, undefined], ["", undefined]]);
});

test("the agent is silent while the caller talks, but doesn't wait forever for the end of a sentence", async () => {
  const { clock, receive, talk, model } = await connected(simple(), [{ say: "Yes?" }]);
  await receive(played(opening), prompt("I", false));
  assert.equal(talk.state.person, true);
  await receive(prompt("I would like", false));
  await clock.pass(4000);
  assert.equal(model.requests.length, 0);
  await clock.pass(1000);
  assert.equal(talk.state.talk.find(({ who }) => who === "person")?.text, "I would like");
});

test("key presses are combined into a number, which ends with # or a pause", async () => {
  const find = act("find it", { needs: { code: ask("the code") }, confirm: false, do: () => true });
  const { clock, receive, talk } = await connected(simple({ can: { find } }), [{ say: "Thanks." }, { say: "Thanks." }]);
  const said = () => talk.state.talk.filter(({ who }) => who === "person").map(({ text }) => text);
  const press = (keys: string) => receive(...[...keys].map((digit): Frame => ({ type: "dtmf", digit })));
  await receive(played(opening));
  await press("471");
  await clock.pass(2000);
  await press("1");
  assert.deepEqual(said(), []);
  await clock.pass(2500);
  assert.deepEqual(said(), ["4711"]);
  await press("12#");
  assert.deepEqual(said(), ["4711", "12"]);
});

test("the relay ends the session after everything has been played, and passes on the reason", async () => {
  const { sent, receive, relay } = await connected();
  relay.end({ reason: "transfer" });
  assert.equal(sent.at(-1)!.type, "text");
  await receive(played(opening));
  assert.deepEqual(sent.at(-1), { type: "end", handoffData: '{"reason":"transfer"}' });
  relay.say(9, "Too late.");
  assert.equal(sent.at(-1)!.type, "end");
});

test("the language can be changed, and errors from Twilio are reported", async () => {
  const { sent, relay, receive, errors } = await connected();
  relay.language("es-US");
  assert.deepEqual(sent.at(-1), { type: "language", ttsLanguage: "es-US", transcriptionLanguage: "es-US" });
  await receive({ type: "error", description: "Invalid message" });
  assert.deepEqual(errors, ["talking to Twilio: Twilio reports: Invalid message"]);
});
