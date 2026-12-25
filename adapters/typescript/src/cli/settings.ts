import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { AgentConfig } from "../config.ts";
import type { Words } from "../languages.ts";
import { faults, type Schema } from "../schema.ts";
import { Problem } from "./command.ts";

/** The contents of a decorum.json. Everything but the first three fields is sent to the cloud as it is. */
export interface Settings {
  readonly $schema?: string;
  /** The name of the agent in the cloud. */
  readonly name?: string;
  /** The file with the agent. */
  readonly agent?: string;
  readonly tools?: { readonly url: string; readonly headers?: Readonly<Record<string, string>> };
  readonly model?: { readonly reply?: string; readonly read?: string; readonly fallback?: readonly string[]; readonly effort?: "low" | "medium" | "high" };
  readonly voice?: {
    readonly provider?: "ElevenLabs" | "Google" | "Amazon";
    readonly id?: string;
    readonly speed?: number;
    readonly hints?: readonly string[];
    readonly interruptible?: boolean;
    readonly interruptOpening?: boolean;
    readonly sensitivity?: "low" | "medium" | "high";
  };
  readonly start?: { readonly url: string; readonly onFailure?: "start" | "voicemail" | "decline" };
  readonly limits?: {
    readonly callMinutes?: number;
    readonly chatHours?: number;
    readonly chatMessages?: number;
    readonly chatIdleMinutes?: number;
    readonly messageLength?: number;
    readonly closing?: Words;
  };
  readonly timeZone?: string;
  readonly voicemail?: { readonly greeting: Words; readonly maxSeconds?: number; readonly transcribe?: boolean };
  readonly keepDays?: number;
  readonly labels?: Readonly<Record<string, string>>;
}

/** An agent with the settings that the cloud needs to run it. */
export type Document = Omit<Settings, "$schema" | "name" | "agent"> & { readonly agent: AgentConfig };

const schema = JSON.parse(readFileSync(new URL("../../templates/decorum.schema.json", import.meta.url), "utf8")) as Schema;

/** Reads and checks the settings of the project in this folder. Without a decorum.json, they're empty. */
export function settingsIn(folder: string): Settings {
  const file = join(folder, "decorum.json");
  if (!existsSync(file)) return {};
  let settings: unknown;
  try {
    settings = JSON.parse(readFileSync(file, "utf8"));
  } catch (error) {
    throw new Problem(`decorum.json isn't valid JSON: ${(error as Error).message}.`);
  }
  const wrong = faults(schema, settings, "decorum.json").map((fault) => fault.replace(/^decorum\.json\./, ""));
  const { timeZone } = settings as Settings;
  if (wrong.length === 0 && timeZone !== undefined && !isTimeZone(timeZone)) wrong.push(`timeZone must be a time zone like America/New_York, but is ${JSON.stringify(timeZone)}`);
  if (wrong.length > 0) throw new Problem("There are problems in decorum.json:", wrong);
  return settings as Settings;
}

function isTimeZone(name: string): boolean {
  try {
    new Intl.DateTimeFormat("en", { timeZone: name });
    return true;
  } catch {
    return false;
  }
}

export const documentOf = (agent: AgentConfig, { $schema: _, name: __, agent: ___, ...rest }: Settings): Document => ({ agent, ...rest });
