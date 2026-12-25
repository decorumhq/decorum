import assert from "node:assert/strict";
import { test } from "node:test";
import { setTimeout } from "node:timers/promises";

/* How the page of `decorum-ai dev` handles the results of the browser's speech recognition. */

interface Ears {
  onresult(event: { results: ({ transcript: string }[] & { isFinal: boolean })[] }): void;
}

test("no speech is lost if one recognition result is final while the next one isn't yet", async () => {
  let ears!: Ears;
  Object.assign(globalThis, { window: { SpeechRecognition: class { start(): void { ears = this as unknown as Ears; } } } });
  const { listen } = await import(new URL("../templates/dev/speech.js", import.meta.url).href) as { listen(on: Record<string, (text?: string) => void>): void };
  const heard: string[] = [];
  listen({ speaking: () => heard.push("…"), maybe: (text) => heard.push(`${text}?`), said: (text) => heard.push(`${text}.`) });
  const hears = (...results: [string, boolean][]): void => ears.onresult({ results: results.map(([transcript, isFinal]) => Object.assign([{ transcript }], { isFinal })) });

  hears(["a table", true], [" for", false]);
  await setTimeout(300);
  hears(["a table", true], [" for four", true]);
  hears(["a table", true], [" for four", true], [" on Friday", true]);
  assert.deepEqual(heard, ["…", "a table for?", "a table for four.", "…", "on Friday."]);
});
