import { isChoices, isWorded } from "../define.ts";
import type { Eval, Turn } from "../evals.ts";

/** An eval in the form that the cloud stores. */
export type Test = Omit<Eval, "person" | "agent" | "check"> & { readonly person: string | readonly Exclude<Turn, Function>[]; readonly today?: string };

/** Returns the evals that can run as `tests` in the cloud, and the reasons why the `others` can't. `coded` says whether the agent
 * has lookups or acts. */
export function testsFrom(evals: readonly Eval[], { today, coded }: { readonly today?: string | undefined; readonly coded: boolean }): { readonly tests: readonly Test[]; readonly others: readonly string[] } {
  const others: string[] = [];
  const tests = evals.flatMap((one): Test[] => {
    const { agent, check, person, ...rest } = one;
    const why = reasonAgainst(one, coded);
    if (why !== undefined) others.push(`${one.name}: ${why}`);
    // The cloud also needs a time.
    return why !== undefined ? [] : [{ ...rest, person: person as Test["person"], ...(today !== undefined && { today: today.includes("T") ? today : `${today}T12:00` }) }];
  });
  return { tests, others };
}

function reasonAgainst({ agent, check, person, given = {}, tools, holds = [], judge = [] }: Eval, coded: boolean): string | undefined {
  if (agent !== undefined) return "it has its own agent";
  if (check !== undefined) return "its check is a function. Use holds instead";
  const turns = typeof person === "string" ? [] : person;
  if (turns.some((turn) => typeof turn === "function")) return "its person contains a function";
  const supplied = [given, ...turns.flatMap((turn) => (typeof turn === "object" && "tell" in turn ? [turn.tell] : []))].flatMap((values) => Object.values(values));
  if (supplied.some((value) => isChoices(value) || isWorded(value))) return "it uses choices or worded, which only work in your own program";
  if (holds.length + judge.length === 0) return "it has no holds and no judge";
  if (coded && tools === undefined) return "it has no tools with answers for the agent's lookups and acts";
  return undefined;
}
