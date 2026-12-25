import { type Answer, began, Call, type LineOptions, type Line, type Play, signs, Stage, token, url, type Verb } from "./twilio.ts";
import type { Frozen, Item, Setup, Step } from "./world.ts";

/* Calls that were written by hand, each for one thing that can happen. */

export interface Case {
  /** What happens, in a few words. */
  readonly name: string;
  readonly agent: string;
  readonly phone?: Readonly<Record<string, unknown>>;
  readonly app?: Setup["app"];
  readonly play?: Play;
  readonly line?: LineOptions;
  readonly run: (line: On) => Promise<unknown>;
  /** The reasons with which calls ended, so that a case can't stop doing what its name says. */
  readonly ends?: readonly string[];
  /** Something that has to be in what the caller heard. */
  readonly heard?: RegExp;
}

/** A call on its way, with short names for what the cases need. */
export class On {
  readonly stage: Stage;
  readonly call: Call;
  readonly #read: (xml: string) => readonly Verb[];

  constructor(stage: Stage, read: (xml: string) => readonly Verb[], line: LineOptions = {}) {
    this.stage = stage;
    this.#read = read;
    this.call = new Call(stage, read, line);
  }

  pass = (ms: number): Promise<void> => this.stage.pass(ms);

  /** The WebSocket of the call at the last time that `ring` or `says` was over. */
  #socket = 0;

  async ring(wait = 3000): Promise<void> {
    void this.call.ring();
    await this.pass(wait);
    this.#socket = this.call.session?.socket ?? this.#socket;
  }

  async says(text: string, wait = 8000, quietly = false): Promise<void> {
    void this.call.says(text, { quietly });
    await this.pass(wait);
  }

  async presses(keys: string, wait = 8000, pause?: number): Promise<void> {
    void this.call.presses(keys, pause);
    await this.pass(wait);
  }

  async hangsUp(how?: Parameters<Call["hangsUp"]>[0], wait = 1000): Promise<void> {
    void this.call.hangsUp(how);
    await this.pass(wait);
  }

  async drops(wait = 3000, error = false): Promise<void> {
    this.call.drops(error);
    await this.pass(wait);
  }

  async frame(frame: unknown, wait = 1000): Promise<void> {
    this.call.session?.tell(frame);
    await this.pass(wait);
  }

  /** A message that was on its way when the relay ended. */
  async late(frame: unknown, wait = 1000): Promise<void> {
    this.stage.input({ kind: "frame", socket: this.#socket, data: JSON.stringify(frame) });
    await this.pass(wait);
  }

  async raw(data: string, wait = 1000): Promise<void> {
    this.call.session?.raw(data);
    await this.pass(wait);
  }

  /** The application sets a fact. */
  async tell(fact: string, value: unknown, wait = 100, id = this.call.sid): Promise<void> {
    this.stage.tell(id, fact, value);
    await this.pass(wait);
  }

  /** Another call to the same number. */
  other(line: LineOptions = {}): Call {
    return new Call(this.stage, this.#read, line);
  }

  /** Sends a request with the right signature, and returns the response if there's one by then. */
  async post(name: string, fields: Parameters<Stage["post"]>[2], wait = 1000): Promise<string> {
    let body = "";
    void this.stage.post(this.stage.server, `${url}/${name}`, fields).then((response) => body = response["body"]);
    await this.pass(wait);
    return body;
  }

  /** Sends any request. */
  async request(request: Parameters<Stage["request"]>[1], wait = 1000): Promise<void> {
    void this.stage.request(this.stage.server, request);
    await this.pass(wait);
  }

  /** Opens a WebSocket that isn't part of a call, and sends these messages over it. */
  async socket(headers: unknown, frames: readonly unknown[], wait = 1000): Promise<number> {
    const socket = this.stage.connect(this.stage.server, headers, () => {}, () => this.stage.input({ kind: "closed", socket }));
    for (const frame of frames) this.stage.input({ kind: "frame", socket, data: typeof frame === "string" ? frame : JSON.stringify(frame) });
    await this.pass(wait);
    return socket;
  }

  get secret(): string {
    return this.call.responses.map(({ body }) => /name="secret" value="(.*?)"/.exec(body)?.[1]).findLast((x) => x !== undefined) ?? "";
  }
}

export async function play(frozen: Frozen, agents: Record<string, any>, one: Case): Promise<{ readonly setup: Setup; readonly stage: Stage; readonly call: Call }> {
  const { readTwiml } = await frozen.load("examples/22-phone-line/twilio/twiml.ts");
  const setup: Setup = JSON.parse(JSON.stringify({
    agent: one.agent,
    phone: { url, authToken: token, voicemail: { greeting: "Please leave a message." }, ...one.phone },
    app: { onEnd: true, ...one.app },
  }));
  const stage = new Stage(frozen, setup, agents[one.agent], one.play ?? {});
  stage.start();
  const on = new On(stage, readTwiml, one.line);
  await one.run(on);
  await stage.pass(0);
  const ends = stage.ends.map(({ reason }) => reason);
  if (one.ends !== undefined && `${ends}` !== `${one.ends}`) throw new Error(`${one.name}: the calls ended with "${ends}" instead of "${one.ends}"\n${on.call.transcript}`);
  if (one.heard !== undefined && !one.heard.test(on.call.transcript)) throw new Error(`${one.name}: this doesn't match ${one.heard}:\n${on.call.transcript}`);
  return { setup, stage, call: on.call };
}

/* What the model does. */

const drip: Line = {
  say: "Oh dear.",
  note: { want: "visit", facts: [{ fact: "problem", value: "a dripping tap" }, { fact: "address", value: "4 Mill Road", quote: "4 mill road" }] },
};
const slots: Line = { say: "Tuesday at 8 AM, Tuesday at 1 PM or Thursday at 10 AM?" };
const thursday: Line = { note: { facts: [{ fact: "time", value: "Thursday at 10 AM", quote: "thursday" }] } };
export const bye: Line = { say: "Goodbye.", note: { bye: "bye" } };
export const wants = (...want: string[]): Line => ({ note: { want } });
const question = "A plumber comes to 4 Mill Road on Thursday at 10 AM, for a dripping tap. Shall I book it? Say yes, or press one.";
const amount: Line = { note: { want: "pay", facts: [{ fact: "amount", value: "50", quote: "fifty" }] } };

/* What the tools return. */

export const list = (...texts: string[]): Answer => ({ value: { choices: texts.map((text) => ({ value: text, text })) } });
const office = {
  times: list("Tuesday at 8 AM", "Tuesday at 1 PM", "Thursday at 10 AM"),
  connect: { value: { transfer: { to: "+13125550123", ring: 25, announce: "Somebody needs help now: a burst pipe.", accept: true } } },
};
export const moves = (to: string, more: object = {}): Answer => ({ value: { transfer: { to, ...more } } });
const person = "+13125550123";
const own = "+13125550199";
const down: Answer = { error: "the store is down" };

/** A call to the plumber, up to a question that the caller has heard this much of. */
const booking = async (line: On, heard = question.length + 10): Promise<void> => {
  await line.ring(6000);
  await line.says("My tap drips, at 4 Mill Road");
  await line.says("Thursday is fine", 16 * 60 + 60 * heard);
};
const plumber = (name: string, run: Case["run"], more: Partial<Case> = {}, script: readonly Line[] = []): Case =>
  ({ name, agent: "plumber", run, ...more, play: { tools: office, ...more.play, script: [drip, slots, thursday, ...script] } });

const asking = (name: string, run: Case["run"], script: readonly Line[] = [], more: Partial<Case> = {}): Case =>
  ({ name, agent: "asking", run, ...more, play: { read: "yes", ...more.play, script: [amount, ...script] } });

/** A caller who wants to be connected with a person. */
const connecting = (name: string, line: LineOptions, wait: number, more: Partial<Case> = {}, transfer: object = {}): Case => ({
  name, agent: "connecting", line,
  run: async (on) => {
    await on.ring();
    await on.says("A person, please", wait);
  },
  ...more,
  play: { script: [wants("connect"), { say: "Nobody is there." }], tools: { connect: moves(person, transfer) }, ...more.play },
});

const greeter = (name: string, run: Case["run"], more: Partial<Case> = {}): Case => ({ name, agent: "greeter", run, ...more });

/** The webhook that a response names for what comes next. */
const nextIn = (body: string): string => /action="[^"]*\/(next[^"]*)"/.exec(body)![1]!;

const hangup = async (line: On): Promise<void> => {
  await line.ring();
  await line.hangsUp();
};

export const cases: readonly Case[] = [
  /* Complete calls. */
  plumber("a visit is booked, and both say goodbye", async (line) => {
    await booking(line);
    await line.says("Yes, please");
    await line.says("No, bye");
  }, { ends: ["done"], line: { full: true } }, [{ say: "One moment." }, { say: "Anything else?" }, bye]),
  greeter("the caller hangs up during the first words", async (line) => {
    await line.ring(200);
    await line.hangsUp();
  }, { ends: ["gone"] }),
  greeter("the caller hangs up, and only the relay reports it", async (line) => {
    await line.ring();
    await line.hangsUp({ reports: ["action"] });
  }, { ends: ["gone"] }),
  greeter("the caller hangs up, and only the status reports it", async (line) => {
    await line.ring();
    await line.hangsUp({ reports: ["status"] });
  }, { ends: ["gone"] }),
  greeter("the caller hangs up before the relay has connected", async (line) => {
    await line.ring(100);
    await line.hangsUp();
    await line.pass(20_000);
  }, { line: { pause: 1000 } }),
  greeter("the status is about a call that is still going", async (line) => {
    await line.ring();
    for (const CallStatus of ["queued", "initiated", "ringing", "in-progress"]) await line.post("status", { CallSid: line.call.sid, CallStatus });
    await line.hangsUp();
  }, { ends: ["gone"] }),
  ...["busy", "failed", "no-answer", "canceled"].map((CallStatus) => greeter(`the call ends with the status ${CallStatus}`, async (line) => {
    await line.ring();
    await line.post("status", { CallSid: line.call.sid, CallStatus });
  }, { ends: ["gone"] })),
  greeter("the status has no fields", async (line) => {
    await line.ring();
    await line.post("status", {});
    await line.post("status", { CallSid: "CAunknown", CallStatus: "completed" });
  }, { ends: [] }),
  greeter("the caller hangs up while the agent thinks, and what they said still counts", async (line) => {
    await line.ring();
    await line.says("Bye", 500);
    await line.hangsUp();
    await line.pass(40_000);
  }, { play: { script: [{ say: "Goodbye.", note: { bye: "bye" }, after: 3000 }] }, ends: ["gone"] }),
  greeter("the caller hangs up in the middle of a sentence", async (line) => {
    await line.ring();
    void line.call.says("I would like to know when you open");
    await line.pass(1500);
    await line.hangsUp();
    await line.pass(40_000);
  }, { play: { script: [{ say: "At nine." }] }, ends: ["gone"] }),
  greeter("the caller hangs up while they type a number", async (line) => {
    await line.ring();
    await line.presses("47", 600);
    await line.hangsUp();
    await line.pass(40_000);
  }, { play: { script: [{ say: "Thanks." }] }, ends: ["gone"] }),
  greeter("after the call has ended, nothing more happens", async (line) => {
    await line.ring();
    await line.hangsUp();
    await line.post("next", { CallSid: line.call.sid, CallStatus: "completed" });
    await line.post("status", { CallSid: line.call.sid, CallStatus: "completed" });
    await line.post("voice", { CallSid: line.call.sid, CallStatus: "ringing" });
    await line.post("screen?call=" + line.call.sid, { CallSid: "CAchild" });
    await line.tell("customer", "Ada");
  }, { ends: ["gone"] }),
  {
    name: "an act that is running when the caller hangs up is finished and reported", agent: "locker",
    play: { script: [wants("lock")], tools: { lock: { value: {}, after: 3000 } } }, ends: ["gone"],
    run: async (line) => {
      await line.ring();
      await line.says("Lock it", 1000);
      await line.hangsUp();
      await line.post("next?step=x", { CallSid: line.call.sid, CallStatus: "in-progress" }, 0); // It was on its way for longer.
      await line.pass(5000);
    },
  },
  {
    name: "an act never ends, so the call is given up three hours after its time limit", agent: "locker", phone: { minutes: 1 },
    play: { script: [wants("lock")], tools: { lock: { never: true } } }, ends: ["gone"],
    run: async (line) => {
      await line.ring();
      await line.says("Lock it", 1000);
      await line.hangsUp();
      await line.pass(4 * 60 * 60_000);
    },
  },

  /* Before a call. */
  ...([true, "busy"] as const).map((reject) => greeter(`the application rejects the call with ${JSON.stringify(reject)}`, (line) => line.ring(),
    { app: { start: true }, play: { start: { value: { reject } } }, ends: [] })),
  greeter("the application takes its time to answer, but not too long", hangup, { app: { start: true }, play: { start: { value: {}, after: 7000 } }, ends: ["gone"],
    run: async (line) => {
      await line.ring(9000);
      await line.hangsUp();
    } }),
  greeter("the application takes too long, so the caller can leave a message", (line) => line.ring(30_000), { app: { start: true }, play: { start: { value: {}, after: 9000 } }, heard: /leave a message/ }),
  greeter("the application fails, and there is no voicemail", (line) => line.ring(30_000),
    { app: { start: true }, phone: { voicemail: undefined }, play: { start: { error: "the customers are gone" } }, heard: /something is wrong on our side/ }),
  greeter("an own apology in an own voice", (line) => line.ring(30_000), {
    app: { start: true }, phone: { voicemail: undefined, apology: "Sorry & goodbye.", say: { voice: "Polly.Joanna-Neural", language: "en-GB" } },
    play: { start: { error: "no" } }, heard: /Sorry & goodbye/,
  }),
  greeter("the application sets an opening and a day", hangup, {
    app: { start: true }, play: { start: { value: { opening: "Good evening.", today: "2026-12-24T18:00" } } }, ends: ["gone"], heard: /Good evening/ }),
  greeter("the application sets a day that doesn't exist", (line) => line.ring(20_000), { app: { start: true }, play: { start: { value: { today: "yesterday" } } }, ends: [], heard: /leave a message/ }),
  { name: "the application sets what the agent doesn't offer", agent: "locker", app: { start: true }, play: { start: { value: { without: ["lock", "nothing"], timeZone: "America/New_York" } } }, run: hangup, ends: ["gone"] },
  { name: "the agent knows the caller from the start", agent: "knowing", app: { start: true }, play: { start: { value: { given: { customer: "Ada" } } } }, run: hangup, ends: ["gone"] },
  { name: "the application misspells a fact", agent: "knowing", app: { start: true }, play: { start: { value: { given: { costumer: "Ada" } } } }, run: hangup, ends: ["gone"] },
  {
    name: "the conversation can't begin with what the application returned", agent: "choosing", app: { start: true }, ends: ["failed"], heard: /leave a message/,
    play: { start: { value: { given: { doctors: { choices: [{ value: 1, text: "Dr. Li" }, { value: 2, text: "Dr. Li" }] } } } } }, run: (line) => line.ring(30_000),
  },
  {
    name: "a fact is told before the relay connects", agent: "knowing", line: { pause: 1000 }, ends: ["gone"],
    run: async (line) => {
      await line.ring(100);
      await line.tell("customer", "Ada", 0);
      await line.tell("costumer", "Eve", 3000);
      await line.hangsUp();
    },
  },
  {
    name: "facts are told during the call, also for a call that doesn't exist", agent: "knowing", play: { script: [{ say: "Hello Ada." }] }, ends: ["gone"],
    run: async (line) => {
      await line.ring();
      for (const [fact, value] of [["customer", "Ada"], ["customer", undefined], ["customer", { name: "Ada", number: 7 }], ["costumer", "Ada"]] as const) {
        await line.tell(fact, value);
      }
      await line.tell("customer", "Ada", 100, "CAunknown");
      await line.says("Hi");
      await line.hangsUp();
    },
  },
  greeter("without onError, errors go to the console", async (line) => {
    await line.ring();
    await line.frame({ type: "error", description: "Invalid message" });
    await line.hangsUp();
  }, { app: { onError: false }, ends: ["gone"] }),
  greeter("the application fails when it hears about the end", hangup, { play: { onEnd: { error: "the archive is full" } }, ends: ["gone"] }),
  greeter("nobody wants to know about the end", hangup, { app: { onEnd: false }, ends: [] }),
  greeter("the store is the memory of the server", async (line) => {
    await line.ring();
    await line.says("Hi");
    await line.drops();
    await line.hangsUp();
  }, { app: { store: false }, play: { script: [{ say: "Hi there." }] }, ends: ["gone"] }),

  /* The agent can't be set up like this. */
  { name: "nobody is named for an agent that hands over", agent: "human", run: (line) => line.pass(0) },
  { name: "a language has no voice", agent: "bilingual", run: (line) => line.pass(0) },
  { name: "no language of the agent has a voice", agent: "bilingual", phone: { languages: [{ code: "de-DE" }, { code: "fr-FR" }] }, run: (line) => line.pass(0) },

  greeter("the phone that has forwarded the call is empty", async (line) => {
    await line.post("voice", { CallSid: line.call.sid, CallStatus: "ringing", From: "+13125550100", To: own, ForwardedFrom: "" });
  }, { app: { start: true } }),

  /* Requests that aren't what they should be. */
  greeter("requests with a wrong method, a wrong path or a wrong signature", async (line) => {
    const body = "CallSid=CA1&CallStatus=ringing";
    const signed = signs(`${url}/voice`, body);
    for (const [method, address, headers, content] of [
      ["GET", `${url}/voice`, {}, undefined], ["PUT", `${url}/voice`, signed, body], ["HEAD", `${url}/status`, {}, undefined], ["DELETE", `${url}/next`, {}, undefined],
      ["POST", `${url}/toString`, signed, body], ["POST", url, signed, body], ["POST", `${url}/`, signed, body], ["POST", `${url}/voice/`, signed, body], ["GET", "https://example.com/", {}, undefined],
      ["POST", `${url}/Voice`, signed, body], ["POST", `${url}/hasOwnProperty`, signed, body], ["POST", `${url}/relay`, signed, body], ["POST", `${url}/%76oice`, signed, body],
      ["POST", `${url}/voice`, {}, body], ["POST", `${url}/voice`, { "x-twilio-signature": "" }, body], ["POST", `${url}/voice`, { "x-twilio-signature": "AAAA" }, body],
      ["POST", `${url}/voice`, { "x-twilio-signature": signed["x-twilio-signature"]!.toLowerCase() }, body], ["POST", `${url}/voice`, signed, `${body}&From=me`],
      ["POST", `${url}/voice?x=1`, signed, body], ["POST", `${url}/voice`, signed, "x".repeat(100_001)], ["POST", `${url}/done`, signed, undefined],
      ["POST", `${url}/voice`, signs(`${url}/voice`, body, "another token"), body],
    ] as const) await line.request({ method, url: address, headers, ...(content !== undefined && { body: content }) }, 10);
  }),
  greeter("requests that are signed for exactly this address and these fields", async (line) => {
    for (const [name, body] of [
      ["done", ""], ["done", "a=1"], ["done?a=b c&d=%20", "z=1&a=2&a=1&B=3&é=ü&_=4"], ["done?x", "a"], ["done?", "=&&a==&b"], ["done#rc=3", "a=%E2%82%AC&b=%ff&c=%&d=+%2B"],
      ["done?q='\"<>", "%61=1&a%3Db=2"], ["done", "\u{1F600}=\u{1F600}&\uFF01=1&\u{10000}=2"], ["done", `a=${"x".repeat(99_998)}`], ["done?a=1#b?c#d", "a=1"],
    ] as const) {
      const address = `${url}/${name}`;
      await line.request({ method: "POST", url: address, headers: signs(`${url}/${name.includes("?") ? `done${new URL(address).search}` : "done"}`, body), body }, 10);
    }
  }),
  greeter("a body that isn't text", async (line) => {
    for (const bytes of [[0xef, 0xbb, 0xbf, 0x61, 0x3d, 0x31], [0x61, 0x3d, 0xff, 0xfe], [0x61, 0x3d, 0xe2, 0x82], [0x00, 0x3d, 0x00]]) {
      const body = new TextDecoder().decode(new Uint8Array(bytes));
      await line.request({ method: "POST", url: `${url}/done`, headers: signs(`${url}/done`, body), bytes: Buffer.from(bytes).toString("base64") }, 10);
    }
  }),
  greeter("the token is being replaced, so there are two", async (line) => {
    for (const by of ["a-new-token", token, "an-old-token"]) {
      void line.stage.post(1, `${url}/voice`, { CallSid: `CA${by}`, CallStatus: "ringing", From: "+13125550100", To: own }, { by });
      await line.pass(10);
    }
    await line.ring();
    await line.hangsUp();
  }, { phone: { authToken: ["a-new-token", "", token] }, ends: ["gone"] }),
  greeter("without a token, nobody can sign", async (line) => {
    await line.request({ method: "POST", url: `${url}/voice`, headers: signs(`${url}/voice`, "CallSid=CA1", "empty"), body: "CallSid=CA1" }, 10);
    await line.socket({ "x-twilio-signature": "AAAA" }, [{ type: "setup", callSid: "CA1" }]);
  }, { phone: { authToken: "" } }),
  greeter("the server is behind a proxy, so it sees another address than Twilio", async (line) => {
    const fields = { CallSid: "CA1", CallStatus: "ringing", From: "+13125550100", To: own };
    const body = `${new URLSearchParams(fields)}`;
    for (const address of ["http://10.0.0.7:8080/phone/voice", "http://localhost/voice", "http://localhost/a/b/c/voice"]) {
      await line.request({ method: "POST", url: address, headers: signs(`${url}/voice`, body), body }, 10);
    }
    await line.request({ method: "POST", url: "http://localhost/voice?a=1", headers: signs(`${url}/voice?a=1`, body), body }, 10);
    await line.request({ method: "POST", url: "http://10.0.0.7:8080/phone/voice", headers: signs("http://10.0.0.7:8080/phone/voice", body), body }, 10);
  }),
  greeter("the address ends with slashes and is not encrypted", async (line) => {
    void line.stage.request(1, { method: "POST", url: "http://localhost:8080/voice", headers: signs("http://localhost:8080/voice", "CallSid=CA1&From=anonymous"), body: "CallSid=CA1&From=anonymous" });
    await line.pass(1000);
  }, { phone: { url: "http://localhost:8080//" } }),
  greeter("every request arrives twice at the same time", async (line) => {
    await line.ring();
    await line.says("Bye");
    await line.pass(5000);
  }, { line: { repeats: 0 }, play: { script: [bye] }, ends: ["done"] }),
  greeter("every request arrives again after five seconds", async (line) => {
    await line.ring();
    await line.drops();
    await line.says("Bye");
    await line.pass(10_000);
  }, { line: { repeats: 5000 }, play: { script: [bye] }, ends: ["done"] }),
  greeter("a request is repeated while the first one is still being answered, and after both have failed", async (line) => {
    const fields = { CallSid: "CA1", CallStatus: "ringing", From: "+13125550100", To: own };
    await line.post("voice", fields, 4000);
    await line.post("voice", fields, 30_000);
    await line.post("voice", fields, 1000);
  }, { play: { store: { create: (_, count) => (count < 3 ? { ...down, after: 6000 } : undefined) } } }),
  greeter("a request is repeated more than an hour later", async (line) => {
    await line.ring();
    await line.hangsUp();
    await line.pass(59 * 60_000);
    await line.post("voice", { CallSid: line.call.sid, CallStatus: "ringing" });
    await line.pass(2 * 60_000);
    // Only a new call makes room, so the one before is still known.
    await line.post("voice", { CallSid: line.call.sid, CallStatus: "ringing" });
    await line.post("voice", { CallSid: "CAnew", CallStatus: "ringing" });
    await line.post("voice", { CallSid: line.call.sid, CallStatus: "ringing" });
    await line.post("status", { CallSid: line.call.sid, CallStatus: "completed" });
  }, { ends: ["gone"] }),
  greeter("requests about an ended call, before and after an hour", async (line) => {
    await line.ring();
    await line.hangsUp();
    const again = () => line.post("status", { CallSid: line.call.sid, CallStatus: "completed" }, 0);
    const another = (id: string) => line.post("voice", { CallSid: id, CallStatus: "ringing" }, 0);
    await line.pass(10 * 60_000 - 1000);
    await another("CA10");
    await again();
    await line.pass(50 * 60_000);
    await another("CA60");
    await again();
    await line.pass(1);
    await another("CA61");
    await again();
  }, { ends: ["gone", "limit"] }),
  greeter("a request has no id", async (line) => {
    // The answers to requests without an id are remembered like all others, so the second one gets the first answer.
    await line.post("voice", { From: "+13125550100", CallStatus: "ringing" });
    await line.post("next?step=", { CallStatus: "completed" });
    await line.post("next?step=", { CallStatus: "in-progress" });
    await line.post("voice", { From: "+13125550100", CallStatus: "ringing" });
    await line.post("voice", { CallSid: "", CallStatus: "ringing" });
    await line.post("next", {});
    await line.post("screen", {});
    await line.post("recording", {});
  }),

  /* WebSockets. */
  greeter("a WebSocket that isn't signed, with everything else right", async (line) => {
    await line.ring(500);
    const setup = { type: "setup", callSid: line.call.sid, customParameters: { secret: line.secret } };
    for (const headers of [{}, { "x-twilio-signature": "AAAA" }, [["X-Twilio-Signature", "AAAA"]], { "x-twilio-signature": ["AAAA", "BBBB"] }]) await line.socket(headers, [setup]);
    await line.hangsUp();
  }, { line: { pause: 20_000 }, ends: ["gone"] }),
  greeter("a WebSocket with a wrong secret or for a wrong call", async (line) => {
    await line.ring();
    const headers = signs(url.replace("https", "wss") + "/relay");
    const { sid } = line.call;
    for (const [callSid, customParameters] of [
      [sid, { secret: line.secret }], [sid, { secret: "" }], [sid, {}], [sid, undefined], [sid, { secret: 7 }], ["CAunknown", { secret: line.secret }], [undefined, { secret: line.secret }],
    ] as const) await line.socket(headers, [{ type: "setup", callSid, customParameters }]);
    await line.hangsUp();
  }, { ends: ["gone"] }),
  greeter("a WebSocket with a wrong secret comes before the right one", async (line) => {
    await line.ring(100);
    for (const secret of [undefined, "", 7, null, "0", line.secret.slice(0, -1), `${line.secret}0`, line.secret.replace("4", "5")]) {
      await line.socket(signs(url.replace("https", "wss") + "/relay"), [{ type: "setup", callSid: line.call.sid, customParameters: { secret } }], 100);
    }
    await line.pass(5000);
    await line.hangsUp();
  }, { line: { pause: 3000 }, ends: ["gone"] }),
  greeter("a wrong secret doesn't use up the right one", async (line) => {
    await line.ring(100);
    await line.socket(signs(url.replace("https", "wss") + "/relay"), [{ type: "setup", callSid: line.call.sid, customParameters: { secret: "00000000-0000-4000-8000-000000000009" } }]);
    await line.pass(2000);
    await line.hangsUp();
  }, { line: { pause: 1500 }, ends: ["gone"] }),
  greeter("a WebSocket says nothing, or the wrong things first", async (line) => {
    const headers = [["X-Twilio-Signature", signs(url.replace("https", "wss") + "/relay")["x-twilio-signature"]]];
    await line.socket(headers, [], 11_000);
    await line.socket(headers, ["not JSON", { type: "prompt", voicePrompt: "Hi", last: true }, "null", "[]", "7", { type: "dtmf", digit: "1" }], 11_000);
    const socket = await line.socket(headers, [], 2000);
    line.stage.input({ kind: "closed", socket });
    await line.pass(20_000);
    const another = await line.socket(headers, [], 0);
    line.stage.input({ kind: "closed", socket: another, error: true });
    await line.pass(20_000);
  }),
  greeter("a WebSocket sends its first message twice", async (line) => {
    await line.ring();
    await line.frame({ type: "setup", callSid: line.call.sid, customParameters: { secret: line.secret } });
    await line.says("Hi");
    await line.hangsUp();
  }, { play: { script: [{ say: "Hi there." }] }, ends: ["gone"] }),
  greeter("the signature of a WebSocket takes longer than its messages", async (line) => {
    await line.ring(5000);
    await line.hangsUp();
  }, { play: { signing: 700 }, ends: ["gone"] }),
  greeter("the connection breaks while the signature of the WebSocket is still being checked", async (line) => {
    await line.ring(1000);
    await line.drops(5000);
    await line.hangsUp();
  }, { play: { signing: 700 }, ends: ["gone"] }),
  greeter("the relay can't be reached, so it's tried once more", async (line) => {
    line.stage.connect = () => 0;
    await line.ring(500);
    let body = line.call.responses[0]!.body;
    for (let i = 0; i < 2; i++) body = await line.post(nextIn(body), { CallSid: line.call.sid, CallStatus: "in-progress", SessionStatus: "failed" });
  }, { ends: ["failed"] }),

  greeter("the time is up while the relay can't be reached", async (line) => {
    await line.ring(5000);
    line.stage.connect = () => 0;
    await line.drops(2000);
    const fields = { CallSid: line.call.sid, CallStatus: "in-progress", SessionStatus: "failed" };
    let body = line.call.responses.at(-1)!.body;
    for (let i = 0; i < 2; i++) body = await line.post(nextIn(body), fields);
  }, { phone: { minutes: 0.1 }, ends: ["failed"] }),

  /* The messages of the relay. */
  greeter("messages that Twilio doesn't send", async (line) => {
    await line.ring();
    for (const data of [
      "", "{", "null", "7", "[]", "\"setup\"", "{}", '{"type":7}', '{"type":"unknown"}', '{"type":"Prompt","voicePrompt":"Hi"}', '{"type":"toString"}',
      '{"type":"info"}', '{"type":"info","name":"tokensPlayed"}', '{"type":"info","name":"tokensPlayed","value":7}', '{"type":"info","name":"agentSpeaking","value":"on"}', '{"type":"info","name":"tokensPlayed","value":""}',
      '{"type":"error"}', '{"type":"error","description":{"a":1}}', '{"type":"dtmf"}', '{"type":"interrupt"}',
    ]) await line.raw(data, 100);
    await line.pass(10_000);
    await line.raw('{"type":"prompt"}', 5000);
    await line.raw(' {"last":"false","voicePrompt":"Hi","type":"prompt"} ', 5000);
    await line.raw('{"type":"prompt","voicePrompt":null,"last":null}', 5000);
    await line.raw('{"type":"prompt","voicePrompt":"a","voicePrompt":"b","last":false,"last":true}', 5000);
    await line.hangsUp();
  }, { play: { script: [{ say: "Yes?" }, { say: "Hi there." }, { say: "Pardon?" }] }, ends: ["gone"] }),
  greeter("messages that arrive after the relay has ended", async (line) => {
    await line.ring();
    await line.says("Bye", 3000);
    for (const frame of [{ type: "prompt", voicePrompt: "Hi", last: true }, { type: "dtmf", digit: "1" }, { type: "interrupt" }, { type: "error", description: "No" }]) await line.late(frame);
  }, { play: { script: [bye, { say: "Yes?" }] }, ends: ["done"] }),
  greeter("the caller interrupts the agent only after a few words", async (line) => {
    await line.ring(100);
    await line.frame({ type: "prompt", voicePrompt: "I would", last: false }, 100);
    line.call.session!.interrupt();
    await line.pass(12_000);
    await line.hangsUp();
  }, { play: { script: [{ say: "Yes?" }] }, ends: ["gone"] }),
  greeter("the caller interrupts right at the end of an utterance", async (line) => {
    await line.ring(100);
    await line.frame({ type: "interrupt", utteranceUntilInterrupt: "Hello." }, 12_000);
    await line.says("When do you open?", 1500);
    await line.frame({ type: "interrupt", utteranceUntilInterrupt: "At nine. Or" }, 12_000);
    await line.hangsUp();
  }, { line: { reports: "never" }, play: { script: [{ say: "Yes?" }, { say: ["At nine. ", "Or at ten."] }, { say: "Hm?" }] }, ends: ["gone"] }),
  greeter("the caller never gets to the end of a sentence", async (line) => {
    await line.ring();
    await line.frame({ type: "prompt", voicePrompt: "I", last: false }, 3000);
    await line.frame({ type: "prompt", voicePrompt: "I would like", last: false }, 12_000);
    await line.hangsUp();
  }, { play: { script: [{ say: "Yes?" }] }, ends: ["gone"] }),
  greeter("Twilio reports things that aren't about what was played", async (line) => {
    await line.ring(100);
    for (const name of ["agentSpeaking", "TokensPlayed", "", undefined]) await line.frame({ type: "info", name, value: "Hello." }, 0);
    await line.pass(200);
    await line.hangsUp();
  }, { ends: ["gone"] }),
  greeter("the caller hangs up right after a noise", async (line) => {
    await line.ring(150);
    line.call.session!.interrupt();
    await line.pass(500);
    await line.hangsUp();
  }, { ends: ["gone"] }),
  greeter("a noise interrupts the agent, and no words follow", async (line) => {
    await line.ring(150);
    line.call.session!.interrupt();
    await line.pass(10_000);
    await line.hangsUp();
  }, { play: { script: [{ say: "Hello again." }] }, ends: ["gone"] }),
  greeter("the caller hears that it takes a moment, and then interrupts the answer", async (line) => {
    await line.ring();
    await line.says("When do you open?", 8500);
    await line.says("Thanks", 8000);
    await line.hangsUp();
  }, { play: { script: [{ say: "On Monday at nine, and on all other days at ten. On Sunday we're closed.", after: 5000 }, { say: "Anything else?" }] }, ends: ["gone"] }),
  greeter("the caller says uh-huh while the agent talks, and it doesn't stop", async (line) => {
    await line.ring();
    await line.says("When do you open?", 1500 + 1000);
    await line.says("Uh huh", 8000, true);
    await line.hangsUp();
  }, { play: { script: [{ say: "On Monday at nine, and on all other days at ten. On Sunday we're closed." }, { say: "Anything else?" }] }, ends: ["gone"] }),
  greeter("keys are put together to a number", async (line) => {
    await line.ring();
    await line.presses("471", 2000);
    await line.presses("1", 4000);
    await line.presses("12#", 3000);
    await line.presses("#", 3000);
    await line.presses("*5", 5000);
    await line.presses("1", 5000);
    await line.hangsUp();
  }, { play: { script: Array(6).fill({ say: "Thanks." }) }, ends: ["gone"] }),
  greeter("the caller presses keys and talks at the same time", async (line) => {
    await line.ring();
    await line.presses("47", 500);
    await line.says("My number is 4711", 6000);
    await line.frame({ type: "prompt", voicePrompt: "It is", last: false }, 200);
    await line.presses("12", 8000);
    await line.hangsUp();
  }, { play: { script: Array(3).fill({ say: "Thanks." }) }, ends: ["gone"] }),
  greeter("Twilio reports nothing as played, so it counts as not heard", async (line) => {
    await line.ring(30_000);
    await line.hangsUp();
  }, { line: { reports: "never" }, play: { script: Array(5).fill({ say: "Hello, are you there?" }) }, ends: ["gone"] }),
  { name: "a notice can't be interrupted, but the opening can", agent: "notice", play: { script: [{ say: "Yes?" }] }, ends: ["gone"],
    run: async (line) => {
      await line.ring(800);
      await line.says("Hello?", 3000);
      await line.says("Hello?", 6000);
      await line.hangsUp();
    } },
  ...(["drops", "hangsUp"] as const).map((what): Case => ({
    name: `the connection is gone while the model is still talking: ${what}`, agent: "greeter", play: { script: [{ say: ["At nine. ", "On Sunday at ten. ", "Is that fine?"], between: 700 }, { say: "Yes?" }] }, ends: ["gone"],
    run: async (line) => {
      await line.ring(2000);
      line.stage.sleep(2000).then(() => line.call[what]());
      await line.says("When do you open?", 8000);
      await line.hangsUp();
    },
  })),
  greeter("the caller hangs up before the conversation begins, and another server is asked about the call", async (line) => {
    await line.ring(500);
    await line.hangsUp();
    line.stage.restart();
    await line.post("status", { CallSid: line.call.sid, CallStatus: "completed" });
    await line.tell("customer", "Ada");
  }, { line: { pause: 4000 }, ends: ["gone"] }),
  {
    name: "the model wants a refused transfer again, and the store is slow", agent: "patient", line: { callees: { [person]: { when: "busy" } } },
    play: { script: [wants("connect"), { say: "Nobody is there.", note: { want: ["connect"] } }, { say: "Hm.", after: 9000 }, { say: "Yes?" }], tools: { connect: moves(person) }, store: { append: slow(300) } }, ends: ["gone"],
    run: async (line) => {
      await line.ring(2000);
      await line.says("A person", 5000);
      await line.says("Hello?", 9000);
      await line.hangsUp();
    },
  },
  { name: "the model begins, and is slow", agent: "silent", play: { script: [{ say: ["Hello. ", "How can ", "I help?"], after: 2500, between: 900 }] }, ends: ["gone"],
    run: async (line) => {
      await line.ring(12_000);
      await line.hangsUp();
    } },
  ...(["words", "total", "bare", "late"] as const).map((reports) => greeter(`Twilio reports what it played as "${reports}"`, async (line) => {
    await line.ring();
    await line.says("When do you open?", 2500);
    await line.says("And on Sunday?", 10_000);
    await line.says("Bye", 5000);
  }, { line: { reports }, play: { script: [{ say: ["At nine, at nine, at nine. ", "On all days. ", "Is that fine?"] }, { say: "Never on Sunday." }, bye] }, ends: ["done"] })),
  greeter("an interruption is reported only once", async (line) => {
    await line.ring();
    await line.says("When do you open?", 2500);
    await line.says("What?", 8000);
    await line.hangsUp();
  }, { line: { twiceHeard: false }, play: { script: [{ say: "At nine, at nine, at nine. On all days." }, { say: "At nine." }] }, ends: ["gone"] }),

  /* Questions. */
  ...[10, 40, 60, 73, 85, question.length + 10].flatMap((heard) => [
    plumber(`the caller says yes after ${heard} characters of the question`, async (line) => {
      await booking(line, heard);
      await line.says("Yes", 12_000);
      await line.hangsUp();
    }, { ends: ["gone"] }, [{ say: "One moment." }, { say: "Anything else?" }]),
    plumber(`the caller presses 1 after ${heard} characters of the question`, async (line) => {
      await booking(line, heard);
      await line.presses("1", 12_000);
      await line.hangsUp();
    }, { ends: ["gone"] }, [{ say: "One moment." }, { say: "Anything else?" }]),
  ]),
  ...[2, 8, 12, 20, 40].flatMap((heard) => ([true, false] as const).map((key) => asking(`the caller ${key ? "presses 1" : "says yes"} after ${heard} characters of the question, and the agent keeps talking`, async (line) => {
    await line.ring();
    await line.says("Pay fifty", 540 + 60 * heard + 30);
    if (key) void line.call.presses("1", 200, { quietly: true });
    else await line.frame({ type: "prompt", voicePrompt: "Yes", last: true }, 0);
    await line.pass(9000);
    await line.hangsUp();
  }, [{ say: "Is it?" }, { say: "Hm?" }], { line: { reports: "words" }, ends: ["gone"] }))),
  asking("the key 2 is a no", async (line) => {
    await line.ring();
    await line.says("Pay fifty", 5000);
    await line.presses("2", 6000);
    await line.hangsUp();
  }, [{ say: "All right." }], { ends: ["gone"] }),
  asking("a number that begins with 1 isn't a yes", async (line) => {
    await line.ring();
    await line.says("Pay fifty", 5000);
    await line.presses("12#", 6000);
    await line.presses("3", 6000);
    await line.presses("1#", 6000);
    await line.hangsUp();
  }, [{ say: "Twelve?" }, { say: "Three?" }], { play: { read: "other" }, ends: ["gone"] }),
  asking("pressing 1 isn't a yes if the caller also says something", async (line) => {
    await line.ring();
    await line.says("Pay fifty", 5000);
    await line.frame({ type: "dtmf", digit: "1" }, 300);
    await line.says("No, wait", 6000);
    await line.hangsUp();
  }, [{ say: "All right." }], { play: { read: "no" }, ends: ["gone"] }),
  asking("the caller presses 1 before the question", async (line) => {
    await line.ring();
    void line.call.says("Pay fifty");
    await line.pass(600);
    await line.presses("1", 300);
    await line.presses("1", 8000);
    await line.presses("1", 6000);
    await line.hangsUp();
  }, [amount, amount], { ends: ["gone"] }),
  asking("a yes while the wait for a second key is still going", async (line) => {
    await line.ring();
    await line.says("Pay fifty", 5000);
    await line.presses("1", 900);
    await line.hangsUp();
    await line.pass(10_000);
  }, [], { ends: ["gone"] }),
  { name: "the model says something, and the question comes right after it", agent: "asking", play: { read: "yes", script: [{ say: ["All right. ", "One second."], ...amount }, bye] }, ends: ["gone"],
    run: async (line) => {
      await line.ring(2000);
      await line.says("Fifty dollars", 8000);
      await line.says("Yes", 3000);
      await line.hangsUp();
    } },
  { name: "only the key counts as a yes", agent: "button", play: { script: [wants("pay"), { say: "Please press one." }], read: "yes" }, ends: ["gone"],
    run: async (line) => {
      await line.ring();
      await line.says("Pay", 5000);
      await line.says("Yes", 8000);
      await line.presses("1", 5000);
      await line.hangsUp();
    } },
  { name: "danger is found, so a warning comes first and can't be interrupted", agent: "gas", app: { start: true, reader: true }, ends: ["gone"],
    play: { start: { value: { given: { caller: "+13125550100" } } }, script: [{ say: "Which address?" }, { say: "Is everybody outside?" }], watch: { value: { shows: { danger: true } }, after: 300 }, tools: { alert: { value: {} } } },
    run: async (line) => {
      await line.ring(5000);
      await line.says("It smells of gas here", 3000);
      await line.says("What?", 12_000);
      await line.hangsUp();
    } },

  /* Transfers. */
  connecting("someone takes the call at once", { callees: { [person]: { when: "answers" } } }, 20_000, { ends: ["transferred"] }),
  connecting("someone hears an announcement, and is then connected", { callees: { [person]: { when: "answers", talks: 60_000 } } }, 80_000, { ends: ["transferred"] }, { announce: "A call for you.", callerId: own, ring: 40 }),
  connecting("someone presses 1 to take the call", { callees: { [person]: { when: "answers", presses: ["1"] } } }, 30_000, { ends: ["transferred"] }, { accept: true }),
  connecting("someone presses 1 after an announcement and an own prompt", { callees: { [person]: { when: "answers", presses: ["1"] } } }, 30_000,
    { ends: ["transferred"], phone: { say: { voice: "Polly.Joanna-Neural" } } }, { announce: "A burst pipe & more.", accept: "Press \"1\" now." }),
  connecting("someone presses another key, after a question without words", { callees: { [person]: { when: "answers", presses: ["3"] } } }, 20_000, { heard: /Nobody is there/, ends: [] }, { accept: "" }),
  connecting("a voicemail answers and can't press a key", { callees: { [person]: { when: "answers" } } }, 40_000, { heard: /Nobody is there/, ends: [] }, { accept: true, announce: "A call." }),
  connecting("someone hangs up during the announcement", { callees: { [person]: { when: "hangs up" } } }, 20_000, { heard: /Nobody is there/, ends: [] }, { announce: "A call for you." }),
  ...(["busy", "no-answer", "failed", "canceled"] as const).map((when) =>
    connecting(`the transfer ends with ${when}, and the caller is back with the agent`, { callees: { [person]: { when } } }, 32_000, {
      heard: /Nobody is there/, ends: ["gone"],
      run: async (line) => {
        await line.ring();
        await line.says("A person, please", 32_000);
        await line.says("Never mind", 4000);
        await line.hangsUp();
      },
      play: { script: [wants("connect"), { say: "Nobody is there." }, { say: "All right." }], tools: { connect: moves(person) } },
    })),
  ...([[1200], [3000], [6000], [8000], [3000, "status first"], [8000, "status first"]] as const).map(([after, first]) => connecting(`the caller hangs up ${after} ms after asking for a person${first ? `, ${first}` : ""}`, { callees: { [person]: { when: "answers", presses: ["1"], talks: 20_000 } } }, 0, {
    run: async (line) => {
      await line.ring();
      await line.says("A person, please", after);
      await line.hangsUp(first && { reports: ["status", "action"] });
      await line.pass(30_000);
    },
  }, { accept: true, announce: "Hi." })),
  connecting("nobody takes the call, and then the connection breaks", { callees: { [person]: { when: "busy" } } }, 0, {
    run: async (line) => {
      await line.ring();
      await line.says("A person, please", 9000);
      await line.drops(5000);
      await line.hangsUp();
    }, ends: ["gone"],
  }),
  connecting("the caller hangs up after the two were connected", { callees: { [person]: { when: "answers", talks: 60_000 } } }, 0, {
    ends: ["transferred"],
    run: async (line) => {
      await line.ring();
      await line.says("A person, please", 20_000);
      await line.hangsUp();
    },
  }),
  connecting("the caller hangs up while they are being told about the transfer", {}, 0, {
    ends: ["gone"],
    run: async (line) => {
      await line.ring();
      await line.says("A person, please", 1700);
      await line.hangsUp();
      await line.pass(10_000);
    },
  }),
  connecting("the caller interrupts the words before the transfer", { callees: { [person]: { when: "answers" } } }, 0, {
    run: async (line) => {
      await line.ring();
      await line.says("A person, please", 1500);
      await line.says("Hurry up", 20_000);
      await line.pass(5000);
    },
    play: { script: [wants("connect"), { say: "One second." }, { say: "Done." }], tools: { connect: moves(person) } },
  }),
  connecting("the act that transfers takes long, and the caller talks meanwhile", { callees: { [person]: { when: "busy" } } }, 0, {
    run: async (line) => {
      await line.ring();
      await line.says("A person, please", 3500);
      await line.says("Hello?", 12_000);
      await line.presses("1", 5000);
      await line.hangsUp();
    },
    play: { script: [wants("connect"), { say: "Nobody is there." }, { say: "Yes?" }], tools: { connect: { ...moves(person), after: 6000 } } },
  }),
  connecting("the act that could transfer refuses", {}, 12_000, { heard: /closed now/, play: { script: [wants("connect"), { say: "They have closed now." }], tools: { connect: { value: { no: { reason: "it is closed", free: true } } } } } }),
  connecting("the act that could transfer fails", {}, 12_000, { heard: /not sure/, play: { script: [wants("connect"), { say: "I'm not sure whether that worked." }], tools: { connect: { error: "the calendar is gone" } } } }),
  connecting("the act that could transfer does something else", {}, 12_000, { heard: /all set/, play: { script: [wants("connect"), { say: "You're all set." }], tools: { connect: { value: { value: "a note" } } } } }),
  { name: "something that is only looked up can't transfer", agent: "looking", play: { script: [wants("hours"), { say: "From nine." }], tools: { hours: moves(person) } },
    run: async (line) => {
      await line.ring();
      await line.says("When do you open?", 8000);
    } },
  connecting("the transfer isn't a transfer", {}, 12_000, { play: { script: [wants("connect"), {}], tools: { connect: { value: { transfer: { to: 5 } } } } } }),
  {
    name: "an act without away can't transfer", agent: "locker", play: { script: [wants("lock"), { say: "Sorry." }], tools: { lock: moves(person) } }, ends: [],
    run: async (line) => {
      await line.ring();
      await line.says("Lock it", 12_000);
    },
  },
  ...([["busy", "answers"], ["no-answer", "busy"], ["answers", "answers"]] as const).map(([first, second]) => ({
    name: `two acts want to transfer at once: ${first}, then ${second}`, agent: "two",
    line: { callees: { [person]: { when: first }, "+13125550124": { when: second } } },
    play: { script: [wants("first", "second"), { say: "Nobody is there." }], tools: { first: moves(person), second: moves("+13125550124") } },
    run: async (line: On) => {
      await line.ring();
      await line.says("Call them", 60_000);
    },
  })),
  {
    name: "the caller hangs up during the first of two transfers", agent: "two", ends: ["gone"],
    play: { script: [wants("first", "second")], tools: { first: moves(person), second: moves("+13125550124") } },
    run: async (line) => {
      await line.ring();
      await line.says("Call them", 6000);
      await line.hangsUp();
      await line.pass(40_000);
    },
  },
  {
    name: "another act ends during a transfer that nobody takes", agent: "both", line: { callees: { [person]: { when: "no-answer" } } },
    play: { script: [wants("connect", "lock"), { say: "Nobody is there." }], tools: { connect: moves(person, { ring: 5 }), lock: { value: {}, after: 3000 } } },
    run: async (line) => {
      await line.ring();
      await line.says("Lock it and get me a person", 30_000);
      await line.hangsUp();
    },
  },
  {
    name: "another act is still running when the transfer has ended the call", agent: "both", line: { callees: { [person]: { when: "answers", talks: 1000 } } },
    play: { script: [wants("connect", "lock")], tools: { connect: moves(person), lock: { value: {}, after: 30_000 } } }, ends: ["transferred"],
    run: async (line) => {
      await line.ring();
      await line.says("Lock it and get me a person", 60_000);
    },
  },
  connecting("requests about a transfer that isn't there", {}, 0, {
    run: async (line) => {
      await line.ring();
      for (const fields of [{}, { Digits: "1" }]) await line.post(`screen?call=${line.call.sid}`, { CallSid: "CAchild", ...fields });
      await line.post("screen?call=CAunknown", { CallSid: "CAchild" });
      await line.post("next?step=CAx", { CallSid: "CAunknown", CallStatus: "in-progress" });
      await line.post("next", { CallSid: line.call.sid, DialCallStatus: "busy", DialBridged: "false" });
      await line.hangsUp();
    },
    ends: ["gone"],
  }),
  {
    name: "Twilio reports the result of a transfer that isn't there, while another act is running", agent: "locker", play: { script: [wants("lock"), { say: "Yes?" }], tools: { lock: { value: {}, after: 9000 } } }, ends: ["gone"],
    run: async (line) => {
      await line.ring();
      await line.says("Lock it", 1500);
      line.call.over = true;
      line.call.drops();
      const body = await line.post("next?step=x", { CallSid: line.call.sid, CallStatus: "in-progress", DialCallStatus: "busy" });
      await line.socket(signs(url.replace("https", "wss") + "/relay"), [{ type: "setup", callSid: line.call.sid, customParameters: { secret: /name="secret" value="(.*?)"/.exec(body)![1] } }], 15_000);
      await line.post("status", { CallSid: line.call.sid, CallStatus: "completed" });
    },
  },
  connecting("the results of a transfer that Twilio doesn't document", {}, 0, {
    line: { callees: { [person]: { when: "answers", talks: 100_000 } } },
    run: async (line) => {
      for (const fields of [{ DialCallStatus: "answered" }, { DialCallStatus: "" }, { DialCallStatus: "completed", DialBridged: "True" }, { DialCallStatus: "unknown" }]) {
        const call = line.other();
        void call.ring();
        await line.pass(2000);
        void call.says("A person, please");
        await line.pass(5000);
        await line.post(nextIn(call.responses.at(-1)!.body), { CallSid: call.sid, CallStatus: "in-progress", ...fields }, 5000);
      }
    },
    play: { script: (count) => (count % 2 === 1 ? wants("connect") : { say: "Nobody is there." }), tools: { connect: moves(person) } },
  }),
  connecting("our number is called by the transfer, and by others", { callees: { [person]: { when: "no-answer" } } }, 0, {
    run: async (line) => {
      await line.ring();
      await line.says("A person, please", 5000);
      for (const [from, forwardedFrom] of [["+13125550100", person], ["+13125550100"], [person], ["+13125550188"], ["+13125550188", person], ["anonymous"], ["anonymous", person]] as const) {
        const call = line.other({ from, ...(forwardedFrom && { forwardedFrom }) });
        void call.ring();
        await line.pass(1500);
        void call.hangsUp();
      }
      await line.pass(20_000);
      const call = line.other({ from: person });
      void call.ring();
      await line.pass(1000);
    },
  }),
  connecting("the caller hides their number, and the transfer comes back to us", { from: "anonymous", callees: { [person]: { when: "no-answer" } } }, 0, {
    run: async (line) => {
      await line.ring();
      await line.says("A person, please", 5000);
      for (const [from, forwardedFrom] of [["anonymous", person], ["anonymous"], ["anonymous", "+13125550177"], [person], ["", person]] as const) {
        const call = line.other({ from, ...(forwardedFrom && { forwardedFrom }) });
        void call.ring();
        await line.pass(1500);
        void call.hangsUp();
      }
    },
  }),
  connecting("the transfer shows another number, and comes back to us", { callees: { [person]: { when: "answers", presses: ["1"], talks: 60_000 } } }, 0, {
    run: async (line) => {
      await line.ring();
      await line.says("A person, please", 5000);
      for (const from of ["+13125550100", own, person]) {
        void line.other({ from }).ring();
        await line.pass(300);
      }
      await line.pass(15_000);
      void line.other({ from: own }).ring(); // They've taken the call by now.
      await line.pass(1000);
    },
  }, { callerId: own, accept: true }),

  /* A person takes over. */
  ...([["answers", ["transferred"]], ["busy", ["failed"]]] as const).map(([when, ends]) => ({
    name: `a person takes over: ${when}`, agent: "human", phone: { person: { to: person, ring: 15 } }, line: { callees: { [person]: { when } } }, ends,
    play: { script: [{ note: { human: true } }] },
    run: async (line: On) => {
      await line.ring();
      await line.says("A person, please", 40_000);
    },
  })),
  {
    name: "a person takes over because the model keeps failing", agent: "human", phone: { person: { to: person, accept: true } }, line: { callees: { [person]: { when: "answers", presses: ["1"] } } }, ends: ["transferred"],
    play: { script: Array(9).fill({ fail: true }) },
    run: async (line) => {
      await line.ring();
      await line.says("Hello?");
      await line.says("I said hello", 40_000);
    },
  },
  ...([[["status", "action"], "gone"], [["action", "status"], "failed"]] as const).map(([reports, reason]) => ({
    name: `the caller hangs up while a person is being called to take over: ${reports}`, agent: "human", phone: { person: { to: person } }, ends: [reason],
    play: { script: [{ note: { human: true } }] },
    run: async (line: On) => {
      await line.ring();
      await line.says("A person, please", 8000);
      await line.hangsUp({ reports });
    },
  })),
  {
    name: "another server hears how a handover has ended", agent: "human", phone: { person: { to: person } }, line: { callees: { [person]: { when: "busy" } } },
    play: { script: [{ note: { human: true } }] },
    run: async (line) => {
      await line.ring();
      await line.says("A person, please", 2500);
      line.stage.restart();
      await line.pass(30_000);
    },
  },

  /* Voicemail. */
  greeter("a message is stored at the third attempt", (line) => line.ring(30_000), {
    play: { store: { create: () => down }, onMessage: (_, count) => (count < 3 ? { error: "the mailbox is full" } : {}) }, phone: { voicemail: { greeting: "After the tone.", seconds: 30 } }, ends: [],
  }),
  greeter("a message is never stored", (line) => line.ring(60_000), { play: { store: { create: () => down }, onMessage: { never: true } }, ends: [] }),
  greeter("a message arrives at another server, which only has the store", async (line) => {
    await line.ring();
    line.stage.restart();
    const recording = { RecordingUrl: "https://api.twilio.com/recordings/1", RecordingDuration: "12" };
    await line.post("recording", { CallSid: line.call.sid, RecordingSid: "RE1", ...recording });
    await line.post("recording", { CallSid: line.call.sid, RecordingSid: "RE1", ...recording });
    await line.post("recording", { CallSid: "CAunknown", RecordingSid: "RE2", ...recording });
    await line.post("recording", { CallSid: line.call.sid, RecordingSid: "RE3", RecordingDuration: "x" });
    await line.post("recording", { CallSid: line.call.sid, RecordingSid: "RE4", RecordingUrl: "a&b", RecordingDuration: " 7.5 " });
  }),
  greeter("a message arrives without a voicemail, and while the store is down", async (line) => {
    await line.post("recording", { CallSid: "CA1", RecordingSid: "RE1", RecordingUrl: "u", RecordingDuration: "1" });
  }, { phone: { voicemail: undefined }, play: { store: { load: () => down } } }),

  /* The connection breaks. */
  asking("the connection breaks in the middle of a question", async (line) => {
    await line.ring();
    await line.says("Pay fifty", 1500);
    await line.drops(6000);
    await line.says("Yes", 5000);
    await line.hangsUp();
  }, [], { ends: ["gone"] }),
  greeter("the connection breaks with an error while the caller talks", async (line) => {
    await line.ring();
    void line.call.says("When do you open?");
    await line.pass(500);
    await line.drops(12_000, true);
    await line.hangsUp();
  }, { play: { script: [{ say: "Are you there?" }] }, ends: ["gone"] }),
  greeter("the connection breaks right after it was made, twice", async (line) => {
    await line.ring(100);
    await line.drops(100);
    await line.drops(30_000);
  }, { ends: ["failed"], heard: /leave a message/ }),
  greeter("the connection breaks again and again, and the caller hears something each time", async (line) => {
    await line.ring();
    for (let i = 0; i < 3; i++) {
      await line.says("Hello?", 3000);
      await line.drops(2000);
    }
    await line.hangsUp();
  }, { play: { script: Array(9).fill({ say: "I'm still here." }) }, ends: ["gone"] }),
  greeter("the connection breaks again and again while nobody says anything", async (line) => {
    await line.ring();
    for (let i = 0; i < 3; i++) await line.drops(3000);
    await line.pass(30_000);
  }, { ends: ["failed"], heard: /leave a message/ }),
  greeter("the connection breaks while the model answers", async (line) => {
    await line.ring();
    await line.says("When do you open?", 1500);
    await line.drops(8000);
    await line.hangsUp();
  }, { play: { script: [{ say: "At nine.", after: 2000 }] }, ends: ["gone"] }),
  greeter("the time is up while the connection is broken", async (line) => {
    await line.ring(8000);
    await line.drops(30_000);
  }, { phone: { minutes: 10 / 60 }, line: { pause: 4000 }, ends: ["limit"] }),
  greeter("a WebSocket needs too long for its first message", (line) => line.ring(50_000), { line: { pause: 15_000 }, heard: /leave a message/, ends: ["failed"] }),
  greeter("the call ends before the relay says which call it belongs to", async (line) => {
    await line.ring(100);
    await line.post("status", { CallSid: line.call.sid, CallStatus: "completed" });
    await line.pass(5000);
  }, { line: { pause: 2000 }, ends: ["gone"] }),
  greeter("the call ends while the connection is broken", async (line) => {
    await line.ring();
    await line.drops(100);
    await line.post("status", { CallSid: line.call.sid, CallStatus: "completed" });
    await line.pass(5000);
  }, { line: { pause: 2000 }, ends: ["gone"] }),
  greeter("Twilio takes the call and then never says anything again", async (line) => {
    await line.post("voice", { CallSid: "CA1", CallStatus: "ringing" });
    await line.pass(5 * 60 * 60_000);
  }, { ends: ["limit"] }),
  connecting("Twilio never says how a transfer has ended", {}, 0, {
    run: async (line) => {
      await line.ring();
      await line.says("A person, please", 2500);
      line.call.over = true; // So Twilio does nothing more.
      await line.pass(5 * 60 * 60_000);
      void line.other({ from: person }).ring();
      await line.pass(1000);
    },
  }),
  {
    name: "the connection breaks during an act", agent: "locker", play: { script: [wants("lock"), { say: "Yes?" }], tools: { lock: { value: {}, after: 4000 } } }, ends: ["gone"],
    run: async (line) => {
      await line.ring();
      await line.says("Lock it", 1500);
      await line.drops(10_000);
      await line.hangsUp();
    },
  },
  connecting("the connection breaks right before the transfer", { callees: { [person]: { when: "busy" } } }, 0, {
    run: async (line) => {
      await line.ring();
      await line.says("A person, please", 1800);
      await line.drops(20_000);
    },
  }),
  connecting("the relay ends for a transfer, but Twilio reports a failure", { callees: { [person]: { when: "answers" } } }, 0, {
    run: async (line) => {
      await line.ring();
      await line.says("A person, please", 2200);
      void line.call.session?.fails(false);
      await line.pass(20_000);
    },
  }),

  /* Another server. */
  asking("the server goes down, and another one continues the call", async (line) => {
    await line.ring();
    await line.says("Pay fifty", 5000);
    line.stage.restart();
    await line.drops(8000);
    await line.says("Yes", 5000);
    await line.hangsUp();
  }, [], { ends: ["gone"] }),
  greeter("the server goes down before the conversation has begun", async (line) => {
    await line.ring(100);
    line.stage.restart();
    await line.drops(30_000);
  }, { line: { pause: 1000 }, heard: /leave a message/, ends: [] }),
  greeter("the server goes down, and the caller hangs up right then", async (line) => {
    await line.ring();
    line.stage.restart();
    await line.hangsUp();
    await line.pass(1000);
  }, { ends: ["gone"] }),
  greeter("a request arrives at a new server after the call has ended", async (line) => {
    await line.ring();
    await line.hangsUp();
    line.stage.restart();
    await line.post("status", { CallSid: line.call.sid, CallStatus: "completed" });
    await line.post("next?step=x", { CallSid: line.call.sid, CallStatus: "in-progress" });
  }, { ends: ["gone"] }),
  ...["locker", "again"].map((agent) => ({
    name: `the server goes down during an act that ${agent === "again" ? "can" : "can't"} be repeated`, agent, ends: ["gone"],
    play: { script: [wants("lock"), { say: "I'm not sure whether it is locked." }], tools: { lock: (_: Item, count: number) => (count === 1 ? { never: true } : { value: {} }) } } satisfies Play,
    run: async (line: On) => {
      await line.ring();
      await line.says("Lock it", 1500);
      line.stage.restart();
      await line.drops(10_000);
      await line.hangsUp();
    },
  })),
  ...["locker", "again"].map((agent) => ({
    name: `the server goes down after the time was up, during an act that ${agent === "again" ? "can" : "can't"} be repeated`, agent, phone: { minutes: 0.1 },
    play: { script: [wants("lock")], tools: { lock: (_: Item, count: number) => (count === 1 ? { never: true } : { value: {}, after: 1000 }) } } satisfies Play,
    run: async (line: On) => {
      await line.ring();
      await line.says("Lock it", 3300);
      line.stage.restart();
      await line.drops(5000);
    },
  })),
  ...["locker", "again"].map((agent) => ({
    name: `the server goes down long after the caller has hung up, during an act that ${agent === "again" ? "can" : "can't"} be repeated`, agent, ends: ["gone"],
    play: { script: [wants("lock")], tools: { lock: (_: Item, count: number) => (count === 1 ? { never: true } : { value: {} }) } } satisfies Play,
    run: async (line: On) => {
      await line.ring();
      await line.says("Lock it", 1500);
      await line.hangsUp({ reports: ["action"] }, 60_000);
      line.stage.restart();
      await line.post("status", { CallSid: line.call.sid, CallStatus: "completed" });
    },
  })),
  ...["locker", "again"].map((agent) => ({
    name: `the server goes down after the caller has hung up, during an act that ${agent === "again" ? "can" : "can't"} be repeated`, agent, ends: ["gone"],
    play: { script: [wants("lock")], tools: { lock: (_: Item, count: number) => (count === 1 ? { never: true } : { value: {} }) } } satisfies Play,
    run: async (line: On) => {
      await line.ring();
      await line.says("Lock it", 1500);
      await line.hangsUp({ reports: ["action"] });
      line.stage.restart();
      await line.post("status", { CallSid: line.call.sid, CallStatus: "completed" });
    },
  })),
  {
    name: "the server goes down after the caller has hung up, and only a fact is told to the new one", agent: "again", ends: ["gone"],
    play: { script: [wants("lock")], tools: { lock: (_, count) => (count === 1 ? { never: true } : { value: {} }) } },
    run: async (line) => {
      await line.ring();
      await line.says("Lock it", 1500);
      await line.hangsUp();
      line.stage.restart();
      await line.tell("customer", "Ada", 5000);
    },
  },
  {
    name: "the server goes down after the goodbye, while an act is still running", agent: "again",
    play: { script: [wants("lock"), bye], tools: { lock: (_, count) => (count === 1 ? { never: true } : { value: {} }) } },
    run: async (line) => {
      await line.ring();
      await line.says("Lock it", 1500);
      void line.call.says("Bye");
      await line.pass(700);
      line.stage.restart();
      await line.drops(20_000);
    },
  },
  connecting("after the server went down, someone picks up before the relay has ended", {}, 0, {
    run: async (line) => {
      await line.ring();
      await line.says("A person, please", 2500);
      line.stage.restart();
      await line.post(`screen?call=${line.call.sid}`, { CallSid: "CAchild" });
      await line.post("next?step=x", { CallSid: line.call.sid, CallStatus: "in-progress", SessionStatus: "ended" });
      await line.pass(30_000);
    },
  }),
  connecting("the server goes down while someone's phone rings, and nobody takes the call", { callees: { [person]: { when: "no-answer" } } }, 0, {
    run: async (line) => {
      await line.ring();
      await line.says("A person, please", 5000);
      line.stage.restart();
      await line.pass(30_000);
      await line.says("Please try again", 5000);
      await line.hangsUp();
    }, ends: ["gone"], heard: /Nobody is there/, play: { script: [wants("connect"), { say: "Nobody is there." }, {}, wants("connect")], tools: { connect: moves(person) } },
  }),
  connecting("the server goes down while someone's phone rings, and the new one can't connect them", { callees: { [person]: { when: "answers", presses: ["1"] } } }, 0, {
    run: async (line) => {
      await line.ring();
      await line.says("A person, please", 4500);
      line.stage.restart();
      await line.pass(30_000);
      await line.hangsUp();
    }, heard: /Nobody is there/,
  }, { accept: true, announce: "A call for you." }),
  ...[3500, 1200].map((after) => ({
    name: `the server goes down ${after === 3500 ? "during a transfer" : "before a transfer"}, and everything can be repeated`, agent: "patient", line: { callees: { [person]: { when: "busy" as const } } },
    play: { script: [wants("connect", "lock"), { say: "Hm?" }], tools: { connect: { ...moves(person), after: 1500 }, lock: (_: Item, count: number) => (count === 1 ? { never: true } : { value: {} }) } } satisfies Play,
    run: async (line: On) => {
      await line.ring();
      await line.says("A person, please", after);
      line.stage.restart();
      if (after === 1200) await line.drops();
      await line.pass(20_000);
      await line.hangsUp();
    },
  })),
  connecting("a new server learns about a transfer, and then gets another call", { callees: { [person]: { when: "answers", presses: ["1"] } } }, 0, {
    run: async (line) => {
      await line.ring();
      await line.says("A person, please", 2500);
      line.stage.restart();
      await line.post(`screen?call=${line.call.sid}`, { CallSid: "CAchild" });
      for (const from of [person, "+13125550100"]) void line.other({ from }).ring();
      await line.pass(1000);
    },
  }, { accept: true }),
  connecting("the server goes down after someone has taken the call", { callees: { [person]: { when: "answers", talks: 20_000 } } }, 0, {
    run: async (line) => {
      await line.ring();
      await line.says("A person, please", 12_000);
      line.stage.restart();
      await line.pass(30_000);
    }, ends: ["transferred"],
  }),
  connecting("the server goes down during a transfer, and the caller hangs up", { callees: { [person]: { when: "answers", talks: 20_000 } } }, 0, {
    run: async (line) => {
      await line.ring();
      await line.says("A person, please", 12_000);
      line.stage.restart();
      await line.hangsUp();
      await line.pass(30_000);
    },
  }),
  connecting("the caller hangs up during a transfer, the server goes down, and only then Twilio says how the transfer has ended", { callees: { [person]: { when: "answers", talks: 60_000 } } }, 0, {
    run: async (line) => {
      await line.ring();
      await line.says("A person, please", 12_000);
      await line.hangsUp({ reports: ["status"] });
      line.stage.restart();
      await line.post("next?step=x", { CallSid: line.call.sid, CallStatus: "completed", DialCallStatus: "completed", DialBridged: "true" });
    },
  }),
  connecting("the server goes down before the relay has ended for the transfer", { callees: { [person]: { when: "answers" } } }, 0, {
    run: async (line) => {
      await line.ring();
      await line.says("A person, please", 2000);
      line.stage.restart();
      await line.drops(30_000);
      await line.hangsUp();
    },
  }),
  greeter("another server has a different agent", async (line) => {
    await line.ring();
    line.stage.stored.set(line.call.sid, { ...line.stage.stored.get(line.call.sid)!, about: { ...line.stage.stored.get(line.call.sid)!.about, agent: "another version" } });
    line.stage.restart();
    await line.drops(30_000);
  }, { heard: /leave a message/ }),
  {
    name: "two servers have the same call, and the first one gives it up", agent: "knowing", play: { script: Array(3).fill({ say: "I see." }) }, ends: ["gone"],
    run: async (line) => {
      await line.ring();
      line.stage.start();
      await line.pass(100);
      await line.tell("customer", "Ada");
      await line.says("Are you there?");
      await line.hangsUp();
    },
  },
  {
    name: "two servers have the same call, and an act is running on the first", agent: "locker", play: { script: [wants("lock"), { say: "I see." }], tools: { lock: { value: {}, after: 5000 } } },
    run: async (line) => {
      await line.ring();
      await line.says("Lock it", 1500);
      line.stage.start();
      await line.post("status", { CallSid: line.call.sid, CallStatus: "completed" });
      await line.pass(20_000);
    },
  },
  {
    name: "a second server gets the status of the call", agent: "greeter", play: { script: [{ say: "I see." }] },
    run: async (line) => {
      await line.ring();
      line.stage.start();
      await line.hangsUp();
      await line.pass(5000);
    },
  },

  /* The store. */
  greeter("the store can't create the call", (line) => line.ring(30_000), { play: { store: { create: () => down } }, heard: /leave a message/, ends: [] }),
  greeter("the store never answers", (line) => line.ring(30_000), { play: { store: { create: () => ({ never: true }) } }, heard: /leave a message/, ends: [] }),
  greeter("the store is down when a new server looks for the call", async (line) => {
    await line.ring();
    line.stage.restart();
    await line.drops(1000);
    await line.post(`screen?call=${line.call.sid}`, { CallSid: "CAchild" });
    await line.post("status", { CallSid: line.call.sid, CallStatus: "completed" });
    await line.tell("customer", "Ada");
    await line.socket(signs(url.replace("https", "wss") + "/relay"), [{ type: "setup", callSid: line.call.sid }]);
    await line.pass(20_000);
  }, { play: { store: { load: (_, count) => (count > 1 ? down : undefined) } }, heard: /leave a message/ }),
  ...[600, 2500, 30_000].map((outage): Case => ({
    name: `the store is down for ${outage} ms during an act`, agent: "locker", play: { script: [wants("lock"), { say: "Done?" }], ...failing(3500, 3500 + outage) },
    run: async (line) => {
      await line.ring();
      await line.pass(1000);
      await line.says("Lock it", 12_000);
      await line.hangsUp();
      await line.pass(30_000);
    },
  })),
  greeter("the store writes, but says that it failed", async (line) => {
    await line.ring();
    await line.says("Hi", 5000);
    await line.hangsUp();
  }, { play: { script: [{ say: "Hi there." }], store: { append: writes((count) => count % 2 === 0) } }, ends: ["gone"] }),
  greeter("the store writes, says that it failed, and returns everything in another order", async (line) => {
    await line.ring();
    await line.says("Hi", 5000);
    await line.hangsUp();
  }, { play: { script: [{ say: "Hi there." }], store: { append: writes((count) => count % 2 === 0), load: (item, _, __, keep) => reversed(keep(item)) } }, ends: ["gone"] }),
  greeter("the store fails, and another server has written the same number of entries", async (line) => {
    await line.ring();
    await line.says("Hi", 5000);
  }, { play: { script: [{ say: "Hi there." }], store: { append: writes((count) => count === 3), load: (item, _, __, keep) => JSON.parse(JSON.stringify(keep(item)).replace(/speaking/g, "heard")) } } }),
  ...[450, 451].map((after) => greeter(`the store is down, and the first answer takes ${after} ms`, async (line) => {
    await line.ring(20_000);
    await line.pass(20_000);
  }, { play: { store: { append: (_, count) => ({ ...down, ...(count === 1 && { after }) }), load: (_, count) => (count === 1 ? undefined : down) } } })),
  greeter("the store fails, and another server has written meanwhile", async (line) => {
    await line.ring();
    await line.says("Hi", 5000);
    await line.pass(20_000);
  }, { play: { script: [{ say: "Hi there." }], store: { append: (_, count) => (count === 4 ? down : undefined), load: (_, count) => (count === 2 ? { value: { about: {}, log: Array(9).fill({ time: began, event: { kind: "begin" } }) } } : undefined) } } }),
  ...[1, 2, 3].map((failure) => greeter(`the store has lost the call when it fails for write ${failure}`, async (line) => {
    await line.ring();
    await line.says("Hi", 5000);
    await line.pass(20_000);
  }, { play: { script: [{ say: "Hi there." }], store: { append: (_, count) => (count === failure ? down : undefined), load: () => ({}) } } })),
  greeter("the store is slow, and the caller is quick", async (line) => {
    await line.ring(5000);
    await line.says("Hi", 200);
    await line.says("Hello?", 6000);
    await line.hangsUp();
    await line.pass(5000);
  }, { play: { script: [{ say: "Hi there." }, { say: "Yes?" }], store: { append: slow(900) } }, ends: ["gone"] }),
  connecting("the store goes down during a transfer that someone takes", { callees: { [person]: { when: "answers", talks: 20_000 } } }, 40_000, {
    play: { script: [wants("connect")], tools: { connect: moves(person) }, ...failing(5200, 1e9) },
  }),
  ...(["answers", "no-answer"] as const).map((when): Case => ({
    name: `the store goes down when another act ends during a transfer: ${when}`, agent: "both", line: { callees: { [person]: { when, talks: 9000 } }, speed: 200 },
    play: { script: [wants("connect", "lock")], tools: { connect: moves(person), lock: { value: {}, after: 3000 } }, ...failing(5700, 1e9) },
    run: async (line) => {
      await line.ring();
      await line.says("A person", 60_000);
    },
    ends: [when === "answers" ? "transferred" : "failed"],
  })),
  connecting("the store goes down during a transfer that nobody takes", { callees: { [person]: { when: "busy" } } }, 40_000, {
    play: { script: [wants("connect")], tools: { connect: moves(person) }, ...failing(5200, 1e9) },
  }),
  greeter("the store goes down, and the caller hangs up before Twilio asks what to do next", async (line) => {
    await line.ring();
    await line.says("Hi", 500);
    line.call.over = true;
    await line.pass(10_000);
    await line.post("status", { CallSid: line.call.sid, CallStatus: "completed" });
  }, { play: failing(3000, 1e9), ends: ["failed"] }),
  greeter("the store goes down when the caller hangs up", async (line) => {
    await line.ring();
    await line.hangsUp();
    await line.pass(20_000);
  }, { play: failing(3000, 1e9), ends: ["gone"] }),
  {
    name: "the store goes down, and an act was running", agent: "locker", play: { script: [wants("lock")], tools: { lock: { value: {}, after: 20_000 } }, ...failing(5000, 1e9) },
    run: async (line) => {
      await line.ring();
      await line.says("Lock it", 2000);
      await line.says("Hello?", 8000);
      await line.pass(40_000);
    },
  },

  /* The model. */
  greeter("the model keeps failing, so the caller can leave a message", async (line) => {
    await line.ring();
    await line.says("Hello?", 8000);
    await line.says("I said hello", 30_000);
    await line.pass(30_000);
  }, { play: { script: Array(9).fill({ fail: true }) }, ends: ["failed"], heard: /leave a message/ }),
  greeter("the model declines", async (line) => {
    await line.ring();
    await line.says("Something bad", 8000);
    await line.hangsUp();
  }, { play: { script: [{ decline: true }] }, ends: ["gone"] }),
  greeter("the model fails after a few words", async (line) => {
    await line.ring();
    await line.says("When do you open?", 8000);
    await line.hangsUp();
  }, { play: { script: [{ say: ["We open. ", "At n"], fail: true }, { say: "At nine." }] }, ends: ["gone"] }),

  /* Time. */
  ...(["drops", "hangsUp"] as const).map((what) => greeter(`the time is up, and the connection is gone before the goodbye is stored: ${what}`, async (line) => {
    line.stage.sleep(6200).then(() => line.call[what]());
    await line.ring(12_000);
    await line.hangsUp();
  }, { phone: { minutes: 0.1, goodbye: "Our time is up." }, play: { store: { append: slow(400) } }, ends: ["limit"] })),
  greeter("the time is up while nobody talks", (line) => line.ring(60_000), { phone: { minutes: 0.2, goodbye: "Our time is up." }, play: { script: Array(9).fill({ say: "Hm." }) }, ends: ["limit"], heard: /Our time is up/ }),
  greeter("the time is up while the caller talks", async (line) => {
    await line.ring(9000);
    void line.call.says("I have a very long story to tell you today");
    await line.pass(20_000);
  }, { phone: { minutes: 10 / 60 }, play: { script: Array(9).fill({ say: "Hm." }) }, ends: ["limit"], heard: /our time is up/ }),
  greeter("the time is up while the agent talks", async (line) => {
    await line.ring(6000);
    await line.says("Tell me a story", 30_000);
  }, { phone: { minutes: 10 / 60 }, play: { script: [{ say: "Once upon a time there was a plumber who knew all the pipes of the city. ".repeat(2) }] }, ends: ["limit"] }),
  ...[7099, 7100, 7101].map((limit) => connecting(`the time is up after ${limit} ms, and the caller is back from a transfer after 7100`, { callees: { [person]: { when: "busy" } } }, 40_000, {
    phone: { minutes: limit / 60_000 }, ends: ["limit"],
  })),
  connecting("the time is up during a transfer", { callees: { [person]: { when: "no-answer" } } }, 40_000, { phone: { minutes: 10 / 60 }, ends: ["limit"] }),
  {
    name: "the time is up during an act", agent: "locker", phone: { minutes: 10 / 60 }, play: { script: [wants("lock"), { say: "Hm." }], tools: { lock: { value: {}, after: 15_000 } } }, ends: ["limit"],
    run: async (line) => {
      await line.ring(5000);
      await line.says("Lock it", 30_000);
    },
  },
  greeter("the time is up before the caller hangs up", async (line) => {
    await line.ring(10_050);
    await line.hangsUp();
    await line.pass(10_000);
  }, { phone: { minutes: 10 / 60 }, ends: ["limit"] }),
  greeter("a silent caller is asked twice, and then the call ends", (line) => line.ring(60_000), { play: { script: [{ say: "Are you there?" }, { say: "Hello?" }, { say: "Goodbye." }] }, ends: ["quiet"] }),
  greeter("the agent says goodbye to a caller who has said nothing", (line) => line.ring(60_000), { play: { script: [bye] }, ends: ["quiet"] }),
  {
    name: "the time is up while the agent says something for the last time, because the model has failed too often", agent: "greeter", phone: { minutes: 25 / 60 }, play: { script: Array(9).fill({ fail: true }) }, ends: ["failed"], heard: /our time is up/,
    run: async (line) => {
      await line.ring();
      await line.says("Hello?", 8000);
      await line.says("I said hello", 60_000);
    },
  },
  greeter("a caller who was silent talks again", async (line) => {
    await line.ring(25_000);
    await line.says("Sorry, bye", 10_000);
  }, { play: { script: [{ say: "Are you there?" }, { say: "Hello?" }, bye] }, ends: ["done"] }),

  /* Languages. */
  ...spanish(),

  /* Several calls at once. */
  {
    name: "three calls at once, one after another", agent: "locker", play: { script: [wants("lock"), { say: "Hi." }, bye, bye, bye], tools: { lock: { value: {}, after: 2000 } } }, ends: ["gone", "done", "done"],
    run: async (line) => {
      const [second, third] = [line.other({ from: "+13125550101" }), line.other({ from: "+13125550102" })];
      await line.ring(500);
      void second.ring();
      await line.pass(500);
      void third.ring();
      await line.says("Lock it", 1000);
      void second.says("Hi");
      await line.pass(1500);
      await line.hangsUp();
      void second.says("Bye");
      void third.says("Bye");
      await line.pass(10_000);
    },
  },
  connecting("two calls are transferred to the same person", { callees: { [person]: { when: "busy" } } }, 0, {
    run: async (line) => {
      const second = line.other({ from: "+13125550101", callees: { [person]: { when: "answers", talks: 3000 } } });
      await line.ring(1000);
      void second.ring();
      await line.says("A person, please", 500);
      void second.says("Me too, please");
      await line.pass(4000);
      void line.other({ from: "+13125550101" }).ring();
      await line.pass(20_000);
      await line.hangsUp();
    },
    play: { script: [wants("connect"), wants("connect"), { say: "Nobody is there." }], tools: { connect: moves(person) } },
  }),
];

function spanish(): Case[] {
  const languages = [{ code: "en-US" }, { code: "es-US", voice: "abc" }];
  const goodbye = { en: "Our time is up.", es: "Se acabó el tiempo." };
  const es: Line = { say: "Claro que sí.", note: { language: "es" } };
  const one = (name: string, run: Case["run"], more: Partial<Case> = {}): Case => ({ name, agent: "bilingual", run, ...more, phone: { languages, goodbye, ...more.phone } });
  return [
    one("the caller switches to Spanish, and after a break the relay starts in it", async (line) => {
      await line.ring();
      await line.says("¿Habla español?", 5000);
      await line.drops(3000);
      await line.pass(60_000);
    }, { phone: { minutes: 0.5 }, play: { script: [es] }, ends: ["limit"], heard: /Se acabó/ }),
    one("the caller switches while the connection is broken", async (line) => {
      await line.ring();
      await line.says("¿Habla español?", 1500);
      await line.drops(6000);
      await line.hangsUp();
    }, { line: { pause: 1500 }, play: { script: [{ ...es, after: 1000 }] }, ends: ["gone"] }),
    { ...one("the language is found while the relay is being replaced", async (line) => {
      await line.ring();
      await line.says("Huele a gas", 1000);
      await line.drops(8000);
      await line.says("Adiós");
    }, { app: { reader: true }, line: { pause: 1500 }, play: { script: [{ say: "Un momento." }, { say: "¿Está fuera?" }, { say: "Adiós.", note: { bye: "adiós" } }], watch: { value: { shows: { danger: true }, language: "es" }, after: 1000 } }, ends: ["done"] }), agent: "alarmed" },
    one("the caller switches back", async (line) => {
      await line.ring();
      await line.says("¿Habla español?", 4000);
      await line.says("English, please", 4000);
      await line.says("Muchas gracias", 4000);
      await line.hangsUp();
    }, { play: { script: [es, { say: "Of course.", note: { language: "en" } }, { say: "De nada.", note: { language: "Spanish" } }] }, ends: ["gone"] }),
    one("the call starts in Spanish", async (line) => {
      await line.ring(12_000);
    }, { app: { start: true }, phone: { minutes: 0.1 }, play: { start: { value: { language: "es-MX" } } }, ends: ["limit"], heard: /Hola\.\n.*Se acabó/ }),
    one("the call starts in a language that the agent doesn't speak", hangup, { app: { start: true }, play: { start: { value: { language: "fr" } } }, ends: ["gone"] }),
    one("the goodbye isn't there in Spanish", (line) => line.ring(12_000), {
      app: { start: true }, phone: { minutes: 0.1, goodbye: { de: "Auf Wiederhören.", fr: "Au revoir." } }, play: { start: { value: { language: "es" } } }, ends: ["limit"], heard: /Auf Wiederhören/ }),
    one("the voices are in another order and more than needed", async (line) => {
      await line.ring();
      await line.says("¿Habla español?", 4000);
      await line.drops(3000);
      await line.hangsUp();
    }, { phone: { languages: [{ code: "fr-FR" }, { code: "es-ES", ttsProvider: "Google" }, { code: "es-US" }, { code: "en-GB" }], hints: ["Robin", "a, b"] }, play: { script: [es] }, ends: ["gone"] }),
    ...[[{ code: "multi" }], [{ code: "es-US" }, { code: "en-US" }], [{ code: "en-US" }, { code: "multi" }]].map((voices) => one(`the voicemail speaks the first language of ${voices.map(({ code }) => code)}`, (line) => line.ring(20_000), {
      phone: { languages: voices }, play: { store: { create: () => down } }, ends: [], heard: /leave a message/,
    })),
    one("Twilio finds out the language itself", async (line) => {
      await line.ring();
      await line.says("¿Habla español?", 4000);
      await line.drops(3000);
      await line.hangsUp();
    }, { phone: { languages: [{ code: "multi", speechModel: "nova-3-general" }], voicemail: undefined }, play: { script: [es] }, ends: ["gone"] }),
    { name: "a call in German", agent: "german", phone: { languages: [{ code: "de-DE", voice: "xyz" }], apology: "Entschuldigung." }, play: { script: [{ say: "Um neun." }] }, ends: ["gone"],
      run: async (line) => {
        await line.ring();
        await line.says("Wann öffnen Sie?");
        await line.hangsUp();
      } },
  ];
}

/** A store that fails between these two times, in milliseconds since the start. */
export function failing(from: number, to: number): Pick<Play, "store"> {
  const fails = (_: Item, __: number, now: number) => now >= began + from && now < began + to ? down : undefined;
  return { store: { append: fails, load: fails } };
}

/** The same, with the fields of every object in the opposite order. */
const reversed = <T>(x: T): T => (typeof x !== "object" || x === null ? x : Array.isArray(x) ? x.map(reversed)
  : Object.fromEntries(Object.entries(x).toReversed().map(([key, value]) => [key, reversed(value)]))) as T;

/** A store that writes although it fails. */
function writes(when: (count: number) => boolean): NonNullable<Play["store"]>["append"] {
  return (item, count, _, keep) => {
    if (!when(count)) return undefined;
    keep(item);
    return down;
  };
}

function slow(after: number): NonNullable<Play["store"]>["append"] {
  return (item, _, __, keep) => ({ ...keep(item), after });
}

export type { Step };
