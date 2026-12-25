import { isDeepStrictEqual } from "node:util";
import * as core from "../../core/index.ts";
import type { Conversation } from "../../conversation.ts";
import { decode, isChoices } from "../../define.ts";
import type { StandIn } from "../../stand-ins.ts";
import type { Words } from "../../languages.ts";
import type { Secrets } from "./secrets.ts";

/** Returns the answers that the agent's code gave in a conversation, in order, so that an eval can give them again. */
export function answersIn({ spec, log }: Conversation, languages: readonly string[] = [], secrets: Secrets): StandIn[] {
  const calls: { tool: string; values: Record<string, unknown>; outcome: core.Outcome }[] = [];
  let state = core.makeState({});
  for (const { time, event } of log) {
    const run = event.kind === "ran" ? state.runs.find(({ id }) => id === event.run) : undefined;
    if (event.kind === "ran" && run !== undefined) {
      const seen = run.inputs.filter(({ fact }) => !secrets.has(fact) && !["confirm", "say", "watch"].includes(core.agentFind(spec, fact)?.how.kind ?? ""));
      calls.push({ tool: run.fact, values: Object.fromEntries(seen.map(({ fact, value }) => [fact, plainOf(value)])), outcome: event.outcome });
    }
    state = core.step(spec, time, event, state);
  }
  return calls.map(({ tool, values, outcome }): StandIn => {
    // If it was called with different values, each answer says which values it's for.
    const several = calls.some((other) => other.tool === tool && !isDeepStrictEqual(other.values, values));
    return { tool, ...(several && { values }), ...answerOf(outcome, core.agentIsAct(spec, tool), languages) };
  });
}

function plainOf(value: core.Value): unknown {
  const plain = value.data === "" ? value.text : decode(value.data);
  return isChoices(plain) ? plain.items : plain;
}

function answerOf(outcome: core.Outcome, act: boolean, languages: readonly string[]): Pick<StandIn, "answer" | "fails"> {
  if (outcome.kind === "broke") return { fails: outcome.reason };
  if (outcome.kind === "no") {
    const { reason, tell: say, stale, free } = outcome;
    const more = { ...(say !== "" && { say }), ...(stale.length > 0 && { stale }), ...(free && { free }) };
    return { answer: { no: Object.keys(more).length > 0 ? { reason, ...more } : reason } };
  }
  const value = decode(outcome.value.data);
  const text = textOf(outcome.value, languages);
  if (isChoices(value)) return { answer: { choices: value.items, ...(value.note !== "" && { note: value.note }), ...(outcome.value.text !== listed(outcome.value) && { text }) } };
  if (act && value === true) return {};
  return { answer: { value, ...(text !== String(value) && { text }) } };
}

/** The default text for a list, if your code doesn't return one. */
const listed = ({ items }: core.Value): string => items.map(({ text }) => text).join(", ") || "none";

/** The text for a value, or one for each language if they differ. */
const textOf = ({ text, also }: core.Value, [main = "", ...others]: readonly string[]): Words =>
  also.length === 0 ? text : { [main]: text, ...Object.fromEntries(others.map((other) => [other, also.find(({ language }) => decode(language) === other)?.text ?? text])) };
