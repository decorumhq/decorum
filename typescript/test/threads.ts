/* Node computes signatures and hashes on other threads, which can take a while on a busy machine. The fake clock must not
 * get ahead of them, so this keeps track of the ones that are still running, and `round` waits for them. */

const under = new Set<Promise<unknown>>();
const { subtle } = crypto;

for (const name of ["digest", "importKey", "sign", "verify"] as const) {
  const begin = subtle[name].bind(subtle) as (...args: unknown[]) => Promise<unknown>;
  const follow = (...args: unknown[]): Promise<unknown> => {
    const work = begin(...args);
    under.add(work);
    const done = () => void under.delete(work);
    work.then(done, done);
    return work;
  };
  Object.defineProperty(subtle, name, { value: follow });
}

/** Runs everything that's ready once, and waits for the other threads. */
export const round = async (): Promise<void> => {
  await new Promise<void>((done) => setImmediate(done));
  while (under.size > 0) await Promise.allSettled(under);
};
