/*
 * Simulates a phone call: `node examples/16-voice/call.ts`.
 *
 * A voice agent needs two things from you: a `Mouth` that speaks and reports how much was heard, and speech recognition
 * that reports when the caller starts to talk, pauses and finishes. Both are simulated here. In your app, you'd connect
 * your speech provider.
 */

import { setTimeout as sleep } from "node:timers/promises";
import { Conversation, delays, type Mouth, Voice } from "../../src/index.ts";
import { checkKey, modelsFromEnv, setUp } from "../models.ts";
import makeAgent from "./agent.ts";

const start = performance.now();
const show = (who: string, text: string) => console.log(`${((performance.now() - start) / 1000).toFixed(1).padStart(5)} s  ${who}: ${text}`);

/** Says one word every 330 ms, and stops when it's told to. */
const mouth: Mouth = {
  async speak(text, signal) {
    let heard = "";
    for (const word of text.match(/\s*\S+\s*/g) ?? []) {
      await sleep(330);
      if (signal.aborted) break;
      heard += word;
    }
    show("Decorum", heard === text ? text.trim() : `${heard.trim()} … (interrupted)`);
    return heard; // Only what was really heard. A yes only counts if the caller has heard the question.
  },
};

const { model, reader } = await setUp(modelsFromEnv);
await setUp(() => checkKey(model));
const voice = new Voice(mouth, { leave: () => show("Decorum", "(hangs up)") });
const talk = voice.attach(new Conversation(makeAgent(), { model, ...(reader && { reader }), output: voice }));

/** What your speech recognition would report while the caller talks. */
async function say(text: string) {
  talk.speaking(); // The caller has started. Decorum stops right away, even in the middle of a word.
  await sleep(text.split(" ").length * 300);
  show("caller", text);
  talk.maybe(text); // Probably finished. Decorum prepares the answer, but doesn't say it yet.
  await sleep(400); // Wait a little to be sure.
  talk.said(text); // Finished. By now the answer is ready, or almost.
}

/** Waits until Decorum has said everything and it's the caller's turn. */
async function turn() {
  let quiet = 0;
  while (quiet < 5) {
    await sleep(100);
    const { thought, talk: turns, runs } = talk.state;
    quiet = thought === null && runs.length === 0 && turns.every((t) => t.hearing !== "saying") ? quiet + 1 : 0;
  }
}

talk.begin();
await sleep(2000);
await say("Hi, I need an inspection on Monday at 2 PM, for the car KA 4711"); // The greeting isn't over yet.
await turn();
if (talk.asking === null) {
  await say("Monday at 2 PM, please"); // Decorum may want to check the time first.
  await turn();
}
talk.press(true); // The caller presses one.
await turn();
await say("No, that's all, thanks, bye");
await turn();
await talk.end();

const waits = delays(talk.spec, talk.log).map(({ sound }) => (sound === undefined ? "–" : `${(sound / 1000).toFixed(1)} s`));
console.log(`\nAfter each turn there was silence for ${waits.join(", ")}.`);
