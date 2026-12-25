import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer, type IncomingMessage } from "node:http";
import type { AddressInfo } from "node:net";
import { after, mock, test } from "node:test";
import { consoleOf } from "../src/cli/cloud.ts";
import deploy from "../src/cli/deploy.ts";
import { decorum, library, type Outcome, project, put } from "./project.ts";

/* Tests `decorum-ai deploy` with a fake cloud. */

interface Stored {
  version: number;
  document: Record<string, unknown>;
}

class Cloud {
  readonly agents = new Map<string, Stored>();
  readonly requests: string[] = [];
  /** Called before a PUT is handled. Tests use it to simulate a deploy by someone else in the meantime. */
  meanwhile: () => void = () => {};
  /** The problems that it reports for a document. */
  problems: { path: string; message: string }[] = [];
  /** The tests that were sent last. */
  tests: { name: string }[] = [];
  /** The names of the tests that were created in the console. */
  made: string[] = [];
  /** Requests that are carried out, but get no response because the connection breaks. */
  readonly broken: string[] = [];
  /** The errors that it returns before it accepts an agent, one per request. */
  readonly before: [status: number, code: string, message: string, problems?: { path: string; message: string }[]][] = [];

  answer({ method, url, headers }: IncomingMessage, body: string): [number, unknown] {
    this.requests.push(`${method} ${url}${headers["require-tests"] === "true" ? " with tests" : ""}`);
    const error = (status: number, code: string, message: string, more = {}): [number, unknown] => [status, { error: { code, message, ...more } }];
    if (headers.authorization !== "Bearer dsk_1") return error(401, "unauthorized", "This key is not valid.");
    if (url === "/v1/project") return [200, { id: "prj1", name: "Inns" }];
    if (url === "/v1/agents/check") return [200, { ok: this.problems.length === 0, problems: this.problems }];
    if (url === "/v1/tests?agent=inn&limit=100") return [200, { data: [...this.tests, ...this.made.map((name) => ({ name }))], next: null }];
    if (url!.startsWith("/v1/runs/")) return [200, { id: url!.slice("/v1/runs/".length), test: "test7" }];
    if (url!.endsWith("/tests")) {
      ({ tests: this.tests } = JSON.parse(body) as { tests: { name: string }[] });
      const twice = this.tests.findIndex(({ name }, i) => this.tests.findIndex((other) => other.name === name) !== i);
      return twice === -1 ? [200, { data: this.tests }] : error(422, "invalid", "Something in the request is not right.", { problems: [{ path: `tests[${twice}].name`, message: "is the name of another one in this list" }] });
    }
    const name = decodeURIComponent(url!.slice("/v1/agents/".length));
    if (method === "GET") {
      const found = this.agents.get(name);
      return found === undefined ? error(404, "not_found", "There is no such agent.") : [200, { name, ...found }];
    }
    const next = this.before.shift();
    if (next !== undefined) return error(next[0], next[1], next[2], { problems: next[3] });
    this.meanwhile();
    if (this.problems.length > 0) return error(400, "invalid", "The document is not right.", { problems: this.problems });
    const before = this.agents.get(name);
    if (Number(headers["if-version"]) !== (before?.version ?? 0)) return error(412, "version_conflict", "Fetch the agent again.");
    const document = JSON.parse(body) as Stored["document"];
    const changed = JSON.stringify(document) !== JSON.stringify(before?.document);
    const version = (before?.version ?? 0) + (changed ? 1 : 0);
    this.agents.set(name, { version, document });
    return [200, { name, version, hash: "h", changed, stale: false }];
  }
}

const cloud = new Cloud();
const server = createServer(async (request, response) => {
  let body = "";
  for await (const chunk of request) body += chunk;
  const [status, answer] = cloud.answer(request, body);
  const breaks = cloud.broken.indexOf(`${request.method} ${request.url}`);
  if (breaks !== -1) {
    cloud.broken.splice(breaks, 1);
    return void request.socket.destroy();
  }
  response.writeHead(status, { "content-type": "application/json", ...(status >= 500 && { "retry-after": "0.01" }) }).end(JSON.stringify(answer));
}).listen(0, "127.0.0.1");
await once(server, "listening");
after(() => server.close());

const agent = (guests: string, more = ""): string => `
import { act, agent, ask, number } from ${library};
const guests = ask(${JSON.stringify(guests)}, { as: number });
const book = act("book a table", { needs: { guests }, confirm: "A table for {guests}. Shall I?", do: () => {}, done: "Done." });
export default agent({ role: "You are Robin.", opening: "Hello.", can: { book }, knows: { menu: "Vegan every night."${more} } });`;
const address = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
const settings = { $schema: "https://decorumhq.com/schema/decorum.json", name: "inn", tools: { url: "https://inn.example/tools" }, voice: { hints: ["Lakeside"] } };

test("deploy sends the agent and its settings, and lists what has changed", async () => {
  const folder = project({ "agent.ts": agent("how many guests"), "decorum.json": settings, ".env": "DECORUM_API_KEY=dsk_1\n" });
  const run = (args: string, env = {}): Promise<Outcome> => decorum(folder, args, { DECORUM_API_URL: address, ...env });
  const lines = ({ out }: Outcome): string[] => out.trim().split("\n");

  assert.deepEqual(lines(await run("deploy --check")), ["✓ The cloud would accept inn.", "", "What would change:", "  inn is new, with 2 facts and 1 text"]);
  assert.equal(cloud.agents.size, 0);

  assert.match((await run("deploy")).out, /^✓ Version 1 of inn is live\..+\nIt wasn't tested, because there are no evals that can run in the cloud\.\n/);
  const { document } = cloud.agents.get("inn")!;
  assert.deepEqual(Object.keys(document), ["agent", "tools", "voice"]);
  assert.equal((document["agent"] as { facts: { book: { confirm: string } } }).facts.book.confirm, "A table for {guests}. Shall I?");
  assert.deepEqual(lines(await run("deploy")), ["✓ Nothing has changed, so version 1 of inn stays live."]);

  put(folder, "agent.ts", agent("how many people", ', dogs: "On the terrace."'));
  put(folder, "decorum.json", { ...settings, voice: undefined, limits: { callMinutes: 10 } });
  const changed = await run("deploy --project Inns");
  assert.match(changed.out, /^✓ Version 2 of inn is live\./);
  assert.deepEqual(lines(changed).slice(3), [
    "What changed:",
    '  changed  guests.ask: "how many people" (was "how many guests")',
    '  added    dogs, a text: "On the terrace."',
    '  changed  voice: no longer set (was {"hints":["Lakeside"]})',
    '  changed  limits: {"callMinutes":10} (not set before)',
  ]);

  put(folder, "agent.ts", agent("how many people").replace("menu:", 'dogs: "On the terrace.", menu:'));
  assert.deepEqual(lines(await run("deploy --check")).slice(2), ["What would change:", "  changed  the order of the facts and texts"]);

  const failed = async (args: string, env = {}): Promise<string> => {
    const { code, err } = await run(args, env);
    assert.equal(code, 1);
    return err.trim();
  };
  cloud.requests.length = 0;
  assert.equal(await failed("deploy --project Bakeries"), "✗ DECORUM_API_KEY is for the project Inns (prj1), not Bakeries. Nothing was sent.");
  assert.deepEqual(cloud.requests, ["GET /v1/project"]);
  assert.equal(await failed("deploy", { DECORUM_API_KEY: "dsk_2" }), "✗ The cloud says: This key is not valid.");
  assert.match(await failed("deploy", { DECORUM_API_URL: "http://127.0.0.1:9" }), /^✗ Can't reach http:\/\/127\.0\.0\.1:9: .+\.$/);

  put(folder, "agent.ts", agent("how many"));
  cloud.meanwhile = () => cloud.agents.set("inn", { version: 3, document });
  assert.match(await failed("deploy"), /^✗ Someone else deployed inn in the meantime, so nothing was changed\./);
  cloud.meanwhile = () => {};
  cloud.agents.set("inn", { version: 3, document });
  cloud.problems = [{ path: "limits.closing", message: "is missing in de" }];
  assert.equal(await failed("deploy --check"), "✗ The cloud wouldn't accept this agent:\n  - limits.closing: is missing in de");
  assert.equal(await failed("deploy"), "✗ The cloud says: The document is not right.\n  - limits.closing: is missing in de");
});

test("nothing is sent if the agent can't run in the cloud", async () => {
  const folder = project({ "agent.ts": agent("how many guests"), "decorum.json": {} });
  const { code, err } = await decorum(folder, "deploy");
  assert.equal(code, 1);
  assert.match(err, /^✗ The agent can't run in the cloud yet:\n {2}- book runs your own code, so the cloud needs an address to call\. Run a server with serve\(\) .+\n {2}- the agent has no name yet\. Add one to decorum\.json: "name": "front-desk"\n$/);
  put(folder, "decorum.json", settings);
  assert.match((await decorum(folder, "deploy")).err, /^✗ Set DECORUM_API_KEY, for example in \.env\./);
});

const evals = (more = ""): string => `
import { choices, worded } from ${library};
export const today = "2026-12-22";
export default [
  { name: "books", person: ["For four", { press: true }], tools: [{ tool: "book" }], holds: [{ done: "book", values: { guests: 4 } }] },
  { name: "is brief", person: "You are in a hurry.", tools: [], judge: ["The assistant was brief."] },
  { name: "checks", person: "You are Ann.", tools: [], check() {} },
  { name: "waits", person: [() => {}], tools: [], holds: [{ ends: "person" }] },
  { name: "breaks", person: "You are Ann.", agent: () => {}, holds: [{ notDone: "book" }] },
  { name: "asks our code", person: "You are Ann.", holds: [{ notDone: "book" }] },
  { name: "wants nothing", person: "You are Ann.", tools: [] },
  { name: "sees a list", person: "You are Ann.", tools: [], given: { shown: choices(["a", "b"], (x) => x) }, judge: ["The assistant was brief."] },
  { name: "is told a price", person: [{ tell: { price: worded(5, "$5") } }], tools: [], judge: ["The assistant was brief."] },${more}
];`;

test("evals without functions run as tests in the cloud, and the agent only goes live if they pass", async () => {
  cloud.agents.clear();
  cloud.problems = [];
  cloud.made = ["Greets (briefly)"];
  const folder = project({ "agent.ts": agent("how many guests"), "evals.ts": evals(), "decorum.json": settings, ".env": "DECORUM_API_KEY=dsk_1\n" });
  const run = (args: string, env = {}): Promise<Outcome> => decorum(folder, args, { DECORUM_API_URL: address, ...env });
  const others = `
These evals only run on your computer:
  checks: its check is a function. Use holds instead
  waits: its person contains a function
  breaks: it has its own agent
  asks our code: it has no tools with answers for the agent's lookups and acts
  wants nothing: it has no holds and no judge
  sees a list: it uses choices or worded, which only work in your own program
  is told a price: it uses choices or worded, which only work in your own program
`;
  assert.equal((await run("deploy --check")).out, `✓ The cloud would accept inn.

What would change:
  inn is new, with 2 facts and 1 text

Tests that would run first:
  books
  is brief
  Greets (briefly) (only in the cloud)
${others}`);

  cloud.requests.length = 0;
  cloud.before.push(
    [503, "unavailable", "Not now."],
    [502, "", ""],
    [503, "tests_running", "0 of 3 tests are over. Send the same request again to hear about the others."],
    [503, "tests_running", "0 of 3 tests are over. Send the same request again to hear about the others."],
    [503, "tests_running", "2 of 3 tests are over. Send the same request again to hear about the others."],
  );
  const { code, out } = await run("deploy");
  assert.equal(out, `Running 3 tests for inn in the cloud. This can take a few minutes.
Not from your evals, only in the cloud: Greets (briefly).
The cloud isn't available right now. Trying again …
  0 of 3 tests are over
  2 of 3 tests are over
✓ All tests passed.
✓ Version 1 of inn is live. Conversations already in progress stay on the version they started with.

What changed:
  inn is new, with 2 facts and 1 text
${others}`);
  assert.equal(code, 0);
  assert.deepEqual(cloud.requests, ["GET /v1/agents/inn", "GET /v1/tests?agent=inn&limit=100", "PUT /v1/agents/inn/tests", ...Array<string>(6).fill("PUT /v1/agents/inn with tests")]);
  assert.deepEqual(cloud.tests, [
    { name: "books", person: ["For four", { press: true }], tools: [{ tool: "book" }], holds: [{ done: "book", values: { guests: 4 } }], today: "2026-12-22T12:00" },
    { name: "is brief", person: "You are in a hurry.", tools: [], judge: ["The assistant was brief."], today: "2026-12-22T12:00" },
  ]);
  assert.equal((await run("deploy")).out, "✓ Nothing has changed, so version 1 of inn stays live. Your tests were saved, but not run.\n");
});

test("failed tests are listed with a link to their run, and the new version doesn't go live", async () => {
  const folder = project({ "agent.ts": agent("how many"), "evals.ts": evals(), "decorum.json": settings, ".env": "DECORUM_API_KEY=dsk_1\n" });
  const run = (args: string): Promise<Outcome> => decorum(folder, args, { DECORUM_API_URL: address });
  const before = cloud.agents.get("inn")!.version;
  cloud.before.push([422, "tests_failed", "2 of 3 tests did not pass, so inn stays as it is.", [
    { path: "tests.books", message: "book is done once with guests 4: It was not done. (run1)" }, { path: "tests.Greets (briefly)", message: "They hear “Hi”: They did not. (run2)" },
  ]]);
  const failed = await run("deploy");
  assert.equal(failed.code, 1);
  assert.equal(failed.err, `✗ 2 of 3 tests did not pass, so inn stays as it is.
  - books
    book is done once with guests 4: It was not done.
    ${address}/v1/runs/run1
  - Greets (briefly) (not in your evals: it was created in the console, or you've renamed the eval)
    They hear “Hi”: They did not.
    ${address}/v1/runs/run2
`);
  cloud.before.push([422, "tests_broken", "1 of 3 tests could not tell, for reasons that are not up to inn. It stays as it is. Send the same request again to run that one again.", [
    { path: "tests.books", message: "Could not tell: A model did not answer. (run3)" },
  ]]);
  const broken = await run("deploy");
  assert.equal(broken.code, 1);
  assert.match(broken.err, /^✗ 1 of 3 tests could not tell, for reasons that are not up to inn\. Run the command again, .+ --no-tests\n {2}- books\n {4}Could not tell: A model did not answer\.\n/);
  assert.equal(cloud.agents.get("inn")!.version, before);

  cloud.requests.length = 0;
  assert.match((await run("deploy --no-tests")).out, new RegExp(`^✓ Version ${before + 1} of inn is live\\..+\\nIt wasn't tested\\.\\n`));
  assert.deepEqual(cloud.requests, ["GET /v1/agents/inn", "PUT /v1/agents/inn"]);

  put(folder, "evals.ts", evals('\n{ name: "books", person: ["Hi"], tools: [], judge: ["It is short."] },'));
  assert.equal((await run("deploy")).err, '✗ The cloud didn\'t accept these evals as tests:\n  - "books": name: is the name of another one in this list\n');
  cloud.before.push(...Array<[number, string, string]>(12).fill([503, "unavailable", "Not now."]));
  assert.match((await run("deploy --no-tests")).err, /^✗ The cloud isn't available right now\. Try again in a few minutes\.\n$/);
});

test("tests from the console have to pass too, even if the project has no evals", async () => {
  cloud.tests = [];
  cloud.made = ["Greets (briefly)"];
  const folder = project({ "agent.ts": agent("how many of you"), "decorum.json": settings, ".env": "DECORUM_API_KEY=dsk_1\n" });
  cloud.before.push([422, "tests_failed", "1 of 1 tests did not pass, so inn stays as it is.", [{ path: "tests.Greets (briefly)", message: "They hear “Hi”: They did not. (run2)" }]]);
  const { code, out } = await decorum(folder, "deploy", { DECORUM_API_URL: address });
  assert.equal(code, 1);
  assert.equal(out, "Running 1 test for inn in the cloud. This can take a few minutes.\nNot from your evals, only in the cloud: Greets (briefly).\n");
  assert.match((await decorum(folder, "deploy", { DECORUM_API_URL: address })).out, /✓ All tests passed\.\n✓ Version \d+ of inn is live\./);
});

test("deploy tries again after a lost connection, and reports the version that went live in the first try", async () => {
  const folder = project({ "agent.ts": agent("how many are coming"), "decorum.json": settings, ".env": "DECORUM_API_KEY=dsk_1\n" });
  const { version } = cloud.agents.get("inn")!;
  cloud.broken.push("PUT /v1/agents/inn");
  const { code, out } = await decorum(folder, "deploy --no-tests", { DECORUM_API_URL: address });
  assert.match(out, new RegExp(`^The cloud isn't available right now\\. Trying again …\\n✓ Version ${version + 1} of inn is live\\.`));
  assert.equal(code, 0);
});

test("deploy sends no more requests once the agent is live", async () => {
  const folder = project({ "agent.ts": agent("how many will come"), "decorum.json": settings });
  const { fetch } = globalThis;
  mock.method(globalThis, "fetch", (url: URL, init: RequestInit) => fetch(new URL(url.pathname + url.search, address), init));
  const said = mock.method(console, "log", () => {});
  Object.assign(process.env, { DECORUM_API_KEY: "dsk_1", DECORUM_API_URL: "https://api.inn.example" });
  await deploy.run({ "no-tests": true }, [folder]);
  mock.restoreAll();
  assert.ok(said.mock.calls.some(({ arguments: [line] }) => /https:\/\/app\.inn\.example\/prj1\/agents\/inn\/try/.test(String((line as unknown) ?? ""))));
  assert.equal(cloud.requests.at(-1), "PUT /v1/agents/inn");
});

test("the URL of the console is derived from an API host that starts with `api.`", () => {
  assert.deepEqual(["https://api.decorumhq.com", "http://localhost:8700"].map(consoleOf), ["https://app.decorumhq.com", undefined]);
});
