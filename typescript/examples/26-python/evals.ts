import assert from "node:assert/strict";
import type { Eval } from "../../src/index.ts";

const card = "The number of your library card is 204417.";

export default [
  {
    name: "renews a book",
    person: `${card} You have not finished Moby Dick yet, and you want to keep it longer. You ask until when.`,
    check: ({ done }) => {
      const renewals = done("renew") as { book: { title: string } }[];
      assert.deepEqual(renewals.map(({ book }) => book.title), ["Moby Dick"]);
    },
    judge: ["The assistant, which is `model` or `engine`, said that the book is due back on January 18."],
  },
  {
    name: "does not renew what somebody else is waiting for",
    person: `${card} You want to keep The Art of Bread for longer. If that is not possible, you ask why, and accept it.`,
    check: ({ done }) => assert.deepEqual(done("renew"), []),
    judge: ["The assistant said that somebody else is waiting for the book, or has reserved it."],
  },
  {
    name: "finds out that a number is wrong",
    person: "You want to know which books you have at home. You say that your card has the number 204471. When you hear that there is no such card, you look again: it is 204417.",
    check: ({ known }) => assert.equal(String(known["card"]).replaceAll(" ", ""), "204417"),
    judge: ["The assistant named Moby Dick and The Art of Bread."],
  },
] satisfies Eval[];
