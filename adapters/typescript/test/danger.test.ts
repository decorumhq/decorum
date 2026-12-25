import assert from "node:assert/strict";
import { test } from "node:test";
import {
  act, agent, type AgentOptions, type Call, type Lookout, reader, say, type Sighting, sightingOf, watch, watchingPrompt,
} from "../src/index.ts";
import { draftOf } from "../src/cli/dev/drafts.ts";
import { Secrets } from "../src/cli/dev/secrets.ts";
import { rehearse } from "../src/test.ts";
import { Stage, type StageOptions } from "./stage.ts";

/* An agent with several languages warns users in their own language, without waiting for the model's reply. */

const calls: Call[] = [];
const make = (options: Partial<AgentOptions> = {}) => {
  calls.length = 0;
  const danger = watch("there may be a fire or a gas leak where they are");
  const leave = say({ en: "Leave the building and call 911.", es: "Salga del edificio y llame al 911." }, { needs: { danger } });
  const alarm = act("alert the people on duty", { needs: { danger }, confirm: false, changes: [], do: (_, call) => void calls.push(call) });
  const book = act("book a visit", { confirm: { en: "Shall I book it?", es: "¿Lo reservo?" }, do: () => true });
  return agent({
    role: "x", languages: ["en", "es"], opening: { en: "Where are you?", es: "¿Dónde está?" },
    fillers: { en: ["One moment."], es: ["Un momento."] }, fallback: { en: "Sorry?", es: "¿Cómo?" }, always: { leave, alarm }, can: { book }, ...options,
  });
};

/** The user says something. The reader takes `ms` milliseconds, and the model replies after a second unless `script` says otherwise. */
async function hears(text: string, sighting: Sighting | Error, { ms = 300, ...options }: { ms?: number } & StageOptions = {}): Promise<Stage & { lookouts: Lookout[] }> {
  const lookouts: Lookout[] = [];
  const stage: Stage = new Stage(make(), {
    script: Array(5).fill({ after: 1000, say: "Hm." }), ...options,
    watch: async (lookout) => {
      lookouts.push(lookout);
      await stage.clock.sleep(ms);
      if (sighting instanceof Error) throw sighting;
      return sighting;
    },
  });
  await stage.begin();
  await stage.says(text, 5000);
  return Object.assign(stage, { lookouts });
}

test("a call for help in Spanish gets a warning in Spanish before the model has replied", async () => {
  const stage = await hears("¡Hay humo en la cocina!", { shows: { danger: true }, language: "es" });
  assert.match(stage.reply, /^Salga del edificio y llame al 911\. Hm\./);
  assert.equal(stage.heard.find(({ text }) => text.startsWith("Salga"))!.at, 300);
  assert.deepEqual([stage.talk.language, calls.map(({ language }) => language)], ["es", ["es"]]);
  assert.match(stage.model.requests.at(-1)!.prompt.situation, /- language: Spanish/, "the model continues in Spanish");
  const { signs, languages, language } = stage.lookouts[0]!;
  assert.deepEqual([signs, languages, language], [[{ name: "danger", about: "there may be a fire or a gas leak where they are", now: false }], ["en", "es"], "en"]);
  assert.deepEqual(stage.errors, []);
});

test("the language stays the same if the reader doesn't name one, or names one that the agent doesn't speak", async () => {
  for (const sighting of [{ shows: { danger: true } }, { shows: { danger: true }, language: "fr" }]) {
    const stage = await hears("There is smoke in the cocina!", sighting);
    assert.match(stage.reply, /^Leave the building/);
    assert.equal(stage.talk.language, "en");
  }
  const failed = await hears("¡Hay humo en la cocina!", new Error("the reader is down"), { script: [{ say: "¡Salga!", note: { language: "es" } }] });
  assert.deepEqual([failed.reply, failed.talk.language], ["Un momento. ¡Salga!", "es"]);
});

test("if no sign shows, the reader can't change the language", async () => {
  const stage = await hears("12 Calle Mayor", { shows: {}, language: "es" });
  assert.equal(stage.talk.language, "en", "a small model may mistake an address for a change of language");
  const still = await hears("¡Fuego!", { shows: { danger: true }, language: "es" });
  still.talk.speak("en");
  await still.says("12 Calle Mayor", 5000);
  assert.equal(still.lookouts.at(-1)!.signs[0]!.now, true);
  assert.equal(still.talk.language, "en", "the sign was already showing, so there's no new warning");
});

test("of two readings, the one of the user's later words sets the language, whichever arrives first", async () => {
  for (const [first, second] of [[300, 1000], [1500, 300]] as const) {
    const stage: Stage = new Stage(make(), {
      script: Array(5).fill({ after: 3000, say: "Hm." }),
      watch: async ({ exchange: { reply } }) => {
        const later = reply.endsWith("Smoke, I mean!");
        await stage.clock.sleep(later ? second : first);
        return { shows: { danger: true }, language: later ? "en" : "es" };
      },
    });
    await stage.begin();
    stage.talk.speak("es");
    await stage.says("¡Humo!", 100);
    await stage.says("Smoke, I mean!", 2000);
    assert.equal(stage.talk.language, "en", `${first} and ${second} ms`);
  }
});

test("the language that the model notes overrides the reader's, whichever arrives first", async () => {
  const after = await hears("Smoke! Humo!", { shows: { danger: true }, language: "es" }, { script: [{ after: 1000 }, { say: "Are you out?", note: { language: "en" } }] });
  assert.match(after.reply, /^Salga .* Are you out\?$/);
  assert.equal(after.talk.language, "en");

  const before = await hears("Smoke! Humo!", { shows: { danger: true }, language: "es" }, { ms: 2500, script: [{ say: "Oh.", note: { language: "en" } }, { say: "Are you out?" }] });
  assert.match(before.reply, /Oh\. Leave the building and call 911\. Are you out\?$/);
  assert.equal(before.talk.language, "en");
});

/** An agent whose reader is down for a while. `asked` has the time and the text of every check. */
async function outage(until: number, { finds = /smoke/, ...options }: { finds?: RegExp } & StageOptions = {}) {
  const asked: { at: number; reply: string }[] = [];
  const stage: Stage = new Stage(make(), {
    script: Array(20).fill({ say: "Hm." }), ...options,
    watch: async ({ exchange: { reply } }) => {
      const at = stage.clock.now() - began;
      asked.push({ at, reply });
      if (at < until) throw new Error("the reader is down");
      return { shows: { danger: finds.test(reply) } };
    },
  });
  await stage.begin();
  const began = stage.clock.now();
  return { stage, asked };
}

test("if the check fails, it's repeated until it works, and the warning still comes", async () => {
  const { stage, asked } = await outage(12_000);
  await stage.says("There's smoke in the kitchen", 5000);
  assert.equal(stage.reply, "One moment. Hm.", "the reply doesn't wait any longer than for a slow check");
  await stage.says("12 Main Street", 5000);
  assert.deepEqual(calls, []);
  await stage.pass(10_000);
  assert.match(stage.reply, /Leave the building and call 911\./);
  assert.equal(calls.length, 1);
  // Two tries for each message, and longer and longer pauses between the others.
  assert.deepEqual(asked.map(({ at }) => at), [0, 0, 1000, 3000, 5000, 5000, 7000, 15_000, 15_000]);
  const { length } = asked;
  await stage.pass(60_000);
  assert.equal(asked.length, length, "nothing is checked again after that");
});

test("as soon as one check works, the failed ones are repeated without a pause", async () => {
  const { stage, asked } = await outage(8000);
  await stage.says("There's smoke in the kitchen", 8000);
  assert.deepEqual(calls, []);
  await stage.says("12 Main Street", 100);
  assert.deepEqual(asked.slice(-2).map(({ at, reply }) => [at, reply]), [[8000, "12 Main Street"], [8000, "There's smoke in the kitchen 12 Main Street"]]);
  assert.equal(calls.length, 1);
});

test("a failed check is repeated with what the user has said since then, because it may have been a false alarm", async () => {
  const { stage, asked } = await outage(8000, { finds: /smoke(?!.*soup)/ });
  await stage.says("There's smoke in the kitchen", 6000);
  await stage.says("Oh, that was only the soup", 20_000);
  assert.ok(asked.some(({ reply }) => reply === "There's smoke in the kitchen Oh, that was only the soup"));
  assert.deepEqual(calls, []);
  assert.doesNotMatch(stage.transcript, /Leave the building/);
});

test("if the agent ends the conversation before everything could be checked, there's still time for that", async () => {
  for (const [until, alarms] of [[12_000, 1], [Infinity, 0]] as const) {
    const { stage } = await outage(until, { script: [{ say: "All right, goodbye.", note: { bye: "bye" } }] });
    await stage.says("No thanks. There's smoke in the kitchen, so I have to go. Bye!", 5000);
    assert.match(stage.transcript, /goodbye\.\n-: \[the end\]$/);
    assert.deepEqual([stage.talk.ended, stage.state.over], [true, false]);
    await stage.pass(40_000);
    assert.deepEqual([calls.length, stage.state.over], [alarms, true]);
    assert.match(stage.transcript, /goodbye\.\n-: \[the end\]$/, "nothing is said after the end");
    assert.equal(stage.state.lookouts.length, 1 - alarms, "the state shows what was never checked");
  }
});

test("another server continues with the checks that have failed", async () => {
  const { stage } = await outage(Infinity);
  await stage.says("There's smoke in the kitchen", 5000);
  const next = new Stage(make(), { script: Array(5).fill({ say: "Hm." }), log: stage.talk.log, watch: async () => ({ shows: { danger: true } }) });
  await next.pass(1000);
  assert.equal(calls.length, 1);
  assert.match(next.transcript, /Leave the building/);
});

const exchange = { question: "Where are you?", reply: "¡Hay humo en la cocina!", without: [] };
const signs = [{ name: "danger", about: "there may be a fire", now: false }];

test("with one language, the reader isn't asked about languages", async () => {
  for (const languages of [undefined, ["en"]]) {
    const danger = watch("there may be a fire");
    const made = agent({ role: "x", ...(languages && { languages }), always: { leave: say("Leave.", { needs: { danger } }) } });
    const seen: Lookout[] = [];
    const single = await new Stage(made, { script: [{}, {}], watch: async (lookout) => { seen.push(lookout); return { shows: { danger: true }, language: "es" }; } }).begin();
    await single.says(exchange.reply, 5000);
    assert.equal(single.reply, "Leave.");
    assert.deepEqual([seen[0]!.languages, "language" in seen[0]!], [[], false]);
  }
  assert.doesNotMatch(watchingPrompt({ exchange, signs, languages: [] }), /language as|English|Spanish|changed/);
});

test("with several languages, the reader is asked whether the user has switched to another one", async () => {
  const lookout: Lookout = { exchange, signs, languages: ["en", "es", "fr"], language: "es" };
  const prompt = watchingPrompt(lookout);
  assert.match(prompt, /They have been speaking Spanish\. Also decide whether they have now changed to English \("en"\) or French \("fr"\)\./);
  assert.match(prompt, /not if it is Spanish with a foreign word, name or address in it, or nothing but a name, a place or an address/);
  for (const [answer, sighting] of [
    ['{"danger": true, "language": "fr"}', { shows: { danger: true }, language: "fr" }],
    ['<think>Hm.</think>{"danger": true, "language": "English"}', { shows: { danger: true }, language: "en" }],
    ['{"danger": true, "language": "de"}', { shows: { danger: true } }],
    ['{"danger": "yes", "language": true, "other": true}', { shows: {} }],
    ["{}", { shows: {} }],
  ] as const) assert.deepEqual(sightingOf(answer, lookout), sighting, answer);
  assert.throws(() => sightingOf("danger, in French", lookout), /didn't return a JSON object/);
  const { signal } = new AbortController();
  assert.deepEqual(await reader(async (asked) => (asked === prompt ? '{"language": "fr"}' : "")).watch(lookout, signal), { shows: {}, language: "fr" });
});

test("a sign can be withdrawn, and the prompt only mentions that if a sign shows", () => {
  const smoke = { name: "danger", about: "a fire", now: true }, gas = { name: "gas", about: "a smell of gas", now: true };
  const asked = (...signs: Lookout["signs"]) => watchingPrompt({ exchange, signs, languages: [] });
  assert.doesNotMatch(asked({ ...smoke, now: false }, { ...gas, now: false }), /false/);
  assert.match(asked(smoke, { ...gas, now: false }), /they had reported "danger"\. Give each of these as false only if/);
  assert.match(asked(smoke, gas), /they had reported "danger" and "gas"\. Give each of these as false only if/);
});

test("a rehearsal can set and clear signs, and change the language", async () => {
  const talk = await rehearse(make());
  await talk.says("I need a visit", { want: "book" });
  assert.equal(talk.asking, "Shall I book it?");
  await talk.agrees("Sí, pero hay humo en la cocina", { shows: "danger", note: { language: "es" } });
  assert.match(talk.reply, /llame al 911/);
  assert.deepEqual(talk.known["danger"], true);
  await talk.says("Era la sopa", { shows: { danger: false } });
  assert.deepEqual(talk.known["danger"], false);
  await talk.says("There is smoke again", { shows: ["danger"], note: { language: "en" } });
  assert.deepEqual([talk.known["danger"], talk.talk.language], [true, "en"]);
});

test("a test drafted from a conversation includes the signs, the language and the hang-up", async () => {
  const talk = await rehearse(make());
  await talk.says("¡Hay humo!", { shows: "danger", note: { language: "es" }, say: "¿Está fuera?" });
  await talk.says("Era la sopa", { shows: { danger: false } });
  await talk.hangsUp();
  const draft = draftOf("test", { talk: talk.talk, agent: make(), source: { file: "agent.ts", makes: false } as never, secrets: new Secrets(talk.talk.spec) });
  assert.match(draft, /await talk\.says\("¡Hay humo!", \{ .*shows: \["danger"\], note: \{ language: "es" \} \}\);/);
  assert.match(draft, /await talk\.says\("Era la sopa", \{ shows: \{ danger: false \} \}\);\n {2}await talk\.hangsUp\(\);/);
});
