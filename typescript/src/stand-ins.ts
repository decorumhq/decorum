import { matches } from "./claims.ts";
import { type Agent, type Call, isChoices } from "./define.ts";
import { returned, type ToolAnswer } from "./remote.ts";

/** What a lookup or an act returns in an eval, instead of calling your code. */
export interface StandIn {
  /** The name of the lookup or act. */
  readonly tool: string;
  /** Only use this answer for a call with these values. It then takes precedence over answers without `values`. */
  readonly values?: Readonly<Record<string, unknown>>;
  /** What your code would return, in the same form as over the network: `{ value }`, `{ choices }` or `{ no }`. Without it,
   * the call works and returns nothing, which is enough for most acts. */
  readonly answer?: ToolAnswer;
  /** Makes the call fail with this error, instead of an `answer`. */
  readonly fails?: string;
  /** How long the call takes, in milliseconds. */
  readonly after?: number;
}

/** @internal Returns the agent with these answers in place of its code. `missing` is called when there's no answer for a call. */
export function withStandIns(agent: Agent, standIns: readonly StandIn[], missing: (tool: string) => void): Agent {
  const tools = [...agent.makers].flatMap(([name, { made }]) => (made.how === "run" ? [name] : []));
  const unknown = standIns.find(({ tool }) => !tools.includes(tool));
  if (unknown !== undefined) throw new Error(`tools has an answer for ${unknown.tool}, but this agent has no lookup or act with that name`);

  const given = new Set<StandIn>();
  const answerOf = async (tool: string, values: Record<string, unknown>, { signal }: Call): Promise<unknown> => {
    const one = pickFrom(standIns.filter((x) => x.tool === tool), given, byFact(values, agent));
    if (one === undefined) {
      missing(tool);
      throw new Error("there's no answer for this call");
    }
    given.add(one);
    const { answer = {}, fails, after = 0 } = one;
    if (after > 0) await new Promise<void>((done) => {
      const timer = setTimeout(done, after);
      signal.addEventListener("abort", () => (clearTimeout(timer), done()));
    });
    if (fails !== undefined) throw new Error(fails);
    return returned(tool, JSON.parse(JSON.stringify(answer)));
  };
  return {
    ...agent,
    makers: new Map([...agent.makers].map(([name, maker]) => {
      if (maker.made.how !== "run") return [name, maker];
      // The answer includes the text for a value, just like the response of a remote tool, so `text` isn't used here.
      const { text: _, ...work } = maker.made.work;
      return [name, { ...maker, made: { ...maker.made, work: { ...work, do: (values: any, call: Call) => answerOf(name, values, call) } } }];
    })),
  };
}

/** Returns the first answer that fits and hasn't been used yet. If they've all been used, returns the last one that fits.
 * Answers with matching `values` take precedence. */
function pickFrom(all: readonly StandIn[], given: ReadonlySet<StandIn>, values: Readonly<Record<string, unknown>>): StandIn | undefined {
  const named = all.filter((one) => one.values !== undefined && matches(one.values, values));
  const fitting = named.length > 0 ? named : all.filter((one) => one.values === undefined);
  return fitting.find((one) => !given.has(one)) ?? fitting.at(-1);
}

/** The values by the names of their facts. The values of an `either` are one level down, so they're moved up. */
const byFact = (values: Readonly<Record<string, unknown>>, agent: Agent): Record<string, unknown> =>
  Object.fromEntries(Object.entries(values).flatMap(([name, value]) => {
    if (!agent.makers.has(name)) return Object.entries(byFact(value as Record<string, unknown>, agent));
    return [[name, isChoices(value) ? value.items : value]];
  }));
