import { fromNamed } from "./drafts.ts";
import type { Frozen } from "./frozen.ts";
import { type Case, cases, failure, type Part, randomCases } from "./lines.ts";
import type { Random } from "./random.ts";

/* What a model is asked, and how its answers are read: thoughts, words, notes, a yes or no, and signs. */

const mark = "<decorum-note>";

/** Runs a stream over the pieces, and returns what comes out after each of them and at the end. */
async function perPiece<T>(pieces: readonly string[], through: (stream: AsyncIterable<string>) => AsyncIterable<T>, breaks?: boolean) {
  const out: T[][] = [[]];
  const source = async function* () {
    for (const piece of pieces) {
      yield piece;
      out.push([]);
    }
    if (breaks) throw new Error("the stream broke off");
  };
  try {
    for await (const one of through(source())) out.at(-1)!.push(one);
  } catch (error) {
    return { out, ...failure(error) };
  }
  return { out };
}

export const models: Part = {
  table: (frozen) => {
    const { conversation, model } = frozen;
    return {
      "model.readingPrompt": (exchange) => model.readingPrompt(exchange),
      "model.readingOf": ({ answers }) => answers.map(model.readingOf),
      "model.watchingPrompt": (lookout) => model.watchingPrompt(lookout),
      "model.sightingOf": ({ signs, languages, answers }) => answers.map((answer: string) => {
        try {
          return model.sightingOf(answer, { signs, languages });
        } catch (error) {
          return failure(error);
        }
      }),
      "model.turns": (prompt) => model.turnsOf(prompt),
      /** The first list has what comes out before the second piece is there, and the last one what comes at the end. */
      "model.thoughts": ({ pieces, breaks }) => perPiece(pieces, model.withoutThoughts, breaks),
      "model.chunks": ({ pieces, breaks }) => perPiece(pieces, model.chunksOf, breaks),
      /** What the engine is told about the text after the mark. `reads` has the results of custom kinds, by fact and by what was written. */
      "model.note": async ({ config, note, known, language, reads }) => {
        const agent = fromNamed(frozen, config);
        for (const [fact, results] of Object.entries<any>(reads ?? {})) {
          agent.makers.get(fact).made.kind.read = (written: string, spoken?: string) => results[`${written} (${spoken})`] ?? results[written] ?? undefined;
        }
        const chunks = [];
        for await (const chunk of model.chunksOf((async function* () { yield mark + note; })())) chunks.push(chunk);
        const { input, stray } = chunks.at(-1);
        return conversation.notesOf(agent, input, stray, known, language);
      },
    };
  },

  cases: (frozen, r, much) => [
    ...cases("model.readingPrompt", exchanges),
    ...cases("model.readingOf", [{ answers: readings }]),
    ...lookouts.flatMap((lookout) => [{ do: "model.watchingPrompt", in: lookout }, ...cases("model.sightingOf", [{ signs: lookout.signs, languages: lookout.languages, answers: sightings }])]),
    ...cases("model.turns", prompts),
    ...pieced(thoughts, r, much).map((input): Case => ({ do: "model.thoughts", in: input })),
    ...pieced([...replies, ...cutMarks], r, much).map((input): Case => ({ do: "model.chunks", in: input })),
    ...noteCases(frozen, r, much),
  ],
};

export const exchanges = [
  { question: "Pay 10?", reply: "gerne", without: [] },
  { question: "A table for 4 on Friday at 6 PM. Shall I book it?", reply: "Yes, please. \"Now\"!\nThanks", without: ["their allergies", "a message"] },
  { question: "", reply: "", without: ["the day"] },
  { question: "¿Reservo el viernes?", reply: "はい\u2028\u0007 \\ </think> 👍", without: [] },
];

const readings = [
  "yes", "Yes", "YES.", " yes\n", "\"yes\"", "**Yes**", "no", "No!", "other", "Other.", "", " ", "yes no", "yes, they agree", "ye s", "y e s", "nope", "yeah", "ja", "sí", "да", "はい", "yés", "ＹＥＳ", "yes 👍", "1. yes", "yes\n\nBecause they said so.", "<think>\nhm, no</think>\n\nyes", "<think></think>no", " <think>a</think> <think>b</think>yes",
  "<think>yes", "yes<think>no</think>", "<THINK>x</THINK>yes", "\n\n<think>no</think>yes", "Hm <think>no</think>", "<think>yes</think>", "Answer: yes", "no.", "n-o", "KYes", "\u017fyes", "ye\u017f",
];

const signs = [{ name: "gas", about: "they smell gas", now: false }, { name: "outside", about: "they say that they are \"outside\"", now: false }];
const lookouts = [
  { exchange: { question: "How can I help?", reply: "It smells of gas here!", without: [] }, signs, languages: [] },
  { exchange: { question: "", reply: "Está bien.\n\"Ya no huele\"", without: [] }, signs: signs.map((sign) => ({ ...sign, now: true })), languages: ["en", "es"], language: "es" },
  { exchange: { question: "Where are you?", reply: "Outside", without: ["x"] }, signs: [{ ...signs[0]!, now: true }, signs[1]!], languages: ["en", "es-MX", "de"] },
  { exchange: { question: "Hello.", reply: "Hi", without: [] }, signs: [], languages: ["en"] },
  { exchange: { question: "Hello.", reply: "Hi", without: [] }, signs: [{ name: "größe", about: "x", now: true }], languages: ["xx", "en"], language: "xx" },
];
const sightings = [
  "No. <think>{\"gas\":true}</think>{\"outside\":true}", "\n\n<think>{\"gas\":true}</think>{\"outside\":true}",
  "{}", "{\"gas\": true}", "{\"gas\":true,\"outside\":false}", "```json\n{\"gas\": true}\n```", "Here: {\"gas\":true} I hope {this} helps", "{\"gas\":\"true\"}", "{\"gas\":1}", "{\"gas\":null}", "{\"smoke\":true,\"gas\":true}", "", "no", "[]", "null", "true", "{", "{\"gas\":true", "{\"gas\":true}}", "{\"gas\":true}{\"gas\":false}", "{gas:true}",
  "{\"language\":\"es\"}", "{\"gas\":true,\"language\":\"Spanish\"}", "{\"language\":\"es-MX\"}", "{\"language\":5}", "{\"language\":\"fr\"}", "{\"language\":\"\"}", "{\"language\":true,\"gas\":false}", "<think>{\"gas\":true}</think>{\"outside\":true}", "<think>{\"gas\":true}", " <think>a</think>\n {\"gas\":true}", "{\"gas\":{\"value\":true}}", "{\"größe\":true}", "{\"a\":\"}\",\"gas\":true}", "{\"a\":\"\\\"}\",\"gas\":true}",
  "[{\"gas\":true}]", "{\"gas\":true,}", "{\"gas\":true,\"gas\":false}", "{\"__proto__\":true,\"constructor\":true}", "gas: true", "{\"gas\" : true , \"outside\"\n: true}\n\n", "{}{\"gas\":true}", "} {\"gas\":true}",
];

const prompts = [
  { system: "S", messages: [], situation: "Now." },
  { system: "S", messages: [{ who: "person", text: "Hi" }], situation: "Now." },
  { system: "S", messages: [{ who: "agent", text: "Hello." }], situation: "" },
  { system: "S", messages: [{ who: "agent", text: "Hello." }, { who: "person", text: "Hi, I'm Sam." }, { who: "person", text: "" }, { who: "agent", text: "A" }, { who: "agent", text: "B" }, { who: "person", text: "C" }], situation: "Now: nothing." },
  { system: "S", messages: [{ who: "person", text: "Hi" }, { who: "agent", text: "A" }], situation: "Now." },
];

const thoughts = [
  "<think>", " <think>", "<think></think>",   "<think>a < b</think> Hi.", " \n<think></think>Hi <think>there</think>.", "<thin", "<thing> is a tag.", "<think>without an end", "", "  ", "Hi.", "\n\nHi.", "<think>\nThey want a table.</think>\n\nWhich day?", "<think>x</think>", "<think>x</think>  \n ", "<think>x</thin</think>y", "<think>x</think></think>y", "< think>x</think>y", "<think >x", "<Think>x</Think>y", "<think><think>x</think>y</think>z", "\u00a0<think>é你👍</think>\u00a0Ja 👍",
];

const json = JSON.stringify({ want: ["pay } {"], facts: [{ quote: "a \"b\" }" }] });
const replies = [
  "Two < three, <no> and <decorum-not", "In XML that is <note><to>Tove</to></note>.", "", " ", "Sure.", "Hi 👨‍👩‍👧 你好.", `Sure.${mark}{"bye":"bye"}`, `${mark}{"wait":true}</decorum-note>`, `Sure. <${mark}\n\`\`\`json\n{"facts":[{"value":"}${mark}"}]}\n\`\`\``, `Sure.\n\`\`\`json\n${mark}{"bye":"bye"}\n\`\`\``,
  `Sure.\n\`\`\`\n${mark}\n{"bye":"bye"}${mark.replace("<", "</")}\n\`\`\``, "Write `x`, or ```js\nx```", `Sure.${mark}{"bye":"bye"} Goodbye!`, `${mark}{"bye":"bye"}\nGoodbye!`, `Sure.${mark}nothing`, `Sure.${mark}`, `Sure.${mark}\n</decorum-note>`, `Sure.${mark} `, `${mark}${mark}{}`, `a <decorum-<decorum-note>{}`, "a `", "a ``` ", "a ```json", "a ```json x", "``", "a `b` c", "a ````", "a ````json\n", "a ``` js ", "a ```json5_x \n ", "a ```é", "a ```js-x", "a `\n\n",
  ...[json, `${json}</decorum-note>`, `${json}</decorum>`, `${json}}`, `${json}]}`, `\`\`\`json\n${json}\n\`\`\``, `\n${json}\n</decorum-note>\n`, `${json} And one more thing.`, `${json}\n{"wait":true}`, `${json}{`, `x ${json}`, `x ${json} {y}`, `[${json}]`, `${json}</a></b>`, `\`\`\`${json}\`\`\` x`].map((note) => `Hi.\n${mark}${note}`),
  ...["{", "}", "{}", "[]", "null", "5", "\"x\"", "{\"a\":1", "{\"a\":\"}", "{\"a\":\"\\", "{'a':1}", "{\"a\":1,}", "{a:1}", "{\"a\":1}//x", "{\"a\":\"\n\"}", "{\"a\":\"\t\"}", "{\"a\":01}", "{\"a\":1e999}", "{\"a\":-0}", "{\"a\":12345678901234567890}", "{\"a\":1.50}", "{\"a\":\"\\u00e9\\ud83d\\udc4d\"}", "{\"b\":1,\"a\":2,\"1\":3}", "{\"a\":1,\"a\":2}", "{\"a\":{\"b\":[{}]}}", "\ufeff{}", "``` {} ```", "````\n{}\n````", "````\n{}\n```", "```\n{}\n````", "``{}``", "`{}`x", "```js-x\n{}\n```", "``` json\n{}\n```", "```{}```\n\n", "```json\n{}}]\n```", "```json\n]{}\n```", "```JSON5\n{}\n```", "{}</a.b>", "</>{}", "{} ` ``", "\n\n", "</x>", "```", "```json\n```", "{\"a\":\"</x>\"} </y>", "(no note)", "{\"a\":\"\\\"{\"}"].map((note) => `Ok.${mark}${note}`),
];
/** The mark, broken off at every place. */
const cutMarks = Array.from(mark, (_, i) => `Ok ${mark.slice(0, i + 1)}`).concat(Array.from(mark, (_, i) => `Ok ${mark.slice(0, i)}!${mark}{}`));

/** Each text in one piece, letter by letter, and in random pieces. */
function pieced(texts: readonly string[], r: Random, much: number): { pieces: string[]; breaks?: true }[] {
  const cut = (text: string, most: number): string[] => {
    const letters = [...text];
    const pieces: string[] = [];
    while (letters.length > 0) pieces.push(letters.splice(0, 1 + r.below(most)).join(""));
    return pieces;
  };
  return texts.flatMap((text) => [
    { pieces: text === "" ? [] : [text] }, ...(text.length < 60 ? [{ pieces: [...text] }] : []), ...Array.from({ length: much }, () => ({ pieces: cut(text, r.one([3, 9, 25])), ...(r.chance(0.1) && { breaks: true as const }) })),
  ]);
}

/** Notes for agents with every kind of fact. The model writes most of them well, and some of them badly. */
function noteCases({ core, define }: Frozen, r: Random, much: number): Case[] {
  const house = {
    role: "x", languages: ["en", "es"], fillers: [], fallback: "?", can: ["go", "stay"], always: ["gas"], knows: { hours: "Nine to five." },
    facts: {
      guests: { ask: "how many", as: "number" }, day: { ask: "the day", as: "date" }, at: { ask: "the time", as: "time" }, name: { ask: "their name" }, faulty: { ask: "whether it is faulty", as: { yesNo: [{ en: "it is faulty", es: "está averiado" }, { en: "it works", es: "funciona" }] } },
      mobile: { ask: "their number", as: { phone: "+1" } }, code: { ask: "their code", as: { digits: 4 }, secret: true }, note: { ask: "a message", optional: { en: "none", es: "nada" } }, mood: { infer: "their mood", as: { oneOf: ["calm", "upset"] } }, weight: { ask: "the weight", as: { custom: "a weight in kilos" } },
      caller: { given: "the number they call from" }, hidden: { given: "a hidden number", secret: true }, slots: { lookup: "the times", needs: ["day", "language"] }, slot: { pick: "the time", from: "slots" }, gas: { watch: "they smell gas" },
      go: { act: "go", needs: ["guests", "at", "name", { fact: "faulty", answered: true }, "mobile", "code", "note", "mood", "weight", "caller", "hidden", "slot"], confirm: false }, stay: { act: "stay", confirm: "Stay?" },
    },
  };
  const item = (value: unknown, en: string, es: string) => ({ value, text: { en, es } });
  const known = (fact: string, value: unknown, trust = "heard") => core.makeKnown({ fact, value: define.valueOf(value, ["en", "es"]), trust, since: 1 });
  const slots = known("slots", new define.Choices([item(1, "at 6:30 PM", "a las 18:30"), item(2, "at 8 PM on the terrace", "a las 20:00 en la terraza"), item(3, "at 8 PM inside", "a las 20:00 dentro"), item(4, "late", "tarde"), item(5, "tarde", "late")]));
  const states = [[], [slots], [slots, known("caller", "+13125550100", "verified"), known("hidden", "+13125550199", "verified"), known("name", "Kim")]];
  const reads = {
    weight: { "72.5": { value: 72.5, text: "72.5 kilos" }, "72.5 (es)": { value: 72.5, text: "72,5 kilos" }, heavy: { problem: "write it in kilos" }, "80 (en)": { value: 80, text: "80 kilos" }, "80 (es)": { value: 81, text: "81 kilos" }, "90 (en)": { value: 90, text: "90" }, "90 (es)": { problem: "no" }, "+13125550100": { value: 1, text: "one" } },
  };
  const values: Readonly<Record<string, readonly unknown[]>> = {
    guests: [4, "4", "four", "", 4.5, "1,5", true], day: ["2027-01-15", "Fri 2027-01-15", "Thu 2027-01-15", "friday", ""], at: ["18:30", "8:05", "6 PM"], name: ["Kim", " Kim  Berg ", "", 5, "callerNumber", "caller"], faulty: [true, "false", "yes"], mobile: ["312 555 0100", "555 0100", "caller", "hidden", "name", "mobile"],
    code: ["4711", 4711, "47", 12345678901234567890], note: ["Hello", ""], mood: ["calm", "Upset ", "bored"], weight: ["72.5", 72.5, "heavy", "80", "90", "caller", "x", ""], caller: ["+13125550100", ""], hidden: ["x"], slots: ["x", ""], slot: ["at 6:30 PM", "6:30", "8 PM", "terrace", "a las 20:00 en la terraza", "late", "tarde", "tar", " at  8 PM\ninside", "", "AT 6:30 PM", "noon"], gas: [true, "false"], go: ["true"], hours: ["x"], nowhere: ["x"], language: ["es"], today: ["2027-01-01"],
  };
  const quoteOf = () => r.one<unknown>(["Four, please!", "555 0100", "yes", "", undefined, 5, null, "👍", true]);
  const factOf = (): unknown => {
    if (r.chance(0.06)) return r.one<unknown>(["guests", null, 5, {}, { fact: "guests" }, { fact: null, value: "x" }, { fact: "guests", value: null }, { fact: "guests", value: ["4"] }, { value: "4" }, []]);
    const fact = r.one(Object.keys(values));
    return { fact, value: r.one(values[fact]!), ...(r.chance(0.9) && { quote: quoteOf() }), ...(r.chance(0.05) && { more: 1 }) };
  };
  const listOf = (one: () => unknown): unknown => (r.chance(0.08) ? r.one<unknown>([null, "", {}, one(), 5, "x", true, [[]]]) : Array.from({ length: r.one([0, 1, 1, 2, 3]) }, one));
  const name = () => r.one<unknown>([...Object.keys(house.facts), "go", "stay", "go", "nowhere", "", 5, null]);
  const noteOf = (): unknown => {
    if (r.chance(0.04)) return r.one<unknown>([null, [], "x", 5, true, [{ want: "go" }]]);
    const fields: [string, () => unknown, number][] = [
      ["facts", () => listOf(factOf), 0.8], ["want", () => listOf(name), 0.4], ["drop", () => listOf(name), 0.15], ["asked", () => listOf(name), 0.4], ["without", () => listOf(() => (r.chance(0.8) ? { fact: r.one(["note", "name"]), quote: quoteOf() ?? "no" } : r.one<unknown>([{ fact: "note" }, "note", null]))), 0.25],
      ["suppose", () => listOf(() => r.one<unknown>([{ fact: "slots", given: listOf(factOf) }, { fact: "slots" }, { given: [] }, { fact: 5, given: factOf() }, "slots"])), 0.2], ["wait", () => r.one<unknown>([true, false, "true", "false", null, "yes", 1]), 0.15], ["human", () => r.one<unknown>([true, false, "true", {}]), 0.1],
      ["bye", () => r.one<unknown>(["Thanks, bye!", true, "true", false, "false", "", null, "👋", 5, {}, "True"]), 0.2], ["language", () => r.one<unknown>(["es", "Spanish", "es-MX", "fr", "", 5, null, "ES"]), 0.25], ["x", () => 1, 0.04], ["constructor", () => 1, 0.02],
    ];
    return Object.fromEntries(fields.flatMap(([field, make, p]) => (r.chance(p) ? [[field, make()]] : [])));
  };
  const table = { ...house, languages: undefined, facts: { ...house.facts, slots: { lookup: "the times", needs: ["day"] }, note: { ask: "a message", optional: "none" }, faulty: { ask: "whether it is faulty", as: "yesNo" } } };
  const wrapped = (note: string): string => r.one([note, note, note, `\n${note}\n</decorum-note>`, `\`\`\`json\n${note}\n\`\`\``, `${note} Bye!`]);
  const inputs = Array.from({ length: 250 * much }, () => {
    const several = r.chance(0.7);
    const language = several ? r.one(["en", "es"]) : undefined;
    return { config: several ? house : table, note: wrapped(JSON.stringify(noteOf())), known: r.one(states), ...(language && { language }), reads };
  });
  const fixed = ["", " ", "x", "{", "{}", "[]", "{\"facts\":[{\"fact\":\"guests\",\"value\":4.50,\"quote\":\"4.50\"}]}", "{\"facts\":[{\"fact\":\"name\",\"value\":1e21,\"quote\":\"x\"},{\"fact\":\"name\",\"value\":0.0000001,\"quote\":\"x\"}]}", "{\"want\":\"go\"}{\"want\":\"stay\"}"].map((note) => ({ config: table, note, known: [] }));
  const at = (note: object | string, about: readonly unknown[] = states[2]!, language = "en") => ({ config: house, note: typeof note === "string" ? note : JSON.stringify(note), known: about, language, reads });
  const slot = (value: string) => ({ facts: [{ fact: "slot", value, quote: "" }] });
  const sizes = known("slots", new define.Choices([item(1, "the small one", "el pequeño"), item(2, "the big one", "small"), item(3, "the last one", "el último")]));
  /** What chance rarely leads to. */
  const rare = [
    ...["", 0, [], null].map((x) => at({ wait: x, human: x, bye: x, language: x })), at({ want: "", drop: "", asked: "", facts: "", without: "", suppose: "" }), at({ want: 0, drop: false, facts: 0, without: false }),
    // The text of another language counts if nothing in this one fits, also a part of it.
    ...["terraza", "dentro", "a las 20:00"].map((x) => at(slot(x))), at(slot("terrace"), states[2], "es"), ...["en", "es"].map((language) => at(slot("small"), [sizes], language)),
    // A list and a number that are out of date can still be named.
    at(slot("terrace"), states[2]!.map((k: any) => ({ ...k, spent: true }))), at({ facts: [{ fact: "mobile", value: "caller", quote: "" }] }, states[2]!.map((k: any) => ({ ...k, spent: true }))),
    // The name of a fact in place of its value, which doesn't work for a secret one.
    ...["caller", "hidden"].map((x) => at({ facts: [{ fact: "mobile", value: x, quote: "" }] }, states[2])),
    // The same name twice, a name that JavaScript has for itself, and numbers that can be written in several ways.
    at("{\"want\":\"go\",\"want\":\"stay\",\"facts\":[{\"fact\":\"name\",\"value\":\"Kim\",\"value\":\"Ann\"}]}"), at("{\"__proto__\":[],\"toString\":1,\"want\":\"toString\"}"),
    at(`{"facts":[${["1.0", "1e3", "-0", "-0.50", "100000000000000000000", "0.000001"].map((x) => `{"fact":"name","value":${x}}`).join()}]}`),
  ];
  return [...cases("model.note", [...fixed, ...rare]), ...randomCases("model.note", inputs)];
}
