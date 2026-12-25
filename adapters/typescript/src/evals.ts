import { type Claim, wrongIn } from "./claims.ts";
import * as core from "./core/index.ts";
import { type Clock, Conversation, type ConversationOptions, systemClock } from "./conversation.ts";
import { type Agent } from "./define.ts";
import { type Delay, delays } from "./delays.ts";
import type { Model } from "./model.ts";
import { buttons, confirm, hangUp, play, type Verdict } from "./players.ts";
import { type StandIn, withStandIns } from "./stand-ins.ts";
import { type Said, transcript } from "./transcript.ts";

/** A conversation to run with a real model: who the user is, and what to check afterwards. */
export interface Eval {
  /** What should happen, in a few words. */
  readonly name: string;
  /**
   * Who the user is, what they want and how they behave. A model plays them, so every trial is a little different.
   * With a list, each text is sent word for word instead, one after each reply. In a list, `{ press: true }` presses the
   * button for yes, and `{ tell: { cart: "…" } }` sets a `given` fact like your app would, with `null` to take it back.
   * For anything else, such as a check partway through, use a function. It gets the conversation.
   */
  readonly person: string | readonly Turn[];
  /** Values for `given` facts. */
  readonly given?: Readonly<Record<string, unknown>>;
  /** Returns a different agent for this eval, for example one whose systems are down. */
  readonly agent?: () => Agent;
  /** What your lookups and acts return, instead of calling your code. The answers for a tool are used once each, in this order,
   * and the last one is used for all further calls. If there's no answer for a call, the eval fails, so an empty list checks
   * that nothing is called. Without `tools`, your code runs. */
  readonly tools?: readonly StandIn[];
  /** What has to be true at the end, as data. It doesn't depend on what the model says about it. */
  readonly holds?: readonly Claim[];
  /** A function for checks that you can't write in `holds`. Throw if something is wrong, for example with `node:assert`. */
  readonly check?: (outcome: Outcome) => void | Promise<void>;
  /** Statements about the conversation, for what code can't check. A model reads it and decides whether each one is true. */
  readonly judge?: readonly string[];
}

/** What the user does on their turn. */
export type Turn =
  | string
  | { readonly press: boolean }
  | { readonly tell: Readonly<Record<string, unknown>> }
  | ((talk: Conversation) => void | Promise<void>);

/** The result of a conversation, for `check`. */
export interface Outcome {
  /** The values an act was done with, one entry for each time. These are the values that `do` got, so they don't depend on
   * what the model said about it. */
  done(act: string): Record<string, unknown>[];
  /** Everything that was known at the end, by name. */
  readonly known: Readonly<Record<string, unknown>>;
  /** Whether the conversation was handed over to a person. */
  readonly handedOver: boolean;
  readonly transcript: readonly Said[];
  readonly talk: Conversation;
}

/** One run of an eval. */
export interface Trial {
  readonly eval: Eval;
  /** What went wrong. If it's empty, the trial passed. */
  readonly problems: readonly string[];
  /** What the judge decided about each statement, and why. */
  readonly verdicts: readonly Verdict[];
  readonly transcript: readonly Said[];
  readonly delays: readonly Delay[];
  /** The conversation itself. Missing if the agent or the conversation couldn't be created. */
  readonly talk?: Conversation;
}

export interface EvalOptions extends Pick<ConversationOptions, "model" | "reader" | "today" | "timeZone"> {
  /** The model that plays the user. Defaults to `model`. */
  readonly person?: Pick<Model, "reply">;
  /** The model that decides about the statements in `judge`. Defaults to `model`. */
  readonly judge?: Pick<Model, "reply">;
  /** How often to run each eval. Defaults to 1, but a single run doesn't tell you much, because a model doesn't do the same
   * thing every time. */
  readonly times?: number;
  /** How many conversations to run at the same time. Defaults to 4. */
  readonly atOnce?: number;
  /** The pace of the conversations. Defaults to `chatPace`. Use `voicePace` for the timing of a phone call. */
  readonly pace?: Partial<core.Pace>;
  /** Called after each trial. */
  readonly onTrial?: (trial: Trial) => void;
}

/** The maximum number of turns. A conversation that takes longer is probably going around in circles. */
const mostTurns = 20;
/** How long the agent may take for a reply, or for finishing its work, in milliseconds. */
const mostPatience = 120_000;

/**
 * Runs conversations between an agent and a user who is played by a model, and checks the results. If your `do` functions
 * share data, pass a function that creates the agent. It's called for every trial, so each one starts with fresh data.
 */
export async function evaluate(agent: Agent | (() => Agent), evals: readonly Eval[], options: EvalOptions): Promise<Trial[]> {
  const { times = 1, atOnce = 4, onTrial } = options;
  const todo = evals.flatMap((one) => Array.from({ length: times }, () => one));
  const trials: Trial[] = [];
  let next = 0;
  const work = async (): Promise<void> => {
    while (next < todo.length) {
      const i = next++;
      const one = todo[i]!;
      trials[i] = await hold(one.agent ?? (typeof agent === "function" ? agent : () => agent), one, options)
        .catch((error: unknown): Trial => ({ eval: one, problems: [messageOf(error)], verdicts: [], transcript: [], delays: [] }));
      onTrial?.(trials[i]);
    }
  };
  await Promise.all(Array.from({ length: atOnce }, work));
  return trials;
}

async function hold(make: () => Agent, one: Eval, options: EvalOptions): Promise<Trial> {
  const { model, reader = model, person = model, judge = model, today, timeZone, pace } = options;
  const problems: string[] = [];
  let handedOver = false;
  let wake: (() => void) | undefined;
  const clock = new PausableClock();
  const unanswered = new Set<string>();
  const agent = one.tools === undefined ? make() : withStandIns(make(), one.tools, (tool) => unanswered.add(tool));
  const talk: Conversation = new Conversation(agent, {
    model, reader, clock, ...(today !== undefined && { today }), ...(timeZone !== undefined && { timeZone }), given: one.given ?? {},
    output: {
      ...(pace && { pace }),
      say: (id) => talk.heard(id),
      hush() {},
      handoff: () => void (handedOver = true),
    },
    onStep: () => wake?.(),
    // Errors in application code don't count as problems, because the eval may be testing exactly that.
    onError: (error, where) => void (where.startsWith("running ") || problems.push(`error while ${where}: ${String(error)}`)),
  });
  const waitWhile = async (busy: () => boolean, problem: () => string): Promise<void> => {
    let gaveUp = false;
    const timer = setTimeout(() => {
      gaveUp = true;
      wake?.();
    }, mostPatience);
    while (busy() && !gaveUp) await new Promise<void>((done) => (wake = done));
    clearTimeout(timer);
    wake = undefined;
    if (gaveUp) throw new Error(`${problem()} after ${mostPatience / 1000} seconds`);
  };
  /** Resolves when the agent has said everything it has to say, and is waiting for the user. */
  const settled = (): Promise<void> => waitWhile(
    () => !talk.state.over && (talk.state.thought !== null || core.coming(talk.spec, talk.state)),
    () => "the agent hadn't answered",
  );
  /** Resolves when all acts are done or have failed. If the user has left, it also waits until the engine has finished working on
   * what they said last. The result can only be checked after that. */
  const done = (): Promise<void> => {
    const acts = (): string[] => talk.state.runs.map((r) => r.fact).filter((fact) => core.agentIsAct(talk.spec, fact));
    return waitWhile(() => acts().length > 0 || (talk.ended && !talk.state.over), () => `${acts().join(" and ") || "the work on the last message"} was still running`);
  };
  const converse = async (): Promise<void> => {
    talk.begin();
    await settled();
    for (let turn = 0; !talk.ended; turn++) {
      if (turn === mostTurns) throw new Error(`the conversation was still going after ${mostTurns} turns`);
      // The agent may say more while the user's model is writing. The user hasn't seen that yet, so their reply isn't an answer
      // to it.
      const seen = talk.state.talk.findLast((t) => t.who === "agent")?.id;
      const { asking } = talk;
      const steps = talk.log.length;
      const next = typeof one.person === "string" ? await clock.pausedFor(play(person, one.person, talk)) : one.person[turn];
      if (next === undefined) return;
      if (typeof next === "function") await next(talk);
      else if (typeof next === "object") perform(talk, next);
      else {
        const text = [hangUp, ...Object.values(buttons)].reduce((all, mark) => all.replaceAll(mark, ""), next).trim();
        if (text !== "") talk.said(text, seen);
        if (next.includes(buttons.yes)) talk.press(true, asking);
        else if (next.includes(buttons.no)) talk.press(false, asking);
        if (talk.log.length === steps && !next.includes(hangUp)) {
          // The user stays silent. Wait until the agent checks in, or stop here if its pace says that it never does.
          if (talk.spec.pace.quiet === 0) return;
          const { nextId } = talk.state;
          await waitWhile(() => !talk.state.over && talk.state.nextId === nextId, () => "nothing had been said");
        }
      }
      await settled();
      // If the agent has just asked for a yes, the user answers that before they hang up.
      if (typeof next === "string" && next.includes(hangUp) && talk.state.question === null) return;
    }
  };
  const failed = (error: unknown): void => void problems.push(messageOf(error));
  // Finished acts can lead to more work or another reply, so wait for that too before the user leaves.
  await converse().then(done).then(settled).catch(failed);
  void talk.end();
  await done().catch(failed);

  const all = transcript(talk.spec, talk.log);
  const outcome: Outcome = {
    done: (act) => doneIn(talk, act),
    known: valuesIn(talk.known),
    handedOver, transcript: all, talk,
  };
  if (unanswered.size > 0) problems.push(`its \`tools\` have no answer for a call to ${[...unanswered].join(" and ")}`);
  problems.push(...wrongIn(one.holds ?? [], talk.spec, talk.log));
  try {
    await one.check?.(outcome);
  } catch (error) {
    problems.push(messageOf(error));
  }
  const verdicts = await Promise.all((one.judge ?? []).map((statement) => confirm(judge, statement, all)));
  for (const { statement, holds, why } of verdicts) {
    if (holds !== true) problems.push(`${holds === false ? "not true" : "couldn't be judged"}: ${JSON.stringify(statement)} ${why}`);
  }
  return { eval: one, problems, verdicts, transcript: all, delays: delays(talk.spec, talk.log), talk };
}

/** Presses a button, or sets the values from the application. */
function perform(talk: Conversation, turn: Exclude<Turn, string | Function>): void {
  if ("tell" in turn) for (const [name, value] of Object.entries(turn.tell)) talk.tell(name, value ?? undefined);
  else if (talk.asking === null) throw new Error(`the user can't press ${turn.press ? "yes" : "no"}, because the agent didn't ask for a yes`);
  else talk.press(turn.press);
}

/** A clock that stops while a model writes what the user says next. Otherwise the agent would check in or hang up just because
 * that model is slow. */
class PausableClock implements Clock {
  #lost = 0;
  #pausedAt: number | undefined;
  readonly #due = new Set<() => void>();

  now(): number {
    return (this.#pausedAt ?? systemClock.now()) - this.#lost;
  }

  at(time: number, call: () => void): () => void {
    const ring = (): void => void (this.#pausedAt === undefined ? call() : this.#due.add(ring));
    const cancel = systemClock.at(time + this.#lost, ring);
    return () => {
      cancel();
      this.#due.delete(ring);
    };
  }

  async pausedFor<T>(work: Promise<T>): Promise<T> {
    this.#pausedAt = systemClock.now();
    try {
      return await work;
    } finally {
      this.#lost += systemClock.now() - this.#pausedAt;
      this.#pausedAt = undefined;
      // These timers may be too early now, but that's fine, because the core then sets new ones.
      const due = [...this.#due];
      this.#due.clear();
      for (const ring of due) ring();
    }
  }
}

const messageOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));

/** @internal The values an act was done with, one entry for each time. */
export function doneIn(talk: Conversation, act: string): Record<string, unknown>[] {
  if (!core.agentIsAct(talk.spec, act)) throw new Error(`this agent has no act called ${act}`);
  return talk.state.deeds.filter((d) => d.fact === act).map((d) => valuesIn(d.inputs.filter((i) => !core.agentIsConfirm(talk.spec, i.fact))));
}

/** @internal */
export const valuesIn = (values: readonly { readonly fact: string; readonly value: core.Value }[]): Record<string, unknown> =>
  Object.fromEntries(values.map(({ fact, value }) => [fact, value.data === "" ? value.text : JSON.parse(value.data)]));
