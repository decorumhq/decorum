/** Writes the tables that Lean includes: `node core/Tables/make.ts <folder for the downloads>`. The same files always give the same tables. */
import { mkdirSync, writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { aliasesFrom } from "./aliases.ts";
import { type Locale, localesFrom } from "./locales.ts";
import { namesFrom } from "./names.ts";
import { Sources } from "./sources.ts";
import { unicodeTables } from "./unicode.ts";

const [folder] = process.argv.slice(2);
if (folder === undefined) throw new Error("say where to put the downloads: node core/Tables/make.ts /tmp/unicode");
const sources = new Sources(folder);
await sources.download();

/** Texts that many locales have in common. A locale has the number of its line. */
class Lines {
  readonly #all = new Map<string, number>();

  of(line: string): number {
    if (!this.#all.has(line)) this.#all.set(line, this.#all.size);
    return this.#all.get(line)!;
  }

  toString(): string {
    return [...this.#all.keys()].join("\n");
  }
}

function localeTables(locales: readonly Locale[]): Readonly<Record<string, string>> {
  const weekdays = new Lines();
  const months = new Lines();
  const patterns = new Lines();
  const rows = new Map<string, string>();
  const lines = locales.flatMap(({ tag, calendar, zero, date, time: [time, periods], both, ...names }) => {
    const row = [weekdays.of(names.weekdays.join("|")), months.of(names.months.join("|")), patterns.of(date), patterns.of(both), patterns.of(time),
      patterns.of(periods.join("|")), zero, calendar].join(" ");
    let above = tag;
    do above = above.slice(0, Math.max(0, above.lastIndexOf("-"))); while (above !== "" && !rows.has(above));
    rows.set(tag, row);
    // A locale without a line is the same as the one above it.
    return rows.get(above) === row ? [] : [`${tag} ${row}`];
  });
  return { locales: lines.join("\n"), weekdays: String(weekdays), months: String(months), patterns: String(patterns) };
}

const locales = localesFrom(sources);
const tags = locales.map(({ tag }) => tag);
const aliases = aliasesFrom(sources, tags);
const { languages, places } = namesFrom(sources, tags, aliases);
let size = 0;
for (const [place, tables] of Object.entries({
  Text: unicodeTables(sources),
  Values: { ...localeTables(locales), aliases, languages, places },
})) {
  const to = `${import.meta.dirname}/../Decorum/${place}/tables`;
  mkdirSync(to, { recursive: true });
  for (const [name, text] of Object.entries(tables)) {
    // Java can't have a longer text in its source code.
    if (Buffer.byteLength(text) > 60_000) throw new Error(`the table ${name} is too long`);
    writeFileSync(`${to}/${name}.txt`, text);
    const small = gzipSync(text, { level: 9 }).length;
    size += small;
    console.log(name.padEnd(16), String(Buffer.byteLength(text)).padStart(6), String(small).padStart(6));
  }
}
console.log(`${size} bytes compressed, for ${tags.length} locales`);
