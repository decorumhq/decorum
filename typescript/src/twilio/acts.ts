import { type Agent, type Call, no } from "../define.ts";
import { isTransfer, type TransferOptions } from "../transfer.ts";

/** Why nobody took a transferred call, or `undefined` if someone did. */
export type Refusal = string | undefined;

/** What an agent's acts need from the phone call that they're part of. */
export interface Line {
  /** Transfers the caller. Resolves when the caller and the other person have finished talking, or when it's clear that nobody
   * takes the call. */
  dial(transfer: TransferOptions): Promise<Refusal>;
  /** Whether the act with this key was running when another server went down. */
  left(key: string): boolean;
  /** Resolves with the result of the transfer that the other server had started, if there is one. */
  readonly transfer: Promise<Refusal> | undefined;
}

/**
 * Returns a copy of the agent whose acts can transfer this phone call. If an act returns a transfer, we make the call, and the
 * act counts as done if someone takes it.
 */
export function onLine(agent: Agent, line: Line): Agent {
  const makers = new Map([...agent.makers].map(([name, maker]) => {
    const { made } = maker;
    if (made.how !== "run" || !made.act) return [name, maker];
    const run = async (values: any, call: Call): Promise<unknown> => {
      if (made.away && line.left(call.key)) {
        if (line.transfer !== undefined) return taken(await line.transfer);
        if (!made.work.again) throw new Error("the server went down while this was running");
      }
      const result: unknown = await made.work.do(values, call);
      if (!isTransfer(result)) return result;
      if (!made.away) throw new Error(`${name} returns a transfer, so it needs \`away: true\``);
      return taken(await line.dial(result.transfer));
    };
    // Another server may be the one that learns how a transfer has ended, so it always has to call `run` again for these acts.
    const work = { ...made.work, again: made.away || made.work.again === true, do: run };
    return [name, { ...maker, made: { ...made, work } }];
  }));
  return { ...agent, makers };
}

const taken = (refusal: Refusal): true => (refusal === undefined ? true : no(refusal));
