import type { Entry } from "../conversation.ts";
import * as core from "../core/index.ts";
import { decode } from "../define.ts";
import type { ChatEvent, EndReason, Happening } from "./events.ts";

/** The current state of a chat, as far as a page needs it. The page gets an event whenever one of these changes. */
interface Standing {
  readonly ask: Happening & { type: "ask" };
  readonly choices: Happening & { type: "choices" };
  readonly busy: Happening & { type: "busy" };
  readonly language: Happening & { type: "language" } | undefined;
}

const still: Standing = {
  ask: { type: "ask", id: 0, button: false },
  choices: { type: "choices", fact: "", choices: [] },
  busy: { type: "busy", busy: false },
  language: undefined,
};

/**
 * Turns the log of a conversation into the events for a page. The events depend on nothing but the log, so every server that
 * has the log gives them the same numbers, and a page can continue with any of these servers.
 */
export class Feed {
  readonly events: ChatEvent[] = [];
  readonly #spec: core.Agent;
  #state = core.makeState({});
  #standing = still;
  /** The utterances that aren't complete yet. */
  readonly #open = new Set<number>();

  constructor(spec: core.Agent) {
    this.#spec = spec;
  }

  /** Adds the events for the next entry of the log. If you already have the state after it, pass it on, which saves computing it
   * again. */
  take({ time, event, key }: Entry, state = core.step(this.#spec, time, event, this.#state)): void {
    const before = this.#state;
    this.#state = state;
    // Pages aren't told what is done after the user has left.
    if (before.over || before.gone !== null) return;
    if (event.kind === "said") {
      const turn = state.talk.findLast((t) => t.who === "person" && t.id >= before.nextId);
      if (turn !== undefined) this.#add({ type: "you", id: turn.id, text: event.text, ...(key !== undefined && { key }) });
    }
    if (event.kind === "pressed" && before.question?.turn === event.turn) {
      this.#add({ type: "press", id: event.turn, yes: event.yes });
    }
    for (const effect of state.out) {
      if (effect.kind === "say") {
        this.#open.add(effect.id);
        this.#add({ type: "say", id: effect.id, text: effect.text });
      } else if (effect.kind === "close" || effect.kind === "forget") this.#close(effect.id);
    }
    if (event.kind === "cut") this.#close(event.id);
    const ended = state.over || state.gone !== null;
    this.#stand(ended ? { ...still, language: this.#standing.language } : standingOf(this.#spec, state));
    if (ended) this.#add(endOf(this.#spec, state, event));
  }

  #add(happening: Happening): void {
    this.events.push({ n: this.events.length + 1, ...happening });
  }

  #close(id: number): void {
    if (this.#open.delete(id)) this.#add({ type: "close", id });
  }

  #stand(next: Standing): void {
    for (const what of ["language", "ask", "choices", "busy"] as const) {
      const now = next[what];
      if (now !== undefined && JSON.stringify(now) !== JSON.stringify(this.#standing[what])) this.#add(now);
    }
    this.#standing = next;
  }
}

/** Returns all events for a conversation with this log. */
export function feedOf(spec: core.Agent, log: readonly Entry[]): ChatEvent[] {
  const feed = new Feed(spec);
  for (const entry of log) feed.take(entry);
  return feed.events;
}

function standingOf(spec: core.Agent, state: core.State): Standing {
  const ask = questionIn(spec, state);
  const asking = ask.id !== 0;
  const language = spec.language === null ? null : core.look(state.known, spec.language);
  // While a question is waiting for a yes, the agent is only busy if more of its answer is still to come. The model's call can
  // take a little longer to end, and that doesn't count.
  const working = asking ? !core.settled(state)
    : state.thought !== null || (state.unanswered ? core.coming(spec, state) : core.pending(spec, state));
  return {
    ask,
    // Users who are asked two things at once tend to answer only one of them.
    choices: asking || working || state.unread ? still.choices : choicesIn(spec, state),
    busy: { type: "busy", busy: working },
    language: language === null ? undefined : { type: "language", language: decode(language.value.data) as string },
  };
}

/** The question that a button would answer now. It counts as soon as the agent begins to say it. */
function questionIn(spec: core.Agent, { question, talk }: core.State): Standing["ask"] {
  const line = talk.findLast((t) => t.hearing === "saying" && t.line !== null);
  const [id, name] = question !== null ? [question.turn, question.fact] : [line?.id ?? 0, line?.line ?? ""];
  const fact = core.agentFind(spec, name);
  return fact !== null && core.factConfirms(fact) ? { type: "ask", id, button: core.factButton(fact) } : still.ask;
}

/** The list that the user should pick from: the one the model has just asked about, or otherwise the first one that's missing. */
function choicesIn(spec: core.Agent, state: core.State): Standing["choices"] {
  const open = core.missing(spec, state).flatMap((fact): Standing["choices"][] => {
    const how = core.agentFind(spec, fact)?.how;
    const items = how?.kind === "pick" ? core.look(state.known, how.list)?.value.items ?? [] : [];
    return items.length === 0 ? [] : [{ type: "choices", fact, choices: items.map((i) => core.itemTextIn(i, core.agentSpoken(spec, state.known))) }];
  });
  return open.find(({ fact }) => state.sought.includes(fact)) ?? open[0] ?? still.choices;
}

function endOf(spec: core.Agent, state: core.State, event: core.Event): Happening {
  const handoff = state.out.find((effect) => effect.kind === "handoff");
  if (handoff !== undefined) return { type: "person", reason: handoff.reason };
  const left = state.out.some((effect) => effect.kind === "leave");
  // The last check-in is the goodbye.
  const reason: EndReason = event.kind === "finish" ? "limit" : !left ? "gone" : state.nudged > spec.pace.nudges ? "quiet" : "done";
  return { type: "end", reason };
}
