import type * as core from "./core/index.ts";
import type { Conversation, Output } from "./conversation.ts";
import { upTo } from "./text.ts";

/** Turns text into sound, for example with a speech provider, a phone line or a loudspeaker. */
export interface Mouth {
  /**
   * Speaks the text, and resolves with the part that was really heard. That's all of it, or less if `signal` stopped it or
   * something else went wrong. The part has to be the beginning of `text` as it's written there, though spaces may differ.
   * If you aren't sure how much was heard, return less, because acts that need a yes rely on it.
   */
  speak(text: string, signal: AbortSignal): Promise<string>;
}

export interface VoiceHooks extends Pick<Output, "handoff" | "leave"> {
  /** The mouth threw an error. The agent can't speak without it, so the conversation has been ended. */
  broken?(error: unknown): void;
}

/** The pace of a phone call, with shorter limits than `chatPace`, because a silence is awkward there. In milliseconds, except
 * for `nudges`. */
export const voicePace: core.Pace = { first: 1500, again: 6000, limit: 15_000, quiet: 9000, nudges: 2, watch: 2000 };

/**
 * An output that speaks. You connect the speech recognition yourself: call `speaking`, `maybe` and `said` on the
 * conversation when the user starts to talk, has probably finished, and has finished.
 */
export class Voice implements Output {
  readonly pace = voicePace;
  readonly handoff?: (reason: string) => void;
  readonly #mouth: Mouth;
  readonly #hooks: VoiceHooks;
  #conversation: Conversation | undefined;
  /** What still has to be spoken, in this order. The first one is being spoken now. */
  #queue: { readonly id: number; readonly text: string }[] = [];
  /** What the user has heard of each utterance that may still get more text. */
  readonly #heard = new Map<number, string>();
  readonly #closed = new Set<number>();
  #playing: AbortController | undefined;
  #leaving = false;

  constructor(mouth: Mouth, hooks: VoiceHooks = {}) {
    this.#mouth = mouth;
    this.#hooks = hooks;
    if (hooks.handoff) this.handoff = (reason) => hooks.handoff?.(reason);
  }

  /** Sets the conversation that the voice reports to, and returns it. */
  attach(conversation: Conversation): Conversation {
    this.#conversation = conversation;
    return conversation;
  }

  say(id: number, text: string): void {
    this.#queue.push({ id, text });
    void this.#play();
  }

  close(id: number): void {
    if (this.#queue.some((part) => part.id === id)) this.#closed.add(id);
    else this.#heard.delete(id);
  }

  hush(): void {
    // What hasn't been spoken yet is dropped and reported right away. The part that's being spoken is reported when the mouth
    // has stopped, and there may be something new in the queue by then.
    const current = this.#playing ? this.#queue[0] : undefined;
    const dropped = new Set(this.#queue.map((part) => part.id));
    this.#queue = current ? [current] : [];
    this.#playing?.abort();
    for (const id of dropped) if (id !== current?.id) this.#stopped(id);
  }

  leave(): void {
    this.#leaving = true;
    void this.#play();
  }

  #stopped(id: number): void {
    const heard = this.#heard.get(id) ?? "";
    this.#forget(id);
    this.#conversation?.cut(id, heard);
  }

  #forget(id: number): void {
    this.#heard.delete(id);
    this.#closed.delete(id);
  }

  async #play(): Promise<void> {
    if (this.#playing) return;
    const part = this.#queue[0];
    if (part === undefined) {
      if (this.#leaving) this.#hooks.leave?.();
      this.#leaving = false;
      return;
    }
    const { id, text } = part;
    const playing = new AbortController();
    this.#playing = playing;
    let heard = "";
    try {
      heard = upTo(text, await this.#mouth.speak(text, playing.signal));
    } catch (error) {
      // If it was told to stop, the error may only be its way of stopping. We then assume that nothing of this part was heard.
      if (!playing.signal.aborted) return this.#broke(error);
    }
    this.#playing = undefined;
    this.#queue.shift();
    this.#heard.set(id, (this.#heard.get(id) ?? "") + heard);
    if (playing.signal.aborted || heard !== text) {
      this.#queue = this.#queue.filter((next) => next.id !== id);
      this.#stopped(id);
    }
    else if (!this.#queue.some((next) => next.id === id)) {
      if (this.#closed.has(id)) this.#forget(id);
      this.#conversation?.heard(id);
    }
    return this.#play();
  }

  #broke(error: unknown): void {
    this.#queue = [];
    void this.#conversation?.end();
    if (this.#hooks.broken) this.#hooks.broken(error);
    else console.error("decorum: the voice failed, so the conversation was ended:", error);
  }
}
