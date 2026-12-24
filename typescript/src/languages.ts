/** A text, or one for each language of the agent: `{ en: "One moment.", es: "Un momento." }`. */
export type Words = string | Readonly<Record<string, string>>;

/** The text for a language. If there is none, it's the first text. */
export const wordsIn = (words: Words, language: string | undefined): string =>
  typeof words === "string" ? words : words[language ?? ""] ?? Object.values(words)[0] ?? "";

const named = (language: string, inside: string): string => {
  try {
    return new Intl.DisplayNames([inside], { type: "language" }).of(language) ?? language;
  } catch {
    return language; // It isn't a language tag.
  }
};

/** The English name of a language, for the model. */
export const languageName = (language: string): string => named(language, "en");

/** Finds the entry of `languages` for a tag like `es` or `es-MX`, or for the name of a language, in English or in the
 * language itself. Returns `undefined` if there is none. */
export function among(languages: readonly string[], written: string | undefined): string | undefined {
  const wanted = written?.trim().toLowerCase().replaceAll("_", "-");
  if (!wanted) return undefined;
  const base = (tag: string): string => tag.toLowerCase().split("-", 1)[0]!;
  return languages.find((l) => l.toLowerCase() === wanted)
    ?? languages.find((l) => /^[a-z]{2,3}(-|$)/.test(wanted) && base(l) === base(wanted))
    ?? languages.find((l) => [named(l, "en"), named(l, l)].some((name) => name.toLowerCase() === wanted));
}
