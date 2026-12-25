import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { commands } from "../src/cli/run.ts";
import { type AgentConfig, fromConfig, sign } from "../src/index.ts";
import { agentSchema, faults, type Schema } from "../src/schema.ts";
import { codeIn, docs, pages } from "./pages.ts";

/* Checks that the docs match the code and each other, and have what the site needs to display them. */

const page = (path: string) => pages.find((p) => p.path === path)!;

/** Every link in a text, except in its code blocks. */
const linksIn = (body: string) => [...body.replaceAll(/^```.*?^```$/gms, "").matchAll(/\]\(([^)\s]+)\)/g)].map((m) => m[1]!);

/** The anchors that GitHub and the site create for the headings. */
const anchorsOf = (body: string) =>
  [...body.replaceAll(/^```.*?^```$/gms, "").matchAll(/^#+ (.*)$/gm)].map((m) =>
    m[1]!.toLowerCase().replaceAll(/[^\p{L}\p{N}\s_-]/gu, "").replaceAll(" ", "-"));

test("every page has a title, a description of 120 to 155 characters, and an order of its own", () => {
  const places = new Map<number, string>();
  for (const { path, front, body } of pages) {
    const { title = "", description = "", order } = front;
    assert.ok(title !== "", `${path} has no title`);
    assert.ok(description.length >= 120 && description.length <= 155, `the description of ${path} has ${description.length} characters`);
    assert.match(order ?? "", /^\d+$/, `${path} has no order`);
    assert.equal(places.get(Number(order)), undefined, `${path} has the same order as another page`);
    places.set(Number(order), path);
    assert.doesNotMatch(body.replaceAll(/^```.*?^```$/gms, ""), /^# /m, `${path} repeats its title`);
  }
});

test("every link leads to an existing file and heading", () => {
  const others = ["README.md", "CHANGELOG.md", "CONTRIBUTING.md", "SECURITY.md", "adapters/typescript/README.md", "adapters/typescript/examples/README.md"]
    .map((file) => ({ path: `../${file}`, body: readFileSync(new URL(`../${file}`, docs), "utf8") }));
  const wrong = [...pages, ...others].flatMap(({ path, body }) =>
    // npm also shows adapters/typescript/README.md, so the links in it are complete URLs.
    linksIn(body).map((link) => link.replace(/^https:\/\/github\.com\/decorumhq\/decorum\/(?:blob|tree)\/main\//, new URL("../", docs).href)).filter((link) => !/^https?:/.test(link)).flatMap((link) => {
      const [file = "", anchor] = link.split("#");
      const to = file === "" ? new URL(path, docs) : new URL(file, new URL(path, docs));
      if (!existsSync(to)) return [`${path}: ${link}`];
      if (anchor === undefined) return [];
      return anchorsOf(readFileSync(to, "utf8")).includes(anchor) ? [] : [`${path}: ${link} (no such heading)`];
    }));
  assert.deepEqual(wrong, []);
});

test("the page about guarantees lists every theorem that is checked, and the changelog has the right number of them", () => {
  const checked = /^guaranteed\n((?: {2}Decorum\.\w+\n)+)/m.exec(readFileSync(new URL("../../../core/Proofs.lean", import.meta.url), "utf8"))![1]!
    .trim().split(/\s+/).map((name) => name.replace("Decorum.", ""))
    .filter((name) => name !== "step_changes"); // This one is only used to prove the others.
  const { body } = page("guarantees.md");
  const told = [...body.matchAll(/^\| ((?:`\w+`(?:, )?)+) \|/gm)].flatMap((row) => [...row[1]!.matchAll(/`(\w+)`/g)].map((name) => name[1]!));
  assert.deepEqual(told.toSorted(), checked.toSorted());
  const words = ["Seventeen", "Eighteen", "Nineteen", "Twenty", "Twenty-one", "Twenty-two", "Twenty-three", "Twenty-four", "Twenty-five", "Twenty-six"];
  assert.match(readFileSync(new URL("../../../CHANGELOG.md", import.meta.url), "utf8"), new RegExp(`^- ${words[checked.length - 17]} theorems`, "m"));
});

test("the API reference names everything that the package exports", () => {
  const { body } = page("reference/api.md");
  for (const file of ["index", "claude", "openai", "gemini", "test", "chat/index", "client", "react", "node", "twilio/index"]) {
    const source = readFileSync(new URL(`../src/${file}.ts`, import.meta.url), "utf8");
    const names = [
      ...[...source.matchAll(/^export (?:type )?\{([^}]*)\}/gm)].flatMap((m) => m[1]!.split(",").map((name) => name.replace(/^.* as /, "").trim())),
      ...[...source.matchAll(/^export (?:\* as|(?:async )?(?:function|class|const|interface|type)) (\w+)/gm)].map((m) => m[1]!),
    ].filter((name) => name !== "");
    assert.ok(names.length > 0);
    const missing = names.filter((name) => !new RegExp(`\`(?:new )?${name}\\b`).test(body));
    assert.deepEqual(missing, [], `of ${file}.ts`);
  }
});

test("the configuration page has every field of the JSON form", () => {
  const { body } = page("reference/configuration.md");
  const fieldsOf = (schema: Schema): string[] => [
    ...Object.keys(schema.properties ?? {}),
    ...[...Object.values(schema.properties ?? {}), ...Object.values(schema.$defs ?? {}), ...(schema.anyOf ?? []), ...(schema.items ? [schema.items] : [])].flatMap(fieldsOf),
  ];
  const fields = new Set(fieldsOf(agentSchema));
  assert.ok(fields.has("confirm") && fields.has("nudges") && fields.has("oneOf"));
  assert.deepEqual([...fields].filter((name) => !body.includes(`\`${name}\``) && !body.includes(`"${name}"`)), []);
});

test("every agent in JSON passes the start-up check", () => {
  const agents = pages.flatMap(({ body }) => codeIn(body, "json")).map((text) => JSON.parse(text) as object).filter((x) => "role" in x);
  assert.ok(agents.length > 0);
  for (const config of agents) fromConfig(config as AgentConfig, () => null);
});

test("the command line reference has every command, option and field, and its decorum.json is valid", async () => {
  const { body } = page("reference/cli.md");
  for (const [name, load] of Object.entries(commands)) {
    const [, section = ""] = body.split(`\n## ${name}\n`);
    for (const option of Object.keys((await load()).default.options)) assert.ok(section.split("\n## ")[0]!.includes(`\`--${option}`), `${name} --${option}`);
  }
  const settings = JSON.parse(readFileSync(new URL("../templates/decorum.schema.json", import.meta.url), "utf8")) as Schema;
  const fieldsOf = ({ properties = {} }: Schema, at = ""): string[] =>
    Object.entries(properties).flatMap(([name, field]) => (field.properties === undefined ? [`${at}${name}`] : fieldsOf(field, `${name}.`)));
  assert.deepEqual(fieldsOf(settings).filter((name) => !body.includes(`\`${name}\``)), []);
  const example = codeIn(body, "json").map((text) => JSON.parse(text) as object).find((x) => "$schema" in x);
  assert.deepEqual(faults(settings, example), []);
});

const skip = spawnSync("python3", ["--version"]).error !== undefined && "python3 isn't installed";

test("the Python function in the docs accepts our signatures, also while a secret is being replaced", { skip }, async () => {
  const [code] = codeIn(page("build/agents-as-data.md").body, "python");
  const isSigned = (header: string) =>
    spawnSync("python3", ["-c", `${code}\nimport sys\nprint(is_signed(b"ours", sys.argv[1], b"{}"))`, header], { encoding: "utf8" }).stdout.trim();
  const [time, ours] = (await sign("{}", "ours")).split(",");
  const [, other] = (await sign("{}", "other")).split(",");
  for (const header of [`${time},${ours}`, `${time},${ours},${other}`, `${time},${other},${ours}`]) assert.equal(isSigned(header), "True", header);
  for (const header of [`${time},${other}`, `t=1,${ours}`, `t=${"9".repeat(400)},${ours}`, "", "nonsense"]) assert.equal(isSigned(header), "False", header);
});
