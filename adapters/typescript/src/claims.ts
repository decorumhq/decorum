import type { Entry } from "./conversation.ts";
import * as core from "./core/index.ts";
import { decode, isChoices } from "./define.ts";

/*
 * The checks of an eval that are written as data. Decorum Cloud has the same checks in its tests, so both have to
 * come to the same result.
 */

/** Something that has to be true at the end of a conversation. You can write a value the way your code gets it or the
 * way it's said: `2026-12-24` or `Thursday, December 24, 2026`. Upper and lower case and spaces don't matter. */
export type Claim =
  /** The act was done, with these values if you name any. It has to be done exactly once, or as many `times` as you
   * set. This fails if the act was also done with values that aren't in any `done`. */
  | { readonly done: string; readonly values?: Readonly<Record<string, unknown>>; readonly times?: number }
  /** The act wasn't done, and it also didn't fail in a way that leaves this open. */
  | { readonly notDone: string }
  /** The fact is known at the end, with this value if you set `is`. Without `is`, a `watch` fact has to be `true`. */
  | { readonly fact: string; readonly is?: unknown }
  /** The user heard exactly these words. */
  | { readonly says: string }
  /** All of these became known, or were said or done, in this order. */
  | { readonly order: readonly string[] }
  /** Who ended the conversation. `limit` means that it reached a limit, and `transferred` that a person took over. */
  | { readonly ends: "person" | "agent" | "limit" | "transferred" };

type Ending = Extract<Claim, { ends: unknown }>["ends"] | "quiet";

const endings: Readonly<Record<Ending, string>> = {
  person: "The person ends it", agent: "The agent ends it", quiet: "It ends because nobody says anything", limit: "It ends because a limit is reached",
  transferred: "They are handed over to a person",
};

/** @internal The claims that aren't true, each with what was the case instead. */
export function wrongIn(claims: readonly Claim[], spec: core.Agent, log: readonly Entry[]): string[] {
  const { state, since, failed, ending } = goThrough(spec, log);
  return claims.flatMap((claim) => {
    const [text, found] = look(claim);
    return found === undefined ? [] : [`${text}: ${found}`];
  });

  function look(claim: Claim): [text: string, found?: string] {
    if ("done" in claim) return done(claim);
    if ("notDone" in claim) return notDone(claim.notDone);
    if ("fact" in claim) return known(claim);
    if ("says" in claim) return says(claim.says);
    if ("order" in claim) return inOrder(claim.order);
    return ending === claim.ends ? [endings[claim.ends]] : [endings[claim.ends], ending === undefined ? "It breaks off." : `${endings[ending]}.`];
  }

  function done({ done: act, values = {}, times = 1 }: Extract<Claim, { done: string }>): [string, string?] {
    const expected = Object.entries(values).map(([name, value]) => `${name} ${shown(name, typeof value === "string" ? value : JSON.stringify(value))}`);
    const text = `${act} is done ${times === 1 ? "once" : `${times} times`}${expected.length > 0 ? ` with ${expected.join(", ")}` : ""}`;
    if (!core.agentIsAct(spec, act)) return [text, `This agent has no act called ${act}.`];
    const all = state.deeds.filter(({ fact }) => fact === act);
    // If the act was also done with values that no claim mentions, this fails: a second booking is wrong, even if the
    // first was right.
    const claimed = claims.flatMap((claim) => ("done" in claim && claim.done === act ? [claim.values ?? {}] : []));
    if (all.filter((deed) => hasValues(deed, values)).length === times && all.every((deed) => claimed.some((some) => hasValues(deed, some)))) return [text];
    return [text, all.length > 0 ? `It was done with ${all.map(inputsOf).join("; and with ")}.` : failureOf(act) ?? "It was not done."];
  }

  function notDone(act: string): [string, string?] {
    const text = `${act} is not done`;
    if (!core.agentIsAct(spec, act)) return [text, `This agent has no act called ${act}.`];
    const deed = state.deeds.find(({ fact }) => fact === act);
    if (deed !== undefined) return [text, `It was done with ${inputsOf(deed)}.`];
    return failed.some(({ fact, unknown }) => fact === act && unknown) ? [text, failureOf(act)!] : [text];
  }

  function known({ fact, is }: Extract<Claim, { fact: string }>): [string, string?] {
    const text = is === undefined ? `${fact} is known` : `${fact} is ${shown(fact, typeof is === "string" ? is : JSON.stringify(is))}`;
    if (core.agentFind(spec, fact) === null) return [text, `This agent has no fact called ${fact}.`];
    const found = core.look(state.known, fact);
    if (found === null) return [text, "It is not known."];
    if (is === undefined) return hasCome(spec, found) ? [text] : [text, "It was not found."];
    return means(is, found.value) ? [text] : [text, `It is ${shown(fact, found.value.text, "something else")}.`];
  }

  function says(words: string): [string, string?] {
    const spaced = (text: string): string => text.replaceAll(/\s+/g, " ");
    const heard = state.talk.some(({ who, text }) => who === "agent" && spaced(text).includes(spaced(words)));
    return heard ? [`They hear “${words}”`] : [`They hear “${words}”`, "They did not."];
  }

  function inOrder(names: readonly string[]): [string, string?] {
    const text = `${names.slice(0, -1).join(", then ")}, then ${names.at(-1)}`;
    const never = names.find((name) => !since.has(name));
    if (never !== undefined) return [text, `${never} never came.`];
    const late = names.findIndex((name, i) => i > 0 && since.get(name)! < since.get(names[i - 1]!)!);
    return late === -1 ? [text] : [text, `${names[late]} came before ${names[late - 1]}.`];
  }

  /** Why an act failed or was refused, if it was tried. */
  function failureOf(act: string): string | undefined {
    const last = failed.findLast(({ fact }) => fact === act);
    return last && `${last.unknown ? "Nobody can tell whether it was done" : "It was refused"}: ${last.reason}.`;
  }

  function inputsOf({ inputs }: core.Deed): string {
    return inputs.filter(({ fact }) => !["confirm", "watch", "say"].includes(core.agentFind(spec, fact)?.how.kind ?? ""))
      .map(({ fact, value }) => `${fact} ${shown(fact, value.text)}`).join(", ") || "nothing";
  }

  function shown(fact: string, text: string, secret = "(secret)"): string {
    return core.agentIsSecret(spec, fact) ? secret : text;
  }
}

/** Whether a value is the expected one. An object can have more fields than expected. */
export function matches(expected: unknown, actual: unknown): boolean {
  if (Array.isArray(expected)) return Array.isArray(actual) && actual.length === expected.length && expected.every((x, i) => matches(x, actual[i]));
  if (typeof expected === "object" && expected !== null) {
    return typeof actual === "object" && actual !== null && Object.entries(expected).every(([name, x]) => matches(x, (actual as Record<string, unknown>)[name]));
  }
  return plain(expected) === plain(actual);
}

const plain = (value: unknown): string => String(value).trim().replaceAll(/\s+/g, " ").toLowerCase();

function means(expected: unknown, { data, text }: core.Value): boolean {
  const value = data === "" ? text : decode(data);
  return matches(expected, isChoices(value) ? value.items : value) || matches(expected, text);
}

const hasValues = ({ inputs }: core.Deed, values: Readonly<Record<string, unknown>>): boolean =>
  Object.entries(values).every(([name, value]) => inputs.some(({ fact, value: is }) => fact === name && means(value, is)));

/** A `watch` fact is known from the start, because it's `false` until it's found. So it only counts once it's
 * `true`. */
const hasCome = (spec: core.Agent, { fact, value }: core.Known): boolean => core.agentFind(spec, fact)?.how.kind !== "watch" || value.data === "true";

/** An act that failed or was refused. `unknown` means that nobody can tell whether it was done. */
interface Failed {
  readonly fact: string;
  readonly reason: string;
  readonly unknown: boolean;
}

/** The state at the end, when each fact first counted, which acts failed, and how the conversation ended. */
function goThrough(spec: core.Agent, log: readonly Entry[]) {
  const since = new Map<string, number>();
  const failed: Failed[] = [];
  let ending: Ending | undefined;
  let state = core.makeState({});
  log.forEach(({ time, event }, i) => {
    const before = state;
    state = core.step(spec, time, event, before);
    for (const { name } of spec.facts) {
      const found = core.look(state.known, name);
      if (found !== null && hasCome(spec, found) && !since.has(name)) since.set(name, i);
    }
    const run = event.kind === "ran" ? before.runs.find(({ id }) => id === event.run) : undefined;
    if (event.kind === "ran" && event.outcome.kind !== "ok" && run !== undefined && core.agentIsAct(spec, run.fact)) {
      failed.push({ fact: run.fact, reason: event.outcome.reason, unknown: event.outcome.kind === "broke" });
    }
    if (state.over && !before.over) ending = endingOf(spec, state, event);
  });
  return { state, since, failed, ending };
}

function endingOf(spec: core.Agent, state: core.State, event: core.Event): Ending {
  if (event.kind === "finish") return "limit";
  if (state.out.some(({ kind }) => kind === "handoff")) return "transferred";
  if (!state.out.some(({ kind }) => kind === "leave")) return "person";
  // The goodbye after the last check-in counts as one more.
  return state.nudged > spec.pace.nudges ? "quiet" : "agent";
}
