import { type Dice, dice } from "./many.ts";
import { signatureOf } from "./world.ts";
import type { Frozen } from "./world.ts";

/* Single functions: what goes in, and what comes out. */

export interface Part {
  readonly kind: "xml" | "twiml" | "frame" | "form" | "address" | "signed" | "transfer" | "refusal" | "playback" | "recent";
  readonly in: any;
  readonly out?: any;
}

/** Runs the function that a part is about. */
export async function runner({ load }: Frozen): Promise<(part: Part) => Promise<unknown>> {
  const [xml, twiml, { frameOf }, { signed }, { isTransfer }, { refusalIn }, { Playback }, { Recent }] = await Promise.all(
    ["twilio/xml", "twilio/twiml", "twilio/frames", "twilio/signature", "transfer", "twilio/dialling", "twilio/playback", "twilio/recent"].map((file) => load(`src/${file}.ts`)));
  const built = ({ name, attributes, children = [] }: any): unknown => xml.element(name, attributes, ...children.map((child: any) => (typeof child === "string" ? child : built(child))));
  return async ({ kind, in: input }) => {
    switch (kind) {
      case "xml": return xml.write(built(input));
      case "twiml": return twiml.response(...input.map(([name, ...args]: any) => twiml[name](...args)));
      case "frame": return frameOf(input) ?? null;
      case "form": return [...new URLSearchParams(new TextDecoder().decode(Buffer.from(input, "base64")))];
      case "address": {
        const { pathname, search, searchParams } = new URL(input);
        return { name: pathname.split("/").at(-1), search, query: [...searchParams] };
      }
      case "signed": return signed({ ...input, ...(input.form && { form: new URLSearchParams(input.form) }) }, input.tokens);
      case "transfer": return isTransfer(input);
      case "refusal": return refusalIn(new URLSearchParams(input));
      case "playback": {
        const playback = new Playback();
        return input.map(([name, ...args]: any) => ({ reports: playback[name](...args) ?? [], current: playback.current ?? null }));
      }
      case "recent": {
        let now = 0;
        const recent = new Recent(() => now);
        return input.map(([time, name, ...args]: any) => {
          now = time;
          return recent[name](...args) ?? null;
        });
      }
    }
  };
}

const awkward = ["", " ", "a", "Li & Sons", "<b>\"5' 3\"</b>", "a\tb\nc\rd", "\u0000\u0008\u000b\u000c\u000e\u001f\u007f\u0085", "\ufffe\uffff\ufffd", "👍🏽 naïve ¿sí? 中文", "\u{10ffff}\u{1f600}", "]]>", "&amp;", "a\u2028b\u00a0c"];

/** What goes in. With more `rounds`, more of the inputs that come from random numbers. */
export function* parts(rounds: number): Generator<Part> {
  /* XML. */
  for (const text of awkward) yield { kind: "xml", in: { name: "Say", attributes: { voice: text }, children: [text] } };
  yield { kind: "xml", in: { name: "A" } };
  yield { kind: "xml", in: { name: "A", attributes: { b: 1.5, c: true, d: false, e: 0, f: 1e21, g: -0.25 }, children: ["x", { name: "B", children: [{ name: "C" }, ""] }, { name: "D" }] } };

  /* TwiML. */
  const action = "https://example.com/phone/next?step=a&b=c";
  const relay = { url: "wss://example.com/phone/relay", action };
  const voices = [{ code: "en-US", ttsProvider: "Google", voice: "en-US-Journey-O", transcriptionProvider: "Deepgram", speechModel: "nova-3-general" }, { code: "es-US" }, { code: "de-DE", voice: "a&b" }];
  for (const verbs of [
    [], [["hangup"]], [["reject"]], [["reject", false]], [["reject", true]], [["pause"]], [["pause", 0]], [["pause", 2.5]],
    ...awkward.map((text) => [["say", text]]), [["say", "a", {}]], [["say", "a", { voice: "Polly.Joanna-Neural" }]], [["say", "a", { language: "en-GB" }], ["hangup"]], [["say", "a", { voice: "", language: "de-DE" }]],
    [["dial", { to: "+13125550123", action }]], [["dial", { to: "+13125550123", action, ring: 0 }]],
    [["dial", { to: "sip:a@example.com;x=<1>", action, ring: 25, limit: 7200, callerId: "+13125550199", screen: "https://example.com/phone/screen?call=1&x=2" }]],
    [["whisper", {}]], [["whisper", { announce: "" }]], [["whisper", { announce: "A call & more" }, { voice: "x" }]], [["whisper", { accept: { prompt: "Press 1.", action } }]],
    [["whisper", { announce: "A call.", accept: { prompt: "Press 1.", action } }, { language: "en-US" }]],
    [["record", { action, done: `${action}#rc=3&rp=5xx,ct,rt` }]], [["record", { action, done: action, seconds: 0 }]], [["record", { action, done: action, seconds: 30 }], ["hangup"]],
    [["connect", relay]], [["connect", { ...relay, greeting: "" }]], [["connect", { ...relay, greeting: "Hello." }]], [["connect", { ...relay, languages: [] }]],
    [["connect", { ...relay, languages: voices.slice(0, 1) }]], [["connect", { ...relay, languages: voices }]], [["connect", { ...relay, languages: voices.toReversed() }]],
    [["connect", { ...relay, languages: [{ code: "multi" }] }]], [["connect", { ...relay, languages: [{ code: "multi", ttsProvider: "ElevenLabs", voice: "abc", speechModel: "nova-3" }, { code: "en-US" }] }]],
    [["connect", { ...relay, languages: [{ code: "en-US" }, { code: "multi" }] }]],
    [["connect", { ...relay, hints: [] }]], [["connect", { ...relay, hints: ["", " ", ","] }]], [["connect", { ...relay, hints: ["Li, Dr.", " Robin ", "a,b,c", "x"] }]],
    [["connect", { ...relay, parameters: {} }]], [["connect", { ...relay, parameters: { secret: "a\"b", other: "" } }]],
  ]) yield { kind: "twiml", in: verbs };

  /* The messages of the relay. */
  const values = ["\"a\"", "\"\"", "7", "null", "true", "false", "[]", "[\"a\"]", "{}", "{\"secret\":\"a\",\"b\":7}"];
  const fields = { setup: ["callSid", "customParameters"], prompt: ["voicePrompt", "last"], interrupt: ["utteranceUntilInterrupt"], dtmf: ["digit"], info: ["name", "value"], error: ["description"] };
  for (const [type, names] of Object.entries(fields)) {
    yield { kind: "frame", in: `{"type":"${type}"}` };
    for (const name of names) for (const value of values) yield { kind: "frame", in: `{"type":"${type}","${name}":${value}}` };
  }
  for (const data of [
    "", " ", "x", "{", "null", "true", "7", "\"setup\"", "[]", "[{\"type\":\"setup\"}]", "{}", "{\"type\":null}", "{\"type\":[\"setup\"]}", "{\"type\":\"SETUP\"}", "{\"type\":\"setup \"}", "{\"type\":\"constructor\"}",
    " {\n\"type\" : \"dtmf\" , \"digit\":\"\\u0031\" } ", "{\"type\":\"error\",\"type\":\"dtmf\",\"digit\":\"1\"}", "{\"type\":\"dtmf\",\"digit\":\"1\"} x", "{\"type\":\"dtmf\",\"digit\":\"1\",}", "{'type':'dtmf'}",
    "\ufeff{\"type\":\"dtmf\",\"digit\":\"1\"}", "{\"type\":\"dtmf\",\"digit\":\"👍\"}", "{\"type\":\"dtmf\",\"digit\":\"\\ud83d\\udc4d\"}", "{\"type\":\"info\",\"name\":\"tokensPlayed\",\"value\":1e400}", "{\"type\":\"dtmf\",\"digit\":\"a\nb\"}",
    "{\"type\":\"setup\",\"callSid\":\"a\",\"customParameters\":\"ab\"}", "{\"type\":\"setup\",\"callSid\":\"a\",\"customParameters\":{\"__proto__\":\"a\",\"secret\":null}}", "NaN", "{\"type\":\"dtmf\",\"digit\":\"1\",\"x\":01}",
  ]) yield { kind: "frame", in: data };

  /* Forms and addresses. */
  const bytes = (text: string) => Buffer.from(text).toString("base64");
  for (const text of ["", "a", "a=", "=a", "=", "&", "a&b", "a=1&a=2", "a=b=c", "a+b=c+d", "a%20b=%2B%26%3D", "%", "%4", "%zz=%4x", "%e2%82%ac=%E2%82", "%ff=%00", "é=ü", "\ufeffa=1", "a=%EF%BB%BF1", "a=1;b=2", "a=%F0%9F%91%8D&👍=1", " a = b ", "a\n=b\r\n", "%u0041=1", "a=%ED%A0%80"]) {
    yield { kind: "form", in: bytes(text) };
  }
  for (const raw of [[0xff], [0x61, 0x3d, 0xc3], [0x61, 0x3d, 0xc3, 0x28], [0xef, 0xbb, 0xbf], [0xef, 0xbb, 0xbf, 0xef, 0xbb, 0xbf, 0x61], [0x61, 0x3d, 0xf0, 0x9f, 0x91], [0x61, 0x3d, 0xed, 0xa0, 0x80], [0xc0, 0x80], [0xf5, 0x80, 0x80, 0x80], [0x00]]) {
    yield { kind: "form", in: Buffer.from(raw).toString("base64") };
  }
  for (const end of ["", "/", "?", "/voice", "/voice/", "/voice?", "/voice?a", "/voice?a=1&b=2", "/voice#x", "/voice?a#b?c", "/voice?a=b c", "/voice?a='\"<>`{}|\\^", "/voice?é=ü", "/voice?%zz=%C3", "/a/../voice", "/a/./voice", "/voice/..", "/%76oice", "//voice", "/a\\voice", "/voice;x", "/voice?a=1?b=2", "/voice?a=+%2B", "/vo\tice", "/voice?a=\nb", "/voice ", "/Voice", "/vöice"]) {
    yield { kind: "address", in: `https://example.com/phone${end}` };
  }

  /* Signatures. */
  const address = "https://example.com/phone/voice?a=1";
  for (const [url, form, tokens] of [
    [address, undefined, "a"], [address, [], "a"], [address, [["b", "2"], ["a", "1"]], "a"], [`${address}#rc=3&rp=5xx`, [["b", "2"], ["B", "1"], ["_", "3"], ["é", "4"], ["", "5"]], "a"],
    [address, [["a", "2"], ["b", "x"], ["a", "1"]], "a"], ["wss://example.com/phone/relay", undefined, ["b", "a"]], [`${address}#a\nb#c`, [["\u{1f600}", "1"], ["\uff01", "2"]], "a"], [address, [["ab", "c"], ["a", "bc"]], "é👍"],
  ] as const) {
    const by: string = typeof tokens === "string" ? tokens : tokens.at(-1)!;
    const text = url.replace(/#[^]*$/, "") + [...form ?? []].toSorted(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).flat().join("");
    const right = signatureOf(by, text);
    for (const signature of [right, right.slice(0, -1), `${right} `, "", null, right.toLowerCase()]) yield { kind: "signed", in: { url, signature, ...(form && { form }), tokens } };
    for (const others of ["", [], ["", ""], ["x"], ["x", by], [by, "x"], `${by} `]) yield { kind: "signed", in: { url, signature: right, ...(form && { form }), tokens: others } };
  }

  /* Transfers. */
  for (const x of [null, 1, "a", [], {}, { transfer: null }, { transfer: "a" }, { transfer: [] }, { transfer: {} }, { transfer: { to: 5 } }, { transfer: { to: null } }, { transfer: { to: "" } }, { transfer: { to: "+1" } }, { transfer: { to: "+1", ring: "a" }, x: 1 }, [{ transfer: { to: "+1" } }]]) {
    yield { kind: "transfer", in: x };
  }
  for (const status of ["no-answer", "busy", "completed", "failed", "canceled", "answered", "", "Busy", "unknown"]) yield { kind: "refusal", in: [["DialCallStatus", status]] };
  yield { kind: "refusal", in: [] };

  /* What was heard. */
  for (const steps of playbacks) yield { kind: "playback", in: steps };
  for (let seed = 0; seed < 100 * rounds; seed++) yield { kind: "playback", in: heard(dice(seed)) };

  /* What is kept for an hour. */
  const hour = 60 * 60_000;
  yield { kind: "recent", in: [[0, "get", "a"], [0, "set", "a", 1], [hour, "get", "a"], [hour * 9, "get", "a"], [hour * 9, "set", "b", 2], [hour * 9, "get", "a"], [hour * 9, "get", "b"], [hour * 9, "delete", "b"], [hour * 9, "get", "b"], [hour * 9, "delete", "c"]] };
  yield { kind: "recent", in: [[0, "set", "a", 1], [10, "set", "b", 2], [20, "set", "c", 3], [hour - 1, "set", "d", 4], [hour - 1, "get", "a"], [hour, "set", "e", 5], [hour, "get", "a"], [hour, "get", "b"], [hour + 19, "set", "f", 6], [hour + 19, "get", "b"], [hour + 19, "get", "c"]] };
  // A new value for a key keeps the place of the old one, so it can stay longer than an hour.
  yield { kind: "recent", in: [[0, "set", "a", 1], [10, "set", "b", 2], [hour - 1, "set", "a", 3], [hour + 20, "set", "c", 4], [hour + 20, "get", "a"], [hour + 20, "get", "b"], [2 * hour, "set", "d", 5], [2 * hour, "get", "a"], [2 * hour, "get", "b"]] };
}

const playbacks: readonly (readonly (readonly [string, ...unknown[]])[])[] = [
  [["sent", 1, "Hello."], ["played", "Hello."], ["played", "Hello."], ["stopped"]],
  [["sent", 1, "Hello."], ["played", "Hello"], ["overdue"], ["stopped"]],
  [["sent", 1, "5, 5, 5"], ["played", "5, "], ["interrupted", "5, "], ["stopped"]],
  [["sent", 1, "5, 5, 5"], ["interrupted", "5, 5"], ["sent", 2, "5"], ["played", "5"]],
  [["sent", 1, "One "], ["sent", 1, "two "], ["sent", 2, "three"], ["played", "One two three"]],
  [["sent", 1, "One two"], ["played", "One "], ["played", "One two"], ["stopped"]],
  [["sent", 1, "One two"], ["sent", 2, "Three four"], ["played", "Three "], ["interrupted", "four"]],
  [["sent", 1, "One"], ["sent", 2, "Two"], ["overdue"], ["played", "Two"]],
  [["sent", 1, "One."], ["interrupted", "One."], ["sent", 2, "One."], ["interrupted", ""], ["stopped"]],
  [["overdue"], ["stopped"], ["interrupted", "a"], ["played", "a"], ["played", ""], ["sent", 1, ""], ["played", "a"]],
  [["sent", 1, "5, 5, 5, 5"], ["played", "5, "], ["played", "5, "], ["interrupted", "5, 5, "]],
  [["sent", 1, "5 5 5 5"], ["played", "5 5 "], ["interrupted", "5 5"]],
  [["sent", 1, "One. Two."], ["played", "One. "], ["interrupted", "One. "], ["sent", 2, "One. Two."], ["interrupted", "One. "]],
  [["sent", 1, "👍"], ["sent", 2, "OK 👍"], ["played", "OK"]],
  // Only letters and digits have to be reported at the end. Signs and marks don't.
  [["sent", 1, "That is 5 €."], ["played", "That is 5"], ["sent", 2, "Press #️⃣"], ["played", "Press"], ["sent", 3, "1 + 1 = 2"], ["played", "1 + 1"], ["stopped"]],
  // A report of everything that was played so far comes before one of the latest part.
  [["sent", 1, "ha ha ha ha"], ["played", "ha "], ["played", "ha ha "], ["overdue"]],
  // Spaces of every kind, invisible letters, and letters that are written in two ways.
  [["sent", 1, "1\u202f200 1\u202f200 1\u202f200"], ["played", "1\u202f200 "], ["interrupted", "1 200"]],
  [["sent", 1, "5\u00a05\u20095\u16805\u200b5"], ["played", "5\u00a05"], ["interrupted", "5 5"], ["sent", 2, "5\u200b5 5"], ["played", "5\u200b5"], ["interrupted", "55"]],
  [["sent", 1, "co\u00adoperate\u200d now, 1️⃣ or ❤️ two"], ["played", "cooperate now, 1 "], ["played", "or two"]],
  [["sent", 1, "naïve cafe\u0301 각"], ["played", "nai\u0308ve café "], ["played", "\u1100\u1161\u11a8"]],
  // This is the only letter that is an emoji when it's written as two code points, and none as a single one.
  [["sent", 1, "A \u21ae B"], ["played", "A \u2194\u0338 B"], ["sent", 2, "A \u2194\u0338 B"], ["played", "A \u21ae"], ["stopped"]],
];

/** Random texts, and reports about them that are often almost right. */
function heard({ below, chance, pick }: Dice): [string, ...unknown[]][] {
  const texts = ["5, ", "5", "Yes. ", "Is that right?", "At nine, ", "on all days. ", "naïve ", "👍 ", "…", "Dr. Li ", "e\u0301", "\n", "中文 ", "1200 "];
  const some = () => Array.from({ length: 1 + below(4) }, () => pick(texts)).join("");
  const steps: [string, ...unknown[]][] = [];
  let id = 1;
  let open = "";
  for (let i = 3 + below(8); i > 0; i--) {
    const report = (): string => {
      const start = chance(0.8) ? 0 : below(open.length);
      const part = open.slice(start, chance(0.4) ? undefined : start + below(open.length + 1));
      return (chance(0.1) ? some() : chance(0.2) ? part.trim() : chance(0.1) ? part.toUpperCase() : part).toWellFormed();
    };
    switch (below(8)) {
      case 0: case 1: case 2: {
        const text = some();
        if (chance(0.5)) id++;
        steps.push(["sent", id, text]);
        open += text;
        break;
      }
      case 3: case 4: case 5: {
        const text = report();
        steps.push(["played", text]);
        if (chance(0.5)) open = open.slice(text.length);
        break;
      }
      case 6:
        steps.push(["interrupted", chance(0.5) && steps.at(-1)?.[0] === "played" ? steps.at(-1)![1] : report()]);
        open = "";
        id++;
        break;
      default:
        steps.push([pick(["overdue", "stopped"])]);
    }
  }
  return steps;
}
