import type { Frozen } from "./frozen.ts";
import { type Case, cases, failure, type Part } from "./lines.ts";
import { exchanges } from "./models.ts";
import type { Random } from "./random.ts";
import type { World } from "./world.ts";

/*
 * Calls of Claude, OpenAI and Gemini through the real libraries, with a `fetch` that answers from a list. A recording has the requests, the
 * answers byte by byte with their times, and what comes out of them.
 */

/** Bytes that aren't valid UTF-8 on their own, because an answer can be cut in the middle of a character, are in base64. */
type Piece = { readonly after?: number; readonly text: string } | { readonly after?: number; readonly base64: string };
interface Answer {
  /** Milliseconds until the headers arrive. */
  readonly after?: number;
  readonly status?: number;
  readonly headers?: Readonly<Record<string, string>>;
  readonly body?: readonly Piece[];
  /** The connection breaks after the body. */
  readonly breaks?: true;
  /** Nothing ever arrives, or nothing more after the body. */
  readonly silent?: true;
  /** There's no connection. */
  readonly offline?: true;
}

const bytesOf = (piece: Piece): Uint8Array => ("text" in piece ? new TextEncoder().encode(piece.text) : new Uint8Array(Buffer.from(piece.base64, "base64")));

/** Headers that only say which library sent the request. */
const ownHeaders = (headers: Headers): Record<string, string> => Object.fromEntries([...headers].filter(([name]) => !/^(x-stainless-|user-agent|content-length)/.test(name)));

function fakeFetch(world: World, answers: readonly Answer[], events: object[]) {
  const left = [...answers];
  return async (url: unknown, { method, headers, body, signal }: RequestInit): Promise<Response> => {
    events.push({ at: world.at, request: { method, url: String(url), headers: ownHeaders(new Headers(headers)), body: JSON.parse(String(body)) } });
    const answer = left.shift();
    if (answer === undefined) throw new TypeError("there is no answer left");
    const aborted = new Promise<never>((_, reject) => signal?.addEventListener("abort", () => reject(new DOMException("This operation was aborted", "AbortError"))));
    aborted.catch(() => {});
    await Promise.race([world.after(answer.after ?? 0), aborted]);
    if (answer.offline) throw new TypeError("fetch failed");
    if (answer.silent && answer.body === undefined) return aborted;
    let i = 0;
    const stream = new ReadableStream<Uint8Array>({
      async pull(controller) {
        const piece = answer.body?.[i++];
        try {
          if (piece === undefined && answer.silent) await aborted;
          if (piece === undefined) return answer.breaks ? controller.error(new TypeError("terminated")) : controller.close();
          if (piece.after) await Promise.race([world.after(piece.after), aborted]);
          controller.enqueue(bytesOf(piece));
        } catch (error) {
          controller.error(error);
        }
      },
      cancel: () => void events.push({ at: world.at, canceled: true }),
    }, { highWaterMark: 0 });
    return new Response(stream, { status: answer.status ?? 200, headers: answer.headers ?? {} });
  };
}

interface Call {
  readonly options: Readonly<Record<string, unknown>>;
  readonly reply?: object;
  readonly read?: object;
  readonly watch?: object;
  /** Whether the tokens are counted. */
  readonly counts?: boolean;
  /** The conversation gives up after this many milliseconds. Nothing else ends a stream that falls silent. */
  readonly stops?: number;
  readonly answers: readonly Answer[];
}

/** Makes one call, and lists what happens. */
async function carryOut({ claude, gemini, openai, Anthropic, OpenAI }: Frozen, world: World, provider: string, { options, reply, read, watch, counts, stops, answers }: Call) {
  const events: object[] = [];
  Math.random = () => 0; // The libraries wait a little less than they say, at random.
  globalThis.fetch = fakeFetch(world, answers, events) as typeof fetch;
  const all = { ...options, ...(counts && { onUsage: (usage: object) => events.push({ at: world.at, usage }) }) };
  const model = provider === "claude" ? claude.claude({ ...all, client: new Anthropic({ apiKey: "none", authToken: null, logLevel: "off" }) })
    : provider === "openai" ? openai.openai({ ...all, client: new OpenAI({ apiKey: "none", logLevel: "off" }) }) : gemini.gemini({ apiKey: "none", ...all });
  const stop = new AbortController();
  if (stops !== undefined) setTimeout(() => stop.abort(), stops);
  try {
    if (reply) for await (const chunk of model.reply({ prompt: reply }, stop.signal)) events.push({ at: world.at, chunk });
    else events.push({ at: world.at, result: read ? await model.read(read, stop.signal) : await model.watch(watch, stop.signal) });
    if (reply) events.push({ at: world.at, done: true });
  } catch (error) {
    events.push({ at: world.at, ...failure(error) });
  }
  return events;
}

export const providers: Part = {
  table: (frozen, world) => ({
    "claude.call": (input) => carryOut(frozen, world, "claude", input),
    "openai.call": (input) => carryOut(frozen, world, "openai", input),
    "gemini.call": (input) => carryOut(frozen, world, "gemini", input),
    "fallback.calls": (input) => fall(frozen, world, input),
  }),

  cases: (_, r, much) => [...claudeCases(r, much), ...openAiCases(r, much), ...geminiCases(), ...fallbackCases(r, much)],
};

const prompt = {
  system: "You are Robin.\n\"Careful\".",
  messages: [{ who: "agent", text: "Hello." }, { who: "person", text: "Hi, I'm Zoë 👋." }, { who: "person", text: "Are you there?" }],
  situation: "Now: nothing.",
};
const lookout = { exchange: { question: "Hello.", reply: "It smells of gas.", without: [] }, signs: [{ name: "gas", about: "they smell gas", now: false }], languages: ["en", "es"], language: "en" };
const sse = { "content-type": "text/event-stream; charset=utf-8" }, plainJson = { "content-type": "application/json" };

/** Cuts a body at random bytes, also in the middle of characters and line ends. */
function cut(body: string, r: Random, most: number, pause = 0): Piece[] {
  const bytes = new TextEncoder().encode(body);
  const pieces: Piece[] = [];
  for (let i = 0; i < bytes.length;) {
    const some = bytes.slice(i, i + 1 + r.below(most));
    i += some.length;
    const after = pause > 0 && { after: 1 + r.below(pause) };
    try {
      pieces.push({ ...after, text: new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(some) });
    } catch {
      pieces.push({ ...after, base64: Buffer.from(some).toString("base64") });
    }
  }
  return pieces;
}

const event = (data: any, name = data.type): string => `event: ${name}\ndata: ${JSON.stringify(data)}\n\n`;

interface ClaudeStream {
  readonly texts: readonly string[];
  readonly stop?: string | null;
  readonly think?: readonly string[];
  readonly usage?: object;
  readonly used?: object;
}

const claudeStart = (usage: object) => event({ type: "message_start", message: { model: "claude-opus-5-6", id: "msg_01", type: "message", role: "assistant", content: [], stop_reason: null, stop_sequence: null, stop_details: null, usage } });
const block = (index: number, content_block: object, deltas: readonly object[]) => [
  event({ type: "content_block_start", index, content_block }), ...deltas.map((delta) => event({ type: "content_block_delta", index, delta })), event({ type: "content_block_stop", index }),
];
/** A whole answer, as Claude streams it. */
function claudeStream({ texts, stop = "end_turn", think, usage = { input_tokens: 12, cache_creation_input_tokens: 0, cache_read_input_tokens: 900, output_tokens: 1, service_tier: "standard" }, used = { output_tokens: 42 } }: ClaudeStream): string[] {
  return [
    claudeStart(usage),
    ...(think ? block(0, { type: "thinking", thinking: "", signature: "" }, [...think.map((thinking) => ({ type: "thinking_delta", thinking })), { type: "signature_delta", signature: "c2ln" }]) : []),
    ...block(think ? 1 : 0, { type: "text", text: "" }, texts.map((text) => ({ type: "text_delta", text }))).toSpliced(1, 0, event({ type: "ping" })),
    event({ type: "message_delta", delta: { stop_reason: stop, stop_sequence: null, stop_details: null }, usage: used }), event({ type: "message_stop" }),
  ];
}

const words = ["Hi ", "Zoë. 👋", " Wie geht's?", "\n<decorum-no", "te>{\"want\":", "\"pay\"}"];
const claudeError = (type: string, message: string) => JSON.stringify({ type: "error", error: { type, message }, request_id: "req_01" });
const whole = (body: string, more: Partial<Answer> = {}): Answer => ({ status: 200, headers: sse, body: [{ text: body }], ...more });

/** What a server can do instead of answering, for every provider. `good` is an answer that works. */
const troubles = (errorOf: (status: number) => string, good: Answer): Answer[][] => [
  ...[400, 401, 403, 404, 413, 422].map((status) => [{ status, headers: plainJson, body: [{ text: errorOf(status) }] }]),
  ...[408, 409, 429, 500, 502, 503, 504, 529].map((status) => [{ after: 40, status, headers: plainJson, body: [{ text: errorOf(status) }] }, good]),
  Array.from({ length: 3 }, () => ({ status: 529, headers: plainJson, body: [{ text: errorOf(529) }] })),
  [{ status: 429, headers: { ...plainJson, "retry-after": "2" }, body: [{ text: errorOf(429) }] }, { status: 429, headers: { ...plainJson, "retry-after-ms": "150" }, body: [{ text: errorOf(429) }] }, good],
  [{ status: 429, headers: { ...plainJson, "retry-after": "Tue, 22 Dec 2026 15:00:03 GMT" }, body: [{ text: errorOf(429) }] }, good], [{ status: 503, headers: { "retry-after": "soon" } }, { status: 503, headers: { "retry-after": "0" } }, good],
  [{ status: 429, headers: { ...plainJson, "retry-after": "120" }, body: [{ text: errorOf(429) }] }, good],
  [{ status: 500, headers: { ...plainJson, "x-should-retry": "false" }, body: [{ text: errorOf(500) }] }], [{ status: 400, headers: { ...plainJson, "x-should-retry": "true" }, body: [{ text: errorOf(400) }] }, good],
  [{ offline: true }, { offline: true }, good], [{ offline: true }, { offline: true }, { offline: true }], [{ silent: true }, good], [{ silent: true }, { silent: true }, { silent: true }],
  [{ status: 502, headers: { "content-type": "text/html" }, body: [{ text: "<html>Bad gateway</html>" }] }, { status: 500, headers: {} }, { status: 500, headers: plainJson, body: [{ text: "{" }] }],
];

const claudeErrors: Readonly<Record<number, string>> = { 400: "invalid_request_error", 401: "authentication_error", 403: "permission_error", 404: "not_found_error", 413: "request_too_large", 429: "rate_limit_error", 500: "api_error", 529: "overloaded_error" };

function claudeCases(r: Random, much: number): Case[] {
  const options = {};
  const good = whole(claudeStream({ texts: words }).join(""));
  const message = (content: unknown[], stop_reason: string | null, usage: object = { input_tokens: 30, output_tokens: 4 }) =>
    whole(JSON.stringify({ model: "claude-opus-5-6", id: "msg_02", type: "message", role: "assistant", content, stop_reason, stop_sequence: null, usage }), { headers: plainJson });
  const said = (text: string) => ({ type: "text", text });
  const [first, ...rest] = claudeStream({ texts: words });
  const streams: string[] = [
    ...["end_turn", "refusal", "max_tokens", "stop_sequence", "tool_use", "pause_turn", "model_context_window_exceeded", null].map((stop) => claudeStream({ texts: words, stop }).join("")),
    claudeStream({ texts: [] }).join(""), claudeStream({ texts: ["", "Ok."], think: ["Hm. ", "They say hi."] }).join(""), claudeStream({ texts: ["Ok."], think: [] }).join(""),
    claudeStream({ texts: ["Ok."], usage: { input_tokens: 5, output_tokens: 1 }, used: { output_tokens: 7, input_tokens: 6, cache_read_input_tokens: 3, cache_creation_input_tokens: 2 } }).join(""),
    claudeStream({ texts: ["Ok."], usage: { input_tokens: 5, cache_read_input_tokens: null, cache_creation_input_tokens: null, output_tokens: 1 } }).join(""),
    // Another model takes over in the middle.
    [first, ...block(0, { type: "text", text: "" }, [{ type: "text_delta", text: "I can" }]), ...block(1, { type: "fallback", from: { model: "claude-opus-5-6" }, to: { model: "claude-haiku-5-5" }, trigger: { type: "refusal", category: null } }, []), ...block(2, { type: "text", text: "" }, [{ type: "text_delta", text: "Sure." }]), ...rest.slice(-2)].join(""),
    // The overload comes after the first words.
    [first, ...rest.slice(0, 4), event({ type: "error", error: { type: "overloaded_error", message: "Overloaded" } })].join(""), event({ type: "error", error: { type: "api_error", message: "Internal server error" } }),
    // It ends too early.
    [first, ...rest.slice(0, 4)].join(""), [first, ...rest.slice(0, -1)].join(""), [first, ...rest].join("").slice(0, -30), "", first!, rest.join(""),
    // Other ways to write the same stream.
    [first, ...rest].join("").replaceAll("\n", "\r\n"), [first, ...rest].join("").replaceAll("\n", "\r"), `: comment\n\n${[first, ...rest].join("").replaceAll("data: ", "data:")}`, [first, ...rest].join("").replaceAll(/^event: .*\n/gm, ""), `\ufeff${[first, ...rest].join("")}`,
    [first, event({ type: "something_new", x: 1 }), ...rest].join(""), [first, "event: content_block_delta\ndata: {\"type\":\n\n", ...rest].join(""), [first, "data: [DONE]\n\n", ...rest].join(""),
    [first, ...rest].join("").replaceAll("data: {\"type\":\"ping\"}", "data: {\"type\":\ndata: \"ping\"}"),
  ];
  const reply = (more: object, optionsToo: object = options) => ({ options: optionsToo, reply: prompt, counts: true, ...more });
  return cases("claude.call", [
    ...streams.map((body) => reply({ answers: [whole(body)] })),
    ...[{ model: "claude-haiku-5-5", thinking: false }, { effort: "max", maxTokens: 900 }].map((all) => reply({ answers: [good] }, all)),
    ...[[], [{ who: "person", text: "Hi" }], [{ who: "agent", text: "Hello." }, { who: "agent", text: "Hi." }]].map((messages) => ({ options, reply: { ...prompt, messages }, answers: [good] })),
    ...troubles((status) => claudeError(claudeErrors[status] ?? "api_error", `Error ${status}`), good).map((answers) => reply({ answers })),
    ...Array.from({ length: 4 * much }, () => reply({ answers: [{ after: r.below(900), status: 200, headers: sse, body: cut(claudeStream({ texts: words, ...(r.chance(0.5) && { think: ["你好 👍"] }) }).join(""), r, r.one([5, 40, 200]), r.one([0, 30])), ...(r.chance(0.3) && { breaks: true }) }] })),
    ...Array.from({ length: 2 * much }, () => { const body = cut(claudeStream({ texts: words }).join(""), r, 60); return reply({ answers: [{ status: 200, headers: sse, body: body.slice(0, r.below(body.length)), ...r.one([{ breaks: true }, { silent: true }, {}]) }], stops: 30_000 }); }),
    reply({ stops: 100, answers: [{ silent: true }] }), reply({ stops: 250, answers: [{ status: 200, headers: sse, body: claudeStream({ texts: words }).map((text) => ({ after: 40, text })) }] }), reply({ stops: 300, answers: [{ status: 529 }, good] }),
    ...exchanges.map((read) => ({ options, read, counts: true, answers: [message([said("Yes")], "end_turn")] })), { options: { model: "claude-haiku-5-5", effort: "medium", thinking: false, maxTokens: 50 }, watch: lookout, answers: [message([said("{\"gas\":true}")], "end_turn")] },
    ...[message([said("ye"), said("s")], "end_turn", { input_tokens: 9, cache_read_input_tokens: 2, cache_creation_input_tokens: 1, output_tokens: 3 }), message([{ type: "thinking", thinking: "no", signature: "s" }, said("yes")], "end_turn"), message([], "end_turn"), message([said("yes")], "max_tokens"), message([said("yes")], "refusal"), message([said("yes")], null)]
      .map((answer) => ({ options, read: exchanges[0], counts: true, answers: [answer] })),
    { options, watch: lookout, answers: [message([said("I can't tell.")], "end_turn")] }, { options, watch: lookout, answers: [message([said("{\"gas\":true}")], "refusal")] }, { options, read: exchanges[0], answers: [whole("not JSON", { headers: plainJson })] }, { options, read: exchanges[0], answers: [{ status: 529 }, { status: 529 }, { status: 529 }] },
  ]);
}

/** A whole answer in the format of OpenAI. `usage` is sent at the end, or with every chunk if `always` is set. */
function openAiStream({ texts, stop = "stop", usage, always = false, done = true, first = {} }: { texts: readonly (string | null)[]; stop?: string | null; usage?: object; always?: boolean; done?: boolean; first?: object }): string[] {
  const line = (choices: object[], more: object = {}) => `data: ${JSON.stringify({ id: "chatcmpl-1", object: "chat.completion.chunk", created: 1_797_951_600, model: "gpt-x", service_tier: "default", system_fingerprint: null, choices, ...more })}\n\n`;
  const all = always && usage ? { usage } : usage ? { usage: null } : {};
  return [
    line([{ index: 0, delta: { role: "assistant", content: "", refusal: null, ...first }, logprobs: null, finish_reason: null }], all),
    ...texts.map((content) => line([{ index: 0, delta: { content }, logprobs: null, finish_reason: null }], all)),
    line([{ index: 0, delta: {}, logprobs: null, finish_reason: stop }], all),
    ...(usage && !always ? [line([], { usage })] : []), ...(done ? ["data: [DONE]\n\n"] : []),
  ];
}

const openAiUsage = { prompt_tokens: 1200, completion_tokens: 30, total_tokens: 1230, prompt_tokens_details: { cached_tokens: 1024, audio_tokens: 0 }, completion_tokens_details: { reasoning_tokens: 10 } };
const googleUsage = { prompt_tokens: 12, completion_tokens: 6, total_tokens: 318, prompt_tokens_details: { cached_tokens: 5 } };

function openAiCases(r: Random, much: number): Case[] {
  const options = { model: "gpt-x" };
  const usage = openAiUsage;
  const good = whole(openAiStream({ texts: words, usage }).join(""));
  const message = (content: string | null, finish_reason: string | null = "stop", used: object | null = usage) =>
    whole(JSON.stringify({ id: "chatcmpl-2", object: "chat.completion", created: 1, model: "gpt-x", choices: [{ index: 0, message: { role: "assistant", content, refusal: null }, logprobs: null, finish_reason }], usage: used }), { headers: plainJson });
  const all = openAiStream({ texts: words, usage });
  const streams: string[] = [
    ...["stop", "content_filter", "length", "tool_calls", "function_call", null].map((stop) => openAiStream({ texts: words, stop, usage }).join("")),
    openAiStream({ texts: words }).join(""), openAiStream({ texts: [] }).join(""), openAiStream({ texts: ["", null, "Ok."] }).join(""), openAiStream({ texts: ["Ok."], first: { reasoning_content: "They say hi." } }).join(""),
    openAiStream({ texts: ["<thi", "nk>Hm.</th", "ink>\n\nOk."] }).join(""), openAiStream({ texts: ["<think>Hm."] }).join(""), openAiStream({ texts: ["Ok."], done: false }).join(""), openAiStream({ texts: words, usage: googleUsage, always: true }).join(""),
    [...openAiStream({ texts: ["Ok."], usage: googleUsage, always: true }).slice(0, 2), ...openAiStream({ texts: ["Ok."] }).slice(2)].join(""),
    openAiStream({ texts: ["Ok."], usage: { prompt_tokens: 12, completion_tokens: 6 } }).join(""), openAiStream({ texts: ["Ok."], usage: { prompt_tokens: 12, completion_tokens: 6, total_tokens: null, prompt_tokens_details: null } }).join(""), openAiStream({ texts: ["Ok."], usage: { prompt_tokens: 12, completion_tokens: 6, total_tokens: 15 } }).join(""),
    [...all.slice(0, 3), "data: {\"error\":{\"message\":\"The server had an error\",\"type\":\"server_error\",\"param\":null,\"code\":null}}\n\n"].join(""), "data: {\"error\":{\"message\":\"Overloaded\",\"code\":503}}\n\n", [...all.slice(0, 3), "event: error\ndata: {\"message\":\"Overloaded\"}\n\n"].join(""),
    all.slice(0, 3).join(""), all.join("").slice(0, -70), "", "data: [DONE]\n\n", all.join("").replaceAll("\n", "\r\n"), `: OPENROUTER PROCESSING\n\n${all.join("").replaceAll("data: ", "data:")}`, `\ufeff${all.join("")}`, [...all.slice(0, 2), "data: {\"id\":\n\n", ...all.slice(2)].join(""),
    [...all, ...openAiStream({ texts: ["More."] })].join(""), [all[0], "data: {\"id\":\"x\",\"choices\":[]}\n\n", ...all.slice(1)].join(""), all.join("").replaceAll("\"index\":0,\"delta\"", "\"index\":1,\"delta\""), all.join("").trimEnd(),
    [all[0], `data: ${JSON.stringify({ choices: [{ index: 0, delta: { content: "A" } }, { index: 1, delta: { content: "B" } }] })}\n\n`, ...all.slice(-3)].join(""),
  ];
  const reply = (more: object, optionsToo: object = options) => ({ options: optionsToo, reply: prompt, counts: true, ...more });
  return cases("openai.call", [
    ...streams.map((body) => reply({ answers: [whole(body)] })), reply({ counts: false, answers: [good] }), reply({ answers: [good] }, { model: "x/y", extra: { reasoning_effort: "low", temperature: 0.5, model: "other", stream: false } }),
    ...[[], [{ who: "person", text: "Hi" }], [{ who: "agent", text: "Hello." }, { who: "agent", text: "Hi." }]].map((messages) => ({ options, reply: { ...prompt, messages }, answers: [good] })),
    ...troubles((status) => JSON.stringify({ error: { message: `Error ${status}`, type: "x", param: null, code: null } }), good).map((answers) => reply({ answers })),
    ...Array.from({ length: 4 * much }, () => reply({ answers: [{ after: r.below(900), status: 200, headers: sse, body: cut(openAiStream({ texts: [...(r.chance(0.3) ? ["<think>你好</think> "] : []), ...words], usage, always: r.chance(0.5) }).join(""), r, r.one([5, 40, 200]), r.one([0, 30])), ...(r.chance(0.3) && { breaks: true }) }] })),
    ...Array.from({ length: 2 * much }, () => { const body = cut(all.join(""), r, 60); return reply({ answers: [{ status: 200, headers: sse, body: body.slice(0, r.below(body.length)), ...r.one([{ breaks: true }, { silent: true }, {}]) }], stops: 30_000 }); }),
    reply({ stops: 100, answers: [{ silent: true }] }), reply({ stops: 250, answers: [{ status: 200, headers: sse, body: all.map((text) => ({ after: 40, text })) }] }), reply({ stops: 300, answers: [{ status: 503 }, good] }),
    ...exchanges.map((read) => ({ options, read, counts: true, answers: [message("Yes")] })), { options: { model: "x", extra: { reasoning_effort: "none" } }, watch: lookout, answers: [message("{\"gas\":true}")] },
    ...[message("<think>no</think>yes"), message(null), message("yes", "length"), message("yes", "content_filter"), message("yes", null), message("yes", "stop", null), message("no", "stop", googleUsage), whole("{\"choices\":[]}", { headers: plainJson }), whole("{\"id\":\"x\"}", { headers: plainJson }), whole("not JSON", { headers: plainJson })]
      .map((answer) => ({ options, read: exchanges[0], counts: true, answers: [answer] })),
    { options, watch: lookout, answers: [message("I can't tell.")] }, { options, watch: lookout, answers: [message(null)] }, { options, read: exchanges[0], answers: [{ status: 503 }, { status: 503 }, { status: 503 }] },
  ]);
}

function geminiCases(): Case[] {
  const good = whole(openAiStream({ texts: words, usage: googleUsage, always: true }).join(""));
  const models = ["gemini-2.5-flash", "gemini-2.0-pro", "gemini-3-flash-preview", "gemini-3-pro", "gemini-3.0-flash", "gemini-3.6-flash", "gemini-3.7-flash-lite", "gemini-3.8-flash", "gemini-3.10-flash", "gemini-4-flash", "gemini-3", "gemini-flash-latest", "gemma-4"];
  const error = JSON.stringify([{ error: { code: 429, message: "You exceeded your current quota.", status: "RESOURCE_EXHAUSTED" } }]);
  return cases("gemini.call", [
    { options: {}, reply: prompt, counts: true, answers: [good] }, ...models.map((model) => ({ options: { model }, read: exchanges[0], answers: [{ status: 400 }] })), { options: { effort: "high", extra: { temperature: 1 } }, reply: prompt, answers: [good] }, { options: { effort: "none", extra: { reasoning_effort: "medium" } }, reply: prompt, answers: [good] },
    { options: {}, reply: prompt, answers: [{ status: 429, headers: plainJson, body: [{ text: error }] }, { status: 429, headers: plainJson, body: [{ text: error }] }, { status: 429, headers: plainJson, body: [{ text: error }] }] }, { options: { apiKey: "" }, reply: prompt, answers: [] },
  ]);
}

/* Several models, of which another one takes over if the first is slow or fails. */

interface Scripted {
  readonly watches?: boolean;
  /** What each call of this model does, in order. */
  readonly calls: readonly { readonly after?: number; readonly chunks?: readonly { readonly after?: number; readonly chunk: unknown }[]; readonly result?: unknown; readonly fails?: string; readonly silent?: true; readonly deaf?: true }[];
}
interface Falling {
  readonly options: Readonly<Record<string, number>>;
  /** Whether errors are reported. */
  readonly tells?: boolean;
  readonly models: readonly Scripted[];
  /** `at` counts from the start, and `stops` from there. `takes` is how many chunks are read before the stream is given up. */
  readonly asks: readonly { readonly at: number; readonly what: "reply" | "read" | "watch"; readonly stops?: number; readonly takes?: number }[];
}

async function fall({ fallback }: Frozen, world: World, { options, tells, models, asks }: Falling) {
  const events: object[] = [];
  const say = (event: object) => void events.push({ at: world.at, ...event });
  const made = models.map(({ watches, calls }, model) => {
    const left = [...calls];
    const begin = (what: string, signal: AbortSignal) => {
      const call = left.shift() ?? { fails: "the script has ended" };
      say({ calls: model, what });
      signal.addEventListener("abort", () => say({ stops: model }));
      const wait = (ms = 0) => Promise.race([world.after(ms), ...(call.deaf ? [] : [new Promise<never>((_, reject) => signal.addEventListener("abort", () => reject(new Error("it was aborted"))))])]);
      return { call, wait };
    };
    const single = (what: string) => async (_: unknown, signal: AbortSignal) => {
      const { call, wait } = begin(what, signal);
      await (call.silent ? wait(2 ** 40) : wait(call.after));
      if (call.fails !== undefined) throw new Error(call.fails);
      return call.result;
    };
    return {
      async *reply(_: unknown, signal: AbortSignal) {
        const { call, wait } = begin("reply", signal);
        await wait(call.after);
        for (const { after, chunk } of call.chunks ?? []) {
          if (after) await wait(after);
          yield chunk;
        }
        if (call.silent) await wait(2 ** 40);
        if (call.fails !== undefined) throw new Error(call.fails);
      },
      read: single("read"),
      ...(watches && { watch: single("watch") }),
    };
  });
  const model = fallback.fallback(made, { ...options, ...(tells && { onError: (error: Error, index: number) => say({ reports: index, error: error.message }) }) });
  await Promise.all(asks.map(async ({ at, what, stops, takes = Infinity }, ask) => {
    await world.after(at);
    const stop = new AbortController();
    if (stops !== undefined) setTimeout(() => stop.abort(new Error("no longer needed")), stops);
    try {
      let left = takes;
      if (model[what] === undefined) say({ ask, missing: what });
      else if (what !== "reply") say({ ask, result: await model[what]({}, stop.signal) });
      else {
        for await (const chunk of model.reply({}, stop.signal)) {
          say({ ask, chunk });
          if (--left === 0) break;
        }
        say({ ask, done: true });
      }
    } catch (error) {
      say({ ask, ...failure(error) });
    }
  }));
  return events;
}

function fallbackCases(r: Random, much: number): Case[] {
  const chunk = (text: string, after?: number) => ({ ...(after !== undefined && { after }), chunk: { kind: "text", text } });
  const quick = { after: 300, chunks: [chunk("A."), chunk("B.", 200)] }, slow = { after: 4000, chunks: [chunk("Late."), chunk("Later.", 500)] };
  const broken = { after: 100, fails: "overloaded" }, dead = { silent: true as const }, torn = { after: 100, chunks: [chunk("Half")], fails: "it broke off" }, empty = { after: 50 };
  const reply = (at: number, more: object = {}) => ({ at, what: "reply", ...more });
  const one = (...models: object[][]) => ({ options: {}, tells: true, models: models.map((calls) => ({ calls })), asks: [reply(0)] });
  const fixed: object[] = [
    { options: {}, models: [], asks: [] }, { options: {}, models: [{ watches: true, calls: [] }, { calls: [] }], asks: [] }, { options: {}, models: [{ watches: true, calls: [{ result: { shows: {} } }] }, { watches: true, calls: [] }], asks: [{ at: 0, what: "watch" }] },
    one([quick]), one([broken]), one([quick], [quick]), one([broken], [quick]), one([slow], [quick]), one([slow], [slow]), one([dead], [quick]), one([dead], [dead], [quick]), one([broken], [broken], [broken]), one([torn], [quick]), one([empty], [quick]), one([slow], [broken]), one([broken], [slow], [quick]), one([{ ...slow, after: 2500 }], [quick]),
    one([{ ...slow, after: 2499 }], [quick]), one([{ ...slow, after: 2800 }], [{ ...quick, after: 400 }]), one([{ ...slow, after: 2700 }], [{ ...quick, after: 200 }]), one([{ ...dead, deaf: true }], [quick]), one([{ after: 3000, fails: "at last" }], [{ after: 5000, chunks: [chunk("B")] }]), one([{ after: 2000, fails: "x" }], [{ after: 1000, fails: "y" }]),
    { ...one([quick]), tells: false }, { ...one([broken], [quick]), tells: false }, { ...one([slow], [quick]), options: { after: 100 } }, { ...one([dead], [quick]), asks: [reply(0, { stops: 1000 })] }, { ...one([dead], [quick]), asks: [reply(0, { stops: 2700 })] }, { ...one([quick], [quick]), asks: [reply(0, { stops: 400 })] }, { ...one([quick]), asks: [reply(0, { takes: 1 })] }, { ...one([broken], [quick]), asks: [reply(0, { stops: 0 })] },
    // A model that has failed rests, and is only called after the others.
    { ...one([broken, quick, quick], [quick, quick, quick]), asks: [reply(0), reply(5000), reply(40_000)] }, { ...one([slow, quick], [quick, slow]), asks: [reply(0), reply(10_000)] }, { ...one([slow, quick], [quick, slow]), options: { rest: 1000 }, asks: [reply(0), reply(10_000)] }, { ...one([broken, broken], [broken, broken]), asks: [reply(0), reply(1000)] }, { ...one([quick], [quick]), asks: [{ at: 0, what: "watch" }] },
    // The first model rests for 30 seconds, and it's back exactly then.
    ...[30_099, 30_100, 30_101].map((again) => ({ ...one([broken, quick], [quick, quick]), asks: [reply(0), reply(again)] })), ...[2500, 2501, 32_500].map((again) => ({ ...one([slow, quick, quick], [quick, quick, quick]), asks: [reply(0), reply(again)] })),
    { ...one([slow, quick, quick], [broken, quick]), asks: [reply(0), reply(9000)] }, { ...one([broken, quick, quick], [quick, broken, quick], [quick]), asks: [reply(0), reply(2000), reply(35_000)] }, { ...one([quick, quick], [quick]), asks: [reply(0), reply(100)] }, { ...one([dead, dead], [quick, quick]), asks: [reply(0), reply(1000)] },
    ...["yes", null].map((result) => ({ options: {}, tells: true, models: [{ calls: [{ after: 3000, result }] }, { calls: [{ after: 200, result: "no" }] }], asks: [{ at: 0, what: "read" }] })),
  ];
  const call = () => r.one<object>([quick, quick, slow, broken, dead, torn, empty, { after: r.below(4000), chunks: [chunk("C.")] }, { after: r.below(4000), fails: "z" }, { ...slow, deaf: true }]);
  const several = Array.from({ length: 25 * much }, () => ({
    options: { ...(r.chance(0.3) && { after: r.one([0, 100, 1000]) }), ...(r.chance(0.3) && { rest: r.one([0, 1000, 5000]) }) }, tells: true, models: Array.from({ length: 1 + r.below(3) }, () => ({ calls: Array.from({ length: 4 }, call) })),
    asks: Array.from({ length: 1 + r.below(4) }, () => reply(r.below(15_000), { stops: r.chance(0.2) ? r.below(5000) : 30_000, ...(r.chance(0.1) && { takes: 1 }) })),
  }));
  return cases("fallback.calls", [...fixed, ...several]);
}
