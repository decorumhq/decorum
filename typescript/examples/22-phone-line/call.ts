/*
 * A phone call in the terminal: `node examples/22-phone-line/call.ts`.
 *
 * You need a model, but no Twilio account, because the code in `twilio/` plays Twilio's part. Everything else is what
 * runs on a real number: the webhooks, their signatures, the relay and the transfer. Type what you want to say. You can
 * interrupt the agent at any time.
 */

import { createInterface } from "node:readline";
import { transcript } from "../../src/index.ts";
import { phone } from "../../src/twilio/index.ts";
import { checkKey, modelsFromEnv, setUp, whatFailed } from "../models.ts";
import makeAgent, { makeOffice } from "./agent.ts";
import { type Callee, FakeCall, type Sound } from "./twilio/index.ts";

const url = "https://example.com/phone";
const authToken = "the token of a pretend account";
const callees: Record<string, Callee> = {
  yes: { when: "answers", presses: "1" },
  voicemail: { when: "answers" }, // It picks up, but it can't press a key.
  busy: { when: "busy" },
  no: { when: "no-answer" },
};
const { DECORUM_ON_DUTY: onDuty = "no" } = process.env;

const { model, reader } = await setUp(modelsFromEnv);
await setUp(() => checkKey(model));

const office = makeOffice();
const handler = phone(makeAgent(office), {
  url, authToken, model, ...(reader && { reader }),
  voicemail: { greeting: "Brook Street Plumbing. Please leave a message after the tone.", onMessage: ({ seconds }) => console.log(`(A message of ${seconds} seconds.)`) },
  onEnd: ({ reason, talk }) => {
    console.log(`\nThe call is over: ${reason}. Booked: ${JSON.stringify(office.visits)}\n`);
    for (const { who, text } of transcript(talk.spec, talk.log)) console.log(`${who}: ${text}`);
  },
  onError: (error, where) => console.log(`(${whatFailed(error, where)})`),
});

const colors = { agent: 36, twilio: 33, callee: 35, caller: 0, "-": 90 };
const show = ({ at, who, text }: Sound) => {
  if (who !== "caller") console.log(`\u001b[${colors[who]}m${(at / 1000).toFixed(1).padStart(5)} s  ${who}: ${text}\u001b[0m`);
};

console.log(`Type what you say. A number presses keys, /drop breaks the connection, and /bye hangs up.
The plumber on duty: ${onDuty}. Set DECORUM_ON_DUTY to one of ${Object.keys(callees).join(", ")}.\n`);
const call = new FakeCall({ handler, url, authToken, callees: { [office.onDuty]: callees[onDuty] ?? callees["no"]! }, onSound: show });
const input = createInterface({ input: process.stdin });
input.on("line", (line) => {
  if (line === "/bye") void call.hangsUp();
  else if (line === "/drop") call.drops();
  else if (/^[\d*#]+$/.test(line)) void call.presses(line);
  else if (line.trim() !== "") void call.says(line);
});
input.on("close", () => void call.hangsUp());
await call.ring();
input.close();
