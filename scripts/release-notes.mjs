/* Prints the section of CHANGELOG.md for a version. Fails if the versions of the tag, the package and the changelog differ. */

import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const [tag = ""] = process.argv.slice(2);
const { version } = JSON.parse(read("adapters/typescript/package.json"));
if (tag !== `v${version}`) throw new Error(`the tag is ${tag}, but adapters/typescript/package.json says ${version}`);

const [, ...sections] = read("CHANGELOG.md").split(/^## /m);
const section = sections.find((s) => s.startsWith(`[${version}] - `));
if (section === undefined) throw new Error(`CHANGELOG.md has no heading "## [${version}] - <date>"`);
const notes = section.slice(section.indexOf("\n")).replace(/^\[[^\]]+\]: .*$/gm, "").trim();
if (notes === "") throw new Error(`CHANGELOG.md says nothing about ${version}`);
console.log(notes);
