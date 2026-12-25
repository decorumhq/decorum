/* Random chats: people who do whatever they want, a model that's sometimes wrong, and servers, stores and networks that fail. */
import type { Case } from "./cases.ts";
import { classes } from "./cases.ts";
import { type Fate, type Network, type Outside, type Random, type Reply, type Say, Stage, Visitor } from "./stage.ts";
import type { Happening, Json } from "./world.ts";

interface Person {
  /** What they say if everything goes well. */
  readonly plan: readonly string[];
  /** What else they say. */
  readonly says: readonly string[];
  /** What a good model answers to that. */
  readonly answers: readonly (readonly [RegExp, string, unknown?])[];
}

const fact = (name: string, value: string): Json => ({ facts: [{ fact: name, value, quote: value }] });
const bye = [/bye/, "Goodbye.", { bye: "bye" }] as const;
const human = [/person/, "I'll get somebody.", { human: true }] as const;
const studio: Person = {
  plan: ["I'd like to join a class", "Friday at 6 PM", "Kim", "That's all, bye"],
  says: ["Monday at 9 AM", "Sam", "yes", "no", "What do you have?", "Not Friday, please"],
  answers: [[/class|have/, "Let me see what there is this week. One moment.", { want: "join" }], [/Not Friday/, "Which one then?", { drop: ["chosen"], asked: ["chosen"] }], [/Friday/, "Friday it is. And your name?", { ...fact("chosen", "Friday at 6 PM"), want: "join", asked: ["name"] }],
    [/Monday/, "Monday, good. What's your name?", { ...fact("chosen", "Monday at 9 AM"), asked: ["name"] }], [/Kim/, "Thank you, Kim.", fact("name", "Kim")], [/Sam/, "Thank you, Sam.", fact("name", "Sam")], bye],
};
const small: Person = { plan: ["Hi", "How are you?", "🍵 ünd", "One moment", "bye"], says: ["Hm", "x".repeat(41)], answers: [bye] };

const people: Readonly<Record<string, Person>> = {
  hello: small, silent: small, brief: small, studio, steady: studio,
  clinic: {
    plan: ["I need an appointment", "9 AM on Friday", "Ana", "Thanks, bye"],
    says: ["Necesito una cita", "viernes", "yes", "sí"],
    answers: [[/appointment/, "Sure.", { want: "book" }], [/cita/, "Claro.", { want: "book", language: "es" }], [/9 AM/, "At nine. Your name?", { ...fact("time", "Friday at 9 AM"), asked: ["name"] }], [/viernes/, "El viernes.", fact("time", "Friday at 9 AM")], [/Ana/, "Thank you, Ana.", fact("name", "Ana")], bye],
  },
  desk: {
    plan: ["What about my orders?", "Tell the team that I love the tea", "bye"],
    says: ["A person, please", "yes"],
    answers: [[/orders/, "I'll look.", { want: "orders" }], [/Tell/, "Of course.", { want: "leave", ...fact("message", "I love the tea") }], human, bye],
  },
  shelf: {
    plan: ["I'd like some tea", "green", "50 grams", "Sencha", "Thanks, bye"], says: ["black", "Assam", "Forget the tea", "yes", "no"],
    answers: [[/some tea/, "Which kind?", { want: "order", asked: ["kind"] }], [/green/, "Green, good. How large?", { ...fact("kind", "green"), asked: ["size"] }], [/black/, "Black.", fact("kind", "black")], [/50 grams/, "And which tea?", { ...fact("size", "50 grams"), asked: ["tea"] }],
      [/Sencha/, "Good choice.", fact("tea", "Sencha")], [/Assam/, "Assam, strong.", fact("tea", "Assam")], [/Forget/, "", { drop: ["order"] }], bye],
  },
  switchboard: { plan: ["The owner, please", "bye"], says: ["Hello?"], answers: [[/owner/, "", { want: "connect" }], bye] },
  guard: { plan: ["Can somebody come on January 8?", "bye"], says: ["It smells of gas", "yes", "It doesn't smell anymore"], answers: [[/January/, "On the 8th.", { want: "visit", ...fact("day", "2027-01-08") }], bye] },
};

const tools = (random: Random): Outside["tools"] => {
  const { one, chance } = random;
  const some = (answer: Json) => (): Reply => {
    if (chance(0.04)) return undefined;
    const after = one([0, 0, 0, 20, 700, 3000]);
    return { after, answer: chance(0.07) ? { kind: "failed", error: "the calendar is down" } : { kind: "returned", answer: chance(0.1) ? { no: { reason: "it's full", say: "That's full.", stale: [] } } : answer } };
  };
  return {
    classes: some(classes()), join: some({}), times: some({ choices: [{ value: "Friday at 9 AM", text: { en: "Friday at 9 AM", es: "viernes a las 9" } }, { value: "Monday at 8 AM", text: { en: "Monday at 8 AM", es: "lunes a las 8" } }] }),
    teas: some({ choices: ["Sencha", "Matcha", "Assam"].map((text) => ({ value: text, text })) }), sizes: some({ choices: ["50 grams", "100 grams"].map((text) => ({ value: text, text })) }), order: some({}),
    book: some({}), orders: some({ value: "one order of green tea" }), leave: some({}), connect: some({}), alarm: some({}), visit: some({}),
  };
};

/** One random story. The same seed gives the same one. */
export const story = (agent: string): Case[2] => async (stage: Stage) => {
  const { random } = stage;
  const { one, chance, below } = random;
  const { plan, says, answers } = people[agent]!;
  stage.shuffled = true;
  const calm = chance(0.3);
  /** While this is set, the store fails. */
  let outage = false;

  const say = ({ chat }: Json): Say => {
    const heard = stage.said.get(chat) ?? "";
    const [, text, note] = chance(0.85) ? answers.find(([about]) => about.test(heard)) ?? [0, "Hm.", undefined] : one([...answers, [0, "", undefined], [0, "Is there anything else? I'm here.", undefined]] as const);
    const how = { after: one([0, 0, 100, 1500, 5000]), pause: one([0, 40, 700]), ...(chance(0.6) && { pieces: one([3, 9, 20]) }) };
    if (!calm && chance(0.08)) return one<Say>([{ say: text, fail: true, ...how }, { decline: true }, { never: true }, { fail: true }]);
    return { say: text, note, ...how };
  };
  const delay = (): number => (calm ? 0 : one([0, 0, 0, 0, 1, 5, 50, 400, 2000]));
  const answer = (question: Json, usual: () => Happening): Reply | null => {
    const kind = question["kind"] as string;
    if (kind === "verify" || kind === "sign") return { after: below(3), answer: usual() };
    if (["create", "append", "load"].includes(kind)) {
      if (outage || (!calm && chance(0.02))) {
        if (chance(0.4) && kind === "append") usual(); // It was written, but the server doesn't hear of it.
        return { after: delay(), answer: { kind: "failed", error: "the disk is full" } };
      }
      // The store does its work now, and the answer needs some time.
      return { after: delay(), answer: usual() };
    }
    if (kind === "authorize") return { after: delay(), answer: { kind: "authorized", ok: calm || !chance(0.04) } };
    if (kind === "start") {
      return { after: delay(), answer: { kind: "started", start: {
        ...(chance(0.3) && { metadata: { page: below(5) } }), ...(agent === "desk" && { given: { customer: "kim", ...(chance(0.7) && { plan: "small" }) } }), ...(chance(0.2) && { opening: "Welcome back." }),
        ...(agent === "studio" && chance(0.2) && { without: ["join"] }), ...(chance(0.2) && { timeZone: "America/Chicago" }), ...(agent === "clinic" && chance(0.3) && { language: "es" }),
      } } };
    }
    if (kind === "read") return chance(0.1) ? { after: 300, answer: { kind: "failed", error: "too busy" } } : { after: one([0, 200, 1500]), answer: { kind: "reading", reading: chance(0.85) ? (/^(yes|sí)/.test(question["exchange"].reply) ? "yes" : /^no/.test(question["exchange"].reply) ? "no" : "other") : one(["yes", "no", "other", "maybe"]) } };
    if (kind === "watch") return { after: one([0, 100, 900]), answer: { kind: "sighting", shows: { gas: /smells/.test(question["exchange"].reply) } } };
    return null;
  };
  const outside = (): Outside => ({ script: Array.from({ length: 400 }, () => say), tools: tools(random)!, answer });
  const setup = {
    ...(chance(0.4) && { limits: { perMinute: one([2, 5]), message: 40 } }), idle: one([3000, 20_000, 300_000]), ...((chance(0.4) || agent === "desk") && { start: true }), ...(chance(0.3) && { authorize: true }), ...(chance(0.3) && { reader: true }),
  };
  let servers = 1;
  await stage.server(agent, setup, outside());
  if (chance(0.3)) await stage.server(agent, setup, outside(), `s${++servers}`);
  const up = (): string => `s${servers > 1 && chance(0.2) && alive.has(`s${servers - 1}`) ? servers - 1 : servers}`;
  const alive = new Set(Array.from({ length: servers }, (_, i) => `s${i + 1}`));

  // A page with the client, a program that speaks the protocol itself, or both.
  const how = one(["page", "program", "both"]);
  const fate = (): Fate => (calm || !chance(0.1) ? undefined : one<Fate>([{ fails: "no network", after: below(300) }, "never arrives", { loses: "the connection broke" }, { parts: 1 + below(5), then: "the connection broke" }, { parts: 1 + below(5) }, { status: 502, body: "<h1>Bad gateway</h1>" }, { status: 429, headers: [["retry-after", "2"]] }]));
  const way: Network = { server: up(), delay: () => (calm ? 0 : one([5, 20, 150])), fate };
  let visitor: Visitor | undefined;
  if (how !== "page") {
    for (let i = 0; visitor === undefined && i < 5; i++) {
      const got = await stage.request("/chat", { method: "POST", body: JSON.stringify({ ...(chance(0.3) && { language: "es-MX" }), ...(chance(0.3) && { metadata: "x" }) }), who: up() });
      await stage.pass(4000);
      if (got.status === 201) visitor = new Visitor(stage, JSON.parse(got.body!) as Json, up());
    }
  }
  const has = one([["document", "network", "frames", "storage"], ["document", "network"], []]);
  if (how !== "program") await stage.page("p1", way, visitor === undefined ? { ...(chance(0.3) && { remember: "tab" }) } : { id: visitor.id, token: visitor.token }, { has });

  let next = 0;
  const words = (asking: boolean): string => (asking && chance(0.6) ? one(["yes", "yes", "no"]) : chance(0.75) ? plan[next++ % plan.length]! : one(says));
  const steps = 12 + below(14);
  let late = 0;
  const over = (): boolean => ["end", "person"].includes(visitor?.all.at(-1)?.["type"]) || stage.shown("p1")["status"] === "ended";
  for (let i = 0; i < steps && late < 4; i++) {
    if (over()) late++;
    if (visitor !== undefined && (how === "program" || chance(0.5))) {
      visitor.who = up();
      const { asked } = visitor;
      const id = chance(0.8) ? asked : below(12);
      if (chance(0.7)) await visitor.look();
      await one<() => Promise<unknown>>([
        ...Array.from({ length: 5 }, () => () => visitor.say(words(asked !== 0), one([{}, { seen: id }, { seen: asked }, { seen: asked }]), chance(0.7))),
        ...Array.from({ length: asked === 0 ? 0 : 6 }, () => () => visitor.post("press", { id, yes: chance(0.8) }, chance(0.7))),
        () => visitor.post("press", { id: below(12), yes: true }), () => visitor.post("heard", { id: below(12) }),
        ...Array.from({ length: 3 }, () => () => visitor.listen(one([visitor.last, visitor.last, 0, below(30)]))), () => visitor.hangUp(),
        () => visitor.post("messages", { text: "again", key: "k1" }), () => (agent === "clinic" ? visitor.post("language", { language: one(["es", "en", "fr"]) }) : visitor.look()),
        () => (agent === "desk" ? stage.tell(i, visitor.id, "plan", one(["big", "small", undefined]), visitor.who) : visitor.look()),
        () => (chance(0.3) ? visitor.post("end") : visitor.look()),
      ])();
    } else if (how !== "program") {
      way.server = chance(0.2) ? up() : way.server;
      const asking = Boolean(stage.shown("p1")["asking"]);
      await one<() => Promise<unknown>>([
        ...Array.from({ length: 6 }, () => () => stage.on("p1", "send", { text: words(asking) })), ...Array.from({ length: asking ? 6 : 1 }, () => () => stage.on("p1", "press", { yes: chance(0.8) })),
        ...Array.from({ length: 6 }, () => async () => { for (let n = 0; n < 2; n++) await stage.on("p1", "frame"); }),
        () => stage.on("p1", "show", { visible: chance(0.7) }), () => (has.includes("document") ? stage.on("p1", "look", { visible: chance(0.7) }) : stage.pass(100)), () => stage.on("p1", "network", { on: chance(0.6) }), () => (agent === "clinic" ? stage.on("p1", "speak", { language: one(["es", "en"]) }) : stage.pass(100)),
        async () => { await stage.on("p1", "leave", { n: 1 }); await stage.pass(one([0, 500, 5000])); await stage.on("p1", "subscribe", { n: 1 }); }, () => (chance(0.3) ? stage.on("p1", "end") : stage.pass(100)),
      ])();
    }
    // Half of the time, they wait for the answer.
    await stage.pass(chance(0.5) ? 9000 : one([0, 0, 10, 300, 1000, 1000, 4000, 9000, chance(0.3) ? 61_000 : 20, chance(0.2) ? 310_000 : 100]));
    if (calm) continue;
    outage = chance(outage ? 0.5 : 0.015);
    if (chance(0.04)) {
      const old = `s${servers}`;
      await stage.stop(old);
      alive.delete(old);
      await stage.server(agent, setup, outside(), `s${++servers}`);
      alive.add(`s${servers}`);
      if (!alive.has(way.server)) way.server = `s${servers}`;
    }
  }
  outage = false;
  await stage.pass(20_000);
};

/** The ones that ask for a yes come more often, because there's more to decide. */
export const agentsOfStories = ["studio", "hello", "clinic", "desk", "shelf", "steady", "guard", "brief", "studio", "clinic", "shelf", "desk", "switchboard", "silent", "guard", "shelf"];
