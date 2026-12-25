/*
 * What happens when a model doesn't respond, or your server goes down. Run this twice:
 * `node examples/14-trouble/outage.ts`.
 *
 * The first model here is broken, so the second one answers. The program stops while the taxi is being booked. The next
 * time you run it, it continues from there. The caller doesn't have to repeat anything, and there's still only one taxi.
 */

import { appendFileSync, existsSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { Conversation, type ConversationOptions, type Entry, fallback, type Model } from "../../src/index.ts";
import { modelsFromEnv, setUp } from "../models.ts";
import makeAgent, { makeDispatch } from "./agent.ts";

const show = (who: string, text: string) => console.log(`${who}: ${text.trim()}`);

/** The log, with one event per line. In your app, this would be a table in a database. */
const file = join(tmpdir(), "decorum-outage.jsonl");
const before = existsSync(file) ? readFileSync(file, "utf8").trim().split("\n").map((line) => JSON.parse(line) as Entry) : [];

const { model } = await setUp(modelsFromEnv);
const down = async () => {
  throw new Error("the provider is down");
};
const broken: Model = { async *reply() { await down(); }, read: down, watch: down };

const options: ConversationOptions = {
  id: "call-1", // Every `key` starts with this, so it has to be the same after a restart.
  // The second model is asked when the first one has failed or takes too long, and whichever says something first gives
  // the answer. A model that failed is then asked last for a while. It's best to use models from different providers.
  model: fallback([broken, model], { onError: (error, i) => show("model", `number ${i + 1} failed: ${String(error)}`) }),
  output: {
    say: (id, text) => {
      show("Decorum", text);
      talk.heard(id);
    },
    hush() {},
    handoff: (reason) => show("Decorum", `(hands over to a person: ${reason})`),
  },
  // Called before anything is done about an event, so everything the caller has heard and everything that was started is
  // in the file.
  onStep: (entry) => appendFileSync(file, `${JSON.stringify(entry)}\n`),
};

const dispatch = makeDispatch();
dispatch.book = async (key, pickup, time) => {
  show("dispatch", `a taxi at ${pickup}, ${time}, request ${key}`);
  if (before.length > 0) return;
  show("server", "(crashes before the dispatch has answered. Run this program again.)");
  process.exit(1);
};

const agent = makeAgent(dispatch);
const talk: Conversation = before.length > 0 ? Conversation.resume(agent, before, options) : new Conversation(agent, options);
if (before.length === 0) talk.begin();

const turns = before.length > 0 ? ["Great, thanks, bye"] : ["A taxi to 12 Elm Street, please, as soon as possible", "In five minutes", "Yes, please"];
for (const text of turns) {
  do await sleep(200); while (talk.state.thought !== null || talk.state.runs.length > 0);
  show("caller", text);
  talk.said(text);
}
do await sleep(200); while (talk.state.thought !== null);
await talk.end();
rmSync(file);
