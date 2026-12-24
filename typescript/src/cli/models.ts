import { existsSync } from "node:fs";
import { extname, isAbsolute, resolve } from "node:path";
import type { Model, Usage } from "../model.ts";
import { Problem } from "./command.ts";
import { moduleAt } from "./project.ts";
import { whyNoAnswer } from "./reasons.ts";
import type { Settings } from "./settings.ts";

export interface Models {
  readonly name: string;
  readonly model: Model;
  /** A smaller model that reads whether a reply is a yes. */
  readonly reader?: Model;
}

export interface ModelOptions {
  readonly effort?: string | undefined;
  readonly onUsage?: ((usage: Usage) => void) | undefined;
}

/** The models to use if none are set. The first line whose key is in the environment applies. */
const usual = [
  { key: "ANTHROPIC_API_KEY", model: "claude-opus-5-6", reader: "claude-haiku-5-5" },
  { key: "GEMINI_API_KEY", model: "gemini-3.6-flash", reader: "gemini-3.5-flash-lite" },
  { key: "OPENAI_API_KEY", model: "gpt-6.1-terra", reader: "gpt-6-luna" },
];

/**
 * Picks the models. `DECORUM_MODEL` sets the main model, `DECORUM_READER` a smaller one that reads whether a reply is a yes, and
 * `DECORUM_EFFORT` how much the main model can think. If they aren't set, the settings in `decorum.json` apply, and then the
 * defaults for the API key that's set.
 */
export async function modelsFromEnv(settings: Settings["model"] = {}, onUsage?: ModelOptions["onUsage"]): Promise<Models> {
  const { DECORUM_MODEL, DECORUM_READER, DECORUM_EFFORT } = process.env;
  const named = DECORUM_MODEL || settings.reply;
  const found = named ? undefined : usual.find(({ key }) => process.env[key]);
  const name = named || found?.model;
  if (name === undefined) {
    throw new Problem("There's no API key for a model yet. Set ANTHROPIC_API_KEY, GEMINI_API_KEY or OPENAI_API_KEY, or add one of them to .env. For Claude, you can also run `ant auth login` and set DECORUM_MODEL=claude-opus-5-6.");
  }
  const reader = DECORUM_READER || settings.read || found?.reader;
  return {
    name,
    model: await modelNamed(name, { effort: DECORUM_EFFORT || settings.effort, onUsage }),
    ...(reader !== undefined && { reader: await modelNamed(reader, { onUsage }) }),
  };
}

/**
 * Returns the model with this name. Names that start with `claude` go to Anthropic, names that start with `gemini` go to Google,
 * and all others use the OpenAI API. `OPENAI_BASE_URL` can point to any provider with that API. A path like `./model.ts` is a file
 * whose default export is a model of your own.
 */
export async function modelNamed(name: string, { effort, onUsage }: ModelOptions = {}): Promise<Model> {
  const more = { ...(onUsage && { onUsage }) };
  if ((isAbsolute(name) || /^\.{1,2}[/\\]/.test(name)) && extname(name) !== "") return ownModel(name);
  if (name.startsWith("claude")) {
    const { claude } = await adapter(name, "@anthropic-ai/sdk", () => import("../claude.ts"));
    // The small model is normally the reader, which only has to answer with one word, so it doesn't need to think.
    return claude({ model: name, ...(effort ? { effort: effort as "low" } : name.includes("haiku") && { thinking: false }), ...more });
  }
  if (name.startsWith("gemini")) {
    const { gemini } = await adapter(name, "openai", () => import("../gemini.ts"));
    keyFor(name, "GEMINI_API_KEY");
    return gemini({ model: name, ...(effort && { effort: effort as "low" }), ...more });
  }
  const { openai } = await adapter(name, "openai", () => import("../openai.ts"));
  keyFor(name, "OPENAI_API_KEY");
  // The user is waiting, so the default is low. It's only set for OpenAI's own models, because others may not know this field.
  const thinks = effort ?? (name.startsWith("gpt-6") ? "low" : undefined);
  return openai({ model: name, ...(thinks !== undefined && { extra: { reasoning_effort: thinks as "low" } }), ...more });
}

async function ownModel(path: string): Promise<Model> {
  if (!existsSync(path)) throw new Problem(`The model file ${path} doesn't exist.`);
  const { default: made } = await moduleAt(resolve(path));
  const model = (typeof made === "function" ? await made() : made) as Model | undefined;
  if (typeof model?.reply !== "function") throw new Problem(`The default export of ${path} must be a model, or a function that returns one.`);
  return model;
}

/** Loads the adapter for a provider. The providers' packages aren't installed with this one, because hardly any project needs
 * both of them. */
async function adapter<T>(name: string, needed: string, get: () => Promise<T>): Promise<T> {
  try {
    return await get();
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ERR_MODULE_NOT_FOUND") throw error;
    throw new Problem(`${name} needs a package that isn't installed. Run: npm install ${needed}`);
  }
}

/** Throws if there's no key for a model. Otherwise users would only notice it in the first call, or the key of one provider would
 * be sent to another. */
function keyFor(name: string, variable: string): void {
  if (!process.env[variable]) throw new Problem(`${name} needs an API key. Set ${variable}, or choose another model with DECORUM_MODEL.`);
}

/** Makes a short call to the model. If it can't be reached, the user gets a single error right away, and not one in every
 * conversation. */
export async function checkKey(model: Model): Promise<void> {
  const prompt = { system: "Answer with one word.", messages: [], situation: "Say hello." };
  try {
    for await (const _ of model.reply({ prompt }, new AbortController().signal));
  } catch (error) {
    throw new Problem(whyNoAnswer(error));
  }
}
