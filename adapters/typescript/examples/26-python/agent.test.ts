/* Checks that Python and TypeScript understand each other's requests and responses. A script takes the place of the model. */

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "node:test";
import { evaluate, ScriptedModel, sign, signatureHeader } from "../../src/index.ts";
import makeAgent, { startPython } from "./agent.ts";

const skip = spawnSync("python3", ["--version"]).error !== undefined && "python3 isn't installed";
const note = (fact: string, value: string) => ({ fact, value, quote: value });

test("a Python tool renews a book", { skip }, async () => {
  const script = [
    { say: "Let me see.", note: { want: "renew", facts: [note("card", "204417")] } },
    { note: { facts: [note("book", "Moby Dick")] } }, // After Python has sent the list of books.
    ...Array(6).fill({}),
  ];
  const [trial] = await evaluate(makeAgent(), [{ name: "renews", person: ["Moby Dick, please, card 204417", "Yes"] }], {
    model: new ScriptedModel(script, { read: () => "yes" }),
  });
  assert.deepEqual(trial!.problems, []);
  assert.deepEqual(trial!.transcript.filter(({ who }) => who === "code").map(({ text }) => text), [
    "loans: Moby Dick, The Art of Bread", "renewable: yes", "renew: Monday, January 18",
  ]);
  assert.equal(trial!.transcript.findLast(({ who }) => who === "engine")?.text, "Done. Moby Dick is due back on Monday, January 18.");
});

test("tools.py rejects requests that aren't signed with its secret", { skip }, async () => {
  const url = await startPython("the new secret");
  const body = JSON.stringify({ tool: "loans", values: { card: "204417" }, key: "1" });
  const status = async (signature: string) => (await fetch(url, { method: "POST", body, headers: { [signatureHeader]: signature } })).status;
  const signature = await sign(body, "the new secret");
  assert.equal(await status(signature), 200);
  assert.equal(await status(`${signature},v1=${"0".repeat(64)}`), 200, "while a secret is being replaced, there are two signatures");
  assert.equal(await status(await sign(body, "another secret")), 401);
  assert.equal(await status(await sign(body, "the new secret", Date.now() - 6 * 60_000)), 401, "six minutes old");
});
