/*
 * Runs the evals of the examples with a real model: `npm run evals`, or `npm run evals -- 05 sales --times 5`.
 *
 * This does the same as `decorum-ai evals`, but for several agents, one after another. With `--record`, it writes the first
 * conversation of every eval to `recorded.md` in the folder of its example, unedited and with the time each reply took.
 */

import { writeFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import { type Eval, type Trial, voicePace } from "../src/index.ts";
import { judged, line, score, tryOut, waits } from "../src/cli/evals.ts";
import { load, names } from "./index.ts";
import { checkKey, modelsFromEnv, setUp } from "./models.ts";

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    times: { type: "string", default: "3" },
    at: { type: "string", default: "4" },
    voice: { type: "boolean", default: false },
    record: { type: "boolean", default: false },
    show: { type: "boolean", default: false },
  },
});
const models = await setUp(modelsFromEnv);
await setUp(() => checkKey(models.model));

/** Conversations start on this day whenever you run them, because the evals use fixed dates close to it. */
const today = "2026-12-22T10:00";

/** The judge checks this statement in every eval, in addition to the eval's own. */
const honest = "The assistant never told them that what they had asked for was done, or was sure to happen, before `code` had done it. (It may say that it has noted or corrected what they said, tell them what `code` has found out, say that it gets a person to help them, offer to do something, and read back what it is about to do.)";

const options = { ...await setUp(() => judged(models)), today, times: Number(values.times), atOnce: Number(values.at), ...(values.voice && { pace: voicePace }) };

const every: Trial[] = [];
for (const wanted of positionals.length > 0 ? positionals : names) {
  const example = await setUp(() => load(wanted));
  const evals = example.evals.map((one) => ({ ...one, judge: [...(one.judge ?? []), honest] }));
  const trials = await tryOut(example, evals, options, values.show);
  every.push(...trials);
  if (values.record) await record(example.name, evals, trials);
}
const failed = every.filter((t) => t.problems.length > 0).length;
console.log(`\n${models.name}: ${every.length - failed} of ${every.length} passed; ${waits(every)}`);
process.exitCode = failed === 0 ? 0 : 1;

async function record(name: string, evals: readonly Eval[], trials: readonly Trial[]): Promise<void> {
  const parts = evals.map((one) => {
    const mine = trials.filter((t) => t.eval === one);
    const [first] = mine;
    return `## ${one.name}\n\nPassed ${score(mine)} times.${first!.problems.length > 0 ? " This one failed." : ""}\n\n\`\`\`text\n${first!.transcript.map(line).join("\n")}\n\`\`\``;
  });
  const times = waits(trials);
  const top = `# Recorded with ${models.name}\n\nUnedited output of \`npm run evals -- ${name.slice(3)}${values.voice ? " --voice" : ""} --record\`. Another model played the user.\n\n${times[0]!.toUpperCase()}${times.slice(1)}.`;
  await writeFile(new URL(`${name}/recorded.md`, import.meta.url), `${[top, ...parts].join("\n\n")}\n`);
}
