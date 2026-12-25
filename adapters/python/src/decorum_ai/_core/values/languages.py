# Generated from core/ by `lake exe render`. Don't edit it.

"""# Languages, and texts in several of them"""

from __future__ import annotations

from dataclasses import dataclass
from typing import TypeAlias

from ..._prelude import filter_map, first, has, or_else, split
from ..text.tables import text_lower, text_strip
from ..data.json import Json, JsonObj, JsonStr, json_as_text
from ..values.locale import (
    LOCALE_NAME_TABLE,
    line_for,
    locale_above,
    locale_only_letters,
    locale_tag_of,
    locale_usual,
)


@dataclass(frozen=True, slots=True, kw_only=True)
class PhraseSame:
    text: str


@dataclass(frozen=True, slots=True, kw_only=True)
class PhraseEach:
    texts: tuple[tuple[str, str], ...]


# A text, or one for each language of the agent: `{ "en": "One moment.", "es": "Un momento." }`.
Phrase: TypeAlias = PhraseSame | PhraseEach


def phrase_text_in(p: Phrase, language: str) -> str:
    """The text for a language. If there is none, it's the first text."""
    return (
        p.text
        if isinstance(p, PhraseSame)
        else t[1]
        if (t := or_else(next((t2 for t2 in p.texts if t2[0] == language), None), first(p.texts)))
        is not None
        else ""
    )


def phrase_of_json(json: Json) -> Phrase | None:
    """Reads a text or an object with texts. Returns `None` for anything else, and if there is no text."""
    match json:
        case JsonStr(text=text):
            return PhraseSame(text=text)
        case JsonObj(fields=fields):

            def each(x: tuple[str, Json]) -> tuple[str, str] | None:
                language = x[0]
                text2 = x[1]
                return (language, text3) if (text3 := json_as_text(text2)) is not None else None

            texts = filter_map(fields, each)
            return None if not texts or len(texts) != len(fields) else PhraseEach(texts=texts)
        case _:
            return None


def phrase_json(p: Phrase) -> Json:
    """The phrase as it's written in an agent."""
    if isinstance(p, PhraseSame):
        return JsonStr(text=p.text)

    def each(x: tuple[str, str]) -> tuple[str, Json]:
        language = x[0]
        text2 = x[1]
        return (language, JsonStr(text=text2))

    return JsonObj(fields=tuple(map(each, p.texts)))


# The English names of scripts and regions.
LOCALE_PLACE_TABLE: str = "001=world\n150=Europe\n419=Latin America\nAD=Andorra\nAE=United Arab Emirates\nAF=Afghanistan\nAG=Antigua & Barbuda\nAI=Anguilla\nAL=Albania\nAM=Armenia\nAO=Angola\nAR=Argentina\nAS=American Samoa\nAT=Austria\nAU=Australia\nAW=Aruba\nAX=Åland Islands\nAZ=Azerbaijan\nAdlm=Adlam\nArab=Arabic\nBA=Bosnia & Herzegovina\nBB=Barbados\nBD=Bangladesh\nBE=Belgium\nBF=Burkina Faso\nBG=Bulgaria\nBH=Bahrain\nBI=Burundi\nBJ=Benin\nBL=St. Barthélemy\nBM=Bermuda\nBN=Brunei\nBO=Bolivia\nBQ=Caribbean Netherlands\nBR=Brazil\nBS=Bahamas\nBT=Bhutan\nBW=Botswana\nBY=Belarus\nBZ=Belize\nBeng=Bangla\nCA=Canada\nCC=Cocos [Keeling] Islands\nCD=Congo - Kinshasa\nCF=Central African Republic\nCG=Congo - Brazzaville\nCH=Switzerland\nCI=Côte d’Ivoire\nCK=Cook Islands\nCL=Chile\nCM=Cameroon\nCN=China\nCO=Colombia\nCR=Costa Rica\nCU=Cuba\nCV=Cape Verde\nCW=Curaçao\nCX=Christmas Island\nCY=Cyprus\nCZ=Czechia\nCyrl=Cyrillic\nDE=Germany\nDG=Diego Garcia\nDJ=Djibouti\nDK=Denmark\nDM=Dominica\nDO=Dominican Republic\nDZ=Algeria\nDeva=Devanagari\nEA=Ceuta & Melilla\nEC=Ecuador\nEE=Estonia\nEG=Egypt\nEH=Western Sahara\nER=Eritrea\nES=Spain\nET=Ethiopia\nFI=Finland\nFJ=Fiji\nFK=Falkland Islands\nFM=Micronesia\nFO=Faroe Islands\nFR=France\nGA=Gabon\nGB=United Kingdom\nGD=Grenada\nGE=Georgia\nGF=French Guiana\nGG=Guernsey\nGH=Ghana\nGI=Gibraltar\nGL=Greenland\nGM=Gambia\nGN=Guinea\nGP=Guadeloupe\nGQ=Equatorial Guinea\nGR=Greece\nGS=South Georgia & South Sandwich Islands\nGT=Guatemala\nGU=Guam\nGW=Guinea-Bissau\nGY=Guyana\nGuru=Gurmukhi\nHK=Hong Kong SAR China\nHN=Honduras\nHR=Croatia\nHT=Haiti\nHU=Hungary\nHans=Simplified\nHant=Traditional\nIC=Canary Islands\nID=Indonesia\nIE=Ireland\nIL=Israel\nIM=Isle of Man\nIN=India\nIO=British Indian Ocean Territory\nIQ=Iraq\nIR=Iran\nIS=Iceland\nIT=Italy\nJE=Jersey\nJM=Jamaica\nJO=Jordan\nJP=Japan\nKE=Kenya\nKG=Kyrgyzstan\nKH=Cambodia\nKI=Kiribati\nKM=Comoros\nKN=St. Kitts & Nevis\nKP=North Korea\nKR=South Korea\nKW=Kuwait\nKY=Cayman Islands\nKZ=Kazakhstan\nLA=Laos\nLB=Lebanon\nLC=St. Lucia\nLI=Liechtenstein\nLK=Sri Lanka\nLR=Liberia\nLS=Lesotho\nLT=Lithuania\nLU=Luxembourg\nLV=Latvia\nLY=Libya\nLatn=Latin\nMA=Morocco\nMC=Monaco\nMD=Moldova\nME=Montenegro\nMF=St. Martin\nMG=Madagascar\nMH=Marshall Islands\nMK=North Macedonia\nML=Mali\nMM=Myanmar [Burma]\nMN=Mongolia\nMO=Macao SAR China\nMP=Northern Mariana Islands\nMQ=Martinique\nMR=Mauritania\nMS=Montserrat\nMT=Malta\nMU=Mauritius\nMV=Maldives\nMW=Malawi\nMX=Mexico\nMY=Malaysia\nMZ=Mozambique\nNA=Namibia\nNC=New Caledonia\nNE=Niger\nNF=Norfolk Island\nNG=Nigeria\nNI=Nicaragua\nNL=Netherlands\nNO=Norway\nNP=Nepal\nNR=Nauru\nNU=Niue\nNZ=New Zealand\nOM=Oman\nOlck=Ol Chiki\nOrya=Odia\nPA=Panama\nPE=Peru\nPF=French Polynesia\nPG=Papua New Guinea\nPH=Philippines\nPK=Pakistan\nPL=Poland\nPM=St. Pierre & Miquelon\nPN=Pitcairn Islands\nPR=Puerto Rico\nPS=Palestinian Territories\nPT=Portugal\nPW=Palau\nPY=Paraguay\nQA=Qatar\nRE=Réunion\nRO=Romania\nRS=Serbia\nRU=Russia\nRW=Rwanda\nSA=Saudi Arabia\nSB=Solomon Islands\nSC=Seychelles\nSD=Sudan\nSE=Sweden\nSG=Singapore\nSH=St. Helena\nSI=Slovenia\nSJ=Svalbard & Jan Mayen\nSK=Slovakia\nSL=Sierra Leone\nSM=San Marino\nSN=Senegal\nSO=Somalia\nSR=Suriname\nSS=South Sudan\nST=São Tomé & Príncipe\nSV=El Salvador\nSX=Sint Maarten\nSY=Syria\nSZ=Eswatini\nTC=Turks & Caicos Islands\nTD=Chad\nTG=Togo\nTH=Thailand\nTJ=Tajikistan\nTK=Tokelau\nTL=Timor-Leste\nTM=Turkmenistan\nTN=Tunisia\nTO=Tonga\nTR=Türkiye\nTT=Trinidad & Tobago\nTV=Tuvalu\nTW=Taiwan\nTZ=Tanzania\nTelu=Telugu\nTfng=Tifinagh\nUA=Ukraine\nUG=Uganda\nUM=U.S. Outlying Islands\nUS=United States\nUY=Uruguay\nUZ=Uzbekistan\nVA=Vatican City\nVC=St. Vincent & Grenadines\nVE=Venezuela\nVG=British Virgin Islands\nVI=U.S. Virgin Islands\nVN=Vietnam\nVU=Vanuatu\nVaii=Vai\nWF=Wallis & Futuna\nWS=Samoa\nXK=Kosovo\nYE=Yemen\nYT=Mayotte\nZA=South Africa\nZM=Zambia\nZW=Zimbabwe"


def locale_names(tag: str) -> tuple[str, str]:
    """The names that belong to exactly this tag: the English one, and the one in the language itself. Both can be empty."""
    value = (
        split(line, "=") if (line := line_for(LOCALE_NAME_TABLE, tag, "=")) is not None else None
    )
    if value is not None and value and value[1:] and not value[1:][1:]:
        return (value[0], value[1:][0])
    return ("", "")


def locale_placed(tag: str) -> str:
    """The English name with the script and the region behind it, such as `Spanish (Mexico)` for `es-MX`."""
    parts = split(tag, "-")
    places = tuple(or_else(line_for(LOCALE_PLACE_TABLE, place, "="), place) for place in parts[1:])
    return locale_names(or_else(first(parts), ""))[0] + (
        " (" + ", ".join(places) + ")" if places else ""
    )


def language_name(language: str) -> str:
    """The English name of a language, for the model: `Spanish`, `Mexican Spanish`, `Spanish (Argentina)`. For a tag that isn't known, it's the
    tag.
    """
    value = locale_usual(language)
    if value is None:
        return language
    own = locale_names(value)[0]
    return own if own else locale_placed(value)


def names_of(language: str, loosely: bool) -> tuple[str, ...]:
    """What people call a language, in small letters: in English, also as `Spanish (Mexico)`, and in the language itself. With `loosely`, it's the names without the region, such
    as "Spanish" for `es-MX`.
    """
    tag = or_else(locale_tag_of(language), language)
    all_: tuple[str, ...] = (
        tuple(part for t in locale_above(tag) for part in (locale_names(t)[0], locale_names(t)[1]))
        if loosely
        else (
            language_name(language),
            locale_names(tag)[1],
            locale_names(language)[1],
            *tuple(
                map(locale_placed, tuple(t for t in (language, *locale_above(tag)) if has(t, "-")))
            ),
        )
    )
    return tuple(text_lower(name) for name in all_ if name)


def among(languages: tuple[str, ...], written: str) -> str | None:
    """Finds the entry of `languages` for a tag like `es` or `es-MX`, or for the name of a language, in English or in the language itself.
    Returns `None` if there is none.
    """
    wanted = "-".join(split(text_lower(text_strip(written)), "_"))
    if not wanted:
        return None

    def base(tag: str) -> str:
        return or_else(first(split(text_lower(tag), "-")), "")

    is_tag = locale_only_letters(base(wanted), 2) or locale_only_letters(base(wanted), 3)
    bare = "(".join(split("(".join(split(wanted, "（")), " ("))

    def is_name(name: str) -> bool:
        return wanted == name or bare[: len(name) + 1] == "(".join(split(name, " (")) + "("

    return or_else(
        or_else(
            next((l for l in languages if text_lower(l) == wanted), None),
            next((l for l in languages if base(l) == base(wanted)), None) if is_tag else None,
        ),
        or_else(
            next((l for l in languages if wanted in names_of(l, False)), None),
            next((l for l in languages if any(map(is_name, names_of(l, True)))), None),
        ),
    )
