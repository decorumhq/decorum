import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdirSync, readFileSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { test } from "node:test";
import { decorum, library, project, put } from "./project.ts";

const hello = `
import { act, agent, ask } from ${library};
const name = ask("their name");
const greet = act("greet them", { needs: { name }, confirm: "Shall I greet {name}?", do: () => {}, done: "Hello, {name}!" });
export default agent({ role: "You greet.", opening: "Who is there?", can: { greet } });`;

/** A scripted model in a file, so that these tests don't need an API key. */
const model = `
import { ScriptedModel } from ${library};
export default new ScriptedModel([
  { say: "Hello.", note: {} },
  { say: "Nice to meet you.", note: { want: "greet", facts: [{ fact: "name", value: "Kim", quote: "Kim" }] } },
  { note: {} },
  { note: {} },
], { read: () => "yes" });`;

test("common mistakes get a short message that says what to do", async () => {
  const said = async (files: Parameters<typeof project>[0], args: string, env?: Record<string, string>): Promise<string> => {
    const { code, out, err } = await decorum(project(files), args, env);
    assert.equal(code, 1, args);
    assert.equal(out, "", args);
    assert.doesNotMatch(err, /\n\s+at /, "a stack trace");
    return err.trim();
  };
  const all = await Promise.all([
    said({}, "chat"),
    said({}, "chat robin.ts"),
    said({ "agent.ts": hello }, "chat"),
    said({ "agent.ts": hello, "decorum.json": { model: { reply: "gemini-3.6-flash" } } }, "chat"),
    said({ "agent.ts": hello.replace("export default", "export const robin =") }, "chat"),
    said({ "agent.ts": "export default 4;" }, "chat"),
    said({ "agent.ts": 'import { diary } from "./diary";', "diary.ts": "" }, "chat"),
    said({ "agent.ts": 'const agent = {\n  role "You greet.",\n};' }, "chat"),
    said({ "agent.ts": 'import "./diary.ts";', "diary.ts": "const a = 1;\nconst a = 2;" }, "chat"),
    said({ "agent.ts": 'export default () => { throw new Error("no database"); };' }, "chat"),
    said({ "agent.ts": hello }, "chat", { DECORUM_MODEL: "./model.ts" }),
    said({ "agent.ts": hello, "decorum.json": '{ "name": ' }, "deploy"),
    said({ "agent.ts": hello, "decorum.json": { timeZone: "New York" } }, "chat"),
    said({ "one/agent.ts": hello, "two/agent.ts": hello }, "chat"),
    said({ "agent.ts": hello }, "evals"),
    said({}, "tset"),
    said({}, "dev --prot 80"),
    said({ "agent.ts": hello }, "dev --port high"),
  ]);
  assert.deepEqual(all, [
    "✗ No agent found in this folder. It has no agent.ts, and no decorum.json that points to another file. Pass the path of the agent, or create a project with: npx decorum-ai init",
    "✗ robin.ts doesn't exist.",
    "✗ There's no API key for a model yet. Set ANTHROPIC_API_KEY, GEMINI_API_KEY or OPENAI_API_KEY, or add one of them to .env. For Claude, you can also run `ant auth login` and set DECORUM_MODEL=claude-opus-5-6.",
    "✗ gemini-3.6-flash needs an API key. Set GEMINI_API_KEY, or choose another model with DECORUM_MODEL.",
    "✗ agent.ts has no default export. Add this at the end: export default robin;",
    "✗ The default export of agent.ts must be an agent, or a function that returns one.",
    '✗ agent.ts imports "./diary", which doesn\'t exist. Write "./diary.ts" instead, because Node needs the file extension.',
    '✗ agent.ts:2: Unexpected token.\n    role "You greet.",',
    "✗ diary.ts:2: Identifier 'a' has already been declared.\n    const a = 2;",
    "✗ agent.ts:1: Error: no database",
    "✗ The model file ./model.ts doesn't exist.",
    "✗ decorum.json isn't valid JSON: Unexpected end of JSON input.",
    '✗ There are problems in decorum.json:\n  - timeZone must be a time zone like America/New_York, but is "New York"',
    "✗ There are several agents here. Pass the one you want, for example: decorum-ai chat one/agent.ts",
    "✗ No evals found for agent.ts. Add them in an evals.ts next to it: export default [ … ];",
    '✗ Unknown command "tset". The commands are init, dev, chat, check, evals, deploy.',
    "✗ Unknown option '--prot'. See: decorum-ai dev --help",
    '✗ --port must be a whole number from 0 to 65535, but got "high".',
  ]);
});

test("check lists all problems in the settings and the agent, and what's missing for a deploy", async () => {
  const wrong = project({
    "agent.ts": hello.replace("{ name }, confirm: \"Shall I greet {name}?\"", "{ name }, confirm: \"Shall I greet {nmae}?\""),
    "decorum.json": { name: "my agent", voise: {}, tools: { url: "example.com", headers: { "x key": "1" } }, labels: { team: 4 } },
  });
  const { code, out } = await decorum(wrong, "check --json");
  const { ok, problems } = JSON.parse(out) as { ok: boolean; problems: { file: string; message: string }[] };
  assert.deepEqual([code, ok], [1, false]);
  assert.deepEqual(problems.map(({ file }) => file), ["decorum.json", "decorum.json", "decorum.json", "decorum.json", "decorum.json", "agent.ts", "agent.ts"]);
  for (const words of [/^name has the wrong format/, /^tools\.url has the wrong format/, /^tools\.headers: the name "x key" has the wrong format/, /^labels\.team/, /"voise"/, /nmae/, /without mentioning/]) {
    assert.ok(problems.some(({ message }) => words.test(message)), `${words} in ${JSON.stringify(problems)}`);
  }

  const old = await decorum(project({ "agent.ts": hello, "package.json": { type: "commonjs" } }), "check");
  assert.match(old.out, /Add this to your package\.json: "type": "module"/);

  const right = await decorum(project({ "agent.ts": hello }), "check");
  assert.equal(right.code, 0);
  assert.match(right.out, /No problems found in .+\.\n\nBefore you can deploy it to Decorum Cloud:\n {2}- greet runs your own code, so the cloud needs an address to call\. .+ decorum\.json: "tools": \{ "url": "https:\/\/…" \}\n {2}- the agent has no name yet\. Add one to decorum\.json: "name": "front-desk"\n$/);
});

test("a chat in the terminal ends when its input ends, even if the agent keeps a timer running", async () => {
  const folder = project({ "robin.ts": `${hello}\nsetInterval(() => {}, 1000);`, "decorum.json": { agent: "robin.ts" }, "model.ts": model, ".env": "DECORUM_MODEL=./model.ts\nGEMINI_API_KEY=\n" });
  const { code, out, err } = await decorum(folder, "chat");
  assert.deepEqual([code, err], [0, ""]);
  assert.match(out, /^robin, using \.\/model\.ts\. Type \/quit to leave\.\n\nWho is there\? /);
});

test("evals run with the model from the environment, and the exit code says whether they passed", async () => {
  const evals = `
export const today = "2026-12-22T10:00";
export default [
  { name: "greets Kim", person: ["Hello", "I am Kim", "Yes"], check({ done }) { if (done("greet").length !== 1) throw new Error("nobody was greeted"); } },
  { name: "greets nobody", person: ["Hello"], check({ done }) { if (done("greet").length === 0) throw new Error("nobody was greeted"); } },
];`;
  // A script can only be used once, so each run gets its own. The first line answers the call that checks the key.
  const fresh = model.replace("export default new", "export default () => new").replace("([", '([{ say: "Hi." }, ');
  const folder = project({ "agent.ts": hello, "evals.ts": evals, "model.ts": fresh });
  const env = { DECORUM_MODEL: "./model.ts" };
  const [good, bad, none] = await Promise.all(["evals --times 1 --only kim", "evals --times 1 --only nobody", "evals --only klaus"].map((args) => decorum(folder, args, env)));
  assert.match(good!.out, /✓ greets Kim: 1 of 1\n[\s\S]+1 of 1 passed/);
  assert.match(bad!.out, /✗ greets nobody: 0 of 1\n +!! .*nobody was greeted/);
  assert.match(none!.err, /No eval has "klaus" in its name\. Your evals are:\n {2}- greets Kim\n {2}- greets nobody/);
  assert.deepEqual([good!.code, bad!.code, none!.code], [0, 1, 1]);
});

test("an error from the provider is shown as its message, without the JSON around it", async () => {
  // Google responds like this, for example when the key is wrong.
  const provider = createServer((_, response) => {
    response.writeHead(400, { "content-type": "application/json" }).end(JSON.stringify([{ error: { code: 400, message: "Please pass a valid API key" } }]));
  }).listen(0, "127.0.0.1");
  await once(provider, "listening");
  const env = { OPENAI_API_KEY: "x", OPENAI_BASE_URL: `http://127.0.0.1:${(provider.address() as AddressInfo).port}` };
  const { err } = await decorum(project({ "agent.ts": hello, "evals.ts": 'export default [{ name: "one", person: [], check() {} }];' }), "evals", env);
  provider.close();
  assert.equal(err, "✗ The provider says: Please pass a valid API key (400)\n");
});

test("init never overwrites a file, and says what to do next", async () => {
  const folder = project({ "agent.ts": "// mine", "package.json": { name: "mine", type: "commonjs" } });
  const first = await decorum(folder, "init --no-install");
  assert.equal(first.code, 0, first.err);
  assert.equal(readFileSync(`${folder}/agent.ts`, "utf8"), "// mine");
  assert.match(first.out, /Skipped, because they already exist: package\.json, agent\.ts\.\n\n.+ is CommonJS[\s\S]+npm pkg set type=module\n/);
  assert.match(first.out, /Next:\n {2}npm install decorum-ai && .+ && cp \.env\.example \.env\n {2}npx decorum-ai dev\n\n.+ key for a model\. Add one/);
  const again = await decorum(folder, "init --no-install");
  assert.match(again.err, /All the files that init creates are already in/);

  // If there's already an .env, the next steps must not overwrite it.
  rmSync(`${folder}/evals.ts`);
  put(folder, ".env", "GEMINI_API_KEY=x");
  assert.doesNotMatch((await decorum(folder, "init --no-install")).out, /cp /);

  mkdirSync(`${folder}/Mÿ Inn!`);
  const named = await decorum(`${folder}/Mÿ Inn!`, "init . --no-install", { npm_config_user_agent: "pnpm/11.0.0 npm/? node/v24", GEMINI_API_KEY: "x" });
  assert.match(named.out, /Next:\n {2}pnpm install\n {2}pnpm run dev\n$/);
  assert.equal((JSON.parse(readFileSync(`${folder}/Mÿ Inn!/package.json`, "utf8")) as { name: string }).name, "my-inn");
  rmSync(`${folder}/Mÿ Inn!/evals.ts`);
  const above = await decorum(folder, ["init", "Mÿ Inn!", "--no-install"]);
  assert.match(above.out, /\n {2}cd "Mÿ Inn!" && /);
});

test("the help lists every command, and a command has its own help", async () => {
  const folder = project();
  const [all, one, version] = await Promise.all(["--help", "evals --help", "--version"].map((args) => decorum(folder, args)));
  for (const name of ["init", "dev", "chat", "check", "evals", "deploy"]) assert.match(all!.out, new RegExp(`^ {2}${name} +\\w`, "m"));
  assert.ok(all!.out.split("\n").every((line) => line.length <= 130), "a line is too long");
  assert.match(one!.out, /^decorum-ai evals \[agent\]\n[\s\S]+--times <n> +How often .+ \(3\)\n/);
  assert.match(version!.out, /^\d+\.\d+\.\d+\n$/);
});
