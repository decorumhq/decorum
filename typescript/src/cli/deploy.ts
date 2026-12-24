import { styleText } from "node:util";
import { changesBetween, sizeOf } from "./changes.ts";
import { forCloud } from "./check.ts";
import { cloudFromEnv } from "./cloud.ts";
import { command, Problem } from "./command.ts";
import { evalsOf, load, readEnv, sourceAt } from "./project.ts";
import { documentOf, settingsIn } from "./settings.ts";
import { testsFrom } from "./tests.ts";

export default command({
  summary: "Test the agent in Decorum Cloud and make it live",
  takes: "[agent]",
  options: {
    check: { type: "boolean", about: "Only check if the cloud would accept the agent, and show what would change" },
    "no-tests": { type: "boolean", about: "Make it live right away, without running its tests" },
    project: { type: "string", value: "<id>", about: "Stop if the key belongs to a different project" },
  },
  more: `The agent's name and its settings for the cloud are in decorum.json. Set DECORUM_API_KEY to a key for your project, which
you can create at https://app.decorumhq.com. Your code isn't uploaded. The cloud calls it at the URL in tools.url.
Evals that don't contain functions become tests in the cloud, and a new version only goes live if all tests pass.
The exit code is 1 if the deploy fails.`,
  async run({ check, "no-tests": untested, project }, given) {
    const source = sourceAt(given, "deploy");
    readEnv(source);
    const settings = settingsIn(source.folder);
    const { config, problems } = forCloud((await load(source)).make(), settings);
    if (config === undefined || problems.length > 0) throw new Problem("The agent can't run in the cloud yet:", problems);
    const name = settings.name!;
    const document = documentOf(config, settings);
    const { evals = [], today } = untested ? {} : await evalsOf(source) ?? {};
    const { tests, others } = testsFrom(evals, { today, coded: Object.values(config.facts).some((fact) => "lookup" in fact || "act" in fact) });
    const cloud = cloudFromEnv();

    if (project !== undefined) await cloud.expect(project);
    const live = await cloud.agent(name);
    // Tests that were created in the console, or whose eval has been renamed since then, have to pass as well.
    const theirs = untested ? [] : (await cloud.testsOf(name)).filter((other) => !tests.some((test) => test.name === other));
    const changes = live === undefined ? [`${name} is new, with ${sizeOf(config)}`] : changesBetween(live.document, document);
    if (check) {
      await cloud.check(document);
      console.log(`${ok} The cloud would accept ${name}.${live === undefined ? "" : ` Version ${live.version} is live now.`}`);
      if (changes.length === 0) console.log("Nothing would change.");
      list(changes, "What would change:");
      list([...tests.map((test) => test.name), ...theirs.map((other) => `${other} (only in the cloud)`)], "Tests that would run first:");
      list(others, "These evals only run on your computer:");
      return;
    }
    if (tests.length > 0) await cloud.putTests(name, tests);
    const tested = tests.length + theirs.length > 0;
    if (tested && changes.length > 0) {
      const count = tests.length + theirs.length;
      console.log(`Running ${count === 1 ? "1 test" : `${count} tests`} for ${name} in the cloud. This can take a few minutes.`);
      if (theirs.length > 0) console.log(`Not from your evals, only in the cloud: ${theirs.join(", ")}.`);
    }
    // We look this up before the deploy, because nothing should fail once the new version is live.
    const page = await cloud.pageFor(name);
    let soFar = "";
    const { version, changed } = await cloud.put(name, document, live?.version ?? 0, !tested ? undefined : {
      tests,
      onWait(now) {
        if (now !== soFar) console.log(`  ${now}`);
        soFar = now;
      },
    });
    if (!changed) return console.log(`${ok} Nothing has changed, so version ${version} of ${name} stays live.${tests.length > 0 ? " Your tests were saved, but not run." : ""}`);
    if (tested) console.log(`${ok} All tests passed.`);
    console.log(`${ok} Version ${version} of ${name} is live. Conversations already in progress stay on the version they started with.`);
    if (!tested) console.log(untested ? "It wasn't tested." : "It wasn't tested, because there are no evals that can run in the cloud.");
    if (page !== undefined) console.log(`Talk to it: ${styleText("cyan", page)}`);
    list(changes, "What changed:");
    list(others, "These evals only run on your computer:");
  },
});

const ok = styleText("green", "✓");

function list(items: readonly string[], title: string): void {
  if (items.length > 0) console.log(`\n${title}\n${items.map((item) => `  ${item}`).join("\n")}`);
}
