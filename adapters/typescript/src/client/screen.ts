import type { ChatEvent } from "../chat/events.ts";
import type { Message, Snapshot } from "../client.ts";

const nothing: readonly string[] = [];

/** What a page shows of a chat: the messages from the server's events, and below them what the user has done since then. */
export class Screen {
  /** The number of the last event. */
  last = 0;
  ending: Snapshot["ending"] = null;
  #language: string | null = null;
  #asking: Snapshot["asking"] = null;
  #choices = nothing;
  #working = false;
  #told: readonly Message[] = [];
  /** What the user has done that no event has confirmed yet. It's shown last, because the agent hasn't processed it yet. */
  #own: readonly Message[] = [];

  /** Applies an event. If the same event arrives again, it's ignored. */
  take(event: ChatEvent): void {
    if (event.n <= this.last) return;
    this.last = event.n;
    switch (event.type) {
      case "say": {
        const current = this.#told.findLast((m) => m.from === "agent");
        // New words always go at the end. If a filler has come in between, the rest of an utterance becomes a new message.
        if (current?.id !== event.id) this.#add({ key: String(event.n), from: "agent", id: event.id, text: event.text.trimStart(), state: "writing" });
        else this.#change(current, { text: current.text + event.text });
        return;
      }
      case "close":
        for (const m of this.#told) if (m.id === event.id) this.#change(m, { text: m.text.trimEnd(), state: "sent" });
        return;
      case "you":
        return this.#confirm({ key: event.key ?? String(event.n), from: "you", text: event.text, state: "sent" });
      case "press":
        this.#asking = null;
        return this.#confirm({ key: keyOfPress(event.id), from: "you", text: "", yes: event.yes, state: "sent" });
      case "ask":
        this.#asking = event.id === 0 ? null : { id: event.id, button: event.button };
        return;
      case "choices":
        this.#choices = event.choices;
        return;
      case "busy":
        this.#working = event.busy;
        return;
      case "language":
        this.#language = event.language;
        return;
      case "person":
        this.ending = "person";
        return;
      case "end":
        this.ending = event.reason;
    }
  }

  /** Shows what the user has just done. */
  write(message: Message): void {
    this.#own = [...this.#own, message];
  }

  /** Marks a message as sent: the server has it, and the event for it is on its way. */
  sent(key: string): void {
    this.#own = this.#own.map((m) => (m.key === key ? { ...m, state: "sent" } : m));
  }

  /** Marks a message as refused by the server. If it was a button press, it's removed instead, because the question isn't open
   * anymore. */
  refuse(key: string, problem: string): void {
    const message = this.#own.find((m) => m.key === key);
    if (message !== undefined && message.yes === undefined) this.#confirm({ ...message, state: "refused", problem });
    else this.#own = this.#own.filter((m) => m !== message);
  }

  /** Whether an event should be on its way, because the server has accepted something from the user, or has refused a message
   * because the conversation is over. */
  get expecting(): boolean {
    return this.#own.some((m) => m.state === "sent") || (this.ending === null && this.#told.some((m) => m.problem === "ended"));
  }

  /** The last utterance that's complete. */
  get complete(): number | undefined {
    return this.#told.findLast((m) => m.from === "agent" && m.state === "sent")?.id;
  }

  /** The newest utterance that is at least partly on the page. A filler is newer than the reply that it interrupts, so this isn't
   * always the last message. */
  get seen(): number | undefined {
    const ids = this.#told.flatMap(({ id }) => id ?? []);
    return ids.length === 0 ? undefined : Math.max(...ids);
  }

  get view(): Omit<Snapshot, "status" | "problem"> {
    const writing = this.#told.some((m) => m.state === "writing");
    return {
      messages: [...this.#told, ...this.#own],
      asking: this.#own.some((m) => m.yes !== undefined) ? null : this.#asking,
      choices: this.#own.length > 0 ? nothing : this.#choices,
      busy: this.#working && !writing,
      language: this.#language,
      ending: this.ending,
    };
  }

  #add(message: Message): void {
    this.#told = [...this.#told, message];
  }

  #change(message: Message, to: Partial<Message>): void {
    this.#told = this.#told.map((m) => (m === message ? { ...m, ...to } : m));
  }

  /** Moves something that the user has done to its place in the conversation. */
  #confirm(message: Message): void {
    this.#own = this.#own.filter((m) => m.key !== message.key);
    this.#add(message);
  }
}

/** The key of the message for a button press. A question can only be answered with a button once, so its id is enough. */
export const keyOfPress = (id: number): string => `press-${id}`;
