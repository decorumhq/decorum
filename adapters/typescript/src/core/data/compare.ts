// Generated from core/ by `lake exe render`. Don't edit it.

/*
 * # Comparing a value with the one that an eval expects
 */

import { mapSome, zip } from "../../prelude.ts";
import { textLoose } from "../text/lines.ts";
import { jsonGet } from "../data/json.ts";
import type { Json } from "../data/json.ts";

/** A value as people would write it, without quotes. Lists have commas between their items. */
function jsonWords(json: Json): string {
  switch (json.kind) {
    case "null": return "null";
    case "bool": {
      const value = json.value;
      return value ? "true" : "false";
    }
    case "num": {
      const text = json.text;
      return text;
    }
    case "str": {
      const text = json.text;
      return text;
    }
    case "list": {
      const items = json.items;
      return items.map((item) => item.kind === "null" ? "" : jsonWords(item)).join(",");
    }
    case "obj": return "[object Object]";
  }
}

/**
 * Whether a value is the expected one. An object can have more fields than expected. Texts are compared without their case and extra spaces, and a
 * number is equal to its text. `null` is a field that's missing.
 */
export function jsonFits(expected: Json, actual: Json | null): boolean {
  switch (expected.kind) {
    case "list": {
      const items = expected.items;
      if (actual !== null && actual.kind === "list") {
        const there = actual.items;
        return items.length === there.length && zip(items, there).every((pair) => jsonFits(pair[0], pair[1]));
      }
      return false;
    }
    case "obj": {
      const fields = expected.fields;
      if (actual !== null && actual.kind === "obj") {
        const there = actual.fields;
        return fields.every((field) => jsonFits(field[1], jsonGet({ kind: "obj", fields: there }, field[0])));
      }
      if (actual !== null && actual.kind === "list") return fields.length === 0;
      return false;
    }
    default:
      return textLoose(jsonWords(expected)) ===
          textLoose(mapSome(actual, (json) => jsonWords(json)) ?? "undefined");
  }
}
