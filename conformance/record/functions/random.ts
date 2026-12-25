/** Random choices that are the same every time for the same seed. */
export const random = (seed: number) => {
  let x = seed;
  const next = (): number => {
    x = (x + 0x6d2b79f5) | 0;
    let t = Math.imul(x ^ (x >>> 15), 1 | x);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const below = (n: number): number => Math.floor(next() * n);
  return {
    below,
    chance: (p: number): boolean => next() < p,
    one: <T>(xs: readonly T[]): T => xs[below(xs.length)]!,
    some: <T>(xs: readonly T[], p: number): T[] => xs.filter(() => next() < p),
  };
};

export type Random = ReturnType<typeof random>;
