import { read } from "./phone/file.ts";
import type { Item } from "./phone/world.ts";

/* Prints recorded calls in a form that's easier to read: node show-phone.ts <part of the name> [file] */

const [text = "", file = `${import.meta.dirname}/../phone.jsonl.gz`] = process.argv.slice(2);

/** Fields that are long and seldom interesting. */
const boring = new Set(["headers", "then", "kind"]);
const fields = (item: Item): string => Object.entries(item).filter(([name]) => !boring.has(name)).map(([name, value]) => `${name}=${JSON.stringify(value).slice(0, 300)}`).join(" ");

function print(items: readonly Item[], indent: string): void {
  for (const item of items) {
    console.log(`${indent}${item.kind} ${fields(item)}`);
    print(item.then ?? [], `${indent}  `);
  }
}

for (const { kind, name, setup, steps } of read(file)) {
  if (kind !== "call" || !name.includes(text)) continue;
  console.log(`\n# ${name}\n${JSON.stringify(setup)}`);
  for (const { at, server, in: input, out } of steps) {
    console.log(`${((at - steps[0].at) / 1000).toFixed(3)} s, server ${server}: ${input.kind} ${fields(input)}`);
    print(out, "    ");
  }
}
