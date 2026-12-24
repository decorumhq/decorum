/*
 * 10 · Searching a handbook
 *
 * This IT help desk answers questions from a handbook, and opens a ticket if that doesn't help. When you have too much
 * text for `knows`, let the model write a search query and let your code run the search.
 *
 * New: infer, guidance, email
 */

import { act, agent, ask, email, infer, lookup, no } from "../../src/index.ts";

/** A mock of your search index or vector database. */
const articles = [
  "Password: to reset it, go to id.example.com and choose “Forgot password”. The link works for 15 minutes.",
  "Printer: the printers on every floor are called “Follow me”. Hold your badge to one of them, and it prints what you have sent.",
  "VPN: install the app “Gate” from the self-service portal. It is needed for the wiki and the file server, and not for email.",
  "New laptop: every three years. Your manager orders it in the portal, and it takes about two weeks.",
];
const search = async (query: string) => {
  const words = query.toLowerCase().match(/\p{L}{3,}/gu) ?? [];
  const score = (text: string) => words.filter((word) => text.toLowerCase().includes(word)).length;
  const best = articles.toSorted((a, b) => score(b) - score(a))[0]!;
  return score(best) > 0 ? best : undefined;
};

/** A mock of the ticket system. */
export const makeDesk = () => ({
  tickets: [] as { id: string; problem: string; email: string }[],
  async open(id: string, problem: string, email: string) {
    this.tickets.push({ id, problem, email });
    return `T-${100 + this.tickets.length}`;
  },
});

export default function makeAgent(desk = makeDesk()) {
  // With `infer`, the model works out the value by itself, and the user doesn't have to have said it. Use it where the
  // model's judgment is good enough.
  const query = infer("a few words to search the IT handbook for, in English, like: reset password");

  const article = lookup("the answer to a question about IT, from the handbook", {
    needs: { query },
    do: async ({ query }) => (await search(query)) ?? no("there is nothing about that in the handbook"),
  });

  const problem = infer("their problem in a few words, like: the printer on floor 2 shows error 5");
  const address = ask("their work email address", { as: email });
  const ticket = act("open a ticket, so that somebody from IT looks at it", {
    needs: { problem, address },
    // Values that the model worked out are read back as well, so that the user notices if one is wrong.
    confirm: "I'll open a ticket about this: {problem}. They will write to {address}. Is that right?",
    do: async ({ problem, address }, { key }) => desk.open(key, problem, address),
    // To use the result of an act in a line, write the name of the act.
    done: "Your ticket is {ticket}. Somebody will write to you today.",
  });

  return agent({
    role: "You are Robin, the AI assistant of the IT help desk. You are patient, and you explain things without jargon.",
    opening: "Hi, this is Robin from the IT help desk, I'm an AI. What's the trouble?",
    can: { article, ticket },
    // Half of the articles send people to the portal, and the first thing they ask is where to find it.
    knows: { portal: "The self-service portal is at portal.example.com, also from home." },
    // Advice for the model, which follows it most of the time. If something always has to be true, put it in `needs`.
    guidance: ["Look in the handbook first. Offer a ticket if that did not help."],
  });
}
