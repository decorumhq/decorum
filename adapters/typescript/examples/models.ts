export { checkKey, modelsFromEnv } from "../src/cli/models.ts";
export { whatFailed } from "../src/cli/reasons.ts";

/** Runs something that has to work before a program can start. If it fails, prints only the error message and exits. */
export async function setUp<T>(work: () => T | Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  }
}
