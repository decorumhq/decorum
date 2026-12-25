import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createReadStream, readFileSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { createGunzip, gunzipSync } from "node:zlib";
import * as core from "../src/core/index.ts";
import { trim } from "../src/prelude.ts";
import { linesOf, replay } from "./replay.ts";

const recording = (name: string) => new URL(`../../../conformance/${name}.jsonl.gz`, import.meta.url);
const stored = (name: string) => replay(linesOf(createReadStream(recording(name)).pipe(createGunzip())));

test("the generated TypeScript core computes the same states as the Lean core", async () => {
  const { steps, seen } = await stored("traces");
  assert.ok(steps > 1000);
  for (const what of ["said", "read", "noted", "ran", "pressed", "cut", "say", "think", "run", "hush", "leave"]) {
    assert.ok(seen[what], `no ${what} in the traces`);
  }
});

test("the basic operations and the readers for JSON give the same results as in Lean", async () => {
  const { calls, reads } = await stored("operations");
  assert.ok(calls > 1000 && reads > 1000);
});

test("texts, JSON, days, languages and kinds of values are read and written like in Lean", async () => {
  assert.ok((await stored("texts")).calls > 5000);
});

test("256 KB of the stack are enough, also for the step with 2,000 moves that is one of the operations", () => {
  for (const name of ["operations", "traces", "texts"]) {
    const { status, stderr } = spawnSync(process.execPath, ["--stack-size=256", fileURLToPath(new URL("replay.ts", import.meta.url))], {
      input: gunzipSync(readFileSync(recording(name))),
      encoding: "utf8",
    });
    assert.equal(status, 0, stderr.slice(-1000));
  }
});

test("a wrong result is noticed", async () => {
  const wrong = [
    `{"kind":"call","name":"Operations.sub","args":[1,2],"value":-1}`,
    `{"kind":"read","type":"Need","json":"{\\"fact\\":\\"a\\"}","value":{"fact":"a","trust":"assumed","test":{"kind":"holds"}}}`,
    `{"kind":"read","type":"Need","json":"{}","value":{"fact":"","trust":"heard","test":{"kind":"holds"}}}`,
  ];
  for (const line of wrong) await assert.rejects(replay([line]), /line 1/);
});

test("every step is fast, even if 40 facts need each other in many ways", async () => {
  /** The shortest of three times in milliseconds, because other programs on the machine take time as well. */
  const time = (work: () => void): number => Math.min(...[1, 2, 3].map(() => {
    const start = performance.now();
    work();
    return performance.now() - start;
  }));
  let agents = 0;
  let agent: core.Agent | undefined;
  let state = core.makeState({});
  for await (const line of linesOf(createReadStream(recording("traces")).pipe(createGunzip()))) {
    if (line === "") continue;
    const entry = JSON.parse(line);
    if (entry.kind === "agent") {
      agent = entry.agent.facts.length < 40 ? undefined : entry.agent as core.Agent;
      state = core.makeState({});
      if (agent === undefined) continue;
      agents++;
      const large = agent;
      const check = time(() => core.agentAllProblems(large));
      assert.ok(check < 250, `the check took ${check} ms`);
    } else if (entry.kind === "step" && agent !== undefined) {
      // It usually takes less than 2 ms, and longer if the machine is busy. An engine that follows every path takes seconds.
      const [large, before] = [agent, state];
      const step = time(() => { state = core.step(large, entry.now, entry.event, before); });
      assert.ok(step < 250, `${entry.event.kind} took ${step} ms with ${agent.facts.length} facts, ${state.known.length} of them known`);
    }
  }
  assert.ok(agents >= 7);
});

test("a long run of spaces in the middle of a text doesn't slow down trim", () => {
  const text = `a${" ".repeat(200_000)}a`;
  const start = performance.now();
  assert.equal(trim(` ${text}\n`), text);
  assert.ok(performance.now() - start < 1000);
});
