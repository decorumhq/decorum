// Generated from core/ by `lake exe render`. Don't edit it.

/*
 * # Checking a configuration
 *
 * An agent is data, so mistakes in it can be found before anyone talks to it. `problems` lists all of them, in
 * words for the developer. An agent with problems isn't started.
 */

import { filterMap, mapSome, unreachable } from "../prelude.ts";
import { webOrder } from "./order.ts";
import { trustCovers, agentInTongue, agentFind, factAllNeeds, factNeeded, factConfirms, factOpen, factBlank, agentNeededBy, agentWeb, agentIsSecret } from "./agent.ts";
import type { Trust, Line, Work, Fact, Tongue, Agent } from "./agent.ts";
import { lineFacts } from "./state.ts";

/** The facts that need themselves, directly or through others, and the ones that need such a fact. */
function agentCircles(a: Agent): readonly string[] {
  const left = webOrder(agentWeb(a)).left;
  return a.facts.map((f) => f.name).filter((name) => left.some((x) => x.name === name));
}

/**
 * How many facts in a row can need the one before. Some functions of the engine call themselves for each of
 * them, and in some languages a program crashes if that goes too deep. With 100, a stack of 256 KB is more than
 * enough.
 */
const mostInRow: number = 100;

/**
 * For each fact, how many there are in the longest row that ends with it. Facts that need themselves are left
 * out.
 */
function agentRows(a: Agent): readonly (readonly [string, number])[] {
  return webOrder(agentWeb(a)).names.reduce<readonly (readonly [string, number])[]>(
    (found, name): readonly (readonly [string, number])[] => [
      [
        name,
        1 +
        agentNeededBy(a, name).reduce<number>(
          (most, n) => Math.max(most, mapSome(found.find((x) => x[0] === n) ?? null, (x) => x[1]) ?? 0),
          0
        )
      ],
      ...found
    ],
    []
  );
}

/** The check can't call itself for each fact either, so this goes through them in order. */
function rowProblems(a: Agent): readonly string[] {
  const value = agentRows(a).reduce<readonly [string, number]>(
    (most, x): readonly [string, number] => most[1] < x[1] ? x : most,
    ["", 0]
  );
  const name = value[0];
  const row = value[1];
  return row <= mostInRow
    ? []
    : [
      `${name} is the last of ${row} facts in a row that each need the one before. At most ${mostInRow} in a row are possible`
    ];
}

/** The highest trust level that this fact can ever have. */
function factBest(f: Fact): Trust {
  switch (f.how.kind) {
    case "infer":
    case "watch": return "assumed";
    case "ask":
    case "pick": return "heard";
    default: return "verified";
  }
}

function needProblems(a: Agent, f: Fact): readonly string[] {
  return factAllNeeds(f).flatMap((group) => group.length === 0
    ? [`${f.name} has an either without alternatives`]
    : group.some((way) => way.length === 0)
      ? [`${f.name} has an either with an empty alternative`]
      : group.flatMap((way) => filterMap(way, (n) => {
        const g = agentFind(a, n.fact);
        if (g === null) return `${f.name} needs ${n.fact}, which doesn't exist`;
        if (g.how.kind === "know") return `${f.name} needs ${n.fact}, but reference text can't be in needs`;
        return trustCovers(factBest(g), n.trust)
          ? null
          : `${f.name} needs ${n.fact} to have a higher trust level than it can ever have`;
      })));
}

/**
 * A hint for a line that should mention `fact` but can't rely on it, because it's only in some of the
 * alternatives of an `either`.
 */
function eitherHint(a: Agent, f: Fact, fact: string): string {
  const groups = factAllNeeds(f).filter(
    (group) => 1 < group.length && group.some((way) => way.some((n) => n.fact === fact))
  );
  return groups.length === 0
    ? ""
    : groups.some((group) => group.some((way) => way.some((n) => agentIsSecret(a, n.fact))))
      ? ". The either that it's in contains a secret, so its name can't be used in a line. Put the either behind a lookup that isn't secret, and use that lookup instead"
      : ". It's in an either, so use the name of the either instead";
}

/** Checks a line. It may only use values that are certain to be known when it's said, and no secrets. */
function lineProblems(
  a: Agent,
  f: Fact,
  what: string,
  line: Line,
  more: readonly string[]
): readonly string[] {
  return line.flatMap((p) => {
    if (p.kind === "words") return [];
    if (p.kind === "value") {
      const facts = p.facts;
      const sure = facts.some((x) => more.includes(x)) ||
          factAllNeeds(f).some(
            (group) => group.length > 0 && group.every((way) => way.some((n) => facts.includes(n.fact)))
          );
      const label = `{${facts.join(" or ")}}`;
      const why: string = facts.some((x) => factNeeded(f).includes(x))
        ? `, which isn't always known${facts.reduce<string>(
          (hint, x) => hint === "" ? eitherHint(a, f, x) : hint,
          ""
        )}`
        : ", which isn't in its needs";
      return [
        ...sure ? [] : [`the ${what} of ${f.name} uses ${label}${why}`],
        ...filterMap(facts, (fact) => {
          const g = agentFind(a, fact);
          if (g !== null) {
            if (g.secret) return `the ${what} of ${f.name} says {${fact}}, which is secret`;
            if (g.optional === "")
              return `the ${what} of ${f.name} says {${fact}}, which the user can leave out. Set the text to say in that case: optional: "no ${fact}"`;
            return null;
          }
          return sure ? `the ${what} of ${f.name} says {${fact}}, which doesn't exist` : null;
        })
      ];
    }
    return unreachable();
  });
}

/**
 * Checks that a question mentions what the yes covers: every value that the user said or picked, or that the
 * model worked out, unless it's secret.
 */
function consentProblems(a: Agent, f: Fact, line: Line): readonly string[] {
  return filterMap(factNeeded(f), (fact) => {
    const g = agentFind(a, fact);
    if (g === null) return null;
    if (!factOpen(g) || g.secret || lineFacts(line).includes(fact)) return null;
    return `${f.name} asks for a yes without mentioning {${fact}}${eitherHint(a, f, fact)}`;
  });
}

/** Checks that the yes covers everything that the act uses. */
function coverProblems(a: Agent, f: Fact): readonly string[] {
  return filterMap(factNeeded(f), (name): Fact | null => agentFind(a, name)).flatMap(
    (c) => !factConfirms(c)
      ? []
      : filterMap(
        factNeeded(f),
        (fact) => fact === c.name || factNeeded(c).includes(fact)
          ? null
          : `${f.name} needs ${fact}, but ${c.name} doesn't, so a yes wouldn't cover it`
      )
  );
}

function workProblems(a: Agent, f: Fact, w: Work): readonly string[] {
  return [
    ...lineProblems(a, f, "wait line", w.wait, []),
    ...lineProblems(a, f, "done line", w.done, [f.name]),
    ...lineProblems(a, f, "unsure line", w.unsure, []),
    ...w.tries === 0 ? [`tries of ${f.name} must be at least 1`] : [],
    ...w.limit === 0 ? [`limit of ${f.name} must be more than 0`] : [],
    ...w.act || w.done.length === 0 && w.unsure.length === 0
      ? []
      : [`${f.name} is a lookup, so it can't have a done or unsure line`],
    ...coverProblems(a, f),
    ...filterMap(
      w.changes ?? [],
      (x) => agentFind(a, x) !== null ? null : `${f.name} changes ${x}, which doesn't exist`
    )
  ];
}

function emptyLine(f: Fact, line: Line): readonly string[] {
  return line.length === 0 ? [`the line of ${f.name} is empty`] : [];
}

function howProblems(a: Agent, f: Fact): readonly string[] {
  switch (f.how.kind) {
    case "run": {
      const w = f.how.work;
      return workProblems(a, f, w);
    }
    case "say": {
      const line = f.how.line;
      return [...lineProblems(a, f, "line", line, []), ...emptyLine(f, line)];
    }
    case "confirm": {
      const line = f.how.line;
      return [
        ...lineProblems(a, f, "confirm line", line, []),
        ...emptyLine(f, line),
        ...consentProblems(a, f, line)
      ];
    }
    case "pick": {
      const list = f.how.list;
      const g = agentFind(a, list);
      if (g === null) return [];
      let value2: readonly string[];
      switch (g.how.kind) {
        case "run":
        case "given": {
          value2 = [];
          break;
        }
        default: {
          value2 = [`${f.name} picks from ${list}, which isn't a lookup or a given`];
          break;
        }
      }
      return [...g.secret ? [`${f.name} picks from ${list}, which is secret`] : [], ...value2];
    }
    case "given": return f.needs.length === 0 ? [] : [`${f.name} is a given, so it can't have needs`];
    case "watch": return f.needs.length === 0 ? [] : [`${f.name} is a watch, so it can't have needs`];
    default: return [];
  }
}

function optionProblems(f: Fact): readonly string[] {
  return [
    ...f.optional !== null && factBlank(f) === null
      ? [`${f.name} can't be optional. Only an ask or an infer can`]
      : [],
    ...f.unasked && f.optional === null ? [`${f.name} is unasked, so it also has to be optional`] : []
  ];
}

function twice(names: readonly string[]): readonly string[] {
  return names.filter((n) => 1 < names.filter((m) => m === n).length);
}

export function agentProblems(a: Agent): readonly string[] {
  const names = a.facts.map((f) => f.name);
  return [
    ...twice(names).map((n) => `${n} is defined more than once`),
    ...filterMap([...a.can, ...a.always], (n) => names.includes(n) ? null : `${n} doesn't exist`),
    ...twice(names).length === 0
      ? [...agentCircles(a).map((n) => `${n} needs itself`), ...rowProblems(a)]
      : [],
    ...a.facts.flatMap((f) => needProblems(a, f)),
    ...a.facts.flatMap((f) => howProblems(a, f)),
    ...a.facts.flatMap(optionProblems),
    ...a.pace.limit === 0 ? ["pace.limit must be more than 0"] : []
  ];
}

/** The problems in one of the agent's other languages that it doesn't have in its first language. */
function tongueProblems(a: Agent, t: Tongue): readonly string[] {
  return [
    ...filterMap(t.lines, (w) => agentFind(a, w.fact) !== null ? null : `${w.fact} doesn't exist`),
    ...agentProblems(agentInTongue(a, t)).filter((p) => !agentProblems(a).includes(p))
  ];
}

function languageProblems(a: Agent): readonly string[] {
  if (a.language === null)
    return a.tongues.length === 0
      ? []
      : ["the agent has several languages, but no fact says which one the user speaks"];
  const l = a.language;
  const f = agentFind(a, l);
  if (f === null) return [`${l} doesn't exist`];
  return f.secret ? [`${l} says which language the user speaks, so it can't be secret`] : [];
}

/** All problems of the agent, in all of its languages. */
export function agentAllProblems(a: Agent): readonly string[] {
  return [
    ...agentProblems(a),
    ...languageProblems(a),
    ...a.tongues.flatMap((t) => tongueProblems(a, t).map((p) => `${t.language}: ${p}`))
  ];
}
