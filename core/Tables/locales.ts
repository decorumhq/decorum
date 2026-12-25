/** How each locale writes dates and times, from CLDR. */
import type { Sources } from "./sources.ts";

/** Languages that ICU includes, and Node with it, although CLDR has less than the basic data for them. */
const also = `agq asa bas bem bez bm bo ccp ce cgg ckb dav dje dua dyo dz ebu ewo ff fur gsw guz gv haw jgo jmc kab kam kde khq ki kkj kl kln ksb
  ksf ksh kw lag lg lkt ln lrc lu luo luy mas mer mfe mg mgh mgo mua mzn naq nd nmg nnh nus nyn os prg rn rof rwk saq sbp se seh ses sg shi smn
  sn teo tok twq tzm vai vun wae xog yav yi zgh`.split(/\s+/);
/** What ICU leaves out: rare ways of writing a language, and Haitian Creole, for which CLDR only has French dates. */
const without = /^(und|az-Arab|bal|be-tarask|bm-Nkoo|ca-ES-valencia|el-polyton|en-Dsrt|en-Shaw|ha-Arab|ht|ku-Arab|mn-Mong|mni-Mtei|ms-Arab|sat-Deva|zh-Latn)\b/;

/** One locale. Each list and pattern is written the way it's stored. */
export interface Locale {
  readonly tag: string;
  readonly calendar: string;
  readonly zero: number;
  readonly weekdays: readonly string[];
  readonly months: readonly string[];
  readonly date: string;
  /** The pattern, and what `{a}` stands for: nothing, the halves of a day, or each hour. */
  readonly time: readonly [pattern: string, periods: readonly string[]];
  /** A date with a time. */
  readonly both: string;
}

/** V8 writes an ordinary space for the narrow one, too. */
const spaced = (text: string): string => text.replaceAll("\u202f", " ");

/** A pattern of CLDR as text with names in braces, such as `{E}, {M} {d}, {y}`. */
function pattern(written: string, field: (letters: string) => string): string {
  return spaced(written).replaceAll(/'((?:[^']|'')*)'|([a-zA-Z])\2*/g, (all, quoted: string | undefined, letter: string | undefined) =>
    letter === undefined ? (quoted === "" ? "'" : quoted!.replaceAll("''", "'")) : field(all));
}

const plainOf = (x: string | { readonly _value: string }): string => (typeof x === "string" ? x : x._value);
const days = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
const twelve = Array.from({ length: 12 }, (_, i) => `${i + 1}`);

export function localesFrom(sources: Sources): Locale[] {
  const supplement = (name: string): any => [...sources.json(`cldr-core/supplemental/${name}.json`).values()][0].supplemental;
  const core = (name: string): any => [...sources.json(`cldr-core/${name}.json`).values()][0];
  const byTag = (files: string): Map<string, any> =>
    new Map([...sources.json(files)].map(([, file]) => Object.entries(file.main)[0] as [string, any]));

  const gregorian = byTag("cldr-dates-full/main/*/ca-gregorian.json");
  const calendars = { buddhist: byTag("cldr-cal-buddhist-full/main/*/ca-buddhist.json"), persian: byTag("cldr-cal-persian-full/main/*/ca-persian.json") };
  const numbers = byTag("cldr-numbers-full/main/*/numbers.json");
  const systems = supplement("numberingSystems").numberingSystems;
  const preferred = supplement("calendarPreferenceData").calendarPreferenceData;
  const likely = supplement("likelySubtags").likelySubtags;
  const clocks = supplement("timeData").timeData;
  const rules = supplement("dayPeriods").dayPeriodRuleSet;
  const covered = core("coverageLevels").effectiveCoverageLevels;
  const filled: string[] = core("defaultContent").defaultContent;

  const languages = new Set([...also, ...Object.keys(covered).map((tag) => tag.split("-")[0]!)]);
  const tags = [...gregorian.keys()].filter((tag) => languages.has(tag.split("-")[0]!) && !without.test(tag));
  const all = [...tags, ...filled.filter((tag) => !without.test(tag) && tags.some((other) => tag.startsWith(`${other}-`)))];

  return [...new Set(all)].sort().map((tag) => {
    const source = gregorian.has(tag) ? tag : tag.slice(0, tag.lastIndexOf("-"));
    const from = gregorian.has(source) ? source : source.slice(0, source.lastIndexOf("-"));
    const region = /-([A-Z]{2}|\d{3})\b/.exec(tag)?.[1] ?? (likely[tag] ?? likely[tag.split("-")[0]!] ?? "").split("-").at(-1);
    const first = (preferred[region] ?? preferred["001"])[0] as string;
    const calendar = first === "persian" || first === "buddhist" ? first : "gregorian";
    const greg = gregorian.get(from).dates.calendars.gregorian;
    const own = calendar === "gregorian" ? greg : calendars[calendar].get(from).dates.calendars[calendar];
    const zero: number = systems[numbers.get(from).numbers.defaultNumberingSystem]._digits.codePointAt(0);
    const written = (number: string): string => number.replaceAll(/\d/g, (digit) => String.fromCodePoint(zero + Number(digit)));

    let [day, month] = [["format", "wide"], ["format", "wide"]];
    const date = pattern(plainOf(own.dateFormats.full), (letters) => {
      const [letter] = letters;
      const form = [letter === "E" || letter === "M" ? "format" : "stand-alone", letters.length === 4 ? "wide" : "abbreviated"];
      if (letter === "E" || letter === "c") {
        day = form;
        return "{E}";
      }
      if (letter === "M" || letter === "L") {
        month = letters.length < 3 ? [] : form;
        return "{M}";
      }
      if (letter === "y" || letter === "d") return `{${letters}}`;
      if (letter === "G") return own.eras.eraAbbr[calendar === "gregorian" ? "1" : "0"];
      throw new Error(`${tag}: ${letters} in a date`);
    });
    let periods: string[] = [];
    const names = greg.dayPeriods.format.abbreviated;
    // If a region prefers to count to 12, ICU doesn't use a pattern that counts to 24.
    const short = plainOf(greg.timeFormats.short);
    const twelveHours = /[hK]/.test((clocks[`${tag.split("-")[0]}-${region}`] ?? clocks[region] ?? clocks["001"])._preferred);
    const [hour] = /H+/.exec(short) ?? [];
    const used = twelveHours && hour ? greg.dateTimeFormats.availableFormats.hm.replace(/h+/, hour.toLowerCase()) : short;
    const time = pattern(used, (letters) => {
      if (letters === "a") periods = [names.am, names.pm];
      if (letters === "B") {
        const rule = Object.entries(rules[tag] ?? rules[from] ?? rules[from.split("-")[0]!]) as [string, any][];
        periods = Array.from({ length: 24 }, (_, hour) => {
          const [name] = rule.find(([, { _from, _before }]) => {
            if (_from === undefined) return false;
            const [start, end] = [parseInt(_from), parseInt(_before)];
            return start < end ? start <= hour && hour < end : start <= hour || hour < end;
          })!;
          return names[name];
        });
      }
      if (letters === "a" || letters === "B") return "{a}";
      if (/^(h|hh|H|HH|K|m|mm)$/.test(letters)) return `{${letters}}`;
      throw new Error(`${tag}: ${letters} in a time`);
    });
    const glues = (calendar === "buddhist" ? own : greg)["dateTimeFormats-atTime"];
    const glue = glues.standard?.full ?? glues.full;
    return {
      tag, calendar, zero, date, time: [time, periods.map(spaced)],
      weekdays: days.map((name) => own.days[day[0]!][day[1]!][name]),
      months: twelve.map((number) => (month.length === 0 ? written(number) : own.months[month[0]!][month[1]!][number])),
      both: pattern(plainOf(glue), (letters) => { throw new Error(`${tag}: ${letters} between a date and a time`); }),
    };
  });
}
