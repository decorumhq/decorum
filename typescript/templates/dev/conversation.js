import { el, seconds } from "./dom.js";

/*
 * Shows what was said, from top to bottom. A run is one conversation. When a file has changed, the next run begins below it, and
 * can show how its replies differ.
 */

/** One conversation on the page. */
export class Run {
  /** What the user has done, with the replies to each step: `{ move, replies }`. The first step only has the opening and no move. */
  steps = [{ replies: new Map() }];
  /** The last turn that is on the page. */
  shown;
  #element = el("section", { class: "run" });
  #turns = new Map();
  #scroll;
  /** The earlier run whose steps are being repeated. */
  #before;

  /** `changed` is the file whose change ended the previous conversation. */
  constructor(parent, scroll, changed) {
    this.changed = changed;
    this.#scroll = scroll;
    parent.append(this.#element);
    scroll.scrollTop = scroll.scrollHeight;
  }

  /** Whether the user has done anything yet. */
  get used() {
    return this.steps.length > 1;
  }

  /** Shows a message that isn't part of the conversation. */
  note(...children) {
    return this.#add(el("div", { class: "note" }, ...children));
  }

  /** Adds a step: the user says something or presses a button, or the app sets a value. */
  move(move) {
    this.steps.push({ move, replies: new Map() });
    this.unask();
    if (move.kind === "tell") this.note(el("span", {}, "Your app sets "), el("b", {}, move.name));
    else this.#add(el("div", { class: `turn person${move.kind === "press" ? " pressed" : ""}` }, move.kind === "press" ? (move.yes ? "Yes" : "No") : move.text));
  }

  say(turn, text, own) {
    let element = this.#turns.get(turn);
    if (element === undefined) {
      element = this.#add(el("div", { class: `turn agent ${own ? "model" : "engine"}` }, el("p")));
      this.#turns.set(turn, element);
    }
    const words = element.firstChild;
    this.#follow(() => words.append(words.textContent === "" ? text.trimStart() : text));
    this.steps.at(-1).replies.set(turn, words.textContent.trim());
    this.shown = turn;
  }

  waited(turn, ms) {
    this.#turns.get(turn)?.append(el("span", { class: "waited", title: "Time until the first words of the answer" }, seconds(ms)));
  }

  /** Marks a turn that the user has interrupted. They've only heard the part in `heard`. */
  cut(turn, heard) {
    const element = this.#turns.get(turn);
    if (element === undefined) return;
    const words = element.firstChild;
    const text = words.textContent;
    const reached = heard.trimStart().length;
    words.replaceChildren(text.slice(0, reached), el("span", { class: "unheard" }, text.slice(reached)));
    this.#follow(() => element.append(el("small", {}, reached === 0 ? "You didn't hear this" : "You interrupted this")));
  }

  /** Puts two buttons under a question that only a button can answer. */
  ask(turn, press) {
    if (this.#element.querySelector(".answers")?.dataset.turn === String(turn)) return;
    this.unask();
    const answer = (yes) => el("button", { type: "button", class: yes ? "main" : "", on: { click: () => press(yes, turn) } }, yes ? "Yes" : "No");
    const answers = el("div", { class: "answers", role: "group", ariaLabel: "Your answer" }, answer(true), answer(false), el("span", { class: "quiet" }, "You can only answer this with a button."));
    answers.dataset.turn = turn;
    this.#add(answers);
  }

  unask() {
    this.#element.querySelector(".answers")?.remove();
  }

  /** From now on, `settled` compares the replies with those of an earlier run. */
  compareWith(run) {
    this.#before = run;
  }

  /** Call this when the replies to the last step are complete. It shows what the agent said in the earlier run, or that it was
   * the same. */
  settled() {
    const i = this.steps.length - 1;
    const text = (step) => [...(step?.replies.values() ?? [])].join(" ");
    const [was, is] = [text(this.#before?.steps[i]), text(this.steps[i])];
    if (this.#before === undefined || i === 0) return;
    if (was === is) this.#add(el("p", { class: "before" }, "Same as before."));
    else this.#add(el("p", { class: "before" }, el("b", {}, "Before: "), was === "" ? "It didn't say anything." : was));
  }

  /** Call this when another conversation replaces this one. If the user hasn't done anything in it, it's removed from the page. */
  retire() {
    this.unask();
    this.#element.classList.add("past");
    if (!this.used) this.#element.remove();
  }

  #add(element) {
    this.#follow(() => this.#element.append(element));
    return element;
  }

  /** Keeps the end in view, unless the user has scrolled up. */
  #follow(change) {
    const { scrollHeight, scrollTop, clientHeight } = this.#scroll;
    const atEnd = scrollHeight - scrollTop - clientHeight < 80;
    change();
    if (atEnd) this.#scroll.scrollTop = this.#scroll.scrollHeight;
  }
}
