import { agents } from "./agents.ts";
import { evals } from "./evals.ts";
import { kinds } from "./kinds.ts";
import type { Part } from "./lines.ts";
import { models } from "./models.ts";
import { providers } from "./providers.ts";
import { remote } from "./remote.ts";
import { text } from "./text.ts";

/** Each part becomes one file. */
export const parts: Readonly<Record<string, Part>> = { agents, kinds, text, models, providers, remote, evals };
