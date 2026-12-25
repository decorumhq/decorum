import * as core from "./core/index.ts";
import type { Entry } from "./conversation.ts";

/** One line of a transcript. */
export interface Said {
  /** Milliseconds since the start of the conversation. */
  readonly at: number;
  /**
   * `them`: the user. `model`: the model, in its own words. `engine`: a line that you wrote, said word for word.
   * `code`: the result of a `lookup` or an `act`. `app`: a value from your app.
   */
  readonly who: "them" | "model" | "engine" | "code" | "app";
  readonly text: string;
  /** How long the user waited for an answer, in milliseconds. Only set on the first line that has one. A filler or a `wait`
   * line doesn't count. */
  readonly waited?: number;
}

/** Returns a readable version of a log. The values of secret facts are left out, but not what the user said out loud. */
export function transcript(spec: core.Agent, log: readonly Entry[]): Said[] {
  const lines: { at: number; who: Said["who"]; text: string; waited?: number; id?: number }[] = [];
  const start = log[0]?.time ?? 0;
  const secret = new Set(spec.facts.filter((f) => f.secret).map((f) => f.name));
  let state = core.makeState({});
  const valueOf = (fact: string, value: core.Value): string =>
    secret.has(fact) ? "(secret)" : core.valueTextIn(value, core.agentSpoken(spec, state.known));
  /** Since when the user has been waiting for an answer. */
  let asked: number | undefined;
  /** The line that says that the user left. */
  let left: (typeof lines)[number] | undefined;

  for (const { time, event } of log) {
    const before = state;
    state = core.step(spec, time, event, state);
    const add = (who: Said["who"], text: string, id?: number): void => {
      const waited = (who === "model" || who === "engine") && asked !== undefined && !state.unanswered ? time - asked : undefined;
      if (waited !== undefined) asked = undefined;
      lines.push({ at: time - start, who, text, ...(waited !== undefined && { waited }), ...(id !== undefined && { id }) });
    };
    if (before.over && event.kind !== "ran") continue;
    switch (event.kind) {
      case "said":
        if (event.plain !== "" || event.text.trim() !== "") {
          add("them", event.text);
          // If this was said while the user was leaving, it belongs before that line.
          if (left !== undefined) lines.splice(lines.indexOf(left), 0, lines.pop()!);
          asked = time;
        }
        break;
      case "pressed":
        if (before.question?.turn === event.turn) {
          add("them", `(presses ${event.yes ? "yes" : "no"})`);
          asked = time;
        }
        break;
      case "gone":
        // The user doesn't hear anything after this, so what was still being said is marked.
        if (before.gone !== null) break;
        for (const line of lines) if (before.talk.some((t) => t.id === line.id && t.hearing === "saying")) line.text = `${line.text.trim()} (they left before the end of it)`;
        add("them", "(leaves)");
        left = lines.at(-1);
        break;
      case "told":
        if (event.fact !== "today") add("app", `${event.fact}: ${event.value === null ? "(taken back)" : valueOf(event.fact, event.value)}`);
        break;
      case "ran": {
        const run = before.runs.find((r) => r.id === event.run);
        if (run === undefined) break;
        const { outcome } = event;
        const name = run.aside ? `${run.fact}, as a what-if` : run.fact;
        if (outcome.kind !== "ok") add("code", `${name}: ${outcome.kind === "no" ? "no" : "error"}, ${outcome.reason}`);
        else if (core.agentIsAct(spec, run.fact) && outcome.value.data === "true") add("code", `${name}: done`);
        else add("code", `${name}: ${valueOf(run.fact, outcome.value)}`);
        break;
      }
      case "cut": {
        // An utterance can be split over several lines if something else was reported in between. Lines that were heard in full
        // stay as they are.
        let heard = event.text;
        for (const line of lines.filter((l) => l.id === event.id)) {
          if (heard.length > line.text.length && heard.startsWith(line.text)) heard = heard.slice(line.text.length);
          else if (heard === "") lines.splice(lines.indexOf(line), 1);
          else {
            line.text = `${heard.trim()} … (interrupted)`;
            heard = "";
          }
        }
        break;
      }
    }
    for (const effect of state.out) {
      if (effect.kind === "say") {
        const last = lines.at(-1);
        if (last?.id === effect.id) last.text += effect.text;
        else add(state.talk.find((t) => t.id === effect.id)?.own ? "model" : "engine", effect.text, effect.id);
      }
      if (effect.kind === "handoff") add("engine", `(hands over to a person: ${effect.reason})`);
      if (effect.kind === "leave") add("engine", "(ends the conversation)");
    }
  }
  return lines.map(({ id: _, text, ...line }) => ({ ...line, text: text.trim().replaceAll(/\s+/g, " ") }));
}
