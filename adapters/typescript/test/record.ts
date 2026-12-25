/**
 * Saves the log of every conversation in a test run, so that Lean can run the same ones:
 *
 *   DECORUM_LOGS=logs node --import ./test/record.ts --test
 *   cat logs/* | lake exe again | node test/replay.ts
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Conversation } from "../src/index.ts";

const folder = process.env["DECORUM_LOGS"];
if (folder !== undefined) {
  const talks = new Set<Conversation>();
  const { begin } = Conversation.prototype;
  const { resume } = Conversation;
  Conversation.prototype.begin = function () {
    talks.add(this);
    begin.call(this);
  };
  Conversation.resume = (...args) => {
    const talk = resume.apply(Conversation, args);
    talks.add(talk);
    return talk;
  };
  process.on("exit", () => {
    const lines = [...talks].flatMap(({ spec, log }) => [{ agent: spec }, ...log.map(({ time, event }) => ({ now: time, event }))]);
    if (lines.length === 0) return;
    mkdirSync(folder, { recursive: true });
    writeFileSync(join(folder, `${process.pid}.jsonl`), `${lines.map((line) => JSON.stringify(line)).join("\n")}\n`);
  });
}
