/*
 * Turns the code on every page of the docs into programs, so that `tsc` can check it: `npm run docs`.
 *
 * All ```ts blocks of a page form one program, from top to bottom, and so do its ```tsx blocks. If a sample uses something
 * that isn't defined on its page, such as an agent from another page, declare it in a comment. The comment is checked as
 * well, but readers don't see it:
 *
 *     <!-- ts
 *     declare const talk: Conversation;
 *     -->
 */

import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { codeIn, pages } from "./pages.ts";

const root = new URL("../../../", import.meta.url);
const to = new URL("../from-docs/", import.meta.url);
await rm(to, { recursive: true, force: true });
await mkdir(to);

const { exports } = JSON.parse(await readFile(new URL("../package.json", import.meta.url), "utf8")) as { exports: Record<string, { default: string }> };

/** The source file behind one of the package's exports, as a path from `from-docs`. */
const sourceOf = (module: string): string => {
  const entry = exports[module.replace("decorum-ai", ".")];
  if (entry === undefined) throw new Error(`a page imports ${module}, which the package doesn't export`);
  return entry.default.replace("./dist/", "../src/").replace(/\.js$/, ".ts");
};

/** Exports everything that a sample defines, because otherwise `tsc` complains if the sample doesn't use it. */
const programOf = (blocks: readonly string[]): string =>
  blocks.join("\n")
    .replaceAll(/(?<=from ")decorum-ai[^"]*/g, sourceOf)
    .replaceAll(/^(?=(?:async function|class|const|declare|function|interface|let|type) )/gm, "export ");

const readme = await readFile(new URL("README.md", root), "utf8");
const npm = await readFile(new URL("../README.md", import.meta.url), "utf8");
for (const { path, body } of [{ path: "readme.md", body: readme }, { path: "npm.md", body: npm }, ...pages]) {
  for (const kind of ["ts", "tsx"]) {
    const blocks = codeIn(body, kind);
    if (blocks.length > 0) await writeFile(new URL(path.replaceAll("/", "-").replace(/\.md$/, `.${kind}`), to), programOf(blocks));
  }
}

// The first sample in the README is example 06, so the two have to be the same.
const [shown] = codeIn(readme, "ts");
const example = await readFile(new URL("../examples/06-table/agent.ts", import.meta.url), "utf8");
if (shown === undefined || !example.replace("../../src/index.ts", "decorum-ai").includes(shown)) {
  throw new Error("the first example of the README is not examples/06-table/agent.ts");
}
