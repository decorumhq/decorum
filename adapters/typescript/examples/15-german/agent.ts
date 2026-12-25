/*
 * 15 · An agent in German
 *
 * This agent takes table reservations for an inn in Germany. The model answers guests in their own language anyway. But the
 * lines that are said word for word come from you, so write them in the language of your callers. The example also
 * changes what the agent says to break a silence, and how soon.
 *
 * New: dateIn, fillers, pace
 */

import { act, agent, ask, dateIn, number } from "../../src/index.ts";

/** A mock of the inn's reservations. */
export const buch = {
  tische: [] as { id: string; name: string; tag: string; personen: number }[],
  async reservieren(id: string, name: string, tag: string, personen: number) {
    this.tische.push({ id, name, tag, personen });
  },
};

const name = ask("der Name für die Reservierung");
const tag = ask("der Tag", { as: dateIn("de-DE") }); // Said as "Freitag, 8. Januar 2027".
const personen = ask("wie viele Personen kommen", { as: number });

const reservieren = act("einen Tisch für den Abend reservieren", {
  needs: { name, tag, personen },
  confirm: "Am {tag}, Personen: {personen}, auf den Namen {name}. Ist das richtig?",
  do: async ({ name, tag, personen }, { key }) => {
    await buch.reservieren(key, name, tag, personen);
  },
  done: "Ihr Tisch ist reserviert. Wir freuen uns auf Sie!",
});

export default agent({
  role: "Du bist Robin, die KI-Assistentin im Gasthaus Zur Linde. Du bist herzlich und siezt die Gäste. Du sprichst Deutsch, und wer eine andere Sprache spricht, bekommt die Antwort in seiner.",
  opening: "Gasthaus Zur Linde, hier ist Robin, die KI-Assistentin. Was kann ich für Sie tun?",
  can: { reservieren },
  knows: {
    küche: "Badische Küche, warme Speisen von 17 bis 22 Uhr. Montag und Dienstag Ruhetag.",
    allergien: "Zu Allergien berät der Koch am Tisch.",
  },
  guidance: ["Frag nach einem Anlass, wenn mehr als sechs Personen kommen.", "Empfiehl den Zwiebelkuchen, wenn jemand nach dem Essen fragt."],
  // Said if the model needs longer than `pace.first`, which is in milliseconds. Pick lines that are true no matter what
  // happens next.
  fillers: ["Einen Moment, bitte.", "Ich schaue kurz nach."],
  pace: { first: 1500 },
  fallback: "Entschuldigung, das habe ich nicht verstanden. Können Sie das bitte wiederholen?",
});
