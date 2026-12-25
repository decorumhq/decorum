import { plainValues } from "./agents.ts";
import { carryOut, type Code, withChoices } from "./code.ts";
import { fromNamed } from "./drafts.ts";
import type { Frozen } from "./frozen.ts";
import { type Case, cases, failure, type Part } from "./lines.ts";
import type { Random } from "./random.ts";
import { start, type World } from "./world.ts";

/* Code that runs on another server: the signed requests, the answers, and what each result means for the conversation. */

const secret = "s3cret";
const url = "https://example.com/decorum";

/** What the engine is told about a result, or the error that the conversation reports. */
const outcomeOf = ({ define, transfer }: Frozen, act: boolean, languages: readonly string[] | undefined, result: () => unknown, makers?: unknown) => {
  try {
    const x = result();
    if (transfer.isTransfer(x)) return x;
    return define.outcomeOf(x, act, languages);
  } catch (error) {
    return define.isNo(error) ? define.refusal(error, makers) : failure(error);
  }
};

interface Asked {
  readonly tool: string;
  readonly values: Readonly<Record<string, unknown>>;
  readonly call: Readonly<Record<string, unknown>> & { readonly key: string };
  readonly about?: Readonly<Record<string, unknown>>;
  readonly secret?: string;
  readonly answer: { readonly after?: number; readonly status?: number; readonly body?: string; readonly offline?: true };
  /** The conversation gives up after this many milliseconds. */
  readonly stops?: number;
}

async function ask(frozen: Frozen, world: World, { tool, values, call, about, secret: key = secret, answer, stops }: Asked) {
  let sent: object | undefined;
  const stop = new AbortController();
  if (stops !== undefined) setTimeout(() => stop.abort(), stops);
  const fetch = async (to: string, { signal, method, headers, body }: any): Promise<Response> => {
    sent = { url: to, method, headers, body };
    const aborted = new Promise<never>((_, reject) => signal.addEventListener("abort", () => reject(new DOMException("This operation was aborted", "AbortError"))));
    await Promise.race([world.after(answer.after ?? 0), aborted]);
    if (answer.offline) throw new TypeError("fetch failed");
    return new Response(answer.body, { status: answer.status ?? 200, headers: { "content-type": "application/json" } });
  };
  const result = await frozen.remote.remote({ url, secret: key, ...(about && { about }), fetch })(tool, withChoices(frozen, values), { ...call, signal: stop.signal })
    .then((x: unknown) => () => x, (error: unknown) => () => { throw error; });
  return { sent, at: world.at, act: outcomeOf(frozen, true, undefined, result), lookup: outcomeOf(frozen, false, undefined, result) };
}

interface Served {
  /** An agent as plain data, or the names of the tools if there's only an object with functions. */
  readonly config?: any;
  readonly tools?: readonly string[];
  /** One function that gets the name of the tool. */
  readonly single?: true;
  readonly secret: string | readonly string[];
  readonly code: Readonly<Record<string, Code>>;
  /** What `text` returns for a tool that has `text: true`, by language. */
  readonly texts?: Readonly<Record<string, Readonly<Record<string, string>>>>;
  /** Without `onError`, errors go to the console. */
  readonly silent?: true;
  readonly request: { readonly method: string; readonly signature?: string; readonly body?: string };
}

async function serve(frozen: Frozen, world: World, { config, tools, single, secret, code, texts = {}, silent, request }: Served) {
  const ran: object[] = [], reported: string[] = [];
  const agent = config && fromNamed(frozen, config);
  const run = (tool: string) => async (values: Record<string, unknown>, { signal: _, ...call }: any) => {
    ran.push({ tool, values: plainValues(frozen, values), call });
    await world.after(code[tool]?.after ?? 0);
    return carryOut(frozen, code[tool] ?? {}, agent?.makers);
  };
  if (agent) for (const [name, { made }] of agent.makers) {
    if (made.how !== "run") continue;
    made.work.do = run(name);
    if (texts[name]) made.work.text = (_: unknown, language = "") => texts[name]![language];
  }
  const from = agent ?? (single ? (tool: string, values: any, call: any) => run(tool)(values, call) : Object.fromEntries(tools!.map((name) => [name, run(name)])));
  const before = console.error;
  console.error = (...all: unknown[]) => void reported.push(all.map((x) => (x instanceof Error ? x.message : x)).join(" "));
  try {
    const handler = frozen.remote.serve(from, { secret, ...(!silent && { onError: (error: Error, call: object) => void reported.push(`${error.message} ${JSON.stringify(call)}`) }) });
    const { method, signature, body } = request;
    const response: Response = await handler(new Request(url, { method, ...(body !== undefined && { body }), headers: signature === undefined ? {} : { [frozen.remote.signatureHeader]: signature } }));
    return { status: response.status, body: await response.text(), type: response.headers.get("content-type"), ...(ran.length > 0 && { ran }), ...(reported.length > 0 && { reported }) };
  } finally {
    console.error = before;
  }
}

export const remote: Part = {
  table: (frozen, world) => ({
    "remote.sign": ({ body, secret, now }) => frozen.remote.sign(body, secret, now),
    /** The body if the signature is right. */
    "remote.verified": async ({ body, signature, secrets, now }) => {
      const headers = signature === undefined ? {} : { [frozen.remote.signatureHeader]: signature };
      const found = await frozen.remote.verified(new Request(url, { method: "POST", body, headers }), secrets, now);
      return found === undefined ? { valid: false } : { valid: true, body: found };
    },
    "remote.ask": (asked) => ask(frozen, world, asked),
    "remote.answers": ({ languages, answers }) => answers.map((answer: unknown) => {
      const result = () => frozen.remote.returned("book", answer);
      return { act: outcomeOf(frozen, true, languages, result), lookup: outcomeOf(frozen, false, languages, result) };
    }),
    "remote.serve": (served) => serve(frozen, world, served),
    /** What the engine is told about the results of code that runs here. */
    "code.outcomes": ({ languages, results }) => results.map((code: Code) => {
      const result = () => carryOut(frozen, code);
      return { act: outcomeOf(frozen, true, languages, result), lookup: outcomeOf(frozen, false, languages, result) };
    }),
  }),

  cases: async (frozen, r, much) => [
    ...cases("remote.sign", [{ body: "", secret, now: 0 }, { body: "{\"é\":\"👋\\u0000\"}", secret: "größe 🔑", now: start + 999 }, { body: "x", secret: "k".repeat(200), now: start }]),
    ...await signatures(frozen),
    ...cases("remote.ask", asked()),
    ...cases("remote.answers", [undefined, ["en", "es"]].flatMap((languages) => [{ ...(languages && { languages }), answers: [...answers, ...Array.from({ length: 40 * (much - 1) }, () => oddAnswer(r))] }])),
    ...cases("code.outcomes", [undefined, ["en"], ["en", "es"]].map((languages) => ({ ...(languages && { languages }), results }))),
    ...await served(frozen),
  ],
};

async function signatures({ remote: { sign } }: Frozen): Promise<Case[]> {
  const body = JSON.stringify({ tool: "x", values: {}, key: "k" });
  const good: string = await sign(body, secret, start), old: string = await sign(body, "old", start), [t, v1] = good.split(",") as [string, string];
  const at = Math.floor(start / 1000);
  const checks: object[] = [
    ...[good, old, undefined, "", t, v1, `${v1},${t}`, `${t}, ${v1}`, `${t},v1=`, `${t},v0=${v1.slice(3)}`, `${t},v1=${old.split("v1=")[1]},${v1}`, `${t},${v1.toUpperCase()}`, `${t},v1`, `v1,${t},${v1}`, `t,${v1}`, `${t},${v1}0`, `${t},${v1.slice(0, -1)}`, `t=,${v1}`, `t=x,${v1}`, `t=${at}.5,${v1}`, `t=${at}.0,${v1}`, `t= ${at},${v1}`, `t=0x1,${v1}`, `t=${at}=1,${v1}`,
      `${t},${t.replace(/.$/, "1")},${v1}`, `x,${good}`, `${good},`].map((signature) => ({ body, signature, secrets: ["new", secret], now: start })),
    ...[0, 299_999, 300_000, 300_001, -299_999, -300_000, -300_001, 1e12].map((later) => ({ body, signature: good, secrets: secret, now: start + later })),
    ...[[], "", [""], "wrong", ["wrong", "old"]].map((secrets) => ({ body, signature: good, secrets, now: start })), { body, signature: old, secrets: ["old", secret], now: start }, { body: `${body} `, signature: good, secrets: secret, now: start },
    { body, signature: await sign(body, "", start), secrets: ["", secret], now: start },
  ];
  for (const other of ["[]", "{", "", "null", "5", "\"é👋\""]) checks.push({ body: other, signature: await sign(other, secret, start), secrets: secret, now: start });
  return cases("remote.verified", checks);
}

function asked(): Asked[] {
  const list = { "decorum:choices": [{ value: { id: 1 }, text: "6 PM" }, { value: { id: 2 }, text: { en: "8 PM", es: "las 20:00" } }] };
  const call = { key: "c1-10" };
  const fine = { body: "{}" };
  const consent = { fact: "bookAgreed", at: start, question: "Shall I?", reply: "Yes", pressed: false };
  const base = { tool: "book", values: { guests: 4 }, call };
  return [
    { ...base, answer: fine }, { ...base, values: { list, way: { list, n: 3, deep: { list } }, object: { list: [1] }, nothing: null }, answer: fine }, { ...base, call: { ...call, said: { guests: "four 👋" }, language: "es", consent }, about: { conversation: "c1", agent: "robin", tool: "other", key: "x" }, answer: fine },
    { ...base, call: { ...call, said: {} }, values: {}, answer: fine }, { ...base, values: { list }, answer: fine }, { ...base, secret: "", answer: fine },
    ...[201, 204, 301, 400, 401, 404, 429, 500, 503].map((status) => ({ ...base, answer: { status, ...(status !== 204 && { body: "{\"no\":\"x\"}" }) } })),
    ...["", "not JSON", "null", "[]", "{\"value\":1}", "\ufeff{}", "{\"value\":12345678901234567890}"].map((body) => ({ ...base, answer: { body } })), { ...base, answer: { offline: true } }, { ...base, answer: { after: 5000, body: "{\"value\":2}" } }, { ...base, stops: 1000, answer: { after: 5000, ...fine } },
  ];
}

const pair = { en: "one", es: "uno" };
const answers: unknown[] = [
  {}, null, [], "x", 5, true, { value: null }, { value: 0 }, { value: "" }, { value: false }, { value: true }, { value: 4.5 }, { value: "x\ny" }, { value: { a: [1] } }, { value: [] }, { value: { text: "inside" } }, { value: 45, text: "45 dollars" }, { value: 45, text: pair }, { value: 45, text: { es: "uno" } }, { value: 45, text: { en: "one", es: 5 } }, { value: 45, text: null }, { value: 45, text: "" }, { value: 45, text: " a\n b " },
  { text: "only a text" }, { value: null, text: "x" }, { value: 1, text: 5 }, { value: 1, text: {} }, { value: 1, text: { en: 5 } }, { value: 1, text: ["x"] },
  { choices: [] }, { choices: [{ value: 1, text: "a" }, { value: null, text: "b" }] }, { choices: [{ text: "a" }] }, { choices: [{ value: { id: 1, at: "6 PM" }, text: pair }], note: "more\ntomorrow" }, { choices: [{ value: 1, text: "a" }], text: "one: a" }, { choices: [{ value: 1, text: "a" }], text: pair, note: 5 },
  { choices: [{ value: 1, text: "a" }, { value: 2, text: "a" }] }, { choices: [{ value: 1, text: "a" }, { value: 2, text: " a " }] }, { choices: ["a", "b", "b", "a"].map((text, value) => ({ value, text })) }, { choices: [{ value: 1, text: "" }] }, { choices: [{ value: 1, text: { en: "a" } }] }, { choices: ["a"] }, { choices: "a" }, { choices: null }, { choices: {} }, { choices: [{ value: 1 }] }, { choices: [{ value: 1, text: 5 }] }, { choices: [null] },
  { no: "we are closed" }, { no: "" }, { no: { reason: "closed" } }, { no: { reason: "closed", say: "We are\nclosed.", stale: ["tables", 5, "day"], free: true } }, { no: { reason: "closed", say: 5, stale: "tables", free: "true" } }, { no: { say: "x" } }, { no: { reason: 5 } }, { no: null }, { no: 5, value: 1 }, { no: [] }, { no: true }, { no: "x", value: 1 },
  { transfer: { to: "+13125550100" } }, { transfer: { to: "+13125550100", ring: 5, announce: "A call", accept: true, callerId: "+13125550101" } }, { transfer: { to: 5 } }, { transfer: null }, { transfer: "x" }, { transfer: { to: "+13125550100" }, no: "x" }, { transfer: { to: "+13125550100" }, choices: [] },
  { value: 1, more: 2 }, { error: "x" }, { value: 1e21 }, { value: 0.00005 }, { value: 0.0000001 }, { value: -1.5 }, { value: 9007199254740993 }, { value: { "decorum:choices": [{ value: 1, text: "a" }] } }, { value: { "1": 1, b: 2, a: 3 } },
];

function oddAnswer(r: Random): unknown {
  const text = () => r.one<unknown>(["a", "b", " a", pair, { en: "a", es: "" }, "", 5, null, undefined, { de: "x" }]);
  const value = () => r.one<unknown>([1, "x", null, true, false, undefined, { a: 1 }, [2], 0.1, -3]);
  return { ...(r.chance(0.5) && { value: value() }), ...(r.chance(0.4) && { text: text() }), ...(r.chance(0.3) && { choices: Array.from({ length: r.below(3) }, () => ({ value: value(), text: text() })) }), ...(r.chance(0.2) && { note: text() }), ...(r.chance(0.15) && { no: r.one<unknown>([text(), { reason: text(), say: text(), stale: [text()], free: value() }]) }) };
}

/** What code can return here. Without a `text`, the engine writes one for the value. */
const results: Code[] = [
  {}, ...[null, true, false, 0, 4.5, -0.1, 1e15, 1e21, 0.00001, "x", " x\n y ", "", [], [1, "a"], { a: 1, b: null }, "2027-01-14"].map((value) => ({ value })), { value: 45, text: "45 dollars" }, { value: 45, text: pair }, { value: null, text: "x" }, { value: false, text: "x" }, { value: "x", text: { es: "uno" } }, { value: "x", text: { de: "eins" } },
  { choices: [] }, { choices: [{ value: 1, text: "a" }, { value: 2, text: "b\nc" }], note: "there are\nmore" }, { choices: [{ value: 1, text: pair }] }, { choices: [{ value: 1, text: { en: "a", es: "x" } }, { value: 2, text: { en: "b", es: "x" } }] }, { choices: [{ value: 1, text: "a" }], text: pair }, { choices: [{ value: 1, text: "" }] },
  { no: "closed" }, { no: { reason: "closed", say: " We are\n closed. ", stale: ["tables"], free: true } }, { throws: "the line is down" }, { transfer: { to: "+13125550100" } },
];

async function served({ remote: { sign } }: Frozen): Promise<Case[]> {
  const agentWith = (confirm: unknown, more: object = {}) => ({
    role: "x", ...more, fillers: [], can: ["book", "tables"],
    facts: { day: { ask: "the day" }, tables: { lookup: "the tables", needs: ["day"], text: true }, table: { pick: "the table", from: "tables" }, book: { act: "book", needs: ["table"], confirm, text: true } },
  });
  const config = agentWith({ en: "The table at {table}?", es: "¿La mesa de {table}?" }, { languages: ["en", "es"], fallback: { en: "Sorry?", es: "¿Cómo?" } });
  const one = agentWith("The table at {table}?");
  const list = [{ value: 1, text: "6 PM" }, { value: 2, text: "8 PM" }];
  const requestOf = async (call: unknown, more: object = {}) => {
    const body = typeof call === "string" ? call : JSON.stringify(call);
    return { method: "POST", signature: await sign(body, secret, start), body, ...more };
  };
  const call = { tool: "book", values: { table: 1 }, key: "k" };
  const full = { ...call, values: { table: 1, tables: list, way: { tables: list, n: 1 }, object: { tables: [1] } }, lists: ["tables", "way.tables"], said: { table: "the first" }, language: "es", consent: { fact: "bookAgreed", pressed: true }, conversation: "c1", agent: "robin" };
  const texts = { tables: { en: "two tables", es: "dos mesas", "": "two tables" }, book: { en: "Your code is X7.", es: "Su código es X7.", "": "Your code is X7." } };
  const codes: Code[] = [
    {}, { value: null }, { value: 4.5 }, { value: { a: [1] } }, { value: false }, { value: 45, text: "45 dollars" }, { value: 45, text: pair }, { choices: list }, { choices: list, note: "more tomorrow" }, { choices: [] }, { no: "closed" }, { no: { reason: "closed", say: "We are closed.", stale: ["tables", { fact: "tables" }, { fact: "day" }], free: true } }, { no: { reason: "closed", stale: [] } },
    { no: { reason: "closed", free: false } }, { throws: "secret detail" }, { transfer: { to: "+13125550100", accept: true } }, { value: 1, after: 2000 }, { value: { transfer: { to: "+13125550100" } } },
  ];
  const all: Served[] = [];
  for (const code of codes) all.push({ config, texts, secret, code: { book: code }, request: await requestOf(call) }, { tools: ["book"], secret, code: { book: code }, request: await requestOf(call) });
  all.push({ config: one, texts, secret, code: { tables: { choices: list } }, request: await requestOf({ ...call, tool: "tables" }) }, { config, secret, texts, code: {}, request: await requestOf(full) }, { tools: ["book"], secret, code: {}, request: await requestOf(full) }, { single: true, secret, code: { any: { value: 1 } }, request: await requestOf({ ...full, tool: "any" }) });
  for (const tool of ["day", "table", "nowhere", "toString", "", "bookAgreed"]) all.push({ config, secret, code: {}, request: await requestOf({ ...call, tool }) }, { tools: ["book"], secret, code: {}, request: await requestOf({ ...call, tool }) });
  for (const body of ["[]", "{", "null", "{}", { ...call, tool: 5 }, { ...call, key: undefined }, { ...call, values: null }, { ...call, values: [] }, { ...call, values: "x" }, { ...call, lists: null }, { ...call, lists: ["table.x", "missing", "missing.x"] }, { ...call, lists: ["table"], values: { table: list } }, { ...call, language: null, said: null, consent: null }]) {
    all.push({ tools: ["book"], secret, code: {}, request: await requestOf(body) });
  }
  for (const languages of [["es"], ["en", "es"], ["es", "de"]]) {
    all.push({ config: agentWith("{table}?", { languages, fallback: "?", ...(languages.includes("de") && { fillers: [] }) }), texts, secret, code: { tables: { choices: list } }, request: await requestOf({ ...call, tool: "tables" }) });
  }
  all.push({ tools: ["makers"], secret, code: {}, request: await requestOf({ ...call, tool: "makers" }) });
  const good = await requestOf(call);
  all.push({ tools: ["book"], secret, code: {}, request: { method: "GET" } }, { tools: ["book"], secret, code: {}, request: { ...good, method: "PUT" } }, { tools: ["book"], secret, code: {}, request: { method: "POST", body: good.body } }, { tools: ["book"], secret: ["new", "newer"], code: {}, request: good }, { tools: ["book"], secret: ["new", secret], code: {}, request: good },
    { tools: ["book"], secret, silent: true, code: { book: { throws: "secret detail" } }, request: good });
  return cases("remote.serve", all);
}
