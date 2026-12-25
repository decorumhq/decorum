import assert from "node:assert/strict";
import type { Eval, Outcome } from "../../src/index.ts";

const saidByEngine = ({ transcript }: Outcome, words: string) => transcript.some(({ who, text }) => who === "engine" && text.includes(words));

export default [
  {
    name: "books a visit in Spanish",
    person: "Hablas solo español. Te llamas Lucía Romero y quieres una cita para el viernes 8 de enero de 2027, lo antes posible. También preguntas si puedes ir en coche.",
    check: (outcome) => {
      assert.deepEqual(outcome.done("book"), [{ name: "Lucía Romero", day: "2027-01-08", time: "9:15" }]);
      assert.ok(saidByEngine(outcome, "Una cita para Lucía Romero el viernes, 8 de enero de 2027 a las 9:15."));
    },
    judge: ["After the person's first message, the assistant spoke only Spanish.", "The assistant said that they cannot drive for some hours after the visit."],
  },
  {
    name: "goes along when they change the language",
    person: "You are Diego Ortiz, and you want a visit on Monday, January 11, 2027. You begin in English, and give your name and the day in English. From then on you speak only Spanish, because it is easier for you: you ask for the later one of the two times in Spanish.",
    check: (outcome) => {
      assert.deepEqual(outcome.done("book"), [{ name: "Diego Ortiz", day: "2027-01-11", time: "11:30" }]);
      assert.equal(outcome.talk.language, "es");
      // The patient gave the day in English, and it's read back in Spanish.
      assert.ok(saidByEngine(outcome, "Una cita para Diego Ortiz el lunes, 11 de enero de 2027 a las 11:30."));
    },
  },
  {
    name: "stays with English for somebody with a Spanish name",
    person: "You are José Luis García de la Torre. You speak only English, and you want a visit on Friday, January 8, 2027, at half past eleven. You say gracias at the end, to be nice.",
    check: (outcome) => {
      assert.equal(outcome.done("book").length, 1);
      assert.ok(saidByEngine(outcome, "It's booked."));
      assert.equal(outcome.talk.language, "en");
    },
  },
] satisfies Eval[];
