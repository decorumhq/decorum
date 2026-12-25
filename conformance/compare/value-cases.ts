/** Languages, dates and times in every locale, and kinds. */
import type { Cases, Known } from "./base.ts";

export function valueCases(c: Cases): void {
  /* Languages and locales */

  const tags = locales();
  for (const tag of tags) {
    c.add(["languageName", tag], c.frozen.languages.languageName(tag));
    c.add(["tag", tag], tag);
    c.add(["tag", tag.toLowerCase()], tag);
  }
  for (const tag of ["", "xx", "english", "en-", "-en", "e", "en-US-x-a", "en-US-u-hc-h23", "zz-ZZ", "en US", "en_US", "de-de-de", "日本語", "und", "root", "C"]) c.add(["tag", tag], null);
  // An agent can speak these, but there's nothing in the tables about their dates.
  const dateless = [["ht", "ht"], ["HT-ht", "ht-HT"], ["arz", "arz"], ["hmn-US", "hmn-US"], ["gn", "gn"], ["ary-MA", "ary-MA"]] as const;
  for (const [written, tag] of dateless) {
    c.add(["tag", written], tag);
    c.add(["languageName", tag], c.frozen.languages.languageName(tag));
    c.add(["among", ["en", tag], c.frozen.languages.languageName(tag)], tag);
    c.add(["fault", { date: tag }], `there's no locale "${tag}". Write it like de-DE`);
  }
  const spoken = (tag: string, inside: string): string => new Intl.DisplayNames([inside], { type: "language" }).of(tag)!;
  // Languages that don't write their own names like others, or that call themselves something else together with a region.
  const odd = ["dz", "kk", "ksh", "ku", "nmg"];
  const baseOf = (tag: string): string => (tag === "ars" ? "ar" : tag.split("-")[0]!);
  for (let i = 0; i < 4000; i++) {
    const languages = c.some(1 + c.random(4), () => c.one(c.random(3) === 0 ? tags : ["en", "es", "de", "fr", "zh-TW", "pt-BR", "es-MX", "ja", "ar"]));
    const tag = c.random(2) === 0 ? c.one(languages) : c.one(tags);
    const word = c.one([() => tag, () => tag.split("-")[0]!, () => tag.toUpperCase().replaceAll("-", "_"), () => spoken(tag, "en"), () => ` ${spoken(tag, tag)} `, () => c.strange(4), () => ""])();
    const old = c.frozen.languages.among(languages, word);
    // Without its region, the name has to be one of the language that Lean has found.
    const plain = (name: string): string => name.normalize("NFKC").split("(")[0]!.trim().toLowerCase();
    const isOf = (l: string): boolean => ["en", ...tags.filter((other) => baseOf(other) === baseOf(l))].some((inside) => plain(spoken(baseOf(l), inside)) === plain(word));
    c.add(["among", languages, word], old, (now: string | null) =>
      (now === null ? old !== undefined && odd.includes(baseOf(old)) : (old === undefined || baseOf(old) === baseOf(now)) && isOf(now)) ? "names-with-regions" : undefined);
  }

  for (const tag of tags) for (const inside of ["en", tag]) c.add(["among", [tag], spoken(tag, inside)], tag, (now) => (now === null && inside !== "en" && odd.includes(baseOf(tag)) ? "names-with-regions" : undefined));
  c.add(["among", ["en", "es-MX"], "Spanish"], null, (now) => (now === "es-MX" ? "names-with-regions" : undefined));
  // The right region is found if both are there.
  for (const [languages, word, tag] of [
    [["es-ES", "es-MX"], "Spanish (Mexico)", "es-MX"], [["pt", "pt-BR"], "Portuguese (Brazil)", "pt-BR"], [["zh-CN", "zh-TW"], "Chinese (Traditional)", "zh-TW"], [["en-GB", "en-US"], "english (united states)", "en-US"],
  ] as const) c.add(["among", languages, word], null, (now) => (now === tag ? "names-with-regions" : undefined));

  /* Days and times in every locale */

  const pad = (n: number, size = 2): string => String(n).padStart(size, "0");
  const momentOf = (time: number, timed: boolean): string => new Date(time).toISOString().slice(0, timed ? 16 : 10);
  const saidIn = (moment: string, language: string): string =>
    new Date(moment.includes("T") ? `${moment}Z` : `${moment}T00:00Z`).toLocaleString(language, { dateStyle: "full", ...(moment.includes("T") && { timeStyle: "short" }), timeZone: "UTC" });
  const start = Date.UTC(2026, 0, 1);
  const strangeLocale: Known = () => "two-locales";
  for (const tag of tags) {
    // Each weekday, month and day of the month, and each hour.
    const days = c.some(62, (i) => momentOf(start + i * 6 * 86_400_000 + c.random(1440) * 60_000, i % 2 === 0));
    const far = c.some(12, () => momentOf(Date.UTC(1900 + c.random(200), c.random(12), 1 + c.random(28), c.random(24), c.random(60)), c.random(2) === 0));
    const hours = c.some(24, (hour) => `2026-07-0${1 + c.random(9)}T${pad(hour)}:${pad(c.random(60))}`);
    const all = [...days, ...far, ...hours];
    const known = tag === "ku-IQ" || tag === "kok-IN" ? strangeLocale : undefined;
    c.add(["moments", tag, all], all.map((moment) => saidIn(moment, tag)), known);
    for (const kind of ["date", "time", { date: tag }, { time: tag }]) {
      const written = String(kind).startsWith("d") || (kind as any).date ? momentOf(start + c.random(9000) * 86_400_000, false) : `${pad(c.random(24))}:${pad(c.random(60))}`;
      c.add(["value", kind, tag, written, ""], c.frozen.kinds.kindOf(kind).read(written, tag, ""), known);
    }
  }
  // The calendars of Iran and Thailand over a long time.
  for (const tag of ["fa", "th", "ps", "ckb-IR", "en"]) {
    const all = c.some(6000, (i) => momentOf(Date.UTC(1700, 0, 1) + i * 37 * 86_400_000, false));
    const old = all.map((moment) => saidIn(moment, tag));
    c.add(["moments", tag, all], old, (now: string[]) => (tag !== "th" && tag !== "en" && now.every((text, i) => text === old[i] || all[i]! > "2124-03-19") ? "persian-calendar" : undefined));
  }
  for (let i = 0; i < 2500; i++) {
    const now = c.random(2 ** 23) * 500_000 + c.random(500_000);
    const offset = c.one([0, 60, -300, 330, 345, 840, -720, -210, c.random(1500) - 720]);
    const there = now + offset * 60_000;
    if (there >= 0) c.add(["at", now, offset], new Date(there).toISOString().slice(0, 16));
    const day = new Date(Date.UTC(1 + c.random(4000), 0, 1) + c.random(366) * 86_400_000);
    if (day.getUTCFullYear() < 1000) continue;
    c.add(["coming", day.toISOString().slice(0, 10)], `today and the days after it, for your notes: ${c.some(14, (n) => c.frozen.kinds.dayOf(new Date(day.getTime() + n * 86_400_000))).join(", ")}. Aloud, say them as people do.`);
  }
  for (const text of ["2026-12-22", "2026-12-22T18:00", "2026-12-22T24:00", "2026-12-22T18:60", "2026-02-29", "2028-02-29", "", "2026-12-22 18:00", "2026-12-22T18:00:00", "26-12-22", "2026-12-22T", "2026-12-22T8:00", " 2026-12-22"]) {
    const right = /^\d{4}-\d{2}-\d{2}(T([01]\d|2[0-3]):[0-5]\d)?$/.test(text) && text !== "2026-02-29";
    c.add(["moment", text], right ? text : `today must be a date like "2026-12-22" or a date and time like "2026-12-22T18:00", but is "${text}"`);
  }

  /* Kinds */

  const examples: Readonly<Record<string, readonly string[]>> = {
    text: ["Anna", " Anna ", "", "\n", "a\nb", "\u00a0x\ufeff"],
    number: ["0", "7", "-5", "1250.5", "1250.50", "1,250.50", "1,5", "12,50", "1,250", "1,250,000", "1,25,000", "12,345,67", "007", "-0", "0.0", "-0.0", ".5", "5.", "1.2.3", "1e5", " 42 ", "١٢", "１２", "0.0000001", "123456789012345678",
      "999999999999999999999999", "0.1234567890123456789", "1,000.10", "-1,000", "+5", "1 000", "0,5", "0,500", "", "-", "1,,000", "12345678901234567890.5", "9007199254740993", "100000000000000", "0.000001"],
    digits: ["123456", "1 2 3 4 5 6", "123-456", "12345", "1234567", "12a456", "", "１２３４５６", "012345", "123 456"],
    yesNo: ["true", "false", "True", " FALSE ", "yes", "no", "", "truе", "ＴＲＵＥ"],
    date: ["2027-01-14", "Thu 2027-01-14", "Thursday, 2027-01-14", "thurs. 2027-01-14", "THU., 2027-01-14", "Fri 2027-01-14", "Th 2027-01-14", "2027-02-30", "2028-02-29", "2027-02-29", "2027-13-01", "2027-00-10", "2027-1-4", "14.01.2027",
      "2027-01-14T10:00", "0000-01-01", "0001-01-01", "0999-12-31", "1582-10-10", "1899-12-31", "9999-12-31", "Donnerstag 2027-01-14", "Thu  2027-01-14", "Thu,2027-01-14", " 2027-01-14\n", "Sun. 2027-01-10", "2100-02-29", "Mon-2027-01-11", "２０２７-01-14"],
    time: ["18:30", "8:05", "08:05", "0:00", "24:00", "23:59", "12:00", "12:5", "7", "6:30 PM", "18.30", " 9:15 ", "018:30", "1８:30", "00:00", "-1:00"],
    phone: ["+13125550100", "(312) 555-0100", "312 555 0100", "1 312 555 0100", "001 312 555 0100", "+1 312 555 010", "5550144", "+49 30 1234567", "030 1234567", "0049301234567", "+390212345", "02 1234567", "+39 02 1234567", "+0123456789", "+1", "+123",
      "+12345678901234567", "callerNumber", "", "+44 (0)20 7946 0000", "٠٥٠١٢٣٤٥٦٧", "312.555.0100", "+1312555010", "+131255501"],
    email: ["a@b.co", "anna.smith@example.com", " x@y.z ", "a@b", "a b@c.de", "a@@b.c", "a@b..c", "a@.b.c", "@b.c", "a@b.c.", "ü@müller.de", "a@b.c d", `${"x".repeat(249)}@b.co`, `${"x".repeat(250)}@b.co`, "a@b\u00a0.co"],
    oneOf: ["Garden", " garden ", "BAR", "bar", "", "Straße", "STRASSE", "İzmir", "izmir", "ΟΔΟΣ", "οδος", "ÉCOLE"],
  };
  const letters: Readonly<Record<string, string>> = { text: "ab \n", number: "0123456789,.- ", digits: "0123456789- a", yesNo: "truefalse ", date: "0123456789-Thu ,.", time: "0123456789: ", phone: "0123456789+()-. ", email: "ab@. é", oneOf: "gardenbr İI" };
  const mistyped = (text: string, pool: string): string => {
    const all = [...text];
    for (let k = c.random(3); k >= 0; k--) {
      const at = c.random(all.length + 1);
      if (c.random(3) === 0) all.splice(at, 1);
      else all.splice(at, c.random(2), c.one([...pool]));
    }
    return all.join("");
  };
  const kinds: Readonly<Record<string, readonly unknown[]>> = {
    text: ["text"], number: ["number"], digits: [{ digits: 6 }, { digits: 4 }, { digits: 12 }], yesNo: ["yesNo", { yesNo: ["it is faulty", "it is not faulty"] }, { yesNo: [{ en: "broken", es: "roto" }, { en: "fine", es: "bien" }] }],
    date: ["date", { date: "de-DE" }], time: ["time", { time: "de-DE" }], phone: ["phone", { phone: "+1" }, { phone: "+49" }, { phone: "+39" }, { phone: "+44" }], email: ["email"],
    oneOf: [{ oneOf: ["Garden", "bar", "Straße", "İzmir", "οδός", "ΟΔΟΣ", "École"] }, { oneOf: [] }],
  };
  const forms: Readonly<Record<string, unknown>> = { text: "Anna", number: 5.5, yesNo: true, date: "2026-12-26", time: "18:30", phone: "+13125550100", email: "a@b.co", digits: "123456", oneOf: "bar" };
  for (const [name, configs] of Object.entries(kinds)) for (const config of configs) {
    const old = c.frozen.kinds.kindOf(config);
    c.add(["hint", config], old.hint);
    c.add(["kind", config], config);
    c.add(["fault", config], null);
    // A value of the kind can be given at the start, but nothing that would have to be written differently first.
    for (const [other, value] of Object.entries(forms)) {
      const read = typeof value === "string" && !["number", "yesNo"].includes(name) ? old.read(value, undefined, "") : undefined;
      c.add(["accepts", config, value], name === "number" || name === "yesNo" ? name === other : read !== undefined && "value" in read && read.value === value);
    }
    for (const text of [...examples[name]!, ...c.some(name === "phone" ? 1500 : 2500, () => mistyped(c.one(examples[name]!), letters[name]!))]) {
      const language = c.one(["", "en", "es", "de"]);
      const quote = name !== "phone" || c.random(2) === 0 ? "" : c.one(["312 555 0100", "five", "555 0100", "030 1234567", "1 312 555 0100"]);
      const old_ = old.read(text, language || undefined, quote);
      const size = [...text].filter((letter) => /\d/.test(letter)).length;
      c.add(["value", config, language, text, quote], old_, (now) =>
        name === "number" && now?.problem === "it has more than 15 digits, which is too many for a number" && size > 15 ? "long-numbers"
          : name === "date" && text.includes("0000-") ? "year-zero"
            : name === "email" && text.length > 254 && [...text].length <= 254 ? "code-points" : undefined);
    }
  }
  for (const text of ["😀".repeat(125) + "@b.co"]) c.add(["value", "email", "", text, ""], c.frozen.kinds.kindOf("email").read(text), () => "code-points");
  for (const home of ["1", "+0", "+1234", "", "+", "+1a", "+049", "0049"]) {
    let why = "";
    try {
      c.frozen.kinds.phoneIn(home);
    } catch (e) {
      why = (e as Error).message.replace("decorum: ", "");
    }
    c.add(["fault", { phone: home }], why);
  }
  c.add(["fault", { date: "xx" }], `there's no locale "xx". Write it like de-DE`);
  c.add(["fault", { time: "de-DE" }], null);

  // Kinds that the frozen library doesn't have, and the answers of their code.
  c.add(["hint", "integer"], "a whole number in digits");
  for (const [text, expected] of [["7", { value: 7, text: "7" }], ["1,250", { value: 1250, text: "1250" }], ["-3", { value: -3, text: "-3" }], ["5.0", { value: 5, text: "5" }], ["5.5", { problem: "it has to be a whole number, without decimals" }],
    ["five", null], ["12345678901234567", { problem: "it has more than 15 digits, which is too many for a number" }]] as const) c.add(["value", "integer", "", text, ""], expected);
  c.add(["hint", { custom: "a colour" }], "a colour");
  c.add(["value", { custom: "a colour" }, "", "red", ""], "outside");
  for (const [given, expected] of [[{ value: { a: 1 }, text: "one" }, { value: { a: 1 }, text: "one" }], [{ problem: "no" }, { problem: "no" }], [null, null], [{ value: 1 }, null], [{ text: "x" }, null], ["x", null]] as const) c.add(["answer", given], expected);
}

/** All locales that this Node has data for. */
function locales(): string[] {
  const parts = (type: "region" | "script"): string[] => {
    const names = new Intl.DisplayNames(["en"], { type, fallback: "none" });
    const letters = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"];
    if (type === "region") return [...letters.flatMap((a) => letters.map((b) => a + b)), "001", "150", "419"].filter((x) => names.of(x) !== undefined);
    return ["Adlm", "Arab", "Beng", "Cans", "Cyrl", "Deva", "Hans", "Hant", "Latn", "Mong", "Mtei", "Olck", "Rohg", "Telu", "Tfng", "Vaii"];
  };
  const small = [..."abcdefghijklmnopqrstuvwxyz"];
  const languages = small.flatMap((a) => small.flatMap((b) => [a + b, ...small.map((c) => a + b + c)]));
  const known = languages.filter((l) => Intl.DateTimeFormat.supportedLocalesOf(l).length > 0 && new Intl.DateTimeFormat(l).resolvedOptions().locale === l);
  const has = (tag: string): boolean => new Intl.DateTimeFormat(tag).resolvedOptions().locale === tag;
  const [scripts, regions] = [parts("script"), parts("region")];
  return known.flatMap((l) => {
    const written = [l, ...scripts.map((s) => `${l}-${s}`).filter(has)];
    return written.flatMap((w) => [w, ...regions.map((r) => `${w}-${r}`).filter(has)]);
  });
}
