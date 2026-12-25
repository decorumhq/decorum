// Generated from core/ by `lake exe render`. Don't edit it.

/*
 * # Working backwards
 *
 * `todo` starts from a fact that is wanted and finds the steps that have to happen first. There is no other
 * planner: asking for a phone number, looking up a customer, reading out a legal notice and getting a yes are
 * all handled as the next thing that is missing.
 */

import { filterMap, findSome, mapSome, same } from "../prelude.ts";
import { webOrder, unseen } from "./order.ts";
import type { Links, Web } from "./order.ts";
import { valueTextIn, agentFind, factAllNeeds, factNeeded, factActs, factConfirms, factOpen, factBlank, factGuessed, factWatched, factDrifts, agentIsConfirm, agentDepth, lists, agentReach } from "./agent.ts";
import type { Value, Way, Work, Fact, Agent } from "./agent.ts";
import { look, counting, agentSpoken, current, questionOutdated, factReady, needHoldsIn } from "./state.ts";
import type { Input, Known, Failure, State } from "./state.ts";

/** A step that has to happen next. */
export type Todo =
  /** The model has to get this from the user or work it out. */
  | { readonly kind: "ask"; readonly fact: string }
  /** This is left out, so continue without it. */
  | { readonly kind: "skip"; readonly fact: string }
  /** Only the application can supply this, perhaps after the user has done something. */
  | { readonly kind: "outside"; readonly fact: string }
  /** Everything this lookup or act needs is known, so it can start. */
  | { readonly kind: "start"; readonly fact: string }
  /** This line can be said now. */
  | { readonly kind: "tell"; readonly fact: string }
  /** This is already running or being said. */
  | { readonly kind: "busy"; readonly fact: string }
  /** This didn't work with the current values, but it may work with others. */
  | { readonly kind: "fix"; readonly fact: string; readonly reason: string }
  /**
   * This can't be done, at least for now. The model says why and doesn't ask for anything else that it
   * needs.
   */
  | { readonly kind: "stuck"; readonly fact: string; readonly reason: string };

export function todoIsStuck(todo2: Todo): boolean {
  return todo2.kind === "stuck";
}

/** Whether the engine can do this without the user. */
export function todoIsReady(todo2: Todo): boolean {
  return todo2.kind === "start" || todo2.kind === "skip";
}

/** Whether this is something that didn't work with the current values. */
export function todoIsFix(todo2: Todo): boolean {
  return todo2.kind === "fix";
}

/** Whether this can only continue if a known value changes or if the application supplies something. */
function todoIsDetour(todo2: Todo): boolean {
  return todo2.kind === "fix" || todo2.kind === "outside";
}

/** The fact that the model has to ask for, if this is a step for the model. */
function todoAsks(todo2: Todo): string | null {
  switch (todo2.kind) {
    case "ask": {
      const fact = todo2.fact;
      return fact;
    }
    case "outside": {
      const fact = todo2.fact;
      return fact;
    }
    case "fix": {
      const fact = todo2.fact;
      return fact;
    }
    default: return null;
  }
}

/** The fact that is missing, if the engine can't get it by itself. */
function todoLacks(todo2: Todo): string | null {
  switch (todo2.kind) {
    case "ask": {
      const fact = todo2.fact;
      return fact;
    }
    case "outside": {
      const fact = todo2.fact;
      return fact;
    }
    case "fix": {
      const fact = todo2.fact;
      return fact;
    }
    case "stuck": {
      const fact = todo2.fact;
      return fact;
    }
    default: return null;
  }
}

/** Whether the fact is known or, for reference text, may be used. */
export function factHolds(f: Fact, s: State): boolean {
  if (f.how.kind === "know") return factReady(f, s.known);
  return look(s.known, f.name) !== null;
}

/**
 * Removes values that can change without the user wanting something else. A change in one of those is no
 * reason to do something again, or to ask for it again.
 */
export function lasting(a: Agent, roots: readonly Input[]): readonly Input[] {
  return roots.filter((i) => !(mapSome(agentFind(a, i.fact), (f) => factDrifts(f)) ?? false));
}

/**
 * Whether this "no" still applies to the current values. A lookup can have another result as soon as any of
 * its inputs has changed. But an act isn't tried again because a lookup or the application now says something
 * else.
 */
function failureStands(x: Failure, a: Agent, w: Work, known: readonly Known[]): boolean {
  return !x.broke && !x.again && current(w.act ? lasting(a, x.roots) : x.inputs, known);
}

/**
 * The step for a fact that is known but doesn't meet the need. `text` is its value in the language that the
 * user speaks.
 */
function factUnfit(f: Fact, v: Value, text: string): Todo {
  if (factOpen(f))
    return { kind: "fix", fact: f.name, reason: f.secret ? "that will not do" : `it cannot be ${text}` };
  return {
    kind: "stuck",
    fact: f.name,
    reason: f.secret
      ? "it is not what it has to be"
      : !factWatched(f)
        ? `it is ${text}`
        : v.data === "false"
          ? "nothing that they have said shows it"
          : "they have said so, and it has to wait as long as that is so"
  };
}

/**
 * Whether the user has said no to this question. If only a lookup or the application says something else
 * now, it's still the same question.
 */
export function refusedLine(a: Agent, f: Fact, s: State): boolean {
  return s.declined.some((q) => q.fact === f.name && current(lasting(a, q.roots), s.known));
}

/** Whether the user has already been asked this three times. */
export function wornLine(a: Agent, f: Fact, s: State): boolean {
  return 3 <= s.asked.filter((q) => q.fact === f.name && current(lasting(a, q.roots), s.known)).length;
}

/** What still has to happen until the user has heard a line and, if it's a question, has said yes to it. */
function todoLine(a: Agent, f: Fact, s: State): readonly Todo[] {
  if (s.talk.some((t) => t.line === f.name && t.hearing === "saying"))
    return [{ kind: "busy", fact: f.name }];
  if (s.question !== null && s.question.fact === f.name && !questionOutdated(a, s.question, s.known))
    return [{ kind: "busy", fact: f.name }];
  if (factConfirms(f) && refusedLine(a, f, s))
    return [{ kind: "stuck", fact: f.name, reason: "they said no" }];
  return factConfirms(f) && wornLine(a, f, s)
    ? [{ kind: "stuck", fact: f.name, reason: "we asked three times and got no clear answer" }]
    : [{ kind: "tell", fact: f.name }];
}

/** Whether this is running. A lookup that was started with values that have changed since doesn't count. */
export function running(f: Fact, s: State): boolean {
  return s.runs.some(
    (r) => r.fact === f.name && !r.aside && !r.late && (factActs(f) || current(r.inputs, s.known))
  );
}

/**
 * The number of attempts that count against the limit. If the agent sets `tries`, a "no" counts too, and so
 * does a run that hasn't returned yet, because several at once could otherwise get around the limit. Without
 * `tries`, only errors and timeouts count, and those of a what-if only count against other what-ifs
 * (`aside`).
 */
export function attempts(f: Fact, w: Work, aside: boolean, s: State): number {
  const failed = s.failures.filter((x) => x.fact === f.name && !x.free);
  if (w.tries !== null) return failed.length + s.runs.filter((r) => r.fact === f.name && !r.late).length;
  return failed.filter((x) => x.broke && (aside || !x.aside)).length;
}

export function workLimitOfTries(w: Work): number {
  return w.tries ?? 3;
}

/** Why a lookup or an act can't start because of earlier failures. Empty if it can. */
function blocked(a: Agent, f: Fact, w: Work, s: State): readonly Todo[] {
  const failed = s.failures.filter((x) => x.fact === f.name);
  const counted = failed.filter((x) => !x.free);
  if (w.act && failed.some((x) => x.broke))
    return [
      {
        kind: "stuck",
        fact: f.name,
        reason: `something went wrong while it was being done, and nobody can tell whether it was done or not. ${w.unsure.length ===
        0
          ? "Say exactly that. "
          : "They have been told. "}It must not be done again`
      }
    ];
  if (workLimitOfTries(w) <= attempts(f, w, false, s)) {
    if (counted.length < workLimitOfTries(w)) return [{ kind: "busy", fact: f.name }];
    return [
      {
        kind: "stuck",
        fact: f.name,
        reason: `${mapSome(counted.at(-1) ?? null, (x) => `${x.reason}, and`) ??
        "it did not work out, and"} it cannot be tried again in this conversation`
      }
    ];
  }
  const x = failed.find((x2) => failureStands(x2, a, w, s.known)) ?? null;
  if (x !== null) return [{ kind: "fix", fact: f.name, reason: x.reason }];
  return [];
}

/**
 * Why there's nothing to plan for a lookup or an act: it's running, or it can't be done. Empty if there is
 * something to plan.
 */
function settledWork(a: Agent, f: Fact, s: State): readonly Todo[] {
  if (f.how.kind === "run") {
    const w = f.how.work;
    return running(f, s) ? [{ kind: "busy", fact: f.name }] : blocked(a, f, w, s);
  }
  return [];
}

/**
 * Whether nothing more will come from the user, because they've left or are about to, and everything they
 * said has been noted.
 */
function silenced(s: State): boolean {
  return (s.gone !== null || s.leaving) && !s.unread && s.thought === null && s.refused.length === 0 &&
      s.hints.length === 0;
}

/**
 * Whether the engine continues without this fact. It has to be optional. Then it's skipped if the model
 * never asks for it, if the user has left it out, if nothing more will come from the user, or if they've been
 * asked for it twice.
 */
function skipped(f: Fact, s: State): boolean {
  return factBlank(f) !== null &&
      (f.unasked || factGuessed(f) || s.waived.includes(f.name) || silenced(s) ||
      !s.unread && !s.sought.includes(f.name) && 2 <= s.begged.filter((x) => x === f.name).length);
}

/** The last step for `f`, once everything it needs is known. */
function finalStep(a: Agent, f: Fact, s: State): readonly Todo[] {
  if (skipped(f, s)) return [{ kind: "skip", fact: f.name }];
  switch (f.how.kind) {
    case "ask":
    case "infer":
    case "pick": return [{ kind: "ask", fact: f.name }];
    case "run": return [{ kind: "start", fact: f.name }];
    case "say":
    case "confirm": return todoLine(a, f, s);
    case "know": return [];
    case "given": return [{ kind: "outside", fact: f.name }];
    case "watch": return [{ kind: "stuck", fact: f.name, reason: "nothing that they have said shows it" }];
  }
}

/**
 * The steps of the first way that is open. If there is none, these are the steps of the first way that isn't
 * stuck, or else of the first one. This way, the user isn't asked to change what they've said while another way
 * works.
 */
function bestWay(name: string, ways: readonly (readonly Todo[])[]): readonly Todo[] {
  const way = ways.find((way2) => !way2.some((t) => todoIsStuck(t) || todoIsDetour(t))) ?? null;
  if (way !== null) return way;
  const way2 = ways.find((way3) => !way3.some(todoIsStuck)) ?? null;
  if (way2 !== null) return way2;
  return (ways[0] ?? null) ?? [{ kind: "stuck", fact: name, reason: "it can never be done" }];
}

/** The steps from `todo`, each of them once. */
export function plan(a: Agent, s: State, name: string): readonly Todo[] {
  const live = counting(s.known);
  const order = webOrder(agentOpenWeb(a, live, agentDepth(a), [], [name]));
  if (order.left.length === 0 && order.names.length <= agentDepth(a)) {
    const reach = reachFor(a, s, order.names);
    return stepsIn(
      order.names.reduce<readonly (readonly [string, readonly Todo[]])[]>(
        (found, x): readonly (readonly [string, readonly Todo[]])[] => [
          [x, distinctSteps(stepsFor(a, s, live, reach, found, x))],
          ...found
        ],
        []
      ),
      name
    );
  }
  const names = unseen([], [name, ...a.facts.flatMap((f) => [f.name, ...factNeeded(f)])]);
  const reach = reachFor(a, s, names);
  const start = names.map(
    (x): readonly [string, readonly Todo[]] => [
      x,
      [{ kind: "stuck", fact: x, reason: "its needs go round in circles" }]
    ]
  );
  return stepsIn(
    stepsForAll(
      a,
      s,
      live,
      reach,
      names,
      a.facts.reduce<readonly (readonly [string, readonly Todo[]])[]>(
        (found, x): readonly (readonly [string, readonly Todo[]])[] => stepsForAll(
          a,
          s,
          live,
          reach,
          names,
          found
        ),
        start
      )
    ),
    name
  );
}

/** `factHolds`, if `live` has everything that is known now. */
function factHoldsIn(f: Fact, live: readonly Known[]): boolean {
  if (f.how.kind === "know")
    return factAllNeeds(f).every((group) => group.some((way) => way.every((n) => needHoldsIn(n, live))));
  return live.some((k) => k.fact === f.name);
}

/** The facts that `todo` looks at next after `name`, and perhaps some more. */
function agentOpenNeeds(a: Agent, live: readonly Known[], name: string): readonly string[] {
  const f = agentFind(a, name);
  if (f === null) return [];
  return factHoldsIn(f, live)
    ? []
    : factNeeded(f).filter((n) => !live.some((k) => k.fact === n) || agentFind(a, n) === null);
}

/** Everything that has to be worked out for `names`. `web` has what was found on the levels above. */
function agentOpenWeb(a: Agent, live: readonly Known[], n: number, web: Web, names: readonly string[]): Web {
  while (true) {
    if (n === 0) return web;
    const fuel = n - 1;
    if (names.length === 0) return web;
    const level = names.map((name): Links => ({ name, needs: agentOpenNeeds(a, live, name) }));
    const web2: Web = [...level, ...web];
    n = fuel;
    web = web2;
    names = unseen(web2.map((x2) => x2.name), level.flatMap((x3) => x3.needs));
  }
}

/** `Agent.covers`, if `reach` says which facts each name leads to. */
function coversBy(reach: readonly (readonly [string, readonly string[]])[], fact: string, way: Way): boolean {
  return way.some((n) => lists(reach, n.fact, fact));
}

/** `sorted`, if `reach` says which of the facts in `leaning` each name leads to. */
function sortedBy(
  a: Agent,
  f: Fact,
  s: State,
  reach: readonly (readonly [string, readonly string[]])[],
  group: readonly Way[]
): readonly Way[] {
  if (group.length < 2) return group;
  const ways = factAllNeeds(f).flatMap((group2): readonly Way[] => group2).filter(
    (way) => !way.some((n) => agentIsConfirm(a, n.fact))
  );
  const fact = s.leaning.find(
    (fact2) => group.some((way) => coversBy(reach, fact2, way)) &&
        ways.filter((way) => coversBy(reach, fact2, way)).length === 1
  ) ??
  null;
  if (fact === null) return group;
  return [
    ...group.filter((way) => coversBy(reach, fact, way)),
    ...group.filter((way) => !coversBy(reach, fact, way))
  ];
}

/** The steps that were found for `name`. */
function stepsIn(found: readonly (readonly [string, readonly Todo[]])[], name: string): readonly Todo[] {
  return mapSome(found.find((x) => x[0] === name) ?? null, (x): readonly Todo[] => x[1]) ?? [];
}

/** `todo` for a single name, if `found` has the steps for everything it needs. */
function stepsFor(
  a: Agent,
  s: State,
  live: readonly Known[],
  reach: readonly (readonly [string, readonly string[]])[],
  found: readonly (readonly [string, readonly Todo[]])[],
  name: string
): readonly Todo[] {
  const f = agentFind(a, name);
  if (f === null) return [{ kind: "stuck", fact: name, reason: "there is no such fact" }];
  if (factHoldsIn(f, live)) return [];
  const stop = settledWork(a, f, s);
  if (stop.length > 0) return stop;
  const first = factAllNeeds(f).flatMap((group): readonly Todo[] => group.some(
    (way) => way.every((n) => needHoldsIn(n, live))
  )
    ? []
    : bestWay(name, sortedBy(
      a,
      f,
      s,
      reach,
      group
    ).map((way): readonly Todo[] => way.flatMap((n): readonly Todo[] => {
      if (needHoldsIn(n, live)) return [];
      const k = live.find((k2) => k2.fact === n.fact) ?? null;
      const g = agentFind(a, n.fact);
      if (k !== null && g !== null)
        return [factUnfit(g, k.value, valueTextIn(k.value, agentSpoken(a, s.known)))];
      return stepsIn(found, n.fact);
    }))));
  return first.length > 0 ? first : finalStep(a, f, s);
}

/** Each step once. */
function distinctSteps(steps: readonly Todo[]): readonly Todo[] {
  return steps.reduce<readonly Todo[]>(
    (all, t): readonly Todo[] => all.some((x) => same(x, t)) ? all : [...all, t],
    []
  );
}

/** The steps for each of `names`, given the ones that were found before. */
function stepsForAll(
  a: Agent,
  s: State,
  live: readonly Known[],
  reach: readonly (readonly [string, readonly string[]])[],
  names: readonly string[],
  found: readonly (readonly [string, readonly Todo[]])[]
): readonly (readonly [string, readonly Todo[]])[] {
  return names.map(
    (name): readonly [string, readonly Todo[]] => [
      name,
      distinctSteps(stepsFor(a, s, live, reach, found, name))
    ]
  );
}

/**
 * Which of the facts in `leaning` everything leads to, if there's more than one way to any of `names`. Otherwise
 * nobody asks.
 */
function reachFor(
  a: Agent,
  s: State,
  names: readonly string[]
): readonly (readonly [string, readonly string[]])[] {
  if (s.leaning.length === 0) return [];
  return names.some(
    (name) => (mapSome(agentFind(a, name), (f): readonly (readonly Way[])[] => f.needs) ?? []).some(
      (group) => 1 < group.length
    )
  )
    ? agentReach(a, s.leaning)
    : [];
}

/**
 * Everything that is missing for the user's requests, except for a yes. Only the user can give that,
 * whatever the application supplies.
 */
export function lacking(a: Agent, s: State): readonly string[] {
  return s.wants.flatMap((w) => filterMap(plan(a, s, w), todoLacks)).filter((x) => !agentIsConfirm(a, x));
}

/** The facts that were missing before the application supplied something and are no longer missing. */
export function arrived(a: Agent, s: State): readonly string[] {
  const left = lacking(a, s);
  return s.lacked.filter((x) => !left.includes(x));
}

/** The steps for the current request. This is the latest one that isn't stuck. */
export function focus(a: Agent, s: State): readonly Todo[] {
  return findSome(s.wants, (w): readonly Todo[] | null => {
    const way = plan(a, s, w);
    return way.some(todoIsStuck) ? null : way;
  }) ??
  [];
}

/** The facts that the model should get from the user. */
export function missing(a: Agent, s: State): readonly string[] {
  return filterMap(focus(a, s), todoAsks);
}

/** Whether one of the user's requests is waiting for this. */
export function awaited(a: Agent, s: State, fact: string): boolean {
  return s.wants.some((w) => plan(a, s, w).some((x) => same(x, { kind: "busy", fact })));
}

/**
 * The questions that keep this request from going ahead, because the user has said no or was asked three
 * times without a clear answer. This doesn't wait until everything else is known, because some of it may be out
 * of date by now.
 */
export function refused(a: Agent, s: State, want: string): readonly string[] {
  const own = filterMap(
    mapSome(agentFind(a, want), (f) => factNeeded(f)) ?? [],
    (name): Fact | null => agentFind(a, name)
  );
  return filterMap(
    [
      ...own.filter((f) => factConfirms(f)).flatMap((f): readonly Todo[] => todoLine(a, f, s)),
      ...plan(a, s, want)
    ],
    (t) => {
      if (t.kind === "stuck") {
        const fact = t.fact;
        return agentIsConfirm(a, fact) ? fact : null;
      }
      return null;
    }
  );
}
