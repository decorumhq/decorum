import { said as corpus } from "./corpus.ts";
import { cases, type Part } from "./lines.ts";
import type { Random } from "./random.ts";

/* Words, quotes and sentences, and the names of languages. */

export const text: Part = {
  table: ({ core, languages: { among, languageName, wordsIn }, text: { oneLine, plain, Sentences, upTo } }) => ({
    "text.plain": ({ texts }) => texts.map(plain),
    "text.oneLine": ({ texts }) => texts.map(oneLine),
    /** Whether the user has said each quote, over all the texts together. */
    "text.quoted": ({ said, quotes }) => {
      const talk = said.map((one: string, id: number) => core.makeTurn({ id, who: "person", text: one, plain: plain(one) }));
      return quotes.map((quote: string) => core.quoted(talk, 0, plain(quote)));
    },
    "text.upTo": ({ text, heard }) => heard.map((one: string) => upTo(text, one)),
    /** One list of sentences for each piece of the stream, and one for its end. */
    "text.sentences": ({ pieces }) => {
      const sentences = new Sentences();
      return [...pieces.map((piece: string) => sentences.push(piece)), sentences.end()];
    },
    "language.name": ({ languages }) => languages.map(languageName),
    "language.find": ({ languages, written }) => written.map((one: string | null) => among(languages, one ?? undefined) ?? null),
    "language.words": ({ words, languages }) => languages.map((language: string | null) => wordsIn(words, language ?? undefined)),
  }),

  cases(_, r, much) {
    const talks = Object.entries(corpus).map(([language, slots]) => [language, Array.from({ length: much === 1 ? 2 : 3 * much }, (_, i) => fill(slots, i, r))] as const);
    const everything = talks.flatMap(([, all]) => all.map(({ text }) => text));
    return [
      ...cases("text.plain", [{ texts: odd }, { texts: everySpace.map((space) => `a${space}b`) }, ...talks.map(([, all]) => ({ texts: all.map(({ text }) => text) }))]),
      ...cases("text.plain", Array.from({ length: much === 1 ? 2 : 40 }, () => ({ texts: Array.from({ length: 40 }, () => jumbled(r)) }))),
      ...cases("text.oneLine", [{ texts: [...odd, ...everySpace.map((space) => `${space}a${space}${space}b${space}`)] }]),
      ...cases("text.quoted", talks.flatMap(([, all]) => all.map(({ text, quotes }) => ({ said: [text], quotes: [...quotes, ...wrongQuotes(text, quotes, r)] })))),
      ...cases("text.quoted", overSeveral),
      ...cases("text.upTo", heard(everything, r, much)),
      ...cases("text.sentences", streams(everything, r, much)),
      ...cases("language.name", [{ languages: tags }]),
      ...cases("language.find", lists.map((languages) => ({ languages, written: [...tags, ...namesOfLanguages, null] }))),
      ...cases("language.words", [{ words: "One.", languages: ["en", "", null] }, ...[{ en: "One.", es: "Uno." }, { es: "Uno." }, {}, { "": "None." }, { en: "", es: "Uno." }, { "es-MX": "Uno." }].map((words) => ({ words, languages: ["en", "es", "es-MX", "de", "toString", "", null] }))]),
    ];
  },
};

function fill({ t, ...slots }: Readonly<Record<string, readonly string[]>>, i: number, r: Random) {
  const quotes: string[] = [];
  const text = t![i % t!.length]!.replaceAll(/\{(\w+)\}/g, (_, slot: string) => {
    const one = r.one(slots[slot] ?? slots[slot.replace(/2$/, "")]!);
    quotes.push(one);
    return one;
  });
  return { text, quotes };
}

/** Quotes that a model might write although the user has said something else, or has said it differently. */
function wrongQuotes(text: string, quotes: readonly string[], r: Random): string[] {
  const letters = [...text];
  const from = r.below(letters.length), to = from + 1 + r.below(letters.length - from);
  const [one = text] = quotes;
  return [letters.slice(from, to).join(""), one.toUpperCase(), `${one}!`, [...one].slice(0, -1).join(""), `${one} ${one}`, [...one].slice(1).join(""), text, `${text} x`, one.normalize("NFD")];
}

/** All characters that some language takes for a space, and a few that look like one. */
const everySpace = [..." \t\n\u000b\f\r\u001c\u0085\u00a0\u1680\u180e\u2000\u2002\u2003\u2007\u2009\u200a\u200b\u200c\u200d\u2028\u2029\u202f\u205f\u2060\u3000\ufeff"];

const odd = [
  "", " ", "?", "👍", "👍🏽 👍", "…", "Hello, World!", "don't", "don’t", "‘quoted’", "o'neil's", "'tis", "rock 'n' roll", "x-ray", "e-mail", "a_b", "a.b", "a. b", "3.14", "3,14", "1,000,000.50", "1.", "$5", "5%", "50€", "№ 5", "C++", "C#", "AT&T", "R & D", "a/b", "www.example.com", "anna.smith@example.com", "https://example.com/a?b=c", "10:30", "10:30am",
  "3 p.m.", "Dr. No", "U.S.A.", "ﬁnal", "ＡＢＣ １２３", "½", "x²", "H₂O", "①②", "Ⅳ", "İstanbul", "ISTANBUL", "ıI", "STRASSE", "Straße", "ẞ", "ΟΔΟΣ", "ΣΑΣ Σ", "ΑΣ1", "Σ.", "ά", "a\u0301", "á", "e\u0301\u0302", "क्षि", "ศุกร์", "金曜日", "ひらがなカタカナ漢字", "ｶﾀｶﾅ", "안녕하세요", "가", "가", "שָׁלוֹם", "צה״ל", "ג'", "مُحَمَّد", "ـــ", "سه‌شنبه", "٣:٣٠", "۱۰", "५", "ภาษาไทย ง่าย", "ລາວ", "ខ្មែរ", "မြန်မာ",
  "👨‍👩‍👧", "👨‍👩‍👧 family", "🇩🇪🇫🇷", "🇩", "1️⃣", "#️⃣", "❤️", "☎ 555", "→", "—", "a—b", "a–b", "a‐b", "a‑b", "\u00ada", "a\u00adb", "a\u200bb", "a\u200db", "\ufeffa", "a\u2060b", "\u202eabc", "\u0000", "a\u0000b", "\u001b[0m", "ǆ ǅ Ǆ", "ŉ", "ǰ", "ᾳ", "ᾼ", "Ω Ω", "K K", "Å Å Å", "㎏", "㍿", "ﷺ", "︎", "a\u0338", "𝐇𝐞𝐥𝐥𝐨", "𝟏𝟐", "𐐀𐐨", "🅰", "¿Qué?", "¡Hola!", "«oui»", "„ja“", "„Ja“, sagte er.", "l'hôtel", "aujourd’hui", "d'", "'", "''", "’", "a'b'c", "a’’b", "a\"b", "__init__", "_", "__", "1_000", "a:b", "ä:b", "EU:n", "a·b", "l·l", "a․b", "a﹒b", "1;2", "1٫5", "1٬000", "x".repeat(200),
];

const letters = [
  ..."aZé1٣五あアｱ가ก ’'\".,:;!?-_/&@#$%()\n", "\u0301", "\u200d", "\u00ad", "\ufe0f", "👍", "🏽", "🇩", "🇪", "…", "。", "؟", "ा", "ั", "\u200b", "İ", "Σ", "ß", "ﬁ", "½", "।", "\u05f4", "א",
];
/** Letters and signs of many scripts in any order. The rules for words and sentences meet there in ways that no text has. */
const jumbled = (r: Random): string => Array.from({ length: 1 + r.below(9) }, () => r.one(letters)).join("");

const overSeveral = [
  { said: ["Oak Street", "5"], quotes: ["Oak Street 5", "5 Oak Street", "street 5", "oak  street", "Street, 5", "eet 5", ""] },
  { said: ["", "Yes", "?", "👍", "no."], quotes: ["yes no", "yes ? 👍 no", "👍", "?", "yes", "👍 no"] },
  { said: ["金曜", "日の3時"], quotes: ["金曜日", "金曜 日", "3時"] },
  { said: [], quotes: ["", "x"] },
  { said: ["Is 1,250.50 right, or 1250.50?"], quotes: ["1,250.50", "1250.50", "1,250", "1", "1250.5", "250.50"] },
  { said: ["I'm Anna, anna@example.com, on +1 312 555 0100."], quotes: ["anna@example.com", "Anna", "example.com", "312 555 0100", "+1 312 555 0100", "(312) 555-0100", "3125550100", "i'm", "I’m", "m Anna"] },
  { said: ["DIE STRASSE", "die Straße"], quotes: ["die strasse", "die straße", "DIE STRASSE die", "STRAẞE"] },
];

/** What someone may have heard of a text, as a speech provider reports it. */
function heard(all: readonly string[], r: Random, much: number): object[] {
  const reports = (text: string): string[] => {
    const letters = [...text];
    const some = letters.slice(0, r.below(letters.length + 1)).join("");
    return ["", text, some, some.trim(), some.replaceAll(/\s+/g, " "), some.replaceAll(/[\s\p{Extended_Pictographic}]/gu, ""), some.normalize("NFD"), `${some}x`, some.toLowerCase(), letters.slice(1).join("")];
  };
  const fixed = [
    { text: "That's 1200 euros.", heard: ["That's twelve hundred", "That's 1", "That's 12", "Thats", "that's", "That's 1200 euros", "That's 1200 euros. And more."] },
    { text: "Great 👍 see you!", heard: ["Great", "Great see", "Great 👍", "Great 👍 s", "Greatsee you!", "Great 👍🏽 see you!"] },
    { text: "👨‍👩‍👧 Hi 🇩🇪!", heard: ["Hi", "👨‍👩‍👧", "Hi!", "Hi 🇩🇪", "H"] },
    { text: "1️⃣ first, 2️⃣ second", heard: ["1 first", "1️⃣ first, 2", "1 first, 2 second", "first"] },
    { text: "Ça va ? Très\u00a0bien.", heard: ["C\u0327a va ? Tre\u0300s", "Ça va? Très bien.", "Ca va", "Ça va ?"] },
    { text: "e\u0301te\u0301", heard: ["ét", "été", "e", "e\u0301t"] },
    { text: "नमस्ते जी", heard: ["नम", "नमस्", "नमस्ते", "नमस्ते ज"] },
    { text: "한국어", heard: ["한", "한국", "한국"] },
    { text: "a\u200bb\u00adc", heard: ["ab", "abc", "a\u200bb"] },
    { text: "", heard: ["", "x"] }, { text: "  ", heard: ["", "x"] }, { text: "👍", heard: ["", "👍", "x"] },
  ];
  return [...fixed, ...r.some(all, much === 1 ? 0.25 : 0.5).map((text) => ({ text, heard: reports(text) }))];
}

/** Texts as they come from a model, piece by piece. Where the pieces end can change where a sentence ends. */
function streams(all: readonly string[], r: Random, much: number): object[] {
  const cut = (text: string, most: number): string[] => {
    const letters = [...text];
    const pieces: string[] = [];
    while (letters.length > 0) pieces.push(letters.splice(0, 1 + r.below(most)).join(""));
    return pieces;
  };
  const texts = [
    "Hello. How are you? I'm fine!", "Dr. Smith is in. He's here at 3 p.m. today. Mr. X isn't.", "It costs $1.50. Or 1.250,50 €.", "One moment…  Let me see... Ok.", "First\n\nSecond\n- a\n- b\n\n\nThird.", "\n\nHello.\n", "Yes.No.Maybe", "\"Really?\" she said. \"Yes.\"", "Wait!!! What?! Ok.", "こんにちは。元気ですか？はい！",
    "你好。好的。", "नमस्ते। कैसे हैं?", "مرحبا. كيف حالك؟ جيد.", "See example.com. Or a.b.c.", "1. One 2. Two", "1. One\n2. Two\n", "(It's closed.) We open at 9.", "U.S. law. The U.S. Then", " ", "", "a", ".", "...", "Hm. 👍 Ok. 👍", "Sie kommt am 5. Mai. Um 10 Uhr.", "z. B. morgen. Oder?", "He said “no.” Then he left.", "End. ", "End.  \n Next", "A.\u00a0B.", "Ok.\r\nNext\rLast\u2028x\u2029y", "Hi\u0085there",
  ];
  const some = [...texts, ...Array.from({ length: 20 * much }, () => Array.from({ length: 1 + r.below(3) }, () => r.one(all)).join(r.one([" ", " ", "\n", "\n\n", ""])))];
  return [
    ...texts.map((text) => ({ pieces: text === "" ? [] : [text] })), ...texts.slice(0, 20).map((text) => ({ pieces: [...text] })), { pieces: ["", "a. ", "", "B"] },
    ...some.map((text) => ({ pieces: cut(text, r.one([3, 8, 30])) })), ...Array.from({ length: 10 * much }, () => ({ pieces: Array.from({ length: 3 }, () => jumbled(r)) })),
  ];
}

const tags = [
  "en", "es", "de", "fr", "it", "pt", "nl", "pl", "ru", "uk", "tr", "ar", "he", "fa", "hi", "bn", "ta", "ja", "ko", "zh", "th", "vi", "sv", "da", "nb", "nn", "no", "fi", "hu", "cs", "sk", "ro", "bg", "el", "hr", "sr", "sl", "lt", "lv", "et", "id", "ms", "sw", "ca", "eu", "gl", "cy", "ga", "is", "mt", "yue", "cmn", "gsw", "fil", "tl", "iw", "mo", "sh",
  "en-US", "en-GB", "en-AU", "en-CA", "en-IN", "es-ES", "es-MX", "es-419", "es-AR", "de-DE", "de-AT", "de-CH", "fr-CA", "fr-CH", "fr-FR", "pt-BR", "pt-PT", "nl-BE", "zh-Hans", "zh-Hant", "zh-CN", "zh-TW", "zh-HK", "zh-Hant-HK", "sr-Latn", "sr-Cyrl", "ar-EG", "ar-001", "fa-AF", "ro-MD", "sw-CD",
  "EN", "En-us", "en_US", "es_mx", "pt_PT", "zh_hant", "de-de", " en ", "en-", "e", "", " ", "xx", "xxx", "xx-YY", "en-ZZ", "english", "en-US-u-hc-h23", "de-1996", "x-klingon", "i-klingon", "tlh", "root", "und", "en-us-us", "123", "en.US", "eng", "spa", "deu", "ger",
];
const namesOfLanguages = [
  "English", "english", "ENGLISH ", "Spanish", "español", "Español", "espanol", "German", "Deutsch", "deutsch", "French", "français", "Französisch", "Mexican Spanish", "español de México", "español (México)", "American English", "US English", "British English", "Portuguese", "português", "Brazilian Portuguese", "português (Brasil)", "Chinese", "中文", "简体中文",
  "Simplified Chinese", "Traditional Chinese", "Japanese", "日本語", "Arabic", "العربية", "Russian", "русский", "РУССКИЙ", "Turkish", "Türkçe", "TÜRKÇE", "Klingon", "Swiss High German", "Schweizer Hochdeutsch", "Austrian German", "eng lish", "Span", "true", "en or es", "es, en", "Norwegian", "norsk", "Hebrew", "עברית",
];
const lists = [["en", "es"], ["es", "en"], ["en-US", "es-MX"], ["es-MX", "es-ES", "es"], ["de", "de-AT", "de-CH", "fr"], ["zh-Hans", "zh-Hant", "ja", "ko"], ["pt-BR", "pt-PT"], ["ar", "he", "ru", "tr"], ["EN", "Es-mx"], ["nb", "no", "sv"], ["iw", "tl"], ["xx", "english"], [], ["en"]];
