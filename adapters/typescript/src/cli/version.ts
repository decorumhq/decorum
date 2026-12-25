import { readFileSync } from "node:fs";

export interface Manifest {
  readonly version: string;
  /** The versions that this package was tested with. */
  readonly devDependencies: Readonly<Record<string, string>>;
}

/** The package.json of this package. */
export const manifest = (): Manifest => JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf8")) as Manifest;

export const version = (): string => manifest().version;
