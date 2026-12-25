import type { Frozen } from "./frozen.ts";

/**
 * What the code of an application does in a recording, as data. It's the form that a tool on another server answers in, and `throws` for an
 * error. `{}` returns nothing. In `stale`, `{ "fact": "tables" }` is the fact itself, and a text is its name.
 */
export interface Code {
  readonly value?: unknown;
  readonly text?: string | Readonly<Record<string, string>>;
  readonly choices?: readonly { readonly value: unknown; readonly text: any }[];
  readonly note?: string;
  readonly no?: string | { readonly reason: string; readonly say?: string; readonly stale?: readonly (string | { readonly fact: string })[]; readonly free?: boolean };
  readonly transfer?: object;
  readonly throws?: string;
  /** How many milliseconds it takes. */
  readonly after?: number;
}

/** Does it, like a function in `do`. */
export function carryOut({ define }: Frozen, code: Code, makers?: ReadonlyMap<string, unknown>): unknown {
  const { value, text, choices, note, no, transfer, throws } = code;
  if (throws !== undefined) throw new Error(throws);
  if (no !== undefined) {
    if (typeof no === "string") return define.no(no);
    const { reason, stale, ...more } = no;
    return define.no(reason, { ...more, ...(stale && { stale: stale.map((x) => (typeof x === "string" ? x : makers?.get(x.fact) ?? x.fact)) }) });
  }
  if (transfer !== undefined) return { transfer };
  const result = choices !== undefined ? new define.Choices(choices, note) : value;
  return text === undefined ? result : define.worded(result, text);
}

/** Values for code as they are in a recording: a list of choices is `{ "decorum:choices": [...] }`, also inside an `either`. */
export const withChoices = ({ define }: Frozen, values: Readonly<Record<string, any>>): Record<string, unknown> =>
  Object.fromEntries(Object.entries(values).map(([name, x]) => {
    const isObject = typeof x === "object" && x !== null && !Array.isArray(x);
    if (isObject && "decorum:choices" in x) return [name, new define.Choices(x["decorum:choices"])];
    return [name, isObject ? withChoices({ define } as Frozen, x) : x];
  }));
