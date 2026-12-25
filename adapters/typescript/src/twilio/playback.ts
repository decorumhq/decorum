import { upTo } from "../text.ts";

interface Utterance {
  readonly id: number;
  /** Everything that was sent of it so far. */
  text: string;
  /** The part, from the beginning, that Twilio has reported as played. */
  heard: string;
}

/** What happened to an utterance. If `whole` is set, everything that was sent of it was played. Otherwise it was cut off after
 * `heard`. */
export interface Report {
  readonly id: number;
  readonly whole: boolean;
  readonly heard: string;
}

/**
 * Works out what the caller has heard. Twilio plays the text in the order in which we send it, and reports what it has played,
 * but not which utterance that belongs to. So we match its reports with what we've sent. Anything that they don't cover counts
 * as not heard. If that's wrong, a question is asked twice. The opposite mistake would be worse, because a yes could then count
 * for something that the caller never heard.
 */
export class Playback {
  /** Everything that was sent, except for utterances that were cut off. */
  #sent: Utterance[] = [];
  /** Everything that Twilio has reported as played since the last interruption, without spaces. */
  #reported = "";

  sent(id: number, text: string): void {
    const utterance = this.#sent.find((u) => u.id === id);
    if (utterance === undefined) this.#sent.push({ id, text, heard: "" });
    else utterance.text += text;
  }

  /** The utterance that's being played, or `undefined` if there is none. */
  get current(): Readonly<Utterance> | undefined {
    return this.#open[0];
  }

  get #open(): Utterance[] {
    return this.#sent.filter((u) => u.heard.length < u.text.length);
  }

  /** Call this when Twilio reports that it has played this text. */
  played(text: string): Report[] {
    this.#reported += withoutSpaces(text);
    const reports: Report[] = [];
    let rest = text;
    while (rest.trim() !== "") {
      const next = this.#open.map((utterance) => ({ utterance, ...advance(utterance, rest) })).find((u) => u.heard.length > u.utterance.heard.length);
      if (next === undefined) break;
      // Twilio is already past the utterances before this one, so the rest of them will never be reported.
      reports.push(...this.#drop(this.#open.indexOf(next.utterance)));
      next.utterance.heard = next.heard;
      rest = next.rest;
      if (next.heard === next.utterance.text) reports.push({ id: next.utterance.id, whole: true, heard: next.heard });
    }
    return reports;
  }

  /** Call this when the caller has interrupted an utterance after this much of it. Twilio reports the same words as played just
   * before that. They must not count twice, or "5, 5" would become "5, 5, 5". */
  interrupted(text: string): Report[] {
    const played = this.#reported.endsWith(withoutSpaces(text)) ? [] : this.played(text);
    this.#reported = "";
    return [...played.map((report) => ({ ...report, whole: false })), ...this.stopped()];
  }

  /** Call this when nothing more will be played. */
  stopped(): Report[] {
    return this.#drop(this.#open.length);
  }

  /** Gives up on the current utterance, which Twilio should have reported by now. */
  overdue(): Report[] {
    return this.#drop(1);
  }

  #drop(count: number): Report[] {
    const dropped = this.#open.slice(0, count);
    this.#sent = this.#sent.filter((u) => !dropped.includes(u));
    return dropped.map(({ id, heard }) => ({ id, whole: false, heard }));
  }
}

const withoutSpaces = (text: string): string => text.replaceAll(/\s/g, "");

/** Returns how much of an utterance has been heard after the report `played`, and the rest of the report. Twilio may report
 * everything that it has played of the utterance so far, or only the latest part. */
function advance({ text, heard }: Utterance, played: string): { readonly heard: string; readonly rest: string } {
  const all = along(text, played);
  if (all.heard.length > heard.length) return all;
  const last = along(text.slice(heard.length), played);
  return { heard: heard + last.heard, rest: last.rest };
}

/** Returns the beginning of `text` that `played` covers, and what comes after it in `played`. If the two differ before one of them
 * ends, `played` covers nothing. */
function along(text: string, played: string): { readonly heard: string; readonly rest: string } {
  const heard = upTo(text, played);
  const used = upTo(played, text);
  const rest = played.slice(used.length);
  // It makes no difference if punctuation at the end is missing in the report.
  if (!/[\p{L}\p{N}]/u.test(text.slice(heard.length))) return { heard: text, rest };
  return used === played ? { heard, rest } : { heard: "", rest: played };
}
