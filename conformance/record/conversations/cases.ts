/** Conversations that were written by hand, because chance rarely or never leads there. */
import { people } from "./agents.ts";
import { mark } from "./random.ts";
import type { Answer, Effect, Json, Report, Setup } from "./types.ts";
import type { Cue, Short, Work, World } from "./world.ts";

export interface Case {
  readonly agent: string;
  readonly setup?: Partial<Setup>;
  readonly world: () => World;
  /** What happens first, on another server. The conversation goes on five seconds later with the log of that. */
  readonly before?: () => World;
  readonly first?: () => readonly Report[];
}

const start = Date.UTC(2027, 0, 13, 15, 20);
type Timed = readonly [at: number, report: Report];
const never = { delay: 0, text: null, end: "hang" } as const;

/** Reports at exact times. Nothing else happens but `tick`. */
const exact = (agent: string, setup: Partial<Setup>, reports: readonly Timed[], cues: readonly Cue[] = []): Case => ({
  agent, setup, first: () => [reports[0]![1]],
  world: () => ({
    start, until: reports.at(-1)![0] + 40_000, user: reports.slice(1).map(([at, report]) => ({ at, do: report })), output: { kind: "deaf" }, cues,
    reply: () => ({ text: "", first: 0, step: 0, size: 1, end: "hang" }), read: () => never, watch: () => never, work: () => ({ delay: 0, hangs: true }),
  }),
});

interface Script {
  readonly user: readonly Timed[];
  readonly replies?: readonly (readonly [text: string, note?: Json])[];
  readonly reads?: readonly Short[];
  readonly watches?: readonly Short[];
  readonly work?: Readonly<Record<string, readonly Work[]>>;
}
/** The models and functions give these answers, one after the other. The last one is repeated. */
const scripted = (agent: string, { user, replies = [["Okay."]], reads = [{ delay: 100, text: "yes" }], watches = [{ delay: 100, text: "{}" }], work = {} }: Script, setup: Partial<Setup> = {}, more: Partial<World> = {}): Case => ({
  agent, setup,
  world: () => {
    const counts = new Map<unknown, number>();
    const next = <T>(list: readonly T[]): T => {
      const n = counts.get(list) ?? 0;
      counts.set(list, n + 1);
      return list[Math.min(n, list.length - 1)]!;
    };
    return {
      start, until: user.at(-1)![0] + 60_000, user: user.map(([at, report]) => ({ at, do: report })), output: { kind: "page", delay: 0 },
      reply: () => { const [text, note] = next(replies); return { text: note === undefined ? text : `${text}${mark}${JSON.stringify(note)}`, first: 300, step: 30, size: 25, end: "ok" }; },
      read: () => next(reads), watch: () => next(watches), work: (tool) => next(work[tool] ?? [{ delay: 200 }]), ...more,
    };
  },
});
const says = (text: string): Report => ({ kind: "said", text });
const breaks = (what: RegExp, always = false): Cue => ({ on: (e: Effect) => e.kind === "say" && what.test(e.text), ...(!always && { nth: 1 }), do: [{ kind: "broke", reason: "the line is dead" }] });
const failed: Short = { delay: 80, text: null };

const greeted: readonly Timed[] = [[0, { kind: "begin" }], [1, { kind: "stored", count: 2 }], [100, says("Hello")], [101, { kind: "stored", count: 3 }], [200, { kind: "piece", call: 1, text: "One. Two. " }], [201, { kind: "stored", count: 4 }], [300, { kind: "piece", call: 1, text: "Three. Four." }]];
const waits: readonly Timed[] = [
  [0, { kind: "begin" }], [10, { kind: "heard", id: 1 }], [20, { kind: "heard", id: 2 }], [100, says("A person please")], [200, { kind: "piece", call: 1, text: `Sure. ${mark}{"want":["connect"]}` }], [300, { kind: "done", call: 1 }],
];
const paying: readonly Timed[] = [[0, { kind: "begin" }], [10, { kind: "heard", id: 2 }], [100, says("I pay 4 dollars")], [200, { kind: "piece", call: 1, text: `Sure. ${mark}{"want":["pay"],"facts":[{"fact":"amount","value":4,"quote":"4 dollars"}]}` }], [300, { kind: "done", call: 1 }]];
const closing: Script = {
  user: [[1000, says("Close ticket A-7")], [4000, says("Yes")]], replies: [["Sure. ", { want: ["close"], facts: [{ fact: "ticket", value: "A-7", quote: "A-7" }] }], ["Good. "]], work: { status: [{ delay: 100, answer: { value: "open" } }], close: [{ delay: 300 }] },
};
const goesOn = (before: Case, after: Case): Case => ({ ...after, before: before.world });
const hangs: Work = { delay: 0, hangs: true };
/** Somebody agrees to be transferred, and the server fails in the middle of it. */
const transferring = (yes: readonly Timed[]): Case => scripted("support", { user: [[1000, says("Please transfer me")], ...yes], replies: [["Sure. ", { want: "transfer", facts: [{ fact: "topic", value: "a transfer", quote: "transfer me" }] }]], work: { transfer: [hangs] } }, {}, { until: 5000 });
const cut = (id: number, text: string): Report => ({ kind: "cut", id, text });

/** Every note that a careless model of this agent writes, one after the other, and texts that arrive in small pieces. */
const allNotes = (agent: string, from: number, size: number): Case => {
  const { notes, kinds, given, answers } = people.find(({ name }) => name === agent)!;
  const some = notes.filter((_, i) => i % 2 === from);
  const replies = some.map((note) => `Okay. ${mark}${typeof note === "string" ? note : JSON.stringify(note)}`);
  const base = scripted(agent, { user: some.map((_, i) => [1000 + i * 6000, says(["wait", "Yes", "The PIN is 12"][i % 3]!)]) }, given.length > 0 ? { given: given.at(-1)! } : {});
  return { ...base, world: () => { let n = 0; return { ...base.world(), ...(kinds && { kinds }), reply: () => ({ text: replies[n++] ?? "Well.", first: 100, step: 5, size, end: "ok" }), work: (tool) => ({ delay: 100, answer: answers[tool]?.[0] ?? {} }) }; } };
};
const returns = (answer: Json): Case => exact("bank", {}, [...waits, [400, { kind: "heard", id: 6 }], [500, { kind: "returned", run: 5, answer }]]);

export const cases: Readonly<Record<string, Case>> = {
  "pace-without-limit": exact("small", { pace: { limit: 0 } }, [[0, { kind: "begin" }]]),
  "no-handoff": exact("bank", { handoff: false }, [[0, { kind: "begin" }]]),
  "today-no-such-day": exact("small", { today: "2026-02-30" }, [[0, { kind: "begin" }]]),
  "today-words": exact("small", { today: "tomorrow" }, [[0, { kind: "begin" }]]),
  "today-no-such-time": exact("small", { today: "2026-12-22T24:00" }, [[0, { kind: "begin" }]]),

  // The transfer waits until its line has been heard. `finish` ends the conversation, but doesn't set `gone`, so the transfer begins.
  "finish-while-a-transfer-waits": exact("bank", {}, [...waits, [400, { kind: "finish", text: "Goodbye." }], [900, { kind: "returned", run: 5, answer: {} }]]),
  "finish-while-a-transfer-waits-and-the-log-is-lost": exact("bank", { stores: true }, [...waits, [400, { kind: "unstored" }], [500, { kind: "finish", text: "Goodbye." }]]),
  "left-while-a-transfer-waits": exact("bank", {}, [...waits, [400, { kind: "gone", atOnce: false }]]),
  "finish-while-a-transfer-runs": exact("bank", {}, [...waits, [400, { kind: "heard", id: 6 }], [500, { kind: "finish", text: "Goodbye." }], [900, { kind: "returned", run: 5, answer: { no: "nobody took it" } }], [950, { kind: "heard", id: 7 }]]),
  "left-while-a-transfer-runs": exact("bank", {}, [...waits, [400, { kind: "heard", id: 6 }], [500, { kind: "gone", atOnce: true }], [900, { kind: "returned", run: 5, answer: {} }]]),
  "they-talk-while-a-transfer-runs": exact("bank", {}, [...waits, [400, { kind: "heard", id: 6 }], [500, { kind: "speaking" }], [600, says("Hello?")], [900, { kind: "threw", run: 5, reason: "busy" }]]),

  // One piece breaks while another one waits for the log.
  "broken-then-heard": exact("small", { stores: true }, [...greeted, [320, { kind: "stored", count: 6 }], [325, { kind: "heard", id: 2 }], [330, { kind: "done", call: 1 }], [340, { kind: "stored", count: 8 }]], [breaks(/Two/)]),
  "heard-then-broken": exact("small", { stores: true }, [...greeted, [310, { kind: "heard", id: 2 }], [320, { kind: "stored", count: 6 }], [330, { kind: "done", call: 1 }], [340, { kind: "stored", count: 8 }]], [breaks(/Two/)]),
  // `heard` comes between the broken piece and the next one, and is swallowed. The line counts as being said until they talk.
  "broken-then-heard-while-more-waits": exact("small", { stores: true }, [...greeted, [310, { kind: "stored", count: 5 }], [315, { kind: "heard", id: 2 }], [320, { kind: "stored", count: 6 }], [330, { kind: "done", call: 1 }], [340, { kind: "stored", count: 8 }], [60_000, { kind: "speaking" }], [61_000, says("Are you there?")]], [breaks(/Two/)]),
  "broken-then-cut": exact("small", { stores: true }, [...greeted, [320, { kind: "stored", count: 6 }], [325, { kind: "speaking" }], [326, cut(2, "On")], [330, says("Wait")], [335, { kind: "heard", id: 2 }]], [breaks(/Two/)]),
  // The first piece breaks, so the line is cut. `hush` then cuts it again, because it still has text that waits.
  "cut-twice": exact("bank", { stores: true }, [...waits.slice(0, 1), [5, { kind: "stored", count: 3 }], [100, says("A person please")], [105, { kind: "stored", count: 4 }], [200, { kind: "piece", call: 1, text: `Sure. Fine. ${mark}{"want":["connect"]}` }], [300, { kind: "done", call: 1 }], [310, { kind: "stored", count: 8 }], [400, { kind: "stored", count: 12 }]], [breaks(/Sure/)]),
  "first-line-breaks": exact("bank", { given: [["approval", { value: true }]] }, [[0, { kind: "begin" }], [10, { kind: "heard", id: 2 }]], [breaks(/recorded/)]),
  "all-lines-break": exact("bank", {}, [[0, { kind: "begin" }], [100, says("Hello")], [200, { kind: "piece", call: 1, text: "Yes? No." }]], [breaks(/./, true)]),
  "broken-in-the-middle": exact("bank", {}, [...paying, [310, { kind: "heard", id: 4 }]], [breaks(/Pay 4/)]),
  "every-command-breaks": exact("bank", {}, [...paying, [400, { kind: "speaking" }], [500, says("I need a human")], [600, { kind: "piece", call: 2, text: `Okay. ${mark}{"human":true}` }], [700, { kind: "done", call: 2 }]], ["close", "hush", "handoff", "leave"].map((kind) => ({ on: (e) => e.kind === kind, do: [{ kind: "broke", reason: "no connection" }] }))),
  "log-reader-breaks": exact("small", {}, [[0, { kind: "begin" }], [100, says("Hello")]], [{ on: (e) => e.kind === "record", do: [{ kind: "broke", reason: "a bug of the application" }] }]),
  "heard-again-after-a-cut": exact("bank", {}, [...paying, [310, { kind: "speaking" }], [311, cut(4, "Su")], [312, { kind: "heard", id: 4 }], [313, cut(4, "Sure. ")], [400, says("Yes")]]),
  "heard-reports-all-before": exact("bank", {}, [...paying, [310, { kind: "heard", id: 5 }], [320, { kind: "heard", id: 1 }], [330, { kind: "heard", id: 77 }]]),

  // A button while its question is being read out. What `hush` brings back is only known after the model was asked.
  "pressed-early": exact("bank", {}, [...paying, [310, { kind: "press", yes: true }], [311, cut(4, "Sure. ")], [312, cut(5, "Pay 4")]]),
  "pressed-early-all-heard": exact("bank", {}, [...paying, [310, { kind: "press", yes: true }], [312, cut(5, "Pay 4?")]]),
  // The output had already played everything when it was told to stop.
  "pressed-early-then-heard": exact("bank", {}, [...paying, [310, { kind: "press", yes: true }], [311, { kind: "heard", id: 4 }], [312, { kind: "heard", id: 5 }], [900, { kind: "returned", run: 6, answer: { value: "4711" } }]]),
  "pressed-early-and-hush-answers-at-once": exact("bank", {}, [...paying, [310, { kind: "press", yes: true }]], [{ on: ({ kind }) => kind === "hush", do: [cut(4, "Sur"), cut(5, "")] }]),
  "pressed-early-then-they-talk": exact("bank", {}, [...paying, [310, { kind: "press", yes: true, id: 5 }], [312, { kind: "speaking" }], [320, cut(5, "Pay")], [400, says("No")]]),
  "pressed-early-then-the-connection-drops": exact("bank", {}, [...paying, [310, { kind: "press", yes: false }], [311, { kind: "interrupted" }]]),
  "pressed-late": exact("bank", {}, [...paying, [310, { kind: "heard", id: 5 }], [320, { kind: "press", yes: true, id: 5 }], [330, { kind: "press", yes: true, id: 5 }], [340, { kind: "press", yes: false }], [900, { kind: "returned", run: 6, answer: { value: "4711" } }]]),
  "pressed-while-nothing-is-asked": exact("bank", {}, [[0, { kind: "begin" }], [10, { kind: "press", yes: true }], [20, { kind: "press", yes: true, id: 2 }], [30, { kind: "press", yes: true, id: 50 }]]),

  // They say yes and hang up. The reader fails, and is asked again until their time is up.
  "reader-fails-after-they-left": scripted("support", { ...closing, user: [...closing.user, [4010, { kind: "gone", atOnce: false }]], reads: [failed, failed, failed, { delay: 80, text: "yes" }] }),
  "reader-never-works-after-they-left": scripted("support", { ...closing, user: [...closing.user, [4010, { kind: "gone", atOnce: false }]], reads: [failed] }),
  "reader-fails-twice": scripted("support", { ...closing, reads: [failed] }),
  // Checks that failed are repeated one after the other, with what was said since then.
  "watcher-fails-for-long": scripted("clinic", {
    user: [[1000, says("It smells like gas")], [6000, says("Hello?")], [9000, says("It was only the soup")], [30_000, says("My name is Ann")]],
    watches: [...Array.from({ length: 11 }, () => failed), { delay: 100, text: '{"gas": true, "language": "es"}' }, failed, failed, { delay: 100, text: '{"gas": false}' }, { delay: 100, text: "{}" }],
  }),
  "watcher-fails-until-the-end": scripted("support", { user: [[1000, says("This is terrible!")], [50_000, { kind: "gone", atOnce: false }]], watches: [failed] }),
  "watcher-hangs": scripted("clinic", { user: [[1000, says("It smells like gas")], [30_000, says("Hola")]], watches: [{ delay: 0, text: null, end: "hang" }, { delay: 5000, text: '{"gas": true}' }] }, { pace: { watch: 800 } }),
  "watcher-is-late-with-the-language": scripted("clinic", { user: [[1000, says("Huele a gas")]], watches: [{ delay: 1500, text: '{"gas": true, "language": "en"}' }], replies: [["¿Dónde? ", { language: "es" }]] }),
  // The answers come in the order in which they were asked for, and each one changes the language.
  "two-checks-change-the-language": scripted("clinic", { user: [[1000, says("Huele a gas")], [1600, says("I am outside")]], watches: [{ delay: 1500, text: '{"gas": true, "language": "es"}' }, { delay: 1500, text: '{"out": true, "language": "en"}' }], replies: [["Hm. "]] }),
  "two-checks-the-older-one-comes-last": scripted("clinic", { user: [[1000, says("Huele a gas")], [1600, says("I am outside")]], watches: [{ delay: 2500, text: '{"gas": true, "language": "es"}' }, { delay: 500, text: '{"out": true, "language": "en"}' }], replies: [["Hm. "]] }),
  "language-set-while-a-check-runs": scripted("clinic", { user: [[1000, says("Huele a gas")], [1200, { kind: "speak", language: "es" }], [1300, { kind: "speak", language: "en" }]], watches: [{ delay: 900, text: '{"gas": true, "language": "es"}' }], replies: [["Hm. "]] }),
  "warned-in-another-language": scripted("clinic", { user: [[1000, says("Huele a gas")], [8000, says("Estoy fuera")]], watches: [{ delay: 100, text: '{"gas": true, "language": "es"}' }, { delay: 100, text: '{"out": true}' }], replies: [["¿Dónde? ", { language: "es" }]], work: { alarm: [{ delay: 300, threw: "no connection" }] } }),

  "odd-endings": scripted("bank", {
    user: ["a", "b", "c", "d", "e", "f", "g"].map((text, i) => [1000 + i * 4000, says(text)]),
    replies: [["<thi"], ["<think>never closed. "], ["Sure. <decorum-no"], ["Sure. ```json\n<decorum-note>\n{\"want\": [\"pay\"], \"asked\": [\"a \\\"quoted\\\" } thing\"]}\n```"], ["Fine `"], ["<think>a</think>"], ["", { facts: [{ fact: "visit", value: "", quote: "" }, { fact: "note", value: "", quote: "" }, { fact: "note", value: " ", quote: "" }] }]],
  }),
  "says-nothing-at-all": scripted("small", { user: [[1000, says("Hello")], [90_000, says("Hello?")]], replies: [[""]] }),
  "declines": scripted("clinic", { user: [[1000, says("Something bad")], [9000, says("Something else")]] }, {}, { reply: (request) => ({ text: "", first: 200, step: 0, size: 1, end: /bad/.test(JSON.stringify(request.messages)) ? "decline" : "ok" }) }),
  // Clocks change at 2:00 on this day. The date is told again after ten minutes.
  "clocks-change": { ...scripted("hotel", { user: [[1000, says("Hallo")], [660_000, says("Noch da?")], [1_300_000, says("Tschüss")]] }, { timeZone: "Europe/Berlin", today: undefined as never }), world: () => ({ ...scripted("hotel", { user: [[1000, says("Hallo")], [660_000, says("Noch da?")], [1_300_000, says("Tschüss")]], replies: [["Hallo. "]] }).world(), start: Date.UTC(2027, 2, 28, 0, 55) }) },
  "refused-with-stale-facts": scripted("bank", {
    user: [[1000, says("312 555 0100, 1234")], [5000, says("The PIN is 9999")], [9000, says("9998")], [13_000, says("9997")]],
    replies: [["Thanks. ", { want: ["cancel"], facts: [{ fact: "phone", value: "3125550100", quote: "312 555 0100" }, { fact: "pin", value: "1234", quote: "1234" }] }], ["", { facts: [{ fact: "pin", value: "9999", quote: "9999" }] }], ["Hm. ", { facts: [{ fact: "pin", value: "9998", quote: "9998" }] }], ["Hm. ", { facts: [{ fact: "pin", value: "9997", quote: "9997" }] }]],
    work: { customer: [{ delay: 100, answer: { no: { reason: "wrong PIN", say: "That PIN is wrong.", stale: ["pin", "nothing"] } } }] },
  }),
  // The date is told again after ten minutes, when they say something.
  "ten-minutes-later": exact("small", {}, [[0, { kind: "begin" }], [599_999, says("Hello")], [600_000, says("Hello?")], [600_001, says("Hello!")], [1_200_000, says("One more")], [87_000_000, says("The next day")]]),
  "pressed-early-then-maybe": exact("bank", {}, [...paying, [310, { kind: "press", yes: true, id: 5 }], [312, { kind: "maybe", text: "No" }], [320, cut(5, "Pay 4?")], [400, says("No")]]),
  "pressed-early-then-said": exact("bank", {}, [...paying, [310, { kind: "press", yes: true, id: 5 }], [312, says("No")], [320, cut(5, "Pay 4?")], [400, { kind: "speaking" }]]),
  "pressed-early-twice": exact("bank", {}, [...paying, [310, { kind: "press", yes: false, id: 5 }], [312, { kind: "press", yes: true, id: 5 }], [320, cut(5, "Pay 4?")], [330, cut(5, "Pay 4?")]]),
  "left-in-the-middle-of-a-sentence": exact("bank", {}, [...paying, [310, { kind: "heard", id: 5 }], [400, { kind: "speaking" }], [500, { kind: "maybe", text: "I need a human" }], [600, { kind: "gone", atOnce: false }], [700, { kind: "speaking" }], [710, { kind: "maybe", text: "Hello?" }], [720, says("Hello?")], [730, { kind: "gone", atOnce: false }], [740, { kind: "press", yes: true, id: 5 }], [50_000, { kind: "speaking" }]]),
  "left-after-saying-something": exact("bank", {}, [...paying, [310, { kind: "heard", id: 5 }], [400, { kind: "maybe", text: "Yes" }], [450, says("Yes")], [500, { kind: "speaking" }], [600, { kind: "gone", atOnce: false }], [800, { kind: "finish", text: "Bye." }], [900, { kind: "gone", atOnce: true }]]),
  "left-after-a-key": exact("bank", {}, [...paying, [310, { kind: "heard", id: 5 }], [400, { kind: "maybe", text: "Yes" }], [450, { kind: "press", yes: true }], [500, { kind: "speaking" }], [600, { kind: "gone", atOnce: false }], [700, { kind: "returned", run: 6, answer: { no: { reason: "no money", say: "The card has no money.", stale: "amount", free: "yes" } } }]]),
  "finish-while-they-talk": exact("bank", {}, [...paying, [310, { kind: "speaking" }], [320, { kind: "finish", text: "Time is up." }], [330, { kind: "maybe", text: "But" }], [340, cut(4, "Sure.")], [350, cut(5, "")], [360, says("But I")], [370, { kind: "heard", id: 7 }], [380, says("Hello?")]]),
  "transfer-null": returns({ transfer: null }), "transfer-text": returns({ transfer: "+13125550123" }), "transfer-number": returns({ transfer: { to: 5 } }), "transfer-empty": returns({ transfer: {} }), "transfer-announced": returns({ transfer: { to: "+13125550123", ring: 25, announce: "A caller.", accept: "Press 1.", callerId: "+13125550188" } }),
  "notes-bank-1": allNotes("bank", 0, 4), "notes-bank-2": allNotes("bank", 1, 50), "notes-forms-1": allNotes("forms", 0, 50), "notes-forms-2": allNotes("forms", 1, 50), "notes-clinic": allNotes("clinic", 0, 50), "notes-clinic-2": allNotes("clinic", 1, 50),
  "notes-hotel": allNotes("hotel", 0, 50), "notes-support": allNotes("support", 0, 50), "notes-support-2": allNotes("support", 1, 50), "notes-small": allNotes("small", 0, 1),
  // One choice is part of another one, and "4" only fits one of them.
  "choice-in-a-choice": scripted("bank", {
    user: [[1000, says("312 555 0100, 1234")], [8000, says("Monday")], [16_000, says("The one at 4")], [24_000, says("Tuesday")]],
    replies: [["Thanks. ", { want: ["cancel"], facts: [{ fact: "phone", value: "3125550100", quote: "312 555 0100" }, { fact: "pin", value: "1234", quote: "1234" }] }], ...["Monday", "at 4", "Tuesday"].map((value) => ["Fine. ", { facts: [{ fact: "visit", value, quote: value }] }] as const)],
    work: { customer: [{ delay: 100, answer: { value: { id: 7 } } }], visits: [{ delay: 100, answer: { choices: [{ value: "a", text: "Monday" }, { value: "b", text: "Monday at 4" }, { value: "c", text: "Tuesday at 5" }, { value: "d", text: "Tuesday at 6" }] } }] },
  }),
  "ignored": exact("clinic", { language: "fr", without: ["book", "alarm"], given: [["name", { value: "Ann" }], ["nobody", { value: 1 }]] }, [[0, { kind: "begin" }], [100, says("Hello")]]),
  "ignored-list": exact("bank", { language: "en", given: [["shops", { value: "closed" }], ["approval", { value: true }]], without: ["pay"] }, [[0, { kind: "begin" }]]),
  "thoughts-in-pieces": scripted("bank", { user: ["a", "b", "c", "d"].map((text, i) => [1000 + i * 4000, says(text)]) }, {}, { reply: (request) => ({ text: ` <think> Hm. </think>\n\n Good ${request.messages.length}. Fine\`\`, really. <decorum-not <decorum-note>\n{"want": "pay"}`, first: 100, step: 5, size: [1, 5, 8, 7][request.messages.length % 4]!, end: "ok" }) }),
  // The act waits for the log, which can't be stored. It never runs, and nothing waits for it.
  "act-dropped-with-the-log": exact("bank", { stores: true }, [[0, { kind: "begin" }], [1, { kind: "stored", count: 2 }], [10, { kind: "heard", id: 2 }], [100, says("I pay 4 dollars")], [150, { kind: "stored", count: 5 }], ...paying.slice(3), [310, { kind: "stored", count: 8 }], [320, { kind: "heard", id: 5 }], [330, { kind: "stored", count: 10 }], [400, { kind: "press", yes: true }], [410, { kind: "unstored" }], [500, { kind: "gone", atOnce: false }]]),
  "act-dropped-after-they-left": exact("bank", { stores: true }, [[0, { kind: "begin" }], [1, { kind: "stored", count: 2 }], [10, { kind: "heard", id: 2 }], [100, says("I pay 4 dollars")], [150, { kind: "stored", count: 5 }], ...paying.slice(3), [310, { kind: "stored", count: 8 }], [320, { kind: "heard", id: 5 }], [330, { kind: "stored", count: 10 }], [400, { kind: "press", yes: true }], [405, { kind: "gone", atOnce: true }], [410, { kind: "unstored" }]]),
  "act-waits-for-the-log": exact("bank", { stores: true }, [[0, { kind: "begin" }], [1, { kind: "stored", count: 2 }], [10, { kind: "heard", id: 2 }], [100, says("I pay 4 dollars")], [150, { kind: "stored", count: 5 }], ...paying.slice(3), [310, { kind: "stored", count: 8 }], [320, { kind: "heard", id: 5 }], [330, { kind: "stored", count: 10 }], [400, { kind: "press", yes: true }], [405, { kind: "gone", atOnce: true }], [410, { kind: "stored", count: 99 }], [900, { kind: "threw", run: 6, reason: "no connection" }]]),
  "object-in-a-done-line": scripted("support", { ...closing, work: { ...closing.work, close: [{ delay: 300, answer: { value: { done: true } } }] } }),
  "resumed-while-a-transfer-runs": goesOn(transferring([[3000, { kind: "press", yes: true }]]), scripted("support", { user: [[9000, says("Hello?")]], work: { transfer: [{ delay: 3000, answer: { no: "nobody answered" } }] } })),
  "resumed-while-a-transfer-runs-after-they-left": goesOn(transferring([[3000, says("Yes")], [4500, { kind: "gone", atOnce: false }]]), scripted("support", { user: [[9000, { kind: "gone", atOnce: false }]] })),
  "resumed-with-an-act-after-they-left": goesOn(
    scripted("clinic", { user: [[1000, says("It smells like gas")], [2000, { kind: "gone", atOnce: false }]], watches: [{ delay: 100, text: '{"gas": true}' }], work: { alarm: [hangs] } }, {}, { until: 2500 }),
    scripted("clinic", { user: [[9000, { kind: "gone", atOnce: false }]], work: { alarm: [{ delay: 900 }] } })),
  "language-where-there-is-none": scripted("bank", { user: [[1000, says("Hi")], [6000, says("Hallo")]], replies: [["Hi. ", { language: "en" }], ["Hallo. ", { language: "de", facts: [] }]] }),
  "same-choice-in-another-language": scripted("hotel", {
    user: [[1000, says("I'd like a room for two on 14 January")], [8000, says("Just the room")]],
    replies: [["Sure. ", { want: "reserve", language: "English", facts: [{ fact: "day", value: "2027-01-14", quote: "14 January" }, { fact: "guests", value: 2, quote: "two" }] }], ["Fine. ", { facts: [{ fact: "room", value: "room", quote: "the room" }] }]],
    work: { rooms: [{ delay: 100, answer: { choices: [{ value: 1, text: { de: "Zimmer", "en-GB": "room", ja: "部屋" } }, { value: 2, text: { de: "Zimmer mit Bad", "en-GB": "room with a bath", ja: "バス付きの部屋" } }], text: "two rooms" } }] },
  }),
  // They go on talking, so nobody needs these answers anymore. They come anyway.
  "answers-that-nobody-needs": scripted("support", {
    ...closing, user: [...closing.user, [4050, { kind: "speaking" }], [6000, says("Yes please")], [6050, { kind: "speaking" }], [8000, says("I said yes")]], replies: [...closing.replies!.slice(0, 1), ["Too late. ", { want: ["plan"] }]],
    reads: [{ delay: 100, text: null }, { delay: 100, text: "yes" }], watches: [{ delay: 100, text: "{}" }, { delay: 100, text: '{"angry": true}' }],
  }, {}, { stubborn: true }),
  "checks-that-nobody-needs": scripted("clinic", {
    user: [[1000, { kind: "maybe", text: "It smells like" }], [1050, { kind: "speaking" }], [2000, { kind: "maybe", text: "It smells like soup" }], [2050, { kind: "speaking" }], [4000, says("It smells like soup")]],
    watches: [{ delay: 100, text: '{"gas": true, "language": "es"}' }, failed, { delay: 100, text: "{}" }], replies: [["Hm. "]],
  }, {}, { stubborn: true }),
  "finish-twice": exact("small", {}, [[0, { kind: "begin" }], [100, { kind: "speaking" }], [200, { kind: "finish", text: "First." }], [300, { kind: "finish", text: "Second." }], [400, says("ok")], [500, { kind: "finish", text: "Third." }], [600, { kind: "gone", atOnce: false }], [700, { kind: "gone", atOnce: true }], [800, says("still here")], [900, { kind: "press", yes: true }]]),
  "begin-twice": exact("small", {}, [[0, { kind: "begin" }], [10, { kind: "begin" }], [100, says("Hello")]]),
  "said-before-begin": exact("bank", {}, [[0, says("Hello")], [10, { kind: "begin" }]]),
  "tell-what-cannot-be": exact("bank", {}, [[0, { kind: "begin" }], ...([["pin", { value: 1 }], ["shops", { value: 5 }], ["shops", { value: [] }], ["shops", { value: null }], ["shops", {}], ["today", { value: "x" }]] as const).map(([fact, to], i): Timed => [100 + i, { kind: "tell", fact, to: to as Answer }])]),
};
