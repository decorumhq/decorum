import type { Goal, Standing } from "../../explain.ts";

/*
 * The messages between the page and a conversation. The page sends each `Report` with a POST request, and receives `News` from a
 * stream. The server passes them on, together with the `run` that they belong to. When a file of the agent changes, the
 * conversation starts over as the next run.
 */

export type Report = { /** Counts up from 1, so that the page can tell which reports a view takes into account. */ readonly n: number } & (
  /** `given` has the values that your app would provide, as they were typed into the page. */
  | { readonly kind: "begin"; readonly given: Readonly<Record<string, string>>; readonly language?: string; readonly aloud: boolean }
  | { readonly kind: "speaking" }
  | { readonly kind: "maybe"; readonly text: string }
  | { readonly kind: "said"; readonly text: string; readonly seen?: number }
  | { readonly kind: "heard"; readonly turn: number }
  | { readonly kind: "cut"; readonly turn: number; readonly text: string }
  | { readonly kind: "press"; readonly yes: boolean; readonly turn: number }
  | { readonly kind: "tell"; readonly name: string; readonly value: string }
  /** The user hangs up. */
  | { readonly kind: "end" }
  | { readonly kind: "write"; readonly what: Draft }
);

/** What the user can copy: the log for a bug report, or the conversation as an eval or a test. */
export type Draft = "log" | "eval" | "test";

export type News =
  /** The agent has been loaded, and the conversation can begin. */
  | { readonly kind: "ready"; readonly about: About }
  /** The agent can't be loaded, or its process has crashed. */
  | { readonly kind: "failed"; readonly message: string; readonly points: readonly string[] }
  | { readonly kind: "say"; readonly turn: number; readonly text: string; /** Whether the model wrote this text. */ readonly own: boolean }
  | { readonly kind: "close"; readonly turn: number }
  | { readonly kind: "hush" }
  /** How long the user waited for the first words of this reply, in milliseconds. Fillers don't count. */
  | { readonly kind: "waited"; readonly turn: number; readonly ms: number }
  | { readonly kind: "over"; readonly text: string }
  /** A message to show on the page that isn't part of the conversation. */
  | { readonly kind: "note"; readonly text: string }
  | { readonly kind: "view"; readonly view: View }
  | { readonly kind: "written"; readonly what: Draft; readonly text: string };

/** What the page needs to know before the conversation begins. */
export interface About {
  readonly name: string;
  readonly model: string;
  readonly languages: readonly { readonly tag: string; readonly name: string }[];
  readonly given: readonly GivenFact[];
}

export interface GivenFact {
  readonly name: string;
  readonly about: string;
  readonly secret: boolean;
  /** Its value in the `start` export of the agent's file. For a secret, this is only `true` if there is a value. */
  readonly start?: string | true;
}

/** Everything that the engine knows at one point in the conversation. */
export interface View {
  /** The number of the last report that this view takes into account. */
  readonly taken: number;
  /** Whether the agent is still working on a reply, or on what the user said last. */
  readonly busy: boolean;
  readonly question?: { readonly turn: number; readonly text: string; /** Only a button counts as a yes. */ readonly button: boolean };
  readonly goals: readonly Pick<Goal, "fact" | "about" | "why" | "next">[];
  readonly facts: readonly FactView[];
  readonly running: readonly { readonly name: string; readonly about: string; readonly act: boolean; readonly aside: boolean }[];
  readonly done: readonly { readonly name: string; readonly about: string; readonly values: readonly (readonly [string, string])[] }[];
  readonly problems: readonly string[];
  /** Left out if the model doesn't report it. */
  readonly tokens?: Tokens;
}

export interface FactView extends Pick<Standing, "name" | "about" | "how" | "state" | "text" | "secret" | "reason"> {
  /** Where its value comes from. */
  readonly from?: string;
  /** The user's words that it's based on. */
  readonly quote?: string;
  /** The facts that it still needs. */
  readonly missing?: string;
}

export interface Tokens {
  readonly calls: number;
  readonly input: number;
  /** Read from the provider's cache, which costs a fraction. */
  readonly cached: number;
  readonly output: number;
}
