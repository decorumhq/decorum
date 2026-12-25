// Generated from core/ by `lake exe render`. Don't edit it.

/*
 * # The engine
 *
 * `step` takes the agent, the time, an event and the state, and returns the next state. The `out` field of that
 * state lists what the host has to do. The host is the code around the core, such as
 * `adapters/typescript/src/conversation.ts`. It plays the words, calls the models, runs the application code, and reports
 * the results as more events. `step` itself is a pure function.
 *
 * Every step has three parts:
 *
 * 1. `absorb` writes down what has happened: what was said, heard, noted or returned.
 * 2. `drive` does everything that doesn't need a model.
 * 3. `rest` calls the model if there is still something to say, or waits.
 *
 * Application code is only started in `launch`, exact words are only said in `utter`, and the words of the model
 * are only passed on in `voice`. That makes it possible to prove something about them.
 */

import { filterMap, findSome, has, mapSome, mod, same, takeWhile, toList } from "../prelude.ts";
import { valueTextIn, valueReads, valueUnseen, itemValue, agentFind, factNeeded, factList, factPicksFrom, factWork, factActs, factAway, factConfirms, factBlank, agentBlank, factGuessed, factSupplied, factWatched, agentIsAct, agentIsAway, agentIsConfirm, agentLeads, agentDepth, agentAlerts, workOutdates, agentQuiet, agentIsSecret } from "./agent.ts";
import type { Time, Item, Value, Trust, Line, Work, Fact, Agent } from "./agent.ts";
import { turnIsOf, questionIsAbout, thoughtHeld, stateHushed, questionReplied, asideTelling, asideTold, stateKnows, look, stated, agentSpoken, agentSpeaking, learn, forget, retire, current, undisturbed, questionOutdated, factLapsed, factUsed, factReady, factGather, factMetBy, agreed, rootsOf, fill, gist, quoted, stateSaidBefore } from "./state.ts";
import type { Input, Known, Run, Failure, Turn, Question, Note, Reading, Omission, Exchange, Suppose, Notes, Thought, Lookout, Effect, Aside, Admission, State } from "./state.ts";
import { todoIsStuck, todoIsReady, todoIsFix, factHolds, lasting, running, attempts, workLimitOfTries, plan, lacking, arrived, focus, missing, awaited, refused } from "./plan.ts";
import type { Todo } from "./plan.ts";
import { agentTakes, balked, spoke, theirTurn, notTheirs, tooEarly, mends, answered, questionExchange, brief } from "./brief.ts";

/** What application code returned. */
export type Outcome =
  | { readonly kind: "ok"; readonly value: Value }
  /**
   * A clear no: not found, not allowed, not available. The user is told `tell` in exactly these words,
   * unless it's empty. The facts in `stale` are out of date, like the list of free tables when one was just
   * taken. With `free`, this doesn't count as an attempt.
   */
  | { readonly kind: "no"; readonly reason: string; readonly tell: string; readonly stale: readonly string[]; readonly free: boolean }
  /** It threw an error, or never returned. */
  | { readonly kind: "broke"; readonly reason: string };

export type Event =
  | { readonly kind: "begin" }
  /** The user started to talk. */
  | { readonly kind: "speaking" }
  /** The user has probably finished. This is what they've said so far. */
  | { readonly kind: "maybe"; readonly text: string; readonly plain: string }
  /**
   * The user has finished. `plain` is `text` in lower case and without punctuation. It's empty if there was
   * only noise. `seen` is the last turn that the user had seen when they started, if the host knows.
   */
  | { readonly kind: "said"; readonly text: string; readonly plain: string; readonly seen: number | null }
  /** The user pressed a button to answer the question in turn `turn`. */
  | { readonly kind: "pressed"; readonly yes: boolean; readonly turn: number }
  /** Everything that there is of this turn so far has been played or shown. */
  | { readonly kind: "heard"; readonly id: number }
  /** This turn was interrupted. `text` is what the user heard of it. */
  | { readonly kind: "cut"; readonly id: number; readonly text: string }
  /** The next words of the model. */
  | { readonly kind: "spoke"; readonly call: number; readonly text: string }
  /** How the reply to the question of this call was read. */
  | { readonly kind: "read"; readonly call: number; readonly reading: Reading }
  | { readonly kind: "noted"; readonly call: number; readonly notes: Notes }
  /** The check for `watch` facts is done, and this is what it found. */
  | { readonly kind: "sensed"; readonly lookout: number; readonly found: readonly Note[] }
  /** The model call is over. */
  | { readonly kind: "thought"; readonly call: number }
  /**
   * The model call failed. If the model `declined` to answer, there is no point in asking the same thing
   * again.
   */
  | { readonly kind: "lost"; readonly call: number; readonly declined: boolean }
  | { readonly kind: "ran"; readonly run: number; readonly outcome: Outcome }
  /** The application supplies the value of a `given` fact, or takes it back. */
  | { readonly kind: "told"; readonly fact: string; readonly value: Value | null }
  /** The application ends the conversation with these words. */
  | { readonly kind: "finish"; readonly text: string }
  /**
   * The user has left. Nothing more is said, but the engine still works on what they said last, for up to 30
   * seconds. With `atOnce` it stops right away, and only application code that is already running may finish.
   */
  | { readonly kind: "gone"; readonly atOnce: boolean }
  /**
   * The conversation continues after the engine wasn't running for a while. The time limits of everything
   * that was running start again, and the model is called again.
   */
  | { readonly kind: "resumed" }
  | { readonly kind: "tick" };

/** Whether something the agent says is still being played. */
export function audible(s: State): boolean {
  return s.talk.some((t) => t.hearing === "saying");
}

/**
 * Whether a question that needs a yes is open or is being said right now. If a value in it has changed, it no longer
 * counts, and the engine asks again without waiting for an answer.
 */
function asking(a: Agent, s: State): boolean {
  return s.question !== null && !questionOutdated(a, s.question, s.known) ||
      s.talk.some((t) => t.hearing === "saying" && t.line !== null && agentIsConfirm(a, t.line));
}

/**
 * Whether it's the user's turn to say yes or no. If they've said something else instead, for example because
 * the question needs a button, it's the agent's turn.
 */
function awaiting(a: Agent, s: State): boolean {
  return asking(a, s) && !(s.question !== null && questionReplied(s.question, s));
}

/**
 * Says exact words. Does nothing while the user is talking or after they've left. An open question is
 * closed, because a "yes" could now be meant for these words.
 */
function utter(t: Turn, s: State): State {
  if (stateHushed(s) || t.text === "") return s;
  return {
    ...s,
    talk: [...s.talk, { ...t, id: s.nextId, who: "agent", hearing: "saying" }],
    question: null,
    owed: null,
    unanswered: false,
    quiet: null,
    nextId: s.nextId + 1,
    out: [...s.out, { kind: "say", id: s.nextId, text: t.text }, { kind: "close", id: s.nextId }]
  };
}

/** Says the `fallback`, so that the user isn't left in silence when there is no answer. */
function apologize(a: Agent, s: State): State {
  const src = utter(
    {
      id: 0,
      who: "agent",
      text: agentSpeaking(a, s.known).fallback,
      plain: "",
      hearing: "heard",
      own: false,
      line: null,
      inputs: [],
      roots: [],
      core: "",
      receipt: false,
      seen: null
    },
    s
  );
  return { ...src, unanswered: false, vain: false };
}

/**
 * Passes on words of the model. Does nothing while the user is talking or after they've left. If the engine
 * has said something since the model's last words, such as a filler, the model's turn moves behind that, because
 * `talk` is in the order in which things are played.
 */
function voice(id: number, text: string, s: State): State {
  if (stateHushed(s) || text === "") return s;
  const before = mapSome(s.talk.find((t) => turnIsOf(t, id)) ?? null, (t) => t.text) ?? "";
  return {
    ...s,
    talk: [
      ...s.talk.filter((t) => !turnIsOf(t, id)),
      {
        id,
        who: "agent",
        text: `${before}${text}`,
        plain: "",
        hearing: "saying",
        own: true,
        line: null,
        inputs: [],
        roots: [],
        core: "",
        receipt: false,
        seen: null
      }
    ],
    question: null,
    owed: null,
    unanswered: false,
    vain: false,
    quiet: null,
    out: [...s.out, { kind: "say", id, text }]
  };
}

/**
 * Whether the user's words are still being checked for `watch` facts, and the check hasn't taken too long
 * yet. While this is true, no answer goes out.
 */
function watching(s: State): boolean {
  return s.lookouts.some((w) => !w.late);
}

/**
 * Cancels the model call. `news` is set, so that the model is called again, if the call hadn't written its note
 * yet, if the note is still held back, or if the model was told something that the user has to hear.
 */
function abandon(s: State): State {
  if (s.thought === null) return s;
  const t = s.thought;
  return {
    ...s,
    thought: null,
    news: s.news || !t.mending && (!t.noted || thoughtHeld(t) || watching(s)) || t.due,
    due: s.due || t.due,
    out: [...s.out, { kind: "forget", id: t.id }]
  };
}

/**
 * If the reply to a question is still being read, opens that question again, even if something else has been
 * said since.
 */
function reopen(s: State): State {
  const q = mapSome(s.thought, (t): Question | null => t.question);
  if (q === null) return s;
  return { ...s, question: q };
}

/**
 * Cancels the model call and restores what it was meant to deal with: the user's words still need an answer,
 * and the question that they may have answered is open again. If the call asked whether the user really wants to
 * leave, the next one asks that again.
 */
function dropThought(s: State): State {
  const left = s.thought !== null && s.thought.parting &&
      (!s.thought.noted || thoughtHeld(s.thought) || watching(s));
  const s2 = abandon(reopen(s));
  return left ? { ...s2, refused: [...s2.refused, tooEarly] } : s2;
}

/** Hands the conversation over to a person, unless the user has already left. */
function handOff(reason: string, s: State): State {
  if (s.gone !== null) return s;
  const s2 = abandon(s);
  return { ...s2, over: true, out: [...s2.out, { kind: "handoff", reason }] };
}

function refuse(why: string, s: State): State {
  return { ...s, refused: [...s.refused, why] };
}

/**
 * The user agreed to exactly the values in `q`. If one of them has another value now, the yes doesn't count
 * and the engine asks again. If one is only out of date, it's looked up again first, and the yes counts if the
 * result is the same.
 */
function grant(a: Agent, now: Time, trust: Trust, q: Question, s: State): State {
  const s2: State = {
    ...s,
    question: null,
    asked: s.asked.filter((x) => x.fact !== q.fact),
    agreed: q.fact,
    vain: true
  };
  const f = agentFind(a, q.fact);
  if (f === null) return s2;
  if (factConfirms(f) && undisturbed(q.inputs, s2.known))
    return {
      ...s2,
      known: learn(
        s2.known,
        {
          fact: f.name,
          value: { data: "true", text: "yes", number: null, items: [], note: "", also: [] },
          trust,
          inputs: q.inputs,
          since: now,
          firm: false,
          spent: false,
          turn: 0
        }
      )
    };
  return s2;
}

/**
 * Drops the requests that the user won't say yes to for now. They're taken up again when the user asks for
 * them.
 */
function shelve(a: Agent, s: State): State {
  return { ...s, wants: s.wants.filter((w) => refused(a, s, w).length === 0) };
}

/**
 * Calls `shelve` once the user's last words have been understood. Before that it's too early: the words may
 * contain the yes, or other values that make it a new question.
 */
function giveUp(a: Agent, s: State): State {
  return s.unread ? s : shelve(a, s);
}

function decline(q: Question, s: State): State {
  return { ...s, question: null, declined: [...s.declined, q] };
}

/**
 * Acts on how the reply was read. If it was neither yes nor no, the question is closed for now and asked
 * again later.
 */
function judge(a: Agent, now: Time, q: Question, reading: Reading, s: State): State {
  switch (reading) {
    case "yes": return grant(a, now, "heard", q, s);
    case "no": return decline(q, s);
    case "other": return { ...s, question: null };
  }
}

/**
 * The user gave the same value again after something had failed with it, so it may be tried once more. It's
 * not enough if the model notes the same value again by itself, because that could go on forever.
 */
function insist(fact: string, s: State): State {
  return {
    ...s,
    failures: s.failures.map(
      (x): Failure => x.id < s.latest && x.inputs.some((i) => i.fact === fact) ? { ...x, again: true } : x
    )
  };
}

/**
 * Application code had rejected the value of `fact`, and the user has given one again. It's tried again even
 * if the value is the same, because only the application can tell whether it's enough now. This doesn't apply to
 * values that the model worked out by itself.
 */
function offer(fact: string, trust: Trust, s: State): State {
  return {
    ...s,
    failures: s.failures.map(
      (x): Failure => trust === "heard" && x.stale.includes(fact) ? { ...x, again: true } : x
    )
  };
}

/**
 * The user has given another value for `fact`, so the questions about the old one are forgotten, including a
 * no to them. If the user goes back to the old value, they're asked again.
 */
function reconsider(fact: string, s: State): State {
  return {
    ...s,
    asked: s.asked.filter((q) => !questionIsAbout(q, fact)),
    declined: s.declined.filter((q) => !questionIsAbout(q, fact))
  };
}

/**
 * The user has just named something else for `f`, but it's too early to note that. The old value is marked
 * as out of date, so that it doesn't count again later, even if everything it was based on comes back the
 * same.
 */
function supplant(f: Fact, text: string, s: State): State {
  if (s.known.some((k) => k.fact === f.name && !valueReads(k.value, text)))
    return { ...s, known: retire(s.known, [f.name]) };
  return s;
}

/** The user wants this tried once more with the same values. */
function retry(a: Agent, want: string, s: State): State {
  const stopped = filterMap(plan(a, s, want), (t) => {
    if (t.kind === "fix") {
      const fact = t.fact;
      return fact;
    }
    return null;
  });
  return {
    ...s,
    failures: s.failures.map(
      (x2): Failure => x2.id < s.latest && stopped.includes(x2.fact) ? { ...x2, again: true } : x2
    )
  };
}

/** Stores what the model noted. Only `fresh` words can change something that is already known. */
function keep(now: Time, f: Fact, value: Value, trust: Trust, fresh: boolean, s: State): State {
  const old = stated(s.known, f.name);
  if (old !== null && old.value.data === value.data) return fresh ? insist(f.name, s) : s;
  if (old !== null && !fresh)
    return refuse(`That is too old to change ${f.name}. Quote what they have said since, or ask them.`, s);
  if (factReady(f, s.known)) {
    const s2: State = {
      ...s,
      known: learn(
        s.known,
        {
          fact: f.name,
          value,
          trust,
          inputs: factGather(f, s.known),
          since: now,
          firm: false,
          spent: false,
          turn: s.nextId
        }
      )
    };
    return fresh ? reconsider(f.name, offer(f.name, trust, s2)) : s2;
  }
  return refuse(`It is too early for ${f.name}.`, fresh ? supplant(f, value.text, s) : s);
}

/**
 * The first turn whose words can count for `value`. This is normally the user's latest turn. If the value
 * replaces another one, it can be any turn after the old one was noted, because the model often asks back before
 * it notes a correction.
 */
function freshFrom(f: Fact, value: Value, s: State): number {
  const k = stated(s.known, f.name);
  if (k !== null) return k.value.data === value.data ? s.latest : Math.min(s.latest, k.turn);
  return s.latest;
}

/**
 * Checks the quote for something the user said, and stores the value. The quote has to be in the turns from
 * `freshFrom` on, or in any turn if `old` words are accepted. If the value is already known, a wrong quote is
 * ignored.
 */
function keepSaid(now: Time, f: Fact, value: Value, quote: string, old: boolean, s: State): State {
  const fresh = quoted(s.talk, freshFrom(f, value, s), quote);
  if (stateSaidBefore(s, f.name, value, quote))
    return refuse(`"${quote}" is too old for ${f.name}. They have to say it again.`, s);
  if (fresh || old && quoted(s.talk, 0, quote)) return keep(now, f, value, "heard", fresh, s);
  if (mapSome(look(s.known, f.name), (k) => k.value.data === value.data) ?? false) return s;
  if (quoted(s.talk, 0, quote))
    return refuse(`"${quote}" is too old for ${f.name}. They have to say it again.`, s);
  return quote === ""
    ? refuse(`The quote for ${f.name} is missing. Copy what they said for it.`, s)
    : refuse(`They did not say "${quote}" for ${f.name}.`, s);
}

/**
 * Whether older words can count for `value`. They can't if the fact expires, if the value has been used
 * already, or if the last answer belonged to something that has changed: another problem needs another
 * solution.
 */
function oldWillDo(f: Fact, value: Value, s: State): boolean {
  return f.lasts === null && !factLapsed(f, s.known) && !factUsed(f, value, s);
}

function takeNote(now: Time, f: Fact, n: Note, s: State): State {
  switch (f.how.kind) {
    case "infer": {
      const src = n.value;
      const value2: Value = { ...src, items: [] };
      return keep(now, f, value2, "assumed", true, s);
    }
    case "ask": {
      const src = n.value;
      const value3: Value = { ...src, items: [] };
      return keepSaid(now, f, value3, n.quote, oldWillDo(f, n.value, s), s);
    }
    case "pick": {
      const list = f.how.list;
      const k = look(s.known, list);
      if (k === null) {
        const first = mapSome(
          s.known.find((k2) => k2.fact === f.name) ?? null,
          (k2) => Math.min(s.latest, k2.turn)
        ) ??
        s.latest;
        return quoted(s.talk, first, n.quote) ? supplant(f, n.value.text, s) : s;
      }
      const item = k.value.items.find((i) => i.text === n.value.text) ?? null;
      if (item === null)
        return refuse(
          `${n.value.text} is not how a choice for ${f.name} is written. If they mean one of the choices, note it as it is listed, and say nothing about this. If not, do not note it again, but tell them that there is no such choice, and which there are.`,
          s
        );
      return keepSaid(now, f, itemValue(item), n.quote, oldWillDo(f, itemValue(item), s), s);
    }
    default: return refuse(`You cannot note ${f.name}.`, s);
  }
}

/**
 * Takes one of the notes. If it's rejected, but the model has `asked` the user for the same fact in this
 * answer, the mistake isn't reported. The user is about to say it, and another model call would only ask them a
 * second time.
 */
function takeOne(now: Time, asked: readonly string[], f: Fact, n: Note, s: State): State {
  const next = takeNote(now, f, n, s);
  return asked.includes(f.name) ? { ...next, refused: s.refused } : next;
}

/**
 * Takes all notes in the order of the configuration, so it doesn't matter in which order the model wrote
 * them.
 */
function takeAll(a: Agent, now: Time, notes: readonly Note[], asked: readonly string[], s: State): State {
  return a.facts.reduce<State>(
    (s2, f): State => {
      const n = notes.find((n2) => n2.fact === f.name) ?? null;
      if (n !== null) return takeOne(now, asked, f, n, s2);
      return s2;
    },
    s
  );
}

/**
 * Stores a blank value for something that the user leaves out. If they say it after all, the new value
 * replaces the blank, and whatever was made without it is out of date.
 */
function skip(a: Agent, now: Time, f: Fact, s: State): State {
  const value2 = agentBlank(a, f);
  if (value2 === null) return s;
  if (!factReady(f, s.known)) return s;
  return {
    ...s,
    known: learn(
      s.known,
      {
        fact: f.name,
        value: value2,
        trust: "heard",
        inputs: factGather(f, s.known),
        since: now,
        firm: false,
        spent: false,
        turn: 0
      }
    )
  };
}

/**
 * Starts application code. This is the only place that does. The inputs have to meet every need by
 * themselves. Acts with `away` aren't started once the user has left.
 */
function launch(a: Agent, now: Time, f: Fact, known: readonly Known[], aside: boolean, s: State): State {
  const inputs = agreed(a, known, factGather(f, known));
  if (!factMetBy(f, inputs) || factAway(f) && s.gone !== null) return s;
  return {
    ...s,
    known: factActs(f)
      ? forget(s.known, inputs.filter((i) => agentIsConfirm(a, i.fact)).map((i) => i.fact))
      : s.known,
    runs: [
      ...s.runs,
      {
        id: s.nextId,
        fact: f.name,
        inputs,
        roots: rootsOf(a, known, agentDepth(a), inputs),
        since: now,
        told: false,
        late: false,
        aside,
        again: false,
        past: false
      }
    ],
    news: s.news && (!factActs(f) || a.always.includes(f.name)),
    vain: s.vain && !(factActs(f) && inputs.some((i) => agentIsConfirm(a, i.fact))),
    nextId: s.nextId + 1,
    out: [...s.out, { kind: "run", id: s.nextId, fact: f.name, inputs }]
  };
}

/** Says the `wait` line of this run. */
function tellWait(a: Agent, r: Run, s: State): State {
  const w = mapSome(agentFind(agentSpeaking(a, s.known), r.fact), (f): Work | null => factWork(f));
  if (w === null) return s;
  const s2 = utter(
    {
      id: 0,
      who: "agent",
      text: fill(agentSpoken(a, s.known), w.wait, r.inputs),
      plain: "",
      hearing: "heard",
      own: false,
      line: null,
      inputs: [],
      roots: [],
      core: "",
      receipt: false,
      seen: null
    },
    s
  );
  return { ...s2, runs: s2.runs.map((x): Run => x.id === r.id ? { ...x, told: true } : x) };
}

/** Whether nothing has been said since the user spoke. */
function silent(s: State): boolean {
  const t = s.talk.at(-1) ?? null;
  return t !== null && t.who === "person";
}

/**
 * Starts application code. For an act, the `wait` line is said right away if nothing else has been said
 * since the user spoke, because they have just told the agent to do it. An act with `away` is always announced,
 * so that nobody is taken out of the conversation without a word.
 */
function start(a: Agent, now: Time, f: Fact, s: State): State {
  const s2 = launch(a, now, f, s.known, false, s);
  const r = s2.runs.at(-1) ?? null;
  if (r !== null)
    return factActs(f) && (silent(s2) || factAway(f)) && r.fact === f.name ? tellWait(a, r, s2) : s2;
  return s2;
}

/** Whether the same what-if has been tried since the user last spoke, or is running right now. */
function tried(f: Fact, inputs: readonly Input[], s: State): boolean {
  return s.asides.some((x) => x.fact === f.name && same(x.inputs, inputs)) ||
      s.runs.some((r) => r.aside && !r.late && r.fact === f.name && same(r.inputs, inputs));
}

/** Skips what the user leaves out for `name`, so that a what-if about it can do without it too. */
function skipAll(a: Agent, now: Time, name: string, s: State): State {
  return plan(a, s, name).reduce<State>(
    (s2, t): State => {
      if (t.kind === "skip") {
        const fact = t.fact;
        return mapSome(agentFind(a, fact), (f): State => skip(a, now, f, s2)) ?? s2;
      }
      return s2;
    },
    s
  );
}

/**
 * Starts a lookup with other values. This doesn't change anything that is known, so the quotes can come from
 * anything the user has said. A secret lookup can't be tried out, because it would already give too much away if
 * the model knew whether it works.
 */
function suppose(a: Agent, now: Time, s: State, x: Suppose): State {
  const f = agentFind(a, x.fact);
  if (f === null) return refuse(`There is no ${x.fact}.`, s);
  const w = factWork(f);
  if (w === null) return refuse(`Only a lookup can be tried out, not ${f.name}.`, s);
  const s2 = skipAll(a, now, f.name, s);
  if (w.act || f.secret || !w.whatIf) return refuse(`${f.name} cannot be tried out.`, s2);
  if (workLimitOfTries(w) <= attempts(f, w, true, s2))
    return refuse(`${f.name} has been tried too often.`, s2);
  const supposed = takeAll(a, now, x.given, [], { ...s2, latest: 0, refused: [] });
  const other = supposed.known;
  if (supposed.refused.length > 0) return { ...s2, refused: [...s2.refused, ...supposed.refused] };
  if (tried(f, agreed(a, other, factGather(f, other)), s2)) return s2;
  return factReady(f, other)
    ? launch(a, now, f, other, true, s2)
    : refuse(`There is not enough to look up ${f.name} yet.`, s2);
}

export type Move =
  | { readonly kind: "start"; readonly fact: string }
  | { readonly kind: "tell"; readonly fact: string }
  /** Continue without this fact. */
  | { readonly kind: "skip"; readonly fact: string }
  /** Tell the user about a result. */
  | { readonly kind: "report"; readonly news: Turn }
  /** Remove this request, because it's done. */
  | { readonly kind: "close"; readonly want: string };

/** Whether the model isn't in the middle of an answer: no words are held back, and no more are coming. */
export function settled(s: State): boolean {
  return !watching(s) &&
      (s.thought === null || !thoughtHeld(s.thought) && (s.thought.noted || s.thought.muted));
}

/**
 * Whether the agent was cut off three times in a row although the user said nothing. Repeating it doesn't
 * help then, so the engine waits until the user says something.
 */
export function unheard(s: State): boolean {
  return 3 <= s.missed;
}

/**
 * Whether the engine can say something or start an act now. Once the user has left, it only has to wait
 * until the model is done and their reply to a question has been read.
 */
function free(a: Agent, s: State): boolean {
  return !s.person && settled(s) &&
      (s.gone !== null ? answered(a, s) === null : !asking(a, s) && !unheard(s));
}

/**
 * Whether this is the wrong moment to ask for a yes. That's the case if the user is waiting for an answer,
 * wants a moment, is about to leave, or has just been asked about something else. Users who hear two questions
 * at once tend to answer only one.
 */
function untimely(s: State): boolean {
  return s.due || s.thought !== null && s.thought.due || s.patient || s.leaving ||
      s.recheck.some((i) => current([i], s.known)) ||
      s.sought.some((x) => look(s.known, x) === null) ||
      s.runs.some((r) => r.aside && !r.late);
}

/**
 * Whether an act is running that will put out of date what this question is about. The question has to wait
 * for it. The engine doesn't wait for acts that have a longer `limit` than usual.
 */
function unsettled(a: Agent, fact: string, s: State): boolean {
  return s.runs.some(
    (r) => !r.late && !a.always.includes(r.fact) &&
        (mapSome(
          mapSome(agentFind(a, r.fact), (f): Work | null => factWork(f)),
          (w) => w.act && (w.limit ?? a.pace.limit) <= a.pace.limit &&
              workOutdates(w, a).some((x) => agentLeads(a, agentDepth(a), fact, x))
        ) ??
        false)
  );
}

/**
 * Whether the user has agreed to this act with their last words. A yes no longer counts once they say
 * something else.
 */
function agreedTo(a: Agent, fact: string, s: State): boolean {
  const f = agentFind(a, fact);
  return f !== null && factGather(f, s.known).some((i) => agentIsConfirm(a, i.fact));
}

/**
 * Whether this is in `always`, depends on a `watch` fact and needs nothing from the user. It then doesn't
 * have to wait until the rest of what the user said has been understood.
 */
export function urgent(a: Agent, fact: string): boolean {
  return agentAlerts(a).includes(fact) && agentTakes(a, fact).length === 0;
}

/**
 * Turns the next step into a move, if it can be done now. While the user's last words haven't been
 * understood, the engine doesn't ask for a yes, and it starts no acts except those that the user has just agreed
 * to and those that are `urgent`. Once the user has left, nothing is said to them, and no act with `away` is
 * started.
 */
function todoMove(a: Agent, s: State, t: Todo): Move | null {
  switch (t.kind) {
    case "start": {
      const fact = t.fact;
      if (agentIsAway(a, fact) && s.gone !== null) return null;
      if (!agentIsAct(a, fact) || urgent(a, fact) || free(a, s) && (!s.unread || agreedTo(a, fact, s)))
        return { kind: "start", fact };
      return null;
    }
    case "tell": {
      const fact = t.fact;
      if (s.gone === null && free(a, s) &&
          !(agentIsConfirm(a, fact) && (s.unread || untimely(s) || unsettled(a, fact, s))))
        return { kind: "tell", fact };
      return null;
    }
    case "skip": {
      const fact = t.fact;
      return { kind: "skip", fact };
    }
    default: return null;
  }
}

/**
 * Everything the engine should work on: first what's in `always`, then the request it's working on, then
 * whatever can already be done for the other requests.
 */
function agenda(a: Agent, s: State): readonly Todo[] {
  const plans = s.wants.map((w): readonly Todo[] => plan(a, s, w));
  return [
    ...a.always.flatMap((w): readonly Todo[] => plan(a, s, w)),
    ...(plans.find((way) => !way.some(todoIsStuck)) ?? null) ?? [],
    ...plans.flatMap((way): readonly Todo[] => way).filter(todoIsReady)
  ];
}

/**
 * The steps for everything in `always` that depends on a `watch` fact. They come before everything else,
 * even before results that the user hasn't been told yet.
 */
function pressing(a: Agent, s: State): readonly Todo[] {
  return agentAlerts(a).flatMap((w): readonly Todo[] => plan(a, s, w));
}

function nextMove(a: Agent, s: State): Move | null {
  const move = findSome(pressing(a, s), (t): Move | null => todoMove(a, s, t));
  if (move !== null) return move;
  const w = s.wants.find((w2) => mapSome(agentFind(a, w2), (f) => factHolds(f, s)) ?? true) ?? null;
  if (w !== null) return { kind: "close", want: w };
  const news: Turn | null = free(a, s) && s.gone === null ? s.receipts[0] ?? null : null;
  if (news !== null) return { kind: "report", news };
  return findSome(agenda(a, s), (t): Move | null => todoMove(a, s, t));
}

/** Says a line of the configuration. */
function tell(a: Agent, f: Fact, line: Line, s: State): State {
  if (!factReady(f, s.known)) return s;
  const inputs = factGather(f, s.known);
  const tongue = agentSpoken(a, s.known);
  const s2 = utter(
    {
      id: 0,
      who: "agent",
      text: fill(tongue, line, inputs),
      plain: "",
      hearing: "heard",
      own: false,
      line: f.name,
      inputs,
      roots: rootsOf(a, s.known, agentDepth(a), inputs),
      core: fill(tongue, gist(line), inputs),
      receipt: false,
      seen: null
    },
    s
  );
  return factConfirms(f) ? { ...s2, news: false, vain: false } : s2;
}

function perform(a: Agent, now: Time, m: Move, s: State): State {
  switch (m.kind) {
    case "start": {
      const fact = m.fact;
      return mapSome(agentFind(a, fact), (f): State => start(a, now, f, s)) ?? s;
    }
    case "skip": {
      const fact = m.fact;
      return mapSome(agentFind(a, fact), (f): State => skip(a, now, f, s)) ?? s;
    }
    case "tell": {
      const fact = m.fact;
      const f = agentFind(agentSpeaking(a, s.known), fact);
      if (f === null) return s;
      switch (f.how.kind) {
        case "say": {
          const line = f.how.line;
          return tell(a, f, line, s);
        }
        case "confirm": {
          const line = f.how.line;
          return tell(a, f, line, s);
        }
        default: return s;
      }
    }
    case "report": {
      const news = m.news;
      const src = utter(
        {
          ...news,
          id: 0,
          who: "agent",
          plain: "",
          hearing: "heard",
          own: false,
          line: null,
          inputs: [],
          roots: [],
          receipt: true,
          seen: null
        },
        s
      );
      return { ...src, receipts: s.receipts.slice(1) };
    }
    case "close": {
      const want = m.want;
      return { ...s, wants: s.wants.filter((w) => w !== want), news: true, due: true };
    }
  }
}

/** Does everything that can be done without a model. */
function drive(a: Agent, now: Time, n: number, s: State): State {
  while (true) {
    if (n === 0) return s;
    const fuel = n - 1;
    const m = nextMove(a, s);
    if (m !== null) {
      n = fuel;
      s = perform(a, now, m, s);
      continue;
    }
    return s;
  }
}

/**
 * The user asks again for something that is still in `wants`: they want it done first, tried again, or want
 * to be asked again. If it's running right now, they may want it once more, and the model is asked about that when
 * it's done. If it needs no yes, it isn't repeated, because there is only the model's word for it.
 */
function urge(a: Agent, f: Fact, s: State): State {
  if (factActs(f) && running(f, s)) {
    if (factNeeded(f).some((fact) => agentIsConfirm(a, fact)))
      return { ...s, runs: s.runs.map((r): Run => r.fact === f.name ? { ...r, again: true } : r) };
    return refuse(`${f.name} is being done already.`, s);
  }
  const left = refused(a, s, f.name);
  return retry(
    a,
    f.name,
    {
      ...s,
      wants: [f.name, ...s.wants.filter((x) => x !== f.name)],
      asked: s.asked.filter((q) => !left.includes(q.fact))
    }
  );
}

/**
 * Whether the last time this was done was with the values that are known now. Also true if it was never
 * done.
 */
function factRepeats(f: Fact, s: State): boolean {
  const d = s.deeds.toReversed().find((d2) => d2.fact === f.name) ?? null;
  if (d !== null) return undisturbed(d.inputs, s.known);
  return true;
}

/**
 * Whether this is known or done with values that haven't changed. If an act has used up a choice, that alone
 * isn't a change. Otherwise the user would be asked for a second yes when the model notes the request once more
 * after the act. If the user has named another choice, that is a change, even if it's too early to note it.
 */
function doneAsIs(w: string, s: State): boolean {
  const k = look(s.known, w);
  if (k === null) return false;
  return undisturbed(k.inputs, s.known) &&
      !s.hints.some((h) => k.inputs.some((i) => i.fact === h.fact && !valueReads(i.value, h.value.text)));
}

/**
 * The user may want it once more, or may only have asked about the one that has just been done. The next model call
 * sees that it's done, so it can tell.
 */
function doubt(w: string, s: State): State {
  return refuse(
    `${w} has been done by now. If they have asked for one more, or for a change that it can make, note want for it again. If they were only talking about this one, leave it.`,
    { ...s, repeats: [{ fact: w, since: s.nextId }, ...s.repeats.filter((r) => r.fact !== w)] }
  );
}

/**
 * The user asks for something. If the engine had given up on it, it's taken up again. If it's done, they
 * want it done once more. If the user has said nothing `new`, there is only the model's word for it, and a
 * request that the model was already told about (`shown`) is ignored. If it was done while the model was writing,
 * the model is asked again. The same goes for an act that the user has already said yes to with the same values: "Am
 * I all set?" is often noted as a request, and the user would be asked for another yes. If the model notes it once
 * more after that, it is `sure`.
 */
function want(a: Agent, shown: readonly string[], new_: boolean, sure: boolean, w: string, s: State): State {
  const f: Fact | null = a.can.includes(w) ? agentFind(a, w) : null;
  if (f === null) return refuse(`They cannot ask for ${w}.`, s);
  if (!new_ && (shown.includes(w) || s.leaving && doneAsIs(w, s))) return s;
  if (shown.includes(w) && s.wants.includes(w)) return urge(a, f, s);
  if (factHolds(f, s) && !factActs(f)) return s;
  if (!new_ && refused(a, s, w).length > 0) return s;
  if (doneAsIs(w, s) &&
      (shown.includes(w) || new_ && !sure && factNeeded(f).some((fact) => agentIsConfirm(a, fact))))
    return doubt(w, s);
  if (!new_ && doneAsIs(w, s))
    return refuse(
      `${w} is done already. Leave it, and do not offer to do it once more. Only if they have asked for another one as well, note want again, together with what is different about that one, with their words for it as the quote.`,
      s
    );
  if (factHolds(f, s) && !factNeeded(f).some((fact) => agentIsConfirm(a, fact)) && factRepeats(f, s))
    return refuse(`${w} is done already, with the same values.`, s);
  const s2: State = { ...s, known: forget(s.known, [w]), wants: [w, ...s.wants.filter((x) => x !== w)] };
  const left: readonly string[] = [...refused(a, s2, w), ...factNeeded(f)];
  return retry(
    a,
    w,
    {
      ...s2,
      asked: s2.asked.filter((q) => !left.includes(q.fact)),
      declined: s2.declined.filter((q) => !left.includes(q.fact))
    }
  );
}

/**
 * Whether this request is an act without a `confirm` line that is only the model's idea, because the user has
 * said nothing since their requests were noted. Nothing would ask the user for a yes before it's done, so they
 * have to ask for it themselves first.
 */
function idea(a: Agent, shown: readonly string[], w: string, s: State): boolean {
  return s.settled && !shown.includes(w) && !s.wants.includes(w) && !doneAsIs(w, s) &&
      (mapSome(
        agentFind(a, w),
        (f) => a.can.includes(w) && factActs(f) && !factNeeded(f).some((fact) => agentIsConfirm(a, fact))
      ) ??
      false);
}

/**
 * Takes one of the noted requests. If it's only the model's idea, it counts as an offer, but only if the
 * user hears what the model says with it.
 */
function wish(a: Agent, t: Thought, new_: boolean, w: string, s: State): State {
  if (!idea(a, t.wants, w, s)) {
    const sure = s.repeats.some((r) => r.fact === w && r.since <= t.id);
    return want(a, t.wants, new_ || sure, sure, w, s);
  }
  if (t.muted) return s;
  if (s.talk.some((x) => x.id === t.id)) return { ...s, offered: [w, ...s.offered.filter((x) => x !== w)] };
  return refuse(
    `They have not asked for ${w}, so it is not done. Offer it to them, and note want when they accept.`,
    s
  );
}

/**
 * Starts the act that the user has just agreed to, if there is one. This happens before the rest of the note
 * is taken, because the note can change values or hand the conversation over to a person.
 */
function honour(a: Agent, now: Time, s: State): State {
  return findSome(agenda(a, s), (t): State | null => {
    if (t.kind === "start") {
      const fact = t.fact;
      return agreedTo(a, fact, s) ? perform(a, now, { kind: "start", fact }, s) : null;
    }
    return null;
  }) ??
  s;
}

/**
 * The values that the model asks back about, as they were before its note. This only counts if the model has
 * said something to the user. Facts that the application supplies are left out, because the user can't confirm
 * them with a yes or no.
 */
function askedBack(a: Agent, before: readonly Known[], asked: readonly string[], s: State): readonly Input[] {
  if (!spoke(s)) return [];
  return filterMap(
    asked,
    (fact): Input | null => mapSome(agentFind(a, fact), (f) => factSupplied(f)) ?? true
      ? null
      : mapSome(look(before, fact), (k): Input => ({ fact, value: k.value, trust: k.trust }))
  );
}

/**
 * Remembers what the model asks back about, which delays the engine's own question. This works three times
 * in a row. As long as the user says nothing `new`, it counts as the same time.
 */
function hold(new_: boolean, back: readonly Input[], s: State): State {
  if (back.length === 0) return { ...s, rechecks: new_ ? 0 : s.rechecks };
  return !new_ && s.recheck.length > 0
    ? { ...s, recheck: back }
    : s.rechecks < 3 ? { ...s, recheck: back, rechecks: s.rechecks + 1 } : s;
}

/**
 * Remembers what the model has asked for that is still missing. This doesn't need a limit, because the
 * engine can't continue without it anyway.
 */
function seek(a: Agent, asked: readonly string[], s: State): State {
  return spoke(s)
    ? { ...s, sought: missing(a, s).filter((x) => asked.includes(x) || s.sought.includes(x)) }
    : s;
}

/** Whether this is picked from a list that isn't there yet. */
function early(a: Agent, s: State, fact: string): boolean {
  const f = agentFind(a, fact);
  if (f === null) return false;
  if (f.how.kind === "pick") {
    const list = f.how.list;
    return look(s.known, list) === null && !f.secret;
  }
  return false;
}

/** Whether the text that was noted for a choice names this item, in full or in part. */
function itemIsNamed(i: Item, text: string): boolean {
  return [i.text, ...i.also.map((r) => r.text)].some((name) => has(name, text) || has(text, name));
}

/**
 * Whether this note is about the second of two things that the user asked for at once, when only the first
 * is done. Older words can count for the second one, but it has to be on the list that they chose from.
 * Otherwise the model might repeat something that was about the first one, like "as soon as possible".
 */
function another(a: Agent, n: Note, s: State): boolean {
  const used = s.deeds.flatMap((d): readonly Input[] => d.inputs.filter((i) => i.fact === n.fact));
  const list = mapSome(
    mapSome(
      mapSome(agentFind(a, n.fact), factList),
      (l): Known | null => s.known.find((k) => k.fact === l) ?? null
    ),
    (k): readonly Item[] => k.value.items
  );
  const named = (list ?? []).filter((i) => itemIsNamed(i, n.value.text));
  return used.length > 0 && named.length > 0 &&
      !named.some((i) => used.some((u) => u.value.data === i.data)) &&
      quoted(s.talk, 0, n.quote);
}

/** The hints after this note. A hint is dropped once the choice is known. */
function hinted(a: Agent, notes: readonly Note[], s: State): readonly Note[] {
  const new_ = notes.filter(
    (n) => early(a, s, n.fact) && (quoted(s.talk, s.latest, n.quote) || another(a, n, s))
  );
  return [
    ...s.hints.filter((h) => look(s.known, h.fact) === null && !new_.some((n) => n.fact === h.fact)),
    ...new_
  ];
}

/**
 * Whether the user has just said yes to a question about this request, and the model already knew about the
 * request. If something about it didn't work out, noting it again means more than that yes.
 */
function consented(a: Agent, shown: readonly string[], s: State, w: string): boolean {
  return shown.includes(w) && s.agreed !== null && agentLeads(a, agentDepth(a), w, s.agreed) &&
      !plan(a, s, w).some((t) => todoIsFix(t));
}

/**
 * The user asks for something else while application code is running. New values are then taken to be for
 * the new request.
 */
function passOn(wants: readonly string[], s: State): State {
  return wants.length === 0
    ? s
    : { ...s, runs: s.runs.map((r): Run => wants.includes(r.fact) ? r : { ...r, past: true }) };
}

/**
 * The facts in a note that show which way the user wants to go, clearest first. If the model asks for
 * something that it wasn't told is missing, that must be because of what the user has just said, so it comes
 * first. What it was told is missing comes last, because the model asks for that in any case.
 */
function notesNamed(notes: Notes, t: Thought): readonly string[] {
  return [
    ...notes.asked.filter((x) => !t.shown.includes(x)),
    ...notes.facts.map((n) => n.fact),
    ...notes.asked.filter((x) => t.shown.includes(x))
  ];
}

/**
 * Whether the user has been asked this question with the values that are known now, even if they interrupted
 * it.
 */
function wasPut(a: Agent, s: State, fact: string): boolean {
  return s.asked.some((q) => q.fact === fact && current(lasting(a, q.roots), s.known)) ||
      s.talk.some((t) => t.line === fact && t.hearing === "cut" && current(lasting(a, t.roots), s.known));
}

/** Whether the current request only needs a yes that the user hasn't been asked for yet. */
function ahead(a: Agent, s: State): boolean {
  const way = focus(a, s);
  const next = mapSome(
    s.wants.find((w) => !plan(a, s, w).some(todoIsStuck)) ?? null,
    (w): Fact | null => agentFind(a, w)
  );
  return next !== null && factNeeded(next).some((fact) => agentIsConfirm(a, fact)) &&
      !way.some((t) => t.kind === "ask" || t.kind === "outside" || t.kind === "fix") &&
      way.some((t) => {
        switch (t.kind) {
          case "tell": {
            const fact = t.fact;
            return !wasPut(a, s, fact);
          }
          case "skip": return true;
          case "start": {
            const fact = t.fact;
            return !agentIsAct(a, fact);
          }
          case "busy": {
            const fact = t.fact;
            return !agentIsAct(a, fact) && !agentIsConfirm(a, fact);
          }
          default: return false;
        }
      });
}

/** Whether this request is waiting for the user, or for something that they may have to do. */
function waits(a: Agent, s: State, w: string): boolean {
  return plan(a, s, w).some((t) => {
    switch (t.kind) {
      case "ask":
      case "outside": return true;
      case "fix": {
        const { fact: fact3, reason } = t;
        return !stateKnows(s, fact3, reason, false);
      }
      case "tell": {
        const fact4 = t.fact;
        return agentIsConfirm(a, fact4);
      }
      case "busy": {
        const fact5 = t.fact;
        return agentIsConfirm(a, fact5);
      }
      default: return false;
    }
  });
}

/**
 * The model says that the user is leaving. This only counts if the user has said something `new`, or if the
 * model was `asked` about it. The quote has to be in what they said last, because models like to say goodbye first
 * and then take their own words for the user's. The model may also think that something is done when it isn't. So the
 * engine doesn't hang up while it's about to ask a question that the user has never heard. If they've already heard
 * it, or if anything else is missing, the model is asked once whether the user really wants to go.
 */
function part(a: Agent, notes: Notes, new_: boolean, asked: boolean, s: State): State {
  if (notes.bye === null) return s;
  const words = notes.bye;
  if (!(new_ || asked) || ahead(a, s)) return s;
  if (!asked && !quoted(s.talk, s.latest, words)) return refuse(notTheirs(words), s);
  return new_ && s.wants.some((w) => waits(a, s, w)) ? refuse(tooEarly, s) : { ...s, leaving: true };
}

/** What the model is told when it leaves something out and the user hasn't said so. */
function notLeftOut(fact: string): string {
  return `They have not said that they leave out ${fact}. Ask them for it, or quote the words in which they said so.`;
}

/** What the model is told when it leaves out something that can't be left out. */
function notWithout(fact: string): string {
  return `It does not go without ${fact}. If they do not want to give it, tell them so.`;
}

/** Whether the user can leave this out. */
function agentSpares(a: Agent, fact: string): boolean {
  return mapSome(agentFind(a, fact), factBlank) !== null;
}

function waiveOne(s: State, x: Omission): State {
  return {
    ...s,
    known: stated(s.known, x.fact) !== null ? retire(s.known, [x.fact]) : s.known,
    waived: s.waived.includes(x.fact) ? s.waived : [...s.waived, x.fact]
  };
}

/**
 * Stores what the user doesn't have or doesn't want to say. A value that they gave before no longer counts.
 * The quote has to be from what they said last. Otherwise the model could skip something that nobody has asked
 * the user for.
 */
function waive(a: Agent, without: readonly Omission[], s: State): State {
  return without.filter((x) => agentSpares(a, x.fact) && quoted(s.talk, s.latest, x.quote)).reduce<State>(
    waiveOne,
    s
  );
}

/**
 * Tells the model that something doesn't count as left out, but only while it's missing. Models note the
 * same omission again and again with the old quote. If they were called again for that, they would ask for
 * something that is already settled. There's also nothing to correct if the model has `asked` the user for it in
 * the same answer. Once the user has left, they can't be asked or told anything.
 */
function dispute(a: Agent, without: readonly Omission[], asked: readonly string[], s: State): State {
  const gaps: readonly string[] = s.gone !== null ? [] : missing(a, s);
  return {
    ...s,
    refused: [
      ...s.refused,
      ...without.filter((x) => gaps.includes(x.fact) && !asked.includes(x.fact)).map(
        (x) => agentSpares(a, x.fact) ? notLeftOut(x.fact) : notWithout(x.fact)
      )
    ]
  };
}

/**
 * The part of a note that still counts once the user has left. They can't be asked, waited for or handed
 * over to a person any more, and nobody needs the answer to a what-if.
 */
function notesLast(notes: Notes): Notes {
  return { ...notes, asked: [], suppose: [], wait: false, human: false, bye: null };
}

/**
 * Clears the mistakes and outdated hints once the user has left. They won't say anything again, so the
 * engine continues with what it has.
 */
function contented(a: Agent, s: State): State {
  return { ...s, refused: [], hints: s.hints.filter((h) => early(a, s, h.fact)) };
}

/** If the model has said anything, the user counts as told about the failures that the model was shown. */
function admit(t: Thought, s: State): State {
  return {
    ...s,
    admitted: [
      ...s.admitted,
      ...(t.muted || !s.talk.some((x) => x.id === t.id)
        ? []
        : t.failed.map((run): Admission => ({ run, turn: t.id }))) satisfies readonly Admission[]
    ]
  };
}

function takeNotes(a: Agent, now: Time, t: Thought, notes: Notes, s: State): State {
  const notes2: Notes = s.gone !== null ? notesLast(notes) : notes;
  const { unread: new_, known: before } = s;
  const asked: readonly string[] = t.muted ? [] : notes2.asked;
  const named = notesNamed(notes2, t);
  const s2: State = {
    ...s,
    leaning: [...named, ...s.leaning.filter((x) => !named.includes(x))],
    unread: false,
    offered: s.settled ? s.offered : [],
    refused: [...s.refused, ...notes2.faults],
    hints: hinted(a, notes2.facts, s),
    lacked: arrived(a, s)
  };
  const agreed = notes2.want.filter((w) => consented(a, t.wants, s2, w));
  const s3: State = s2.agreed === null ? s2 : honour(a, now, s2);
  const s4 = takeAll(a, now, notes2.facts, asked, waive(a, notes2.without, s3));
  const more = notes2.want.some((w) => !t.wants.includes(w));
  const s5 = notes2.want.filter(
    (w) => !(agreed.includes(w) || more && t.wants.includes(w))
  ).toReversed().reduce<State>((s6, w): State => wish(a, t, new_, w, s6), s4);
  const s6 = passOn(notes2.want, s5);
  const s7 = notes2.suppose.reduce<State>((s8, x): State => suppose(a, now, s8, x), s6);
  const s8 = hold(new_, askedBack(a, before, asked, s7), s7);
  const s9 = dispute(a, notes2.without, asked, seek(a, asked, s8));
  const s10: State = {
    ...s9,
    wants: s9.wants.filter((w) => !(notes2.drop.includes(w) && !notes2.want.includes(w))),
    settled: s9.settled || s9.refused.length === 0,
    patient: s9.patient || notes2.wait,
    hints: hinted(a, notes2.facts, s9)
  };
  const s11 = part(a, notes2, new_, t.parting, s10);
  if (notes2.human && a.human) return handOff("they need a person", s11);
  if (s11.refused.length > 0 && s11.extra < 2)
    return { ...s11, news: true, due: s11.due || !theirTurn(a, admit(t, s11)), extra: s11.extra + 1 };
  return s11.gone !== null ? contented(a, s11) : s11;
}

/**
 * The words of the model are complete, and what the user said has been dealt with. The user now counts as
 * told about the what-ifs that the model was shown, except for those that another turn is telling them right
 * now. If the model's words were cut off or dropped, nothing counts as told.
 */
function endThought(t: Thought, s: State): State {
  const spoke = s.talk.some((x) => x.id === t.id);
  const src = admit(t, s);
  return {
    ...src,
    asides: s.asides.map(
      (x): Aside => !t.muted && t.asides.includes(x.text) && !asideTelling(x, s) ? { ...x, turn: t.id } : x
    ),
    thought: null,
    news: s.news || t.muted && t.due,
    unread: false,
    due: s.due || t.muted && t.due,
    lost: 0,
    repeats: s.repeats.filter((r) => t.id < r.since),
    out: spoke ? [...s.out, { kind: "close", id: t.id }] : s.out
  };
}

/**
 * The model call is over. The model gets another turn if something is missing that it didn't ask for, either
 * because it couldn't know about it or because it answered without a note. It also gets one if the user has a
 * new request that can't be done, because it couldn't know that either. Once the user has left, only a missing
 * note counts.
 */
function wrapUp(a: Agent, t: Thought, s: State): State {
  const forgetful = s.unread && !t.noted;
  const s2 = endThought(t, s);
  const gaps = missing(a, s2);
  const hanging = gaps.length > 0 && !s2.patient && !s2.leaving && !t.muted &&
      !gaps.some((x) => t.asked.includes(x)) &&
      (forgetful || !gaps.some((x) => t.shown.includes(x)));
  const vain = s2.wants.some((w) => !t.wants.includes(w) && plan(a, s2, w).some(todoIsStuck));
  const s3: State = s2.gone !== null
    ? t.noted
      ? s2
      : hanging && forgetful && s2.extra < 2
        ? { ...s2, news: true, unread: true, extra: s2.extra + 1 }
        : contented(a, s2)
    : (hanging || vain) && !s2.news && s2.extra < 2 ? { ...s2, news: true, extra: s2.extra + 1 } : s2;
  return { ...s3, urged: s3.urged || s3.news && s3.unanswered && !t.muted };
}

/**
 * These turns weren't heard, so the user doesn't know what was in them. A model call that is already running
 * was shown them as if they were being said. If it doesn't mention the results in them, that doesn't mean that
 * the user knows.
 */
function untold(turns: readonly number[], s: State): State {
  const lost = s.asides.filter((x) => turns.some((id) => x.turn === id));
  return {
    ...s,
    admitted: s.admitted.filter((x) => !turns.includes(x.turn)),
    asides: s.asides.map((x): Aside => turns.some((id) => x.turn === id) ? { ...x, turn: null } : x),
    thought: mapSome(
      s.thought,
      (r): Thought => ({ ...r, asides: r.asides.filter((text) => !lost.some((x) => x.text === text)) })
    )
  };
}

/**
 * Takes back everything that is waiting to be said, and drops the rest of a model answer that is part of it.
 * The engine says it again later if it's still needed. It's recorded as not heard right away, without waiting
 * for the output to report it, because the model would otherwise think that the user has heard it.
 */
function withdraw(s: State): State {
  const left = s.talk.filter((t) => t.hearing === "saying");
  return untold(
    left.map((t) => t.id),
    {
      ...s,
      talk: s.talk.filter((t) => t.hearing !== "saying"),
      receipts: [...s.receipts, ...left.filter((t) => t.receipt)],
      thought: mapSome(
        s.thought,
        (r): Thought => ({ ...r, muted: r.muted || left.some((t) => turnIsOf(t, r.id)) })
      ),
      out: [...s.out, { kind: "hush" }]
    }
  );
}

/** Whether something in `always` that depends on this fact can start or be said now. */
function calls(a: Agent, s: State, fact: string): boolean {
  return a.always.some(
    (w) => agentLeads(a, agentDepth(a), w, fact) &&
        plan(a, s, w).some((t) => t.kind === "start" || t.kind === "tell")
  );
}

/**
 * Takes back the answer and everything that is still waiting to be said, because it was made without knowing
 * what the check has found. An open question would be in the way, so it's closed and asked again later.
 */
function alert(s: State): State {
  const s2 = dropThought(s);
  const s3: State = audible(s2) && !s2.person ? withdraw(s2) : s2;
  return { ...s3, question: null, news: true, due: true };
}

/**
 * Whether something in `always` that a `watch` fact calls for could happen now if there were no answer on its
 * way. That's the case if the check found it while the user was still talking.
 */
function summoned(a: Agent, s: State): boolean {
  const after = alert(s);
  return !s.person && s.gone === null &&
      a.facts.some((f) => factWatched(f) &&
          (mapSome(look(s.known, f.name), (k) => k.value.data !== "false") ?? false) &&
          a.always.some((w) => agentLeads(a, agentDepth(a), w, f.name) &&
              plan(a, after, w).some((t) => {
                switch (t.kind) {
                  case "start":
                  case "tell": return todoMove(a, after, t) !== null;
                  default: return false;
                }
              })));
}

/**
 * Continues with a model call once nothing holds it back any more: first with how the reply was read, then
 * with its words, then with its note. After a yes the engine goes ahead and the words aren't said, because "All
 * done!" would come too early. If a `watch` fact calls for something else first, and nothing of the answer has been said
 * yet, the answer is dropped.
 */
function proceed(a: Agent, now: Time, s: State): State {
  if (s.thought === null) return s;
  const t = s.thought;
  if (!watching(s) && !s.talk.some((x) => turnIsOf(x, t.id)) && summoned(a, s)) return alert(s);
  if (thoughtHeld(t) || watching(s)) return s;
  const s2 = mapSome(t.question, (q): State => judge(a, now, q, t.reading ?? "other", s)) ?? s;
  const next: Thought = { ...t, question: null, words: "", muted: t.muted || t.reading === "yes" };
  const s3: State = { ...s2, thought: next };
  const s4: State = next.muted ? s3 : voice(next.id, t.words, s3);
  const s5 = mapSome(t.notes, (notes): State => takeNotes(a, now, next, notes, s4)) ?? s4;
  const s6: State = { ...s5, thought: mapSome(s5.thought, (t2): Thought => ({ ...t2, notes: null })) };
  return next.finished && s6.thought !== null ? wrapUp(a, next, s6) : s6;
}

function onSpoke(call: number, text: string, s: State): State {
  if (s.thought === null) return s;
  const t = s.thought;
  if (t.id !== call || t.noted || t.muted) return s;
  return thoughtHeld(t) || watching(s)
    ? { ...s, thought: { ...t, words: `${t.words}${text}` } }
    : voice(t.id, text, s);
}

function onRead(a: Agent, now: Time, call: number, reading: Reading, s: State): State {
  if (s.thought === null) return s;
  const t = s.thought;
  return t.id !== call || t.question === null || t.reading !== null
    ? s
    : proceed(a, now, { ...s, thought: { ...t, reading } });
}

function onNoted(a: Agent, now: Time, call: number, notes: Notes, s: State): State {
  if (s.thought === null) return s;
  const t = s.thought;
  return t.id !== call || t.noted
    ? s
    : proceed(a, now, { ...s, thought: { ...t, asked: notes.asked, noted: true, notes } });
}

function onThought(a: Agent, now: Time, call: number, s: State): State {
  if (s.thought === null) return s;
  const t = s.thought;
  return t.id !== call ? s : proceed(a, now, { ...s, thought: { ...t, finished: true } });
}

/**
 * Whether the user has said something that no model call has noted yet, that was noted with a mistake, or
 * that couldn't be noted until now. Words that the model has declined to answer don't count, because it wouldn't
 * help to show them again.
 */
function untaken(a: Agent, s: State): boolean {
  return s.unread &&
      s.talk.some(
        (t) => t.who === "person" && s.latest <= t.id && !(t.plain === "") && !s.hidden.includes(t.id)
      ) ||
      s.refused.some((why) => why !== tooEarly) ||
      s.hints.some((h) => look(s.known, h.fact) === null && !early(a, s, h.fact));
}

/** The failed runs that the model is told about now and that the user doesn't know about yet. */
function untoldFailures(a: Agent, s: State): readonly number[] {
  return s.failures.filter(
    (x) => !stateKnows(s, x.fact, x.reason, false) &&
        s.wants.some(
          (w) => plan(a, s, w).some((t) => same(t, { kind: "fix", fact: x.fact, reason: x.reason }))
        )
  ).map((x) => x.id);
}

/**
 * Calls the model. If the user's words may be the reply to a question, a separate call reads that. Requests
 * that the user has said no to aren't shown as something they want, so that the model can note them if the user
 * wants them after all. If the application has supplied something that was missing, that may be what the user
 * asked for a moment for, or was asked back about. So this call has to say again whether that is still open.
 */
function think(a: Agent, now: Time, guess: string | null, draft: string, s: State): State {
  const question = answered(a, s);
  const shown = shelve(a, s);
  const mending = mends(a, shown);
  const come = arrived(a, s);
  return {
    ...s,
    thought: {
      id: s.nextId,
      since: now,
      guess,
      draft,
      question,
      reading: null,
      words: "",
      muted: mending,
      mending,
      shown: missing(a, shown),
      asked: [],
      wants: shown.wants,
      asides: s.asides.filter((x) => !asideTold(x, s)).map((x) => x.text),
      failed: untoldFailures(a, shown),
      due: s.due,
      parting: s.refused.includes(tooEarly),
      vital: untaken(a, s),
      noted: false,
      notes: null,
      finished: false
    },
    news: false,
    due: false,
    refused: [],
    extra: come.length === 0 ? s.extra : 0,
    calls: come.length === 0 ? s.calls + 1 : 1,
    patient: s.patient && come.length === 0,
    recheck: s.recheck.filter(
      (i) => !s.wants.some(
        (w) => agentLeads(a, agentDepth(a), w, i.fact) &&
            come.some((a2) => agentLeads(a, agentDepth(a), w, a2))
      )
    ),
    lacked: [],
    lull: false,
    nextId: s.nextId + 1,
    out: [
      ...s.out,
      {
        kind: "think",
        id: s.nextId,
        prompt: brief(a, shown),
        exchange: mapSome(question, (q): Exchange => questionExchange(q, a, s))
      }
    ]
  };
}

/** Whether the agent has said nothing after this turn. */
function isLast(turn: number, s: State): boolean {
  const x = s.talk.filter((x2) => x2.who === "agent").at(-1) ?? null;
  return x !== null && x.id === turn;
}

/**
 * Adds the user's words to the conversation. If they hadn't seen the question when they started, or have
 * heard something else since, their words aren't an answer to it.
 */
function hear(text: string, plain: string, seen: number | null, s: State): State {
  return {
    ...s,
    talk: [
      ...s.talk,
      {
        id: s.nextId,
        who: "person",
        text,
        plain,
        hearing: "heard",
        own: false,
        line: null,
        inputs: [],
        roots: [],
        core: "",
        receipt: false,
        seen
      }
    ],
    question: mapSome(
      s.question,
      (q): Question | null => q.turn <= (seen ?? q.turn) && isLast(q.turn, s) ? q : null
    ),
    unread: true,
    settled: false,
    latest: s.unread ? s.latest : s.nextId,
    hints: [],
    nextId: s.nextId + 1
  };
}

/** Resets the counts when the user says something. A yes that hasn't been used by then no longer counts. */
function fresh(a: Agent, now: Time, s: State): State {
  return {
    ...s,
    known: s.known.filter((k) => !agentIsConfirm(a, k.fact)),
    asides: s.asides.filter((x) => !asideTold(x, s)),
    refused: [],
    extra: 0,
    calls: 0,
    person: false,
    owed: now + a.pace.first,
    unanswered: true,
    urged: false,
    agreed: null,
    vain: false,
    fillers: 0,
    missed: 0,
    quiet: null,
    patient: false,
    recheck: [],
    sought: [],
    begged: [...s.begged, ...s.sought],
    repeats: [],
    lacked: [],
    nudged: 0,
    lull: false,
    leaving: false
  };
}

/**
 * What the agent said last, as context for the check for `watch` facts. The words of a `confirm` question
 * are left out. They only repeat what the user has already said, and a yes to "The furnace smelled of gas last
 * week. Shall I book it?" must not be taken for an alarm.
 */
function backdrop(a: Agent, s: State): string {
  const t = s.talk.filter((t2) => t2.who === "agent").at(-1) ?? null;
  if (t === null) return "";
  return t.line !== null && agentIsConfirm(a, t.line)
    ? "(reads back what it is about to do, and asks whether that is right)"
    : t.text;
}

/**
 * Starts a check for `watch` facts, on everything in `heard` that the user has said and that hasn't been
 * understood yet.
 */
function lookOut(a: Agent, now: Time, guess: string | null, heard: State, s: State): State {
  if (!a.facts.some(factWatched)) return s;
  return {
    ...s,
    lookouts: [...s.lookouts, { id: s.nextId, since: now, guess, late: false, found: null }],
    nextId: s.nextId + 1,
    out: [
      ...s.out,
      {
        kind: "watch",
        id: s.nextId,
        exchange: {
          question: backdrop(a, heard),
          reply: heard.talk.filter(
            (t) => t.who === "person" && heard.latest <= t.id && !(t.plain === "")
          ).map((t) => t.text).join(" "),
          without: []
        }
      }
    ]
  };
}

/** Sets every `watch` fact that isn't known yet to `false`. */
function calm(a: Agent, now: Time, s: State): State {
  return a.facts.reduce<State>(
    (s2, f): State => !factWatched(f) || look(s2.known, f.name) !== null
      ? s2
      : {
        ...s2,
        known: learn(
          s2.known,
          {
            fact: f.name,
            value: valueUnseen,
            trust: "assumed",
            inputs: [],
            since: now,
            firm: false,
            spent: false,
            turn: 0
          }
        )
      },
    s
  );
}

/** Cancels the checks that were started on a guess, because the user didn't say that after all. */
function dropGuesses(s: State): State {
  return {
    ...s,
    lookouts: s.lookouts.filter((w) => w.guess === null),
    out: [
      ...s.out,
      ...s.lookouts.filter((w) => w.guess !== null).map((w): Effect => ({ kind: "forget", id: w.id }))
    ]
  };
}

/** Stores one of the `watch` facts that a check has found. */
function sign(a: Agent, now: Time, s: State, n: Note): State {
  const f = agentFind(a, n.fact);
  if (f === null) return s;
  if (!factWatched(f) || (mapSome(look(s.known, f.name), (k) => k.value.data === n.value.data) ?? false))
    return s;
  const src = n.value;
  const value2: Value = { ...src, items: [] };
  return {
    ...s,
    known: learn(
      s.known,
      {
        fact: f.name,
        value: value2,
        trust: "assumed",
        inputs: [],
        since: now,
        firm: false,
        spent: false,
        turn: 0
      }
    )
  };
}

/**
 * A `watch` fact no longer applies. An answer that was made before this was known would only confuse the
 * user, so the model makes a new one. If the user is already hearing the old one, the new one comes after it.
 */
function allClear(s: State): State {
  const r = s.thought;
  const heard = r !== null && s.talk.some((t) => turnIsOf(t, r.id));
  const src: State = heard ? s : dropThought(s);
  return { ...src, news: true, due: true };
}

/**
 * Stores the result of a check as soon as it's certain that the user has said those words. If something in
 * `always` can now be done, it comes before any answer. Once the user has left, there is no answer that could be
 * in its way.
 */
function heed(a: Agent, now: Time, s: State): State {
  const w = s.lookouts.find((w2) => w2.guess === null && w2.found !== null) ?? null;
  if (w === null) return s;
  const notes = w.found ?? [];
  const before = s.known;
  const s2 = notes.reduce<State>((s3, n): State => sign(a, now, s3, n), s);
  const s3: State = { ...s2, lookouts: s2.lookouts.filter((x) => x.id !== w.id) };
  const new_ = notes.filter(
    (n) => mapSome(look(before, n.fact), (k) => k.value.data) !==
        mapSome(look(s3.known, n.fact), (k) => k.value.data)
  );
  if (s3.gone !== null) return s3;
  if (new_.some((n) => n.value.data !== "false" && calls(a, s3, n.fact))) return alert(s3);
  return new_.some((n) => n.value.data === "false") ? allClear(s3) : s3;
}

function onSensed(a: Agent, now: Time, id: number, found: readonly Note[], s: State): State {
  return proceed(
    a,
    now,
    heed(
      a,
      now,
      {
        ...s,
        lookouts: s.lookouts.map((w): Lookout => w.id === id && w.found === null ? { ...w, found } : w)
      }
    )
  );
}

/**
 * The agent was cut off in turn `t`, but the user didn't want to say anything, so the model continues from
 * there. If these were the model's own words, the engine doesn't ask for a yes before that, and takes back what
 * is still waiting to be said after them. The user may not have heard what the model asked for, so it has to ask
 * again.
 */
function resume(a: Agent, now: Time, t: Turn | null, s: State): State {
  const own = t !== null && t.own;
  const s2: State = own ? { ...s, sought: [] } : s;
  if (t !== null && (s2.news || s2.extra < 2)) {
    const s3: State = own && audible(s2) ? withdraw(s2) : s2;
    return {
      ...s3,
      news: true,
      due: s3.due || own,
      extra: s3.news ? s3.extra : s3.extra + 1,
      owed: now + a.pace.first
    };
  }
  return s2.news ? { ...s2, owed: now + a.pace.first } : s2;
}

/** What sounded like the user was only noise. */
function onNoise(a: Agent, now: Time, s: State): State {
  const guessed = s.thought !== null && s.thought.guess !== null;
  const s2 = dropGuesses(guessed ? dropThought(s) : s);
  const last = mapSome(
    s2.talk.at(-1) ?? null,
    (t2): Turn | null => t2.who === "agent" && t2.hearing === "cut" ? t2 : null
  );
  return resume(a, now, last, { ...s2, person: false });
}

/**
 * Whether the answer that was prepared for a guess can be used for what the user said in the end. If the
 * words may be the reply to a question, they have to be exactly the same, including the punctuation.
 */
function thoughtFits(t: Thought, text: string, plain: string, question: Question | null): boolean {
  return t.guess === plain && mapSome(t.question, (q) => q.turn) === mapSome(question, (q) => q.turn) &&
      (t.question === null || t.draft === text);
}

/**
 * The user has finished. If they said what was guessed, the prepared answer is used. Otherwise it's thrown
 * away.
 */
function onSaid(a: Agent, now: Time, text: string, plain: string, seen: number | null, s: State): State {
  if (plain === "") return onNoise(a, now, s);
  const next = hear(text, plain, seen, fresh(a, now, s));
  const next2: State = next.lookouts.some((w) => w.guess === plain)
    ? { ...next, lookouts: next.lookouts.map((w): Lookout => w.guess === plain ? { ...w, guess: null } : w) }
    : lookOut(a, now, null, next, dropGuesses(next));
  let next3: State;
  if (s.thought !== null) {
    const t = s.thought;
    if (thoughtFits(t, text, plain, answered(a, next2)) && !s.news) {
      next3 = { ...next2, thought: { ...t, guess: null } };
    } else {
      const src = abandon(next2);
      next3 = { ...src, news: true };
    }
  } else {
    next3 = { ...next2, news: true };
  }
  return proceed(a, now, heed(a, now, next3));
}

/**
 * Prepares an answer before it's certain that the user has finished. Its words and its note are held back
 * until then.
 */
function onMaybe(a: Agent, now: Time, text: string, plain: string, s: State): State {
  const s2: State = { ...s, person: true };
  const heard = hear(text, plain, null, s2);
  if (plain === "" || s2.thought !== null && thoughtFits(s2.thought, text, plain, answered(a, heard)))
    return s2;
  const s3 = dropGuesses(dropThought(s2));
  const s4 = lookOut(a, now, plain, hear(text, plain, null, s3), s3);
  const next = think(a, now, plain, text, hear(text, plain, null, s4));
  return {
    ...next,
    talk: s4.talk,
    question: s4.question,
    unread: s4.unread,
    latest: s4.latest,
    hints: s4.hints
  };
}

/**
 * The user has pressed a button, so no model has to read the reply. But if they've also written something that
 * hasn't been read yet, such as "make it three o'clock", a yes to the old question could be wrong. Then the words
 * decide: they're read first, and if they weren't a yes, the question is asked again.
 */
function onPressed(a: Agent, now: Time, yes: boolean, turn: number, s: State): State {
  const q = mapSome(s.question, (q2): Question | null => q2.turn === turn ? q2 : null);
  if (q === null) return s;
  const written = s.unread && questionReplied(q, s);
  const s2 = abandon(hear(yes ? "[yes]" : "[no]", "", null, fresh(a, now, s)));
  if (yes && written) return { ...s2, news: true };
  if (yes) {
    const src = grant(a, now, "verified", q, s2);
    return { ...src, news: s2.due, unread: false };
  }
  const src = shelve(a, decline(q, s2));
  return { ...src, news: true };
}

/**
 * The user has heard a question. If they've already answered while the agent was still talking, that answer
 * is read now.
 */
function ask(t: Turn, f: Fact, s: State): State {
  const q: Question = { turn: t.id, text: t.text, fact: f.name, inputs: t.inputs, roots: t.roots };
  const s2: State = { ...s, asked: [...s.asked, q] };
  if (!isLast(t.id, s2)) return s2;
  if (questionReplied(q, s2)) {
    const src = abandon(s2);
    return { ...src, question: q, news: true, unread: true };
  }
  return { ...s2, question: q };
}

/**
 * The user has heard all of a line or, if `all` isn't set, the part up to its last value. The text of `t` is
 * what they heard.
 */
function reached(a: Agent, now: Time, t: Turn, all: boolean, s: State): State {
  const f = mapSome(t.line, (name): Fact | null => agentFind(a, name));
  if (f === null) return s;
  switch (f.how.kind) {
    case "confirm": return ask(t, f, s);
    case "say": {
      if (all && current(t.inputs, s.known))
        return {
          ...s,
          known: learn(
            s.known,
            {
              fact: f.name,
              value: { data: "true", text: "told", number: null, items: [], note: "", also: [] },
              trust: "verified",
              inputs: t.inputs,
              since: now,
              firm: false,
              spent: false,
              turn: 0
            }
          )
        };
      return s;
    }
    default: return s;
  }
}

/** The user has heard this turn. Turns never overlap, so everything before it has been played as well. */
function onHeard(a: Agent, now: Time, id: number, s: State): State {
  const t = s.talk.find((t2) => t2.id === id && t2.hearing === "saying") ?? null;
  if (t === null) return s;
  const before = takeWhile(s.talk, (x) => x.id !== id);
  return reached(
    a,
    now,
    t,
    true,
    {
      ...s,
      talk: s.talk.map(
        (x): Turn => x.hearing === "saying" && (x.id === id || before.some((y) => y.id === x.id))
          ? { ...x, hearing: "heard" }
          : x
      ),
      missed: 0
    }
  );
}

/** If the user has heard none of the model's words, they haven't been asked anything either. */
function unasked(t: Turn, text: string, s: State): State {
  return t.own && text === "" ? { ...s, recheck: [], sought: [] } : s;
}

/**
 * The agent was cut off, by the user or by something else. If the user said nothing, this is counted,
 * because the agent might otherwise repeat the same thing forever. The rest of a reply that was cut off isn't
 * said, because there would be a gap in it.
 */
function onCut(a: Agent, now: Time, id: number, text: string, s: State): State {
  const t = s.talk.find((t2) => t2.id === id && t2.hearing === "saying") ?? null;
  if (t === null) return s;
  const through = has(text, t.core);
  const theirs = takeWhile(s.talk.toReversed(), (x) => x.id !== id).some((x) => x.who === "person");
  const s2: State = {
    ...s,
    talk: text === ""
      ? s.talk.filter((x) => !(x.id === id && x.hearing === "saying"))
      : s.talk.map((x): Turn => x.id === id && x.hearing === "saying" ? { ...x, text, hearing: "cut" } : x),
    receipts: t.receipt && !through ? [...s.receipts, t] : s.receipts,
    unanswered: s.unanswered || text === ""
  };
  const s3 = untold([id], through ? reached(a, now, { ...t, text }, false, s2) : s2);
  const s4 = unasked(t, text, s3);
  if (s4.person) return t.own && text === "" ? { ...s4, news: true, due: true } : s4;
  const broke = s4.thought !== null && turnIsOf(t, s4.thought.id);
  const s5: State = {
    ...s4,
    thought: mapSome(s4.thought, (r2): Thought => broke ? { ...r2, muted: true } : r2),
    missed: s4.missed + 1
  };
  if (theirs) return s5;
  if (s5.unread && !broke) {
    if (t.own) {
      const src = dropThought(s5);
      return { ...src, news: true, due: true };
    }
    return s5;
  }
  return resume(a, now, t, s5);
}

/**
 * An act is done. It stays done until the user gives or chooses other values for it. If a lookup or the
 * application now says something else, it isn't done again, because the act itself may have caused that. The
 * request stays open only if the user gave other values that weren't for something else. If they seem to have asked
 * for it once more while it was running, the model is asked whether they did. The list that they chose from is out of
 * date, and so is their choice, unless they've chosen something else by now.
 */
function finish(a: Agent, now: Time, f: Fact, w: Work, r: Run, value: Value, s: State): State {
  const theirs = lasting(a, r.roots).filter(
    (i) => !(mapSome(agentFind(a, i.fact), (g) => factGuessed(g)) ?? false)
  );
  const same_ = undisturbed(theirs, s.known);
  const over = same_ || r.past && !r.again;
  const known: readonly Known[] = same_
    ? learn(
      s.known,
      {
        fact: f.name,
        value,
        trust: "verified",
        inputs: theirs,
        since: now,
        firm: true,
        spent: false,
        turn: 0
      }
    )
    : s.known;
  const done = mapSome(
    mapSome(agentFind(agentSpeaking(a, s.known), f.name), (g): Work | null => factWork(g)),
    (w2): Line => w2.done
  ) ??
  w.done;
  const tongue = agentSpoken(a, s.known);
  const old = workOutdates(w, a);
  const chosen = a.facts.filter(
    (g) => old.some((fact) => factPicksFrom(g, fact)) &&
        r.inputs.some(
          (i) => i.fact === g.name && s.known.some((k) => k.fact === g.name && k.value.data === i.value.data)
        )
  ).map((g) => g.name);
  const all: readonly Input[] = [...r.inputs, { fact: f.name, value, trust: "verified" }];
  const stale = old.filter((x) => !(mapSome(agentFind(a, x), (g) => factSupplied(g)) ?? false));
  const s2: State = {
    ...s,
    known: retire(known, [...stale, ...chosen]),
    wants: over ? s.wants.filter((w2) => w2 !== f.name) : s.wants,
    runs: s.runs.filter((x) => x.aside || agentIsAct(a, x.fact) || !old.includes(x.fact)),
    deeds: [...s.deeds, { fact: f.name, inputs: r.inputs, value, since: now }],
    receipts: done.length === 0
      ? s.receipts
      : [
        ...s.receipts,
        {
          id: 0,
          who: "agent",
          text: fill(tongue, done, all),
          plain: "",
          hearing: "heard",
          own: false,
          line: null,
          inputs: [],
          roots: [],
          core: fill(tongue, gist(done), all),
          receipt: true,
          seen: null
        }
      ]
  };
  if (same_ && r.again) {
    const src = doubt(f.name, s2);
    return { ...src, news: true, due: true };
  }
  return s2;
}

/** The result of a what-if, as the model is told. */
function asideLine(a: Agent, tongue: string | null, r: Run, result: string): string {
  return `${r.fact} with ${r.inputs.filter(
    (i) => !agentIsSecret(a, i.fact) && !agentIsConfirm(a, i.fact)
  ).map((i) => valueTextIn(i.value, tongue)).join(", ")}: ${result}`;
}

/**
 * Whether this is a lookup for something the user said, and isn't only there for an act in `always` that
 * runs in the background.
 */
function runAbout(r: Run, a: Agent): boolean {
  return !agentIsAct(a, r.fact) && !agentQuiet(a, r.fact) && r.inputs.some((i) => i.trust === "heard");
}

/** Whether the act has a `done` line in the language of the conversation. */
function factCloses(f: Fact, a: Agent, s: State): boolean {
  const w = mapSome(agentFind(agentSpeaking(a, s.known), f.name), (g): Work | null => factWork(g));
  return w !== null && w.done.length > 0;
}

/**
 * Whether the conversation was waiting for this, or the user should be told about it. The model isn't called
 * for work that runs in the background.
 */
function matters(a: Agent, s: State, r: Run): boolean {
  return r.aside || awaited(a, s, r.fact) || runAbout(r, a) ||
      agentIsAct(a, r.fact) && !a.always.includes(r.fact);
}

/**
 * Whether the user is waiting for this result. If it was already looked up since they last spoke, it's only
 * looked up again because something has changed in the application, and the user doesn't know about that.
 */
function expected(a: Agent, s: State, r: Run): boolean {
  return r.aside || agentIsAct(a, r.fact) && !a.always.includes(r.fact) ||
      awaited(a, s, r.fact) && !s.known.some((k) => k.fact === r.fact && s.latest < k.turn) &&
      !s.failures.some((x) => x.fact === r.fact && s.latest < x.id);
}

function runFailed(r: Run, reason: string, broke: boolean): Failure {
  return {
    id: r.id,
    fact: r.fact,
    inputs: r.inputs,
    roots: r.roots,
    reason,
    broke,
    again: false,
    aside: r.aside,
    free: false,
    worded: false,
    stale: []
  };
}

/** The failure to remember, if application code didn't return a result. */
function runFailures(r: Run, outcome: Outcome): readonly Failure[] {
  switch (outcome.kind) {
    case "ok": return [];
    case "no": {
      const { reason, tell, stale, free } = outcome;
      const src = runFailed(r, reason, false);
      const value: Failure = {
        ...src,
        free,
        worded: !(tell === "") && !r.aside,
        stale: r.aside ? [] : stale
      };
      return [value];
    }
    case "broke": {
      const reason = outcome.reason;
      return [runFailed(r, reason, true)];
    }
  }
}

/** Keeps the result of a what-if until the user has heard it. */
function setAside(a: Agent, r: Run, result: string, s: State): State {
  return {
    ...s,
    asides: [
      ...s.asides.filter((x) => !(x.fact === r.fact && same(x.inputs, r.inputs))),
      { fact: r.fact, inputs: r.inputs, text: asideLine(a, agentSpoken(a, s.known), r, result), turn: null }
    ],
    due: true
  };
}

/** The `unsure` line of an act, for when nobody can tell whether it was done. */
function unsure(a: Agent, known: readonly Known[], r: Run): readonly Turn[] {
  const w = mapSome(agentFind(agentSpeaking(a, known), r.fact), (f): Work | null => factWork(f));
  if (w === null) return [];
  if (r.aside || !w.act || w.unsure.length === 0) return [];
  const tongue = agentSpoken(a, known);
  return [
    {
      id: 0,
      who: "agent",
      text: fill(tongue, w.unsure, r.inputs),
      plain: "",
      hearing: "heard",
      own: false,
      line: null,
      inputs: [],
      roots: [],
      core: fill(tongue, gist(w.unsure), r.inputs),
      receipt: true,
      seen: null
    }
  ];
}

/**
 * Application code has said no. The user hears the words in `tell`, and the facts in `stale` no longer
 * count, except for those that the application supplies, which are always up to date. If `tell` is empty, the
 * model is told the reason, so that it knows why something is gone that was known before.
 */
function turnDown(a: Agent, r: Run, reason: string, tell: string, stale: readonly string[], s: State): State {
  const old = stale.filter((x) => !(mapSome(agentFind(a, x), (g) => factSupplied(g)) ?? false));
  const s2: State = tell === "" && old.length > 0 ? setAside(a, r, reason, s) : s;
  return {
    ...s2,
    known: retire(s2.known, old),
    runs: s2.runs.filter((x) => x.aside || agentIsAct(a, x.fact) || !old.includes(x.fact)),
    receipts: tell === ""
      ? s2.receipts
      : [
        ...s2.receipts,
        {
          id: 0,
          who: "agent",
          text: tell,
          plain: "",
          hearing: "heard",
          own: false,
          line: null,
          inputs: [],
          roots: [],
          core: tell,
          receipt: true,
          seen: null
        }
      ]
  };
}

/**
 * Whether this result has something in it that the user hasn't heard. A list tells them nothing if they've
 * already chosen from it, and neither does a value that is secret or the same as before.
 */
function factTells(f: Fact, a: Agent, value: Value, before: State, after: State): boolean {
  const picks = a.facts.filter((g) => factPicksFrom(g, f.name));
  return !f.secret && !before.known.some((k) => k.fact === f.name && k.value.data === value.data) &&
      (picks.length === 0 || value.items.length === 0 ||
      picks.some((g) => missing(a, after).includes(g.name)));
}

/**
 * Stores the result of a lookup. The model isn't called for it if it would only ask the same thing again.
 * `was` is the state in which the lookup was still running.
 */
function found(a: Agent, now: Time, f: Fact, r: Run, value: Value, was: State, s: State): State {
  const same_ = s.known.find((k) => k.fact === f.name && k.value.data === value.data) ?? null;
  const next: State = current(r.inputs, s.known)
    ? {
      ...s,
      known: learn(
        s.known,
        {
          fact: f.name,
          value,
          trust: "verified",
          inputs: r.inputs,
          since: now,
          firm: false,
          spent: false,
          turn: mapSome(same_, (k) => k.turn) ?? s.nextId
        }
      )
    }
    : s;
  return {
    ...next,
    news: s.news || matters(a, was, r) && (!theirTurn(a, next) || factTells(f, a, value, s, next)),
    unanswered: s.unanswered || expected(a, was, r) && same_ === null,
    urged: s.urged && !(expected(a, was, r) && same_ === null)
  };
}

function onRan(a: Agent, now: Time, id: number, outcome: Outcome, s: State): State {
  const r = s.runs.find((r2) => r2.id === id) ?? null;
  if (r === null) return s;
  const value = agentFind(a, r.fact);
  let looked: boolean;
  if (value !== null && outcome.kind === "ok") {
    const f = value;
    looked = !r.aside && (!factActs(f) || s.leaving && !r.again && factCloses(f, a, s));
  } else {
    looked = false;
  }
  const s2: State = {
    ...s,
    runs: s.runs.filter((x3) => x3.id !== id),
    failures: [...s.failures.filter((x4) => x4.id !== id), ...runFailures(r, outcome)],
    news: s.news || matters(a, s, r) && !looked,
    unanswered: s.unanswered || expected(a, s, r) && !looked,
    urged: s.urged && !(expected(a, s, r) && !looked)
  };
  const f = agentFind(a, r.fact);
  if (f !== null && outcome.kind === "ok") {
    const value2 = outcome.value;
    if (r.aside)
      return setAside(a, r, f.secret ? "known" : valueTextIn(value2, agentSpoken(a, s2.known)), s2);
    const w = factWork(f);
    if (w === null) return s2;
    if (w.act) return finish(a, now, f, w, r, value2, s2);
    return found(a, now, f, r, value2, s, s2);
  }
  if (outcome.kind === "no") {
    const { reason, tell, stale } = outcome;
    return r.aside ? setAside(a, r, reason, s2) : turnDown(a, r, reason, tell, stale, s2);
  }
  if (r.aside) return setAside(a, r, "it could not be looked up", s2);
  return r.late ? s2 : { ...s2, receipts: [...s2.receipts, ...unsure(a, s2.known, r)] };
}

/** How many of the user's last turns in a row the model has declined to answer. */
function declines(s: State): number {
  return takeWhile(
    s.talk.toReversed().filter((t) => t.who === "person"),
    (t) => s.hidden.includes(t.id)
  ).length;
}

/** Whether the conversation is waiting for application code. */
export function pending(a: Agent, s: State): boolean {
  return s.runs.some(
    (r) => !r.late && (r.aside || awaited(a, s, r.fact) || s.leaving && agentIsAct(a, r.fact))
  );
}

/** Whether the user has no more requests, and the last thing they heard was a result. */
function content(s: State): boolean {
  return !s.unread && !s.news && !s.due && s.wants.length === 0 &&
      (mapSome(s.talk.at(-1) ?? null, (t) => t.receipt) ?? false);
}

/**
 * There is no answer from the model. The agent says so, and nothing is changed until the user has been
 * understood. If the user had said yes, the engine has already gone ahead, and they don't have to say it again.
 * If the calls failed, what else the user said may still be missing. If the model declined, the user may not
 * have heard the result of the act. In these cases the model is called again.
 */
function excuse(a: Agent, final: boolean, s: State): State {
  const first = s.unread;
  const s2: State = { ...s, unread: s.unread && s.agreed === null };
  if (final && first && s2.agreed !== null) return { ...s2, news: s2.news || s2.due };
  if (s2.agreed !== null && pending(a, s2)) return s2;
  if (s2.agreed !== null && s2.extra < 2 && final !== content(s2))
    return { ...s2, news: true, extra: s2.extra + 1 };
  if (content(s2)) return s2;
  const src = apologize(a, s2);
  const s3: State = { ...src, news: false };
  return a.human && (4 <= s3.lost || 4 <= declines(s3)) ? handOff("the model does not answer", s3) : s3;
}

/**
 * How long the engine waits before it calls the model again after two failed calls, once the user has
 * left.
 */
export const pause: Time = 5000;

/**
 * The model call failed. It's made once more, unless the model declined to answer. In that case the user's
 * last words aren't shown to it again. Once the user has left, they can't repeat what they said, so the model is
 * called again for as long as there is time.
 */
function onLost(a: Agent, now: Time, call: number, declined: boolean, s: State): State {
  if (s.thought === null) return s;
  const t = s.thought;
  if (t.id !== call) return s;
  const final = declined && t.guess === null;
  const news = s.news;
  if (t.mending && s.gone === null) {
    const src = dropThought(s);
    return { ...src, news };
  }
  const s2 = dropThought(s);
  const s3: State = {
    ...s2,
    hidden: !final
      ? s2.hidden
      : [...s2.hidden, ...s2.talk.filter((x) => x.who === "person" && s2.latest <= x.id).map((x) => x.id)],
    lost: declined ? s2.lost : s2.lost + 1,
    hints: final ? [] : s2.hints
  };
  if (s3.gone !== null)
    return {
      ...s3,
      news: true,
      unread: s3.unread || t.vital && !final,
      quiet: s3.lost < 2 ? null : now + pause
    };
  return !final && s3.lost < 2 || s3.person ? { ...s3, news: true } : excuse(a, final, { ...s3, news });
}

/**
 * The application has supplied another value for `f`, or taken it back. If one of the user's requests
 * depends on it, the model is called.
 */
function onMoved(a: Agent, f: Fact, same_: boolean, s: State, next: State): State {
  if (same_ || !s.wants.some((w) => agentLeads(a, agentDepth(a), w, f.name))) return next;
  return {
    ...next,
    news: true,
    lacked: [...s.lacked, ...lacking(a, s).filter((x) => !s.lacked.includes(x))]
  };
}

/** The application supplies the value of a `given` fact, or takes it back. */
function onTold(a: Agent, now: Time, fact: string, value: Value | null, s: State): State {
  const f = agentFind(a, fact);
  if (f === null) return s;
  if (f.how.kind === "given" && value !== null) {
    const v = value;
    const same_ = mapSome(look(s.known, f.name), (k): Known | null => k.value.data === v.data ? k : null);
    return onMoved(
      a,
      f,
      same_ !== null,
      s,
      {
        ...s,
        known: learn(
          s.known,
          {
            fact: f.name,
            value: v,
            trust: "verified",
            inputs: [],
            since: now,
            firm: false,
            spent: false,
            turn: mapSome(same_, (k) => k.turn) ?? s.nextId
          }
        )
      }
    );
  }
  if (f.how.kind === "given" && value === null)
    return onMoved(a, f, look(s.known, f.name) === null, s, { ...s, known: forget(s.known, [f.name]) });
  return s;
}

/** How long the engine works on the user's last words after they've left. */
const lastWords: Time = 30000;

/**
 * The user has left. Anything that was still on its way to them counts as not heard. If they were talking,
 * the host still reports what they had said so far.
 */
function depart(limit: Time, s: State): State {
  const s2: State = { ...s, gone: limit };
  const s3: State = audible(s2) ? withdraw(s2) : s2;
  return { ...s3, news: s3.news || s3.unread && s3.thought === null, quiet: null };
}

/**
 * Once the user has left, a model call is only useful for noting what they said, and there is a time limit
 * for that. The question whether they really want to leave is dropped.
 */
function wane(now: Time, s: State): State {
  if (s.gone === null) return s;
  const limit = s.gone;
  if (limit <= now) {
    const src = abandon(s);
    return { ...src, over: true };
  }
  const s2: State = { ...s, refused: s.refused.filter((why) => why !== tooEarly) };
  return s2.thought === null || s2.thought.vital && !(s2.thought.noted && s2.thought.notes === null)
    ? s2
    : abandon(s2);
}

function absorb(a: Agent, now: Time, e: Event, s: State): State {
  switch (e.kind) {
    case "begin":
      return utter(
        {
          id: 0,
          who: "agent",
          text: agentSpeaking(a, s.known).opening,
          plain: "",
          hearing: "heard",
          own: false,
          line: null,
          inputs: [],
          roots: [],
          core: "",
          receipt: false,
          seen: null
        },
        calm(a, now, s)
      );
    case "speaking": {
      let s2: State;
      if (s.gone !== null) {
        s2 = s;
      } else {
        const src = dropGuesses(dropThought(s));
        s2 = { ...src, person: true, owed: null, quiet: null };
      }
      return audible(s2) ? { ...s2, out: [...s2.out, { kind: "hush" }] } : s2;
    }
    case "maybe": {
      const { text, plain } = e;
      return s.gone !== null ? s : onMaybe(a, now, text, plain, s);
    }
    case "said": {
      const { text, plain, seen } = e;
      return onSaid(a, now, text, plain, seen, s);
    }
    case "pressed": {
      const { yes, turn } = e;
      return onPressed(a, now, yes, turn, s);
    }
    case "heard": {
      const id = e.id;
      return onHeard(a, now, id, s);
    }
    case "cut": {
      const { id, text } = e;
      return onCut(a, now, id, text, s);
    }
    case "spoke": {
      const { call, text } = e;
      return onSpoke(call, text, s);
    }
    case "read": {
      const { call, reading } = e;
      return onRead(a, now, call, reading, s);
    }
    case "noted": {
      const { call, notes } = e;
      return onNoted(a, now, call, notes, s);
    }
    case "sensed": {
      const { lookout: id, found } = e;
      return onSensed(a, now, id, found, s);
    }
    case "thought": {
      const call = e.call;
      return onThought(a, now, call, s);
    }
    case "lost": {
      const { call, declined } = e;
      return onLost(a, now, call, declined, s);
    }
    case "ran": {
      const { run: id, outcome } = e;
      return onRan(a, now, id, outcome, s);
    }
    case "told": {
      const { fact, value } = e;
      return onTold(a, now, fact, value, s);
    }
    case "finish": {
      const text = e.text;
      const s2 = utter(
        {
          id: 0,
          who: "agent",
          text,
          plain: "",
          hearing: "heard",
          own: false,
          line: null,
          inputs: [],
          roots: [],
          core: "",
          receipt: false,
          seen: null
        },
        abandon(s)
      );
      return { ...s2, over: true, out: [...s2.out, { kind: "leave" }] };
    }
    case "gone": {
      const atOnce = e.atOnce;
      return atOnce ? depart(now, s) : s.gone === null ? depart(now + lastWords, s) : s;
    }
    case "resumed": {
      const s2: State = { ...s, gone: mapSome(s.gone, (x) => now + lastWords) };
      const v = dropThought(s2);
      return {
        ...v,
        runs: v.runs.map((r): Run => ({ ...r, since: now })),
        lookouts: v.lookouts.map((w): Lookout => ({ ...w, since: now })),
        news: v.news || s2.thought !== null,
        owed: null,
        quiet: null
      };
    }
    case "tick": return s;
  }
}

/** Removes everything that has expired. */
function expire(a: Agent, now: Time, s: State): State {
  return {
    ...s,
    known: s.known.filter(
      (k) => mapSome(mapSome(agentFind(a, k.fact), (f) => f.lasts), (d) => now <= k.since + d) ?? true
    )
  };
}

/** The time at which the engine stops waiting for this run. */
export function runDue(r: Run, a: Agent): Time {
  return r.since +
      (mapSome(mapSome(agentFind(a, r.fact), (f): Work | null => factWork(f)), (w) => w.limit) ??
      a.pace.limit);
}

/**
 * Stops waiting for anything that takes too long: application code, checks for `watch` facts, and the
 * model.
 */
function overdue(a: Agent, now: Time, s: State): State {
  const late = s.runs.filter((r) => !r.late && runDue(r, a) <= now);
  const s2: State = late.length === 0
    ? s
    : {
      ...s,
      runs: s.runs.map((r): Run => runDue(r, a) <= now ? { ...r, late: true } : r),
      failures: [...s.failures, ...late.map((r): Failure => runFailed(r, "it took too long", true))],
      receipts: [...s.receipts, ...late.flatMap((r): readonly Turn[] => unsure(a, s.known, r))],
      news: s.news || late.some((r) => matters(a, s, r)),
      unanswered: s.unanswered || late.some((r) => expected(a, s, r)),
      urged: s.urged && !late.some((r) => expected(a, s, r))
    };
  const s3 = late.filter((r) => r.aside).reduce<State>(
    (s4, r): State => setAside(a, r, "it took too long", s4),
    s2
  );
  const slow = s3.lookouts.filter((w) => !w.late && w.since + a.pace.watch <= now);
  const s4: State = slow.length === 0
    ? s3
    : proceed(
      a,
      now,
      {
        ...s3,
        lookouts: s3.lookouts.map((w): Lookout => w.since + a.pace.watch <= now ? { ...w, late: true } : w),
        out: [...s3.out, ...slow.map((w): Effect => ({ kind: "missed", id: w.id }))]
      }
    );
  if (s4.thought !== null) {
    const t = s4.thought;
    return t.since + a.pace.limit <= now ? onLost(a, now, t.id, false, s4) : s4;
  }
  return s4;
}

/** Whether there are still results to come about what the user said, so that it's too early to answer. */
export function coming(a: Agent, s: State): boolean {
  return pending(a, s) || s.runs.some((r) => !r.late && runAbout(r, a));
}

/**
 * Breaks the silence with a `wait` line or a filler. That isn't an answer, so the user still gets one
 * later.
 */
function filler(a: Agent, s: State): State {
  const s2: State = { ...s, owed: null };
  const untold = s2.runs.find(
    (r) => !r.told && !r.late && !r.aside && awaited(a, s2, r.fact) &&
        !(fill(
          agentSpoken(a, s2.known),
          mapSome(
            mapSome(agentFind(agentSpeaking(a, s2.known), r.fact), (f): Work | null => factWork(f)),
            (w): Line => w.wait
          ) ??
          [],
          r.inputs
        ) ===
        "")
  ) ??
  null;
  let next: State;
  if (untold !== null) {
    const r = untold;
    next = tellWait(a, r, s2);
  } else {
    const fillers = agentSpeaking(a, s2.known).fillers;
    const text = (fillers.slice(mod(s2.filled, fillers.length))[0] ?? null) ?? "";
    const src = utter(
      {
        id: 0,
        who: "agent",
        text,
        plain: "",
        hearing: "heard",
        own: false,
        line: null,
        inputs: [],
        roots: [],
        core: "",
        receipt: false,
        seen: null
      },
      s2
    );
    next = { ...src, fillers: s2.fillers + 1, filled: s2.filled + 1 };
  }
  return { ...next, unanswered: s2.unanswered };
}

/** Nobody has said anything for a while, so the model checks in, or says goodbye. */
function nudge(a: Agent, now: Time, s: State): State {
  return think(
    a,
    now,
    null,
    "",
    { ...s, quiet: null, nudged: s.nudged + 1, lull: true, leaving: a.pace.nudges <= s.nudged }
  );
}

/**
 * Whether the user is waiting for an answer. They aren't if they asked for a moment or if it's their turn to
 * answer.
 */
export function owing(a: Agent, s: State): boolean {
  return s.unanswered && !s.patient && !awaiting(a, s) && !theirTurn(a, s);
}

/**
 * Nobody is talking, and there's nothing to do. If the user is still waiting for an answer, the agent says
 * its `fallback` and doesn't hang up yet, because the user may want to continue. If it has no `fallback`,
 * there's no reason to wait.
 *
 * When the agent hangs up, something that the user said may still not have been checked for `watch` facts, because
 * the checks have failed so far. Then the conversation isn't over yet. The host reports `gone`, and there's some
 * time left to check it.
 */
function idle(a: Agent, now: Time, s: State): State {
  if (owing(a, s) && !unheard(s) && !(agentSpeaking(a, s.known).fallback === "")) {
    const src = apologize(a, s);
    return { ...src, leaving: false };
  }
  if (s.leaving) return { ...s, over: s.lookouts.length === 0, out: [...s.out, { kind: "leave" }] };
  if (a.pace.quiet === 0) return s;
  if (s.quiet === null) {
    const slow = s.patient || missing(a, s).some((x) => mapSome(agentFind(a, x), (f) => f.slow) ?? false);
    return { ...s, quiet: now + (slow ? 4 * a.pace.quiet : a.pace.quiet) };
  }
  const due = s.quiet;
  return due <= now ? nudge(a, now, s) : s;
}

/**
 * Checks how long it has been silent. While it's the user's turn to say yes or no, the agent doesn't have to
 * say anything, even if the model call isn't over yet.
 */
function watch(a: Agent, now: Time, s: State): State {
  if (s.person || audible(s) || s.thought !== null && asking(a, s) && settled(s) ||
      s.thought !== null && s.thought.mending)
    return s;
  if (s.thought !== null || !asking(a, s) && (pending(a, s) || s.unanswered && coming(a, s))) {
    if (s.owed === null) return { ...s, owed: now + a.pace.again * Math.max(1, s.fillers) };
    const due = s.owed;
    return due <= now ? filler(a, s) : s;
  }
  return idle(a, now, { ...s, owed: null });
}

/**
 * The next time at which something has to happen. Times that have already passed are left out: they've been
 * dealt with, or are waiting for something else.
 */
function alarm(a: Agent, now: Time, s: State): Time | null {
  return [
    ...toList(s.owed),
    ...toList(s.quiet),
    ...toList(s.gone),
    ...s.runs.filter((r) => !r.late).map((r) => runDue(r, a)),
    ...s.lookouts.filter((w) => !w.late).map((w) => w.since + a.pace.watch),
    ...toList(s.thought).map((t) => t.since + a.pace.limit)
  ].filter((t) => now < t).reduce<Time | null>((soonest, t) => Math.min(t, soonest ?? t), null);
}

/**
 * Whether it's time to call the model. It isn't called while lookups are still running, unless the user has
 * said something in the meantime. The number of calls is limited, because every note can lead to more news.
 */
function curious(a: Agent, s: State): boolean {
  return s.news && s.thought === null && !s.person && (s.calls < 8 || arrived(a, s).length > 0) &&
      (s.unread || !awaiting(a, s) && !coming(a, s));
}

/**
 * Whether the user is waiting for an answer and none is coming: the model has said nothing, and the engine
 * has nothing to say or do either.
 */
function forgotten(a: Agent, s: State): boolean {
  return owing(a, s) && !s.urged && !s.news && s.thought === null && !s.person && !audible(s) &&
      !coming(a, s);
}

/**
 * The user has left. The model is called for anything that it hasn't noted yet. The conversation is over as
 * soon as there's nothing left to do about what the user said.
 */
function windUp(a: Agent, now: Time, s: State): State {
  const s2: State = { ...s, owed: null };
  const running = s2.runs.some((r) => !r.aside && (!r.late || agentIsAct(a, r.fact)));
  const asks = s2.news && s2.thought === null && s2.calls < 8 && untaken(a, s2);
  if (s2.person) return s2;
  if (asks && (s2.unread || !running) && (s2.quiet === null || s2.quiet <= now))
    return think(a, now, null, "", { ...s2, quiet: null });
  return asks || running || s2.thought !== null || s2.lookouts.length > 0 ? s2 : { ...s2, over: true };
}

/** What to do next while the user is still there. */
function attend(a: Agent, now: Time, s: State): State {
  const s2: State = balked(a, s) ? { ...s, unanswered: true } : s;
  const s3: State = forgotten(a, s2) ? { ...s2, news: true, urged: true } : s2;
  const s4: State = curious(a, s3) ? think(a, now, null, "", s3) : s3;
  return watch(a, now, s4);
}

function rest(a: Agent, now: Time, s: State): State {
  const s2: State = s.gone !== null ? windUp(a, now, s) : attend(a, now, s);
  return s2.over
    ? s2
    : mapSome(alarm(a, now, s2), (t): State => ({ ...s2, out: [...s2.out, { kind: "wake", time: t }] })) ??
    s2;
}

export function step(a: Agent, now: Time, e: Event, s: State): State {
  const s2: State = { ...s, out: [] };
  if (s2.over) {
    if (e.kind === "ran") {
      const { run: id, outcome } = e;
      return onRan(a, now, id, outcome, s2);
    }
    return s2;
  }
  const s3 = wane(now, overdue(a, now, absorb(a, now, e, expire(a, now, s2))));
  if (s3.over) return s3;
  const s4 = giveUp(a, s3);
  return rest(a, now, drive(a, now, 3 * a.facts.length + s4.receipts.length + s4.wants.length + 4, s4));
}
