import assert from "node:assert/strict";
import { test } from "node:test";
import * as core from "../src/core/index.ts";
import { act, agent, type Agent, ask, atMost, choices, either, given, infer, is, know, lookup, number, pick, say, watch } from "../src/index.ts";
import { makeReceptionist } from "../examples/13-support/agent.ts";
import { makeSeller } from "../examples/19-sales/agent.ts";
import { makeTutor } from "../examples/18-tutor/agent.ts";
import { random } from "./random.ts";

/*
 * Random conversations with only the core: users who interrupt everything, models that note
 * nonsense, work that fails, and events that arrive twice, late or not at all. The guarantees
 * are checked after every step.
 *
 * SEED=7 node --test test/fuzz.test.ts        repeats one conversation and prints it
 * SEEDS=50000 FROM=1 node --test test/fuzz.test.ts   takes longer and tries more seeds
 */

const seeds = process.env["SEED"]
  ? [Number(process.env["SEED"])]
  : Array.from({ length: Number(process.env["SEEDS"] ?? 1500) }, (_, i) => i + Number(process.env["FROM"] ?? 1));

type Effect<K extends core.Effect["kind"]> = Extract<core.Effect, { kind: K }>;

/** A marker that only the Spanish texts contain. */
const ES = "‹es›";
const also = (x: string | number | boolean): core.Rendering[] => [{ language: '"es"', text: `${x}${ES}` }];
const value = (x: string | number | boolean): core.Value =>
  core.makeValue({ data: JSON.stringify(x), text: String(x), number: typeof x === "number" ? x * 10_000 : null, also: also(x) });

/** The secret value. One test uses another one to compare the results. */
const SECRET = "4711-secret";
const LOCKED = "only for those who may read this";
const WARNING = "Leave the building and call 911.";
/** What the model says. */
const MODEL = ["Sure. ", "Which one? ", "It is done! "];

/** An agent that uses every kind of rule. */
const vault = (): Agent => {
  const phone = ask("their phone number", { lasts: 40_000 });
  const pin = ask("their PIN", { secret: true, lasts: 60_000 });
  const customer = lookup("the customer", { needs: { phone, pin }, secret: true, tries: 3, wait: "Let me look you up.", do: () => 0 });
  const visits = lookup("their visits", { needs: { customer }, refresh: 30_000, do: () => choices(["A", "B"], String) });
  const visit = pick("the visit", { visits });
  const amount = ask("the amount", { as: number });
  const approval = given<boolean>("the approval");
  const topic = infer("the topic");
  const notice = say("This call is recorded.");
  const cancel = act("cancel a visit", { needs: { customer, visit }, confirm: "Cancel {visit}, is that right?", do: () => 0, done: "I cancelled {visit}." });
  const pay = act("pay", {
    needs: { customer, amount, allowed: either({ approval }, { amount: atMost(amount, 5) }) },
    confirm: "Pay {amount}?", button: true, do: () => 0, done: "Paid {amount}.",
  });
  const articles = lookup("articles", { needs: { topic }, do: () => 0 });
  const code = ask("the code on their card", { secret: true, needs: { customer } });
  const contract = know("the contract", LOCKED, { needs: { customer, notice, code } });
  const log = act("log the call", { needs: { topic }, confirm: false, do: () => 0, changes: [] });
  return agent({ role: "x", opening: "Hello.", human: true, can: { cancel, pay, articles, contract }, always: { notice, log } });
};

/** An agent with two languages. Its Spanish lines have their values in brackets. */
const interpreter = (): Agent => {
  const both = (en: string, es: string) => ({ en, es: `${ES} ${es}` });
  const day = ask("the day", { lasts: 60_000 });
  const note = ask("a message", { optional: { en: "no message", es: `nada${ES}` } });
  const visits = lookup("their visits", { needs: { day }, wait: both("I look at {day}.", "Miro [{day}]."), do: () => choices(["A", "B"], String) });
  const visit = pick("the visit", { visits });
  const notice = say(both("Visits on {day} cost something.", "Las visitas de [{day}] cuestan algo."), { needs: { day } });
  const cancel = act("cancel a visit", {
    needs: { visit, day, note, notice },
    confirm: both("Cancel {visit} on {day}, {note}?", "¿Cancelo [{visit}] de [{day}], [{note}]?"), do: () => 0,
    done: both("I cancelled {visit}.", "He cancelado [{visit}]."), unsure: both("Was {visit} cancelled?", "¿Se canceló [{visit}]?"),
  });
  return agent({
    role: "x", languages: ["en", "es"], opening: both("Hello.", "Hola."), fallback: both("Sorry?", "¿Cómo?"),
    fillers: { en: ["One moment."], es: [`${ES} Un momento.`] }, can: { cancel },
  });
};

/** An agent that checks for danger next to everything else. */
const guard = (): Agent => {
  const gas = watch("they smell gas");
  const outside = watch("they say that they are outside");
  const day = ask("the day");
  const leave = say(WARNING, { needs: { gas } });
  const alarm = act("tell the owner", { needs: { gas }, confirm: false, changes: [], do: () => 0 });
  const book = act("book a visit", { needs: { safe: either({ gas: is(gas, false) }, { outside }), day }, confirm: "A visit on {day}?", do: () => 0, done: "Booked." });
  return agent({ role: "x", opening: "Hello.", human: true, can: { book }, always: { leave, alarm } });
};

const agents: readonly (readonly [string, core.Agent])[] = [
  ["vault", vault().spec],
  ["interpreter", interpreter().spec],
  ["receptionist", makeReceptionist().spec],
  ["seller", makeSeller().spec],
  ["tutor", makeTutor().spec],
  ["guard", guard().spec],
  ["patient", { ...makeReceptionist().spec, pace: { first: 4000, again: 10_000, limit: 30_000, quiet: 0, nudges: 2, watch: 1500 } }],
];

class World {
  readonly seed: number;
  readonly r;
  readonly name: string;
  readonly a: core.Agent;
  s: core.State = core.makeState({});
  now = 1000;
  alarm: number | null = null;
  readonly trace: string[] = [];
  /** Yeses that were given and not used yet, with the question that they answer. */
  yeses: { readonly q: core.Question; readonly pressed: boolean; readonly call?: number }[] = [];
  /** The question and reply that each call was given to read. */
  readonly exchanges = new Map<number, core.Exchange>();
  /** Acts that may or may not have happened. */
  readonly unclear = new Set<string>();
  readonly calls = new Map<number, core.Exchange | null>();
  readonly runs = new Map<number, Effect<"run">>();
  readonly mouth: { id: number; text: string; closed: boolean }[] = [];
  readonly cuts: core.Event[] = [];
  /** The checks that haven't come back yet, and the ones among them that the reply has to wait for. */
  readonly watches = new Set<number>();
  readonly awaited = new Set<number>();
  /** Everything that left the core, except the values that are passed to the app's code. */
  readonly outside: string[] = [];
  readonly secret: string;
  callsSinceTheySpoke = 0;
  acts = 0;
  /** The number of values that were said in Spanish lines. */
  translated = 0;
  checks = 0;
  /** Whether the agent has started to say the warning. */
  warned = false;
  /** If true, the model rarely says anything. */
  terse = false;
  /** Whether the conversation was handed over to a person. */
  handed = false;
  /** The turns that the agent has started to say, and the ones that the user has heard, without fillers and `wait` lines. */
  readonly begun = new Set<number>();
  readonly answers: number[] = [];

  constructor(seed: number, secret = SECRET) {
    this.seed = seed;
    this.secret = secret;
    this.r = random(seed);
    [this.name, this.a] = agents[seed % agents.length]!;
  }

  fail(why: string): never {
    throw new Error(`${why} (SEED=${this.seed}, ${this.name})\n${this.trace.slice(-25).join("\n")}`);
  }

  step(event: core.Event): void {
    const before = this.s;
    this.s = core.step(this.a, this.now, event, before);
    this.trace.push(`${this.now} ${JSON.stringify(event).slice(0, 200)}\n      ${this.s.out.map((o) => JSON.stringify(o, (k, v) => (k === "prompt" ? undefined : v)).slice(0, 160)).join("\n      ")}`);
    this.consent(event, before);
    if (event.kind === "said" || event.kind === "speaking" || event.kind === "maybe" || event.kind === "pressed") this.callsSinceTheySpoke = 0;
    for (const o of this.s.out) this.check(o);
    this.watched(event, before);
    this.rest(event);
  }

  /** Keeps track of the yeses independently of the core, using only the events. */
  consent(event: core.Event, before: core.State): void {
    if (event.kind === "pressed" && before.question?.turn === event.turn) this.yeses = [];
    // A yes that was read from a partial transcript counts if the final words are the same.
    if (event.kind === "said" && event.plain !== "") {
      this.yeses = this.yeses.filter(({ call }) =>
        call !== undefined && call === before.thought?.id && this.exchanges.get(call)?.reply.endsWith(event.text));
    }
    if (event.kind === "read" && event.reading === "yes" && before.thought?.id === event.call && before.thought.question) {
      this.yeses.push({ q: before.thought.question, pressed: false, call: event.call });
    }
    if (event.kind === "pressed" && event.yes && before.question?.turn === event.turn) {
      this.yeses.push({ q: before.question, pressed: true });
    }
  }

  /** What the user says is always checked, and in full. `said_watched` proves this if `latest` isn't ahead of `nextId`. */
  watched(event: core.Event, before: core.State): void {
    if (this.s.latest > this.s.nextId) this.fail("the user's latest words have a number that comes later");
    if (event.kind !== "said" || event.plain === "" || before.over || !this.a.facts.some(core.factWatched)) return;
    this.checks++;
    const guessed = before.lookouts.some((w) => w.guess === event.plain);
    if (!guessed && !this.s.out.some((o) => o.kind === "watch" && o.exchange.reply.includes(event.text))) this.fail("nobody checks what the user said");
  }

  check(o: core.Effect): void {
    this.outside.push(JSON.stringify(o.kind === "run" ? { ...o, inputs: o.inputs.map((i) => i.fact) } : o));
    switch (o.kind) {
      case "say": {
        if (this.s.person) this.fail("the agent speaks while the user is speaking");
        if (this.s.gone !== null) this.fail("it talks to a user who has left");
        if (o.text.includes(this.secret)) this.fail("the agent says a secret");
        if (MODEL.includes(o.text) && this.awaited.size > 0) this.fail("the model's words are said before the user's words have been checked");
        if (MODEL.includes(o.text) && this.danger() && !this.warned) this.fail("the model's words are said before the warning");
        if (o.text === WARNING) this.warned = true;
        // A line and its values are in one language.
        const values = [...o.text.matchAll(/\[(.*?)\]/g)].map((m) => m[1]!);
        if (o.text.startsWith(ES) ? !values.every((x) => x.endsWith(ES)) : o.text.includes(ES)) this.fail("two languages in one line");
        if (values.length > 0) this.translated++;
        const playing = this.mouth.find((m) => m.id === o.id);
        this.begun.add(o.id);
        if (playing) playing.text += o.text;
        else this.mouth.push({ id: o.id, text: o.text, closed: false });
        return;
      }
      case "close":
      case "forget": {
        const m = this.mouth.find((x) => x.id === o.id);
        if (m) m.closed = true;
        if (o.kind === "forget") for (const open of [this.calls, this.watches, this.awaited]) open.delete(o.id);
        return;
      }
      case "watch":
        this.watches.add(o.id);
        this.awaited.add(o.id);
        return;
      case "missed":
        this.awaited.delete(o.id);
        return;
      case "hush":
        this.mouth.splice(0).forEach((m, i) =>
          this.cuts.push({ kind: "cut", id: m.id, text: i > 0 ? "" : m.text.slice(0, this.r.below(m.text.length + 1)) }));
        return;
      case "think": {
        this.calls.set(o.id, o.exchange);
        if (o.exchange) this.exchanges.set(o.id, o.exchange);
        this.callsSinceTheySpoke++;
        if (this.callsSinceTheySpoke > 20) this.fail("it keeps calling the model");
        const prompt = JSON.stringify(o.prompt);
        if (prompt.includes(this.secret)) this.fail("a secret is in the prompt");
        const contract = core.agentFind(this.a, "contract");
        if (prompt.includes(LOCKED) && !(contract && core.factReady(contract, this.s.known))) this.fail("locked text is in the prompt");
        return;
      }
      case "wake":
        this.alarm = o.time;
        if (o.time <= this.now) this.fail("a timer in the past");
        return;
      case "run":
        this.runs.set(o.id, o);
        this.started(o);
        return;
      case "handoff":
        if (this.s.gone !== null) this.fail("it hands over a user who has left");
        this.handed = true;
        return;
      case "leave":
        return;
    }
  }

  started(o: Effect<"run">): void {
    const f = core.agentFind(this.a, o.fact) ?? this.fail("it runs something that does not exist");
    const given = (fact: string) => o.inputs.find((i) => i.fact === fact);
    for (const group of core.factAllNeeds(f)) {
      const met = group.some((way) => way.every((n) => {
        const i = given(n.fact);
        return i !== undefined && core.trustCovers(i.trust, n.trust) && core.testPasses(n.test, i.value);
      }));
      if (!met) this.fail(`${o.fact} runs although its needs are not met`);
    }
    if (core.factAway(f) && this.s.gone !== null) this.fail("it transfers a user who has left");
    if (!core.factActs(f)) return;
    this.acts++;
    const urgent = core.urgent(this.a, o.fact); // An alarm doesn't wait for anything.
    if (this.s.person && !urgent) this.fail("it acts while the person is talking");
    // Only a yes can be used before the rest of a message is understood. It's gone once the user says something else.
    if (this.s.unread && !urgent && !o.inputs.some((i) => core.agentIsConfirm(this.a, i.fact))) this.fail("it acts on a message that the model hasn't understood yet");
    if (this.unclear.has(o.fact)) this.fail("it repeats an act that may already have happened");
    if ([...this.runs.values()].some((r) => r !== o && r.fact === o.fact)) this.fail("it runs an act twice at the same time");
    for (const i of o.inputs.filter((i) => core.agentIsConfirm(this.a, i.fact))) {
      const yes = this.yeses.findIndex(({ q, pressed }) =>
        q.fact === i.fact
        && (pressed || !core.agentWantsButton(this.a, i.fact))
        && o.inputs.every((x) => x.fact === i.fact || q.inputs.some((y) => y.fact === x.fact && y.value.data === x.value.data)));
      if (yes < 0) this.fail(`${o.fact} runs without a yes to these values`);
      this.yeses.splice(yes, 1);
    }
  }

  /** Checks that the conversation can't get stuck. */
  rest(event: core.Event): void {
    const { s } = this;
    const last = s.talk.findLast((t) => t.who === "agent");
    const { question } = s;
    if (question && question.turn !== last?.id && !s.talk.some((t) => core.turnAnswers(t, question.turn) && t.id < last!.id)) {
      this.fail("a question is open although the agent has said something else since, and the user hadn't replied");
    }
    if (s.over || s.person || core.audible(s)) return;
    const wakes = s.out.some((o) => o.kind === "wake");
    if (!wakes && this.a.pace.quiet > 0) this.fail("it's silent, and no timer is set");
    if (!wakes && core.owing(this.a, s) && !core.unheard(s)) this.fail("the user is waiting for an answer, and no timer is set");
    if (s.thought && !s.thought.finished && event.kind !== "lost" && !this.calls.has(s.thought.id)) this.fail("it waits for a call that no longer exists");
  }

  /* What can happen next. */

  readonly words = ["five", "six", "yes", "no", "sam", "monday", "and what is that", "555 0100", "april 2 1990"];

  value(f: core.Fact): core.Value {
    const { r } = this;
    if (f.how.kind === "pick") {
      const items = core.look(this.s.known, f.how.list)?.value.items ?? [];
      return value(items.length > 0 && r.chance(0.95) ? r.one(items).text : "something else");
    }
    if (f.secret) return value(r.chance(0.7) ? this.secret : `${this.secret}!`);
    return /number|percent/.test(f.about) ? value(r.one([1, 5, 30])) : value(r.one(["A", "B"]));
  }

  note(f: core.Fact): core.Note {
    const theirs = this.s.talk.filter((t) => t.who === "person");
    const quote = this.r.chance(0.8) ? theirs.at(-1)?.plain : this.r.chance(0.5) && theirs.length > 0 ? this.r.one(theirs).plain : "bogus";
    return { fact: f.name, value: this.value(f), quote: quote ?? "" };
  }

  notes(): core.Notes {
    const { a, r } = this;
    const open = a.facts.filter((f) => core.factOpen(f) && r.chance(0.6));
    const odd = r.chance(0.1) ? [r.one(a.facts)] : [];
    const lookups = a.facts.filter((f) => core.factWork(f) !== null);
    const given = [...open, ...odd].map((f) => this.note(f));
    // Mostly facts that are optional, and with a quote from the user.
    const without = a.facts.filter((f) => r.chance(f.optional !== null ? 0.2 : 0.02)).map((f) => ({ fact: f.name, quote: this.note(f).quote }));
    return core.makeNotes({
      facts: given,
      without,
      want: a.can.filter(() => r.chance(0.6 / a.can.length)),
      drop: a.can.filter(() => r.chance(0.05 / a.can.length)),
      asked: r.chance(0.5) ? core.missing(a, this.s) : [],
      suppose: r.chance(0.1) && lookups.length > 0 ? [{ fact: r.one(lookups).name, given: a.facts.filter(core.factOpen).map((f) => this.note(f)) }] : [],
      wait: r.chance(0.05),
      human: r.chance(0.01),
      bye: r.chance(0.03) ? this.note(a.facts[0]!).quote : null,
      faults: r.chance(0.05) ? ["That is not a date."] : [],
    });
  }

  model(call: number): void {
    const { r } = this;
    const exchange = this.calls.get(call);
    if (exchange && r.chance(0.5)) {
      this.calls.set(call, null);
      return this.step({ kind: "read", call, reading: r.one(["yes", "yes", "no", "other"]) });
    }
    if (r.chance(this.terse ? 0.05 : 0.4)) return this.step({ kind: "spoke", call, text: r.one(MODEL) });
    if (r.chance(0.6)) return this.step({ kind: "noted", call, notes: this.notes() });
    // The host always reports how the reply was read before it reports the end of the call.
    if (exchange) this.step({ kind: "read", call, reading: r.one(["yes", "no", "other"]) });
    this.calls.delete(call);
    if (r.chance(0.12)) return this.step({ kind: "lost", call, declined: r.chance(0.2) });
    this.step({ kind: "thought", call });
  }

  danger(): boolean {
    return this.name === "guard" && core.look(this.s.known, "gas")?.value.data === "true";
  }

  sense(id: number): void {
    const { r } = this;
    this.watches.delete(id);
    this.awaited.delete(id);
    const found = this.a.facts.filter((f) => core.factWatched(f) && r.chance(0.3))
      .map((f) => ({ fact: f.name, value: value(r.chance(0.6)), quote: "" }));
    this.step({ kind: "sensed", lookout: id, found });
  }

  application(run: Effect<"run">): void {
    const { r, a } = this;
    this.runs.delete(run.id);
    const list = a.facts.some((f) => f.how.kind === "pick" && f.how.list === run.fact);
    const f = core.agentFind(a, run.fact)!;
    const ok: core.Value = list
      ? core.makeValue({ data: "[1,2]", text: "x or y", items: ["x", "y"].map((t) => ({ data: `"${t}"`, text: t, number: null, also: also(t) })) })
      : f.secret ? value(this.secret) : value(r.one([1, 2]));
    const outcome: core.Outcome = r.chance(0.7) ? { kind: "ok", value: ok }
      : r.chance(0.5) ? { kind: "broke", reason: "it did not work" }
      : { kind: "no", reason: "it did not work", tell: r.chance(0.3) ? "That did not work." : "", stale: r.chance(0.3) ? [r.one(a.facts).name] : [], free: r.chance(0.3) };
    if (outcome.kind === "broke" && core.factActs(f)) this.unclear.add(run.fact);
    else this.unclear.delete(run.fact);
    this.step({ kind: "ran", run: run.id, outcome });
  }

  /** The timer fires, perhaps a little late. */
  tick(): void {
    this.now = Math.max(this.now, this.alarm! + (this.r.chance(0.2) ? this.r.below(3000) : 0));
    this.alarm = null;
    for (const run of this.runs.values()) {
      const known = this.s.runs.find((x) => x.id === run.id);
      if (known && core.agentIsAct(this.a, run.fact) && core.runDue(known, this.a) <= this.now) this.unclear.add(run.fact);
    }
    this.step({ kind: "tick" });
  }

  heard(): void {
    const first = this.mouth.find((m) => m.closed)!;
    const fills = [...this.a.fillers, ...this.a.facts.map((f) => core.factWork(f)?.wait ?? []).map((line) => core.fill(null, line, []))];
    // More may still come in an earlier turn, so that one isn't over.
    const played = this.mouth.splice(this.mouth.indexOf(first), 1);
    this.answers.push(...played.filter((m) => !fills.includes(m.text)).map((m) => m.id));
    this.now += first.text.length * this.r.one([0, 10, 60]);
    this.step({ kind: "heard", id: first.id });
  }

  person(): void {
    const { r, s } = this;
    const text = r.one(this.words);
    if (this.a.language !== null && r.chance(0.2)) {
      return this.step({ kind: "told", fact: this.a.language, value: value(r.one(["en", "es"])) });
    }
    if (s.question && r.chance(0.2)) return this.step({ kind: "pressed", yes: r.chance(0.8), turn: s.question.turn });
    if (!s.person && r.chance(0.6)) return this.step({ kind: "speaking" });
    if (r.chance(0.3)) return this.step({ kind: "maybe", text, plain: text });
    const same = s.thought?.guess;
    const plain = r.chance(0.1) ? "" : same && r.chance(0.6) ? same : text;
    this.step({ kind: "said", text: plain, plain, seen: r.chance(0.15) ? r.below(s.nextId) : null });
  }

  /** An event that a faulty host might send. */
  nonsense(): void {
    const { r, s, a } = this;
    const id = r.below(s.nextId + 2);
    this.step(r.one<core.Event>([
      { kind: "heard", id }, { kind: "cut", id, text: r.one(["", "Pay", "Pay 5"]) }, { kind: "spoke", call: id, text: "Done!" },
      { kind: "noted", call: id, notes: this.notes() }, { kind: "read", call: id, reading: "yes" }, { kind: "ran", run: 99_999, outcome: { kind: "ok", value: value(1) } },
      { kind: "pressed", yes: true, turn: id === s.question?.turn ? 0 : id }, { kind: "tick" },
      { kind: "told", fact: r.one(a.facts).name, value: r.chance(0.6) ? value(r.one([1, 2])) : null },
    ]));
  }

  /** Lets one of the things happen that are possible now. Returns false if there are none. */
  happen(theyTalk: boolean): boolean {
    const { r } = this;
    this.now += r.below(300);
    const cut = this.cuts.shift();
    if (cut) return this.step(cut), true;
    const can: (() => void)[] = [
      ...[...this.calls.keys()].flatMap((call) => [() => this.model(call), () => this.model(call)]),
      ...[...this.runs.values()].map((run) => () => this.application(run)),
      ...[...this.watches].map((id) => () => this.sense(id)),
    ];
    if (this.mouth.some((m) => m.closed)) can.push(() => this.heard(), () => this.heard());
    if (this.alarm !== null) can.push(() => this.tick());
    if (theyTalk) can.push(() => this.person(), () => this.person(), () => this.nonsense());
    if (can.length === 0) return false;
    r.one(can)();
    return true;
  }
}

test("the guarantees hold in random conversations, and none of them gets stuck", () => {
  let acts = 0;
  let steps = 0;
  let translated = 0;
  let checks = 0;
  for (const seed of seeds) {
    const w = new World(seed);
    w.step({ kind: "begin" });
    for (let i = 0; i < 120 && !w.s.over; i++) w.happen(true);
    // From here on, the user is silent, and the conversation has to settle.
    if (!w.s.over && w.s.person) w.step({ kind: "said", text: "", plain: "", seen: null });
    let left = 400;
    while (!w.s.over && w.happen(false)) if (left-- === 0) w.fail("the conversation never settles");
    if (!w.s.over) {
      if (w.a.pace.quiet > 0) w.fail("nothing can happen anymore, and the conversation hasn't ended");
      if (core.owing(w.a, w.s) && !core.unheard(w.s)) w.fail("the user waits forever");
    }
    acts += w.acts;
    translated += w.translated;
    checks += w.checks;
    steps += w.trace.length;
    if (seeds.length === 1) console.log(w.trace.join("\n"));
  }
  if (seeds.length > 1) assert.ok(acts > seeds.length / 3, `only ${acts} acts in ${steps} steps: this tests too little`);
  if (seeds.length > 1) assert.ok(translated > seeds.length / 10, `only ${translated} lines in another language: this tests too little`);
  if (seeds.length > 1) assert.ok(checks > seeds.length, `only ${checks} replies were checked: this tests too little`);
});

test("the user always gets an answer", () => {
  let asked = 0;
  for (const seed of seeds) {
    const w = new World(seed);
    w.step({ kind: "begin" });
    for (let i = 0; i < 60 && !w.s.over; i++) w.happen(true);
    if (w.s.over) continue;
    w.terse = true;
    w.begun.clear();
    w.step({ kind: "said", text: "five", plain: "five", seen: null });
    // The user only waits until it's their turn again.
    while (!w.s.over && w.s.quiet === null && w.happen(false));
    if (w.handed || w.s.patient || core.unheard(w.s)) continue;
    asked++;
    if (!w.answers.some((id) => w.begun.has(id))) w.fail("the user has heard nothing");
  }
  if (seeds.length > 1) assert.ok(asked > seeds.length / 3, `only ${asked} of them were still there: this tests too little`);
});

test("after the user has left, nothing is said, and the conversation ends within half a minute", () => {
  let acts = 0;
  let idle = 0;
  for (const seed of seeds) {
    const w = new World(seed);
    w.step({ kind: "begin" });
    for (let i = w.r.below(80); i > 0 && !w.s.over; i--) w.happen(true);
    if (w.s.over) continue;
    if (w.r.chance(0.7)) w.step({ kind: "said", text: "yes", plain: "yes", seen: null });
    const { unread, thought, refused, hints } = w.s;
    const understood = !unread && thought === null && refused.length === 0 && hints.length === 0;
    const [before, since, calls] = [w.acts, w.now, w.callsSinceTheySpoke];
    w.step({ kind: "gone", atOnce: false });
    let left = 400;
    while (!w.s.over && w.happen(false)) if (left-- === 0) w.fail("the conversation never settles");
    if (!w.s.over) w.fail("nothing can happen anymore, and the conversation isn't over");
    if (w.now > since + 34_000) w.fail("it took too long"); // A timer can be three seconds late.
    if (understood && w.callsSinceTheySpoke > calls) w.fail("it calls the model although everything was understood");
    if (understood) idle++;
    acts += w.acts - before;
  }
  if (seeds.length > 1) assert.ok(acts > seeds.length / 50 && idle > seeds.length / 50, `only ${acts} acts, and ${idle} who had been understood: this tests too little`);
});

test("the effects of a conversation are the same with other secrets", () => {
  let secrets = 0;
  for (const seed of seeds.slice(0, 500)) {
    const [one, other] = [SECRET, "quite another one"].map((secret) => {
      const w = new World(seed, secret);
      w.step({ kind: "begin" });
      for (let i = 0; i < 120 && !w.s.over; i++) w.happen(true);
      return w;
    }) as [World, World];
    secrets += one.s.known.filter((k) => core.agentIsSecret(one.a, k.fact)).length;
    assert.deepEqual(other.outside, one.outside, `SEED=${seed}`);
  }
  if (seeds.length > 1) assert.ok(secrets > Math.min(seeds.length, 500) / 10, `only ${secrets} secrets were known: this tests too little`);
});
