import { bye, type Case, failing, list, moves, type On, wants } from "./cases.ts";
import type { Answer, Callee, Line, LineOptions, Play } from "./twilio.ts";

/* Calls that nobody has written down one by one: the same call with something happening at every moment, and calls that are made
 * up from random numbers. */

const person = "+13125550123";
const other = "+13125550124";

/* Something happens at every moment of a call. */

/** Calls in which the time matters. Each one takes `length` milliseconds if nothing happens. */
const bases: readonly (Omit<Case, "run"> & { readonly length: number; readonly run: (line: On) => Promise<void> })[] = [
  {
    name: "a question and a yes", agent: "asking", length: 11_000,
    play: { read: "yes", script: [{ note: { want: "pay", facts: [{ fact: "amount", value: "50", quote: "fifty" }] } }, { say: "Anything else?" }, { say: "I see." }, bye] },
    run: async (line) => {
      await line.ring(1000);
      await line.says("Pay fifty", 4000);
      await line.says("Yes", 6000);
    },
  },
  {
    name: "a transfer that is accepted", agent: "connecting", length: 14_000, line: { callees: { [person]: { when: "answers", presses: ["1"], talks: 4000 } } },
    play: { script: [wants("connect"), { say: "Nobody is there." }, { say: "I see." }, bye], tools: { connect: moves(person, { accept: true, announce: "Hi." }) } },
    run: async (line) => {
      await line.ring(1000);
      await line.says("A person", 13_000);
    },
  },
  {
    name: "a transfer that nobody takes", agent: "connecting", length: 14_000, line: { callees: { [person]: { when: "busy" } } },
    play: { script: [wants("connect"), { say: "Nobody is there." }, { say: "I see." }, bye], tools: { connect: { ...moves(person), after: 400 } } },
    run: async (line) => {
      await line.ring(1000);
      await line.says("A person", 9000);
      await line.says("Bye", 4000);
    },
  },
  {
    name: "a person who takes over", agent: "human", length: 9000, phone: { person: { to: person, ring: 5 } }, line: { callees: { [person]: { when: "no-answer" } } },
    play: { script: [{ say: "One moment.", note: { human: true } }] },
    run: async (line) => {
      await line.ring(1000);
      await line.says("A person", 8000);
    },
  },
  {
    name: "an act that takes three seconds", agent: "locker", length: 9000,
    play: { script: [wants("lock"), { say: "Anything else?" }, bye, bye], tools: { lock: { value: {}, after: 3000 } } },
    run: async (line) => {
      await line.ring(1000);
      await line.says("Lock it", 6000);
      await line.says("Bye", 2000);
    },
  },
  {
    name: "a call that reaches its time limit", agent: "bilingual", length: 9000, phone: { minutes: 0.1, languages: [{ code: "en-US" }, { code: "es-US" }], goodbye: { en: "Our time is up.", es: "Se acabó." } },
    play: { script: [{ say: "Claro.", note: { language: "es" }, after: 200, between: 200 }, { say: "Hm?" }, { say: "Hm?" }] },
    run: async (line) => {
      await line.ring(1000);
      await line.says("¿Español?", 8000);
    },
  },
];

type Event = (line: On) => unknown;
/** What can happen. The server that has crashed takes its WebSockets with it. */
const events: Readonly<Record<string, Event>> = {
  "the caller hangs up": (line) => line.call.hangsUp(),
  "the caller hangs up, and the status comes first": (line) => line.call.hangsUp({ reports: ["status", "action"] }),
  "the connection breaks": (line) => line.call.drops(),
  "the server crashes": (line) => crash(line),
  "the server crashes, and the caller hangs up": (line) => {
    line.stage.restart();
    return line.call.hangsUp();
  },
  "the caller interrupts": (line) => line.call.says("Wait"),
  "the caller presses 1": (line) => line.call.presses("1"),
  "a noise": (line) => line.call.session?.interrupt(),
};

function crash(line: On): void {
  line.stage.restart();
  line.call.drops();
}

const every = 250;

export function* sweeps(): Generator<Case> {
  for (const { length, run, ...base } of bases) {
    for (let time = every; time < length; time += every) {
      for (const [what, event] of Object.entries(events)) {
        yield { ...base, name: `${base.name}: ${what} after ${time} ms`, run: async (line) => {
          line.stage.sleep(time).then(() => event(line));
          await run(line);
          await line.pass(8000);
          await line.hangsUp();
        } };
      }
      for (const outage of [300, 1e9]) {
        yield { ...base, name: `${base.name}: the store goes down after ${time} ms, ${outage === 300 ? "but not for long" : "for good"}`, play: { ...base.play, ...failing(time, time + outage) }, run: async (line) => {
          await run(line);
          await line.pass(8000);
          await line.hangsUp();
        } };
      }
    }
  }
}

/* Random calls. */

/** Random numbers that are always the same for the same seed (mulberry32). */
export function dice(seed: number) {
  let state = seed;
  const next = (): number => {
    state = (state + 0x6d2b79f5) | 0;
    let x = Math.imul(state ^ (state >>> 15), 1 | state);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 2 ** 32;
  };
  const below = (n: number): number => Math.floor(next() * n);
  return { next, below, chance: (p: number): boolean => next() < p, pick: <T>(all: readonly T[]): T => all[below(all.length)]! };
}
export type Dice = ReturnType<typeof dice>;

/** What the caller may say and the model may note, for each agent. */
const talks: Readonly<Record<string, readonly unknown[]>> = {
  greeter: [],
  silent: [],
  notice: [],
  locker: [{ want: "lock" }, { want: "lock" }],
  again: [{ want: "lock" }],
  asking: [{ want: "pay", facts: [{ fact: "amount", value: "50" }] }, { want: "pay" }, { facts: [{ fact: "amount", value: "12" }] }],
  button: [{ want: "pay" }],
  connecting: [{ want: "connect" }, { want: "connect" }],
  two: [{ want: ["first", "second"] }, { want: "second" }],
  both: [{ want: ["connect", "lock"] }, { want: "connect" }],
  patient: [{ want: ["connect", "lock"] }, { want: "connect" }],
  looking: [{ want: "hours" }],
  human: [{ human: true }],
  knowing: [],
  bilingual: [{ language: "es" }, { language: "en" }],
  plumber: [
    { want: "visit", facts: [{ fact: "problem", value: "a dripping tap" }, { fact: "address", value: "4 Mill Road" }] },
    { facts: [{ fact: "time", value: "Thursday at 10 AM" }] }, { want: "connect", facts: [{ fact: "problem", value: "a burst pipe" }] },
  ],
};
const texts = ["Yes", "No", "Hello?", "Pay fifty, at 4 Mill Road", "Thursday is fine", "A person, please", "Bye", "Español", "Uh huh", "5, 5", "I have a very long story to tell you today", ""];
const sayings = ["Hm?", "All right.", "We open at nine. On all days.", "5, 5. Is that right?", "Dr. Li & Sons <b>", "Claro que sí. ¿Algo más?", "One 👍 two."];

export function random(seed: number): Case {
  const d = dice(seed);
  const { below, chance, pick } = d;
  const agent = pick(Object.keys(talks));
  const speaks = agent === "bilingual";
  const callee = (): Callee => ({
    when: pick(["answers", "answers", "answers", "hangs up", "busy", "no-answer", "failed"] as const),
    presses: pick([[], ["1"], ["1"], ["2"]]), talks: below(8000),
  });
  const line = (from = `+131255501${String(below(100)).padStart(2, "0")}`): LineOptions => ({
    from: chance(0.1) ? "anonymous" : from, speed: pick([20, 60, 60, 110]), reports: pick(["whole", "whole", "words", "total", "bare", "late", "never"] as const),
    twiceHeard: chance(0.7), callees: { [person]: callee(), [other]: callee() },
    ...(chance(0.15) && { repeats: pick([0, 200, 5000]) }), ...(chance(0.1) && { lag: below(1500) }), ...(chance(0.2) && { pause: below(2500) }),
    ...(chance(0.1) && { full: true }), ...(chance(0.1) && { forwardedFrom: pick([person, other]) }),
  });
  return {
    name: `random call ${seed}`, agent,
    phone: {
      ...(chance(0.2) && { minutes: pick([0.05, 0.1, 0.25]) }), ...(chance(0.2) && { voicemail: undefined }), ...(chance(0.1) && { hints: ["Li & Sons"] }),
      ...(agent === "human" && { person: { to: person, ...(chance(0.5) && { accept: true }), ...(chance(0.5) && { announce: "They need help." }) } }),
      ...(speaks && { languages: pick([[{ code: "en-US" }, { code: "es-US", voice: "abc" }], [{ code: "es-MX" }, { code: "en-GB" }], [{ code: "multi" }]]), goodbye: { en: "Time is up.", es: "Se acabó." } }),
    },
    app: { onEnd: true, ...(chance(0.3) && { start: true as const }), ...(chance(0.05) && { onError: false as const }) },
    line: line(),
    play: playOf(d, agent),
    run: async (on) => {
      const calls = [on.call];
      void on.call.ring();
      await on.pass(below(3000));
      for (let i = 2 + below(9); i > 0; i--) {
        const call = pick(calls);
        await act(d, on, call, () => {
          if (calls.length < 3) calls.push(on.other(line(chance(0.3) ? person : undefined)));
          void calls.at(-1)!.ring();
        });
        await on.pass(chance(0.15) ? 0 : below(chance(0.1) ? 40_000 : 3000));
      }
      await on.pass(below(30_000));
      for (const call of calls) void call.hangsUp({ reports: pick([["action", "status"], ["status", "action"], ["status"], ["action"]] as const) });
      await on.pass(60_000);
    },
  };
}

function act({ below, chance, pick }: Dice, on: On, call: On["call"], another: () => void): unknown {
  const what = below(20);
  if (what < 8) return void call.says(pick(texts), { quietly: chance(0.2) });
  if (what < 10) return void call.presses(pick(["1", "1", "2", "471", "5#", "#", "1#", "*"]), pick([100, 400, 1200]));
  if (what === 10) return call.drops(chance(0.3));
  if (what === 11) return void call.hangsUp({ reports: pick([["action", "status"], ["status", "action"], ["status"], ["action"]] as const) });
  if (what === 12) return crash(on);
  if (what === 13) return on.stage.start();
  if (what === 14) return another();
  if (what === 15) return on.stage.tell(call.sid, pick(["customer", "costumer"]), pick(["Ada", undefined, { name: "Ada" }]));
  if (what === 16) return call.session?.interrupt();
  if (what === 17) return call.session?.tell(pick<unknown>([{ type: "error", description: "Too slow" }, { type: "prompt", voicePrompt: "I", last: false }, { type: "info", name: "tokensPlayed", value: "5" }, { type: "interrupt", utteranceUntilInterrupt: "Hello." }, 7]));
  if (what === 18) return void on.stage.post(on.stage.server, "https://example.com/phone/status", { CallSid: call.sid, CallStatus: pick(["in-progress", "completed"]) });
}

function playOf({ next, below, chance, pick }: Dice, agent: string): Play {
  const notes = talks[agent]!;
  const seldom = (one: Answer): Answer => ({ ...(chance(0.06) ? { error: "it is down" } : chance(0.02) ? { never: true as const } : one), ...(chance(0.3) && { after: below(4000) }) });
  const script = Array.from({ length: 40 }, (_, i): Line => ({
    ...(chance(0.6) && { say: chance(0.5) ? pick(sayings) : [pick(sayings), " ", pick(sayings)] }),
    ...(chance(i < 2 ? 0.8 : 0.4) && notes.length > 0 ? { note: pick(notes) } : chance(0.08) && { note: { bye: "bye" } }),
    ...(chance(0.4) && { after: below(2500) }), ...(chance(0.2) && { between: below(800) }), ...(chance(0.06) && { fail: true }), ...(chance(0.01) && { decline: true }),
  }));
  const transfer = (to: string): Answer => moves(to, {
    ...(chance(0.4) && { accept: chance(0.7) || "Press \"1\"." }), ...(chance(0.4) && { announce: "A call <now>." }), ...(chance(0.3) && { ring: 1 + below(20) }), ...(chance(0.2) && { callerId: "+13125550199" }),
  });
  const refusal: Answer = { value: { no: { reason: "it is closed" } } };
  const tools: Record<string, Answer[]> = {
    hours: [{ value: "from nine to five" }], lock: [{ value: {} }], pay: [{ value: {} }, refusal], alert: [{ value: {} }], visit: [{ value: {} }], times: [list("Tuesday at 8 AM", "Thursday at 10 AM")],
    connect: [transfer(person), transfer(person), refusal], first: [transfer(person)], second: [transfer(other)],
  };
  const trouble = chance(0.25) ? pick([0.05, 0.3]) : 0;
  const store = () => (next() < trouble ? { error: "the store is down", after: below(300) } : undefined);
  return {
    script, read: pick(["yes", "yes", "yes", "no", "other"]),
    tools: Object.fromEntries(Object.entries(tools).map(([name, answers]) => [name, () => seldom(pick(answers))])),
    start: seldom({ value: pick<unknown>([{}, { opening: "Good evening." }, { language: "es" }, { given: { customer: "Ada" } }, { given: { nobody: 1 } }, { without: ["lock"] }, { reject: "busy" }]) }),
    onEnd: seldom({}), onMessage: () => seldom({}),
    store: { append: store, load: store, create: store },
    ...(chance(0.2) && { signing: below(400) }),
  };
}
