import { $, el, seconds } from "./dom.js";

/* The panel next to the conversation. It shows what the engine knows, what it does next, and why. */

const list = (id) => $(`#${id} [data-list]`);

/** A fact in a list: its name, its value, and optional details below. */
const row = (mark, name, value, ...more) => el("div", { class: `fact ${mark}` }, el("dt", {}, name), el("dd", {}, value, ...more.map((text) => text && el("small", {}, text))));

const nothing = (text) => el("p", { class: "quiet" }, text);

/** The values in the last view. New ones are highlighted for a moment. */
let seen;

/** Clears everything about the last conversation. */
export function clearEngine() {
  seen = undefined;
  times.length = 0;
  list("next").replaceChildren(nothing("Nothing yet. Ask the agent for something."));
  for (const id of ["known", "unknown", "done", "problems", "cost"]) list(id).replaceChildren();
  for (const id of ["known", "unknown", "done", "problems", "cost"]) $(`#${id}`).hidden = true;
}

export function showEngine(view) {
  list("next").replaceChildren(...question(view), ...running(view), ...goals(view));
  if (list("next").childElementCount === 0) list("next").append(nothing(view.facts.some((f) => f.state === "known") ? "Nothing. The agent is waiting for you." : "Nothing yet. Ask the agent for something."));

  const known = view.facts.filter((f) => ["known", "left out"].includes(f.state) && !(f.how === "watch" && f.text !== "yes"));
  const texts = known.filter((f) => f.how === "know").map((f) => f.name);
  // Acts have their own list. The date goes last, because it's the least interesting.
  const facts = known.filter((f) => !["know", "act", "confirm"].includes(f.how)).toSorted((a, b) => (a.name === "today") - (b.name === "today"));
  fill("known", [
    ...facts.map((fact) => {
      const element = row("full", fact.name, fact.secret ? el("i", {}, "secret") : fact.state === "left out" ? "left out" : fact.text || "yes",
        fact.quote === undefined ? fact.state === "known" && fact.from : `${fact.from}: “${fact.quote}”`);
      if (seen?.get(fact.name) !== fact.text && seen !== undefined) element.classList.add("fresh");
      return element;
    }),
    ...(texts.length > 0 ? [row("full", "texts", texts.join(", "), "The model can read them")] : []),
  ]);
  seen = new Map(facts.map((f) => [f.name, f.text]));
  fill("unknown", view.facts.filter((f) => !known.includes(f) && f.how !== "confirm").map((fact) => row(fact.state === "failed" ? "wrong" : "empty", fact.name, standing(fact))));
  fill("done", view.done.map(({ name, values }) => row("full", name, values.map(([key, text]) => `${key}: ${text}`).join(", ") || "done")));
  fill("problems", view.problems.map((text) => el("li", {}, text)));
  showCost(view.tokens);
}

function fill(id, rows) {
  list(id).replaceChildren(...rows);
  $(`#${id}`).hidden = rows.length === 0;
}

const question = ({ question }) => question === undefined ? [] : [el("div", { class: "open" },
  el("b", {}, question.button ? "Waiting for a yes, by button only" : "Waiting for a yes"), el("p", {}, `“${question.text.trim()}”`))];

const running = ({ running }) => running.map(({ name, about, act, aside }) => el("div", { class: "running" },
  el("b", {}, aside ? "Your code is running for a what-if question" : act ? "Your code is running" : "Your code is looking it up"), el("p", {}, `${name}: ${about}`)));

const goals = ({ goals }) => goals.map(({ about, why, next }) => el("div", { class: "goal" },
  el("h3", {}, about, el("small", {}, why === "wanted" ? "the user asked for it" : "always")),
  el("ol", {}, ...next.map((step) => el("li", {}, step.text)))));

/** Describes why a fact isn't known. */
function standing({ how, state, about, missing, reason, text }) {
  switch (state) {
    case "locked": return missing === undefined ? about : `${how === "know" ? "Hidden from the model until" : "Needs"} ${missing}${how === "know" ? " is known" : ""}`;
    case "failed": return `Failed: ${reason}`;
    case "outdated": return `Out of date${text === undefined ? "" : `, was ${text}`}`;
    case "busy": return "In progress";
    case "known": return "Not detected";
    default: return about;
  }
}

/** How long the user waited for each reply, in milliseconds. */
const times = [];
let tokens;

export function waited(ms) {
  times.push(ms);
  showCost(tokens);
}

function showCost(used) {
  tokens = used;
  const middle = times.toSorted((a, b) => a - b)[Math.floor(times.length / 2)];
  const count = (n) => n.toLocaleString("en");
  fill("cost", [
    ...(times.length > 0 ? [row("plain", "First words", `${seconds(times.at(-1))} for the last reply${times.length > 2 ? `, median ${seconds(middle)}` : ""}`)] : []),
    ...(used === undefined ? [] : [
      row("plain", "Input", `${count(used.input)} tokens in ${count(used.calls)} calls`, used.cached > 0 && `${count(used.cached)} of them from the cache`),
      row("plain", "Output", `${count(used.output)} tokens`),
    ]),
  ]);
}

/** Shows the fields for the values that your app would provide. `tell` is called with the name and the text that was entered. */
export function showApplication(given, tell) {
  $("#application").hidden = given.length === 0;
  list("application").replaceChildren(...given.map((fact) => {
    const input = field(fact);
    return el("form", { class: "given", on: { submit: (event) => {
      event.preventDefault();
      tell(fact.name, input.value);
      if (fact.secret) input.value = "";
    } } }, el("label", {}, el("b", {}, fact.name), ` ${fact.about}`, input), el("button", {}, "Set"));
  }));
}

/** Creates the field for one of these values. For a secret, it only shows whether the file has a value. */
export const field = ({ name, secret, start }) => el("input", {
  name, type: secret ? "password" : "text", autocomplete: "off", value: typeof start === "string" ? start : "",
  placeholder: start === true ? "set in the file" : "not set",
});
