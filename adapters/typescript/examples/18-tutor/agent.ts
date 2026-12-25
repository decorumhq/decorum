/*
 * 18 · A math tutor that gives hints
 *
 * This tutor helps a 12-year-old with algebra problems. Your code marks the solutions and counts the tries. The text that
 * explains the method is locked until there have been two, so nobody can talk the tutor into showing it early. How to
 * teach is up to the model.
 */

import { act, agent, answered, ask, atLeast, choices, know, lookup, pick } from "../../src/index.ts";

/** A mock of a course and a gradebook. */
export const makeCourse = () => ({
  problems: [
    { id: "a", title: "3x + 5 = 20", answer: "5" },
    { id: "b", title: "2(x - 1) = 8", answer: "5" },
  ],
  tries: [] as { problem: string; solution: string; right: boolean }[],
  finished: false,
  async finish() {
    this.finished = true;
  },
  async lesson() {
    return this.problems;
  },
  /** The engine may repeat a lookup, so the same solution is only counted once. */
  async mark(problem: string, written: string) {
    const solution = written.replaceAll(/[^0-9-]/g, "");
    const right = this.problems.find((p) => p.id === problem)?.answer === solution;
    if (!this.tries.some((t) => t.problem === problem && t.solution === solution)) this.tries.push({ problem, solution, right });
    return right;
  },
  async triesAt(problem: string) {
    return this.tries.filter((t) => t.problem === problem).length;
  },
});

export const makeTutor = (course = makeCourse()) => {
  const problems = lookup("the problems of this lesson", {
    do: async () => choices(await course.lesson(), (p) => p.title),
  });
  const problem = pick("the problem they work on", { problems });

  /** A solution belongs to one problem. For the next problem, the student needs a new one. */
  const solution = ask("the value of x they came up with", { needs: { problem } });

  const mark = lookup("whether their solution is right", {
    needs: { problem, solution },
    do: async ({ problem, solution }) => course.mark(problem.id, solution),
    text: (right) => (right ? "right" : "not right"),
  });

  /** Your code counts the tries. */
  const tries = lookup("how often they have tried this problem", {
    needs: { problem, solution, mark: answered(mark) }, // Right or wrong, as long as it's been marked.
    do: async ({ problem }) => course.triesAt(problem.id),
  });

  const method = know("how to solve it", "Undo what was done to x, one step at a time, on both sides.", {
    needs: { problem, tries: atLeast(tries, 2) },
  });

  const finish = act("finish the lesson", {
    confirm: "Shall I close the lesson for today?",
    do: async () => {
      await course.finish();
    },
    done: "All done for today. Well worked!",
    changes: [],
  });

  return agent({
    role: "You are Robin, a patient AI math tutor for 12-year-olds.",
    opening: "Hi, I'm Robin, your AI math tutor. Ready when you are!",
    can: { finish, method },
    always: { problems, tries },
    guidance: [
      "Never give the answer. Ask a question that helps them find the next step.",
      "If they guess, let them put their own number into the problem and see what comes out. The only numbers to try are theirs.",
      "Praise the effort, and be specific about what went well.",
    ],
    // After three minutes of silence, the agent asks whether the student is still there. The third time that happens, it
    // says goodbye. Without `quiet`, a chat waits forever.
    pace: { first: 1500, quiet: 3 * 60_000 },
  });
};

export default makeTutor;
