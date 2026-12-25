import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { frozenCopy } from "../places.ts";

/** Where the frozen TypeScript is, if no other folder is given. */
export const usual = frozenCopy;

/** The modules of the frozen TypeScript that make the recorded decisions. They have no types here, because the folder can be anywhere. */
export async function load(folder: string) {
  const from = (file: string): Promise<any> => import(pathToFileURL(resolve(folder, "typescript", file)).href);
  const names = [
    "claims", "claude", "clock", "config", "conversation", "core", "define", "delays", "evals", "explain", "fallback", "gemini", "kinds", "languages",
    "model", "openai", "players", "remote", "schema", "scripted", "stand-ins", "store", "test", "text", "transcript", "transfer",
  ] as const;
  const loaded = await Promise.all(names.map((name) => from(`src/${name}.ts`)));
  const src = Object.fromEntries(names.map((name, i) => [name, loaded[i]])) as Record<(typeof names)[number], any>;
  const library = (name: string) => from(`node_modules/${name}`);
  return {
    ...src,
    examples: await from("examples/index.ts"),
    projectSchema: JSON.parse(readFileSync(resolve(folder, "typescript/templates/decorum.schema.json"), "utf8")),
    Anthropic: (await library("@anthropic-ai/sdk/index.mjs")).default,
    OpenAI: (await library("openai/index.mjs")).default,
  };
}

export type Frozen = Awaited<ReturnType<typeof load>>;
