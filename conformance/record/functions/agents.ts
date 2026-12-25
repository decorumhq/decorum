import { type Draft, draftOf, fromDraft, fromNamed, setupOf, toNamed } from "./drafts.ts";
import type { Frozen } from "./frozen.ts";
import { type Case, cases, type Part, randomCases } from "./lines.ts";
import type { Random } from "./random.ts";

/* Agents: what they compile to, and what's reported about broken ones. */

const isProblem = (error: unknown): error is { problems: string[] } => error instanceof Error && error.name === "AgentError";

const problemsOf = (make: () => unknown): readonly string[] => {
  try {
    make();
    return [];
  } catch (error) {
    if (isProblem(error)) return error.problems;
    throw error;
  }
};

const compiled = (frozen: Frozen, make: () => any) => {
  const agent = make();
  let config: object = {};
  const problems = problemsOf(() => (config = toNamed(frozen, agent)));
  // A few agents start in code although they aren't valid as plain data.
  return { spec: agent.spec, ...(problems.length > 0 ? { problems } : { config }), ...setupOf(frozen, agent) };
};

/** `tools` has the names of the functions, if they were given by name. */
const toolsOf = (names?: readonly string[]) => names && Object.fromEntries(names.map((name) => [name, () => undefined]));

export const agents: Part = {
  table: (frozen) => ({
    "agent.draft": ({ draft }: { draft: Draft }) => compiled(frozen, () => fromDraft(frozen, draft)),
    "agent.config": ({ config }) => compiled(frozen, () => fromNamed(frozen, config)),
    "agent.draft.problems": ({ draft }: { draft: Draft }) => problemsOf(() => fromDraft(frozen, draft)),
    "agent.config.problems": ({ config, tools }) => problemsOf(() => fromNamed(frozen, config, toolsOf(tools))),
    "agent.values": ({ config, fact, inputs }) => plainValues(frozen, frozen.define.valuesOf(fromNamed(frozen, config).makers.get(fact).needs, inputs)),
    "schema.agent": () => frozen.schema.agentSchema,
    "schema.faults": ({ schema, value }) => frozen.schema.faults(schema, value),
  }),

  async cases(frozen, r, much) {
    const good = await examplesOf(frozen);
    const { written, conditions } = drafts(frozen);
    const bases = [...configs(), ...good.filter(({ name }) => !["03-kinds", "19-sales"].includes(name)).map(({ config }) => config)];
    const broken: Case[] = [];
    for (const config of bases) {
      for (let i = 0; i < 35 * much; i++) broken.push({ do: "agent.config.problems", in: { config: changed(config, r) }, random: true });
    }
    const draftBases: Draft[] = [...[...written, ...conditions.slice(0, 9)].filter((draft) => startsWell(frozen, draft)), ...good.map(({ draft }) => draft)];
    for (const draft of draftBases) {
      for (let i = 0; i < 10 * much; i++) broken.push({ do: "agent.draft.problems", in: { draft: changedDraft(draft, r) }, random: true });
    }
    return [
      ...cases("schema.agent", [{}]),
      ...good.flatMap(({ draft, config }): Case[] => [{ do: "agent.draft", in: { draft } }, { do: "agent.config", in: { config } }]),
      ...written.flatMap((draft) => cases(startsWell(frozen, draft) && !conditional(draft) ? "agent.draft" : "agent.draft.problems", [{ draft }])),
      ...conditions.map((draft): Case => ({ do: "agent.draft.problems", in: { draft }, random: true })),
      ...rawDrafts.map((draft): Case => ({ do: startsWell(frozen, draft) ? "agent.draft" : "agent.draft.problems", in: { draft } })),
      ...cases("agent.config", configs().map((config) => ({ config }))),
      ...brokenConfigs(),
      ...broken,
      ...valueCases(frozen, r, much),
      ...faultCases(frozen, r, much),
    ];
  },
};

/** The values for `do`. A list of choices is written the way the engine stores it. */
export function plainValues({ define }: Frozen, values: Record<string, unknown>): unknown {
  const plain = (x: unknown): unknown => (define.isChoices(x) ? JSON.parse(define.encode({ "decorum:choices": (x as { items: unknown }).items })) : x);
  const isRecord = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x) && !define.isChoices(x);
  return Object.fromEntries(Object.entries(values).map(([name, x]) => [name, isRecord(x) ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, plain(v)])) : plain(x)]));
}

async function examplesOf(frozen: Frozen) {
  const all = [];
  for (const name of frozen.examples.names as string[]) {
    const agent = (await frozen.examples.load(name)).make();
    const draft = draftOf(frozen, agent.options);
    const same = fromDraft(frozen, JSON.parse(JSON.stringify(draft)));
    if (JSON.stringify(same.spec) !== JSON.stringify(agent.spec)) throw new Error(`the draft of ${name} is a different agent`);
    all.push({ name, draft, config: toNamed(frozen, agent) });
  }
  return all;
}

const startsWell = (frozen: Frozen, draft: Draft): boolean => {
  try {
    fromDraft(frozen, draft);
    return true;
  } catch {
    return false;
  }
};

/** Whether it has a condition on a custom kind. `toConfig` would check the value, because it knows no custom kinds. */
const conditional = ({ facts }: Draft): boolean => {
  const custom = new Set(facts.filter(({ as }) => typeof as === "object" && "custom" in as).map(({ id }) => id));
  return facts.some(({ needs = [] }) => needs.some((need) => custom.has(need.fact as number) && Object.keys(need).length > 2));
};

/** Agents written in code. Each of them shows something, and most of them are mistakes. */
function drafts(frozen: Frozen): { written: Draft[]; conditions: Draft[] } {
  const { act, answered, ask, atLeast, atMost, either, given, infer, is, isNot, know, language, lookup, pick, say, watch } = frozen.define;
  const { date, dateIn, digits, email, number, oneOf, phone, phoneIn, text, time, timeIn, yesNo, yesNoAs } = frozen.kinds;
  const role = "You are Robin.";
  const none = () => undefined;
  const work = { confirm: false, do: none };
  const both = ["en", "es"];
  const quiet = { fillers: [], fallback: "?" };
  const booking = (book: object, options: object = {}) => ({ role, ...options, can: { book: act("book", { ...work, ...book }) } });
  const day = ask("which day"), phoneNumber = ask("their phone"), mail = ask("their address for email");
  const allergies = ask("their allergies", { optional: true });
  const secret = lookup("something secret", { secret: true, do: none });
  const amount = ask("the amount", { as: number }), pin = ask("the PIN", { secret: true });
  const pay = (confirm: unknown, needs: object = { amount }, more: object = {}) => ({ role: "x", can: { pay: act("pay", { needs, confirm, do: none, ...more }) } });
  const contact = { contact: either({ email: ask("their email") }, { phone: ask("their phone number") }) };
  const who = { who: either({ email: ask("their email") }, { customer: given("the customer", { secret: true }) }) };
  const layers = (deep: number, wide = 3) => {
    const letters = [..."abcdefgh"].slice(0, wide);
    let layer = Object.fromEntries(letters.map((x) => [x, ask(x)]));
    for (let depth = 0; depth < deep; depth++) {
      const needs = layer;
      layer = Object.fromEntries(letters.map((x) => [`${x}${depth}`, lookup(`${x}${depth}`, { needs, do: none })]));
    }
    return layer;
  };
  /** An agent with exactly this many paths through its needs. */
  const paths = (total: number) => {
    const all: [name: string, paths: number, fact: object][][] = [["a", "b", "c"].map((x) => [x, 1, ask(x)])];
    for (let depth = 0; depth < 7; depth++) {
      const needs = Object.fromEntries(all[0]!.map(([name, , fact]) => [name, fact]));
      all.unshift(["a", "b", "c"].map((x) => [`${x}${depth}`, 1 + 3 * all[0]![0]![1], lookup(`${x}${depth}`, { needs, do: none })]));
    }
    let left = total;
    return Object.fromEntries(all.flat().filter(([, count]) => count <= left && ((left -= count), true)).map(([name, , fact]) => [name, fact]));
  };
  const chain = (deep: number) => {
    let last = ask("the start");
    for (let i = 0; i < deep; i++) last = lookup(`step ${i}`, { needs: { [`s${i}`]: last }, do: none });
    return last;
  };
  const kinds = { text, number, digits: digits(6), yesNo, date, dateIn: dateIn("de-DE"), time, timeIn: timeIn("de-DE"), phone, phoneIn: phoneIn("+1"), email, oneOf: oneOf("small", "large"), yesNoAs: yesNoAs("it is", "it is not") };
  /** Every kind with every condition, right and wrong. */
  const conditions = Object.entries(kinds).flatMap(([name, kind]) => {
    const fact = () => ask(`a ${name}`, { as: kind });
    const values = [
      true, false, null, 5, -0.5, "", "yes", "5", "2027-01-14", "2027-1-4", "2027-02-30", "18:30", "8:05", "+13125550100", "312 555 0100", "a@b.co", "small", "Small", "123456", ["x"], { a: 1 },
    ];
    return [...values.map((value) => is(fact(), value)), isNot(fact(), 7), isNot(fact(), "x"), answered(fact()), atMost(fact(), 5), atLeast(fact(), -2.5)].map((x) => booking({ needs: { it: x } }));
  });

  // One of everything.
  const whole = () => {
    const size = ask("the size", { as: oneOf("small", "large") });
    const mobile = ask("the number", { as: phoneIn("+1"), secret: true });
    const broken = ask("whether it is broken", { as: yesNoAs("it is broken", "it works") }), member = ask("whether they are a member", { as: yesNo });
    const approval = given("an approval", { lasts: 1000 }), bike = given("the bike", { chosen: true, secret: true });
    const notice = say("Calls are recorded."), mood = infer("their mood", { needs: { notice } });
    const terms = lookup("the terms", { needs: { mobile, mail: ask("the address", { as: email }) }, do: none, secret: true, refresh: 5000, wait: "One moment.", limit: 4000, tries: 2 });
    const list = lookup("the list", { needs: { day: ask("der Tag", { as: dateIn("de-DE") }) }, do: none, text: () => "" });
    const one = pick("which one", { list }, { needs: { when: ask("when", { as: time }) }, lasts: 10 });
    const code = ask("the code", { as: digits(6), slow: true });
    const checked = lookup("whether the code is right", { needs: { code }, suppose: false, tries: 3, do: none });
    const sum = ask("the amount", { as: number, lasts: 60_000 });
    const buy = act("pay", {
      needs: {
        one, bike, terms, mood: answered(mood), member: answered(member), size: [isNot(size, "small"), isNot(size, "large")], amount: [atLeast(sum, 0.5), atMost(sum, 100)],
        why: either({ approval, broken }, { member: is(member, true), amount: atMost(sum, 10) }),
      },
      confirm: "Pay {amount} for {one}, a {size} one, because {why}, in a {mood} mood?", button: true, do: none, done: "Paid {amount}.", unsure: "Did I pay {amount}?", changes: [list], limit: 9, tries: 1, wait: "Paying.",
    });
    return {
      role, can: { buy, one, connect: act("connect them to a person", { ...work, away: true }), checked }, always: { quiet: act("write it down", { ...work, needs: { amount: sum }, again: true }) },
      knows: { hours: "Nine to five.", fees: know("the fees", "Two percent.", { needs: { member } }) },
      guidance: ["Be brief."], human: true, bare: true, pace: { first: 5 }, fillers: ["Hm."], fallback: "Pardon?",
    };
  };
  const spoken = (extra: object = {}, lines: object = {}) => {
    const when = ask("the day", { as: date }), note = ask("a message", { optional: { en: "no message", es: "nada" } });
    const faulty = ask("whether it is faulty", { as: yesNoAs({ en: "it is faulty", es: "está averiado" }, { en: "it works", es: "funciona" }) });
    const slots = lookup("the times", { needs: { when, language }, do: none, text: () => "", wait: { en: "I look at {when}.", es: "Miro {when}." } });
    const slot = pick("the time", { slots });
    const notice = say({ en: "Calls are recorded.", es: "Se graban las llamadas." });
    return {
      role, languages: both, opening: { en: "Hello.", es: "Hola." }, fillers: { en: ["Hm."], es: ["A ver."] }, fallback: { en: "Pardon?", es: "¿Cómo?" }, always: { notice },
      can: {
        book: act("book", {
          needs: { slot, note, faulty: answered(faulty) }, confirm: { en: "{slot}, {note}, {faulty}?", es: "¿{slot}, {note}, {faulty}?" }, done: { en: "Booked for {slot}.", es: "Reservado: {slot}." },
          unsure: "?", do: none, ...lines,
        }),
      },
      ...extra,
    };
  };
  const weight = ask("their weight", { as: { hint: "a weight in kilos, like 72.5", read: none } });

  const all: object[] = [
    whole(), spoken(), { role }, { role: "", can: {} }, booking({}),
    // Custom kinds and code that gives the text.
    booking({ needs: { weight } }), booking({ needs: { weight: is(weight, "heavy") } }), booking({ needs: { weight: atMost(weight, 100) } }),
    { role, can: { m: ask("money", { as: { hint: "", read: none } }), n: lookup("a", { do: none, text: () => "" }) } },
    // Names.
    { role, can: { phone: phoneNumber, mobile: phoneNumber } }, { role, can: { a: phoneNumber, b: phoneNumber, c: phoneNumber } }, { role, can: { a: day }, always: { b: day }, knows: { c: day } },
    booking({ needs: { day, first: lookup("the first visit", { needs: { day: ask("the day of the first visit") }, do: none }) } }),
    booking({ needs: { day: [isNot(day, "x"), isNot(ask("another day"), "y")] } }), booking({ needs: { x: either({ day }, { day: ask("another day") }) } }),
    { role, can: { today: day, "first-name": phoneNumber } }, { role, can: { "": day, "1st": phoneNumber, "größe": mail, "日": allergies, _x9: amount, "a b": pin } },
    { role, always: { today: day } }, booking({ needs: { today: ask("their day of birth") } }), booking({ needs: { book: ask("which book") } }), { role, can: { a: day }, knows: { a: "A text." } },
    { role, can: { constructor: day, toString: phoneNumber, hasOwnProperty: mail } }, booking({ needs: { payAgreed: day, bookAgreed: phoneNumber }, confirm: "{payAgreed} {bookAgreed}?" }),
    { role, can: { book: act("book", { ...work, confirm: "Now?" }), bookAgreed: ask("x") } },
    // The built-in facts.
    booking({ needs: { language } }), booking({ needs: { language } }, { languages: both, ...quiet }), booking({ needs: { tongue: language } }), booking({ needs: { "1st": language } }), booking({ needs: { tongue: language } }, { languages: both, ...quiet }),
    { role, languages: both, ...quiet, can: { language: ask("a language") } }, { role, can: { language: ask("a language") } }, { role, languages: ["en"], can: { language } },
    { role, languages: ["en"], can: { a: act("a", { ...work, changes: [language] }) } }, booking({ needs: { language: is(language, "es") } }, { languages: both, ...quiet }),
    booking({ needs: { language: atMost(language, 5) } }, { languages: both, ...quiet }), booking({ needs: { x: either({ language: is(language, "es") }, { day }) } }, { languages: both, ...quiet }),
    { role, languages: ["en"], knows: { a: know("a", "A.", { needs: { language: is(language, "de") } }) } }, booking({ needs: { language }, confirm: "In {language}?" }, { languages: both, ...quiet }),
    // `changes`.
    { role, can: { cancel: act("cancel", { ...work, changes: [lookup("their visits", { do: none })] }) } }, { role, can: { a: act("a", { ...work, changes: [amount, day] }), day } },
    { role, can: { a: act("a", { ...work, changes: [] }) } }, { role, can: { a: act("a", { ...work, needs: { day }, changes: [day] }) } }, { role, can: { a: act("a", { ...work, changes: [phoneNumber] }), z: phoneNumber } },
    // Reference text.
    { role, knows: { fees: phoneNumber } }, { role, knows: { price: lookup("the price", { do: none }) } }, { role, knows: { a: say("A.") } }, booking({ needs: { fees: know("the fees", "$40") } }),
    { role, can: { fees: know("the fees", "$40", { needs: { day } }) } }, { role, always: { fees: know("the fees", "$40") } }, { role, knows: { a: "", b: " " } },
    { role, knows: { fees: know("the fees", "$40", { needs: { allergies } }) } }, { role, knows: { a: know("a", ""), b: know("", "B") } },
    // Lines and confirm lines.
    pay("Pay {amount}?"), pay("Pay {amout}?"), pay("Pay?"), pay(""), pay(" "), pay("Pay { amount }, {amount}?"), pay("Pay {}{amount}?"), pay("Pay {amount"), pay("{{amount}}"), pay("Pay amount}?"), pay("Pay {amount.value}?"),
    pay("Pay with {contact}?", contact), pay("Pay with {email}?", contact), pay("Pay?", contact), pay("Pay?", who), pay("Pay with {who}?", who), pay("Pay {amount}?", { amount, pin }), pay("Pay {amount} with {pin}?", { amount, pin }),
    booking({ needs: { day }, confirm: "Shall I book it?" }), booking({ done: "We will call {phone}." }), booking({ done: "Booked: {book}." }), booking({ confirm: "Book {book}?" }), booking({ wait: "I book {book}." }),
    booking({ needs: { day }, wait: "I look at {day}.", done: "{day} is done.", unsure: "Is {day} done?" }), booking({ needs: { pin }, done: "{pin}", unsure: "{pin}", wait: "{pin}" }),
    booking({ needs: { contact: either({ phone: phoneNumber }, { mail }) }, confirm: "We will use {phone}. All right?" }), booking({ needs: { contact: either({ phone: ask("their phone", { secret: true }) }, { mail }) }, confirm: "We will use {mail}. All right?" }),
    booking({ needs: { patient: secret }, confirm: "For {patient}?" }), booking({ needs: { allergies }, confirm: "With {allergies}?" }), booking({ needs: { x: ask("x", { optional: "nothing" }) }, confirm: "With {x}?" }),
    booking({ needs: { x: ask("x", { optional: "" }) }, confirm: "With {x}?" }), { role, can: { privacy: say("") } }, { role, can: { privacy: say(" ") } }, { role, always: { s: say("It is {day}.") } }, { role, always: { s: say("It is {day}.", { needs: { day } }) } },
    { role, always: { s: say("It is {today}.") } }, { role, always: { s: say("{s}") } }, { role, can: { a: lookup("a", { do: none, wait: "{a}" }) } }, { role, can: { a: lookup("a", { do: none, wait: "" }) } },
    booking({ needs: { it: infer("whether it is urgent", { as: yesNo }) }, confirm: "Now?" }), booking({ needs: { it: answered(infer("whether it is urgent", { as: yesNo })) }, confirm: "Now, {it}?" }),
    booking({ needs: { gas: watch("they smell gas") }, confirm: "Now?" }), booking({ needs: { x: given("x") }, confirm: "Now?" }), booking({ needs: { x: given("x", { chosen: true }) }, confirm: "Now?" }), booking({ needs: { day }, button: true }),
    // Needs.
    { role, can: { a: act("a", { ...work, needs: { contact: either() } }) } }, { role, can: { a: act("a", { ...work, needs: { contact: either({}) } }) } }, { role, can: { a: lookup("a", { needs: { b: either({ amount }, {}) }, do: none }) } },
    booking({ needs: { a: [] } }), booking({ needs: { x: either({ a: [] }, { day }) } }), booking({ needs: { outer: either({ inner: either({ day }) }) } }), booking({ needs: { outer: either({ inner: either({ day }), mail }, { other: either() }) } }),
    booking({ needs: { day: [day] } }), booking({ needs: { day: [day, answered(day)] } }), booking({ needs: { amount: [atLeast(amount, 1), atMost(amount, 0)] } }), booking({ needs: { x: either({ day }, { day: is(day, "x") }) } }),
    booking({ needs: { regular: ask("whether they have been here before", { as: yesNo, optional: true }) } }), booking({ needs: { regular: answered(ask("whether they have been here before", { as: yesNo, optional: "not said" })) } }),
    booking({ needs: { regular: is(ask("whether they have been here before", { as: yesNo, optional: true }), true) } }), booking({ needs: { regular: is(ask("whether they have been here before", { as: yesNo }), "yes") } }),
    booking({ needs: { x: either({ regular: ask("r", { as: yesNoAs("a", "b"), optional: true }) }, { day }) } }), booking({ needs: { day: atMost(day, 5) } }), booking({ needs: { gas: is(watch("gas"), "yes") } }),
    booking({ needs: { gas: atLeast(watch("gas"), 1) } }), booking({ needs: { gas: is(watch("gas"), false) } }), booking({ needs: { x: is(lookup("x", { do: none }), 5), y: atMost(given("y"), 0.0001) } }),
    { role, can: { gift: ask("gift", { optional: true, unasked: true }) } }, { role, can: { gift: ask("gift", { unasked: true }) } }, booking({ needs: { gift: ask("gift", { unasked: true }) } }), booking({ needs: { gift: ask("gift", { optional: true, unasked: true }) } }),
    { role, can: { a: infer("a", { optional: true }) } }, { role, can: { a: ask("a", { optional: true, secret: true }) } }, { role, can: { a: ask("a", { optional: "x", secret: true }) } },
    // `pick`.
    { role, can: { visit: pick("which visit", { visits: secret }) } }, { role, can: { visit: pick("which visit", { visits: day }) } }, { role, can: { visit: pick("which visit", { visits: given("visits") }) } },
    { role, can: { visit: pick("which visit", { visits: secret }, { needs: { visits: secret, day } }) } }, { role, can: { visit: pick("which visit", { visits: act("visits", work) }) } }, { role, can: { visit: pick("v", { visits: pick("w", { visits: day }) }) } },
    booking({ needs: { visit: is(pick("which visit", { visits: given("visits") }), "x") } }), { role, can: { visit: pick("which visit", { visits: given("visits", { secret: true }) }) } },
    // Limits of time and tries.
    { role, pace: { limit: 0 }, can: { a: lookup("a", { tries: 0, limit: 0, do: none }) } }, { role, pace: { first: 0, again: 0, quiet: 1, nudges: 0, watch: 0 } }, { role, pace: { first: 10, again: 20, limit: 5 }, can: { a: lookup("a", { limit: 5, do: none }) } },
    { role, can: { a: ask("a", { lasts: 0 }) } }, { role, can: { a: lookup("a", { refresh: 0, do: none }) } }, booking({ away: true, limit: 0 }), booking({ away: true }), booking({ away: true, limit: 5 }), booking({ away: true, wait: "I connect you.", tries: 2 }),
    // Too many paths, and just not too many.
    { role, can: { goal: act("do it", { ...work, needs: layers(5) }) } }, { role, can: { goal: act("do it", { ...work, needs: layers(7) }) } }, booking({ needs: layers(8) }), { role, can: { goal: act("do it", { ...work, needs: layers(24) }) } },
    { role, can: paths(5000) }, { role, can: paths(5001) }, { role, can: layers(8) }, { role, can: { small: lookup("x", { do: none }), ...layers(8) } }, { role, can: layers(6), always: layers(6), knows: { k: know("k", "K.", { needs: layers(6) }) } }, { role, can: { goal: act("do it", { ...work, needs: layers(3, 8) }) } }, { role, can: { goal: act("do it", { ...work, needs: layers(4, 7) }) } },
    { role, can: { last: chain(40) } }, { role, can: { last: chain(200) } },
    // Languages.
    { role, opening: { en: "Hi", es: "Hola" } }, { role, opening: {} }, { role, languages: ["en", "es", "es"], opening: { en: "Hi", fr: "Salut" } }, { role, languages: [] }, { role, languages: ["en"] }, { role, languages: ["de"] }, { role, languages: ["en", "de"] },
    { role, languages: ["en-GB", "EN", "english"] }, { role, languages: ["de"], ...quiet }, { role, languages: ["en", "es_MX"], ...quiet }, { role, languages: ["", "x", "e", "en-", "de-DE-1996", "i-klingon", "zh-Hant-TW", "root", "de-de"], ...quiet },
    { role, languages: ["es", "en"], opening: "Hola.", fillers: { es: ["A ver."] }, fallback: { es: "¿Cómo?", en: "What?" } }, { role, languages: both, opening: { en: "", es: "Hola." }, fillers: [], fallback: { en: "", es: "¿Cómo?" } }, { role, languages: both, ...quiet, fillers: { en: ["Hm."], es: [] } }, { role, fillers: { en: ["Hm."] }, fallback: { en: "What?" } },
    booking({ needs: { day }, confirm: { en: "On {day}?", es: "¿Sí?" } }, { languages: both, ...quiet }), booking({ needs: { day }, confirm: { en: "On {day}?" } }, { languages: both, ...quiet }), booking({ needs: { day }, confirm: "On {day}?" }, { languages: both, ...quiet }),
    booking({ needs: { day }, confirm: { en: "On {day}?", es: "¿{day}?", fr: "{day}?" } }, { languages: both, ...quiet }), booking({ needs: { day }, confirm: { es: "¿{day}?", en: "On {day}?" }, done: { es: "Hecho {x}.", en: "Done." } }, { languages: both, ...quiet }),
    booking({ needs: { x: ask("x", { optional: { en: "none" } }) } }, { languages: both, ...quiet }), booking({ needs: { x: ask("x", { optional: { en: "none", es: "" } }) }, confirm: "{x}?" }, { languages: both, ...quiet }),
    booking({ needs: { x: ask("x", { as: yesNoAs({ en: "a", es: "b" }, { en: "c" }) }) } }, { languages: both, ...quiet }), booking({ needs: { x: ask("x", { as: yesNoAs({ en: "a" }, "c") }) } }), { role, always: { s: say({ en: "Hello.", es: "Hola." }) } },
    { role, languages: both, ...quiet, always: { s: say({ es: "Hola." }) } }, { role, languages: both, ...quiet, always: { s: say({ en: "", es: "Hola." }) } }, { role, languages: both, ...quiet, can: { a: lookup("a", { do: none, wait: { en: "Hm.", es: "{b}" } }) } },
    spoken({ languages: ["en", "es", "fr"] }), spoken({ languages: ["es", "en"] }), spoken({ languages: ["en"] }), spoken({ languages: undefined }), spoken({}, { confirm: { en: "{slot}?", es: "¿{slot}, {note}?" } }),
    spoken({}, { done: { en: "Booked.", es: "Reservado: {x}." } }), spoken({}, { unsure: { en: "Did I book {slot}?", es: "" } }), spoken({}, { unsure: { en: "Did I book {slot}?" } }), spoken({}, { away: true, wait: { en: "I connect you.", es: "" } }),
    // Locales.
    ...["de-DE", "de_DE", "", "x", "en-US-u-hc-h23", "zz-ZZ", "deutsch", "de-DE-DE"].flatMap((locale) => [{ role, can: { day: ask("which day", { as: dateIn(locale) }) } }, { role, can: { at: infer("when", { as: timeIn(locale) }) } }]),
  ];
  const draftsOf = (list: readonly object[]) => list.map((options) => draftOf(frozen, options as Record<string, any>));
  return { written: draftsOf(all), conditions: draftsOf(conditions) };
}

const row = (count: number, entry: (i: number) => object) => Array.from({ length: count }, (_, i) => entry(i));

/** Drafts that can't be written in TypeScript without a trick, or where a function throws before there is an agent. */
const rawDrafts: Draft[] = [
  // A `pick` needs exactly one list, and no condition on it.
  { role: "x", facts: [{ id: 1, pick: "which visit", from: [] }], can: [{ name: "visit", fact: 1 }] },
  { role: "x", facts: [{ id: 1, given: "a" }, { id: 2, given: "b" }, { id: 3, pick: "which visit", from: [{ name: "a", fact: 1 }, { name: "b", fact: 2 }] }], can: [{ name: "visit", fact: 3 }] },
  { role: "x", facts: [{ id: 1, given: "a" }, { id: 2, pick: "which visit", from: [{ name: "a", fact: 1 }], needs: [{ name: "a", fact: 1, answered: true }] }], can: [{ name: "visit", fact: 2 }] },
  { role: "x", facts: [{ id: 1, given: "a" }, { id: 2, given: "b" }, { id: 3, pick: "which visit", from: [{ name: "a", fact: 1 }], needs: [{ name: "a", fact: 2 }] }], can: [{ name: "visit", fact: 3 }] },
  { role: "x", facts: [{ id: 1, given: "a" }, { id: 2, pick: "which visit", from: [{ name: "a", fact: 1 }], needs: [{ name: "a", fact: 1 }] }], can: [{ name: "visit", fact: 2 }] },
  // Limits that can't be compared with exactly.
  ...[0.00001, 1_000_000_000_000, -0.12345, 1e300, 900_719_925_474, 0.1234, -900_000_000_000, 900_719_925_475].map((atMost): Draft => (
    { role: "x", facts: [{ id: 1, ask: "the amount", as: "number" }, { id: 2, act: "pay", confirm: false, needs: [{ name: "amount", fact: 1, atMost }] }], can: [{ name: "pay", fact: 2 }] }
  )),
  ...["US", "+0", "+1234", "1", "", "+44"].map((phone): Draft => ({ role: "x", facts: [{ id: 1, ask: "their number", as: { phone } }], can: [{ name: "a", fact: 1 }] })),
  // Every kind.
  { role: "x", facts: ["text", "number", "yesNo", "date", "time", "phone", "email", { digits: 4 }, { date: "de-DE" }, { time: "de-DE" }, { phone: "+44" }, { yesNo: ["it is faulty", "it works"] }, { oneOf: ["small", "large"] }, { custom: "a color" }].map((as, i) => ({ id: i + 1, [i % 2 === 0 ? "ask" : "infer"]: `fact ${i}`, as })), always: Array.from({ length: 14 }, (_, i) => ({ name: `f${i}`, fact: i + 1 })) },
  // Several conditions on one fact. In JSON, the ones that don't exclude each other share an entry.
  ...[[{ isNot: 3 }, { isNot: 4 }, { atMost: 9 }], [{ atLeast: 1 }, { atMost: 9 }, { isNot: 3 }, { isNot: 4 }, { isNot: 5 }], [{ answered: true }, { is: 3 }, { is: 3 }], [{}, { atMost: 9 }, {}, { atLeast: 1 }]].map((all): Draft => (
    { role: "x", facts: [{ id: 1, ask: "the amount", as: "number" }, { id: 2, act: "pay", confirm: false, needs: [{ name: "amount", all: all.map((x) => ({ fact: 1, ...x })) }] }], can: [{ name: "pay", fact: 2 }] }
  )),
  // The names in messages are found word by word.
  ...["pay2", "größe", "_pay", "p", "支付"].map((name): Draft => ({ role: "x", facts: [{ id: 1, ask: "the amount" }, { id: 2, act: "pay", confirm: "Pay {sum}?", needs: [{ name: "amount", fact: 1 }] }], can: [{ name, fact: 2 }] })),
  { role: "x", facts: [{ id: 1, act: "pay", confirm: "Pay?", changes: [2] }, { id: 2, given: "a \"b\": c, or payAgreed" }], can: [{ name: "pay", fact: 1 }] },
  { role: "x", facts: [{ id: 1, act: "check them", confirm: false, secret: true, limit: 0.5, tries: 2 }, { id: 2, lookup: "the code", secret: true, refresh: 0, suppose: false }], can: [{ name: "check", fact: 1 }, { name: "code", fact: 2 }] },
  { role: "x", ...{ languages: ["es"], fillers: [], fallback: "?" }, facts: [{ id: 1, say: { es: "Hola.", en: "Hello." } }], always: [{ name: "hello", fact: 1 }], can: [{ name: "welcome", fact: 1 }] },
  // Facts that need themselves.
  { role: "x", facts: [{ id: 1, ask: "a", needs: [{ name: "b", fact: 2 }] }, { id: 2, ask: "b", needs: [{ name: "a", fact: 1 }] }], can: [{ name: "a", fact: 1 }] },
  { role: "x", facts: [{ id: 1, ask: "a", needs: [{ name: "a", fact: 1 }] }], can: [{ name: "a", fact: 1 }] },
  { role: "x", facts: [{ id: 1, ask: "a", needs: [{ name: "b", fact: 1 }] }], can: [{ name: "a", fact: 1 }] },
  { role: "x", facts: [{ id: 1, lookup: "a", needs: [{ name: "c", fact: 3 }] }, { id: 2, lookup: "b", needs: [{ name: "a", fact: 1 }] }, { id: 3, lookup: "c", needs: [{ name: "b", fact: 2 }] }], always: [{ name: "b", fact: 2 }] },
  // Something that nothing refers to is ignored, and so are the numbers themselves and the order of the facts.
  { role: "x", facts: [{ id: 7, ask: "a" }, { id: 3, ask: "b", needs: [{ name: "a", fact: 9 }] }, { id: 9, ask: "c", as: "number" }], can: [{ name: "b", fact: 3 }] },
  // More of everything.
  { role: "x", facts: row(60, (i) => ({ id: i + 1, ask: `fact ${i}`, ...(i > 0 && { needs: [{ name: `f${i - 1}`, fact: i }] }) })) as never, can: [{ name: "f59", fact: 60 }] },
];

/** Agents that start, as plain data. */
function configs(): any[] {
  const table = {
    role: "You are Robin, the AI host of Trattoria Verde.",
    opening: "Trattoria Verde, this is Robin, the AI host.",
    facts: {
      guests: { ask: "how many guests", as: "number" },
      day: { ask: "which day", as: "date" },
      tables: { lookup: "free tables", needs: ["guests", "day"] },
      time: { pick: "the time they chose", from: "tables" },
      book: { act: "book a table", needs: ["guests", "day", "time"], confirm: "A table for {guests} on {day} at {time}. Shall I book it?", done: "It's booked." },
    },
    can: ["book"],
    knows: { menu: "There is a vegan menu every night." },
  };
  const bank = {
    $schema: "https://decorumhq.com/schema/agent.json", role: "You are Kim, the assistant of a small bank.", languages: ["en", "es"], opening: { en: "Hello.", es: "Hola." }, human: true, bare: false,
    facts: {
      amount: { ask: "the amount", as: "number", lasts: 60000 }, member: { ask: "whether they are a member", as: "yesNo", optional: { en: "not said", es: "no lo ha dicho" } },
      code: { ask: "the code", as: { digits: 6 }, secret: true, slow: true }, approval: { given: "an approval", chosen: true }, danger: { watch: "somebody threatens them" }, mood: { infer: "their mood", as: { oneOf: ["calm", "upset"] }, optional: true },
      account: { lookup: "their account", needs: ["code"], secret: true, tries: 3, refresh: 5000, suppose: false, wait: { en: "One moment.", es: "Un momento." } },
      notice: { say: { en: "Calls are recorded.", es: "Las llamadas se graban." }, needs: ["language"] },
      pay: {
        act: "pay", needs: ["account", "notice", { fact: "amount", atLeast: 0.5, atMost: 1000 }, { fact: "member", answered: true }, { either: [["approval"], [{ fact: "amount", atMost: 10 }, { fact: "danger", is: false }]], as: "why" }],
        confirm: { en: "Pay {amount}, {member}, {why}?", es: "¿Pago {amount}, {member}, {why}?" }, button: true, done: { en: "Paid.", es: "Pagado." }, unsure: "?", changes: ["account"], again: true, limit: 5000, tries: 1,
      },
      connect: { act: "connect them", confirm: false, away: true },
    },
    can: ["pay", "connect"], always: ["danger", "mood"], knows: { hours: "Nine to five.", fees: { know: "the fees", text: "Two percent.", needs: [{ fact: "language", isNot: "fr" }] } },
    guidance: ["Be brief."], pace: { first: 1000, again: 5000, limit: 9000, quiet: 8000, nudges: 1, watch: 500 }, fillers: { en: ["Hm."], es: ["A ver."] }, fallback: { en: "Pardon?", es: "¿Cómo?" },
  };
  const small = { role: "x", facts: { a: { ask: "a", as: "yesNo" }, go: { act: "go", confirm: false, needs: [{ fact: "a", is: true }] } }, can: ["go"] };
  return [table, bank, small, { role: "x", facts: {} }];
}

/** Broken agents as plain data, written by hand. */
function brokenConfigs(): Case[] {
  const [table, bank] = configs();
  const role = "x";
  const facts = table.facts;
  const go = (...needs: unknown[]) => ({ act: "go", confirm: false, needs });
  const member = { ask: "whether they are a member", as: "yesNo" };
  const nested = (depth: number, inside: unknown): unknown => (depth === 0 ? inside : { either: [[nested(depth - 1, inside)]], as: `e${depth}` });
  const discount = { code: { given: "a code" }, discount: { ask: "the discount", as: "number" } };
  const allowed = { either: [["code"], [{ fact: "discount", atMost: 10 }]], as: "discount" };
  const visits = (...needs: unknown[]) => ({ role, facts: { visits: { lookup: "x" }, go: go("visit"), visit: { pick: "x", from: "visits", needs } }, can: ["go"] });
  const limited = (limits: object) => ({ ...table, facts: { ...facts, tables: { lookup: "x", needs: [{ fact: "guests", ...limits }, "day"] } } });
  const one = (fact: unknown, more: object = {}) => ({ role, facts: { a: fact, b: { ask: "b" } }, can: ["a"], always: ["b"], ...more });
  /** What can be in a field, whatever the field is. */
  const values = [null, true, false, 0, 1, -1, 1.5, 11, 101, 1e21, "", " ", "x", "text", [], ["x"], [1], [""], {}, { en: "x" }, { en: 1 }, { en: "" }, { x: "y" }];
  const everything = {
    ask: { ask: "a", as: "text", needs: [], lasts: 5, secret: true, optional: true, unasked: true, slow: true }, infer: { infer: "a", as: "text", needs: [], lasts: 5, secret: true, optional: true },
    pick: { pick: "a", from: "b", needs: [], lasts: 5, secret: false }, lookup: { lookup: "a", needs: [], wait: "w", limit: 5, tries: 1, secret: true, refresh: 5, suppose: true },
    act: { act: "a", needs: [], wait: "w", limit: 5, tries: 1, secret: true, confirm: "Now?", button: true, done: "d", unsure: "u", changes: [], again: true, away: true }, say: { say: "s", needs: [], lasts: 5 },
    watch: { watch: "a" }, know: { know: "a", text: "t", needs: [] }, given: { given: "a", lasts: 5, secret: true, chosen: true },
  };
  const kinds = ["text", "number", "yesNo", "date", "time", "phone", "email", "integer", "dates", "", { digits: 0 }, { digits: 1 }, { digits: 100 }, { digits: 101 }, { digits: 1.5 }, { digits: "6" }, { digits: 6, x: 1 }, { date: "" }, { date: "de-DE" }, { date: "de_DE" }, { time: "xx" },
    { time: 5 }, { phone: "+1" }, { phone: "1" }, { phone: "+0" }, { phone: "+1234" }, { phone: "" }, { yesNo: ["a"] }, { yesNo: ["a", "b"] }, { yesNo: ["a", "b", "c"] }, { yesNo: ["", "b"] }, { yesNo: [{ en: "a" }, "b"] }, { yesNo: [{ en: "" }, 5] }, { yesNo: "a" }, { oneOf: [] },
    { oneOf: ["a", ""] }, { oneOf: "a" }, { oneOf: [1] }, { oneOf: ["a", "a"] }, { digits: 5, date: "de" }, {}, [], null, 5];
  const needs = ["b", "a", "c", "", "today", "language", 5, null, {}, [], ["b"], { fact: "b" }, { fact: "" }, { fact: "c" }, { fact: 5 }, { fact: "b", answered: true }, { fact: "b", answered: false }, { fact: "b", is: null }, { fact: "b", is: "x" }, { fact: "b", is: 5 },
    { fact: "b", isNot: { x: [1, null] } }, { fact: "b", atMost: "5" }, { fact: "b", atMost: 5 }, { fact: "b", atLeast: 0.00001 }, { fact: "b", between: 5 }, { either: [] }, { either: [], as: "x" }, { either: [[]], as: "x" }, { either: [["b"]] }, { either: [["b"]], as: "" },
    { either: [["b"]], as: "x" }, { either: [["b"], ["c"]], as: "x" }, { either: ["b"], as: "x" }, { either: "b", as: "x" }, { either: [["b", { fact: "b", atMost: 5 }]], as: "x" }, { either: [["b"]], as: "b" }, { either: [["b"]], as: "x", fact: "b" }, { as: "x" }, { either: [["b"], ["b"]], as: "a b" }];
  const list: unknown[] = [
    null, 5, "x", [], {}, { role }, { facts: {} }, { ...table, rolle: "x" }, { ...table, role: " " }, { ...table, role: 5 }, { ...table, facts: { ...facts, day: { ask: "x", as: "dates" } } }, { ...table, facts: { ...facts, day: { asks: "x" } } }, { ...table, facts: { ...facts, book: { act: "x" } } },
    { ...table, facts: { ...facts, tables: { ...facts.tables, limit: 1.5 } } }, { ...table, facts: { ...facts, tables: { lookup: "x", needs: ["guest", "day"] } } }, { ...table, facts: { ...facts, spare: { ask: "x" } } }, { ...table, can: ["book", "cancel"] }, { ...table, knows: { day: "x" } },
    { ...table, facts: { ...facts, day: { ask: "x", needs: ["time"] } } }, { ...table, facts: { ...facts, guests: { ask: "how many", as: { oneOf: [] } } } }, { rolle: role, facts: { day: {} } }, { role, facts: { book: { act: "book", confirm: false, needs: ["tabels"] } }, can: ["book"] },
    { role, facts: { tables: { lookup: "tables" } } }, { role, facts: { a: { ask: "a", needs: ["b"] }, b: { ask: "b", needs: ["a"] } }, can: ["a"] }, { role, facts: { a: { ask: "a", needs: ["a"] } }, can: ["a"] }, { role, facts: { a: { ask: "a", needs: ["a"] } } },
    { role, facts: { day: { ask: "day" }, time: { pick: "time", from: "day" } }, can: ["time"] }, { role, facts: { time: { pick: "time", from: "day" } }, can: ["time"] }, { role, facts: { time: { pick: "time", from: "time" } }, can: ["time"] }, { role, facts: { gift: { ask: "gift", unasked: true } }, can: ["gift"] },
    { role, facts: { fees: { ask: "fees" } }, knows: { fees: "$40" }, can: ["fees"] }, { role, facts: { fees: { ask: "fees" } }, knows: { fees: { know: "fees", text: "$40" } } }, { ...table, languages: ["en"], knows: { language: { know: "x", text: "x" } } }, { ...table, knows: { language: { know: "x", text: "x" } } },
    { role, languages: ["en"], facts: { language: { given: "x" } }, can: ["language"] }, { role, languages: ["en"], facts: {}, can: ["language"] }, { role, facts: {}, can: ["language"] }, { role, facts: {}, can: ["today"] }, { role, facts: { today: { ask: "x" } }, can: ["today"] },
    { role, facts: { a: { ask: "a" }, go: go(nested(2, "a")) }, can: ["go"] }, { role, facts: { a: { ask: "a" }, go: go(nested(12, { fact: "a", atMost: "5" })) }, can: ["go"] },
    ...[[allowed, "discount"], ["discount", allowed], [allowed, { fact: "discount", atLeast: 1 }], [allowed, allowed], [allowed], ["code", "code"], [{ fact: "discount", atMost: 5 }, { fact: "discount", atMost: 6 }], ["discount", { fact: "discount", atMost: 6 }, "discount"]].map((all) => ({ role, facts: { ...discount, go: go(...all) }, can: ["go"] })),
    visits(), visits("visits"), visits({ fact: "visits", answered: true }), visits("visits", { fact: "visits", isNot: 1 }), visits({ fact: "visits" }), visits({ either: [["visits"]], as: "visits" }), limited({ atLeast: 0.12345, atMost: 1e15 }), ...[0, -2.5, 0.1234, 900_000_000_000, 0.12345, -0.00001, 1e12, 1e300].map((atMost) => limited({ atMost })),
    { role, facts: { member: { ...member, optional: true }, go: go("member", { fact: "member", answered: true }) }, can: ["go"] }, { role, facts: { member: { ...member, optional: true }, go: go({ fact: "member", is: "yes" }, { fact: "member", atMost: 2 }) }, can: ["go"] },
    { role, facts: { a: { ask: "a" } }, can: ["a", "a"], always: ["a"] }, { role, facts: { a: { ask: "a" } }, can: ["", "a"] }, { role, facts: { a: { ask: "a" }, k: { know: "k", text: "K." } }, can: ["a", "k"] }, { role, facts: { a: { ask: "a", needs: ["k"] } }, can: ["a"], knows: { k: "K." } },
    { role, facts: { a: { act: "a", confirm: false, changes: ["b"] } }, can: ["a"] }, { role, facts: { a: { act: "a", confirm: false, changes: ["b"] }, b: { ask: "b" } }, can: ["a"] }, { role, facts: { a: { act: "a", confirm: false, changes: ["a"] } }, can: ["a"] }, { role, facts: { a: { act: "a", confirm: false, changes: ["language"] } }, can: ["a"], languages: ["en"] },
  ];
  /** Every field with every value. Most of the problems are the same for several of them. */
  const every: unknown[] = [
    ...values.flatMap((x) => Object.keys({ ...bank, x: 1 }).map((name) => ({ ...bank, [name]: x }))),
    ...Object.values(everything).map((fact) => one(fact)),
    ...Object.values(everything).flatMap((fact) => Object.keys({ ...fact, x: 1 }).flatMap((name) => values.map((x) => one({ ...fact, [name]: x })))),
    ...Object.values(everything).flatMap((fact) => Object.keys(fact).map((name) => one(Object.fromEntries(Object.entries(fact).filter(([key]) => key !== name))))),
    ...kinds.flatMap((as) => [one({ ask: "a", as }), one({ infer: "a", as }, { languages: ["en"] })]),
    ...needs.map((need) => one({ ask: "a", needs: [need] })), ...needs.flatMap((need, i) => [one({ lookup: "a", needs: ["b", need] }), one({ act: "a", confirm: "{b}?", needs: [need, needs[(i * 7 + 3) % needs.length]] })]),
    ...values.map((x) => one({ ask: "a", needs: [{ fact: "b", is: x }] })), ...["first", "again", "limit", "quiet", "nudges", "watch", "x"].flatMap((name) => values.map((x) => ({ role, facts: {}, pace: { [name]: x } }))),
  ];
  return [
    ...cases("agent.config.problems", list.map((config) => ({ config }))), ...randomCases("agent.config.problems", every.map((config) => ({ config }))),
    ...cases("agent.config.problems", [{ config: table, tools: ["tables"] }, { config: table, tools: [] }, { config: table, tools: ["tables", "book", "other"] }, { config: bank, tools: ["pay"] }, { config: { role, facts: { tables: { lookup: "tables" } }, can: ["tables"] }, tools: [] }]),
  ];
}

const copy = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;

/** Every object and list inside a value. */
const inside = (x: unknown): any[] => (typeof x === "object" && x !== null ? [x, ...Object.values(x).flatMap(inside)] : []);

const strange = [null, "", " ", 0, 5, -1, 1.5, true, false, [], {}, "x", "language", "today", "Ä", ["x"], { en: "x" }, { fact: "x" }, 1e15];

/** The same data with one to three random changes. Most of them keep the types, because a wrong type hides everything else. */
function changed(config: any, r: Random): any {
  const next = copy(config);
  const names = [...Object.keys(next.facts), ...Object.keys(next.knows ?? {})];
  const facts = () => Object.entries<any>(next.facts);
  if (names.length === 0) names.push("a");
  const withNeeds = () => facts().filter(([, fact]) => Array.isArray(fact.needs)).map(([, fact]) => fact);
  const needOf = (): unknown => r.one<() => unknown>([
    () => r.one(names), () => r.one(names), () => ({ fact: r.one(names), answered: true }), () => ({ fact: r.one(names), is: r.one([true, false, null, "x", 5, "2027-01-14", "18:30"]) }), () => ({ fact: r.one(names), isNot: r.one([true, "x", 5]) }),
    () => ({ fact: r.one(names), atMost: r.one([5, 0.5, -1, 0.00001]) }), () => ({ fact: r.one(names), atLeast: 1, atMost: r.one([2, 1e14]) }),
    () => ({ either: [[r.one(names)], [r.one(names), { fact: r.one(names), answered: true }]], as: r.one(["way", r.one(names)]) }), () => ({ either: [[r.one(names)]], as: "way" }),
  ])();
  const lines = () => inside(next).filter((x) => !Array.isArray(x)).flatMap((x) => Object.entries(x).filter(([key, value]) => typeof value === "string" && ["confirm", "done", "unsure", "wait", "say", "opening", "en", "es", "de"].includes(key)).map(([key]) => [x, key] as const));
  const ways: (() => void)[] = [
    // A name is wrong, or stands in the wrong place.
    () => { const list = r.one(inside(next).filter(Array.isArray)); if (list?.length > 0) list[r.below(list.length)] = r.one([...names, "nowhere", "today", "language"]); },
    () => { const [name] = r.one(facts()) ?? []; if (name === undefined) return; const x = next.facts[name]; delete next.facts[name]; next.facts[r.one(["other", "first-name", "today", "language", `${name}s`, "größe"])] = x; },
    () => { const fact = r.one(withNeeds()); if (fact) fact.needs.push(needOf()); },
    () => { const fact = r.one(withNeeds()); if (fact) fact.needs = [needOf(), needOf()]; },
    () => { const fact = r.one(withNeeds()); if (fact?.needs.length > 0) fact.needs.splice(r.below(fact.needs.length), 1); },
    () => { const [, fact] = r.one(facts()) ?? []; if (fact) fact.needs = [needOf()]; },
    () => { const [name] = r.one(facts()) ?? []; if (name) delete next.facts[name]; },
    () => { next.facts[r.one(["spare", "extra", r.one(names)])] = r.one<any>([{ ask: "x" }, { lookup: "x", needs: [needOf()] }, { given: "x" }, { act: "x", confirm: "Now?" }, { watch: "x" }, { say: "Hello {day}." }, { know: "x", text: "X." }, { pick: "x", from: r.one(names) }, { infer: "x", as: "yesNo", optional: true }]); },
    () => { next.can = [...(next.can ?? []), r.one([...names, "nowhere"])]; }, () => { next.always = [...(next.always ?? []), r.one([...names, "nowhere"])]; }, () => { next.knows = { ...next.knows, [r.one([...names, "text"])]: r.one<unknown>(["A text.", { know: "x", text: "X.", needs: [needOf()] }]) }; },
    // Lines and languages.
    () => { const at = r.one(lines()); if (at) at[0][at[1]] = `${at[0][at[1]]} {${r.one([...names, "nowhere"])}}`; }, () => { const at = r.one(lines()); if (at) at[0][at[1]] = String(at[0][at[1]]).replace(/\{\w+\}/, r.one(["", "{nowhere}", "{ day }"])); },
    () => { const at = r.one(lines()); if (at) at[0][at[1]] = r.one<unknown>(["", { en: "One.", es: "Uno." }, { en: "One." }, { fr: "Un." }]); }, () => { next.languages = r.one([["en"], ["en", "es"], ["es", "en"], ["en", "en"], ["en", "de_DE"], ["de"]]); }, () => { delete next.languages; },
    // Options.
    () => { const [, fact] = r.one(facts()) ?? []; if (fact) fact.as = r.one<unknown>(["number", "yesNo", "date", "email", { oneOf: ["a", "b"] }, { digits: 4 }, { yesNo: ["ja", "nein"] }, { date: "de_DE" }]); },
    () => { const [, fact] = r.one(facts()) ?? []; if (fact) fact[r.one(["secret", "optional", "unasked", "slow", "button", "away", "again", "chosen", "suppose"])] = r.chance(0.9); }, () => { const [, fact] = r.one(facts()) ?? []; if (fact) fact[r.one(["lasts", "refresh", "limit", "tries"])] = r.one([0, 1, 5000]); },
    () => { next.pace = { ...next.pace, [r.one(["first", "again", "limit", "quiet", "nudges", "watch"])]: r.one([0, 1, 5000, 11]) }; }, () => { const act = r.one(facts().filter(([, fact]) => "act" in fact)); if (act) act[1].changes = [r.one([...names, "nowhere"])]; },
    () => { const pick = r.one(facts().filter(([, fact]) => "pick" in fact)); if (pick) pick[1].from = r.one(names); }, () => { const [, fact] = r.one(facts()) ?? []; if (fact && "act" in fact) fact.confirm = r.one<unknown>([false, "Now?", "", `{${r.one(names)}}?`]); },
    // Anything at all.
    () => { const place = r.one(inside(next)); const key = r.one(Object.keys(place)); if (key !== undefined) place[key] = copy(r.one<unknown>(strange)); }, () => { const place = r.one(inside(next)); const key = r.one(Object.keys(place)); if (key !== undefined && !Array.isArray(place)) delete place[key]; },
    () => { const place = r.one(inside(next)); if (!Array.isArray(place)) place[r.one(["x", "ask", "needs", "about"])] = copy(r.one<unknown>(strange)); },
  ];
  for (let i = r.one([1, 1, 2, 3]); i > 0; i--) if (next.facts !== null && typeof next.facts === "object" && Object.values(next.facts).every((x) => typeof x === "object" && x !== null)) r.one(ways)();
  return next;
}

/** The same draft with one or two changes that only a draft can have, such as another name for a fact. */
function changedDraft(draft: Draft, r: Random): Draft {
  const next = copy(draft) as any;
  const needs = () => inside(next.facts).filter((x) => !Array.isArray(x) && typeof x.name === "string");
  const named = () => [...needs(), ...(next.can ?? []), ...(next.always ?? []), ...(next.knows ?? []).filter((x: any) => x.fact !== undefined)];
  const names = [...new Set<string>(named().map(({ name }) => name))];
  const ids = [...next.facts.map(({ id }: any) => id), "language"];
  const changing = () => r.one(next.facts.filter((x: any) => x.needs)) as any;
  const entry = (): any => ({ name: r.one([...names, "other"]), fact: r.one(ids) });
  if (next.facts.length === 0 || names.length === 0) return next;
  const ways: (() => void)[] = [
    () => { r.one(named()).name = r.one([...names, "other", "today", "language", "a b", ""]); }, () => { r.one(named()).name = r.one(names); }, () => { const x = r.one(named()); if (x.fact !== undefined) x.fact = r.one(ids); }, () => { next.can = [...(next.can ?? []), entry()]; },
    () => { changing()?.needs.push(entry()); }, () => { changing()?.needs.push({ ...entry(), [r.one(["is", "isNot"])]: r.one([true, "x", 5, null]) }); }, () => { changing()?.needs.push({ ...entry(), atMost: r.one([1, 0.5, 0.00001]) }); }, () => { changing()?.needs.push({ name: "list", all: r.one([[], [{ fact: r.one(ids) }], [{ fact: r.one(ids), answered: true }, { fact: r.one(ids), isNot: 5 }]]) }); },
    () => { changing()?.needs.push({ name: r.one(["way", ...names]), either: r.one([[], [[]], [[entry()], [entry(), entry()]], [[{ name: "inner", either: [[entry()]] }]]]) }); }, () => { const x = r.one(next.facts) as any; x.optional = r.one([true, "nothing", { en: "nothing" }]); }, () => { const x = r.one(next.facts) as any; x.secret = true; },
    () => { const x = r.one(next.facts.filter((x: any) => x.act)) as any; if (x) x.changes = [r.one(ids)]; }, () => { next.languages = r.one([undefined, ["en"], ["en", "es"], ["de"], ["x", "x"]]); }, () => { const x = r.one(next.facts.filter((x: any) => x.from)) as any; if (x) x.from = r.one([[], [entry()], [...x.from, entry()]]); },
    () => { const x = r.one(next.facts) as any; for (const list of [next.can ?? [], ...inside(next.facts).filter(Array.isArray)]) for (const need of list) if (need?.fact === x.id && r.chance(0.5)) need.name = "renamed"; },
  ];
  for (let i = r.one([1, 1, 2]); i > 0; i--) r.one(ways)();
  return next;
}

/** What `do` gets for its needs, for needs that are met in different ways. */
function valueCases(frozen: Frozen, r: Random, much: number): Case[] {
  const { define } = frozen;
  const config = {
    role: "x", can: ["go"],
    facts: {
      discount: { ask: "the discount", as: "number" }, approval: { given: "the approval" }, shops: { lookup: "the shops" }, shop: { pick: "the shop", from: "shops" }, code: { ask: "a code", optional: true }, sure: { ask: "whether they are sure", as: "yesNo" },
      go: { act: "go", needs: ["discount", { fact: "sure", answered: true }, { either: [["approval"], [{ fact: "discount", atLeast: 1, atMost: 10 }, "shops"], ["shop", { fact: "code", is: null }]], as: "allowed" }, { either: [[{ fact: "sure", is: true }], ["code"]], as: "sign" }], confirm: false },
    },
  };
  const items = [{ value: { id: 1, open: ["Mo", null] }, text: "Garden St" }, { value: { id: 2 }, text: { en: "Bar", es: "El bar" } }];
  const possible: Record<string, unknown[]> = {
    discount: [5, 50, 0.99995, 10, 10.0001, -0, 1e15], approval: ["Kim", { by: "Kim", at: null }, false], shops: [new define.Choices(items), new define.Choices([])], shop: [{ id: 1, open: ["Mo", null] }, "a", null], code: [null, "4711", ""], sure: [true, false], other: [1],
  };
  return randomCases("agent.values", Array.from({ length: 60 * much }, () => ({
    config, fact: "go",
    inputs: Object.entries(possible).filter(() => r.chance(0.7)).map(([fact, all]) => ({ fact, value: define.valueOf(r.one(all)), trust: r.one(["assumed", "heard", "verified"]) })),
  })));
}

/** Small schemas that use what the schema of an agent doesn't use. */
const schemas = [
  { type: "object", minProperties: 1, maxProperties: 2, propertyNames: { type: "string", pattern: "^[a-z]+$", description: "Names are in lower case." }, additionalProperties: { type: "number", minimum: 0, maximum: 9 } },
  { type: "object", properties: { a: { type: "integer" } } },
  { type: "array", minItems: 1, maxItems: 2 },
  { type: "array" },
  { type: "object", properties: { a: { type: "integer", minimum: 1, maximum: 1 } }, additionalProperties: false },
  { type: "string", minLength: 1, maxLength: 3, pattern: "^\\p{L}+$" },
  { enum: ["a", "abc", 1, null] },
  { const: 1 },
  { $ref: "#/$defs/node", $defs: { node: { anyOf: [{ type: "object", required: ["a"], properties: { a: { $ref: "#/$defs/node" } } }, { type: "object", required: ["b"], properties: { b: { type: "string" } }, additionalProperties: false }, { type: "number", minimum: 1 }, { const: "abc" }] } } },
  { anyOf: [{ type: "object", required: ["a"], properties: { a: { type: "boolean" } } }, { type: "array", items: { type: "string" } }, { type: "boolean" }] },
  { anyOf: [{ type: "object", properties: {} }, { type: "object", properties: {} }] },
  {},
];

/** The checks of the schema that agents don't use, but other files do. */
function faultCases({ projectSchema }: Frozen, r: Random, much: number): Case[] {
  const values = [null, true, false, 0, 1, 2.5, -3, 99, "", " ", "a", "abc", "ABC", "a\nb", "€€€€€€", [], [1], [1, 2, 3], ["a"], {}, { a: 1 }, { b: "x" }, { a: 1, b: 2, c: 3 }, { "x y": "z" }, { a: { b: { a: 1 } } }, { type: "a" }, { type: "b", n: 5 }];
  const some = () => copy(r.one(values));
  const project = () => ({
    ...(r.chance(0.9) && { name: r.one<unknown>(["robin", "Robin.2:a_b-c", "-x", "", "x".repeat(128), "x".repeat(129), 5]) }), ...(r.chance(0.5) && { agent: r.one<unknown>(["agent.ts", "", 5]) }),
    ...(r.chance(0.5) && { tools: r.one<unknown>([{ url: "https://example.com/tools" }, { url: "ftp://example.com" }, {}, { url: "https://example.com", headers: { "X-A": "b" } }, { url: "https://example.com", headers: { "a b": "c", "é": 5 } }, { url: "https://example.com", headers: { A: "é" } }, some()]) }),
    ...(r.chance(0.5) && { model: r.one<unknown>([{ reply: "gemini-3.6-flash" }, { fallback: Array(6).fill("gemini-3.6-flash") }, { effort: "huge" }, { reply: 5, x: 1 }, some()]) }), ...(r.chance(0.3) && { [r.one(["voice", "web", "phone", "x"])]: some() }),
  });
  return [
    ...cases("schema.faults", [[schemas[0], { a: 1, b: 9 }], [schemas[1], { a: 1, b: "x" }], [{ type: "array" }, [1, "a"]], [{ type: "string", maxLength: 3 }, "abc"], [{ type: "number", minimum: 1, maximum: 1 }, 1]].map(([schema, value]) => ({ schema, value }))),
    ...schemas.flatMap((schema) => randomCases("schema.faults", values.map((value) => ({ schema, value })))),
    ...randomCases("schema.faults", Array.from({ length: 100 * much }, () => ({ schema: projectSchema, value: project() }))),
  ];
}
