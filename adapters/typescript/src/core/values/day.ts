// Generated from core/ by `lake exe render`. Don't edit it.

/*
 * # Days and times
 *
 * A day is a year, a month and a day of the month in our calendar, which is also used for the time before it was introduced. The clock and the
 * time zone come from the adapter: it passes the local date and time, or milliseconds with the offset of the time zone.
 */

import { div, mapSome, mod, same, split, textDrop, textLength, textTake, withDefaults } from "../../prelude.ts";
import type { Init } from "../../prelude.ts";
import { digitsOf, onlyDigits, zeros } from "../data/numeral.ts";

/** A day in the Gregorian calendar. */
export interface Day {
  readonly year: number;
  readonly month: number;
  readonly day: number;
}

/** A number with at least `width` digits. */
export function padded(width: number, n: number): string {
  const text = String(n);
  return `${zeros(Math.max(0, width - textLength(text)))}${text}`;
}

/** `2027-01-14` */
export function dayText(d: Day): string {
  return `${padded(4, d.year)}-${padded(2, d.month)}-${padded(2, d.day)}`;
}

/**
 * How many days come before this one, counted from March 1 of the year 0. The year starts in March here, so that February 29 is its last
 * day.
 */
export function dayNumber(d: Day): number {
  const year: number = d.month <= 2 ? Math.max(0, d.year - 1) : d.year;
  const month: number = d.month <= 2 ? d.month + 9 : Math.max(0, d.month - 3);
  return Math.max(
    0,
    Math.max(0, year * 365 + div(year, 4) - div(year, 100)) + div(year, 400) + div(month * 153 + 2, 5) +
    d.day -
    1
  );
}

/** The day with this number. */
function dayOfNumber(n: number): Day {
  const rest = mod(n, 146097);
  const year = div(
    Math.max(0, Math.max(0, rest - div(rest, 1460)) + div(rest, 36524) - div(rest, 146096)),
    365
  );
  const inYear = Math.max(0, rest - Math.max(0, 365 * year + div(year, 4) - div(year, 100)));
  const fromMarch = div(5 * inYear + 2, 153);
  const month: number = fromMarch < 10 ? fromMarch + 3 : Math.max(0, fromMarch - 9);
  return {
    year: div(n, 146097) * 400 + year + (month <= 2 ? 1 : 0),
    month,
    day: Math.max(0, inYear - div(153 * fromMarch + 2, 5)) + 1
  };
}

/** The day that comes `days` later. */
function dayAfter(d: Day, days: number): Day {
  return dayOfNumber(dayNumber(d) + days);
}

/** Whether this day exists. There's no year 0. */
export function dayExists(d: Day): boolean {
  return d.year > 0 && d.day !== 0 && d.month <= 12 && d.month !== 0 && same(dayOfNumber(dayNumber(d)), d);
}

/** 0 for Sunday. */
export function dayWeekday(d: Day): number {
  return mod(dayNumber(d) + 3, 7);
}

/** The English names, starting with Sunday. */
export const weekdays: readonly string[] = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday"
];

/** The English name of the weekday. */
export function dayWeekdayName(d: Day): string {
  return (weekdays.slice(dayWeekday(d))[0] ?? null) ?? "";
}

/** A day the way it's shown to the model, which can also write it like this: `Thu 2027-01-14`. */
export function dayShort(d: Day): string {
  return `${textTake(3, dayWeekdayName(d))} ${dayText(d)}`;
}

/** Reads `2027-01-14`. The day may not exist. Returns `null` if it's written in another way. */
export function dayRead(written: string): Day | null {
  const value = split(written, "-");
  if (value.length > 0 && value.slice(1).length > 0 && value.slice(1).slice(1).length > 0 &&
      value.slice(1).slice(1).slice(1).length === 0) {
    const year = value[0]!;
    const month = value.slice(1)[0]!;
    const day = value.slice(1).slice(1)[0]!;
    if (textLength(year) === 4 && textLength(month) === 2 && textLength(day) === 2 && onlyDigits(year) &&
        onlyDigits(month) &&
        onlyDigits(day))
      return { year: digitsOf(year), month: digitsOf(month), day: digitsOf(day) };
    return null;
  }
  return null;
}

/** A day, and perhaps the time in minutes since midnight. */
export interface Moment {
  readonly day: Day;
  readonly minute: number | null;
}

/** Builds Moment, with the defaults of the core for the fields that are left out. */
export function makeMoment(init: Init<Moment, "minute">): Moment {
  return withDefaults<Moment, "minute">({ minute: null }, init);
}

/** Reads `18:05` as minutes since midnight. */
export function minuteIn(written: string): number | null {
  const value = split(written, ":");
  if (value.length > 0 && value.slice(1).length > 0 && value.slice(1).slice(1).length === 0) {
    const hour = value[0]!;
    const minute = value.slice(1)[0]!;
    if (textLength(hour) === 2 && textLength(minute) === 2 && onlyDigits(hour) && onlyDigits(minute) &&
        digitsOf(hour) < 24 &&
        digitsOf(minute) < 60)
      return digitsOf(hour) * 60 + digitsOf(minute);
    return null;
  }
  return null;
}

/** `18:05` */
function minuteText(minute: number): string {
  return `${padded(2, div(minute, 60))}:${padded(2, mod(minute, 60))}`;
}

/** Reads a local date like `2026-12-22`, or a date and time like `2026-12-22T18:00`. */
export function momentRead(written: string): Moment | null {
  const day: (a0: string) => Day | null = (text): Day | null => mapSome(
    dayRead(text),
    (day2): Day | null => dayExists(day2) ? day2 : null
  );
  const value = split(written, "T");
  if (value.length > 0 && value.slice(1).length === 0) {
    const date = value[0]!;
    return mapSome(day(date), (day2): Moment => ({ day: day2, minute: null }));
  }
  if (value.length > 0 && value.slice(1).length > 0 && value.slice(1).slice(1).length === 0) {
    const date = value[0]!;
    const time = value.slice(1)[0]!;
    return mapSome(
      day(date),
      (day2): Moment | null => mapSome(minuteIn(time), (minute): Moment => ({ day: day2, minute }))
    );
  }
  return null;
}

/** What's wrong with a `today` that `momentRead` refuses. */
export function momentFault(written: string): string {
  return `today must be a date like "2026-12-22" or a date and time like "2026-12-22T18:00", but is "${written}"`;
}

/** `2026-12-22T18:00`, or only the date. */
export function momentText(m: Moment): string {
  return `${dayText(m.day)}${mapSome(m.minute, (minute) => `T${minuteText(minute)}`) ?? ""}`;
}

/**
 * The local date and time at `now`, in milliseconds since 1970. `offset` is how many minutes the local time is ahead of UTC, so it's
 * negative in America.
 */
export function momentAt(now: number, offset: number): Moment {
  const minutes = div(now, 60000);
  const size = digitsOf(textDrop(offset < 0 ? 1 : 0, String(offset)));
  const there: number = offset < 0 ? Math.max(0, minutes - size) : minutes + size;
  return { day: dayAfter({ year: 1970, month: 1, day: 1 }, div(there, 1440)), minute: mod(there, 1440) };
}

/** What the model is told about the next two weeks if it has to note dates, because models are bad at counting days. */
export function comingDays(day: Day): string {
  const days = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13].map((n) => dayShort(dayAfter(day, n)));
  return `today and the days after it, for your notes: ${days.join(", ")}. Aloud, say them as people do.`;
}
