import type { Model } from "./model.ts";

/** The options of `fallback`. */
export interface FallbackOptions {
  /** How long to wait for the first word of a model before the next one is called as well, in milliseconds. The default
   * is 2500. */
  readonly after?: number;
  /** A model that failed or was too slow is only called after all others for this long, in milliseconds. The default is
   * 30,000. */
  readonly rest?: number;
  /** Called when a model has failed, with its index in the list. */
  readonly onError?: (error: unknown, model: number) => void;
}

/**
 * Combines several models into one that calls them in this order. If a model fails, or hasn't started to answer after 2.5
 * seconds (see `after`), the next one is called as well, and whichever starts first gives the whole answer. If that one
 * breaks off in the middle, no other model takes over. It's best to use models from different providers.
 */
export function fallback(models: readonly Model[], { after = 2500, rest = 30_000, onError }: FallbackOptions = {}): Model {
  if (models.length === 0) throw new Error("decorum: fallback needs at least one model");
  const watching = models.filter((m) => m.watch !== undefined).length;
  if (watching > 0 && watching < models.length) throw new Error("decorum: some of these models can watch and others can't, so they can't be combined");
  const restsUntil = models.map(() => 0);

  /** The first result, and a controller that stops the model it came from. All other models are stopped here. */
  async function first<T>(ask: (model: Model, signal: AbortSignal) => Promise<T>, signal: AbortSignal): Promise<{ value: T; stop: AbortController }> {
    const now = Date.now();
    const order = models.map((_, i) => i).toSorted((a, b) => Number(restsUntil[a]! > now) - Number(restsUntil[b]! > now));
    const over = new AbortController();
    const stops = models.map(() => new AbortController());
    let turn: Promise<unknown> = Promise.resolve();
    const attempts = order.map((i) => {
      const attempt = turn.then(() => {
        signal.throwIfAborted();
        over.signal.throwIfAborted();
        return ask(models[i]!, AbortSignal.any([signal, stops[i]!.signal]));
      });
      const fails = attempt.then(() => never, (error: unknown) => {
        if (signal.aborted || over.signal.aborted) return;
        restsUntil[i] = Date.now() + rest;
        onError?.(error, i);
      });
      // The next model is called when this one has failed or takes too long.
      turn = turn.then(() => Promise.race([fails, sleep(after, over.signal).then(() => { restsUntil[i] = Date.now() + rest; })]));
      return attempt.then((value) => ({ i, value }));
    });
    try {
      const { i, value } = await Promise.any(attempts);
      restsUntil[i] = 0;
      over.abort();
      stops.forEach((stop, k) => k !== i && stop.abort());
      return { value, stop: stops[i]! };
    } catch (error) {
      over.abort();
      signal.throwIfAborted();
      throw (error as AggregateError).errors.at(-1);
    }
  }

  return {
    async *reply(request, signal) {
      const { value: { start, rest }, stop } = await first(async (model, stopped) => {
        const rest = model.reply(request, stopped)[Symbol.asyncIterator]();
        return { start: await rest.next(), rest };
      }, signal);
      try {
        for (let item = start; !item.done; item = await rest.next()) yield item.value;
      } finally {
        stop.abort();
      }
    },
    read: async (exchange, signal) => (await first((model, stopped) => model.read(exchange, stopped), signal)).value,
    ...(watching > 0 && {
      watch: async (lookout, signal) => (await first((model, stopped) => model.watch!(lookout, stopped), signal)).value,
    }),
  };
}

const never = new Promise<never>(() => {});

/** Never resolves if it's aborted. */
const sleep = (ms: number, signal: AbortSignal): Promise<void> =>
  new Promise((resolve) => {
    const timer = setTimeout(resolve, ms);
    signal.addEventListener("abort", () => clearTimeout(timer), { once: true });
  });
