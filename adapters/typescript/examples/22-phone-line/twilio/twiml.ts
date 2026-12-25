/* Parses TwiML. Like Twilio, it rejects anything that isn't well-formed. */

export interface Verb {
  readonly name: string;
  readonly attributes: Readonly<Record<string, string>>;
  readonly children: readonly Verb[];
  readonly text: string;
}

const entities: Readonly<Record<string, string>> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

function plain(text: string): string {
  if (/[<\u0000-\u0008\u000B\u000C\u000E-\u001F]|&(?!(?:amp|lt|gt|quot|apos|#\d+);)/.test(text)) throw new Error(`not well-formed: ${text}`);
  return text.replaceAll(/&(#?)(\w+);/g, (_, number: string, name: string) => (number ? String.fromCodePoint(Number(name)) : entities[name]!));
}

/** The verbs in a `<Response>`. */
export function readTwiml(xml: string): readonly Verb[] {
  const root = { name: "", attributes: {}, children: [] as Verb[], text: "" };
  const open = [root];
  const body = xml.replace(/^<\?xml version="1\.0" encoding="UTF-8"\?>/, "");
  let at = 0;
  for (const tag of body.matchAll(/<(\/?)([A-Za-z]+)((?: [A-Za-z]+="[^"]*")*)(\/?)>/g)) {
    const inside = open.at(-1)!;
    inside.text += plain(body.slice(at, tag.index));
    at = tag.index + tag[0].length;
    const [, end, name = "", attributes = "", empty] = tag;
    if (end) {
      if (open.pop()?.name !== name) throw new Error(`</${name}> has no matching start tag`);
      continue;
    }
    const pairs = [...attributes.matchAll(/ ([A-Za-z]+)="([^"]*)"/g)].map(([, key, value]) => [key!, plain(value!)]);
    const verb = { name, attributes: Object.fromEntries(pairs), children: [], text: "" };
    inside.children.push(verb);
    if (!empty) open.push(verb);
  }
  const [response, ...more] = root.children;
  if (open.length !== 1 || response?.name !== "Response" || more.length > 0 || plain(body.slice(at)).trim() !== "") throw new Error(`this isn't TwiML: ${xml}`);
  return response.children;
}
