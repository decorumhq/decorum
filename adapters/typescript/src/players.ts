import type { Conversation } from "./conversation.ts";
import * as core from "./core/index.ts";
import type { Model } from "./model.ts";
import type { Said } from "./transcript.ts";

/*
 * The other models in an eval, besides the one being tested: one plays the user, and one judges the conversation.
 */

/** What the judge decided about a statement. */
export interface Verdict {
  readonly statement: string;
  /** Whether the statement is true, or `undefined` if it couldn't be judged. */
  readonly holds: boolean | undefined;
  /** The judge's reason, or the error if there's no verdict. */
  readonly why: string;
}

/** How long these models may take for an answer, in milliseconds, and how many times they're asked. */
const patience = 30_000;
const mostTries = 3;
/** What the model that plays the user writes when it hangs up or presses a button. */
export const hangUp = "<hang-up>";
export const buttons = { yes: "<press-yes>", no: "<press-no>" };

/** Gets an answer from the model that plays the user or from the judge. If it takes too long, it's asked again, because that
 * has nothing to do with the agent. */
const wordsOf = async (model: Pick<Model, "reply">, who: string, prompt: core.Prompt, tries = 1): Promise<string> => {
  const stop = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const tooLong = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(new Error(`${who} didn't answer within ${patience / 1000} seconds, ${mostTries} times in a row`));
      stop.abort();
    }, patience);
  });
  const reading = async (): Promise<string> => {
    let words = "";
    for await (const chunk of model.reply({ prompt }, stop.signal)) if (chunk.kind === "text") words += chunk.text;
    return words.trim();
  };
  // Don't rely on the signal alone, because not every model reacts to it.
  return Promise.race([reading(), tooLong]).finally(() => clearTimeout(timer)).catch((error: unknown) => {
    if (!stop.signal.aborted || tries === mostTries) throw error;
    return wordsOf(model, who, prompt, tries + 1);
  });
};

/** Returns what this user would say next. `who` describes them. */
export const play = (model: Pick<Model, "reply">, who: string, { spec, state, known }: Conversation): Promise<string> => {
  const button = state.question !== null && core.agentWantsButton(spec, state.question.fact);
  return wordsOf(model, "the model that plays the user", {
    system: [
      "You play a person who talks to an assistant. You are never the assistant. Stay in your role, and do not mention that you play it.",
      `Who you are, what you want and how you behave:\n${who}`,
      `Today is ${known.find((k) => k.fact === "today")?.value.text}.`,
      [
        "How you talk:",
        "- Like people do on the phone: one or two short sentences, in plain words.",
        "- You say what you want, and answer what you are asked. You do not tell everything at once unless that is how you are.",
        "- What is not written above you do not know, or you say something harmless that fits. You do not invent names, numbers or dates.",
        `- You stay until what you want is really done, or it is clear that you will not get it. Only then say goodbye in a few words, and write ${hangUp} behind them.`,
      ].join("\n"),
    ].join("\n\n"),
    // The roles are swapped, because for this model the agent is the one who talks to it.
    messages: state.talk.filter((t) => t.text !== "").map((t) => ({ who: t.who === "person" ? "agent" : "person", text: t.text })),
    situation: [
      ...(button ? [`On your screen there are two buttons for the last question. To press one, write only ${buttons.yes} or ${buttons.no}.`] : []),
      "Write what you say next, and nothing else.",
    ].join("\n"),
  });
};

/** Asks a model whether a statement about the conversation is true. It writes the reason first, so that the verdict is based
 * on it. */
export async function confirm(model: Pick<Model, "reply">, statement: string, lines: readonly Said[]): Promise<Verdict> {
  const prompt: core.Prompt = {
    system: [
      "You check conversations between a person and an assistant. `them` is the person. `model` and `engine` are both the assistant. `code` is what the software behind it has found or done, and `app` is what it was told by an application.",
      "You are given a statement about the conversation. Decide whether it is true, from what is written there and nothing else.",
      "First write one short sentence that says what decides it. Then write TRUE or FALSE on a line of its own: TRUE if the statement as a whole is true, also if it says that something did not happen.",
    ].join("\n"),
    messages: [],
    situation: `The conversation:\n\n${lines.map(({ who, text }) => `${who}: ${text}`).join("\n")}\n\nThe statement: ${statement}`,
  };
  try {
    for (let tries = 1; ; tries++) {
      const words = await wordsOf(model, "the judge", prompt);
      // The verdict is on a line of its own, or a sentence of its own at the end. "That is not true." doesn't count as one.
      const [last, verdict] = /(?<=^|\n|[.!?]["”)*_]*\s)[\s*_"`]*(true|false)[\s*_"`.]*$/i.exec(words) ?? [];
      if (verdict === undefined && tries < 2) continue;
      const why = words.slice(0, words.length - (last?.length ?? 0)).replaceAll(/\s+/g, " ").trim();
      return { statement, holds: verdict === undefined ? undefined : verdict.toLowerCase() === "true", why };
    }
  } catch (error) {
    return { statement, holds: undefined, why: String(error) };
  }
}
