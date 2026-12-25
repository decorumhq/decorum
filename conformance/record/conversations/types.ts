/** What the lines of the recordings look like. `../../README.conversations.md` explains them. */

export type Json = null | boolean | number | string | readonly Json[] | { readonly [name: string]: Json };
type Words = string | Readonly<Record<string, string>>;

/** What a function returned, as in `ToolAnswer`, or a value from the application. An empty object is no value at all. */
export type Answer = { readonly [name: string]: Json };

/** What an adapter reports. */
export type Report =
  | { readonly kind: "begin" }
  | { readonly kind: "resume"; readonly log: readonly Json[] }
  | { readonly kind: "interrupted" }
  | { readonly kind: "speaking" }
  | { readonly kind: "maybe"; readonly text: string }
  | { readonly kind: "said"; readonly text: string; readonly seen?: number; readonly key?: string }
  | { readonly kind: "press"; readonly yes: boolean; readonly id?: number }
  | { readonly kind: "heard"; readonly id: number }
  | { readonly kind: "cut"; readonly id: number; readonly text: string }
  | { readonly kind: "tell"; readonly fact: string; readonly to: Answer }
  | { readonly kind: "speak"; readonly language: string }
  | { readonly kind: "finish"; readonly text: string }
  | { readonly kind: "gone"; readonly atOnce: boolean }
  | { readonly kind: "piece"; readonly call: number; readonly text: string }
  | { readonly kind: "done"; readonly call: number }
  | { readonly kind: "lost"; readonly call: number; readonly reason: string; readonly declined: boolean }
  | { readonly kind: "returned"; readonly run: number; readonly answer: Json }
  | { readonly kind: "threw"; readonly run: number; readonly reason: string }
  | { readonly kind: "stored"; readonly count: number }
  | { readonly kind: "unstored" }
  | { readonly kind: "tick" }
  /** Only while an effect is carried out: the application's code failed at it. */
  | { readonly kind: "broke"; readonly reason: string }
  /** Only while a `read` is carried out: what a kind of the application made of it. */
  | { readonly kind: "value"; readonly value?: Json; readonly text?: string; readonly problem?: string };

/** What an adapter has to do. */
export type Effect =
  | { readonly kind: "record"; readonly entry: Json }
  | { readonly kind: "say"; readonly id: number; readonly text: string }
  | { readonly kind: "close"; readonly id: number }
  | { readonly kind: "hush" }
  | { readonly kind: "ask"; readonly call: number; readonly role: "reply" | "read" | "watch"; readonly [more: string]: Json }
  | { readonly kind: "cancel"; readonly call: number }
  | { readonly kind: "run"; readonly run: number; readonly tool: string; readonly [more: string]: Json }
  | { readonly kind: "abort"; readonly run: number }
  | { readonly kind: "read"; readonly fact: string; readonly written: string; readonly language: string | null; readonly quote: string }
  | { readonly kind: "wake"; readonly time: number | null }
  | { readonly kind: "handoff"; readonly reason: string }
  | { readonly kind: "leave" }
  | { readonly kind: "error"; readonly during: string; readonly reason: string | null }
  /** What a conversation didn't take of `given`, `without` and `language`. */
  | { readonly kind: "ignored"; readonly names: readonly string[] }
  | { readonly kind: "refused"; readonly reason: string | null }
  | { readonly kind: "over" }
  | { readonly kind: "now"; readonly asking: number | null; readonly ended: boolean; readonly language: string | null }
  /** Something was reported while the effect before it was still being carried out. */
  | { readonly kind: "reported"; readonly report: Report };

export interface Setup {
  /** The name of the agent. */
  readonly agent: string;
  readonly id: string;
  /** The pace of the output. */
  readonly pace?: Readonly<Record<string, number>>;
  readonly timeZone?: string;
  readonly today?: string;
  readonly language?: string;
  readonly opening?: string;
  readonly without?: readonly string[];
  readonly given?: readonly (readonly [name: string, to: Answer])[];
  /** Whether the log is stored, so that everything has to wait for `stored`. */
  readonly stores: boolean;
  /** Whether a yes is read, and signs are looked for, by a model of their own. */
  readonly reader?: boolean;
  readonly watcher?: boolean;
  /** `false` if the model can't look for signs. */
  readonly watches?: boolean;
  /** `false` if the output can't hand over to a person. */
  readonly handoff?: boolean;
}

export interface Step {
  /** The time in milliseconds since 1970, and how many minutes the user's time zone is ahead of UTC then. */
  readonly now: number;
  readonly offset: number;
  readonly in: Report;
  readonly out: Effect[];
}

export interface Held {
  readonly name: string;
  readonly setup: Setup;
  /** The agent with the options of the conversation, if they change more than its pace. */
  spec?: Json;
  readonly steps: Step[];
}

export interface Agent {
  readonly name: string;
  readonly config: { readonly [name: string]: any };
}

export type { Words };
