/** Other ways to write a locale. */
import type { Sources } from "./sources.ts";

/** Lines like `iw=he` and `UK=GB` for other codes, and `zh-TW>zh-Hant-TW` for tags whose data has a longer name. */
export function aliasesFrom(sources: Sources, tags: readonly string[]): string {
  const supplement = (name: string): any => [...sources.json(`cldr-core/supplemental/${name}.json`).values()][0].supplemental;
  const { languageAlias, territoryAlias } = supplement("aliases").metadata.alias;
  const { likelySubtags } = supplement("likelySubtags");
  const known = new Set(tags);
  // Najdi Arabic is the only language that ICU has under a name of its own while its data is that of a region.
  const lines = ["ars>ar-SA"];
  for (const [from, { _replacement: to }] of Object.entries<{ _replacement: string }>(languageAlias)) {
    if (/^[a-z]{2,3}$/.test(from) && /^[a-z]+(-[A-Z][a-z]+)?$/.test(to) && known.has(to) && !known.has(from)) lines.push(`${from}=${to}`);
  }
  for (const [from, { _replacement: to }] of Object.entries<{ _replacement: string }>(territoryAlias)) {
    if (/^[A-Z]{2}$/.test(from) && /^[A-Z]{2}$/.test(to)) lines.push(`${from}=${to}`);
  }
  for (const to of tags) {
    const [language, script, region] = to.split("-");
    const from = `${language}-${region}`;
    if (region !== undefined && !known.has(from) && (likelySubtags[from] ?? likelySubtags[language!]).split("-")[1] === script) lines.push(`${from}>${to}`);
  }
  return lines.join("\n");
}
