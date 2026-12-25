/** What languages are called, in English and in the language itself, from CLDR. */
import type { Sources } from "./sources.ts";

/** Lines like `es=Spanish=español`. A tag with a region or a script only has a line if it has a name of its own, such as `es-MX`, or
 * if the language is written differently there, such as `sr-Latn`. Languages for which there are no dates also have a line, because an agent can
 * speak them, such as Haitian Creole or Egyptian Arabic. The other list has the English names of scripts and regions. */
export function namesFrom(sources: Sources, tags: readonly string[], aliases: string): { languages: string; places: string } {
  const read = (file: string, key: string): Map<string, Readonly<Record<string, string>>> =>
    new Map([...sources.json(`cldr-localenames-full/main/*/${file}.json`)].map(([, x]) => {
      const [tag, content] = Object.entries(x.main)[0] as [string, any];
      return [tag, content.localeDisplayNames[key] ?? {}];
    }));
  const languages = read("languages", "languages");
  const known = new Set([...tags, ...[...aliases.matchAll(/^([a-z]+)[=>]/gm)].map(([, tag]) => tag!), "mul", "und", "zxx"]);
  const others = Object.keys(languages.get("en")!).filter((tag) => /^[a-z]{2,3}$/.test(tag) && !known.has(tag));
  const english = { ...languages.get("en"), ...read("scripts", "scripts").get("en"), ...read("territories", "territories").get("en") };
  const above = (tag: string): string => tag.slice(0, Math.max(0, tag.lastIndexOf("-")));
  const inside = (tag: string): Readonly<Record<string, string>> => (tag === "" ? {} : languages.get(tag) ?? inside(above(tag)));

  const lines: string[] = [];
  const own = new Map<string, string>([["", ""]]);
  const places = new Set<string>();
  for (const tag of [...tags, ...others]) {
    const [base, ...rest] = tag.split("-") as [string, ...string[]];
    for (const place of rest) places.add(place);
    let parent = above(tag);
    while (!own.has(parent)) parent = above(parent);
    const special = rest.length === 0 ? undefined : inside(tag)[tag];
    const name = inside(tag)[base] ?? "";
    own.set(tag, name);
    const about = rest.length === 0 ? english[base] ?? base : rest.length === 1 ? english[tag] ?? "" : "";
    const itself = special ?? (name === own.get(parent) ? "" : name);
    if (about !== "" || itself !== "") lines.push(`${tag}=${about}=${itself}`);
  }
  for (const [, from, to] of aliases.matchAll(/^(.+)>(.+)$/gm)) {
    if (english[from!] !== undefined) lines.push(`${from}=${english[from!]}=${inside(to!)[from!] ?? ""}`);
  }
  // CLDR's English name of the region is in round brackets in some cases, which are then square inside the brackets of the whole name.
  const placed = [...places].sort().map((place) => `${place}=${(english[place] ?? place).replaceAll("(", "[").replaceAll(")", "]")}`);
  return { languages: lines.join("\n"), places: placed.join("\n") };
}
