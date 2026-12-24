/** Finds words and sentences in any language. Nothing here looks for particular words. */

const words = new Intl.Segmenter(undefined, { granularity: "word" });
const sentences = new Intl.Segmenter(undefined, { granularity: "sentence" });
const characters = new Intl.Segmenter(undefined, { granularity: "grapheme" });

/** The words of a text in lower case and without punctuation, so that quotes can be found in it. A text without words,
 * such as "👍" or "?", is returned as it is, because it also says something. The result is only empty if the text
 * was. */
export function plain(text: string): string {
  const normal = text.normalize("NFKC").trim();
  const out: string[] = [];
  for (const { segment, isWordLike } of words.segment(normal)) {
    if (isWordLike) out.push(segment.toLowerCase().replaceAll("’", "'"));
  }
  return out.length === 0 ? normal : out.join(" ");
}

/** The text on one line and without extra spaces, for lines that are said aloud. */
export const oneLine = (text: string): string => text.replaceAll(/\s+/g, " ").trim();

/** Characters that make no sound: spaces, emoji and flags. */
const silent = /^(\s|\p{Extended_Pictographic}|\p{Regional_Indicator})/u;
/** Invisible characters, and the frame around the digit of a keycap emoji. */
const invisible = /[\p{Default_Ignorable_Code_Point}\u20E3]/gu;

/** The part of a character that is heard, or an empty string. */
const sound = (character: string): string =>
  silent.test(character) ? "" : character.normalize().replaceAll(invisible, "");

/**
 * The start of `text` that `heard` covers, exactly as it's written in `text`. The two are compared character by
 * character. Spaces and emoji can differ, but at any other difference the comparison stops. So an output that says
 * "twelve hundred" for "1200" still has to report "1200".
 */
export function upTo(text: string, heard: string): string {
  const sounds = [...characters.segment(heard.normalize())].map((c) => sound(c.segment)).filter((c) => c !== "");
  let next = 0;
  let end = 0;
  for (const { segment, index } of characters.segment(text)) {
    const expected = sound(segment);
    if (expected === "") continue;
    if (sounds[next] !== expected) return text.slice(0, end);
    next++;
    end = index + segment.length;
  }
  return text;
}

/** Splits a stream of text into sentences, so that each one can be said as soon as it's complete. */
export class Sentences {
  #rest = "";

  /** Adds text and returns the sentences that are certain to be complete now. Empty lines are added to the sentence
   * that follows them. */
  push(text: string): string[] {
    const parts = [...sentences.segment(this.#rest + text)].map((s) => s.segment);
    const last = parts.pop() ?? "";
    const out: string[] = [];
    let blank = "";
    for (const part of parts) {
      if (part.trim() === "") blank += part;
      else {
        out.push(blank + part);
        blank = "";
      }
    }
    this.#rest = blank + last;
    return out;
  }

  /** Returns what is left at the end of the stream. */
  end(): string[] {
    const rest = this.#rest;
    this.#rest = "";
    return rest.trim() === "" ? [] : [rest];
  }
}
