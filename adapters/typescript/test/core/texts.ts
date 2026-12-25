// Generated from core/ by `lake exe render`. Don't edit it.

/*
 * # Answers calls of the functions about texts, JSON and values
 *
 * `answer` takes a call as JSON, such as `["plain", "Hello!"]`, and returns the result as JSON. It's printed for every language next to its tests,
 * so each of them has to give the same answers.
 */

import { chars, filterMap, has, mapSome, mod, textLength, textQuote, textTake, unreachable } from "../../src/prelude.ts";
import { textCodes, textWordBlocks, textWordKinds, textBreakBlocks, textBreakKinds, textDecomposedTable, textDecomposedParts, textPairedTable, textPairedParts, textSmallTable, textOrderTable, textLower, textStrip, textOneLine, textNormal, textPlain, textCharacters, textUpTo, textStreamPush, textStreamFinish, textSlots, textIsName, textEither, textSpacedOnce, textOneWord, digitsOf, jsonText, jsonSorted, jsonSame, jsonFields, jsonGet, jsonItems, jsonIsList, jsonIsObject, jsonAsText, jsonAsBool, jsonFixed, jsonAsInt, jsonNumber, jsonOfInt, jsonTwice, jsonFrameAdd, jsonFrameFields, jsonRead, jsonFits, dayShort, dayRead, momentRead, momentFault, momentText, momentAt, comingDays, localeLocaleTable, localeWeekdayTable, localeMonthTable, localePatternTable, localeAliasTable, localeNameTable, localeUsual, localeIsKnown, localeOf, localeDayText, localeTimeText, localeMomentText, phraseTextIn, phraseOfJson, phraseJson, localePlaceTable, languageName, among, kindHint, kindRead, readOfAnswer, kindForm, kindAccepts, kindLocale, kindFault, kindOfJson, kindJson } from "../../src/core/index.ts";
import type { TextStream, TextSlot, Json, JsonFrame, Kind, Read } from "../../src/core/index.ts";

function textsTexts(items: readonly string[]): Json {
  return { kind: "list", items: items.map((text): Json => ({ kind: "str", text })) };
}

function textsMaybe(json: Json | null): Json {
  return json ?? { kind: "null" };
}

function textsText(json: Json | null): string {
  return mapSome(json, jsonAsText) ?? "";
}

function textsKindIn(json: Json): Kind {
  return kindOfJson(json) ?? { kind: "custom", hint: "not a kind" };
}

function textsReadJson(read: Read): Json {
  switch (read.kind) {
    case "value": {
      const { data, text } = read;
      const value = jsonRead(data);
      let value2: Json;
      if (value.kind === "value") {
        const value3 = value.json;
        value2 = value3;
      } else if (value.kind === "wrong") {
        const why = value.why;
        value2 = { kind: "str", text: why };
      } else {
        return unreachable();
      }
      return { kind: "obj", fields: [["value", value2], ["text", { kind: "str", text }]] };
    }
    case "problem": {
      const why = read.why;
      return { kind: "obj", fields: [["problem", { kind: "str", text: why }]] };
    }
    case "unfit": return { kind: "null" };
    case "outside": return { kind: "str", text: "outside" };
  }
}

function textsSlot(slot: TextSlot): Json {
  if (slot.kind === "words") {
    const text = slot.text;
    return { kind: "str", text };
  }
  if (slot.kind === "value") {
    const name = slot.name;
    return { kind: "list", items: [{ kind: "str", text: name }] };
  }
  return unreachable();
}

/** The sentences after each piece of a stream, and what is left at the end. */
function textsStream(pieces: readonly string[]): Json {
  const all = pieces.reduce<readonly [TextStream, JsonFrame]>(
    (all2, piece): readonly [TextStream, JsonFrame] => {
      const next = textStreamPush(all2[0], piece);
      return [next[0], jsonFrameAdd(all2[1], textsTexts(next[1]))];
    },
    [
      {
        blank: { full: [], blocks: [], recent: [] },
        current: {
          done: { full: [], blocks: [], recent: [] },
          current: { full: [], blocks: [], recent: [] },
          empty: true,
          tail: { full: [], blocks: [], recent: [] },
          place: "inside",
          abbreviated: false,
          before: 0,
          last: 0
        }
      },
      { isList: true, full: [], blocks: [], recent: [], name: "" }
    ]
  );
  return {
    kind: "list",
    items: jsonFrameFields(jsonFrameAdd(all[1], textsTexts(textStreamFinish(all[0])))).map(
      (field): Json => field[1]
    )
  };
}

/** What reading a JSON text with `n` characters gives, for the largest numbers that are allowed. Such a text is too long for a recording. */
function textsLong(n: number): Json {
  const more = chars("1234567").reduce<string>(
    (all, x) => [all, all, all, all, all, all, all, all, all, all].join(""),
    "é"
  );
  const value = jsonRead(textQuote(textTake(Math.max(0, n - 2), more)));
  if (value.kind === "value") {
    const json = value.json;
    return jsonOfInt(textLength(textsText(json)));
  }
  if (value.kind === "wrong") {
    const why = value.why;
    return { kind: "str", text: why };
  }
  return unreachable();
}

/** A number that changes with each character. */
function textsSum(text: string): number {
  return textCodes(text).reduce<number>((n, c) => mod(n * 31 + c, 1000003), 0);
}

/**
 * `lake exe render` refuses to go on if one is missing. A wrong character in a table only matters for a few texts, and no other test
 * would get to all of them.
 */
const textsTables: readonly string[] = [
  textWordBlocks,
  textWordKinds,
  textBreakBlocks,
  textBreakKinds,
  textDecomposedTable,
  textDecomposedParts,
  textPairedTable,
  textPairedParts,
  textSmallTable,
  textOrderTable,
  localeLocaleTable,
  localeWeekdayTable,
  localeMonthTable,
  localePatternTable,
  localeAliasTable,
  localeNameTable,
  localePlaceTable
];

function textsCall(f: string, args: readonly Json[]): Json {
  const arg: (a0: number) => Json = (i): Json => (args.slice(i)[0] ?? null) ?? { kind: "null" };
  const str: (a0: number) => string = (i) => textsText(args.slice(i)[0] ?? null);
  if (f === "normal") return { kind: "str", text: textNormal(str(0)) };
  if (f === "plain") return { kind: "str", text: textPlain(str(0)) };
  if (f === "lower") return { kind: "str", text: textLower(str(0)) };
  if (f === "strip") return { kind: "str", text: textStrip(str(0)) };
  if (f === "oneLine") return { kind: "str", text: textOneLine(str(0)) };
  if (f === "spacedOnce") return { kind: "str", text: textSpacedOnce(str(0)) };
  if (f === "reading")
    return { kind: "str", text: ["yes", "no"].includes(textOneWord(str(0))) ? textOneWord(str(0)) : "other" };
  if (f === "found") return { kind: "bool", value: has(` ${textPlain(str(0))} `, ` ${textPlain(str(1))} `) };
  if (f === "characters") return textsTexts(textCharacters(str(0)));
  if (f === "upTo") return { kind: "str", text: textUpTo(str(0), str(1)) };
  if (f === "stream") return textsStream(filterMap(jsonItems(arg(0)), jsonAsText));
  if (f === "slots") return { kind: "list", items: textSlots(str(0)).map(textsSlot) };
  if (f === "isName") return { kind: "bool", value: textIsName(str(0)) };
  if (f === "either") return { kind: "str", text: textEither(filterMap(jsonItems(arg(0)), jsonAsText)) };
  if (f === "read") {
    const value = jsonRead(str(0));
    if (value.kind === "value") {
      const json = value.json;
      return {
        kind: "list",
        items: [{ kind: "str", text: jsonText(json) }, { kind: "str", text: jsonSorted(json) }]
      };
    }
    if (value.kind === "wrong") {
      const why = value.why;
      return { kind: "str", text: why };
    }
    return unreachable();
  }
  if (f === "long") return textsLong(digitsOf(jsonText(arg(0))));
  if (f === "tables")
    return { kind: "list", items: textsTables.map((table): Json => jsonOfInt(textsSum(table))) };
  if (f === "same") return { kind: "bool", value: jsonSame(arg(0), arg(1)) };
  if (f === "fits") return { kind: "bool", value: jsonFits(arg(0), arg(1)) };
  if (f === "fixed") return textsMaybe(mapSome(jsonFixed(arg(0)), jsonOfInt));
  if (f === "types")
    return {
      kind: "list",
      items: [
        { kind: "bool", value: jsonIsList(arg(0)) },
        { kind: "bool", value: jsonIsObject(arg(0)) },
        textsMaybe(mapSome(jsonAsBool(arg(0)), (value): Json => ({ kind: "bool", value }))),
        textsMaybe(mapSome(jsonAsInt(arg(0)), jsonOfInt))
      ]
    };
  if (f === "fields") {
    const value = jsonRead(str(0));
    let json: Json;
    if (value.kind === "value") {
      const json2 = value.json;
      json = json2;
    } else if (value.kind === "wrong") {
      json = { kind: "null" };
    } else {
      return unreachable();
    }
    return {
      kind: "list",
      items: [
        textsTexts(jsonFields(json).map((field) => field[0])),
        textsMaybe(jsonGet(json, str(1))),
        textsMaybe(mapSome(jsonTwice(json), (text): Json => ({ kind: "str", text })))
      ]
    };
  }
  if (f === "number") return { kind: "str", text: jsonNumber(str(0)) };
  if (f === "phrase")
    return textsMaybe(
      mapSome(
        phraseOfJson(arg(0)),
        (phrase): Json => ({
          kind: "list",
          items: [phraseJson(phrase), { kind: "str", text: phraseTextIn(phrase, str(1)) }]
        })
      )
    );
  if (f === "hint") return { kind: "str", text: kindHint(textsKindIn(arg(0))) };
  if (f === "kind") return kindJson(textsKindIn(arg(0)));
  if (f === "form") return { kind: "str", text: kindForm(textsKindIn(arg(0))) };
  if (f === "accepts") return { kind: "bool", value: kindAccepts(textsKindIn(arg(0)), arg(1)) };
  if (f === "locale")
    return textsMaybe(mapSome(kindLocale(textsKindIn(arg(0))), (text): Json => ({ kind: "str", text })));
  if (f === "fault")
    return textsMaybe(mapSome(kindFault(textsKindIn(arg(0))), (text): Json => ({ kind: "str", text })));
  if (f === "value") return textsReadJson(kindRead(textsKindIn(arg(0)), str(1), str(2), str(3)));
  if (f === "answer") return textsReadJson(readOfAnswer(arg(0)));
  if (f === "languageName") return { kind: "str", text: languageName(str(0)) };
  if (f === "among")
    return textsMaybe(
      mapSome(
        among(filterMap(jsonItems(arg(0)), jsonAsText), str(1)),
        (text): Json => ({ kind: "str", text })
      )
    );
  if (f === "tag") return textsMaybe(mapSome(localeUsual(str(0)), (text): Json => ({ kind: "str", text })));
  if (f === "isKnown") return { kind: "bool", value: localeIsKnown(str(0)) };
  if (f === "parts") {
    const l = localeOf(str(0));
    return textsMaybe(
      mapSome(
        momentRead(str(1)),
        (m): Json => ({
          kind: "list",
          items: [
            { kind: "str", text: localeDayText(l, m.day) },
            { kind: "str", text: localeTimeText(l, m.minute ?? 0) },
            { kind: "str", text: dayShort(m.day) }
          ]
        })
      )
    );
  }
  if (f === "moments") {
    const l = localeOf(str(0));
    return textsTexts(
      jsonItems(arg(1)).map(
        (moment) => mapSome(momentRead(textsText(moment)), (m) => localeMomentText(l, m)) ?? ""
      )
    );
  }
  if (f === "moment")
    return { kind: "str", text: mapSome(momentRead(str(0)), momentText) ?? momentFault(str(0)) };
  if (f === "at")
    return { kind: "str", text: momentText(momentAt(digitsOf(jsonText(arg(0))), jsonAsInt(arg(1)) ?? 0)) };
  if (f === "coming")
    return textsMaybe(mapSome(dayRead(str(0)), (day): Json => ({ kind: "str", text: comingDays(day) })));
  return { kind: "str", text: `there's no function ${f}` };
}

/**
 * Calls a function with a text of many lines: a start, and any two of the characters in the last argument, one for each rule. The answer would
 * be too long for a recording, so this is a number that depends on all of it.
 */
function textsNeighbours(args: readonly Json[]): string {
  const str: (a0: number) => string = (i) => textsText(args.slice(i)[0] ?? null);
  const roles = chars(str(2));
  const lines: Json = {
    kind: "str",
    text: roles.flatMap((a) => roles.map((b) => `${str(1)}${a}${b}`)).join("\n")
  };
  return String(
    textsSum(jsonText(textsCall(str(0), [str(0) === "stream" ? { kind: "list", items: [lines] } : lines])))
  );
}

/** Answers a line. */
export function textsAnswer(line: string): string {
  const value = jsonRead(line);
  if (value.kind === "value" && value.json.kind === "list" && value.json.items.length > 0 &&
      value.json.items[0]!.kind === "str") {
    const f = value.json.items[0]!.text;
    const args = value.json.items.slice(1);
    return f === "neighbours" ? textsNeighbours(args) : jsonText(textsCall(f, args));
  }
  if (value.kind === "value") return "a line has to be a list that starts with the name of a function";
  if (value.kind === "wrong") {
    const why = value.why;
    return why;
  }
  return unreachable();
}
