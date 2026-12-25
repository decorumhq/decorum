// Generated from core/ by `lake exe render`. Don't edit it.

/*
 * # Languages, and texts in several of them
 */

import { filterMap, has, mapSome, split, textLength, textTake, unreachable } from "../../prelude.ts";
import { textLower, textStrip } from "../text/tables.ts";
import { jsonAsText } from "../data/json.ts";
import type { Json } from "../data/json.ts";
import { localeNameTable, lineFor, localeOnlyLetters, localeUsual, localeTagOf, localeAbove } from "../values/locale.ts";

/** A text, or one for each language of the agent: `{ "en": "One moment.", "es": "Un momento." }`. */
export type Phrase =
  | { readonly kind: "same"; readonly text: string }
  | { readonly kind: "each"; readonly texts: readonly (readonly [string, string])[] };

/** The text for a language. If there is none, it's the first text. */
export function phraseTextIn(p: Phrase, language: string): string {
  if (p.kind === "same") {
    const text = p.text;
    return text;
  }
  if (p.kind === "each") {
    const texts = p.texts;
    return mapSome((texts.find((t) => t[0] === language) ?? null) ?? (texts[0] ?? null), (t) => t[1]) ?? "";
  }
  return unreachable();
}

/** Reads a text or an object with texts. Returns `null` for anything else, and if there is no text. */
export function phraseOfJson(json: Json): Phrase | null {
  switch (json.kind) {
    case "str": {
      const text = json.text;
      return { kind: "same", text };
    }
    case "obj": {
      const fields = json.fields;
      const texts = filterMap(fields, (x): readonly [string, string] | null => {
        const language = x[0];
        const text = x[1];
        return mapSome(jsonAsText(text), (text2): readonly [string, string] => [language, text2]);
      });
      return texts.length === 0 || texts.length !== fields.length ? null : { kind: "each", texts };
    }
    default: return null;
  }
}

/** The phrase as it's written in an agent. */
export function phraseJson(p: Phrase): Json {
  if (p.kind === "same") {
    const text = p.text;
    return { kind: "str", text };
  }
  if (p.kind === "each") {
    const texts = p.texts;
    return {
      kind: "obj",
      fields: texts.map((x): readonly [string, Json] => {
        const language = x[0];
        const text = x[1];
        return [language, { kind: "str", text }];
      })
    };
  }
  return unreachable();
}

/** The English names of scripts and regions. */
export const localePlaceTable: string = "001=world\n150=Europe\n419=Latin America\nAD=Andorra\nAE=United Arab Emirates\nAF=Afghanistan\nAG=Antigua & Barbuda\nAI=Anguilla\nAL=Albania\nAM=Armenia\nAO=Angola\nAR=Argentina\nAS=American Samoa\nAT=Austria\nAU=Australia\nAW=Aruba\nAX=Åland Islands\nAZ=Azerbaijan\nAdlm=Adlam\nArab=Arabic\nBA=Bosnia & Herzegovina\nBB=Barbados\nBD=Bangladesh\nBE=Belgium\nBF=Burkina Faso\nBG=Bulgaria\nBH=Bahrain\nBI=Burundi\nBJ=Benin\nBL=St. Barthélemy\nBM=Bermuda\nBN=Brunei\nBO=Bolivia\nBQ=Caribbean Netherlands\nBR=Brazil\nBS=Bahamas\nBT=Bhutan\nBW=Botswana\nBY=Belarus\nBZ=Belize\nBeng=Bangla\nCA=Canada\nCC=Cocos [Keeling] Islands\nCD=Congo - Kinshasa\nCF=Central African Republic\nCG=Congo - Brazzaville\nCH=Switzerland\nCI=Côte d’Ivoire\nCK=Cook Islands\nCL=Chile\nCM=Cameroon\nCN=China\nCO=Colombia\nCR=Costa Rica\nCU=Cuba\nCV=Cape Verde\nCW=Curaçao\nCX=Christmas Island\nCY=Cyprus\nCZ=Czechia\nCyrl=Cyrillic\nDE=Germany\nDG=Diego Garcia\nDJ=Djibouti\nDK=Denmark\nDM=Dominica\nDO=Dominican Republic\nDZ=Algeria\nDeva=Devanagari\nEA=Ceuta & Melilla\nEC=Ecuador\nEE=Estonia\nEG=Egypt\nEH=Western Sahara\nER=Eritrea\nES=Spain\nET=Ethiopia\nFI=Finland\nFJ=Fiji\nFK=Falkland Islands\nFM=Micronesia\nFO=Faroe Islands\nFR=France\nGA=Gabon\nGB=United Kingdom\nGD=Grenada\nGE=Georgia\nGF=French Guiana\nGG=Guernsey\nGH=Ghana\nGI=Gibraltar\nGL=Greenland\nGM=Gambia\nGN=Guinea\nGP=Guadeloupe\nGQ=Equatorial Guinea\nGR=Greece\nGS=South Georgia & South Sandwich Islands\nGT=Guatemala\nGU=Guam\nGW=Guinea-Bissau\nGY=Guyana\nGuru=Gurmukhi\nHK=Hong Kong SAR China\nHN=Honduras\nHR=Croatia\nHT=Haiti\nHU=Hungary\nHans=Simplified\nHant=Traditional\nIC=Canary Islands\nID=Indonesia\nIE=Ireland\nIL=Israel\nIM=Isle of Man\nIN=India\nIO=British Indian Ocean Territory\nIQ=Iraq\nIR=Iran\nIS=Iceland\nIT=Italy\nJE=Jersey\nJM=Jamaica\nJO=Jordan\nJP=Japan\nKE=Kenya\nKG=Kyrgyzstan\nKH=Cambodia\nKI=Kiribati\nKM=Comoros\nKN=St. Kitts & Nevis\nKP=North Korea\nKR=South Korea\nKW=Kuwait\nKY=Cayman Islands\nKZ=Kazakhstan\nLA=Laos\nLB=Lebanon\nLC=St. Lucia\nLI=Liechtenstein\nLK=Sri Lanka\nLR=Liberia\nLS=Lesotho\nLT=Lithuania\nLU=Luxembourg\nLV=Latvia\nLY=Libya\nLatn=Latin\nMA=Morocco\nMC=Monaco\nMD=Moldova\nME=Montenegro\nMF=St. Martin\nMG=Madagascar\nMH=Marshall Islands\nMK=North Macedonia\nML=Mali\nMM=Myanmar [Burma]\nMN=Mongolia\nMO=Macao SAR China\nMP=Northern Mariana Islands\nMQ=Martinique\nMR=Mauritania\nMS=Montserrat\nMT=Malta\nMU=Mauritius\nMV=Maldives\nMW=Malawi\nMX=Mexico\nMY=Malaysia\nMZ=Mozambique\nNA=Namibia\nNC=New Caledonia\nNE=Niger\nNF=Norfolk Island\nNG=Nigeria\nNI=Nicaragua\nNL=Netherlands\nNO=Norway\nNP=Nepal\nNR=Nauru\nNU=Niue\nNZ=New Zealand\nOM=Oman\nOlck=Ol Chiki\nOrya=Odia\nPA=Panama\nPE=Peru\nPF=French Polynesia\nPG=Papua New Guinea\nPH=Philippines\nPK=Pakistan\nPL=Poland\nPM=St. Pierre & Miquelon\nPN=Pitcairn Islands\nPR=Puerto Rico\nPS=Palestinian Territories\nPT=Portugal\nPW=Palau\nPY=Paraguay\nQA=Qatar\nRE=Réunion\nRO=Romania\nRS=Serbia\nRU=Russia\nRW=Rwanda\nSA=Saudi Arabia\nSB=Solomon Islands\nSC=Seychelles\nSD=Sudan\nSE=Sweden\nSG=Singapore\nSH=St. Helena\nSI=Slovenia\nSJ=Svalbard & Jan Mayen\nSK=Slovakia\nSL=Sierra Leone\nSM=San Marino\nSN=Senegal\nSO=Somalia\nSR=Suriname\nSS=South Sudan\nST=São Tomé & Príncipe\nSV=El Salvador\nSX=Sint Maarten\nSY=Syria\nSZ=Eswatini\nTC=Turks & Caicos Islands\nTD=Chad\nTG=Togo\nTH=Thailand\nTJ=Tajikistan\nTK=Tokelau\nTL=Timor-Leste\nTM=Turkmenistan\nTN=Tunisia\nTO=Tonga\nTR=Türkiye\nTT=Trinidad & Tobago\nTV=Tuvalu\nTW=Taiwan\nTZ=Tanzania\nTelu=Telugu\nTfng=Tifinagh\nUA=Ukraine\nUG=Uganda\nUM=U.S. Outlying Islands\nUS=United States\nUY=Uruguay\nUZ=Uzbekistan\nVA=Vatican City\nVC=St. Vincent & Grenadines\nVE=Venezuela\nVG=British Virgin Islands\nVI=U.S. Virgin Islands\nVN=Vietnam\nVU=Vanuatu\nVaii=Vai\nWF=Wallis & Futuna\nWS=Samoa\nXK=Kosovo\nYE=Yemen\nYT=Mayotte\nZA=South Africa\nZM=Zambia\nZW=Zimbabwe";

/** The names that belong to exactly this tag: the English one, and the one in the language itself. Both can be empty. */
function localeNames(tag: string): readonly [string, string] {
  const value = mapSome(lineFor(localeNameTable, tag, "="), (line) => split(line, "="));
  if (value !== null && value.length > 0 && value.slice(1).length > 0 &&
      value.slice(1).slice(1).length === 0) {
    const english = value[0]!;
    const own = value.slice(1)[0]!;
    return [english, own];
  }
  return ["", ""];
}

/** The English name with the script and the region behind it, such as `Spanish (Mexico)` for `es-MX`. */
function localePlaced(tag: string): string {
  const parts = split(tag, "-");
  const places = parts.slice(1).map((place) => lineFor(localePlaceTable, place, "=") ?? place);
  return `${localeNames((parts[0] ?? null) ?? "")[0]}${places.length === 0 ? "" : ` (${places.join(", ")})`}`;
}

/**
 * The English name of a language, for the model: `Spanish`, `Mexican Spanish`, `Spanish (Argentina)`. For a tag that isn't known, it's the
 * tag.
 */
export function languageName(language: string): string {
  const tag = localeUsual(language);
  if (tag === null) return language;
  const own = localeNames(tag)[0];
  return own === "" ? localePlaced(tag) : own;
}

/**
 * What people call a language, in small letters: in English, also as `Spanish (Mexico)`, and in the language itself. With `loosely`, it's the names without the region, such
 * as "Spanish" for `es-MX`.
 */
function namesOf(language: string, loosely: boolean): readonly string[] {
  const tag = localeTagOf(language) ?? language;
  const all: readonly string[] = loosely
    ? localeAbove(tag).flatMap((t) => [localeNames(t)[0], localeNames(t)[1]])
    : [
      languageName(language),
      localeNames(tag)[1],
      localeNames(language)[1],
      ...[language, ...localeAbove(tag)].filter((t) => has(t, "-")).map(localePlaced)
    ];
  return all.filter((name) => !(name === "")).map((name) => textLower(name));
}

/**
 * Finds the entry of `languages` for a tag like `es` or `es-MX`, or for the name of a language, in English or in the language itself.
 * Returns `null` if there is none.
 */
export function among(languages: readonly string[], written: string): string | null {
  const wanted = split(textLower(textStrip(written)), "_").join("-");
  if (wanted === "") return null;
  const base: (a0: string) => string = (tag) => (split(textLower(tag), "-")[0] ?? null) ?? "";
  const isTag = localeOnlyLetters(base(wanted), 2) || localeOnlyLetters(base(wanted), 3);
  const bare = split(split(wanted, "（").join("("), " (").join("(");
  const isName: (a0: string) => boolean = (name) => wanted === name ||
      textTake(textLength(name) + 1, bare) === `${split(name, " (").join("(")}(`;
  return ((languages.find((l) => textLower(l) === wanted) ?? null) ??
  (isTag ? languages.find((l) => base(l) === base(wanted)) ?? null : null)) ??
  ((languages.find((l) => namesOf(l, false).includes(wanted)) ?? null) ??
  (languages.find((l) => namesOf(l, true).some(isName)) ?? null));
}
