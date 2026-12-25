// Generated from core/ by `lake exe render`. Don't edit it.

/*
 * # Working things out in order
 *
 * Facts need each other, and what is known was made from other things that are known. If two facts both need two
 * others, which both need two more, the number of paths doubles with every level. Definitions like `todo` follow
 * every path, because that is the simplest way to say what they mean. Right after such a definition comes a faster
 * one, with a theorem that both always give the same result. The theorem is marked with `@[csimp]`, so Lean compiles
 * the faster one, and `Render.Extract` translates it.
 *
 * The faster ones first sort the names, so that each comes after everything it needs. Then a single loop is enough, in
 * which every name is worked out once.
 */

import { withDefaults } from "../prelude.ts";
import type { Init } from "../prelude.ts";

/** A name and the names that it needs. */
export interface Links {
  readonly name: string;
  readonly needs: readonly string[];
}

export type Web = readonly Links[];

/**
 * `names` are sorted: each comes after everything it needs. `left` has the ones that are still missing
 * something.
 */
export interface Order {
  readonly names: readonly string[];
  readonly left: Web;
}

/** Builds Order, with the defaults of the core for the fields that are left out. */
export function makeOrder(init: Init<Order, "names" | "left">): Order {
  return withDefaults<Order, "names" | "left">({ names: [], left: [] }, init);
}

/**
 * Goes through everything in `left` once. The next time, it goes through the rest in the opposite direction, so
 * it's fast no matter if a list starts or ends with what the others need.
 */
function orderPass(o: Order): Order {
  return o.left.reduce<Order>(
    (o2, x): Order => x.needs.every((n) => o2.names.includes(n))
      ? { ...o2, names: [...o2.names, x.name] }
      : { ...o2, left: [x, ...o2.left] },
    { ...o, left: [] }
  );
}

/**
 * Sorts the names of `web`. The ones in `left` need themselves, directly or through others, or they need such a
 * name.
 */
export function webOrder(web: Web): Order {
  return web.reduce<Order>((o, x): Order => o.left.length === 0 ? o : orderPass(o), { names: [], left: web });
}

/** `names` without the ones in `seen` and without repeats. */
export function unseen(seen: readonly string[], names: readonly string[]): readonly string[] {
  return names.reduce<readonly string[]>(
    (all, x) => seen.includes(x) || all.includes(x) ? all : [...all, x],
    []
  );
}
