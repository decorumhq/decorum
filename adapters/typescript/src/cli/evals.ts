import { basename } from "node:path";
import { styleText } from "node:util";
import { type Eval, evaluate, type EvalOptions, type Trial } from "../evals.ts";
import type { Said } from "../transcript.ts";
import { voicePace } from "../voice.ts";
import { command, numberFrom, Problem } from "./command.ts";
import { checkKey, modelNamed, type Models, modelsFromEnv } from "./models.ts";
import { evalsOf, load, type Loaded, readEnv, sourceAt } from "./project.ts";
import { settingsIn } from "./settings.ts";

export default command({
  summary: "Run your evals, with a model playing the user",
  takes: "[agent]",
  options: {
    only: { type: "string", value: "<text>", about: "Only run evals with this text in their name" },
    times: { type: "string", default: "3", value: "<n>", about: "How often to run each eval. A single run doesn't tell you much" },
    at: { type: "string", default: "4", value: "<n>", about: "How many conversations to run at the same time" },
    voice: { type: "boolean", about: "Use the timing of a phone call" },
    show: { type: "boolean", about: "Print all conversations, including the ones that passed" },
  },
  more: `Put your evals in the default export of evals.ts, next to the agent. If they mention dates, also export the day they
take place: export const today = "2026-12-22T10:00";
The exit code is 1 if an eval fails.
Set DECORUM_JUDGE to use another model to play the user and judge the conversations.`,
  async run({ only = "", times, at, voice, show }, given) {
    const how = { times: numberFrom(times, "--times"), atOnce: numberFrom(at, "--at"), ...(voice && { pace: voicePace }) };
    const source = sourceAt(given, "evals");
    readEnv(source);
    const agent = await load(source);
    const found = await evalsOf(source);
    if (found === undefined) throw new Problem(`No evals found for ${basename(source.file)}. Add them in an evals.ts next to it: export default [ … ];`);
    const { evals: all, today } = found;
    const evals = all.filter(({ name }) => name.toLowerCase().includes(only.toLowerCase()));
    if (evals.length === 0) throw new Problem(`No eval has ${JSON.stringify(only)} in its name. Your evals are:`, all.map(({ name }) => name));
    const { model, timeZone } = settingsIn(source.folder);
    const models = await modelsFromEnv(model);
    await checkKey(models.model);
    const trials = await tryOut(agent, evals, { ...await judged(models), ...how, ...(today !== undefined && { today }), ...(timeZone !== undefined && { timeZone }) }, show);
    const passed = trials.filter((t) => t.problems.length === 0).length;
    console.log(`\n${models.name}: ${passed} of ${trials.length} passed, ${waits(trials)}`);
    return passed === trials.length ? 0 : 1;
  },
});

/** The models for the evals. `DECORUM_JUDGE` sets the one that plays the user and judges. Defaults to the main model. */
export async function judged({ model, reader }: Models): Promise<Pick<EvalOptions, "model" | "reader" | "person" | "judge">> {
  const { DECORUM_JUDGE: name } = process.env;
  const judge = name ? await modelNamed(name) : model;
  return { model, ...(reader && { reader }), person: judge, judge };
}

/** Runs the evals of one agent and prints the results. */
export async function tryOut({ name, make }: Pick<Loaded, "name" | "make">, evals: readonly Eval[], options: EvalOptions, show = false): Promise<Trial[]> {
  const trials = await evaluate(make, evals, options);
  console.log(`\n${styleText("bold", name)}`);
  for (const one of evals) {
    const mine = trials.filter((t) => t.eval === one);
    const bad = mine.filter((t) => t.problems.length > 0);
    console.log(`  ${bad.length === 0 ? styleText("green", "✓") : styleText("red", "✗")} ${one.name}: ${score(mine)}`);
    for (const { problems, verdicts, transcript } of show ? mine : bad) {
      const reasons = show ? verdicts.map(({ holds, statement, why }) => `${holds ? "true" : "not true"}: ${statement} ${why}`) : [];
      console.log([...problems.map((p) => `!! ${p}`), ...transcript.map(line), ...reasons].map((l) => `      ${l.replaceAll("\n", "\n      ")}`).join("\n"), "\n");
    }
  }
  console.log(`  ${waits(trials)}`);
  return trials;
}

export const score = (trials: readonly Trial[]): string => `${trials.filter((t) => t.problems.length === 0).length} of ${trials.length}`;

const seconds = (ms: number): string => `${(ms / 1000).toFixed(1)} s`;
export const line = ({ who, text, waited }: Said): string => `${who}: ${text}${waited === undefined ? "" : `  (after ${seconds(waited)})`}`;

/** How long the users waited for the first words of a reply. Fillers don't count. */
export function waits(trials: readonly Trial[]): string {
  const all = trials.flatMap((t) => t.delays.flatMap(({ words }) => words ?? [])).toSorted((a, b) => a - b);
  if (all.length === 0) return "no replies";
  const at = (share: number): string => seconds(all[Math.ceil(share * all.length) - 1]!);
  return `time to the first words: ${at(0.5)} (p50), ${at(0.95)} (p95), over ${all.length} replies`;
}
