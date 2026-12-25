import { setTimeout as wait } from "node:timers/promises";
import { changesBetween } from "./changes.ts";
import { Problem } from "./command.ts";
import { rootOf } from "./reasons.ts";
import type { Document } from "./settings.ts";
import type { Test } from "./tests.ts";

interface Live {
  readonly version: number;
  readonly document: Document;
}

interface Fault {
  readonly path: string;
  readonly message: string;
}

interface Refusal {
  readonly code: string;
  readonly message: string;
  readonly problems?: readonly Fault[];
}

interface Asked<T> {
  readonly body?: unknown;
  readonly headers?: Readonly<Record<string, string>>;
  /** What to return for a 404. Without this, a 404 is an error. */
  readonly missing?: T;
  /** Called with the cloud's message each time we have to ask again because tests are still running. */
  readonly onWait?: (refusal: Refusal) => void;
  /** Decides what to do about an error. A `Problem` is thrown, and any other value is returned as the result. With `undefined`, the
   * user gets the cloud's message as it is. */
  readonly refused?: (refusal: Refusal) => Problem | T | undefined | Promise<Problem | T | undefined>;
}

/** The tests that a new version has to pass before it goes live. */
interface Trying {
  readonly tests: readonly Test[];
  /** Called with the progress of the tests. */
  readonly onWait: (soFar: string) => void;
}

/** How long a request may take, in milliseconds. If there are tests to run, a response can take half a minute. */
const patience = 60_000;
/** How many times a request is tried if the cloud isn't available. Waiting for tests doesn't count. */
const mostTries = 12;

/** The part of the cloud's API that the command line needs. */
export class Cloud {
  readonly #url: string;
  readonly #key: string;
  /** Whether there has been a response from this URL, which means that it's right. */
  #found = false;

  constructor(url: string, key: string) {
    this.#url = url.replace(/\/+$/, "");
    this.#key = key;
  }

  /** Throws if the key belongs to a different project. Takes the project's id or name. */
  async expect(project: string): Promise<void> {
    const { id, name } = await this.#project();
    if (project !== id && project !== name) throw new Problem(`DECORUM_API_KEY is for the project ${name} (${id}), not ${project}. Nothing was sent.`);
  }

  async agent(name: string): Promise<Live | undefined> {
    return this.#ask<Live | undefined>("GET", `/v1/agents/${encodeURIComponent(name)}`, { missing: undefined });
  }

  async check(document: Document): Promise<void> {
    const { ok, problems } = await this.#ask<{ ok: boolean; problems: readonly Fault[] }>("POST", "/v1/agents/check", { body: document });
    if (!ok) throw new Problem("The cloud wouldn't accept this agent:", problems.map(inWords));
  }

  /** Adds tests to the ones that the agent has in the cloud. A test with the same name is replaced. */
  async putTests(name: string, tests: readonly Test[]): Promise<void> {
    await this.#ask("PUT", `/v1/agents/${encodeURIComponent(name)}/tests`, {
      body: { tests },
      refused: ({ message, problems = [] }) => new Problem(`The cloud didn't accept these evals as tests:${problems.length > 0 ? "" : ` ${message}`}`, problems.map(({ path, message }) => {
        const [, i, part] = /^tests\[(\d+)\]\.?(.*)$/.exec(path) ?? [];
        return i === undefined ? inWords({ path, message }) : `${JSON.stringify(tests[Number(i)]!.name)}: ${inWords({ path: part!, message })}`;
      })),
    });
  }

  /** Returns the names of the tests that an agent has in the cloud, but only of the newest 100. */
  async testsOf(name: string): Promise<string[]> {
    const { data } = await this.#ask<{ data: readonly { name: string }[] }>("GET", `/v1/tests?agent=${encodeURIComponent(name)}&limit=100`);
    return data.map((test) => test.name);
  }

  /** Makes a new version live, unless another version than `seen` is live by now. With `trying`, it only goes live if it passes all
   * tests that the agent has in the cloud. */
  async put(name: string, document: Document, seen: number, trying?: Trying): Promise<{ version: number; changed: boolean }> {
    return this.#ask("PUT", `/v1/agents/${encodeURIComponent(name)}`, {
      body: document, headers: { "if-version": String(seen), ...(trying && { "require-tests": "true" }) },
      // The first sentence has the progress. The rest explains how to send the request again.
      onWait: ({ message }) => trying?.onWait(message.split(". ")[0]!),
      refused: async ({ code, message, problems = [] }) => {
        if (code === "version_conflict") {
          // If the response to an earlier try got lost, the live version may be the one we sent.
          const live = await this.agent(name);
          if (live !== undefined && changesBetween(live.document, document).length === 0) return { version: live.version, changed: true };
          return new Problem(`Someone else deployed ${name} in the meantime, so nothing was changed. Run the command again to compare with their version.`);
        }
        if (code === "tests_failed") return new Problem(message, await this.#inTests(problems, trying!.tests));
        if (code === "tests_broken") return new Problem(`${message.split(". ")[0]}. Run the command again, or deploy without the tests: decorum-ai deploy --no-tests`, await this.#inTests(problems, trying!.tests));
        return undefined;
      },
    });
  }

  /** Returns the URL of the page in the console where you can talk to the agent. */
  async pageFor(name: string): Promise<string | undefined> {
    const pages = consoleOf(this.#url);
    return pages && `${pages}/${(await this.#project()).id}/agents/${encodeURIComponent(name)}/try`;
  }

  /** Describes what went wrong in each test, with a link to the conversation. */
  async #inTests(problems: readonly Fault[], tests: readonly Test[]): Promise<string[]> {
    const { id: project } = await this.#project();
    return Promise.all(problems.map(async ({ path, message }) => {
      const name = path.replace(/^tests\./, "");
      const [, why, run] = /^(.*) \((\w+)\)$/s.exec(message) ?? [];
      const strange = tests.some((test) => test.name === name) ? "" : " (not in your evals: it was created in the console, or you've renamed the eval)";
      const what = `${name}${strange}\n    ${why ?? message}`;
      if (run === undefined) return what;
      const { test } = await this.#ask<{ test: string }>("GET", `/v1/runs/${run}`);
      const pages = consoleOf(this.#url);
      return `${what}\n    ${pages === undefined ? `${this.#url}/v1/runs/${run}` : `${pages}/${project}/tests/${test}?run=${run}`}`;
    }));
  }

  #project(): Promise<{ id: string; name: string }> {
    return this.#ask("GET", "/v1/project");
  }

  async #ask<T>(method: string, path: string, asked: Asked<T> = {}, tries = 1): Promise<T> {
    const { body, headers, onWait, refused } = asked;
    const response = await fetch(new URL(path, this.#url), {
      method,
      headers: { authorization: `Bearer ${this.#key}`, ...(body !== undefined && { "content-type": "application/json" }), ...headers },
      ...(body !== undefined && { body: JSON.stringify(body) }),
      signal: AbortSignal.timeout(patience),
    }).catch((error: unknown) => {
      if (!this.#found) throw new Problem(`Can't reach ${this.#url}: ${rootOf(error)}.`);
      return Response.error(); // The connection broke. That usually passes, so it's tried again.
    });
    this.#found = true;
    if (response.status === 404 && "missing" in asked) return asked.missing as T;
    const answer = await response.json().catch(() => undefined) as { error?: Refusal } | undefined;
    if (response.ok && answer !== undefined) return answer as T;
    const { error } = answer ?? {};
    // The cloud's load balancer responds with 502 or 504 if a server has just gone away.
    if ([0, 502, 503, 504].includes(response.status)) {
      const again = Number(response.headers.get("retry-after")) || 5;
      // The cloud ends every test at some point, so we can wait for them without a limit.
      if (error?.code === "tests_running") onWait?.(error);
      else if (tries === mostTries) throw new Problem("The cloud isn't available right now. Try again in a few minutes.");
      else if (tries === 1) console.log("The cloud isn't available right now. Trying again …");
      await wait(again * 1000);
      return this.#ask(method, path, asked, error?.code === "tests_running" ? tries : tries + 1);
    }
    if (error === undefined) throw new Problem(`The response from ${this.#url} didn't come from Decorum Cloud (status ${response.status}). Check DECORUM_API_URL.`);
    const instead = await refused?.(error) ?? new Problem(`The cloud says: ${error.message}`, error.problems?.map(inWords));
    if (instead instanceof Problem) throw instead;
    return instead;
  }
}

/** Returns the URL of the console for an API, or `undefined` if the API's host doesn't start with `api.`. */
export function consoleOf(api: string): string | undefined {
  const { origin, host } = new URL(api);
  return host.startsWith("api.") ? origin.replace("//api.", "//app.") : undefined;
}

const inWords = ({ path, message }: Fault): string => (path === "" || message.startsWith(path) ? message : `${path}: ${message}`);

export function cloudFromEnv(): Cloud {
  const { DECORUM_API_KEY: key, DECORUM_API_URL: url } = process.env;
  if (!key) throw new Problem("Set DECORUM_API_KEY, for example in .env. You can create a key for your project at https://app.decorumhq.com.");
  const at = url || "https://api.decorumhq.com";
  if (!URL.canParse(at)) throw new Problem(`DECORUM_API_URL isn't a valid URL: ${at}`);
  return new Cloud(at, key);
}
