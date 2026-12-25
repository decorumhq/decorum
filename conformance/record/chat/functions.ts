/* Single functions of the chat, with their arguments and results. */
import { hmac, noon, type Random } from "./stage.ts";
import { type Agent, type Json, onItsOwn } from "./world.ts";

/** Runs the function of a line again. */
export function functionOf(line: Json, agents: ReadonlyMap<string, Agent>): Promise<unknown> {
  return onItsOwn(async (lib) => {
    switch (line["function"]) {
      case "feed":
        return lib["feedOf"](agents.get(line["agent"])!.spec, line["log"]);
      case "issue":
        return lib["issue"](line["id"], line["secret"], line["now"]);
      case "chatOf":
        return await lib["chatOf"](line["token"], line["secrets"], line["now"]) ?? null;
      case "among":
        return lib["among"](line["languages"], line["written"]) ?? null;
      case "wordsIn":
        return lib["wordsIn"](line["words"], line["language"]);
      case "memoryStore": {
        let now = 0;
        const store = lib["memoryStore"]({ now: () => now });
        const results: unknown[] = [];
        for (const { now: time, do: name, id, about, entries, from } of line["calls"]) {
          now = time;
          results.push(await (name === "create" ? store.create(id, about) : name === "append" ? store.append(id, entries, from) : store.load(id)) ?? null);
        }
        return results;
      }
      default:
        throw new Error(`nobody knows the function ${line["function"]}`);
    }
  });
}

/** Adds the results. */
export async function answered(lines: readonly Json[], agents: ReadonlyMap<string, Agent>): Promise<Json[]> {
  const all: Json[] = [];
  for (const line of lines) all.push({ ...line, result: await functionOf(line, agents) });
  return all;
}

/* What to ask them. */

const day = 86_400_000;
const encoded = (text: string | Buffer): string => Buffer.from(text).toString("base64url");
const signed = (text: string, secret: string): string => `${text}.${encoded(hmac(secret, text))}`;

/** A store that keeps chats for a day. Old ones are only removed when a new one is created. */
export const stores: readonly Json[] = [{
  function: "memoryStore", calls: [
    { now: noon, do: "load", id: "a" },
    { now: noon, do: "append", id: "a", entries: [{ x: 1 }], from: 0 },
    { now: noon, do: "create", id: "a", about: { agent: "v", metadata: 1 } },
    { now: noon, do: "load", id: "a" },
    { now: noon + 1, do: "append", id: "a", entries: [{ x: 1 }, { x: 2 }], from: 0 },
    { now: noon + 1, do: "append", id: "a", entries: [{ x: 3 }], from: 1 },
    { now: noon + 1, do: "append", id: "a", entries: [{ x: 3 }], from: 3 },
    { now: noon + 1, do: "append", id: "a", entries: [{ x: 3 }], from: 2 },
    { now: noon + 5, do: "create", id: "b", about: {} },
    { now: noon + day - 1, do: "create", id: "c", about: {} },
    { now: noon + day - 1, do: "load", id: "a" },
    { now: noon + day, do: "load", id: "a" },
    { now: noon + day, do: "create", id: "d", about: {} },
    { now: noon + day, do: "load", id: "a" },
    { now: noon + day, do: "load", id: "b" },
    { now: noon + day + 5, do: "create", id: "c", about: { metadata: "new" } }, // It keeps its place, but not its age.
    { now: noon + day + 5, do: "load", id: "b" },
    { now: noon + day + 5, do: "load", id: "c" },
    { now: noon + 2 * day, do: "create", id: "e", about: {} },
    { now: noon + 2 * day, do: "load", id: "d" },
    { now: noon + 2 * day + 5, do: "create", id: "f", about: {} },
    { now: noon + 2 * day + 5, do: "load", id: "c" },
    { now: noon + 2 * day + 5, do: "load", id: "d" },
  ],
}];

/** Ways to write a language, for agents that speak different ones, and the texts for a language. */
export const languages: readonly Json[] = [...[
  { languages: ["en", "es"], all: ["en", "EN", " es ", "es-MX", "es_mx", "es-419", "eng", "english", "Spanish", "español", "Español", "ESPAÑOL", "espanol", "e", "", " ", "fr", "French", "en-", "en-GB-oxendict", "xx", "es mx", "spanish (mexico)"] },
  { languages: ["pt-BR", "pt-PT", "zh-Hant"], all: ["pt", "pt-pt", "PT_BR", "pt-AO", "portuguese", "Brazilian Portuguese", "European Portuguese", "português", "português (Brasil)", "zh", "zh-CN", "chinese", "Traditional Chinese", "繁體中文"] },
  { languages: ["de", "ja", "ar", "tlh"], all: ["Deutsch", "deutsch", "German", "日本語", "Japanese", "العربية", "arabic", "Klingon", "tlh", "de-CH", "gsw"] },
  { languages: ["not a language", "en"], all: ["Not a language", "English", "not"] },
  { languages: ["gaa", "ga-IE", "zh", "zh-Hant-TW", "gsw-CH"], all: ["ga", "Ga", "irish", "zh_Hant_TW", "zh_hant", "gsw", "gsw_FR"] }, // The language of the code `gaa` is called Ga.
  { languages: [], all: ["en"] },
].flatMap(({ languages, all }) => all.map((written) => ({ function: "among", languages, written }))),
...[["One moment.", "es"], [{ en: "One moment.", es: "Un momento." }, "es"], [{ en: "One moment.", es: "Un momento." }, "fr"], [{ en: "One moment." }, undefined], [{}, "en"], [{ en: "" }, "en"]].map(([words, language]) => ({ function: "wordsIn", words, language }))];

/** Tokens that are fine, and ones with one mistake. */
export function tokens({ one, below, chance }: Random, n: number): Json[] {
  const digits = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
  return Array.from({ length: n }, () => {
    const now = noon + below(3_000_000);
    const id = Array.from({ length: one([1, 8, 32, 32, 32]) }, () => one([..."0123456789abcdef"])).join("");
    const secret = one(["s3cret", "0123456789abcdef".repeat(4), "ключ 🔑", "a".repeat(100)]);
    const secrets = one([[secret], [secret, "other"], ["other", secret], ["other"], ["new", "other", secret]]);
    if (chance(0.2)) return { function: "issue", id, secret, now };
    const e = Math.floor(now / 1000) + one([86_400, 1, 0, 1, 2, -1, -86_400]);
    const payload = one<string>([...Array.from({ length: 6 }, () => JSON.stringify({ c: id, e })), JSON.stringify({ e, c: id, x: "ü" }), JSON.stringify({ c: id }), JSON.stringify({ c: id, e: String(e) }),
      JSON.stringify({ c: id, e: null }), JSON.stringify({ c: 5, e }), JSON.stringify([id, e]), "null", "5", "", "{", JSON.stringify({ c: id, e: e + 0.5 }), ` ${JSON.stringify({ c: id, e })} `]);
    let token = signed(`${one(["dct_", "dct_", "dct_", "dct_", "dct_", "DCT_", ""])}${encoded(payload)}`, secret);
    if (chance(0.5)) {
      const at = below(token.length);
      token = one([
        () => token.slice(0, at) + one([...digits]) + token.slice(at + 1), () => token.slice(0, at) + token.slice(at + 1), () => token.slice(0, -1) + one([...digits]), () => token.slice(0, -1),
        () => `${token}=`, () => `${token}.`, () => `${token}.${one([...digits])}`, () => token.replaceAll("-", "+").replaceAll("_", "/").replace("dct/", "dct_"), () => `${token}\n`, () => ` ${token}`, () => token.split(".")[0]!,
        () => `${token.slice(0, at)}${one(["ü", "🍵", "%", " ", "\n", "="])}${token.slice(at)}`,
      ])();
    }
    return { function: "chatOf", token, secrets, now };
  });
}

/** One log with each kind of event that chats don't write, right after the agent has said something. */
export function unusual(agent: string, log: readonly Json[]): Json[] {
  const at = log.findIndex(({ event }) => event.kind === "spoke") + 1;
  const { time, event: { call: id } } = log[at - 1]! as { time: number; event: Json };
  const events: Json[] = [
    { kind: "cut", id, text: "" }, { kind: "cut", id, text: "Let" }, { kind: "cut", id: 99, text: "" }, { kind: "said", text: "", plain: "", seen: null }, { kind: "speaking" }, { kind: "maybe", text: "yes", plain: "yes" },
    { kind: "finish", text: "" }, { kind: "finish", text: "Our time is up." }, { kind: "gone", atOnce: true }, { kind: "gone", atOnce: false }, { kind: "pressed", yes: true, turn: id }, { kind: "tick" }, { kind: "resumed" }, { kind: "begin" },
  ];
  return events.map((event) => ({ function: "feed", agent, log: log.toSpliced(at, 0, { time, event }) }));
}

/** Logs that no chat has written: with entries that are missing, twice, in another order, or from a phone call. The events have
 * to follow from any log. */
export function strange(agent: string, log: readonly Json[], { one, below, chance }: Random): Json {
  const all = [...log];
  const ids = (): number => below(all.length + 2);
  const others = (): Json[] => [
    { kind: "cut", id: ids(), text: one(["", "Hel", "Hello"]) }, { kind: "speaking" }, { kind: "maybe", text: "yes", plain: "yes" }, { kind: "finish", text: one(["", "Our time is up."]) },
    { kind: "gone", atOnce: chance(0.5) }, { kind: "pressed", yes: chance(0.5), turn: ids() }, { kind: "heard", id: ids() }, { kind: "said", text: one(["", "yes", "Hm"]), plain: one(["", "yes", "hm"]), seen: one([null, ids()]) },
    { kind: "tick" }, { kind: "resumed" }, { kind: "begin" }, { kind: "spoke", call: ids(), text: "And then " }, { kind: "thought", call: ids() }, { kind: "lost", call: ids(), declined: chance(0.5) },
    { kind: "ran", run: ids(), outcome: { kind: "broke", reason: "it was interrupted" } }, { kind: "read", call: ids(), reading: one(["yes", "no", "other"]) },
  ];
  for (let changes = 1 + below(4); changes > 0; changes--) {
    const at = below(all.length + 1);
    const time = (all[at] ?? all.at(-1) ?? { time: noon })["time"] as number;
    // What an answer has said so far, up to here.
    const spoken = all.slice(0, at).findLast(({ event }) => event.kind === "spoke")?.["event"];
    one([
      ...Array.from({ length: spoken === undefined ? 0 : 4 }, () => () => all.splice(at, 0, { time, event: { kind: "cut", id: spoken.call, text: one(["", spoken.text.slice(0, 5), spoken.text]) } })),
      () => all.splice(at, 1), () => all.splice(at, 0, ...all.slice(at, at + 1)), () => all.splice(at, 2, ...all.slice(at, at + 2).toReversed()), () => (all.length = at),
      ...Array.from({ length: 6 }, () => () => all.splice(at, 0, { time, event: one(others()), ...(chance(0.2) && { key: "k" }) })),
    ])();
  }
  return { function: "feed", agent, log: all };
}
