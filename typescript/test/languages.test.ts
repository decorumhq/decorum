import assert from "node:assert/strict";
import { test } from "node:test";
import {
  act, agent, AgentError, among, ask, choices, date, fromConfig, given, type Kind, language, lookup, pick, remote, replay, say, serve, toConfig,
  type AgentOptions, type Call, worded, yesNoAs,
} from "../src/index.ts";
import { Stage } from "./stage.ts";

const words = { fillers: { en: ["One moment."], es: ["Un momento."] }, fallback: { en: "Sorry?", es: "¿Cómo?" } };
const setting = (more: Partial<AgentOptions> = {}, confirm = { en: "Book {day} with {note}?", es: "¿Reservo {day} con {note}?" }) => {
  const calls: Call[] = [];
  const day = ask("the day", { as: date });
  const note = ask("a message", { optional: { en: "no message", es: "ningún mensaje" }, unasked: true });
  const book = act("books it", {
    needs: { day, note },
    confirm,
    wait: { en: "Booking.", es: "Reservando." },
    done: { en: "Booked for {day}.", es: "Reservado para {day}." },
    do: (_, call) => void calls.push(call),
  });
  return { calls, agent: agent({ role: "x", languages: ["en", "es"], opening: { en: "Hello.", es: "Hola." }, ...words, can: { book }, ...more }) };
};
const friday = { fact: "day", value: "Fri 2026-12-25", quote: "viernes" };

test("the engine's lines are in the language that the user speaks", async () => {
  const { agent, calls } = setting();
  const stage = new Stage(agent, {
    read: () => "yes",
    script: [
      { say: "Claro.", note: { language: "es", want: ["book"], facts: [friday] } },
      {}, {}, {},
    ],
  });
  await stage.begin();
  assert.equal(stage.talk.language, "en");
  await stage.says("Para el viernes, por favor", 100);
  assert.equal(stage.talk.language, "es");
  assert.match(stage.model.requests[0]!.prompt.system, /"language": which language they speak now, out of those that you can speak: "en" for English, "es" for Spanish/);
  assert.match(stage.model.requests[0]!.prompt.situation, /- language: English/);
  assert.equal(stage.reply, "Claro. ¿Reservo viernes, 25 de diciembre de 2026 con ningún mensaje?");
  await stage.says("Sí", 100);
  assert.equal(stage.reply, "Reservando. Reservado para viernes, 25 de diciembre de 2026.");
  assert.equal(calls[0]!.language, "es");
  assert.deepEqual(calls[0]!.consent!.question, "¿Reservo viernes, 25 de diciembre de 2026 con ningún mensaje?");
  assert.deepEqual(stage.errors, []);
  assert.deepEqual(replay(stage.talk.spec, stage.talk.log), stage.state);
});

test("the app can set the language, at the start and later", async () => {
  for (const [wanted, opening] of [["es-MX", "Hola."], ["fr", "Hello."], [undefined, "Hello."]] as const) {
    const stage = new Stage(setting().agent, wanted === undefined ? {} : { options: { language: wanted } });
    await stage.begin();
    assert.equal(stage.transcript, `decorum: ${opening}`);
  }
  const stage = await new Stage(setting().agent, { options: { opening: "Buenas tardes.", language: "es" } }).begin();
  assert.equal(stage.reply, "Buenas tardes.");
  stage.talk.speak("en");
  assert.equal(stage.talk.language, "en");
  assert.throws(() => stage.talk.speak("fr"), /doesn't speak fr/);
});

test("a value from one language is still known after a switch, and is read back in the new language", async () => {
  const { agent, calls } = setting();
  const stage = new Stage(agent, {
    read: ({ reply }) => (reply === "Sí" ? "yes" : "other"),
    script: [
      { note: { want: ["book"], facts: [{ ...friday, quote: "friday" }] } },
      { say: "Claro que sí.", note: { language: "Spanish" } },
      {}, {},
    ],
  });
  await stage.begin();
  await stage.says("For Friday", 100);
  assert.equal(stage.reply, "Book Friday, December 25, 2026 with no message?");
  await stage.says("¿Habla español?", 100);
  assert.equal(stage.reply, "Claro que sí. ¿Reservo viernes, 25 de diciembre de 2026 con ningún mensaje?");
  await stage.says("Sí", 100);
  assert.equal(calls.length, 1);
  assert.equal(stage.reply, "Reservando. Reservado para viernes, 25 de diciembre de 2026.");
});

test("a yes counts even if the question was asked in another language", async () => {
  const { agent, calls } = setting();
  const again = { ...friday, quote: "el viernes" };
  const stage = new Stage(agent, {
    read: ({ reply }) => (reply === "Sí, el viernes" ? "yes" : "other"),
    script: [{ note: { want: ["book"], facts: [{ ...friday, quote: "friday" }] } }, { say: "Bien.", note: { language: "es", facts: [again] } }, {}],
  });
  await stage.begin();
  await stage.says("For Friday", 100);
  await stage.says("Sí, el viernes", 100);
  assert.equal(calls.length, 1);
  assert.equal(calls[0]!.consent!.question, "Book Friday, December 25, 2026 with no message?");
  assert.equal(stage.talk.language, "es");
});

/** Books a class. The times, the price and the coach have a text in both languages. */
const classes = (more: Partial<AgentOptions> = {}) => {
  const asked: (string | undefined)[] = [];
  const looked: number[] = [];
  const free = lookup("the classes", {
    do: () => {
      looked.push(1);
      return choices([9, 18], (hour) => ({ en: `at ${hour}`, es: `a las ${hour}` }));
    },
  });
  const time = pick("the class", { free });
  const price = lookup("the price", {
    needs: { time }, do: ({ time }) => time * 5,
    text: (dollars, language) => {
      asked.push(language);
      return language === "es" ? `${dollars} dólares` : `${dollars} dollars`;
    },
  });
  const first = ask("whether it is their first class", { as: yesNoAs({ en: "a first class", es: "una primera clase" }, { en: "a class", es: "una clase" }) });
  const coach = given<string>("the coach");
  const book = act("books it", {
    needs: { time, price, first, coach },
    confirm: { en: "Book {first} {time} with {coach} for {price}?", es: "¿Reservo {first} {time} con {coach} por {price}?" }, do: () => true,
  });
  return { asked, looked, agent: agent({ role: "x", languages: ["en", "es"], opening: { en: "Hello.", es: "Hola." }, ...words, can: { book }, ...more }) };
};
const coach = worded("sam", { en: "Coach Sam", es: "la entrenadora Sam" });

test("choices, results and `given` values are shown in the current language", async () => {
  const { agent, asked, looked } = classes();
  const stage = await new Stage(agent, {
    given: { coach },
    read: () => "other",
    script: [
      { note: { want: ["book"] } }, { say: "At 9 or at 18?", note: { asked: ["time"] } },
      { say: "¿A las 9 o a las 18?", note: { language: "es", asked: ["time"] } },
      { note: { facts: [{ fact: "time", value: "a las 9", quote: "a las 9" }, { fact: "first", value: "true", quote: "la primera" }] } },
      { say: "Sure.", note: { language: "en" } }, {}, {},
    ],
  }).begin();
  await stage.says("I want a class", 100);

  const { known } = stage.state;
  assert.deepEqual(known.find((k) => k.fact === "free")!.value.items[1]!.also, [{ language: '"es"', text: "a las 18" }]);
  await stage.says("En español, por favor", 100);
  await stage.says("A las 9. Es la primera", 100);
  assert.match(stage.model.requests[2]!.prompt.situation, /- free, choices: "at 9", "at 18"/);
  assert.match(stage.model.requests[3]!.prompt.situation, /- today: martes, 22 de diciembre de 2026\n[^]*- free, choices: "a las 9", "a las 18"/);
  assert.equal(stage.reply, "¿Reservo una primera clase a las 9 con la entrenadora Sam por 45 dólares?");
  await stage.says("In English again, please", 100);
  assert.equal(stage.reply, "Sure. Book a first class at 9 with Coach Sam for 45 dollars?");
  assert.deepEqual([looked.length, asked], [1, ["en", "es"]], "nothing is looked up again for another language");
  assert.deepEqual(stage.errors, []);
});

test("a choice can be noted with its text from before the language changed", async () => {
  const stage = await new Stage(classes().agent, {
    given: { coach },
    script: [
      { note: { want: ["book"] } }, { say: "At 9 or at 18?", note: { asked: ["time"] } },
      { say: "Muy bien.", note: { language: "es", facts: [{ fact: "time", value: "at 18", quote: "a las 18" }] } }, {}, {},
    ],
  }).begin();
  await stage.says("I want a class", 100);
  await stage.says("A las 18", 100);
  assert.equal(stage.state.known.find((k) => k.fact === "time")!.value.data, "18");
});

test("noting the same choice in another language keeps it, even while the list is looked up again", async () => {
  const times = lookup("the times", { refresh: 1000, do: async () => (await stage.clock.sleep(500), choices([9, 18], (h) => ({ en: `at ${h}`, es: `a las ${h}` }))) });
  const book = act("book", { needs: { time: pick("the time", { times }), name: ask("their name") }, confirm: { en: "{time} for {name}?", es: "¿{time} para {name}?" }, do: () => {} });
  const stage: Stage = await new Stage(agent({ role: "x", languages: ["en", "es"], fillers: [], fallback: { en: "Sorry?", es: "¿Cómo?" }, can: { book } }), {
    script: [
      { note: { want: ["book"] } }, { say: "At 9 or at 18?", note: { asked: ["time"] } },
      { say: "Bien. ¿Su nombre?", note: { language: "es", facts: [{ fact: "time", value: "a las 9", quote: "a las 9" }], asked: ["name"] } },
      { say: "Gracias.", note: { facts: [{ fact: "time", value: "a las 9", quote: "a las 9" }, { fact: "name", value: "Sam", quote: "sam" }] } },
    ],
  }).begin();
  await stage.says("I want a class", 600);
  await stage.says("A las 9", 5000);
  await stage.says("Sam, a las 9", 5000);
  assert.equal(stage.reply, "Gracias. ¿a las 9 para Sam?");
});

test("two choices with the same text in one of the languages are an error", async () => {
  const { agent } = classes();
  const free = (es: (n: number) => string) => choices([1, 2], (n) => ({ en: `number ${n}`, es: es(n) }));
  const stage = (es: (n: number) => string) => new Stage(agent, { given: { coach: free(es) } }).begin();
  await Promise.all([
    assert.rejects(stage(() => "uno"), /two choices have the same text, "uno"/),
    assert.rejects(stage((n) => (n === 1 ? "uno" : "")), /a choice has no text/),
    stage((n) => `número ${n}`),
  ]);
});

test("a kind reads a text once per language, and the value comes from the current language", async () => {
  const read: (string | undefined)[] = [];
  /** Whether the day or the month comes first depends on the language. */
  const short: Kind<string> = {
    hint: "a day like 3/4",
    read(written, language) {
      read.push(language);
      const [one, two] = written.split("/");
      return language === "es" ? { value: `${two}-${one}`, text: `el ${one} del ${two}` } : { value: `${one}-${two}`, text: `month ${one}, day ${two}` };
    },
  };
  const day = ask("the day", { as: short });
  const book = act("books it", { needs: { day }, confirm: { en: "Book {day}?", es: "¿Reservo {day}?" }, do: () => true });
  const made = agent({ role: "x", languages: ["en", "es"], opening: { en: "Hello.", es: "Hola." }, ...words, can: { book } });
  const stage = await new Stage(made, {
    options: { language: "es" }, script: [{ note: { want: ["book"], facts: [{ fact: "day", value: "3/4", quote: "tres" }] } }],
  }).begin();
  await stage.says("El tres de abril", 100);
  assert.deepEqual(read, ["es", "en"]);
  assert.equal(stage.reply, "¿Reservo el 3 del 4?");
  // In English, the same text means another day, so the value has no English text.
  assert.deepEqual(stage.state.known.find((k) => k.fact === "day")!.value, {
    data: '"4-3"', text: "el 3 del 4", also: [], number: null, items: [], note: "",
  });
});

test("with one language, a value has only one text", async () => {
  for (const languages of [undefined, ["en"]]) {
    const asked: (string | undefined)[] = [];
    const price = lookup("the price", { do: () => 45, text: (dollars, language) => (asked.push(language), `${dollars} dollars`) });
    const stage = await new Stage(agent({ role: "x", ...(languages && { languages }), always: { price } })).begin();
    assert.equal(asked.length, 1);
    assert.deepEqual(stage.state.known.find((k) => k.fact === "price")!.value.also, []);
  }
});

test("a remote tool returns a text for each language", async () => {
  const { agent: here } = classes();
  const handler = serve(here, { secret: "s" });
  const tools = remote({ url: "https://example.com", secret: "s", fetch: (to, init) => handler(new Request(to, init)) });
  const call = { key: "k", signal: new AbortController().signal, language: "es" };
  assert.deepEqual(await tools("price", { time: 9 }, call), worded(45, { en: "45 dollars", es: "45 dólares" }));
  assert.deepEqual(await tools("free", {}, call), choices([9, 18], (hour) => ({ en: `at ${hour}`, es: `a las ${hour}` })));
  const answering = (body: unknown) => remote({ url: "https://example.com", secret: "s", fetch: async () => Response.json(body) })("price", {}, call);
  assert.equal(await answering({ value: 45, text: null }), 45);
  await assert.rejects(answering({ value: 45, text: { es: 5 } }), /the text for price must be a string, or an object with one for each language/);
  await assert.rejects(answering({ choices: [{ value: 1, text: {} }] }), /must be a list of objects with a value and a text/);
});


test("the model is told if it notes a language that the agent doesn't speak", async () => {
  const stage = new Stage(setting().agent, { script: [{ say: "Hallo.", note: { language: "de" } }, { say: "Sorry." }] });
  await stage.begin();
  await stage.says("Guten Tag", 100);
  assert.equal(stage.talk.language, "en");
  assert.match(stage.model.requests[1]!.prompt.situation, /"language" has to be one of en, es/);
});

test("a lookup that needs `language` runs again when the language changes", async () => {
  const prices = { en: worded(45, "45 dollars"), es: worded(40, "40 euros") };
  const price = lookup("the price", { needs: { language }, do: ({ language }) => prices[language as "en"] });
  const book = act("books it", { needs: { price }, confirm: { en: "Book it for {price}?", es: "¿Lo reservo por {price}?" }, do: () => true });
  const made = agent({ role: "x", languages: ["en", "es"], opening: { en: "Hello.", es: "Hola." }, ...words, can: { book } });
  assert.deepEqual(toConfig(made).facts["price"], { lookup: "the price", needs: ["language"] });
  assert.deepEqual(fromConfig(toConfig(made), () => 1).spec, made.spec);

  const stage = await new Stage(made, { script: [{ note: { want: ["book"] } }, { say: "Claro.", note: { language: "es" } }, {}, {}] }).begin();
  await stage.says("Book it", 100);
  assert.equal(stage.reply, "Book it for 45 dollars?");
  await stage.says("¿En español?", 100);
  assert.equal(stage.reply, "Claro. ¿Lo reservo por 40 euros?");
});

test("a fact can only need `language` if the agent lists its languages", () => {
  const price = lookup("the price", { needs: { language }, do: () => 45 });
  assert.throws(() => agent({ role: "x", always: { price } }), /something needs the language, so list the ones the agent speaks/);
});

test("`without` also works with several languages", async () => {
  const { agent: made } = setting();
  const stage = await new Stage(made, { options: { without: ["book"], language: "es" }, script: [{ say: "Eso no puedo." }] }).begin();
  await stage.says("Quiero reservar", 100);
  assert.equal(stage.transcript, "decorum: Hola.\nthem: Quiero reservar\ndecorum: Eso no puedo.");
  assert.deepEqual(stage.errors, []);
});

test("missing translations are reported before the agent starts", () => {
  const wrong = (make: () => unknown, ...problems: RegExp[]) => assert.throws(make, (e) => {
    assert.ok(e instanceof AgentError);
    for (const p of problems) assert.match(e.message, p);
    return true;
  });
  wrong(() => setting({}, { en: "Book {day} with {note}?", es: "¿Reservo?" }), /in es: book asks for a yes without mentioning/);
  wrong(() => setting({ opening: { en: "Hello." } }), /opening is missing in es/);
  wrong(() => setting({ opening: { en: "Hello.", es: "Hola.", fr: "Salut." } }), /opening is written in fr, which isn't one of the agent's languages/);
  wrong(() => agent({ role: "x", opening: { en: "Hello.", es: "Hola." } }), /opening is written in several languages.*languages: \["en","es"\]/);
  wrong(() => agent({ role: "x", languages: ["en", "es"], opening: "x" }), /fillers are missing in es/, /fallback is missing in es/);
  wrong(() => agent({ role: "x", languages: ["en", "en"] }), /listed twice/);
  const first = ask("whether it is their first class", { as: yesNoAs({ en: "a first class" }, { en: "a class", es: "una clase", fr: "un cours" }) });
  const book = act("books it", { needs: { first }, confirm: "{first}?", do: () => {} });
  wrong(() => setting({ can: { book } }), /yes or no of first is missing in es/, /yes or no of first is written in fr/);
  assert.equal(agent({ role: "x", languages: ["en"], always: { notice: say("Hi.") } }).spec.tongues.length, 0);
});

test("an agent with languages is the same after a round trip through JSON", () => {
  const { agent } = setting();
  const config = toConfig(agent);
  assert.deepEqual(config.languages, ["en", "es"]);
  assert.ok(!("language" in config.facts));
  assert.deepEqual(fromConfig(JSON.parse(JSON.stringify(config)), { book: () => true }).spec, agent.spec);
  assert.throws(() => fromConfig({ ...config, opening: { en: 5 } as never }, { book: () => true }), /opening\.en must be a string/);
});

test("`among` finds a language by its code or its name", () => {
  const all = ["en-US", "es", "zh-Hant", "de"];
  for (const [written, found] of [["en", "en-US"], ["ES", "es"], ["es_MX", "es"], ["Spanish", "es"], ["español", "es"], ["Deutsch", "de"],
    ["zh-Hans", "zh-Hant"], ["fr", undefined], ["", undefined], [undefined, undefined], ["estonian", undefined], ["dentist", undefined]] as const) {
    assert.equal(among(all, written), found, written);
  }
});

test("an open question is asked again if another language changes what it is about", async () => {
  const prices = { en: worded(45, "45 dollars"), es: worded(40, "40 euros") };
  const price = lookup("the price", { needs: { language }, do: ({ language }) => prices[language as "en"] });
  const done: number[] = [];
  const book = act("books it", { needs: { price }, confirm: { en: "Book it for {price}?", es: "¿Lo reservo por {price}?" }, do: ({ price }) => void done.push(price) });
  const made = agent({ role: "x", languages: ["en", "es"], opening: { en: "Hello.", es: "Hola." }, ...words, can: { book } });
  const stage = await new Stage(made, { script: [{ note: { want: ["book"] } }, {}, {}, {}], read: () => "yes" }).begin();
  await stage.says("Book it", 100);
  // The user presses a button for the language, so there is no message that needs an answer.
  stage.talk.speak("es");
  await stage.pass(100);
  assert.equal(stage.reply, "Book it for 45 dollars? ¿Lo reservo por 40 euros?");
  await stage.says("Sí", 100);
  assert.deepEqual(done, [40]);
});
