import * as core from "./core/index.ts";
import type { Entry } from "./conversation.ts";

/** How long the user waited for a reply, in milliseconds from the end of their turn. */
export interface Delay {
  /** The time in the log when the user had finished talking, or pressed a button. */
  readonly at: number;
  /** Until the agent said anything at all, even a filler or a `wait` line. */
  readonly sound: number | undefined;
  /** Until the first words of an actual answer. */
  readonly words: number | undefined;
}

/**
 * Finds out from a log how long the user waited for each reply. It measures until the words were passed to the output,
 * so add the time that your speech provider needs. `sound` and `words` are `undefined` if the user spoke again first or
 * left.
 */
export function delays(spec: core.Agent, log: readonly Entry[]): Delay[] {
  const all: { at: number; sound: number | undefined; words: number | undefined }[] = [];
  let state = core.makeState({});
  for (const { time, event } of log) {
    const before = state;
    state = core.step(spec, time, event, state);
    const turn = event.kind === "said" ? event.plain !== "" : event.kind === "pressed" && before.question?.turn === event.turn;
    if (turn && !before.over) {
      all.push({ at: time, sound: undefined, words: undefined });
    }
    const last = all.at(-1);
    if (last === undefined) continue;
    for (const effect of state.out) {
      if (effect.kind !== "say") continue;
      last.sound ??= time - last.at;
      if (!state.unanswered) last.words ??= time - last.at;
    }
  }
  return all;
}
