import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, join, relative, resolve } from "node:path";
import { styleText } from "node:util";
import { command, Problem } from "./command.ts";
import { manifest } from "./version.ts";

const templates = new URL("../../templates/init/", import.meta.url);

export default command({
  summary: "Create a small example project",
  takes: "[folder]",
  options: {
    "no-install": { type: "boolean", about: "Write the files, but don't install the packages" },
  },
  more: "Existing files are never overwritten.",
  async run({ "no-install": skip }, [path = ".", ...others]) {
    if (others.length > 0) throw new Problem("init takes only one folder.");
    const folder = resolve(path);
    const { version, devDependencies } = manifest();
    const { written, kept } = write(folder, { name: nameFor(folder), "decorum-ai": `^${version}`, ...devDependencies });
    if (written.length === 0) throw new Problem(`There's nothing to do. All the files that init creates are already in ${folder}.`);
    console.log(`${styleText("green", "✓")} Created ${written.join(", ")}.`);
    if (kept.length > 0) console.log(`  Skipped, because they already exist: ${kept.join(", ")}.`);

    const manager = packageManager();
    const own = kept.includes("package.json");
    if (own && isCommonJs(folder)) {
      console.log(`\nThis project is CommonJS according to its package.json, but an agent is an ES module. If your other files don't need\nCommonJS, change it with: ${styleText("cyan", "npm pkg set type=module")}`);
    }
    const installed = !own && !skip && install(manager, folder);
    // An existing .env probably has keys in it, so we don't tell the user to copy another file over it.
    const env = existsSync(join(folder, ".env"));
    const steps = [
      ...(folder === process.cwd() ? [] : [`cd ${quoted(relative(process.cwd(), folder))}`]),
      ...(own ? [addTo(manager)] : installed ? [] : [`${manager} install`]),
      // On Windows, `cp` only works in PowerShell.
      ...(hasKey() || env ? [] : [`${process.platform === "win32" ? "copy" : "cp"} .env.example .env`]),
    ].join(" && ");
    const next = [steps, own ? "npx decorum-ai dev" : `${manager} run dev`].filter((step) => step !== "");
    console.log(`\nNext:\n${next.map((step) => `  ${styleText("cyan", step)}`).join("\n")}`);
    if (!hasKey()) console.log(`\nThe agent needs an API key for a model. ${env ? "Check that there's one in your .env. The variable names are in .env.example." : "Add one to .env before you run the last command."}`);
  },
});

function write(folder: string, values: Readonly<Record<string, string>>): { written: string[]; kept: string[] } {
  mkdirSync(folder, { recursive: true });
  const written: string[] = [];
  const kept: string[] = [];
  for (const file of readdirSync(templates).toSorted()) {
    // Some of the templates start with `_`, because npm would leave the real names out of the package or use them itself.
    const name = file.replace(/^_(?=package)/, "").replace(/^_/, ".");
    if (existsSync(join(folder, name))) {
      kept.push(name);
      continue;
    }
    const text = readFileSync(new URL(file, templates), "utf8");
    // Only names that we know are filled in. All other text in braces stays as it is.
    writeFileSync(join(folder, name), /\.(json|md)$/.test(name) ? text.replaceAll(/\{([^{}\s]+)\}/g, (all, key: string) => values[key] ?? all) : text);
    written.push(name);
  }
  return { written, kept };
}

/** Makes a name from the folder that both npm and the cloud accept. "Über Inn" becomes uber-inn. */
const nameFor = (folder: string): string => basename(folder).normalize("NFD").replaceAll(/\p{M}/gu, "").toLowerCase().replaceAll(/[^a-z0-9.-]+/g, "-").replaceAll(/^[^a-z0-9]+|-+$/g, "") || "my-agent";

/** The package manager that started this command, such as `pnpm` for `pnpm dlx decorum-ai init`. Defaults to npm. */
const packageManager = (): string => /^(npm|pnpm|yarn|bun)\//.exec(process.env["npm_config_user_agent"] ?? "")?.[1] ?? "npm";

/** The command that adds the packages for the new files to an existing project. */
const addTo = (manager: string): string => {
  const add = manager === "npm" ? "npm install" : `${manager} add`;
  return `${add} decorum-ai && ${add} -D openai @anthropic-ai/sdk typescript @types/node`;
};

const isCommonJs = (folder: string): boolean =>
  (JSON.parse(readFileSync(join(folder, "package.json"), "utf8")) as { type?: string }).type === "commonjs";

/** Puts a path in quotes if a shell needs them. */
const quoted = (path: string): string => (/^[\w./\\:~-]+$/.test(path) ? path : `"${path}"`);

function install(manager: string, folder: string): boolean {
  console.log(`\nInstalling with ${manager} …`);
  // On Windows, package managers are scripts that only a shell can run. This is safe, because the command contains no user input.
  const { status } = spawnSync(`${manager} install`, { cwd: folder, stdio: "inherit", shell: true });
  if (status !== 0) console.log(`${styleText("red", "✗")} ${manager} install failed. You'll have to run it again yourself.`);
  return status === 0;
}

const hasKey = (): boolean => ["ANTHROPIC_API_KEY", "GEMINI_API_KEY", "OPENAI_API_KEY"].some((name) => process.env[name]);
