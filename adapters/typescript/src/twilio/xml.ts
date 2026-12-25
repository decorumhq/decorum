/* All XML in this library is written here, so that the escaping is in one place. */

export interface Element {
  readonly name: string;
  readonly attributes: Readonly<Record<string, string | number | boolean | undefined>>;
  readonly children: readonly (Element | string)[];
}

/** Creates an element. Attributes that are `undefined` are left out. */
export const element = (name: string, attributes: Element["attributes"] = {}, ...children: Element["children"]): Element =>
  ({ name, attributes, children });

/** Writes an element as a complete document. */
export const write = (root: Element): string => `<?xml version="1.0" encoding="UTF-8"?>${markup(root)}`;

function markup(node: Element | string): string {
  if (typeof node === "string") return escaped(node);
  const { name, attributes, children } = node;
  const given = Object.entries(attributes).flatMap(([key, value]) => (value === undefined ? [] : [` ${key}="${escaped(String(value))}"`]));
  const start = `<${name}${given.join("")}`;
  return children.length === 0 ? `${start}/>` : `${start}>${children.map(markup).join("")}</${name}>`;
}

/** The characters that XML 1.0 doesn't allow, not even escaped: most control characters, lone surrogates, U+FFFE and U+FFFF. */
const forbidden = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]|\p{Surrogate}/gu;

const entities: Readonly<Record<string, string>> = {
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;",
  // Without escaping, a parser would turn these into spaces inside an attribute.
  "\t": "&#9;", "\n": "&#10;", "\r": "&#13;",
};

const escaped = (text: string): string => text.replaceAll(forbidden, "").replaceAll(/[&<>"'\t\n\r]/g, (character) => entities[character]!);
