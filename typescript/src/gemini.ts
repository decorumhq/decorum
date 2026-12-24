import OpenAI from "openai";
import type { Model } from "./model.ts";
import { openai, type OpenAiOptions } from "./openai.ts";

/** The options of `gemini`. */
export interface GeminiOptions extends Pick<OpenAiOptions, "extra" | "onUsage"> {
  /** The default is `gemini-3.6-flash`. */
  readonly model?: string;
  /** By default, the key is read from `GEMINI_API_KEY` in the environment. */
  readonly apiKey?: string;
  /** How much the model thinks before it speaks. The default is the lowest setting that the model supports: `none`,
   * `minimal` or `low`. */
  readonly effort?: "none" | "minimal" | "low" | "medium" | "high";
}

/** A model from Google, called through Google's OpenAI-compatible API. */
export function gemini({ model = "gemini-3.6-flash", apiKey = process.env["GEMINI_API_KEY"], effort = least(model), extra, onUsage }: GeminiOptions = {}): Model {
  if (!apiKey) throw new Error(`${model} needs an API key. Set GEMINI_API_KEY`);
  const client = new OpenAI({ apiKey, baseURL: "https://generativelanguage.googleapis.com/v1beta/openai/" });
  return openai({ model, client, extra: { reasoning_effort: effort as "low", ...extra }, ...(onUsage && { onUsage }) });
}

/** The lowest effort that a Gemini model supports. From 3.8 on, that's `low`, and the model does think noticeably. */
const least = (model: string): GeminiOptions["effort"] & string => {
  if (model.startsWith("gemini-2")) return "none";
  return /^gemini-(3-|3\.[0-7]-)/.test(model) ? "minimal" : "low";
};
