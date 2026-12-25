/**
 * Replays what Lean has recorded: `conformance/README.steps.md` describes the lines. The generated TypeScript has to give
 * exactly the same results.
 *
 *   lake exe traces 7 400 80 | node adapters/typescript/test/replay.ts
 */
import assert from "node:assert/strict";
import { realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { isDeepStrictEqual } from "node:util";
import * as core from "../src/core/index.ts";
import { Place } from "../src/place.ts";
import { calls, types } from "./core/calls.ts";

/** The core must not mutate its input, so everything is frozen before it's passed in. */
const freeze = <T>(x: T): T => {
  if (typeof x === "object" && x !== null && !Object.isFrozen(x)) {
    Object.freeze(x);
    for (const v of Object.values(x)) freeze(v);
  }
  return x;
};

/** The first place where two values differ. */
const difference = (lean: any, ours: any, at: string): string => {
  if (typeof lean === "object" && typeof ours === "object" && lean !== null && ours !== null) {
    for (const k of new Set([...Object.keys(lean), ...Object.keys(ours)])) {
      if (!isDeepStrictEqual(lean[k], ours[k])) return difference(lean[k], ours[k], `${at}.${k}`);
    }
  }
  return `${at}\n    Lean:       ${JSON.stringify(lean)}\n    TypeScript: ${JSON.stringify(ours)}`;
};

export interface Tally {
  steps: number;
  calls: number;
  reads: number;
  /** How often each event and each effect occurred, to check that the traces cover all of them. */
  readonly seen: Record<string, number>;
}

/** Throws at the first difference. */
export async function replay(lines: Iterable<string> | AsyncIterable<string>): Promise<Tally> {
  const tally: Tally = { steps: 0, calls: 0, reads: 0, seen: {} };
  const count = (what: string) => (tally.seen[what] = (tally.seen[what] ?? 0) + 1);
  let agent = core.makeAgent({ role: "", facts: [] });
  let state = core.makeState({});
  let number = 0;

  for await (const line of lines) {
    if (line === "") continue;
    number++;
    const entry = freeze(JSON.parse(line));
    const same = (what: string, ours: unknown): void => {
      if (isDeepStrictEqual(entry[what], ours)) return;
      const during =
        entry.kind === "call" ? `\nfor ${entry.name}(${JSON.stringify(entry.args)})`
        : entry.kind === "read" ? `\nfor ${entry.type}, reading ${entry.json}`
        : `\nduring ${JSON.stringify(entry.event)} at ${entry.now} with ${JSON.stringify(agent)}`;
      throw new Error(`line ${number}: ${difference(entry[what], ours, what)}${during}`);
    };
    /** Reads a part of the line the way an adapter reads JSON. */
    const get = <T>(what: string, read: (at: Place) => T): T => freeze(read(new Place(entry[what], what)));
    switch (entry.kind) {
      case "call": {
        const call = calls[entry.name];
        if (call === undefined) throw new Error(`line ${number}: there is no function ${entry.name}`);
        same("value", call(new Place(entry.args, entry.name)));
        tally.calls++;
        break;
      }
      case "read": {
        const read = types[entry.type];
        if (read === undefined) throw new Error(`line ${number}: there is no type ${entry.type}`);
        let value: unknown;
        let error: string | undefined;
        try {
          value = read(new Place(JSON.parse(entry.json), entry.type));
        } catch (e) {
          error = (e as Error).message;
        }
        same("error", error);
        same("value", value);
        tally.reads++;
        break;
      }
      case "broken":
        assert.throws(() => JSON.parse(entry.json), SyntaxError, `line ${number}: ${entry.json} isn't JSON, but it was read`);
        tally.reads++;
        break;
      case "agent":
        agent = get("agent", core.readAgent);
        state = core.makeState({});
        same("problems", core.agentAllProblems(agent));
        break;
      case "resume":
        agent = get("agent", core.readAgent);
        break;
      case "step":
        state = freeze(core.step(agent, entry.now, get("event", core.readEvent), state));
        same("state", state);
        same("missing", core.missing(agent, state));
        same("pending", core.pending(agent, state));
        same("state", core.readState(new Place(entry.state, "state")));
        tally.steps++;
        count(entry.event.kind);
        for (const o of state.out) count(o.kind);
        break;
      default:
        throw new Error(`line ${number} has an unknown kind`);
    }
  }
  return tally;
}

/** The lines of a stream. `readline` would also end a line at U+2028, which JSON allows inside a text. */
export async function* linesOf(stream: AsyncIterable<Uint8Array>): AsyncGenerator<string> {
  const decoder = new TextDecoder();
  let rest = "";
  for await (const chunk of stream) {
    const parts = (rest + decoder.decode(chunk, { stream: true })).split("\n");
    rest = parts.pop()!;
    yield* parts;
  }
  yield rest;
}

if (process.argv[1] !== undefined && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { steps, calls, reads, seen } = await replay(linesOf(process.stdin));
  if (steps + calls + reads === 0) throw new Error("the input is empty");
  console.log(`${steps} steps, ${calls} calls and ${reads} readings, all the same`, seen);
}
