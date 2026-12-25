import type { Frozen } from "./frozen.ts";
import type { Random } from "./random.ts";
import { start } from "./world.ts";

export interface Entry {
  readonly time: number;
  readonly event: any;
}

const words = ["five", "six, please", "Yes!", "no", "I'm  Sam", "On Monday", "And what is that?", "+1 312 555 0100", "Ja, gern 👍", "It smells\nfunny", "4711"];
const spoken = ["Sure. ", "Which one? ", "It is done! ", " Let me see,", "and then\n", "👍"];

/** The first characters of a text, without half of an emoji at the end. */
export const startOf = (text: string, size: number): string => [...text].slice(0, size).join("");

/**
 * The log of a random conversation: only the engine, with users who interrupt, models that note nonsense, work that fails, and events that
 * come twice, late or never. The values have texts that can be told apart.
 */
export function wander({ core, text: { plain } }: Frozen, spec: any, r: Random, most: number): Entry[] {
  const log: Entry[] = [];
  let state = core.makeState({}), now = start + r.below(1000), alarm: number | null = null;
  const calls = new Set<number>(), watches = new Set<number>(), runs = new Map<number, any>();
  let mouth: { id: number; text: string; closed: boolean }[] = [];
  const cuts: object[] = [];
  const languages: string[] = spec.tongues.map(({ language }: any) => JSON.parse(language));

  const step = (event: any): void => {
    state = core.step(spec, now, event, state);
    log.push({ time: now, event });
    for (const o of state.out) {
      if (o.kind === "say") {
        const playing = mouth.find(({ id }) => id === o.id);
        if (playing) playing.text += o.text;
        else mouth.push({ id: o.id, text: o.text, closed: false });
      } else if (o.kind === "close") mouth.forEach((m) => m.id === o.id && (m.closed = true));
      else if (o.kind === "hush") mouth.splice(0).forEach((m, i) => cuts.push({ kind: "cut", id: m.id, text: i > 0 ? "" : startOf(m.text, r.below([...m.text].length + 1)) }));
      else if (o.kind === "forget") for (const open of [calls, watches]) open.delete(o.id);
      else if (o.kind === "watch") watches.add(o.id);
      else if (o.kind === "think") calls.add(o.id);
      else if (o.kind === "wake") alarm = o.time;
      else if (o.kind === "run") runs.set(o.id, o);
    }
  };

  const value = (x: unknown, said: string = String(x)) => core.makeValue({
    data: JSON.stringify(x), text: said, number: typeof x === "number" ? Math.round(x * 10_000) : null, also: languages.map((language) => ({ language: JSON.stringify(language), text: `${said} (${language})` })),
  });
  const valueOf = (f: any) => {
    if (f.how.kind === "pick") {
      const items = core.look(state.known, f.how.list)?.value.items ?? [];
      if (items.length > 0 && r.chance(0.9)) {
        const item = r.one<any>(items);
        return core.makeValue({ data: item.data, text: item.text, number: item.number, also: item.also });
      }
    }
    return r.one([() => value(r.one([1, 4, 30, 2.5])), () => value("2027-01-14", "Thursday, January 14, 2027"), () => value(r.one([true, false]), r.one(["yes", "no"])), () => value(r.one(["Sam", "Oak  Street 5"])), () => value({ id: 7, tags: ["a", "B"], at: null }, "number seven")])();
  };
  const theirs = (): string => r.chance(0.9) ? state.talk.findLast((t: any) => t.who === "person")?.plain ?? "" : "bogus";
  const noteOf = (f: any) => ({ fact: f.name, value: valueOf(f), quote: theirs() });
  const notes = () => {
    const lookups = spec.facts.filter((f: any) => core.factWork(f) !== null);
    return core.makeNotes({
      facts: [...spec.facts.filter((f: any) => core.factOpen(f) && r.chance(0.5)), ...(r.chance(0.1) ? [r.one(spec.facts)] : [])].map(noteOf),
      without: spec.facts.filter((f: any) => r.chance(f.optional !== null ? 0.2 : 0.02)).map(({ name }: any) => ({ fact: name, quote: theirs() })),
      want: spec.can.filter(() => r.chance(0.7 / spec.can.length)), drop: spec.can.filter(() => r.chance(0.03)), asked: r.chance(0.5) ? core.missing(spec, state) : [],
      suppose: r.chance(0.15) && lookups.length > 0 ? [{ fact: r.one<any>(lookups).name, given: spec.facts.filter((f: any) => core.factOpen(f)).map(noteOf) }] : [],
      wait: r.chance(0.05), human: r.chance(0.02), bye: r.chance(0.04) ? theirs() : null, faults: r.chance(0.05) ? ["That is not a date."] : [],
    });
  };

  /** What a model still does in each call. Usually it speaks, and then it notes something. */
  const plans = new Map<number, string[]>();
  const think = (call: number): void => {
    const plan = plans.get(call) ?? [...(r.chance(0.6) ? ["read"] : []), ...(r.chance(0.8) ? ["spoke"] : []), ...(r.chance(0.3) ? ["spoke"] : []), ...(r.chance(0.8) ? ["noted"] : []), ...(r.chance(0.1) ? ["spoke", "noted"] : [])];
    plans.set(call, plan);
    const next = plan.shift();
    if (next === "read") return step({ kind: "read", call, reading: r.one(["yes", "yes", "yes", "no", "other"]) });
    if (next === "spoke") return step({ kind: "spoke", call, text: r.one(spoken) });
    if (next === "noted") return step({ kind: "noted", call, notes: notes() });
    calls.delete(call);
    step(r.chance(0.1) ? { kind: "lost", call, declined: r.chance(0.2) } : { kind: "thought", call });
  };

  const work = (run: any): void => {
    runs.delete(run.id);
    const list = spec.facts.some((f: any) => f.how.kind === "pick" && f.how.list === run.fact);
    const items = ["at 6 PM", "at 8:30 PM"].map((x, i) => ({ data: JSON.stringify({ id: i, at: x }), text: x, number: null, also: value(x).also }));
    const found = list ? core.makeValue({ data: JSON.stringify({ "decorum:choices": items.map(({ data, text }) => ({ value: JSON.parse(data), text })) }), text: "at 6 PM, at 8:30 PM", items, note: r.one(["", "more tomorrow"]) }) : r.one([value(true, "yes"), valueOf({ how: {} }), value("A-1001"), core.valueNothing("")]);
    const outcome = r.chance(0.7) ? { kind: "ok", value: found } : r.chance(0.5) ? { kind: "broke", reason: "something went wrong" }
      : { kind: "no", reason: r.one(["it is too late", "nothing was found"]), tell: r.chance(0.3) ? "That did not work." : "", stale: r.chance(0.3) ? [r.one<any>(spec.facts).name] : [], free: r.chance(0.3) };
    step({ kind: "ran", run: run.id, outcome });
    if (r.chance(0.05)) step({ kind: "ran", run: run.id, outcome });
  };

  const person = (): void => {
    const { question } = state;
    if (question && r.chance(0.3)) return step({ kind: "pressed", yes: r.chance(0.8), turn: r.chance(0.9) ? question.turn : 0 });
    if (r.chance(0.2)) {
      const given = spec.facts.filter((f: any) => f.how.kind === "given");
      if (given.length > 0) return step({ kind: "told", fact: r.one<any>(given).name, value: r.chance(0.8) ? valueOf({ how: {} }) : null });
    }
    if (spec.language !== null && r.chance(0.2)) return step({ kind: "told", fact: spec.language, value: value(r.one(languages)) });
    if (!state.person && r.chance(0.4)) return step({ kind: "speaking" });
    const said = r.chance(0.08) ? r.one(["", " ", "👍", "?"]) : r.one(words);
    if (r.chance(0.2)) return step({ kind: "maybe", text: said, plain: plain(said) });
    step({ kind: "said", text: said, plain: plain(said), seen: r.chance(0.15) ? r.below(state.nextId) : null });
  };

  const hear = (): void => {
    const first = mouth.find((m) => m.closed)!;
    mouth = mouth.filter((m) => m !== first);
    now += first.text.length * r.one([0, 10, 60]);
    step({ kind: "heard", id: first.id });
  };

  const happen = (): boolean => {
    now += r.one([0, r.below(300), r.below(2500)]);
    const cut = cuts.shift();
    if (cut) return step(cut), true;
    const can: (() => void)[] = [
      ...[...calls].flatMap((call) => [() => think(call), () => think(call)]), ...[...runs.values()].map((run) => () => work(run)),
      ...[...watches].map((lookout) => () => {
        watches.delete(lookout);
        step({ kind: "sensed", lookout, found: spec.facts.filter((f: any) => core.factWatched(f) && r.chance(0.3)).map((f: any) => ({ fact: f.name, value: value(r.chance(0.7), "yes"), quote: "" })) });
      }),
    ];
    if (mouth.some((m) => m.closed)) can.push(hear, hear, hear);
    if (alarm !== null && (calls.size + runs.size === 0 || r.chance(0.2))) can.push(() => {
      now = Math.max(now, alarm! + (r.chance(0.2) ? r.below(3000) : 0));
      alarm = null;
      step({ kind: "tick" });
    });
    // Most users wait for the answer.
    if (state.gone === null && (calls.size + mouth.length === 0 || r.chance(0.2))) can.push(...Array(calls.size + mouth.length === 0 ? 5 : 1).fill(person));
    if (can.length === 0) return false;
    r.one(can)();
    return true;
  };

  step({ kind: "told", fact: "today", value: value("2026-12-22", "Tuesday, December 22, 2026") });
  if (r.chance(0.95)) step({ kind: "begin" });
  /** Whether and how the user leaves, or the application ends it. */
  const end = r.one([null, null, null, { kind: "gone", atOnce: false }, { kind: "gone", atOnce: false }, { kind: "gone", atOnce: true }, { kind: "finish", text: "We have to stop here." }]);
  const when = r.below(most);
  for (let i = 0; i < most && !state.over; i++) {
    if (i === when && end !== null) step(end);
    else if (!happen()) break;
    if (state.gone !== null && r.chance(0.1)) step(r.one([{ kind: "gone", atOnce: false }, { kind: "said", text: "Bye", plain: "bye", seen: null }]));
  }
  if (state.over) for (const run of runs.values()) if (r.chance(0.5)) work(run);
  return log;
}
