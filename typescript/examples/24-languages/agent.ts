/*
 * 24 · A clinic in English and Spanish
 *
 * The patients of this eye clinic speak English or Spanish. The model speaks both anyway, but you have to write the lines
 * that are said word for word in both languages. When a patient switches to the other language, so do the lines.
 *
 * New: languages, a line for each of them, language
 */

import { act, agent, ask, choices, date, lookup, no, pick } from "../../src/index.ts";

type Visit = { name: string; day: string; time: string; language: string | undefined };

/** A mock of the clinic's calendar. */
export const makeClinic = () => ({
  visits: new Map<string, Visit>(),
  async freeTimes(day: string) {
    const weekday = new Date(day).getUTCDay();
    return weekday === 0 || weekday === 6 ? [] : ["9:15", "11:30"];
  },
  async book(key: string, visit: Visit) {
    this.visits.set(key, visit);
  },
});

export default function makeAgent(clinic = makeClinic()) {
  const name = ask("the name of the patient");
  // Your code gets "2027-01-08". The patient hears "Friday, January 8, 2027" or "viernes, 8 de enero de 2027".
  const day = ask("the day of the visit", { as: date });

  const times = lookup("the free times on that day", {
    needs: { day },
    wait: { en: "Let me look at the calendar.", es: "Déjeme ver el calendario." },
    do: async ({ day }) => {
      const free = await clinic.freeTimes(day);
      // The reason is for the model, which explains it in the patient's language.
      return free.length > 0 ? choices(free, (time) => time) : no("we are closed on Saturdays and Sundays");
    },
  });
  const time = pick("the time that suits them", { times });

  const book = act("book a visit", {
    needs: { name, day, time },
    // If something is missing in one of the languages, like {day} in a question, you find out right away, because the
    // agent doesn't start.
    confirm: {
      en: "A visit for {name} on {day} at {time}. Shall I book it?",
      es: "Una cita para {name} el {day} a las {time}. ¿La reservo?",
    },
    // `language` is what the patient is speaking at this point, "en" or "es". It's saved for the reminder that they get
    // the day before.
    do: async ({ name, day, time }, { key, language }) => {
      await clinic.book(key, { name, day, time, language });
    },
    done: { en: "It's booked. We'll send you a reminder.", es: "Ya está reservada. Le enviaremos un recordatorio." },
  });

  return agent({
    // The agent starts in the first language. If you know which one the patient speaks, for example from the page they're
    // on, set the option `language` when you start the conversation, or call `talk.speak("es")` later.
    languages: ["en", "es"],
    role: "You are Robin, the AI receptionist of the Las Flores eye clinic. You are friendly and brief.",
    opening: {
      en: "Las Flores eye clinic, this is Robin, the AI receptionist. How can I help? También hablo español.",
      es: "Clínica de ojos Las Flores, soy Robin, la recepcionista con inteligencia artificial. ¿En qué puedo ayudarle?",
    },
    can: { book },
    // The model puts these into its own words, so you don't have to translate them.
    knows: {
      hours: "Open Monday to Friday, 9 AM to 5 PM.",
      driving: "Nobody can drive for three hours after a visit, because of the eye drops.",
    },
    fillers: { en: ["One moment."], es: ["Un momento."] },
    fallback: { en: "Sorry, I missed that. Could you say it again?", es: "Perdone, no le he entendido. ¿Puede repetirlo?" },
  });
}
