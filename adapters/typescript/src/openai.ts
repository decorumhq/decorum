import OpenAI from "openai";
import type * as core from "./core/index.ts";
import { chunksOf, Declined, type Model, reader, turnsOf, type Usage, withoutThoughts } from "./model.ts";

/** The options of `openai`. */
export interface OpenAiOptions {
  readonly model: string;
  /** Your own client, for example with the `baseURL` of a compatible provider. The default is `new OpenAI()`. */
  readonly client?: OpenAI;
  /** Anything else you want in every request, such as `reasoning_effort`. */
  readonly extra?: Partial<OpenAI.ChatCompletionCreateParams>;
  /** Called with the tokens after every call, if the provider reports them. */
  readonly onUsage?: (usage: Usage) => void;
}

/** A model from any provider that supports the OpenAI chat completions API. */
export function openai({ model, client = new OpenAI(), extra = {}, onUsage }: OpenAiOptions): Model {
  const count = (usage: OpenAI.CompletionUsage | null | undefined): void => {
    if (!usage || !onUsage) return;
    const cached = usage.prompt_tokens_details?.cached_tokens ?? 0;
    // Google doesn't include thinking in `completion_tokens`, but it does in the total. Some providers send no total.
    const output = Math.max(usage.completion_tokens, (usage.total_tokens ?? 0) - usage.prompt_tokens);
    onUsage({ model, input: usage.prompt_tokens - cached, cached, written: 0, output });
  };
  const words = async function* (prompt: core.Prompt, signal: AbortSignal): AsyncGenerator<string> {
    const stream = await client.chat.completions.create(
      { ...extra, model, stream: true, ...(onUsage && { stream_options: { include_usage: true } }), messages: messagesOf(prompt) },
      { signal },
    );
    let reason: string | null = null;
    let used: OpenAI.CompletionUsage | null | undefined;
    try {
      for await (const { choices, usage } of stream) {
        // Some providers report the usage so far with every chunk, and others only once at the end.
        used = usage ?? used;
        const choice = choices[0];
        if (choice?.delta.content) yield choice.delta.content;
        reason = choice?.finish_reason ?? reason;
      }
    } finally {
      count(used);
    }
    if (reason === "content_filter") throw new Declined();
    if (reason === "length") throw new Error("the answer was cut off at the token limit");
    if (reason === null) throw new Error("the answer stopped before it was complete");
  };
  return {
    reply({ prompt }, signal) {
      return chunksOf(withoutThoughts(words(prompt, signal)));
    },

    ...reader(async (prompt, signal) => {
      const { choices, usage } = await client.chat.completions.create(
        { ...extra, model, stream: false, messages: [{ role: "user", content: prompt }] },
        { signal },
      );
      count(usage);
      return choices[0]?.finish_reason === "length" ? "" : choices[0]?.message.content ?? "";
    }),
  };
}

function messagesOf(prompt: core.Prompt): OpenAI.ChatCompletionMessageParam[] {
  return [
    { role: "system", content: prompt.system },
    ...turnsOf(prompt).map(({ role, texts }) => ({ role, content: texts.join("\n\n") })),
  ];
}
