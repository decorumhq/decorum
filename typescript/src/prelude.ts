/**
 * The few operations of the core where Lean gives a different result than the obvious JavaScript operator. They are
 * written by hand and not proved. The recorded traces check their edge cases against the results from Lean.
 */

/** Natural number division. It rounds down, and dividing by zero gives zero. */
export const div = (a: number, b: number): number => (b === 0 ? 0 : Math.floor(a / b));

/** Natural number remainder. With zero as the divisor, it's the number itself. */
export const mod = (a: number, b: number): number => (b === 0 ? a : a % b);

/** Lower-cases ASCII letters only, as Lean's `String.toLower` does. */
export const lower = (s: string): string => s.replace(/[A-Z]/g, (c) => c.toLowerCase());

/** Whether `hay` contains `needle`. Unlike `includes`, this is `false` for an empty needle. */
export const has = (hay: string, needle: string): boolean => needle !== "" && hay.includes(needle);

/** Splits a text at every `mark`. With an empty mark, the text isn't split. */
export const split = (text: string, mark: string): readonly string[] =>
  mark === "" ? [text] : text.split(mark);

export const mapSome = <A, B>(a: A | null, f: (a: A) => B | null): B | null =>
  a === null ? null : f(a);

export const toList = <A>(a: A | null): readonly A[] => (a === null ? [] : [a]);

export function findSome<A, B>(as: readonly A[], f: (a: A) => B | null): B | null {
  for (const a of as) {
    const b = f(a);
    if (b !== null) return b;
  }
  return null;
}

export function filterMap<A, B>(as: readonly A[], f: (a: A) => B | null): readonly B[] {
  const out: B[] = [];
  for (const a of as) {
    const b = f(a);
    if (b !== null) out.push(b);
  }
  return out;
}

/** Remembers the result of `f` for each object. Only use it with objects that never change. */
export function once<A extends object, B>(f: (a: A) => B): (a: A) => B {
  const known = new WeakMap<A, { readonly b: B }>();
  return (a) => {
    const old = known.get(a);
    if (old !== undefined) return old.b;
    const b = f(a);
    known.set(a, { b });
    return b;
  };
}

/** Remembers the results of `f` for each list of facts. Only use it if nothing else about the agent matters to `f`. */
export function perFacts<A extends { readonly facts: object }, K extends readonly (string | number)[], B>(f: (a: A, ...rest: K) => B): (a: A, ...rest: K) => B {
  const known = new WeakMap<object, Map<string, B>>();
  return (a, ...rest) => {
    let results = known.get(a.facts);
    if (results === undefined) known.set(a.facts, results = new Map());
    const key = rest.join(" ");
    const old = results.get(key);
    if (old !== undefined) return old;
    const b = f(a, ...rest);
    results.set(key, b);
    return b;
  };
}

/** The items before the first one that fails the test. */
export function takeWhile<A>(as: readonly A[], f: (a: A) => boolean): readonly A[] {
  const end = as.findIndex((a) => !f(a));
  return end < 0 ? as : as.slice(0, end);
}

/** Structural equality on core values: plain JSON data without `undefined`. */
export function same(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== "object" || typeof b !== "object" || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const ka = Object.keys(a);
  const kb = Object.keys(b);
  return (
    ka.length === kb.length &&
    ka.every(
      (k) =>
        Object.hasOwn(b, k) &&
        same((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]),
    )
  );
}

/** Marks a branch that Lean has proved cannot be reached. */
export function unreachable(): never {
  throw new Error("decorum: unreachable branch reached; a value did not match its type");
}

/** A record where the fields with a default can be left out. */
export type Init<T, K extends keyof T> = Omit<T, K> & { readonly [P in K]?: T[P] | undefined };

export function withDefaults<T, K extends keyof T>(defaults: Pick<T, K>, init: Init<T, K>): T {
  const given = Object.entries(init).filter(([, value]) => value !== undefined);
  return { ...defaults, ...Object.fromEntries(given) } as T;
}
