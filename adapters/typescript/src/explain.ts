import * as core from "./core/index.ts";

/*
 * Describes a state in words: what the engine knows, what it does next, and why. Everything here is computed from the
 * state.
 */

/** Something the engine is working on, with the reason and the next steps. */
export interface Goal {
  readonly fact: string;
  readonly about: string;
  /** `wanted`: the user asked for it. `always`: it's in the agent's `always`. */
  readonly why: "wanted" | "always";
  /** The next steps, in order. */
  readonly next: readonly Step[];
}

/** A step that has to happen next. */
export interface Step {
  readonly kind: core.Todo["kind"];
  readonly fact: string;
  /** A description of the step, such as "Ask the user for their name". */
  readonly text: string;
}

/** The status of a fact. */
export interface Standing {
  readonly name: string;
  readonly about: string;
  readonly how: core.How["kind"] | "lookup" | "act";
  /**
   * - `known`: it's known and still valid.
   * - `left out`: it's optional, and the user doesn't want to say it.
   * - `outdated`: it was known, but something it depended on has changed, or an act or a `no` made it out of date.
   * - `busy`: your code is running, the line is being said, or the question is waiting for a yes or no.
   * - `failed`: the last attempt failed. `reason` says why.
   * - `open`: everything it needs is there, but it isn't known yet.
   * - `locked`: something it needs is missing. `needs` shows what.
   */
  readonly state: "known" | "left out" | "outdated" | "busy" | "failed" | "open" | "locked";
  /** The text for the value. Missing if the fact is secret. */
  readonly text?: string;
  readonly secret?: true;
  readonly trust?: core.Trust;
  /** Why the last attempt failed. */
  readonly reason?: string;
  /** What it needs, and whether each need is met now. In every group, at least one of the alternatives has to be met in full. */
  readonly needs: readonly (readonly (readonly { readonly fact: string; readonly met: boolean }[])[])[];
}

export interface Explanation {
  readonly goals: readonly Goal[];
  readonly facts: readonly Standing[];
}

/** Describes what the engine knows and what it does next. Pass the `spec` and the `state` of a conversation. */
export function explain(spec: core.Agent, state: core.State): Explanation {
  const goal = (why: Goal["why"]) => (name: string): Goal => ({
    fact: name, why, about: factOf(spec, name)?.about ?? name,
    next: core.plan(spec, state, name).map((todo) => ({ kind: todo.kind, fact: todo.fact, text: inWords(spec, state, todo) })),
  });
  return {
    goals: [...state.wants.map(goal("wanted")), ...spec.always.map(goal("always"))].filter((g) => g.next.length > 0),
    facts: spec.facts.map((fact) => standing(spec, state, fact)),
  };
}

const factOf = (spec: core.Agent, name: string): core.Fact | undefined => spec.facts.find((f) => f.name === name);

function standing(spec: core.Agent, state: core.State, fact: core.Fact): Standing {
  const { name, about, how, secret } = fact;
  const known = core.look(state.known, name);
  const before = state.known.findLast((k) => k.fact === name);
  const busy = state.runs.some((r) => r.fact === name && !r.aside) || state.talk.some((t) => t.line === name && t.hearing === "saying")
    || state.question?.fact === name;
  const failure = state.failures.findLast((f) => f.fact === name && !f.aside);
  const ready = core.factReady(fact, state.known);
  const value = (known ?? before)?.value;
  return {
    name, about, how: how.kind === "run" ? (how.work.act ? "act" : "lookup") : how.kind,
    state: known !== null ? (core.valueIsNothing(known.value) ? "left out" : "known")
      : busy ? "busy"
      : how.kind === "know" ? (ready ? "known" : "locked")
      : failure !== undefined && core.current(failure.inputs, state.known) ? "failed"
      : before !== undefined ? "outdated"
      : ready ? "open" : "locked",
    ...(secret ? { secret } : value !== undefined && { text: core.valueTextIn(value, core.agentSpoken(spec, state.known)) }),
    ...(known !== null && { trust: known.trust }),
    ...(failure !== undefined && known === null && { reason: failure.reason }),
    needs: core.factAllNeeds(fact).map((group) => group.map((way) => way.map((need) => ({ fact: need.fact, met: core.needHolds(need, state.known) })))),
  };
}

function inWords(spec: core.Agent, state: core.State, todo: core.Todo): string {
  const text = stepIn(spec, todo);
  const how = factOf(spec, todo.fact)?.how.kind;
  const theirs = todo.kind === "ask" ? how !== "infer" : todo.kind === "tell" || (todo.kind === "busy" ? how === "confirm" : todo.kind === "start" && core.agentIsAway(spec, todo.fact));
  return theirs && state.gone !== null ? `${text}, but the user has left` : text;
}

function stepIn(spec: core.Agent, todo: core.Todo): string {
  const fact = factOf(spec, todo.fact);
  const about = fact?.about ?? todo.fact;
  switch (todo.kind) {
    case "ask": return fact?.how.kind === "infer" ? `Work out ${about}` : `Ask the user for ${about}`;
    case "skip": return `Continue without ${about}`;
    case "outside": return `Wait for your app: ${about}`;
    case "start": return `Start ${todo.fact}`;
    case "tell": return fact?.how.kind === "confirm" ? "Ask the user to confirm" : `Say ${todo.fact}`;
    case "busy": return fact?.how.kind === "confirm" ? "Wait for the user to confirm" : `Wait for ${todo.fact}`;
    case "fix": return `${todo.fact} was turned down: ${todo.reason}. A value has to change first`;
    case "stuck": return fact?.how.kind === "watch" ? `Watch for this: ${about}` : `${todo.fact} can't be done: ${todo.reason}`;
  }
}
