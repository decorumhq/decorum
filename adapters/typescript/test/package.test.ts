import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { existsSync, readFileSync, symlinkSync } from "node:fs";
import { type AddressInfo, createServer } from "node:net";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { after, test } from "node:test";
import { sign, signatureHeader } from "../src/index.ts";
import { Page } from "./page.ts";
import { type Outcome, project, put, start } from "./project.ts";

/* Tests the packed library in a project created by `init`. It's a single test, because the setup is slow. */

const skip = process.platform === "win32" && "Windows can't start npm without a shell, and its commands are called something else";

const root = join(import.meta.dirname, "..");

const model = `
import { ScriptedModel } from "decorum-ai";
export default () => new ScriptedModel([
  { say: "Let me look at Friday.", note: { want: "book", facts: [{ fact: "guests", value: "4", quote: "four" }, { fact: "day", value: "2026-12-25", quote: "friday" }] } },
  { say: "There is one at 6 PM and one at 8:30 PM." },
  { say: "The later one.", note: { facts: [{ fact: "time", value: "8:30 PM", quote: "the later one" }] } },
  ...Array.from({ length: 5 }, () => ({ note: {} })),
], { read: () => "yes" });`;

async function freePort(): Promise<number> {
  const server = createServer().listen(0);
  await once(server, "listening");
  const { port } = server.address() as AddressInfo;
  server.close();
  await once(server, "close");
  return port;
}

test("a project created with the packed library passes check and test, runs in dev, and can use the drafts", { skip }, async () => {
  const folder = project();
  const inn = join(folder, "my-inn");
  const npm = async (args: string, cwd = inn): Promise<Outcome> => {
    const outcome = await start("npm", args.split(" "), cwd, { npm_config_update_notifier: "false" });
    assert.equal(outcome.code, 0, `npm ${args}: ${outcome.out}${outcome.err}`);
    return outcome;
  };
  const [{ filename, files }] = JSON.parse((await npm(`pack --json --pack-destination ${folder}`, root)).out) as [{ filename: string; files: { path: string }[] }];
  assert.ok(files.some(({ path }) => path === "LICENSE"));
  assert.equal(readFileSync(join(root, "LICENSE"), "utf8"), readFileSync(join(root, "../../LICENSE"), "utf8"));
  put(folder, "package.json", { private: true });
  await npm(`install --offline --no-audit --no-fund ./${filename}`, folder);
  const made = await start("npx", ["decorum-ai", "init", "my-inn", "--no-install"], folder);
  assert.equal(made.code, 0, made.err);
  assert.match(made.out, /Next:\n {2}cd my-inn && npm install && cp \.env\.example \.env\n {2}npm run dev\n/);

  // Take the packages from this repository, so that the test needs no network.
  const { dependencies: _, devDependencies, ...rest } = JSON.parse(readFileSync(join(inn, "package.json"), "utf8")) as Record<string, object>;
  put(inn, "package.json", { ...rest, dependencies: { "decorum-ai": `file:../${filename}` } });
  await npm("install --offline --no-audit --no-fund");
  for (const name of ["typescript", "@types", "undici-types", "openai", "@anthropic-ai"]) if (!existsSync(join(inn, "node_modules", name))) symlinkSync(join(root, "node_modules", name), join(inn, "node_modules", name));
  symlinkSync("../typescript/bin/tsc", join(inn, "node_modules/.bin/tsc"));
  assert.deepEqual(Object.keys(devDependencies!), ["@anthropic-ai/sdk", "@types/node", "openai", "typescript"]);

  put(inn, "model.ts", model);
  assert.match((await npm("run check")).out, /✓ No problems found in my-inn\./);
  assert.match((await npm("test")).out, /pass 2/);

  // `check` points out a rule that was written down but never used.
  const agent = readFileSync(join(inn, "agent.ts"), "utf8");
  put(inn, "agent.ts", `${agent}\nconst notice = say("We close at eleven.");\n`.replace("pick }", "pick, say }"));
  assert.match((await start("npm", ["run", "check"], inn)).out, /'notice' is declared but its value is never read/);
  put(inn, "agent.ts", agent);

  assert.match((await start("npm", ["start"], inn)).err, /^Set DECORUM_SIGNING_SECRET, for example in \.env\./m);
  const secret = "dss_1";
  const port = String(await freePort());
  const server = spawn(process.execPath, ["server.ts"], { cwd: inn, env: { PATH: process.env["PATH"], DECORUM_SIGNING_SECRET: secret, PORT: port } });
  after(() => server.kill());
  assert.deepEqual(await once(createInterface(server.stdout), "line"), [`Listening for Decorum Cloud on port ${port}.`]);
  const call = JSON.stringify({ tool: "tables", values: { guests: 4, day: "2026-12-25" }, key: "c1-1" });
  const answer = await fetch(`http://localhost:${port}`, { method: "POST", body: call, headers: { [signatureHeader]: await sign(call, secret) } });
  assert.deepEqual(await answer.json(), { choices: [{ value: "6 PM", text: "6 PM" }, { value: "8:30 PM", text: "8:30 PM" }] });

  const dev = spawn(process.execPath, ["node_modules/.bin/decorum-ai", "dev", "--no-open", "--port", "0"], { cwd: inn, env: { PATH: process.env["PATH"], HOME: process.env["HOME"], DECORUM_MODEL: "./model.ts" } });
  after(() => dev.kill());
  const lines = createInterface(dev.stdout);
  const [line] = await Promise.race([once(lines, "line"), once(lines, "close").then(() => assert.fail("dev has ended"))]) as [string];
  const page = await Page.open(/http:\/\/127\.0\.0\.1:\d+/.exec(line)![0]);
  assert.equal((await page.next("ready")).about.name, "my-inn");
  await page.does({ kind: "begin", given: {}, aloud: false });
  await page.does({ kind: "said", text: "A table for four on Friday" });
  const { question } = await page.does({ kind: "said", text: "The later one" });
  assert.equal(question?.text, "A table for 4 on Friday, December 25, 2026 at 8:30 PM. Shall I book it?");
  assert.deepEqual((await page.does({ kind: "said", text: "Go on then" })).done.map(({ name }) => name), ["book"]);

  await page.report({ kind: "write", what: "test" });
  put(inn, "draft.test.ts", (await page.next("written")).text);
  await page.report({ kind: "write", what: "eval" });
  const { text } = await page.next("written");
  put(inn, "evals.ts", `import type { Eval } from "decorum-ai";\n${text.replace(/^.*: (export const today.+)\n/, "$1\nexport default [")}] satisfies Eval[];\n`);
  page.leave();
  await npm("run check");
  assert.match((await npm("test")).out, /pass 3/);
  put(inn, "model.ts", model.replace("([", '([{ say: "Hello." },'));
  const evals = await start("npx", ["decorum-ai", "evals", "--times", "1"], inn, { DECORUM_MODEL: "./model.ts" });
  assert.match(evals.out, /1 of 1 passed/);
});
