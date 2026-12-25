import type { AgentConfig, FactConfig, KnowConfig } from "../config.ts";
import type { Document } from "./settings.ts";

/** Returns the differences between two versions of an agent, one line for each. `deploy` prints them. */
export function changesBetween(before: Document, after: Document): string[] {
  const { agent: { facts: factsBefore, knows: textsBefore = {}, ...agentBefore }, ...restBefore } = before;
  const { agent: { facts: factsAfter, knows: textsAfter = {}, ...agentAfter }, ...restAfter } = after;
  const changes = [
    ...ofFacts(factsBefore, factsAfter),
    ...ofFacts(textsBefore, textsAfter),
    ...ofFields({ ...agentBefore, ...restBefore }, { ...agentAfter, ...restAfter }).map((change) => `changed  ${change}`),
  ];
  // The model reads the facts and texts in this order, so a different order is a change, too.
  return changes.length > 0 || JSON.stringify(before.agent) === JSON.stringify(after.agent) ? changes : ["changed  the order of the facts and texts"];
}

type Entry = FactConfig | KnowConfig | string;

function ofFacts(before: Readonly<Record<string, Entry>>, after: Readonly<Record<string, Entry>>): string[] {
  const names = [...new Set([...Object.keys(before), ...Object.keys(after)])];
  return names.flatMap((name) => {
    const [was, is] = [before[name], after[name]];
    if (was === undefined) return [`added    ${name}, ${whatIs(is!)}`];
    if (is === undefined) return [`removed  ${name}, ${whatIs(was)}`];
    const changes = ofFields({ [name]: was }, { [name]: is });
    return changes.map((change) => `changed  ${change}`);
  });
}

/** Describes a fact or a text: what kind it is, and what it's about. */
function whatIs(entry: Entry): string {
  if (typeof entry === "string") return `a text: ${short(entry)}`;
  const kinds = {
    ask: "asks for", infer: "the model works out", pick: "the user picks", lookup: "a lookup:", act: "an act:", say: "a line:",
    watch: "watches for", know: "reference text:", given: "your app provides",
  };
  const [kind, words] = Object.entries(kinds).find(([key]) => key in entry)!;
  const about = (entry as unknown as Record<string, unknown>)[kind];
  return `${words} ${typeof about === "string" ? about : short(about)}`;
}

/** Returns the fields that differ, at any depth, with their new and old values. */
function ofFields(before: unknown, after: unknown, at = ""): string[] {
  if (JSON.stringify(sorted(before)) === JSON.stringify(sorted(after))) return [];
  if (!isObject(before) || !isObject(after)) {
    if (before === undefined) return [`${at}: ${short(after)} (not set before)`];
    if (after === undefined) return [`${at}: no longer set (was ${short(before)})`];
    return [`${at}: ${short(after)} (was ${short(before)})`];
  }
  const names = [...new Set([...Object.keys(before), ...Object.keys(after)])];
  return names.flatMap((name) => ofFields(before[name], after[name], at === "" ? name : `${at}.${name}`));
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

/** Sorts the fields of all objects in a value, because their order doesn't matter. */
const sorted = (value: unknown): unknown =>
  Array.isArray(value) ? value.map(sorted)
    : isObject(value) ? Object.fromEntries(Object.keys(value).toSorted().map((name) => [name, sorted(value[name])]))
    : value;

function short(value: unknown): string {
  const text = JSON.stringify(value);
  return text.length > 80 ? `${text.slice(0, 79)}…` : text;
}

/** How many facts and texts an agent has. */
export const sizeOf = ({ facts, knows = {} }: AgentConfig): string => {
  const [n, m] = [Object.keys(facts).length, Object.keys(knows).length];
  return `${n} ${n === 1 ? "fact" : "facts"} and ${m} ${m === 1 ? "text" : "texts"}`;
};
