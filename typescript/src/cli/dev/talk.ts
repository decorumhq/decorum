/*
 * Runs one conversation in its own process: `node talk.ts agent.ts`. The server starts a new process when a file has changed, so
 * the agent is always up to date. It also means that a crash of the agent doesn't affect the server.
 */

import { registerHooks } from "node:module";
import { fileURLToPath } from "node:url";
import { Conversation } from "../../conversation.ts";
import type { Agent } from "../../define.ts";
import { delays } from "../../delays.ts";
import { languageName } from "../../languages.ts";
import { voicePace } from "../../voice.ts";
import { finished, valueFrom } from "../chat.ts";
import { type Models, modelsFromEnv } from "../models.ts";
import { load, type Loaded, readEnv, sourceAt } from "../project.ts";
import { whatFailed, whyNotLoaded } from "../reasons.ts";
import { settingsIn } from "../settings.ts";
import { draftOf } from "./drafts.ts";
import type { About, News, Report } from "./messages.ts";
import { Viewer } from "./view.ts";
import { stampOf } from "./watch.ts";

/** What the server receives: news for the page, and the files that the agent consists of. */
export type FromTalk = News | { readonly kind: "file"; readonly file: string; readonly stamp: string };

const tell = (news: FromTalk, then?: () => void): void => {
  if (process.connected) process.send!(news, undefined, undefined, then);
};

registerHooks({
  // Files that can't be found are reported as well, because the user may create them next.
  resolve(specifier, context, next) {
    if (/^\.{0,2}\//.test(specifier) && context.parentURL !== undefined) report(new URL(specifier, context.parentURL).href);
    return next(specifier, context);
  },
  load(url, context, next) {
    report(url);
    return next(url, context);
  },
});

const reported = new Set<string>();
function report(url: string): void {
  if (!url.startsWith("file:") || url.includes("/node_modules/") || reported.has(url)) return;
  reported.add(url);
  const file = fileURLToPath(url);
  tell({ kind: "file", file, stamp: stampOf(file) });
}

const file = process.argv[2]!;
let talk: Conversation | undefined;
let viewer: Viewer | undefined;

/** Handles the reports from the page. */
let obey: (report: Report) => void = () => {};
process.on("message", (report: Report) => obey(report));
process.on("disconnect", async () => {
  // The page was closed or has started another conversation, so this one ends.
  if (talk !== undefined) await finished(talk.end({ atOnce: true }));
  process.exit();
});

let failed = false;
/** Reports why the agent can't be loaded or has crashed. If there was a conversation, the process keeps running, so that the user
 * can still copy the log. */
function fail(error: unknown): void {
  const why = whyNotLoaded(error, file);
  // This isn't an error with our own explanation, so the stack is printed to the terminal.
  if (why !== error) console.error(error);
  if (failed) return;
  failed = true;
  const [message, points] = "problems" in why ? ["Fix these problems first:", why.problems] : [why.message, why.points];
  tell({ kind: "failed", message: viewer?.secrets.hide(message) ?? message, points }, () => {
    if (talk === undefined) process.exit(1);
  });
}
process.on("uncaughtException", fail);

try {
  const source = sourceAt([file], "dev");
  readEnv(source);
  const loaded = await load(source);
  const agent = loaded.make();
  const { model, timeZone } = settingsIn(source.folder);
  const models = await modelsFromEnv(model, (usage) => viewer?.used(usage));
  obey = (report) => {
    if (report.kind !== "begin") return;
    viewer = new Viewer(agent);
    viewer.taken = report.n;
    talk = begin(loaded, agent, models, viewer, { ...report, ...(timeZone !== undefined && { timeZone }) });
  };
  tell({ kind: "ready", about: aboutOf(loaded, agent, models) });
} catch (error) {
  fail(error);
}

function aboutOf({ name, start }: Loaded, { spec, options: { languages = [] } }: Agent, models: Models): About {
  return {
    name, model: models.name,
    languages: languages.map((tag) => ({ tag, name: languageName(tag) })),
    given: spec.facts.filter((f) => f.how.kind === "given" && f.name !== "today" && !(f.name === "language" && languages.length > 0)).map(({ name, about, secret }) => {
      const value = start[name];
      return { name, about, secret, ...(value !== undefined && { start: secret || (typeof value === "string" ? value : JSON.stringify(value)) }) };
    }),
  };
}

/** The settings that were chosen on the page, and the agent's time zone. */
type Setting = Report & { readonly kind: "begin" } & { readonly timeZone?: string };

function begin(loaded: Loaded, agent: Agent, { model, reader }: Models, viewer: Viewer, { given, language, aloud, timeZone }: Setting): Conversation {
  /** The `at` of the last delay that was reported to the page. */
  let timed: number | undefined;
  let due: NodeJS.Immediate | undefined;
  /** Sends a new view to the page. If there are several steps in a row, it only sends one after the last of them. */
  const show = (): void => {
    due ??= setImmediate(() => {
      due = undefined;
      tell({ kind: "view", view: viewer.view(talk.state) });
    });
  };
  const talk: Conversation = new Conversation(agent, {
    model, ...(reader && { reader }), ...(language !== undefined && { language }), ...(timeZone !== undefined && { timeZone }),
    // Values that weren't changed on the page are taken from the file, because they may not be text there.
    given: { ...loaded.start, ...Object.fromEntries(Object.entries(given).map(([name, text]) => [name, text === "" ? undefined : valueFrom(text)])) },
    output: {
      ...(aloud && { pace: voicePace }),
      say(turn, text) {
        tell({ kind: "say", turn, text, own: talk.state.talk.find((t) => t.id === turn)?.own ?? false });
        const { at, words } = delays(talk.spec, talk.log).at(-1) ?? {};
        if (words === undefined || at === timed) return;
        timed = at;
        tell({ kind: "waited", turn, ms: words });
      },
      close: (turn) => tell({ kind: "close", turn }),
      hush: () => tell({ kind: "hush" }),
      handoff: (reason) => tell({ kind: "over", text: `Handed over to a person: ${reason}.` }),
      leave: () => tell({ kind: "over", text: "The conversation is over." }),
    },
    onStep(entry, state) {
      viewer.step(entry, state);
      show();
    },
    onError(error, where) {
      viewer.problem(whatFailed(error, where));
      show();
    },
  });

  obey = (report) => {
    viewer.taken = report.n;
    show();
    if (talk.ended && report.kind !== "write") return;
    try {
      switch (report.kind) {
        case "begin": return;
        case "speaking": return talk.speaking();
        case "maybe": return talk.maybe(report.text);
        case "said": return talk.said(report.text, report.seen);
        case "heard": return talk.heard(report.turn);
        case "cut": return talk.cut(report.turn, report.text);
        case "press": return talk.press(report.yes, report.turn);
        case "tell": return talk.tell(report.name, report.value === "" ? undefined : valueFrom(report.value));
        case "end":
          tell({ kind: "over", text: "You hung up. The last thing you said still counts." });
          return void talk.end().then(() => tell({ kind: "note", text: "The conversation is over." }));
        case "write": return tell({ kind: "written", what: report.what, text: draftOf(report.what, { talk, agent, source: loaded, secrets: viewer.secrets, timeZone }) });
      }
    } catch (error) {
      viewer.problem(String(error));
    }
  };
  talk.begin();
  return talk;
}
