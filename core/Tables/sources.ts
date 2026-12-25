/** Downloads the files that the tables are made from, and checks that they're the ones we know. */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

const unicode = "https://www.unicode.org/Public/17.0.0/ucd/";
const cldr = "https://github.com/unicode-org/cldr-json/releases/download/48.2.0/";

/** Each file with the SHA-256 of its content. */
const files: Readonly<Record<string, readonly [from: string, hash: string]>> = {
  "UnicodeData.txt": [unicode, "2e1efc1dcb59c575eedf5ccae60f95229f706ee6d031835247d843c11d96470c"],
  "CompositionExclusions.txt": [unicode, "2f239196ef3b5b61db5cc476e9bd80f534d15aa1b74e1be1dea5d042a344c85f"],
  "PropList.txt": [unicode, "130dcddcaadaf071008bdfce1e7743e04fdfbc910886f017d9f9ac931d8c64dd"],
  "DerivedCoreProperties.txt": [unicode, "24c7fed1195c482faaefd5c1e7eb821c5ee1fb6de07ecdbaa64b56a99da22c08"],
  "DerivedNormalizationProps.txt": [unicode, "71fd6a206a2c0cdd41feb6b7f656aa31091db45e9cedc926985d718397f9e488"],
  "LineBreak.txt": [unicode, "e6a18fa91f8f6a6f8e534b1d3f128c21ada45bfe152eb6b1bcc5e15fd8ac92e6"],
  "auxiliary/WordBreakProperty.txt": [unicode, "72274cac1e6b919507db35655c3e175aa27274668a1ece95c28d2069f2ad9852"],
  "auxiliary/GraphemeBreakProperty.txt": [unicode, "d6b51d1d2ae5c33b451b7ed994b48f1f4dc62b2272a5831e7fd418514a6bae89"],
  "auxiliary/SentenceBreakProperty.txt": [unicode, "871c0c985ad95125e25b302414065a10839d068970bceb383ecec138f22a0a18"],
  "emoji/emoji-data.txt": [unicode, "2cb2bb9455cda83e8481541ecf5b6dfda66a3bb89efa3fa7c5297eccf607b72b"],
  "cldr-48.2.0-json-full.zip": [cldr, "084d98b3f01454e7a2af9dbf5fb4adc7205f42a0808a9fd3ecf74ecfb116339a"],
};

export class Sources {
  readonly #folder: string;

  constructor(folder: string) {
    this.#folder = folder;
  }

  /** Gets the files that aren't in the folder yet. */
  async download(): Promise<void> {
    for (const [name, [from, hash]] of Object.entries(files)) {
      const path = join(this.#folder, name);
      if (!existsSync(path)) {
        const response = await fetch(from + name);
        if (!response.ok) throw new Error(`${from + name}: ${response.status}`);
        mkdirSync(dirname(path), { recursive: true });
        writeFileSync(path, new Uint8Array(await response.arrayBuffer()));
      }
      const found = createHash("sha256").update(readFileSync(path)).digest("hex");
      if (found !== hash) throw new Error(`${path} isn't the file that the tables were made from. Its SHA-256 is ${found}`);
    }
  }

  /** The lines of a file from Unicode without comments, as code points and fields. */
  lines(name: string): { readonly first: number; readonly last: number; readonly fields: readonly string[] }[] {
    return readFileSync(join(this.#folder, name), "utf8").split("\n").flatMap((line) => {
      const [range = "", ...fields] = line.split("#", 1)[0]!.split(";").map((field) => field.trim());
      const [first = NaN, last = first] = range.split("..").map((code) => parseInt(code, 16));
      return Number.isNaN(first) ? [] : [{ first, last, fields }];
    });
  }

  /** Files from CLDR by their paths. A `*` stands for any name. */
  json(pattern: string): Map<string, any> {
    const zip = join(this.#folder, "cldr-48.2.0-json-full.zip");
    const names = execFileSync("unzip", ["-Z1", zip, pattern], { encoding: "utf8", maxBuffer: 2 ** 30 }).trim().split("\n");
    // Asking for each file on its own would take minutes. `unzip -p` writes them one after the other.
    const text = execFileSync("unzip", ["-p", zip, pattern], { encoding: "utf8", maxBuffer: 2 ** 30 });
    const parts = text.split(/(?<=^\})\s*(?=\{)/m);
    if (parts.length !== names.length) throw new Error(`${pattern}: ${names.length} files, but ${parts.length} parts`);
    return new Map(names.map((name, i) => [name, JSON.parse(parts[i]!)]));
  }
}
