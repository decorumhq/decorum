import { readdirSync, readFileSync } from "node:fs";

/** One page of the documentation. */
export interface Page {
  /** The path inside `docs/`, such as `start/quickstart.md`. */
  readonly path: string;
  /** The front matter: the fields between the two lines of dashes at the top. */
  readonly front: Readonly<Record<string, string>>;
  readonly body: string;
}

export const docs = new URL("../../../docs/", import.meta.url);

export const pages: readonly Page[] = readdirSync(docs, { recursive: true, encoding: "utf8" })
  .filter((path) => path.endsWith(".md"))
  .sort()
  .map((path) => {
    const [, front, body] = /^---\n(.*?)^---\n(.*)$/ms.exec(readFileSync(new URL(path, docs), "utf8")) ?? [];
    if (front === undefined || body === undefined) throw new Error(`docs/${path} doesn't begin with front matter`);
    return { path, front: Object.fromEntries([...front.matchAll(/^(\w+): (.*)$/gm)].map(([, name, value]) => [name, value])), body };
  });

/** The code blocks in a language, from top to bottom, including comments like `<!-- ts … -->`, which readers don't see. */
export const codeIn = (text: string, language: string): string[] =>
  [...text.matchAll(new RegExp(`^(?:\`\`\`|<!-- )${language}\\n(.*?)^(?:\`\`\`|-->)$`, "gms"))].map(([, code]) => code!);
