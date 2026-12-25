/* Prints cases of a recording of the website chat so that a person can read them:
 *
 *   node conformance/record/show-chat.ts conformance/chat.jsonl.gz "a complete chat"
 */
import { read } from "./chat/replay.ts";
import type { Happening, Json, Line } from "./chat/world.ts";

const [path = "conformance/chat.jsonl.gz", wanted = ""] = process.argv.slice(2);

const short = (x: unknown, most = 300): string => {
  const text = (JSON.stringify(x) ?? "").replaceAll(/[0-9a-f]{28}([0-9a-f]{4})/g, "…$1").replaceAll(/dct_[\w-]{8,}\.[\w-]*/g, "dct_…").replaceAll(/dct_[\w-]{8,}/g, "dct_…");
  return text.length > most ? `${text.slice(0, most)}…` : text;
};
const told = ({ kind, ...rest }: Happening): string => {
  if (kind === "write") return `write ${rest["r"]} ${String(rest["text"]).split("\n\n").filter(Boolean).map((frame) => frame.replace(/^id: \d+\ndata: /, "")).join("  ")}`;
  if (kind === "entry") return `entry …${String(rest["chat"]).slice(-4)} ${short({ ...rest["entry"].event, key: rest["entry"].key }, 200)}`;
  return `${kind} ${short(rest)}`;
};

let on = false;
let start = 0;
for (const line of read(path) as Json[]) {
  if ("case" in line) {
    on = line["case"].includes(wanted);
    start = 0;
    if (on) process.stdout.write(`\n== ${line["case"]}\n${line["about"]}\n`);
  } else if (on && "in" in line) {
    const { now, who, in: input, out } = line as unknown as Line;
    start ||= now;
    process.stdout.write(`${String(now - start).padStart(7)} ${who} ${told(input)}\n${out.map((o) => `            → ${told(o)}\n`).join("")}`);
  } else if (on && "function" in line) process.stdout.write(`${short(line, 2000)}\n`);
}
