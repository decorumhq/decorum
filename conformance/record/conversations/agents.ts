/** The agents that the conversations are held with, as JSON, and what people, models and functions do with each of them. */
import type { Agent, Answer, Json } from "./types.ts";

const f = (fact: string, value: Json, quote?: string) => ({ fact, value, ...(quote !== undefined && { quote }) });
const both = (en: string, es: string) => ({ en, es });

export interface Person {
  /** What they might say, and what a good model notes for it. */
  readonly says: readonly (readonly [text: string, note?: Json])[];
  /** Longer plans, so that things get done. `+` and `-` are the buttons. */
  readonly plans: readonly (readonly string[])[];
  /** What a careless model notes. A text is written as it is. */
  readonly notes: readonly Json[];
  readonly words: readonly string[];
  readonly tells: readonly (readonly [fact: string, to: Answer])[];
  readonly given: readonly (readonly (readonly [fact: string, to: Answer])[])[];
  readonly answers: Readonly<Record<string, readonly Json[]>>;
  /** What the kinds with code make of a text, by the name of the fact. */
  readonly kinds?: Readonly<Record<string, (written: string, language: string | null, quote: string) => { value?: Json; text?: string; problem?: string } | string>>;
  readonly speaks?: readonly string[];
  readonly without?: readonly (readonly string[])[];
  readonly watches?: readonly string[];
}

const words = ["Sure. ", "Let me see. ", "Which one do you mean? ", "That costs 3.50 for one. ", "I'm happy to help! ", "Okay, ", "well... ", "Could you give me your number? "];
const foreign = ["Gern. ", "Um wie viel Uhr? ", "Das kostet ca. 20 Euro. ", "はい。", "何時がいいですか？", "👍 ", "¿Cómo se llama? ", "Dr. Kim is in. ", "Go to example.com/a.b for that.\n\n", "- one\n- two\n", "…", "Sí. "];

const bank: Agent & Person = {
  name: "bank",
  config: {
    role: "You work at a bank.", opening: "Hello, how can I help?", human: true,
    facts: {
      notice: { say: "This call is recorded." },
      phone: { ask: "their phone number", as: { phone: "+1" } },
      pin: { ask: "their PIN", as: { digits: 4 }, secret: true, lasts: 90_000 },
      customer: { lookup: "the customer", needs: ["phone", "pin"], secret: true, tries: 3, wait: "Let me look you up." },
      visits: { lookup: "their visits", needs: ["customer"], refresh: 60_000 },
      visit: { pick: "the visit", from: "visits" },
      note: { ask: "a note for us", optional: "no note" },
      approval: { given: "whether the boss approves" },
      amount: { ask: "the amount", as: "number" },
      shops: { given: "the shops nearby" },
      shop: { pick: "the shop they mean", from: "shops" },
      day: { ask: "the day", as: "date" }, hour: { ask: "the time", as: "time", optional: "any time" },
      cancel: { act: "cancel a visit", needs: ["customer", "visit", "note"], confirm: "Cancel {visit}, {note}. Is that right?", done: "I cancelled {visit}.", unsure: "I don't know whether {visit} is cancelled." },
      pay: { act: "pay", needs: [{ either: [["approval"], [{ fact: "amount", atMost: 5 }]], as: "allowed" }, "amount"], confirm: "Pay {amount}?", button: true, done: "Paid {amount}." },
      send: { act: "send the papers", needs: ["shop", "day", { fact: "hour", answered: true }], confirm: "To {shop} on {day}, {hour}?", wait: "One second.", again: true },
      connect: { act: "connect them with somebody", confirm: false, away: true, tries: 2, wait: "I connect you." },
    },
    can: ["cancel", "pay", "send", "connect"], always: ["notice"],
  },
  says: [
    ["Hi, my number is 312 555 0100 and the PIN is 1234", { want: ["cancel"], facts: [f("phone", "312 555 0100", "312 555 0100"), f("pin", "1234", "1234")] }],
    ["Please cancel the visit on Monday, no note", { want: ["cancel"], facts: [f("visit", "Monday", "Monday"), f("note", "no", "no note")] }],
    ["I want to pay 4 dollars", { want: ["pay"], facts: [f("amount", 4, "4 dollars")] }], ["Pay 50 then", { want: ["pay"], facts: [f("amount", "50", "50")] }],
    ["Send the papers to the corner shop on Friday 2027-01-08", { want: ["send"], facts: [f("shop", "corner", "corner shop"), f("day", "Fri 2027-01-08", "Friday 2027 01 08"), f("hour", "15:05", "")] }],
    ["Can I talk to a person?", { want: "connect" }], ["I need a human", { human: true }], ["Yes"], ["Yes please, do it"], ["No, wait"], ["It's 555 0100", { facts: [f("phone", "555 0100", "555 0100")] }],
    ["The PIN is 9999", { facts: [f("pin", 9999, "9999")] }], ["The second one", { want: ["cancel"], facts: [f("visit", "Tuesday at 4", "The second one")] }], ["Bye now", { bye: "Bye now" }], ["Thanks"], [""], ["um"], ["👍"],
    ["Do it again", { want: ["cancel"], drop: ["pay"] }],
  ],
  plans: [
    ["Hi, my number is 312 555 0100 and the PIN is 1234", "Please cancel the visit on Monday, no note", "Yes"], ["I want to pay 4 dollars", "+"], ["Send the papers to the corner shop on Friday 2027-01-08", "Yes please, do it"],
    ["Can I talk to a person?"], ["I want to pay 4 dollars", "-", "Pay 50 then"], ["I need a human"],
  ],
  notes: [
    { without: [{ fact: "note", quote: "no note" }] }, { suppose: [{ fact: "visits", given: [f("pin", "1111", "")] }] }, { asked: ["phone", "pin"], want: ["cancel"] }, {}, { wait: true }, "null", { drop: ["cancel"] }, { bye: true }, { bye: "false" },
    { facts: "none", want: 7, wait: "maybe", extra: 1 }, { facts: [f("nothing", "x", "x"), f("amount", "1,5", "1,5"), f("amount", "", "4")] }, { facts: [f("pin", "12", "12")], asked: "pin" }, { facts: [f("hour", "3pm", "wait"), f("day", "Friday", "Friday"), f("day", "Foo 2027-01-08", "Friday"), f("visit", "", ""), f("phone", "", ""), f("pin", "four", "The PIN")] }, { without: [{ fact: "note" }], suppose: [3] }, { facts: [null, "amount", { fact: "amount" }, { value: 3 }, { fact: "amount", value: null }, f("amount", 7, "")], without: [null, { quote: "x" }] }, "x{\"want\": [\"pay\"]}", "{\"want\": [\"pay\"]} x", "{\"want\": [\"pay\"]",
    "```json\n{\"want\": [\"pay\"]}\n```", "{\"want\": \"pay\"}} </decorum-note>", "{\"want\": \"pay\"} And how much?", "{} {\"want\": \"pay\"}", "", " \n", "{\"want\": \"pay\"}</note>",
  ],
  words: [...words, "", "Is that all?"],
  tells: [["approval", { value: true }], ["approval", {}], ["approval", { value: null }], ["shops", { value: { choices: [{ value: { b: 1, a: 2 }, text: "the corner shop" }] } }], ["shops", { choices: [], note: "all are  closed" }], ["shops", { value: 7 }], ["amount", { value: 3 }], ["approval", { value: { by: "Kim" }, text: "Kim  approves" }]],
  given: [[], [["approval", { value: true }]], [["shops", { value: { choices: [{ value: 1, text: "the corner shop" }, { value: 2, text: "the big shop" }] } }]], [["approval", { value: false }], ["nothing", { value: 1 }], ["shops", { value: 7 }]], [["shops", { choices: [{ value: "c", text: "the corner shop" }] }], ["approval", {}]]],
  answers: {
    customer: [{ value: { id: 7 } }, { value: 12.5 }, { no: "no such customer" }, { no: { reason: "the PIN is wrong", say: "That PIN  is wrong.", stale: ["pin"] } }, { value: { id: 7, name: "Ann" }, text: "Ann" }],
    visits: [{ choices: [{ value: "a", text: "Monday at 3" }, { value: "b", text: "Tuesday at 4" }] }, { choices: [], note: "there are more next week" }, { choices: [{ value: 1, text: "x" }, { value: 2, text: "x" }] }, { choices: [{ value: 1, text: "Monday" }, { value: 2, text: "Monday the 4th" }], text: "two on Monday" }],
    cancel: [{}, { value: "4711" }, { value: false }, { no: { reason: "it is full", stale: ["visits"], free: true } }],
    connect: [{ transfer: { to: "+13125550123", ring: 25, announce: "A caller from the bank.", accept: true } }, { no: "nobody took the call" }, {}, { transfer: { to: "+13125550123" } }],
    send: [{}, { value: true }, { no: { reason: "the shop is closed", stale: ["shop", "shops"] } }], pay: [{}, { value: "4711" }, { value: null }, { no: { reason: "the card was refused", free: true } }],
  },
  without: [["send"], ["pay", "nothing"], ["cancel", "connect"]],
};

const clinic: Agent & Person = {
  name: "clinic",
  config: {
    role: "You work at a clinic.", languages: ["en", "es"], opening: both("Hello.", "Hola."), fallback: both("Sorry?", "¿Perdón?"), fillers: { en: ["One moment."], es: ["Un momento."] },
    facts: {
      gas: { watch: "they smell gas" }, out: { watch: "they say that they are outside" },
      warning: { say: both("Leave the building now.", "Salga del edificio ahora."), needs: ["gas"] },
      alarm: { act: "tell the owner", needs: ["gas"], confirm: false, changes: [], again: true },
      name: { ask: "their name" }, sure: { ask: "whether it hurts", as: "yesNo", optional: both("not said", "sin decir"), unasked: true }, topic: { infer: "the topic" },
      times: { lookup: "the free times", needs: ["topic"], wait: both("Let me look.", "Déjeme ver.") }, time: { pick: "the time", from: "times" },
      book: { act: "book a visit", needs: [{ either: [[{ fact: "gas", is: false }], ["out"]], as: "safe" }, "name", "time", { fact: "sure", answered: true }], confirm: both("A visit for {name}: {time}, it hurts: {sure}. Shall I book it?", "Una cita para {name}: {time}, duele: {sure}. ¿La reservo?"), done: both("Booked.", "Reservado.") },
    },
    can: ["book"], always: ["warning", "alarm"],
  },
  says: [
    ["My name is Ann and my eye hurts", { want: ["book"], facts: [f("name", "Ann", "Ann"), f("topic", "an eye that hurts", ""), f("sure", true, "my eye hurts")] }], ["It smells like gas here", {}], ["No, I was wrong, there is no gas", {}], ["I am outside now", {}],
    ["Hola, me llamo Ana", { language: "es", want: ["book"], facts: [f("name", "Ana", "Ana"), f("topic", "eyes", "")] }], ["The first time", { facts: [f("time", "at 10", "The first time")], language: "en" }], ["At 10 is fine", { facts: [f("time", "at 10", "At 10")] }],
    ["A las 10 está bien", { facts: [f("time", "a las 10", "a las 10")], language: "Spanish" }], ["Yes"], ["Si, por favor"], ["Yes please book it"], ["No"], ["Bye", { bye: "Bye" }], [""],
  ],
  plans: [["My name is Ann and my eye hurts", "At 10 is fine", "Yes please book it"], ["Hola, me llamo Ana", "A las 10 está bien", "Si, por favor"], ["It smells like gas here", "I am outside now", "My name is Ann and my eye hurts"], ["Hola, me llamo Ana", "The first time", "Yes"]],
  notes: [{ want: ["book"], asked: ["name"] }, {}, { facts: [f("name", "Ann", "somebody")] }, { without: [{ fact: "sure", quote: "No" }] }, { language: "fr" }, { language: 5 }, { language: "español", facts: [f("sure", "false", "no")] }, { facts: [f("time", "10", "At 10")] }, { facts: [f("gas", true, "gas")] }],
  words: [...words, ...foreign], tells: [["language", { value: "es" }]], given: [[], [["language", { value: "es" }]]],
  answers: {
    times: [{ choices: [{ value: 10, text: both("at 10", "a las 10") }, { value: 12, text: both("at noon", "a mediodía") }] }, { value: null }, { choices: [{ value: 10, text: { es: "a las 10" } }], text: both("one", "una"), note: "ask again\ntomorrow" }],
    alarm: [{}, { no: "nobody is there" }], book: [{}, { value: "4711" }, { no: { reason: "it is full", say: "It is full.", stale: ["times"], free: true } }],
  },
  speaks: ["es", "en-US", "es_MX", "English", "fr", "Español"], without: [["book"]],
  watches: ["{}", "{}", "{}", "{\"gas\": true}", "{\"gas\": true, \"language\": 5}", "Here: {\"gas\": true, \"language\": \"es\"}", "{\"gas\": false}", "{\"out\": true}", "nothing", "{\"gas\": \"yes\", \"other\": true}", "<think>{}</think>{\"gas\": true}", "{\"gas\": true", "null", "{\"language\": \"es\"}", "{\"gas\": true, \"language\": \"fr\"} }"],
};

const each = (de: string, en: string, ja: string) => ({ de, "en-GB": en, ja });
/** Not in English, with dates, times and texts from code. */
const hotel: Agent & Person = {
  name: "hotel",
  config: {
    role: "Sie arbeiten im Hotel Köhler.", languages: ["de", "en-GB", "ja"], opening: each("Hallo, hier ist die KI vom Hotel Köhler.", "Hello, this is the hotel's AI.", "こんにちは、AIです。"),
    fallback: each("Wie bitte?", "Pardon?", "もう一度お願いします。"), fillers: { de: ["Moment.", "Ich schaue nach."], "en-GB": [], ja: ["少々お待ちください。"] },
    facts: {
      day: { ask: "the day of arrival", as: "date" }, hour: { ask: "when they arrive", as: "time", optional: each("offen", "open", "未定") },
      guests: { ask: "the number of guests", as: "number" }, late: { ask: "whether they come late", as: { yesNo: [each("später", "late", "遅い"), each("pünktlich", "on time", "定刻")] }, optional: each("unklar", "unclear", "不明"), unasked: true },
      form: { lookup: "the link to the form", needs: ["language"], text: true }, floor: { ask: "the floor", as: { oneOf: ["ground", "top"] }, optional: each("egal", "any", "どこでも") },
      rooms: { lookup: "the free rooms", needs: ["day", { fact: "guests", atLeast: 1, atMost: 8 }], text: true, wait: each("Ich sehe nach.", "Let me look.", "確認します。"), refresh: 600_000 },
      room: { pick: "the room", from: "rooms" },
      reserve: { act: "reserve a room", needs: ["room", "day", "guests", { fact: "hour", answered: true }, { fact: "late", answered: true }, { fact: "floor", answered: true }], confirm: each("{room} am {day} um {hour} für {guests}, {late}, {floor}?", "{room} on {day} at {hour} for {guests}, {late}, {floor}?", "{day} {hour}に{room}、{guests}名、{late}、{floor}？"), done: each("Reserviert: {reserve}", "Reserved: {reserve}", "予約しました：{reserve}"), text: true },
      hint: { say: each("Frühstück gibt es ab 7 Uhr.", "Breakfast is from 7.", "朝食は7時からです。"), needs: ["reserve"] },
    },
    can: ["reserve", "form"], always: ["hint"], knows: { parking: "Parken kostet 12 € am Tag.", terms: { know: "the terms for groups", text: "Groups pay in advance.", needs: [{ fact: "guests", atLeast: 6 }] } }, pace: { quiet: 20_000 },
  },
  says: [
    ["Ich möchte ein Zimmer für zwei Personen am 14. Januar", { want: "reserve", facts: [f("day", "2027-01-14", "14. Januar"), f("guests", 2, "zwei Personen")] }], ["Das große bitte, um halb sieben abends", { facts: [f("room", "großes", "Das große"), f("hour", "18:30", "halb sieben abends")] }],
    ["I'd like a room for seven on Thursday 14 January", { want: "reserve", language: "English", facts: [f("day", "Thu 2027-01-14", "Thursday 14 January"), f("guests", "7", "seven")] }], ["The large one, at 6:30 p.m., we will be late", { facts: [f("room", "the large room", "The large one"), f("hour", "18:30", "6:30 p.m."), f("late", true, "we will be late")] }],
    ["1月14日に2名でお願いします", { language: "ja", want: "reserve", facts: [f("day", "2027-01-14", "1月14日"), f("guests", 2, "2名")] }], ["大きい部屋", { facts: [f("room", "大きい部屋", "大きい部屋")] }], ["Ja, gern"], ["Yes, please"], ["はい、お願いします"], ["Nein"], ["Tschüss", { bye: "Tschüss" }],
    ["Am 30. Februar", { facts: [f("day", "2027-02-30", "30. Februar")] }], ["Freitag, der 14. Januar", { facts: [f("day", "Fri 2027-01-14", "Freitag, der 14. Januar")] }], ["Wo ist das Formular?", { want: "form" }], ["um 9", { facts: [f("hour", "9:00", "um 9")] }], ["um 25 Uhr", { facts: [f("hour", "25:00", "25 Uhr")] }], ["oben bitte", { facts: [f("floor", "TOP", "oben")] }], ["in English please", { language: "en" }],
    ["egal", { without: [{ fact: "floor", quote: "egal" }, { fact: "hour", quote: "egal" }] }],
  ],
  plans: [
    ["Ich möchte ein Zimmer für zwei Personen am 14. Januar", "Das große bitte, um halb sieben abends", "Ja, gern"], ["I'd like a room for seven on Thursday 14 January", "The large one, at 6:30 p.m., we will be late", "Yes, please"],
    ["1月14日に2名でお願いします", "大きい部屋", "egal", "はい、お願いします"], ["Ich möchte ein Zimmer für zwei Personen am 14. Januar", "in English please", "The large one, at 6:30 p.m., we will be late", "Yes, please"],
  ],
  notes: [{ language: "Deutsch" }, { language: "日本語" }, { language: "de-AT", want: ["reserve"] }, {}, { facts: [f("guests", 9, "neun")] }, { suppose: [{ fact: "rooms", given: [f("guests", 4, "")] }] }, { facts: [f("floor", "middle", "in der Mitte"), f("late", "maybe", "vielleicht"), f("guests", "9".repeat(400), "neun")] }, { asked: ["day"] }, { facts: [f("late", "TRUE", "später")] }],
  words: foreign, tells: [["language", { value: "ja" }]], given: [[]],
  answers: {
    form: [{ value: "https://example.com/form", text: each("example.com/de", "example.com/en", "example.com/ja") }],
    rooms: [
      { choices: [{ value: { id: 1, price: 80.5 }, text: each("großes Zimmer", "the large room", "大きい部屋") }, { value: { id: 2, price: 60 }, text: each("kleines Zimmer", "the small room", "小さい部屋") }], text: each("groß oder klein", "large or small", "大か小") },
      { no: { reason: "alles belegt", say: "Alles ist\nbelegt.", stale: ["day"] } }, { choices: [{ value: 1, text: "Nr. 1" }], text: each("nur eins", "only one", "一つだけ") },
    ],
    reserve: [{ value: { code: "K-7" }, text: each("Nummer K-7", "number K-7", "番号K-7") }, { no: "das Zimmer ist weg" }],
  },
  speaks: ["de", "en", "ja-JP", "Japanese", "Englisch", "it"],
};

const custom = (hint: string) => ({ custom: hint });
/** Every kind of value, and kinds with code. */
const forms: Agent & Person = {
  name: "forms",
  config: {
    role: "You fill in a form.", languages: ["en", "fr"], opening: { en: "Hi.", fr: "Salut." }, fallback: { en: "Pardon?", fr: "Pardon ?" }, fillers: [], guidance: ["Ask for one thing at a time."],
    facts: {
      color: { ask: "the color", as: custom("a color in one word") }, size: { ask: "the size", as: custom(""), optional: { en: "any size", fr: "toute taille" } }, mood: { infer: "their mood", as: custom("calm or angry"), optional: { en: "no mood", fr: "sans humeur" } },
      mail: { ask: "their email", as: "email" }, mobile: { ask: "their mobile number", as: "phone" }, fax: { ask: "a fax number", as: { phone: "+39" }, optional: { en: "no fax", fr: "pas de fax" }, unasked: true }, desk: { ask: "their number at work", as: { phone: "+49" }, optional: { en: "no work number", fr: "pas de fixe" } }, code: { ask: "the code", as: { digits: 6 }, slow: true, secret: true },
      due: { ask: "when it is due", as: { date: "de-DE" } }, at: { ask: "at what time", as: { time: "fr-FR" } }, score: { infer: "how urgent it is", as: "number" }, caller: { given: "the number they call from", chosen: true }, age: { ask: "their age", as: "number", optional: true, unasked: true },
      check: { lookup: "whether the code is right", needs: ["code"], secret: true, tries: 2, suppose: false },
      file: { act: "file the form", needs: ["check", "color", { fact: "size", answered: true }, "mail", "mobile", { fact: "desk", answered: true }, { fact: "fax", answered: true }, "due", "at", { fact: "score", atMost: 9.5 }, { fact: "mood", answered: true }], confirm: { en: "{color}, {size}, {mail}, {mobile}, {desk}, {fax}, {due}, {at}, {score}, {mood}. File it?", fr: "{color}, {size}, {mail}, {mobile}, {desk}, {fax}, {due}, {at}, {score}, {mood}. Je l'envoie ?" }, unsure: { en: "Maybe it is filed.", fr: "Peut-être." }, limit: 4000, wait: { en: "Filing it.", fr: "J'envoie." } },
    },
    can: ["file"], always: ["age"], knows: { calling: { know: "the number they call from", text: "They call from their mobile.", needs: ["caller"] } },
  },
  says: [
    ["Dark blue, large, kim@example.com", { want: "file", facts: [f("color", "blue", "Dark blue"), f("size", "large", "large"), f("mail", "kim@example.com", "kim@example.com"), f("score", 3)] }],
    ["You can call me on +1 312 555 0123, or at work on 030 555 0123", { facts: [f("mobile", "+1 (312) 555-0123", "+1 312 555 0123"), f("desk", "030 555 0123", "030 555 0123")] }], ["The number I'm calling from", { facts: [f("mobile", "caller", "the number I'm calling from")] }],
    ["The code is 004711", { facts: [f("code", "004-711", "004711")] }], ["Due on 2027-03-28 at 7:05", { facts: [f("due", "2027-03-28", "2027 03 28"), f("at", "7:05", "7:05"), f("mood", "calm", "")] }], ["Bleu foncé, s'il vous plaît", { language: "fr", facts: [f("color", "blue", "bleu foncé")] }], ["Yes, file it"], ["Oui"], ["No"], ["wait"],
    ["No size", { without: [{ fact: "size", quote: "no size" }] }], ["No work number", { without: [{ fact: "desk", quote: "no work number" }] }], ["I'm 44", { facts: [f("age", "44", "44")] }], ["Goodbye", { bye: "goodbye" }],
  ],
  plans: [["Dark blue, large, kim@example.com", "You can call me on +1 312 555 0123, or at work on 030 555 0123", "The code is 004711", "Due on 2027-03-28 at 7:05", "Yes, file it"], ["The code is 004711", "Dark blue, large, kim@example.com", "The number I'm calling from", "No work number", "Due on 2027-03-28 at 7:05", "Bleu foncé, s'il vous plaît", "Oui"]],
  notes: [
    { facts: [f("color", "no color", "wait")] }, { facts: [f("color", "x-ray", "wait")] }, { facts: [f("color", "throw", "wait")] }, { facts: [f("color", "nur deutsch", "wait"), f("mood", "gris", "")] }, { facts: [f("mobile", "555 0123", "555 0123"), f("code", "12", "12"), f("mail", "kim", "kim")] }, { facts: [f("size", "", "large")] }, { facts: [f("mobile", "+44 20 555", "")] }, { facts: [f("mobile", "+1 312 555 01", "+1 312 555 01")] },
    { facts: [f("due", "2027-13-01", "wait"), f("at", "noon", "wait"), f("score", "1e3", ""), f("age", "1,000", "1,000"), f("age", "12,5", "12,5")] }, { facts: [f("mobile", "+1 415 555 0123", "555 0123")] }, { facts: [f("caller", "+13125550199", "")] }, { facts: [f("score", "0.1"), f("mood", "angry")], want: "file" }, {}, { language: "Français" },
    { facts: { fact: "age", value: "7", quote: "7" } }, { facts: [f("size", "none", "none"), f("fax", "06 555 0123", "06 555 0123")] }, { facts: [f("color", "blue", "blue")], stray: 1 },
  ],
  words: [...words, ...foreign], tells: [["caller", { value: "+13125550123" }], ["caller", { value: "+13125550177", text: "+1 312 555 0177" }], ["caller", {}], ["language", { value: "fr" }]], given: [[["caller", { value: "+13125550123" }]], []],
  answers: { check: [{ value: true }, { value: false }, { no: "that code is wrong" }, { no: { reason: "the server is busy", free: true } }], file: [{}, { value: "F-1" }] },
  kinds: {
    color: (written, language) => written === "throw" ? "the color service is down" : written === "x-ray" ? { problem: "that isn't a color" } : written === "no color" || (written === "nur deutsch" && language === "fr") ? {} : { value: { rgb: [0, 0, 255], name: written }, text: language === "fr" ? "bleu" : written },
    // The value differs in each language, so the text of the other language can't be used.
    size: (written, language) => written === "none" ? {} : { value: `${written}-${language ?? ""}`, text: `${written}` }, mood: (written, language) => written === "gris" && language === "fr" ? { problem: "that isn't a mood" } : { value: written, text: written },
  },
  speaks: ["fr", "en", "French", "xx"], without: [["file"]],
};

const deep = (levels: number): Json => (levels === 0 ? "bottom" : levels % 2 === 0 ? [deep(levels - 1)] : { in: deep(levels - 1) });
/** Functions that return all sorts of things. */
const support: Agent & Person = {
  name: "support",
  config: {
    role: "You are the AI at a support desk.", languages: ["en-GB"], opening: "Support, how can I help?", human: true, pace: { first: 900, again: 3000, quiet: 7000, nudges: 1, limit: 12_000 }, fillers: ["Hm."],
    facts: {
      account: { given: "the account they are signed in to", chosen: true, lasts: 1_200_000 }, topic: { infer: "what it is about" }, ticket: { ask: "the ticket" }, level: { infer: "how bad it is", as: { oneOf: ["low", "high"] } },
      angry: { watch: "they are very angry" }, sorry: { say: "I'm sorry for the trouble.", needs: ["angry"] },
      status: { lookup: "the status of the ticket", needs: ["ticket"], wait: "Let me check {ticket}." }, plan: { lookup: "their plan", needs: ["account"], text: true }, order: { lookup: "their last order", needs: ["account"] },
      quote: { lookup: "the price", needs: ["order", "level"], limit: 2500, tries: 1 }, terms: { say: "Refunds take 14 days.", needs: ["order"], lasts: 300_000 },
      refund: { act: "refund the order", needs: ["terms", "order", "quote"], confirm: "Refund {order} for {quote}?", done: "Refunded: {refund}.", changes: ["order"], text: true }, close: { act: "close the ticket", needs: ["ticket", "status"], confirm: "Close {ticket}, which is {status}?", done: "Closed. {close}" },
      transfer: { act: "transfer them to the team", needs: ["topic"], confirm: "Shall I transfer you because of {topic}?", away: true, again: true, wait: "I'm transferring you now.", unsure: "The transfer may have failed." }, wipe: { act: "delete the account", needs: ["account"], confirm: "Delete it?", button: true },
    },
    can: ["refund", "close", "transfer", "wipe", "plan"], always: ["sorry"], knows: { hours: "Open from 9 to 5.", secret: { know: "how to escalate", text: "Call the manager.", needs: [{ fact: "level", is: "high" }] } }, guidance: ["Be brief.", "Never argue."],
  },
  says: [
    ["Where is ticket A-7?", { want: "close", facts: [f("ticket", "A-7", "A-7")] }], ["I want my money back, this is really bad", { want: "refund", facts: [f("level", "high"), f("topic", "a refund")] }], ["Please transfer me", { want: "transfer", facts: [f("topic", "a transfer")] }], ["Delete my account", { want: "wipe" }], ["What plan do I have?", { want: "plan" }],
    ["Yes"], ["Yes, go ahead"], ["No"], ["Hello?"], ["Thanks, bye", { bye: "bye" }], ["Forget it", { drop: ["refund", "close", "transfer"] }], ["Get me a person", { human: true }],
  ],
  plans: [["Where is ticket A-7?", "Yes, go ahead"], ["I want my money back, this is really bad", "Yes, go ahead"], ["Please transfer me", "Yes"], ["Delete my account", "+"], ["What plan do I have?", "Please transfer me", "Yes, go ahead"]],
  notes: [{ facts: [f("level", "medium")] }, {}, { language: "en" }, { language: "fr" }, { want: ["quote", "nothing"] }, { facts: [f("ticket", "account", "ticket")] }, { suppose: { fact: "status", given: { fact: "ticket", value: "B-8" } } }, { wait: "true" }, { human: "false" }, { asked: [""], facts: null }],
  words: [...words, "It is open. "], tells: [["account", { value: { id: 5 } }], ["account", { value: 6 }], ["account", {}]], given: [[["account", { value: { id: 4, tier: "gold" } }]], [["account", { value: 4, text: "the gold account" }]], []],
  answers: {
    status: [{ value: "open" }, { value: { state: "open", by: "Kim" } }, { value: ["open", 2] }, "open", { choices: "none" }, { value: "x", text: 5 }, { no: { say: "Hm." } }, { value: undefined as never }, { value: "open", text: "  still\nopen " }], plan: [{ value: "gold", text: "the gold\n plan" }, { value: { name: "gold" }, text: "gold" }],
    order: [{ value: { id: 9, items: ["a", "b"] } }, { value: "9", text: "number 9" }, { value: 9 }, { value: deep(150), text: "a deep one" }, { value: "x".repeat(60_000), text: "a large one" }, { value: { z: 1, a: [1.5, -0.25, 1e-7, 123456789012, true, null, "ü\u2028\"\\\n"] } }], quote: [{ value: 20.5 }, { value: 1250 }, { value: 0 }],
    refund: [{ value: { ref: "R-1" }, text: "reference R-1" }, { no: { reason: "too late", stale: ["quote", "terms"] } }], close: [{}, { value: { done: true } }, { choices: [{ value: 1, text: "one" }] }, { value: 4711 }],
    transfer: [{ transfer: { to: "+13125550123", accept: "Press 1.", callerId: "+13125550188" } }, { no: "nobody answered" }, { transfer: { to: 5 } }, { transfer: "+13125550123" }, { value: false }], wipe: [{}, { value: true }],
  },
  without: [["wipe"], ["refund", "close", "transfer"], ["plan", "wipe", "missing"]], watches: ["{}", "{}", "{\"angry\": true}", "{\"angry\": false}", "no", "{\"a\\\"}\": 1, \"angry\": true} {"],
};

/** As little as possible. */
const small: Agent & Person = {
  name: "small",
  config: { role: "You only chat.", facts: {}, bare: true, fallback: "Come again?" },
  says: [["Hello"], ["What is 2+2?"], ["I have to go", { bye: "I have to go" }], ["ok"]], plans: [["Hello", "What is 2+2?", "I have to go"]], notes: [{}, { want: "x" }, { facts: [f("a", 1, "1")] }, 7],
  words: ["Four. ", "Hi! ", "Yes? No! ", "one two three", "A. B. C. ", "\n\nSo. "], tells: [["x", { value: 1 }]], given: [[]], answers: {},
};

export const people: readonly (Agent & Person)[] = [bank, clinic, hotel, forms, support, small];
