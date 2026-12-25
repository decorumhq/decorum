import { existsSync, realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";

/** Two folders next to the repository, unless an argument names others. conformance/README.md says how to make the first one. */
function beside(name: string): string {
  const path = fileURLToPath(new URL(`../../../${name}`, import.meta.url));
  // Node knows a module by its real path. Through a link, the recorders would change another copy of it than the one that runs.
  return existsSync(path) ? realpathSync(path) : path;
}

/** A copy of version 0.1, whose behaviour is recorded. */
export const frozenCopy = beside("decorum-0.1");

/** The large recordings, which aren't in the repository. */
export const largeRecordings = beside("decorum-recordings");
