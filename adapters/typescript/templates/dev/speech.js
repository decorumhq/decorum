/*
 * Text to speech and speech recognition with the browser's own APIs. The engine needs to know exactly what the user has heard,
 * because a yes only counts if they've heard the question.
 */

/** Speaks the agent's replies, one turn after the other, and reports how much of them was heard. */
export class Mouth {
  #report;
  #onMute;
  /** The turns that haven't been fully played yet: `{ turn, parts, heard, told, closed }`. */
  #queue = [];
  #playing;
  /** Set if the browser can't speak. The replies are then only shown as text. */
  #mute = false;

  constructor(report, onMute) {
    this.#report = report;
    this.#onMute = onMute;
  }

  get quiet() {
    return this.#queue.length === 0;
  }

  say(turn, text) {
    if (this.#mute) return;
    let entry = this.#queue.find((e) => e.turn === turn);
    if (entry === undefined) this.#queue.push((entry = { turn, parts: [], heard: "", told: false, closed: false }));
    entry.parts.push(text);
    entry.told = false;
    this.#play();
  }

  close(turn) {
    const entry = this.#queue.find((e) => e.turn === turn);
    if (entry === undefined) return this.#report({ kind: "heard", turn });
    entry.closed = true;
    this.#play();
  }

  /** Stops immediately, and reports for each turn how much of it was heard. */
  hush() {
    const part = this.#playing?.heard() ?? "";
    this.#playing = undefined;
    speechSynthesis.cancel();
    this.#queue.splice(0).forEach(({ turn, heard }, i) => this.#report({ kind: "cut", turn, text: heard + (i === 0 ? part : "") }));
  }

  /** Stops immediately, and reports nothing. Used when the conversation starts over. */
  forget() {
    this.#playing = undefined;
    this.#queue = [];
    speechSynthesis.cancel();
  }

  #play() {
    const [next] = this.#queue;
    if (this.#playing !== undefined || next === undefined) return;
    const text = next.parts.shift();
    if (text === undefined) {
      // Everything that we have of this turn has been played. There can be more until it's closed.
      if (!next.told) this.#report({ kind: "heard", turn: next.turn });
      next.told = true;
      if (!next.closed) return;
      this.#queue.shift();
      return this.#play();
    }
    const speech = new SpeechSynthesisUtterance(text);
    let at = 0;
    const playing = (this.#playing = { heard: () => text.slice(0, at) });
    const ended = (then) => () => {
      if (this.#playing !== playing) return;
      this.#playing = undefined;
      then();
    };
    speech.onboundary = ({ charIndex }) => { at = charIndex; };
    speech.onend = ended(() => {
      next.heard += text;
      this.#play();
    });
    speech.onerror = ended(() => {
      this.#mute = true;
      this.#onMute();
      // The user can read the rest, so it counts as heard.
      for (const { turn, closed } of this.#queue.splice(0)) if (closed) this.#report({ kind: "heard", turn });
    });
    speechSynthesis.speak(speech);
  }
}

const Recognition = window.SpeechRecognition ?? window.webkitSpeechRecognition;

export const canListen = Recognition !== undefined && "speechSynthesis" in window;

/** After a pause of this many milliseconds, the user may have finished, so the agent already prepares a reply. */
const pause = 250;

/** Listens until the function that it returns is called. `on` has the callbacks `speaking`, `maybe`, `said` and `denied`. */
export function listen(on) {
  const ears = new Recognition();
  ears.continuous = true;
  ears.interimResults = true;
  let speaking = false;
  let stopped = false;
  let timer;
  /** The index of the first result that hasn't been passed to `said` yet. */
  let from = 0;
  ears.onresult = ({ results }) => {
    const text = [...results].slice(from).map(([best]) => best.transcript.trim()).join(" ");
    clearTimeout(timer);
    if (!speaking) on.speaking();
    speaking = !results[results.length - 1].isFinal;
    if (speaking) timer = setTimeout(() => on.maybe(text), pause);
    else {
      from = results.length;
      on.said(text);
    }
  };
  ears.onend = () => {
    from = 0;
    if (!stopped) ears.start();
  };
  ears.onerror = ({ error }) => {
    if (error !== "not-allowed" && error !== "service-not-allowed") return;
    stopped = true;
    on.denied();
  };
  ears.start();
  return () => {
    stopped = true;
    clearTimeout(timer);
    ears.abort();
  };
}
