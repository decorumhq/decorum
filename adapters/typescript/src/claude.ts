import Anthropic from "@anthropic-ai/sdk";
import type * as core from "./core/index.ts";
import { chunksOf, Declined, type Model, reader, turnsOf, type Usage } from "./model.ts";

type Params = Anthropic.Beta.MessageCreateParamsStreaming;

/** The options of `claude`. */
export interface ClaudeOptions {
  /** The default is `claude-opus-5-6`. The model has to accept `effort`, which some older ones don't. */
  readonly model?: string;
  /** How much the model thinks before it speaks. The default is `low`, because the user is waiting. */
  readonly effort?: "low" | "medium" | "high" | "xhigh" | "max";
  /** `false` turns thinking off, on models that allow it, such as `claude-haiku-5-5`. */
  readonly thinking?: false;
  /** The maximum number of output tokens for one call. The default is 4096. A reply that is cut off counts as an
   * error. */
  readonly maxTokens?: number;
  /** Your own client. By default, the credentials come from the environment. */
  readonly client?: Anthropic;
  /** Called with the tokens after every call that finishes. */
  readonly onUsage?: (usage: Usage) => void;
}

/** A model that calls Claude through the official SDK. */
export function claude(options: ClaudeOptions = {}): Model {
  const { model = "claude-opus-5-6", effort = "low", thinking, maxTokens = 4096 } = options;
  const client = options.client ?? new Anthropic();
  const base = {
    model,
    max_tokens: maxTokens,
    output_config: { effort },
    ...(thinking === false ? { thinking: { type: "disabled" as const } } : {}),
    // If a safety check declines a request, the API can try another model within the same call.
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default" as const,
  };
  const count = (usage: Anthropic.Beta.BetaUsage): void => options.onUsage?.({
    model,
    input: usage.input_tokens,
    cached: usage.cache_read_input_tokens ?? 0,
    written: usage.cache_creation_input_tokens ?? 0,
    output: usage.output_tokens,
  });
  // The model gets no tools, because the text it writes before a tool call can come back empty or shortened, and that's
  // the text the user hears. Plain text is streamed exactly as it was written.
  const words = async function* (prompt: core.Prompt, signal: AbortSignal): AsyncGenerator<string> {
    const stream = client.beta.messages.stream(
      {
        ...base,
        system: [{ type: "text", text: prompt.system, cache_control: { type: "ephemeral" } }],
        messages: messagesOf(prompt),
      },
      { signal },
    );
    for await (const event of stream) {
      if (event.type === "content_block_delta" && event.delta.type === "text_delta") yield event.delta.text;
    }
    const { stop_reason: reason, usage } = await stream.finalMessage();
    count(usage);
    if (reason === "refusal") throw new Declined();
    if (reason !== "end_turn") throw new Error(`the answer was cut off (${reason})`);
  };
  return {
    reply({ prompt }, signal) {
      return chunksOf(words(prompt, signal));
    },

    ...reader(async (prompt, signal) => {
      const { stop_reason, content, usage } = await client.beta.messages.create(
        { ...base, messages: [{ role: "user", content: prompt }] },
        { signal },
      );
      count(usage);
      return stop_reason === "end_turn" ? content.map((block) => (block.type === "text" ? block.text : "")).join("") : "";
    }),
  };
}

/**
 * The conversation so far, followed by the situation. Everything before the situation is marked for the cache. The
 * situation comes after that mark, because it's different on every call.
 */
function messagesOf(prompt: core.Prompt): Params["messages"] {
  const messages = turnsOf(prompt).map(({ role, texts }) => ({
    role,
    content: texts.map((text): Anthropic.Beta.BetaTextBlockParam => ({ type: "text", text })),
  }));
  const before = messages.flatMap(({ content }) => content).at(-2);
  if (before !== undefined) before.cache_control = { type: "ephemeral" };
  return messages;
}
