import type { Line } from "./lines.ts";

/*
 * The small set keeps a case that was made at random only if its result has something that no line before it had: another sentence, or another
 * combination of states. What just repeats the input doesn't count.
 */

const word = /[\p{L}\p{M}\p{N}]+/gu;
/** Fields that name something. What's in them is different in each agent. */
const names = new Set(["name", "fact", "facts", "about", "text", "quote", "data", "act", "tool", "plain"]);

/** What a result consists of, without the places in lists and without the words of the input. */
export function traitsOf({ do: kind, in: input, out, error, failed }: Line): Set<string> {
  const given = new Set(JSON.stringify(input).match(word));
  const traits = new Set<string>();
  const sentence = (text: string): string => text.replaceAll(word, (x) => (given.has(x) ? "_" : /\d/.test(x) ? "0" : x)).replaceAll(/_(\W*_)*/g, "_");
  const walk = (x: unknown, path: string): void => {
    if (typeof x === "string") return void traits.add(`${path} ${sentence(x)}`);
    if (typeof x !== "object" || x === null) return void traits.add(`${path} ${typeof x === "number" ? Math.sign(x) : x}`);
    if (Array.isArray(x)) {
      traits.add(`${path} has ${Math.min(x.length, 2)}`);
      return x.forEach((one) => walk(one, `${path}[]`));
    }
    // States that come together, such as a lookup that has failed and one that is out of date.
    const states = Object.entries(x).filter(([key, value]) => !names.has(key) && (typeof value === "boolean" || (typeof value === "string" && /^[a-z ]{1,12}$/.test(value))));
    if (states.length > 0) traits.add(`${path} ${JSON.stringify(states)}`);
    for (const [key, value] of Object.entries(x)) walk(value, given.has(key) ? `${path}._` : `${path}.${key}`);
  };
  walk(out ?? error ?? failed, kind);
  return traits;
}

/** Decides line by line whether to keep it. Each trait can come `often` times. */
export function chooser(often: number) {
  const seen = new Map<string, number>();
  return (line: Line, random: boolean): boolean => {
    const traits = [...traitsOf(line)];
    const keep = !random || traits.some((trait) => (seen.get(trait) ?? 0) < often);
    if (keep) for (const trait of traits) seen.set(trait, (seen.get(trait) ?? 0) + 1);
    return keep;
  };
}
