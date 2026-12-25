import { Connection } from "./connection.js";
import { Run } from "./conversation.js";
import { $, el } from "./dom.js";
import { showDraft } from "./draft.js";
import { clearEngine, showApplication, showEngine, waited } from "./engine.js";
import { askSetting } from "./setting.js";
import { canListen, listen, Mouth } from "./speech.js";

/* Connects the parts of the page: the conversation on the left, the engine on the right, and everything that the user does. */

/** The current conversation, and the last one before it in which the user did something. */
let run;
let earlier;
let about;
/** The values that the user entered before the conversation. They're used again when a file changes. */
let setting;
let view;
let over = true;
/** Whether the connection is lost, and the page already says so. */
let lost = false;
/** Called when the agent has replied to everything that was reported. */
let settle;

/** The last turn that the user had seen when they began to type. A "yes" doesn't count as an answer to anything after that. */
let seen;
let stopListening;

const mouth = new Mouth((report) => {
  connection.report(report);
  if (report.kind === "cut") run.cut(report.turn, report.text);
}, () => run.note("This browser can't read the replies out loud right now, but you can still read them here."));

const connection = new Connection({
  run({ changed }) {
    lost = false;
    settle = undefined;
    mouth.forget();
    if (run?.used) earlier = run;
    run?.retire();
    run = new Run($("#runs"), $("#scroll"), changed);
    view = undefined;
    enable(false);
    clearEngine();
  },
  ready(news) {
    about = news.about;
    $("#model").textContent = about.model;
    $("#name").textContent = document.title = about.name;
    if (setting === undefined && (about.given.length > 0 || about.languages.length > 1)) askSetting(run, about, begin);
    else begin(setting ?? { given: {} });
  },
  failed({ message, points }) {
    enable(false);
    run.note(el("div", { class: "failed", role: "alert" },
      el("h2", {}, view === undefined ? "The agent can't start" : "The agent has stopped"), el("p", {}, message), points.length > 0 && el("ul", {}, ...points.map((point) => el("li", {}, point))),
      el("p", { class: "quiet" }, "Fix it and save the file. This page will pick up the change by itself.")));
  },
  say({ turn, text, own }) {
    run.say(turn, text, own);
    if (stopListening) mouth.say(turn, text);
  },
  close({ turn }) {
    if (stopListening) mouth.close(turn);
    else connection.report({ kind: "heard", turn });
  },
  hush: () => mouth.hush(),
  waited({ turn, ms }) {
    run.waited(turn, ms);
    waited(ms);
  },
  over({ text }) {
    enable(false);
    run.unask();
    run.note(text);
  },
  view(news) {
    const begins = view === undefined;
    view = news.view;
    // The opening is on the page by now, so the user can't write anything before it.
    if (begins) {
      enable(true);
      $("#text").focus();
    }
    showEngine(view);
    if (view.question?.button && !over) run.ask(view.question.turn, press);
    else run.unask();
    if (view.taken === connection.sent && !view.busy && mouth.quiet) settle?.();
  },
  written: ({ what, text }) => showDraft(what, text),
  note: ({ text }) => run.note(text),
  lost() {
    enable(false);
    if (lost || run === undefined) return;
    lost = true;
    run.note("Lost the connection. If you stopped decorum-ai dev, start it again and this page will reconnect.");
  },
});

function begin(chosen) {
  setting = chosen;
  if (run.changed !== undefined) sayWhatChanged();
  showApplication(about.given, (name, value) => move({ kind: "tell", name, value }));
  connection.report({ kind: "begin", aloud: stopListening !== undefined, ...setting });
}

function sayWhatChanged() {
  const moves = earlier?.steps.slice(1).map((step) => step.move) ?? [];
  const again = moves.length > 0 && el("button", { type: "button", on: { click: () => {
    again.remove();
    void repeat(run, earlier, moves);
  } } }, `Repeat the same steps (${moves.length})`);
  run.note(el("div", { class: "changed" }, el("p", {}, el("b", {}, run.changed), " has changed, so the conversation started over."), again));
}

/** Repeats the user's steps from an earlier run. It waits for the reply to each one, and shows what the reply was before. */
async function repeat(current, before, moves) {
  current.compareWith(before);
  $("#text").disabled = true;
  for (const next of moves) {
    await settled();
    if (run !== current || over) return;
    // A button always answers the question that's open now.
    if (next.kind === "press") {
      if (view.question === undefined) {
        current.note("Last time there was a question to answer here. This time there isn't.");
        break;
      }
      press(next.yes, view.question.turn);
    } else move(next);
    await settled();
    if (run === current) current.settled();
  }
  $("#text").disabled = over;
  $("#text").focus();
}

/** Resolves when the agent has replied to everything and is waiting for the user. */
const settled = () => new Promise((resolve) => {
  settle = () => {
    settle = undefined;
    resolve();
  };
  if (view?.taken === connection.sent && !view.busy && mouth.quiet) settle();
});

/** Shows and reports a step: the user says something, or the app sets a value. For buttons, see `press`. */
function move(next) {
  run.move(next);
  if (next.kind === "said" && stopListening) connection.report({ kind: "speaking" });
  connection.report(next.kind === "said" && !stopListening ? { ...next, seen: seen ?? run.shown } : next);
  seen = undefined;
}

function press(yes, turn) {
  run.move({ kind: "press", yes });
  connection.report({ kind: "press", yes, turn });
  // The button that had the focus has been removed.
  $("#text").focus();
}

function enable(on) {
  over = !on;
  $("#text").disabled = $("#send").disabled = $("#leave").disabled = !on;
  for (const button of document.querySelectorAll("[data-draft]")) button.disabled = run === undefined || view === undefined && !on;
}

function restart() {
  setting = undefined;
  earlier = undefined;
  $("#runs").replaceChildren();
  run = undefined;
  connection.open($("#agents").value);
}

/* The text field. */

const text = $("#text");
const fit = () => {
  text.style.height = "auto";
  text.style.height = `${text.scrollHeight + 2}px`;
};
text.addEventListener("input", () => {
  seen = text.value === "" ? undefined : seen ?? run.shown;
  fit();
});
text.addEventListener("keydown", (event) => {
  if (event.key !== "Enter" || event.shiftKey || event.isComposing) return;
  event.preventDefault();
  $("#form").requestSubmit();
});
$("#form").addEventListener("submit", (event) => {
  event.preventDefault();
  const words = text.value.trim();
  if (words === "" || over) return;
  text.value = "";
  fit();
  move({ kind: "said", text: words });
});

/* A spoken conversation uses the timing of a phone call, so switching to it or back starts a new conversation. */

const aloud = $("#aloud");
aloud.hidden = !canListen;
aloud.addEventListener("click", () => {
  speakAloud(stopListening === undefined);
  restart();
});

function speakAloud(on) {
  stopListening?.();
  stopListening = on ? listen({
    speaking: () => connection.report({ kind: "speaking" }),
    maybe(words) {
      heard(words);
      connection.report({ kind: "maybe", text: words });
    },
    said(words) {
      heard();
      run.move({ kind: "said", text: words });
      connection.report({ kind: "said", text: words });
    },
    denied() {
      speakAloud(false);
      mouth.hush();
      run?.note("This page isn't allowed to use the microphone. You can type instead.");
    },
  }) : undefined;
  aloud.classList.toggle("main", on);
  $("span", aloud).textContent = on ? "Stop speaking" : "Speak";
  heard();
}

/** Shows what has been recognized so far while the user is still talking. */
function heard(words = "Listening …") {
  $("#heard").hidden = stopListening === undefined;
  $("#heard").textContent = words;
}

for (const button of document.querySelectorAll("[data-draft]")) button.addEventListener("click", () => connection.report({ kind: "write", what: button.dataset.draft }));

/* On a small screen, only one of the two sides is shown at a time. */

for (const button of document.querySelectorAll(".tabs button")) {
  button.addEventListener("click", () => {
    document.body.dataset.tab = button.dataset.tab;
    for (const other of document.querySelectorAll(".tabs button")) other.setAttribute("aria-pressed", String(other === button));
  });
}

const names = await (await fetch("/agents")).json();
const agents = $("#agents");
agents.append(...names.map((name) => new Option(name, name)));
agents.hidden = names.length === 1;
$("#name").hidden = names.length > 1;
agents.addEventListener("change", restart);
$("#again").addEventListener("click", restart);
$("#leave").addEventListener("click", () => connection.report({ kind: "end" }));
restart();
