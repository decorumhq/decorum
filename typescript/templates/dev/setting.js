import { $, el } from "./dom.js";
import { field } from "./engine.js";

/** Before a conversation begins, asks for the values that your app would provide, and for the language. */
export function askSetting(run, { given, languages }, begin) {
  const fields = given.map((fact) => [fact, field(fact)]);
  const language = languages.length > 1 && el("select", { name: "language" }, ...languages.map(({ tag, name }) => new Option(name, tag)));
  const submit = (event) => {
    event.preventDefault();
    card.remove();
    // Fields that weren't changed are left out, so that the value from the file is used. It may not be text.
    const changed = fields.filter(([{ start }, input]) => input.value !== (typeof start === "string" ? start : ""));
    begin({ given: Object.fromEntries(changed.map(([{ name }, input]) => [name, input.value])), ...(language && { language: language.value }) });
  };
  const card = run.note(el("form", { class: "setting", on: { submit } },
    el("h2", {}, "Before you start"),
    fields.length > 0 && el("p", {}, "Your app would normally provide these values. They're read as JSON if possible, like true or 4, and as text otherwise."),
    ...fields.map(([{ name, about }, input]) => el("label", {}, el("b", {}, name), ` ${about}`, input)),
    language && el("label", {}, el("b", {}, "language"), " to start in", language),
    el("button", { class: "main" }, "Start")));
  $("input, select", card)?.focus();
}
