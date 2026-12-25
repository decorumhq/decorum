import { type Clock, type Conversation, type Output, systemClock } from "../conversation.ts";
import { voicePace } from "../voice.ts";
import type { Frame, Message } from "./frames.ts";
import { Playback, type Report } from "./playback.ts";

export interface RelayOptions {
  readonly clock?: Clock;
  /** Called with errors that Twilio reports. The call continues. By default, they're logged to the console. */
  readonly onError?: (error: unknown, where: string) => void;
}

/** What the caller is saying or typing. */
interface Turn {
  /** The last utterance that this can be an answer to. */
  seen: number;
  /** The question that was being asked when the caller began, if there was one. */
  readonly asking: number | null;
  text: string;
  keys: string;
}

/** How long we wait for more, in milliseconds. `words` applies once Twilio has recognized something, and `sound` if a sound has
 * interrupted the agent and there are no words yet. */
const patience = { words: 5000, sound: 2500 };
/** How long we wait for another key, in milliseconds. If a single 1 or 2 may be the answer to a question, the wait is shorter,
 * because the caller expects a response. */
const betweenKeys = { number: 2500, answer: 1000 };
/** How long we wait for Twilio to report a text as played, in milliseconds. It's more than twice what a slow voice needs. */
const longest = (text: string): number => 5000 + 150 * text.length;

/**
 * Connects a conversation to one WebSocket of Twilio's ConversationRelay, for both speaking and listening. Twilio does the
 * speech recognition and the text to speech, and decides when the caller has interrupted the agent. Pass every message that
 * comes in to `receive`.
 */
export class Relay implements Output {
  readonly pace = voicePace;
  readonly #send: (message: string) => void;
  readonly #clock: Clock;
  readonly #onError: (error: unknown, where: string) => void;
  readonly #playback = new Playback();
  #conversation: Conversation | undefined;
  /** The utterance that Twilio still expects more text for. */
  #unfinished: number | undefined;
  /** Set while the caller is talking or pressing keys. */
  #turn: Turn | undefined;
  #cancelWait: (() => void) | undefined;
  #cancelDeadline: (() => void) | undefined;
  /** The `handoffData` to end the relay with once everything has been played. */
  #ending: string | undefined;
  #closed = false;

  /** `send` has to send a text message over the WebSocket. */
  constructor(send: (message: string) => void, { clock = systemClock, onError }: RelayOptions = {}) {
    this.#send = send;
    this.#clock = clock;
    this.#onError = onError ?? ((error, where) => console.error(`decorum: error while ${where}:`, error));
  }

  /** Tells the relay which conversation to report to. */
  attach(conversation: Conversation): Conversation {
    this.#conversation = conversation;
    return conversation;
  }

  /** Whether the relay is still connected, so that the caller can hear the agent. */
  get open(): boolean {
    return !this.#closed;
  }

  /** Handles a message from Twilio. Parse it with `frameOf` first. */
  receive(frame: Frame): void {
    if (this.#closed) return;
    switch (frame.type) {
      case "prompt":
        return frame.last ? this.#said(frame.voicePrompt) : this.#talking(frame.voicePrompt);
      case "interrupt":
        return this.#interrupted(frame.utteranceUntilInterrupt);
      case "dtmf":
        return this.#pressed(frame.digit);
      case "info":
        if (frame.name === "tokensPlayed" && typeof frame.value === "string") this.#report(this.#playback.played(frame.value));
        return;
      case "error":
        return this.#onError(new Error(`Twilio reports: ${frame.description}`), "talking to Twilio");
    }
  }

  say(id: number, text: string): void {
    if (this.#closed) return this.#conversation?.cut(id, "");
    if (this.#unfinished !== id) this.#finish();
    this.#unfinished = id;
    this.#text(text, false);
    this.#playback.sent(id, text);
    this.#expect();
  }

  close(id: number): void {
    if (this.#unfinished === id) this.#finish();
  }

  /** Does nothing. When Twilio tells us that the caller is talking, it has already stopped by itself, and there's no message
   * that would stop it. */
  hush(): void {}

  leave(): void {
    this.end({ reason: "done" });
  }

  handoff(): void {
    this.end({ reason: "person" });
  }

  /** Switches the voice and the speech recognition to another language. It has to be one of those passed to `connect`. */
  language(code: string): void {
    this.#put({ type: "language", ttsLanguage: code, transcriptionLanguage: code });
  }

  /** Ends the relay once everything has been played. Twilio then sends `data` to the `action` URL, and the call continues with
   * the instructions it gets there. */
  end(data: Readonly<Record<string, unknown>>): void {
    this.#ending ??= JSON.stringify(data);
    this.#leave();
  }

  /** Call this when the WebSocket has closed. Anything that was still on its way to the caller counts as not heard. */
  closed(): void {
    if (this.#closed) return;
    this.#closed = true;
    this.#cancelWait?.();
    this.#cancelDeadline?.();
    // The caller can't hear us, so the engine should wait. It does that while the caller is talking, so that's what we report.
    this.#speaking();
    this.#report(this.#playback.stopped());
  }

  /** Call this when the caller has hung up. What they were just saying counts as finished, and the conversation ends. */
  hungUp(): void {
    this.closed();
    if (this.#turn !== undefined && this.#turn.text + this.#turn.keys !== "") this.#complete();
    void this.#conversation?.end();
  }

  /* Speaking. */

  /** Ends the current utterance, so that Twilio doesn't wait for more of it. */
  #finish(): void {
    if (this.#unfinished === undefined) return;
    this.#text("", true);
    this.#unfinished = undefined;
  }

  #text(token: string, last: boolean): void {
    this.#put({ type: "text", token, last, ...(this.#mustBeHeard(this.#unfinished) && { interruptible: false }) });
  }

  /** Whether this is the line of a `say` fact. The caller can't interrupt those, because they have to be heard in full. The
   * question of an act can be interrupted, because the caller may want to correct something. */
  #mustBeHeard(id: number | undefined): boolean {
    const { state, spec } = this.#conversation ?? {};
    const line = state?.talk.find((t) => t.id === id)?.line;
    return spec?.facts.find((f) => f.name === line)?.how.kind === "say";
  }

  #put(message: Message): void {
    if (!this.#closed) this.#send(JSON.stringify(message));
  }

  #report(reports: readonly Report[]): void {
    for (const { id, whole, heard } of reports) {
      if (whole) this.#conversation?.heard(id);
      else this.#conversation?.cut(id, heard);
    }
    this.#expect();
    this.#leave();
  }

  /** Sets a deadline for Twilio's next report. If the text that's playing isn't reported by then, it counts as not heard. */
  #expect(): void {
    this.#cancelDeadline?.();
    const { current } = this.#playback;
    if (current === undefined || this.#closed) return;
    const due = this.#clock.now() + longest(current.text.slice(current.heard.length));
    this.#cancelDeadline = this.#clock.at(due, () => this.#report(this.#playback.overdue()));
  }

  #leave(): void {
    if (this.#ending === undefined || this.#closed || this.#playback.current !== undefined) return;
    this.#put({ type: "end", handoffData: this.#ending });
    this.closed();
  }

  /* Listening. */

  /** The last utterance that the caller has heard at least part of, and that isn't being played anymore. */
  get #reached(): number {
    return this.#conversation?.state.talk.findLast((t) => t.who === "agent" && t.hearing !== "saying")?.id ?? 0;
  }

  /** The last utterance that the caller may be answering. One that's still being played counts once its essential part has been
   * played. For a question, that's everything up to the last value. */
  get #answerable(): number {
    const { current } = this.#playback;
    const turn = this.#conversation?.state.talk.find((t) => t.id === current?.id);
    return current && turn?.core && current.heard.includes(turn.core) ? current.id : this.#reached;
  }

  #begin(): Turn {
    return (this.#turn ??= { seen: this.#answerable, asking: this.#conversation?.asking ?? null, text: "", keys: "" });
  }

  #speaking(): void {
    if (this.#conversation?.state.person === false) this.#conversation.speaking();
  }

  #talking(text: string): void {
    this.#begin().text = text;
    // While the agent is talking, Twilio decides whether this is an interruption or only an "uh-huh".
    if (this.#playback.current === undefined) this.#speaking();
    this.#wait(patience.words);
  }

  #interrupted(until: string): void {
    const turn = this.#begin();
    this.#speaking();
    this.#report(this.#playback.interrupted(until));
    // This may be an answer to what the caller interrupted. The engine decides if they had heard enough of it.
    turn.seen = this.#reached;
    if (turn.keys === "") this.#wait(turn.text === "" ? patience.sound : patience.words);
  }

  #pressed(key: string): void {
    const turn = this.#begin();
    this.#speaking();
    if (key === "#") return this.#complete();
    turn.keys += key;
    this.#wait(isAnswer(turn) ? betweenKeys.answer : betweenKeys.number);
  }

  #said(text: string): void {
    this.#begin().text = text;
    this.#complete();
  }

  #wait(ms: number): void {
    this.#cancelWait?.();
    this.#cancelWait = this.#clock.at(this.#clock.now() + ms, () => this.#complete());
  }

  /** The caller has finished, or we've waited long enough. */
  #complete(): void {
    const turn = this.#begin();
    const { seen, asking, text, keys } = turn;
    this.#cancelWait?.();
    this.#turn = undefined;
    if (!isAnswer(turn)) this.#conversation?.said(`${text} ${keys}`.trim(), seen);
    else if (asking === this.#conversation?.asking && asking! <= seen) this.#conversation?.press(keys === "1", asking);
    // The caller pressed the key before they could know the question. The engine treats this as noise and asks again.
    else this.#conversation?.said("");
  }
}

/** Whether the caller has answered a question with a key. That has to be a single 1 or 2, and not a longer number. It also
 * doesn't count if they say something as well, because pressing 1 and saying "no, wait" isn't a yes. */
const isAnswer = ({ asking, text, keys }: Turn): boolean => asking !== null && text === "" && /^[12]$/.test(keys);
