/** All conversations by name. A name says everything: the same one always gives the same recording. */
import { people } from "./agents.ts";
import type { Person } from "./agents.ts";
import { cases } from "./cases.ts";
import { recordPart } from "./parts.ts";
import type { Part, PartHeld } from "./parts.ts";
import { mark, random, setupOf, worldOf } from "./random.ts";
import { Made } from "./stand.ts";
import type { Library } from "./stand.ts";
import type { Agent, Held, Json, Report, Setup } from "./types.ts";
import { hold } from "./world.ts";
import type { Output, Running, World } from "./world.ts";

export type Recorded = Held | PartHeld;
const personOf = (name: string): Agent & Person => people.find((p) => p.name === name)!;

/** What can happen at any moment of a conversation. */
const intrudersOf = ({ tells, speaks = ["en"] }: Person): Readonly<Record<string, readonly (Report | ((world: Running) => Report | undefined))[]>> => ({
  told: [{ kind: "tell", fact: tells[0]![0], to: tells[0]![1] }], language: [{ kind: "speak", language: speaks[0]! }],
  speaking: [{ kind: "speaking" }, { kind: "said", text: "Hold on" }], silent: [{ kind: "speaking" }], maybe: [{ kind: "maybe", text: "Yes" }], taps: [{ kind: "said", text: "Yes" }],
  yes: [{ kind: "press", yes: true }], no: [{ kind: "press", yes: false }], dropped: [{ kind: "interrupted" }], left: [{ kind: "gone", atOnce: false }], cutoff: [{ kind: "gone", atOnce: true }],
  finish: [{ kind: "finish", text: "Our time is up. Goodbye." }], broken: [{ kind: "unstored" }],
  heard: [(world) => { const last = world.said.at(-1); return last && { kind: "heard", id: last.id }; }], cut: [(world) => { const last = world.said.at(-1); return last && { kind: "cut", id: last.id, text: last.text.slice(0, 7) }; }],
});
const kindsOf = Object.keys(intrudersOf(people[0]!));
const outputs: readonly Output[] = [{ kind: "page", delay: 0 }, { kind: "line", speed: 40, lag: 0 }, { kind: "page", delay: 5 }, { kind: "line", speed: 40, lag: 90 }];

/** A conversation in which everything goes well. */
function calm(person: Agent & Person, plan: number, name: string): { setup: Setup; world: World } {
  const n = people.indexOf(person) + plan;
  const { plans, says, answers, kinds, given, watches } = person;
  const setup: Setup = {
    agent: person.name, id: name, stores: n % 2 === 0, timeZone: n % 3 === 0 ? "Europe/Berlin" : "America/New_York", ...(n % 4 !== 2 && { pace: { first: 1500, again: 6000, limit: 15_000, quiet: 9000, nudges: 2, watch: 2000 } }),
    ...(given.length > 0 && { given: given.at(-1)! }),
  };
  const user = plans[plan]!.flatMap((text, i): World["user"][number][] => {
    const at = 5000 + i * 7000;
    if (text === "+" || text === "-") return [{ at, do: { kind: "press", yes: text === "+" } }];
    return [{ at: at - 900, do: { kind: "speaking" } }, ...(i % 2 === 0 ? [{ at: at - 300, do: { kind: "maybe", text } } as const] : []), { at, do: { kind: "said", text } }];
  });
  const notes = new Map(says.map(([text, note]) => [text, note]));
  let calls = 0;
  const world: World = {
    start: Date.UTC(2027, 0, 13, 15, 20), until: user.at(-1)!.at + 45_000, user, output: outputs[n % 4]!, ...(kinds && { kinds }), ...(setup.stores && { store: { delay: () => 25 } }),
    cues: [{ on: ({ kind }) => kind === "leave", after: 900, do: [{ kind: "gone", atOnce: false }] }, { on: ({ kind }) => kind === "handoff", after: 5, do: [{ kind: "gone", atOnce: true }] }],
    reply(request) {
      const last = request.messages.findLast((m: any) => m.who === "person")?.text ?? "";
      const note = notes.get(last);
      return { text: `${["All right. ", "Let me see. Okay. ", "Sure, one thing after the other. "][calls++ % 3]}${note === undefined ? "" : mark + JSON.stringify(note)}`, first: 350, step: 40, size: 30, end: "ok" };
    },
    read: ({ exchange }) => ({ delay: 200, text: /^(Yes|Si|Oui|Ja|はい)/.test(exchange.reply) ? "yes" : "other" }),
    watch: ({ lookout }) => ({ delay: 300, text: watches !== undefined && /gas/.test(lookout.exchange.reply) ? '{"gas": true}' : /outside/.test(lookout.exchange.reply) ? '{"out": true}' : "{}" }),
    work: (tool) => ({ delay: 700, answer: answers[tool]?.[0] ?? {} }),
  };
  return { setup, world };
}

/** Continues on another server with what was stored. */
async function goOn(name: string, made: Made, person: Agent & Person, setup: Setup, first: Running, seed: number): Promise<Held> {
  const dice = random(seed);
  const log = JSON.parse(JSON.stringify(setup.stores ? first.talk.log.slice(0, first.stored) : first.talk.log)) as Json[];
  // The clock of the other server can be behind.
  const start = first.now + (dice.chance(0.1) ? -4000 : dice.chance(0.2) ? 1_200_000 : dice.below(30_000));
  return hold(name, made, setup, worldOf(dice, person, setup, start, { trouble: seed % 2 }), [{ kind: "resume", log }, ...(dice.chance(0.6) ? [{ kind: "interrupted" } as const] : [])]);
}

/** `begins` is called when what comes before a resumed conversation is over, because that isn't in its recording. */
export async function record(library: Library, name: string, begins: () => unknown = () => {}): Promise<Recorded> {
  const [kind = "", agent = "", ...rest] = name.split("/");
  if (kind === "voice" || kind === "journal" || kind === "fallback") return recordPart(library, kind as Part, Number(agent));
  let held: Held & { running?: Running };
  if (kind === "case") {
    const { agent: whose, setup: more, world, first, before } = cases[agent]!;
    const made = new Made(library, personOf(whose)), setup: Setup = { agent: whose, id: name, stores: false, ...more };
    if (before === undefined) held = await hold(name, made, setup, world(), first?.());
    else {
      const { running } = await hold(name, made, setup, before());
      await begins();
      held = await hold(name, made, setup, { ...world(), start: running.now + 5000 }, [{ kind: "resume", log: JSON.parse(JSON.stringify(running.talk.log)) as Json[] }]);
    }
  } else {
    const person = personOf(agent), made = new Made(library, person);
    const a = Number(rest[0]);
    const until = async (steps: number, setup: Setup, world: World): Promise<Running> => {
      const { running } = await hold(name, made, setup, { ...world, steps });
      await begins();
      return running;
    };
    if (kind === "calm") {
      const { setup, world } = calm(person, a, name);
      held = rest.length === 1 ? await hold(name, made, setup, world)
        : rest[1] === "resume" ? await goOn(name, made, person, setup, await until(Number(rest[2]), setup, world), 31 * Number(rest[2]) + a)
        : await hold(name, made, setup, { ...world, extra: { after: Number(rest[1]), do: intrudersOf(person)[rest[2]!]! } });
    } else {
      const dice = random(a * 7919 + people.indexOf(person) * 101 + 3);
      const { setup, start } = setupOf(dice, person, name);
      const world = worldOf(dice, person, setup, start, { trouble: a % 3 });
      held = kind === "random" ? await hold(name, made, setup, world) : await goOn(name, made, person, setup, await until(5 + ((a * 37) % 170), setup, world), a);
    }
  }
  const { running: _, ...whole } = held;
  return whole;
}

/** The names of all conversations of the large set. Those with something extra at a certain moment need the number of steps. */
export async function* names(library: Library): AsyncGenerator<string> {
  for (const name of Object.keys(cases)) yield `case/${name}`;
  for (const { name, plans } of people) for (let plan = 0; plan < plans.length; plan++) {
    const base = `calm/${name}/${plan}`;
    yield base;
    const { steps } = await record(library, base);
    for (let k = 1; k < steps.length; k++) {
      yield `${base}/${k}/${kindsOf[k % kindsOf.length]}`;
      if (k % 2 === 0) yield `${base}/${k}/${kindsOf[(k * 5 + plan) % kindsOf.length]}`;
      if (k % 3 === 0) yield `${base}/resume/${k}`;
    }
  }
  for (const { name } of people) for (let seed = 0; seed < 220; seed++) {
    yield `random/${name}/${seed}`;
    if (seed % 2 === 0) yield `resumed/${name}/${seed}`;
  }
  for (const part of ["voice", "journal", "fallback"]) for (let seed = 0; seed < 300; seed++) yield `${part}/${seed}`;
}
