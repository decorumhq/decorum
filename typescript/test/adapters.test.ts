import assert from "node:assert/strict";
import { test } from "node:test";
import Anthropic from "@anthropic-ai/sdk";
import OpenAI from "openai";
import { claude } from "../src/claude.ts";
import { openai } from "../src/openai.ts";
import { chunksOf, Declined, readingOf, withoutThoughts } from "../src/index.ts";
import type { Chunk, Model, Request, Usage } from "../src/index.ts";

/* Tests the adapters with the providers' own SDKs and a fake server, so they need no API key and no network. */

const request: Request = {
  prompt: {
    system: "You are a test.",
    messages: [
      { who: "agent", text: "Hello." },
      { who: "person", text: "Hi, I'm Sam." },
    ],
    situation: "Now: nothing.",
  },
};

const collect = async (model: Model): Promise<Chunk[]> => {
  const chunks: Chunk[] = [];
  for await (const chunk of model.reply(request, new AbortController().signal)) chunks.push(chunk);
  return chunks;
};

const sse = (events: readonly (readonly [string | undefined, unknown])[]) =>
  new Response(
    events.map(([name, data]) => `${name ? `event: ${name}\n` : ""}data: ${typeof data === "string" ? data : JSON.stringify(data)}\n\n`).join(""),
    { headers: { "content-type": "text/event-stream" } },
  );

const fake = (reply: () => Response) => {
  const bodies: any[] = [];
  const fetch = async (_: unknown, init?: { body?: unknown }): Promise<Response> => {
    bodies.push(JSON.parse(String(init?.body)));
    return reply();
  };
  return { bodies, fetch: fetch as typeof globalThis.fetch };
};

const claudeStream = (stop: string, ...texts: string[]) => {
  const usage = { input_tokens: 1, output_tokens: 1 };
  return sse(
    [
      { type: "message_start", message: { id: "m", type: "message", role: "assistant", model: "x", content: [], stop_reason: null, stop_sequence: null, usage } },
      // The model thinks first. Its thinking block comes back empty, and is never said.
      { type: "content_block_start", index: 0, content_block: { type: "thinking", thinking: "", signature: "" } },
      { type: "content_block_delta", index: 0, delta: { type: "signature_delta", signature: "s" } },
      { type: "content_block_stop", index: 0 },
      { type: "content_block_start", index: 1, content_block: { type: "text", text: "" } },
      ...texts.map((text) => ({ type: "content_block_delta", index: 1, delta: { type: "text_delta", text } })),
      { type: "content_block_stop", index: 1 },
      { type: "message_delta", delta: { stop_reason: stop, stop_sequence: null }, usage },
      { type: "message_stop" },
    ].map((e) => [e.type, e] as const),
  );
};

test("claude: streams the words, then the note", async () => {
  const { bodies, fetch } = fake(() => claudeStream("end_turn", "Hi ", "Sam.\n<decorum-no", 'te>{"want":', '"pay"}'));
  const model = claude({ client: new Anthropic({ apiKey: "test", fetch }) });
  assert.deepEqual(await collect(model), [
    { kind: "text", text: "Hi " },
    { kind: "text", text: "Sam.\n" },
    { kind: "spoken" },
    { kind: "note", input: { want: "pay" } },
  ]);
  const [body] = bodies;
  assert.equal(body.model, "claude-opus-5-6");
  assert.deepEqual(body.output_config, { effort: "low" });
  assert.equal(body.fallbacks, "default");
  // The note isn't a tool call, because the text that a model writes before a tool call may come back empty.
  assert.equal(body.tools, undefined);
  assert.deepEqual(body.messages.map((m: any) => m.role), ["user", "assistant", "user"]);
  const last = body.messages.at(-1).content;
  assert.deepEqual(last.map((b: any) => [b.text, b.cache_control !== undefined]), [
    ["Hi, I'm Sam.", true],
    ["Now: nothing.", false],
  ]);
});

test("claude: a truncated answer is an error, and a refusal throws Declined", async () => {
  const cut = fake(() => claudeStream("max_tokens", 'Hi.<decorum-note>{"want":"pa'));
  await assert.rejects(collect(claude({ client: new Anthropic({ apiKey: "test", fetch: cut.fetch }) })), /cut off \(max_tokens\)/);
  const refused = fake(() => claudeStream("refusal", "Hi."));
  await assert.rejects(collect(claude({ client: new Anthropic({ apiKey: "test", fetch: refused.fetch }) })), Declined);
});

test("claude: reading a reply only sends the question and the reply, without the rest of the conversation", async () => {
  const { bodies, fetch } = fake(() =>
    Response.json({ id: "m", type: "message", role: "assistant", model: "x", content: [{ type: "text", text: "Yes" }], stop_reason: "end_turn", stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } }),
  );
  const model = claude({ client: new Anthropic({ apiKey: "test", fetch }) });
  assert.equal(await model.read({ question: "Pay 10?", reply: "gerne", without: [] }, new AbortController().signal), "yes");
  assert.equal(bodies[0].messages.length, 1);
  assert.match(bodies[0].messages[0].content, /"Pay 10\?"[\s\S]*"gerne"/);
});

const chunk = (delta: object, finish_reason: string | null = null) =>
  [undefined, { id: "c", object: "chat.completion.chunk", created: 0, model: "x", choices: [{ index: 0, delta, finish_reason }] }] as const;

test("openai: streams the words, then the note", async () => {
  const { bodies, fetch } = fake(() =>
    sse([
      chunk({ role: "assistant", content: "Hi " }),
      chunk({ content: "Sam.<decorum-note>" }),
      chunk({ content: '{"want":"pay"}' }),
      chunk({}, "stop"),
      [undefined, "[DONE]"],
    ]),
  );
  const model = openai({ model: "any", client: new OpenAI({ apiKey: "test", fetch }) });
  assert.deepEqual(await collect(model), [
    { kind: "text", text: "Hi " },
    { kind: "text", text: "Sam." },
    { kind: "spoken" },
    { kind: "note", input: { want: "pay" } },
  ]);
  // Some models require that user and assistant take turns, and that the user comes first.
  assert.deepEqual(bodies[0].messages.map((m: any) => m.role), ["system", "user", "assistant", "user"]);
  assert.equal(bodies[0].messages.at(-1).content, "Hi, I'm Sam.\n\nNow: nothing.");
  assert.equal(bodies[0].tools, undefined);
});

test("openai: an answer that ends too early is an error, and a refusal throws Declined", async () => {
  const ending = (reason: string | null) => {
    const { fetch } = fake(() => sse([chunk({ content: "Hi." }, reason), [undefined, "[DONE]"]]));
    return collect(openai({ model: "any", client: new OpenAI({ apiKey: "test", fetch }) }));
  };
  await assert.rejects(ending(null), /stopped before it was complete/);
  await assert.rejects(ending("length"), /cut off/);
  await assert.rejects(ending("content_filter"), Declined);
});

test("openai: tokens are counted once per answer, even if the provider reports them with every chunk", async () => {
  // Google sends the usage so far with every chunk, and counts thinking tokens only in the total.
  const chunk = (text: string, reason: string | null, written: number) => [undefined, {
    id: "c", object: "chat.completion.chunk", created: 0, model: "x", choices: [{ index: 0, delta: { content: text }, finish_reason: reason }],
    usage: { prompt_tokens: 12, completion_tokens: written, total_tokens: 12 + 300 + written, prompt_tokens_details: { cached_tokens: 5 } },
  }] as const;
  const { fetch } = fake(() => sse([chunk("One, ", null, 3), chunk("two.", null, 6), chunk("", "stop", 6), [undefined, "[DONE]"]]));
  const used: Usage[] = [];
  await collect(openai({ model: "any", client: new OpenAI({ apiKey: "test", fetch }), onUsage: (usage) => used.push(usage) }));
  assert.deepEqual(used, [{ model: "any", input: 7, cached: 5, written: 0, output: 306 }]);
});

test("openai: tokens are counted if the provider gives no total", async () => {
  const usage = { prompt_tokens: 12, completion_tokens: 6 };
  const { fetch } = fake(() => sse([chunk({ content: "Hi." }, "stop"), [undefined, { choices: [], usage }], [undefined, "[DONE]"]]));
  const used: Usage[] = [];
  await collect(openai({ model: "any", client: new OpenAI({ apiKey: "test", fetch }), onUsage: (usage) => used.push(usage) }));
  assert.deepEqual(used, [{ model: "any", input: 12, cached: 0, written: 0, output: 6 }]);
});

test("openai: a <think> block before an answer isn't said, and a yes after it is recognized", async () => {
  const thoughts = "<think>\nThey want a table.</think>\n\n";
  const { fetch } = fake(() => sse([...`${thoughts}Which day?`].map((content) => chunk({ content })).concat([chunk({}, "stop")])));
  const chunks = await collect(openai({ model: "any", client: new OpenAI({ apiKey: "test", fetch }) }));
  assert.equal(chunks.map((c) => (c.kind === "text" ? c.text : "")).join(""), "Which day?");
  assert.equal(readingOf(`${thoughts}yes`), "yes");
  assert.equal(readingOf(`${thoughts}no`), "no");
});

test("a <think> block is only removed at the start of a text, however the text is split into chunks", async () => {
  for (const [text, words] of [
    ["<think>a < b</think> Hi.", "Hi."],
    [" \n<think></think>Hi <think>there</think>.", "Hi <think>there</think>."],
    ["<thin", "<thin"],
    ["<thing> is a tag.", "<thing> is a tag."],
    ["<think>without an end", ""],
    ["", ""],
  ] as const) {
    for (let size = 1; size <= text.length + 1; size++) {
      let out = "";
      for await (const part of withoutThoughts(cutUp(text, size))) out += part;
      assert.equal(out, words, `${text} in pieces of ${size}`);
    }
  }
});

async function* cutUp(text: string, size: number) {
  for (let i = 0; i < text.length; i += size) yield text.slice(i, i + size);
}

test("a note is parsed even if the model ends it incorrectly", async () => {
  const note = async (text: string): Promise<Chunk | undefined> => {
    const all: Chunk[] = [];
    const stream = (async function* () { yield `Hi. <decorum-note>${text}`; })();
    for await (const chunk of chunksOf(stream)) all.push(chunk);
    return all.find((c) => c.kind === "note");
  };
  const fine = { kind: "note", input: { want: ["pay } {"], facts: [{ quote: 'a "b" }' }] } };
  const json = JSON.stringify(fine.input);
  for (const text of [json, `${json}</decorum-note>`, `${json}</decorum>`, `${json}}`, `${json}]}`, `\`\`\`json\n${json}\n\`\`\``, `\n${json}\n</decorum-note>\n`]) {
    assert.deepEqual(await note(text), fine, text);
  }
  // Text after the note may have been meant for the user, so `stray` reports it.
  assert.deepEqual(await note(`${json} And one more thing.`), { ...fine, stray: true });
  // If there are two notes, neither is parsed. Otherwise the second one would be lost without a warning.
  assert.deepEqual(await note(`{"want":["pay"]}\n{"wait":true}`), { kind: "note", input: `{"want":["pay"]}\n{"wait":true}` });
});

test("words and note are separated correctly, however the text is split into chunks", async () => {
  const cut = async (text: string, size: number) => {
    let words = "";
    const kinds: string[] = [];
    let note: unknown;
    let stray = false;
    for await (const chunk of chunksOf(cutUp(text, size))) {
      if (chunk.kind === "text") words += chunk.text;
      else kinds.push(chunk.kind);
      if (chunk.kind === "note") {
        note = chunk.input;
        stray = chunk.stray === true;
      }
    }
    return { words, kinds, note, stray };
  };
  const mark = "<decorum-note>";
  const cases: [text: string, words: string, note?: unknown, stray?: true][] = [
    ["Two < three, <no> and <decorum-not", "Two < three, <no> and <decorum-not"],
    ["In XML that is <note><to>Tove</to></note>.", "In XML that is <note><to>Tove</to></note>."],
    ["", ""],
    [`Sure.${mark}{"bye":"bye"}`, "Sure.", { bye: "bye" }],
    [`${mark}{"wait":true}</decorum-note>`, "", { wait: true }],
    [`Sure. <${mark}\n\`\`\`json\n{"facts":[{"value":"}${mark}"}]}\n\`\`\``, "Sure. <", { facts: [{ value: `}${mark}` }] }],
    [`Sure.\n\`\`\`json\n${mark}{"bye":"bye"}\n\`\`\``, "Sure.\n", { bye: "bye" }],
    [`Sure.\n\`\`\`\n${mark}\n{"bye":"bye"}${mark.replace("<", "</")}\n\`\`\``, "Sure.\n", { bye: "bye" }],
    ["Write `x`, or ```js\nx```", "Write `x`, or ```js\nx```"],
    [`Sure.${mark}{"bye":"bye"} Goodbye!`, "Sure.", { bye: "bye" }, true],
    [`${mark}{"bye":"bye"}\nGoodbye!`, "", { bye: "bye" }, true],
    [`Sure.${mark}nothing`, "Sure.", "nothing"],
    [`Sure.${mark}`, "Sure.", {}],
    [`Sure.${mark}\n</decorum-note>`, "Sure.", {}],
  ];
  for (const [text, words, note, stray = false] of cases) {
    for (let size = 1; size <= text.length + 1; size++) {
      const kinds = note === undefined ? [] : ["spoken", "note"];
      assert.deepEqual(await cut(text, size), { words, kinds, note, stray }, `${text} in pieces of ${size}`);
    }
  }
});
