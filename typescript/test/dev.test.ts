import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { rmSync } from "node:fs";
import { request } from "node:http";
import type { AddressInfo } from "node:net";
import { createInterface } from "node:readline";
import { after, test } from "node:test";
import { setTimeout } from "node:timers/promises";
import { serverFor } from "../src/cli/dev/server.ts";
import { sourcesAt } from "../src/cli/project.ts";
import { Page } from "./page.ts";
import { library, project, put } from "./project.ts";

/* The server behind the page of `decorum-ai dev`, with real programs and real files. */

process.env["DECORUM_MODEL"] = "./test/scripted.ts";
const cleanUps: (() => void)[] = [];
after(() => cleanUps.forEach((cleanUp) => cleanUp()));

async function serve(folder: string): Promise<string> {
  const server = serverFor(sourcesAt([folder]));
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  cleanUps.push(() => { server.closeAllConnections(); server.close(); });
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}

async function open(url: string, agent?: string): Promise<Page> {
  const page = await Page.open(url, agent);
  cleanUps.push(() => page.leave());
  return page;
}

const bank = `
import { act, agent, ask, given, lookup, number } from ${library};
import { limit } from "./limit.ts";
const amount = ask("the amount", { as: number });
const account = given("their account", { secret: true });
const balance = lookup("what is in the account", { needs: { account }, do: ({ account }) => { throw new Error("no such account: " + account.number); } });
const pay = act("pay", {
  needs: { amount, account }, confirm: "Pay {amount} of at most " + limit + " dollars?", button: true, do: () => {}, done: "Paid.",
});
export default () => agent({ role: "You are a bank.", opening: "Hello.", can: { pay, balance } });
export const start = { account: { number: 'AC"99812' } };`;

test("the page can have a conversation and shows what the engine knows, but never gets a secret", async () => {
  // The time zone that's furthest ahead, so this computer probably has another one.
  const settings = { timeZone: "Pacific/Kiritimati" };
  const today = new Date().toLocaleString("en-US", { dateStyle: "full", ...settings });
  const page = await open(await serve(project({ "agent.ts": bank, "limit.ts": "export const limit = 100;", "decorum.json": settings })));
  const { about } = await page.next("ready");
  assert.deepEqual(about.given, [{ name: "account", about: "their account", secret: true, start: true }]);
  await page.does({ kind: "begin", given: {}, aloud: false });

  const { question, facts, problems } = await page.does({ kind: "said", text: 'Pay fifty from AC"99812' });
  assert.deepEqual([question?.text, question?.button], ["Pay 50 of at most 100 dollars?", true]);
  const amount = facts.find(({ name }) => name === "amount");
  assert.deepEqual([amount?.text, amount?.from, amount?.quote], ["50", "The user said it", "fifty"]);
  assert.ok(facts.find(({ name }) => name === "today")?.text?.startsWith(today));
  assert.equal(problems.length, 1);
  assert.match(problems[0]!, /^Error while running balance: Error: no such account: \(secret\) \(.*agent\.ts:6\) \(3 times\)$/);

  const { done } = await page.does({ kind: "press", yes: true, turn: question!.turn });
  assert.deepEqual(done, [{ name: "pay", about: "pay", values: [["amount", "50"], ["account", "secret"]] }]);
  for (const what of ["log", "eval", "test"] as const) {
    await page.report({ kind: "write", what });
    const { text } = await page.next("written");
    assert.match(text, /Pay fifty from \(secret\)/);
    if (what === "eval") assert.ok(text.includes(`export const today = "${new Date().toLocaleDateString("sv", settings)}T`), text);
  }
  assert.ok(!page.raw.includes("99812"));
});

test("the page can hang up, and the user's last message still counts", async () => {
  const page = await open(await serve(project({ "agent.ts": bank, "limit.ts": "export const limit = 100;" })));
  await page.next("ready");
  await page.does({ kind: "begin", given: {}, aloud: false });
  await page.report({ kind: "said", text: "Pay fifty" });
  await page.report({ kind: "end" });
  assert.equal((await page.next("over")).text, "You hung up. The last thing you said still counts.");
  assert.equal((await page.next("note")).text, "The conversation is over.");
  const { facts, done } = await page.does({ kind: "said", text: "Hello?" });
  assert.deepEqual([facts.find(({ name }) => name === "amount")?.text, done], ["50", []]);
  await page.report({ kind: "write", what: "test" });
  const { text } = await page.next("written");
  assert.match(text, /await talk\.hangsUp\(\);/);
  assert.doesNotMatch(text, /Hello\?/, "the user has already hung up");
});

test("a changed file restarts the conversation, and a mistake is shown until it's fixed", async () => {
  const folder = project({ "agent.ts": bank });
  const page = await open(await serve(folder));
  assert.match((await page.next("failed")).message, /^.*agent\.ts imports "\.\/limit\.ts", which doesn't exist\.$/);

  put(folder, "limit.ts", "export const limit = 100;");
  assert.equal((await page.next("run")).changed, "limit.ts");
  await page.next("ready");

  put(folder, "limit.ts", "export const limit = ;");
  await page.next("run");
  assert.match((await page.next("failed")).message, /limit\.ts:1: Expression expected\.\n +export const limit = ;$/);

  put(folder, "limit.ts", "export const limit = 200;");
  await page.next("ready");
  await page.does({ kind: "begin", given: {}, aloud: false });
  const { question } = await page.does({ kind: "said", text: "Pay fifty" });
  assert.equal(question?.text, "Pay 50 of at most 200 dollars?");

  rmSync(`${folder}/limit.ts`);
  assert.match((await page.next("failed")).message, /which doesn't exist/);
});

test("if the agent's process crashes, the page shows where, and the log is still available", async () => {
  const page = await open(await serve(project({ "agent.ts": bank.replace("do: () => {}", 'do: () => { setTimeout(() => { throw new Error("too late"); }); }'), "limit.ts": "export const limit = 100;" })));
  await page.next("ready");
  await page.does({ kind: "begin", given: {}, aloud: false });
  const { question } = await page.does({ kind: "said", text: "Pay fifty" });
  await page.report({ kind: "press", yes: true, turn: question!.turn });
  assert.match((await page.next("failed")).message, /agent\.ts:\d+: Error: too late$/);
  await page.report({ kind: "write", what: "log" });
  assert.match((await page.next("written")).text, /"text": "Pay fifty"/);
});

test("an agent that writes to one of its own files when it loads isn't restarted forever", async () => {
  const page = await open(await serve(project({
    "count.json": "0",
    "agent.ts": `
import { writeFileSync } from "node:fs";
import { agent } from ${library};
import count from "./count.json" with { type: "json" };
writeFileSync(new URL("./count.json", import.meta.url), "1".repeat(String(count).length + 1));
export default agent({ role: "You count.", can: {} });`,
  })));
  assert.match((await page.next("note")).text, /^count\.json changes every time the agent loads/);
});

test("when `dev` ends, the agent's process ends too, even if it's stuck in a loop", async () => {
  const folder = project({ "agent.ts": "console.log(`caught ${process.pid}`); for (;;);" });
  const dev = spawn(process.execPath, ["src/cli/main.ts", "dev", folder, "--no-open", "--port", "0"]);
  after(() => dev.kill("SIGKILL"));
  const lines = createInterface(dev.stdout)[Symbol.asyncIterator]();
  const find = async (wanted: RegExp): Promise<string> => {
    for (;;) {
      const { value, done } = await lines.next();
      assert.ok(!done, `no line with ${wanted}`);
      const [, found] = wanted.exec(value) ?? [];
      if (found !== undefined) return found;
    }
  };
  await open(await find(/(http:\S+)/));
  const pid = Number(await find(/caught (\d+)/));
  /** Sends a signal, and returns whether the process exists. Signal 0 only checks that. */
  const reaches = (signal: number | NodeJS.Signals): boolean => {
    try {
      return process.kill(pid, signal);
    } catch {
      return false;
    }
  };
  after(() => reaches("SIGKILL"));
  assert.ok(reaches(0));
  dev.kill();
  await once(dev, "exit");
  for (let i = 0; reaches(0) && i < 100; i++) await setTimeout(20);
  assert.ok(!reaches(0));
});

test("the server only answers its own page on this computer", async () => {
  const url = await serve(project({ "one/agent.ts": bank, "two/agent.ts": bank, "one/limit.ts": "", "two/limit.ts": "" }));
  /** Uses `request`, because `fetch` doesn't send these headers. */
  const status = (path: string, headers: Record<string, string>, method = "GET"): Promise<number> => new Promise((resolve) => {
    request(`${url}${path}`, { method, headers }, (response) => {
      response.destroy();
      resolve(response.statusCode!);
    }).end();
  });
  const { host } = new URL(url);
  assert.equal(await status("/", { host }), 200);
  assert.equal(await status("/", { host: "decorum.attacker.example" }), 403);
  assert.equal(await status("/talk", { host, "sec-fetch-site": "cross-site" }), 403);
  assert.equal(await status("/report", { host, origin: "https://attacker.example" }, "POST"), 403);
  assert.equal(await status("/report", { host, origin: "null" }, "POST"), 403);
  assert.equal(await status("/../package.json", { host }), 404);
  assert.deepEqual(await (await fetch(`${url}/agents`)).json(), ["one", "two"]);
  assert.equal((await fetch(`${url}/report`, { method: "POST", body: "x".repeat(30_000) })).status, 413);
  // The page can be closed in the middle of a report.
  const broken = request(`${url}/report`, { method: "POST", headers: { host, "content-length": 100 } });
  broken.on("error", () => {}).write("{", () => broken.destroy());
  await new Promise((resolve) => broken.on("close", resolve));
  assert.match((await fetch(url)).headers.get("content-security-policy")!, /default-src 'self'/);
});
