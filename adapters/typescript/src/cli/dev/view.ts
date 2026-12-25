import * as core from "../../core/index.ts";
import type { Entry } from "../../conversation.ts";
import type { Agent } from "../../define.ts";
import { explain, type Standing } from "../../explain.ts";
import { plain } from "../../text.ts";
import type { FactView, Tokens, View } from "./messages.ts";
import { Secrets } from "./secrets.ts";

/** Follows a conversation step by step, and creates the view of what the engine knows. Values of secret facts are left out. */
export class Viewer {
  readonly #spec: core.Agent;
  /** The description of each fact as it's written in the agent. The one in the spec also tells the model how to write the value. */
  readonly #abouts: ReadonlyMap<string, string>;
  readonly secrets: Secrets;
  /** The model's last note for each fact, with the words that it quoted. */
  readonly #notes = new Map<string, core.Note>();
  readonly #texts: string[] = [];
  /** Everything that went wrong, and how many times. */
  readonly #problems = new Map<string, number>();
  #refused: readonly string[] = [];
  #tokens: Tokens = { calls: 0, input: 0, cached: 0, output: 0 };
  taken = 0;

  constructor({ spec, makers }: Agent) {
    this.#spec = spec;
    this.#abouts = new Map([...makers].map(([name, { about }]) => [name, about]));
    this.secrets = new Secrets(spec);
  }

  step({ event }: Entry, state: core.State): void {
    this.secrets.learn(state);
    if (event.kind === "said") this.#texts.unshift(event.text);
    if (event.kind === "noted") for (const note of event.notes.facts) this.#notes.set(note.fact, note);
    // The state only has these until the model has been told about them.
    const { refused } = state;
    if (refused !== this.#refused) for (const why of refused) if (!this.#refused.includes(why)) this.problem(`The model was told: ${why}`);
    this.#refused = refused;
  }

  problem(text: string): void {
    this.#problems.set(text, (this.#problems.get(text) ?? 0) + 1);
  }

  used({ input, cached, written, output }: { input: number; cached: number; written: number; output: number }): void {
    const { calls, ...before } = this.#tokens;
    this.#tokens = { calls: calls + 1, input: before.input + input + cached + written, cached: before.cached + cached, output: before.output + output };
  }

  view(state: core.State): View {
    const spec = this.#spec;
    const { goals, facts } = explain(spec, state);
    const { question } = state;
    return this.secrets.hide({
      taken: this.taken,
      busy: !state.over && (state.gone !== null || state.thought !== null || core.coming(spec, state)),
      ...(question !== null && { question: { turn: question.turn, text: question.text, button: core.agentWantsButton(spec, question.fact) } }),
      goals: goals.map((goal) => ({
        ...goal, about: this.#about(goal.fact),
        next: goal.next.map((step) => ({ ...step, text: step.text.replace(core.agentFind(spec, step.fact)?.about ?? step.fact, () => this.#about(step.fact)) })),
      })),
      facts: facts.map((fact) => this.#fact(fact, state)),
      running: state.runs.map(({ fact, aside }) => ({ name: fact, about: this.#about(fact), act: core.agentIsAct(spec, fact), aside })),
      done: state.deeds.map(({ fact, inputs }) => ({
        name: fact, about: this.#about(fact),
        values: inputs.filter((i) => !core.agentIsConfirm(spec, i.fact)).map((i) => [i.fact, this.secrets.has(i.fact) ? "secret" : i.value.text] as const),
      })),
      problems: [...this.#problems].map(([text, times]) => (times === 1 ? text : `${text} (${times} times)`)),
      ...(this.#tokens.calls > 0 && { tokens: this.#tokens }),
    });
  }

  #about(fact: string): string {
    return this.#abouts.get(fact) ?? fact;
  }

  #fact(standing: Standing, { known }: core.State): FactView {
    const { name, how, state, text, secret, reason, needs } = standing;
    const quote = state === "known" ? this.#quoteOf(name, core.look(known, name)) : undefined;
    const called = (fact: string): string => (core.agentIsConfirm(this.#spec, fact) ? "a yes" : fact);
    // In each group, one of the ways has to be complete. We list what's missing in the groups where none is.
    const missing = and.format(needs.filter((ways) => !ways.some((way) => way.every((need) => need.met)))
      .map((ways) => ways.map((way) => way.filter((need) => !need.met).map((need) => called(need.fact)).join(" with ")).join(" or ")));
    return {
      name, about: this.#about(name), how, state,
      ...(text !== undefined && { text }), ...(secret && { secret }), ...(reason !== undefined && { reason }),
      ...(state === "known" && { from: origin(standing) }), ...(quote !== undefined && { quote }),
      ...(state === "locked" && missing !== "" && { missing }),
    };
  }

  /** What the user said when they gave this value, in their own spelling. */
  #quoteOf(name: string, known: core.Known | null): string | undefined {
    const note = this.#notes.get(name);
    if (known?.trust !== "heard" || this.secrets.has(name) || note === undefined || note.quote === "" || note.value.text !== known.value.text) return undefined;
    return this.#texts.map((text) => asWritten(text, note.quote)).find((found) => found !== undefined) ?? note.quote;
  }
}

/** Describes where a value comes from. */
function origin({ how, trust }: Standing): string {
  switch (how) {
    case "ask": return trust === "assumed" ? "The model assumed it" : "The user said it";
    case "pick": return "The user picked it from your code's list";
    case "infer": return "The model worked it out";
    case "lookup": return "Your code looked it up";
    case "act": return "Your code did it";
    case "say": return "The user heard all of it";
    case "confirm": return "The user confirmed it";
    case "know": return "The model can read it";
    case "watch": return "A model checks every message for it";
    case "given": return "Your app provided it";
    case "run": return "Your code";
  }
}

const and = new Intl.ListFormat("en");
const words = new Intl.Segmenter(undefined, { granularity: "word" });

/** Returns the part of `text` that has the same words as `quote`, which is in lower case and without punctuation. */
function asWritten(text: string, quote: string): string | undefined {
  const all = [...words.segment(text)].filter((s) => s.isWordLike);
  const { length } = quote.split(" ");
  for (let i = 0; i + length <= all.length; i++) {
    const last = all[i + length - 1]!;
    const part = text.slice(all[i]!.index, last.index + last.segment.length);
    if (plain(part) === quote) return part;
  }
  return undefined;
}
