/** Makes up conversations. The same seed always gives the same one. */
import type { Person } from "./agents.ts";
import type { Agent, Json, Report, Setup } from "./types.ts";
import type { Cue, Output, Running, Script, World } from "./world.ts";

export const random = (seed: number) => {
  let x = seed;
  const next = (): number => {
    x = (x + 0x6d2b79f5) | 0;
    let t = Math.imul(x ^ (x >>> 15), 1 | x);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    chance: (p: number): boolean => next() < p,
    below: (n: number): number => Math.floor(next() * n),
    one: <T>(xs: readonly T[]): T => xs[Math.floor(next() * xs.length)]!,
  };
};
export type Dice = ReturnType<typeof random>;

export const mark = "<decorum-note>";
const utc = (time: string): number => Date.parse(`${time}Z`);
/** Shortly before clocks change, before midnight, and somewhere in between. */
const starts: readonly (readonly [zone: string | undefined, start: number])[] = [
  ["America/New_York", utc("2027-03-14T06:52:00")], ["America/New_York", utc("2026-11-01T05:50:00")], ["Europe/Berlin", utc("2027-03-28T00:55:00")], ["Europe/Berlin", utc("2026-12-31T22:57:00")],
  ["Asia/Tokyo", utc("2027-01-13T14:56:00")], ["Asia/Kolkata", utc("2027-02-28T18:20:00")], ["Australia/Lord_Howe", utc("2027-04-03T14:54:00")], ["Pacific/Chatham", utc("2027-01-13T10:05:00")], ["UTC", utc("2028-02-29T23:51:00")],
  [undefined, utc("2027-01-13T15:20:00")], [undefined, utc("2027-07-04T03:58:00")],
];
const voice = { first: 1500, again: 6000, limit: 15_000, quiet: 9000, nudges: 2, watch: 2000 };
const quick = { first: 300, again: 800, limit: 2500, quiet: 3000, nudges: 1, watch: 400 };

export function setupOf(dice: Dice, { name, given, speaks, without }: Agent & Person, id: string): { setup: Setup; start: number } {
  const [timeZone, start] = dice.one(starts);
  const setup: Setup = {
    agent: name, id, stores: dice.chance(0.5),
    ...(dice.chance(0.7) && { pace: dice.chance(0.8) ? voice : quick }),
    ...(timeZone !== undefined && { timeZone }), ...(dice.chance(0.15) && { today: dice.one(["2026-12-22", "2027-03-28T18:05", "2028-02-29T00:00"]) }),
    ...(speaks !== undefined && dice.chance(0.4) && { language: dice.one(speaks) }), ...(dice.chance(0.08) && { opening: "Good to hear you." }), ...(without !== undefined && dice.chance(0.12) && { without: dice.one(without) }),
    ...(given.length > 0 && { given: dice.one(given) }), ...(dice.chance(0.2) && { reader: true }), ...(dice.chance(0.2) && { watcher: true }), ...(dice.chance(0.04) && { watches: false }),
  };
  return { setup, start };
}

const isYes = (text: string): boolean => /^(Yes|Si|Oui|Ja|はい)/.test(text);

export interface Taste {
  /** How often something goes wrong. */
  readonly trouble: number;
}

export function worldOf(dice: Dice, person: Agent & Person, setup: Setup, start: number, { trouble }: Taste): World {
  const { says, plans, notes, words, tells, answers, kinds, speaks, watches = ["{}"] } = person;
  const good = new Map(says.map(([text, note]) => [text, note]));
  const silly = dice.one([0, 0.15, 0.4]);
  const user: { at: number; do: World["user"][number]["do"] }[] = [];
  let at = 300 + dice.below(4000);
  const add = (what: World["user"][number]["do"]): void => void user.push({ at, do: what });
  const plan: string[] = dice.chance(0.6) ? [...dice.one(plans), ...(dice.chance(0.5) ? dice.one(plans) : [])] : [];
  const patient = setup.pace === undefined;
  const ids = (world: Running): number | undefined => dice.one([undefined, world.said.at(-1)?.id, world.said.at(-1)?.id, world.said.at(-3)?.id, 999]);
  for (let i = 0; i < plan.length + 1 + dice.below(plan.length > 0 ? 4 : 10); i++) {
    const planned = plan[i];
    if (planned !== undefined) at += 2500 + dice.below(4000);
    if (planned === "+" || planned === "-") add({ kind: "press", yes: planned === "+" });
    else if (planned === undefined && dice.chance(0.2)) {
      const yes = dice.chance(0.8), old = dice.chance(0.2);
      add((world) => { const id = old ? ids(world) : undefined; return { kind: "press", yes, ...(id !== undefined && { id }) }; });
    }
    else if (dice.chance(0.07) && tells.length > 0) { const [fact, to] = dice.one(tells); add({ kind: "tell", fact, to }); }
    else if (dice.chance(0.06) && speaks !== undefined) add({ kind: "speak", language: dice.one(speaks) });
    else if (dice.chance(0.03 * trouble)) add({ kind: "interrupted" });
    else if (dice.chance(0.03 * trouble)) add((world) => { const last = world.said.at(-1); return last && { kind: "cut", id: last.id, text: last.text.slice(0, 5) }; });
    else if (dice.chance(0.03 * trouble)) add((world) => ({ kind: "heard", id: ids(world) ?? 1 }));
    else {
      const text = planned ?? (dice.chance(0.3) ? dice.one(says.filter(([t]) => isYes(t)).concat(says.slice(0, 1))) : dice.one(says))[0];
      if (dice.chance(0.6)) { add({ kind: "speaking" }); at += 100 + dice.below(1500); }
      if (dice.chance(0.35)) {
        add({ kind: "maybe", text: dice.chance(0.7) ? text : [...text].slice(0, 9).join("") });
        at += 50 + dice.below(1200);
        if (dice.chance(0.2)) { add({ kind: "maybe", text }); at += 50 + dice.below(600); }
      }
      const key = dice.chance(0.2) ? `m${i}` : undefined, seen = dice.chance(0.25);
      if (!dice.chance(0.04)) add((world) => { const id = seen ? ids(world) : undefined; return { kind: "said", text, ...(id !== undefined && { seen: id }), ...(key !== undefined && { key }) }; });
    }
    at += dice.chance(0.15) ? dice.below(400) : patient && dice.chance(0.06) ? 11 * 60_000 + dice.below(3 * 3_600_000) : 800 + dice.below(8000);
  }
  if (dice.chance(0.2)) { add({ kind: "finish", text: "Our time is up. Goodbye." }); at += dice.below(5000); }
  if (dice.chance(0.45)) { add({ kind: "gone", atOnce: dice.chance(0.2) }); if (dice.chance(0.15)) { at += dice.below(3000); add({ kind: "gone", atOnce: dice.chance(0.5) }); } }

  const speed = dice.one([15, 30, 60]);
  const output: Output = dice.chance(0.03) ? { kind: "deaf" } : dice.one<Output>([{ kind: "page", delay: 0 }, { kind: "page", delay: 3 }, { kind: "page", delay: 200 }, { kind: "line", speed, lag: 0 }, { kind: "line", speed, lag: 0 }, { kind: "line", speed, lag: 1 + dice.below(400) }]);
  const cues: Cue[] = [
    // Somebody hangs up once the agent has said goodbye.
    { on: ({ kind }) => kind === "leave", after: 5 + dice.below(4000), do: [{ kind: "gone", atOnce: false }] },
    { on: ({ kind }) => kind === "handoff", after: 5, do: [{ kind: "gone", atOnce: true }] },
  ];
  const fails = (kind: string, p: number): void => {
    if (dice.chance(p)) for (let i = 0; i < 1 + dice.below(3); i++) cues.push({ on: (e) => e.kind === kind, nth: 1 + dice.below(kind === "say" ? 14 : 4), do: [{ kind: "broke", reason: "the line is dead" }] });
  };
  if (trouble > 1) { fails("say", 0.7); fails("close", 0.1); fails("hush", 0.15); fails("handoff", 0.3); fails("leave", 0.3); }
  // The application does something of its own while it's told about a step.
  if (dice.chance(0.06 * trouble)) {
    const what: Report = dice.one<Report>([{ kind: "finish", text: "That was it." }, { kind: "speaking" }, { kind: "gone", atOnce: false }, ...(tells.length > 0 ? [{ kind: "tell", fact: tells[0]![0], to: tells[0]![1] } as const] : [])]);
    cues.push({ on: ({ kind }) => kind === "record", nth: 3 + dice.below(30), do: [what] });
  }
  if (dice.chance(0.2)) cues.push({ on: ({ kind }) => kind === "say", nth: 2 + dice.below(6), after: 1 + dice.below(500), do: [{ kind: "speaking" }] });

  const noted = (note: Json | undefined): string => (note === undefined ? "" : mark + (typeof note === "string" ? note : JSON.stringify(note)));
  const lost = trouble > 1 && setup.stores && dice.chance(0.4) ? 4 + dice.below(90) : undefined;
  const slow = 5 + dice.below(400);
  const bad = 0.04 * (1 + trouble);
  const lateness = dice.one([0, 0, 1, 30, -1]); // Some timers fire a little too early.
  return {
    start, until: at + 90_000, user, cues, output, ...(kinds && { kinds }),
    ...(setup.stores && { store: { delay: () => (dice.chance(0.05) ? 3000 : dice.below(slow)), ...(lost !== undefined && { lostAt: lost }) } }),
    late: () => (dice.chance(0.02) ? 2000 : lateness <= 0 ? lateness : dice.below(lateness + 1)),
    aborted: dice.one(["threw", "threw", "late", "never"]), stubborn: dice.chance(0.15),
    reply(request): Script {
      const last = request.messages.findLast((m: any) => m.who === "person")?.text ?? "";
      const right = !dice.chance(silly);
      const note = right ? good.get(last) : dice.chance(0.93) ? dice.one(notes) : undefined;
      let text = Array.from({ length: dice.below(4) }, () => dice.one(words)).join("") + noted(note);
      if (dice.chance(0.05)) text = `${dice.one(["", "\n"])}<think>They want {something}.\n${dice.chance(0.2) ? "" : "</think>\n"}${text}`;
      if (dice.chance(0.03)) text = "";
      const end = dice.chance(bad) ? dice.one(["fail", "fail", "decline", "hang"] as const) : "ok";
      return { text: end === "ok" ? text : [...text].slice(0, dice.below(60)).join(""), first: dice.chance(0.05) ? 14_000 + dice.below(4000) : 80 + dice.below(1500), step: 1 + dice.below(60), size: dice.one([3, 12, 40, 400]), end };
    },
    read({ exchange }) {
      const delay = 40 + dice.below(900);
      if (dice.chance(bad * 2)) return { delay, text: null, end: dice.one([undefined, undefined, "decline", "hang"] as const) as "decline" };
      return { delay, text: dice.chance(0.2) ? dice.one(["yes", "No.", "other", "<think>hm</think>yes", "maybe", "", "Yes!"]) : isYes(exchange.reply) ? "yes" : /^N/.test(exchange.reply) ? "no" : "other" };
    },
    watch() {
      const delay = 40 + dice.below(dice.chance(0.1) ? 6000 : 900);
      return dice.chance(bad * 2) ? { delay, text: null, ...(dice.chance(0.1) && { end: "hang" as const }) } : { delay, text: dice.one(watches) };
    },
    work(tool) {
      const delay = dice.chance(0.1) ? dice.below(20_000) : dice.below(2000);
      const all = answers[tool] ?? [{}];
      if (dice.chance(bad * 1.5)) return { delay, threw: "no connection", hangs: dice.chance(0.2) };
      return { delay, answer: dice.chance(0.6) ? all[0]! : dice.one(all) };
    },
  };
}
