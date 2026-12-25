import assert from "node:assert/strict";
import { test } from "node:test";
import * as core from "../src/core/index.ts";
import { act, type Agent, agent, ask, choices, type Entry, type Line, lookup, number, pick, type Request, say, ScriptedModel, watch } from "../src/index.ts";
import { random } from "./random.ts";
import { Stage } from "./stage.ts";

/*
 * Random conversations that the user leaves at any moment: while they or the agent speak, while the model writes, while a yes
 * is read, during a lookup, an act or a transfer, or before the opening was heard. The model, the reader and the app's code can
 * be slow or fail, and sometimes another server takes over.
 *
 * SEED=7 node --test test/leaving.test.ts        repeats one conversation and prints it
 * SEEDS=10000 FROM=1 node --test test/leaving.test.ts   tries more seeds
 */

const seeds = process.env["SEED"]
  ? [Number(process.env["SEED"])]
  : Array.from({ length: Number(process.env["SEEDS"] ?? 400) }, (_, i) => i + Number(process.env["FROM"] ?? 1));

const stories = [
  ["A table for 4", "At eight please", "Yes. Bye!"], ["Tell them the oven smokes. Bye!"], ["Hello?", "There is a fire here!"],
  ["A table for 4", "Tell them the oven smokes", "At eight", "Yes please, thanks"], ["Connect me", "Tell them the oven smokes"], ["A table for 4, at eight", "No"],
];

/** A model that notes everything that the user has said and that isn't known yet. */
const listener = ({ prompt: { messages, situation } }: Request): Line => {
  const said = messages.filter(({ who }) => who === "person").map(({ text }) => text);
  const all = said.join(" ");
  const table = all.includes("for 4") && !/guests: 4|Done[^]*book/.test(situation);
  const oven = all.includes("oven") && !situation.includes("matter: ");
  const eight = all.includes("eight") && situation.includes("choices") && !/time: at eight|Done[^]*book/.test(situation);
  return {
    say: "All right, let me see what I can do about that for you.",
    note: {
      want: [...(table ? ["book"] : []), ...(oven ? ["message"] : []), ...(said.at(-1) === "Connect me" ? ["connect"] : [])],
      facts: [
        ...(table ? [{ fact: "guests", value: "4", quote: "4" }] : []), ...(eight ? [{ fact: "time", value: "at eight", quote: "eight" }] : []),
        ...(oven ? [{ fact: "matter", value: "the oven smokes", quote: "the oven smokes" }] : []),
      ],
    },
  };
};

/** Plays a conversation that the user leaves, and returns how many acts finished after that. */
async function leaving(seed: number): Promise<number> {
  const dice = random(seed);
  const story = dice.one(stories);
  const slow = { lookup: dice.one([0, 300, 3000]), work: dice.one([0, 800, 20_000]), reader: dice.one([0, 400, 2500]), watcher: dice.one([0, 400, 4000]), model: dice.one([0, 700, 2500]) };
  const failing = dice.one([0, 0, 0.25]);
  const done: string[] = [];
  const keys: string[] = [];
  const does = (what: string) => async (_: unknown, { key }: { key: string }) => {
    keys.push(key);
    await clock.sleep(slow.work);
    done.push(what);
  };
  const make = (): Agent => {
    const guests = ask("how many", { as: number });
    const times = lookup("the free times", { needs: { guests }, wait: "One second.", do: async () => { await clock.sleep(slow.lookup); return choices(["at six", "at eight"], (at) => at); } });
    const danger = watch("they are in danger");
    const book = act("book a table", { needs: { guests, time: pick("the time", { times }) }, confirm: "A table for {guests} {time}?", do: does("book"), done: "Booked." });
    const message = act("take a message", { needs: { matter: ask("what it is about"), name: ask("their name", { optional: true }) }, confirm: false, do: does("message") });
    const connect = act("connect them", { away: true, confirm: false, wait: "I'll connect you.", do: does("connect") });
    const leave = say("Leave the house now.", { needs: { danger } });
    const alarm = act("tell the owner", { needs: { danger }, confirm: false, do: does("alarm") });
    const cook = act("tell the cook", { needs: { book }, confirm: false, do: does("cook") });
    return agent({ role: "x", human: true, opening: "Hello, what can I do?", can: { book, message, connect }, always: { leave, alarm, cook } });
  };
  const fails = (): void => { if (dice.chance(failing)) throw new Error("it is down"); };
  const read = async ({ reply }: core.Exchange) => { await clock.sleep(slow.reader); fails(); return reply.startsWith("Yes") ? "yes" as const : reply === "No" ? "no" as const : "other" as const; };
  const look = async ({ exchange }: { exchange: core.Exchange }) => { await clock.sleep(slow.watcher); fails(); return { shows: { danger: exchange.reply.includes("fire") } }; };
  const script = Array(300).fill((request: Request): Line => ({ after: slow.model, ...(dice.chance(failing) ? { fail: true } : listener(request)) }));

  let down = false;
  let stage: Stage = new Stage(make(), { speed: dice.one([5, 40]), lag: dice.one([0, 200]), script, read, watch: look, options: { ready: async () => { if (down) throw new Error("another server has it"); } } });
  const { clock } = stage;
  await stage.begin();
  let there = true;
  const speaks = async (): Promise<void> => {
    await clock.sleep(2500);
    for (const text of story) {
      const steps = [() => stage.talk.speaking(), ...(dice.chance(0.5) ? [() => stage.talk.maybe(text)] : []), ...(dice.chance(0.2) ? [() => stage.talk.speaking()] : []), () => stage.talk.said(text)];
      for (const step of steps) {
        if (!there) return;
        step();
        await clock.sleep(dice.one([100, 300, 1000]));
      }
      await clock.sleep(dice.one([500, 6000, 12_000]));
    }
  };
  void speaks();
  await stage.pass(dice.below(40_000));
  if (stage.talk.ended) return 0;
  there = false;
  const last = stage.talk.log.findLast(({ event }) => event.kind === "maybe" || event.kind === "said")?.event as { text: string } | undefined;
  const left = stage.talk.log.length;
  const before = done.length;
  const ended = new Set<Stage>();
  const ends = (one: Stage): void => void one.talk.end().then(() => ended.add(one));
  ends(stage);
  let interrupted: string[] = [];
  if (dice.chance(0.35)) {
    await stage.pass(dice.below(12_000));
    if (!stage.state.over) {
      down = true;
      interrupted = stage.state.runs.map(({ fact }) => fact);
      const log = JSON.parse(JSON.stringify(stage.talk.log)) as Entry[];
      const model = new ScriptedModel(script, { sleep: clock.sleep, read, watch: look });
      stage = new Stage(make(), { log, options: { clock, model } });
      ends(stage);
    }
  }
  await clock.pass(30_000);
  assert.equal(stage.state.over, true, "the conversation is over after 30 seconds");
  await clock.pass(60_000);
  assert.ok(ended.has(stage), "`end()` has resolved");

  const { log, spec } = stage.talk;
  if (process.env["SEED"]) console.log(stage.transcript, log.slice(left).map(({ time, event }) => `${time - log[left]!.time} ${JSON.stringify(event)}`).join("\n"), done);
  assert.equal(new Set(keys).size, keys.length, "nothing is started twice");
  let state = core.makeState({});
  let agreed = false;
  for (const [i, { time, event }] of log.entries()) {
    state = core.step(spec, time, event, state);
    if (event.kind === "said" && event.plain !== "") agreed = event.text.startsWith("Yes") && (state.question ?? state.thought?.question ?? null) !== null;
    if (i >= left) assert.deepEqual(state.out.filter(({ kind }) => kind === "say" || kind === "handoff"), [], "nothing is said after the user has left");
  }
  const said = log.flatMap(({ event }) => (event.kind === "said" ? [event.text] : []));
  assert.ok(last === undefined || last.text === "" || said.includes(last.text), "the last partial transcript counts");
  // If something failed before the user left, they were told or asked again, so their words may not count.
  const failed = (...kinds: core.Event["kind"][]): boolean => failing > 0 && log.slice(0, left).some(({ event }) => kinds.includes(event.kind));
  const all = said.join(" ");
  const lost = (what: string): boolean => !done.includes(what) && !interrupted.includes(what);
  if (agreed && !failed("read", "lost")) assert.ok(!lost("book"), "what the user agreed to is done");
  if (all.includes("oven") && !failed("lost")) assert.ok(!lost("message"), "the user's message is taken");
  if (all.includes("fire") && !failed("sensed")) assert.ok(!lost("alarm"), "a danger is reported");
  if (done.includes("book")) assert.ok(all.includes("Yes"), "nothing is done without a yes");
  if (state.runs.length === 0 && done.includes("book") && slow.work < 20_000) assert.ok(!lost("cook") || interrupted.includes("book"), "the act that needs it is done too");
  return done.length - before;
}

test("whenever the user leaves, nothing more is said, and their last request is carried out once if its needs are met", async () => {
  const work = await Promise.all(seeds.map(async (seed) => {
    try {
      return await leaving(seed);
    } catch (error) {
      throw new Error(`it went wrong with SEED=${seed}`, { cause: error });
    }
  }));
  const busy = work.filter((n) => n > 0).length;
  if (seeds.length > 1) assert.ok(busy > seeds.length / 6, `only ${busy} had something left to do: this tests too little`);
});
