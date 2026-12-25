import { connect, type Message, type Snapshot } from "../../src/client.ts";

/* Displays what the client knows, and tells it what the user does. The page itself doesn't remember anything. */

const chat = connect({ url: "/chat", remember: "tab" });

const find = <T extends HTMLElement>(selector: string): T => document.querySelector<T>(selector)!;
const [messages, status, answers, form] = [find("#messages"), find("#status"), find("#answers"), find<HTMLFormElement>("form")];
const field = find<HTMLInputElement>("input");

const lines = new Map<string, HTMLElement>();
let drawn: Snapshot | undefined;

function draw(): void {
  const now = chat.snapshot();
  drawMessages(now.messages);
  status.textContent = statusOf(now);
  document.body.classList.toggle("busy", now.busy);
  for (const control of form.elements) (control as HTMLInputElement).disabled = now.status === "ended" || now.status === "failed";
  // Replacing the buttons takes the focus away from them, so this only happens when they've changed.
  if (now.asking !== drawn?.asking || now.choices !== drawn.choices || now.status !== drawn.status) answers.replaceChildren(...buttonsFor(now));
  drawn = now;
}

/** Every message keeps its element, so that a screen reader only reads out what's new. */
function drawMessages(all: readonly Message[]): void {
  const keys = new Set(all.map((m) => m.key));
  for (const [key, line] of lines) {
    if (keys.has(key)) continue;
    line.remove();
    lines.delete(key);
  }
  for (const [i, { key, from, state, text, yes, problem }] of all.entries()) {
    const line = lines.get(key) ?? document.createElement("p");
    lines.set(key, line);
    line.className = `${from} ${state}`;
    const words = yes === undefined ? text : yes ? "Yes" : "No";
    if (line.textContent !== words) line.textContent = words;
    if (problem !== undefined) line.title = `Not sent (${problem})`;
    if (messages.children[i] !== line) messages.insertBefore(line, messages.children[i] ?? null);
  }
}

function statusOf({ status, ending, busy }: Snapshot): string {
  if (status === "offline") return "You're offline. Your messages will be sent when you're back online.";
  if (status === "failed") return "This chat can't be continued.";
  if (ending === "person") return "Someone from the workshop will take over.";
  if (status === "ended") return "This chat has ended.";
  return busy ? "Robin is typing" : "";
}

function buttonsFor({ asking, choices, status }: Snapshot): HTMLElement[] {
  if (status === "ended" || status === "failed") return [button("Start a new chat", () => location.reload())];
  if (asking !== null) return [button("Yes", () => chat.press(true), "main"), button("No", () => chat.press(false))];
  return choices.map((choice) => button(choice, () => chat.send(choice)));
}

function button(text: string, act: () => void, kind = ""): HTMLButtonElement {
  const made = document.createElement("button");
  made.textContent = text;
  made.className = kind;
  made.onclick = () => {
    act();
    if (matchMedia("(hover: hover)").matches) field.focus(); // On a phone, this would open the keyboard.
  };
  return made;
}

/** What was on the screen when the user started to type. */
let seen: number | undefined;
field.oninput = () => {
  seen = field.value === "" ? undefined : seen ?? chat.seen;
};
form.onsubmit = (event) => {
  event.preventDefault();
  chat.send(field.value, seen);
  form.reset();
  seen = undefined;
};

chat.subscribe(draw);
draw();
