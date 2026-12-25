// Generated from core/ by `lake exe render`. Don't edit it.

#include "core/values_languages.hpp"

#include "core/text_tables.hpp"
#include "core/data_json.hpp"
#include "core/values_locale.hpp"

namespace decorum::core {

std::string phrase_text_in(const Phrase& p, const std::string& language) {
  if (prelude::is<Phrase::Same>(p)) {
    const std::string& text = prelude::as<Phrase::Same>(p).text;
    return text;
  }
  if (prelude::is<Phrase::Each>(p)) {
    const List<std::pair<std::string, std::string>>& texts = prelude::as<Phrase::Each>(p).texts;
    return prelude::map_some(
      prelude::either(
        prelude::find(
          texts,
          [&](const std::pair<std::string, std::string>& t) { return t.first == language; }
        ),
        [&] { return prelude::first(texts); }
      ),
      [&](const std::pair<std::string, std::string>& t) -> std::string { return t.second; }
    ).value_or("");
  }
  prelude::unreachable();
}

DECORUM_APART std::optional<Phrase> phrase_of_json(const Json_& json) {
  if (const auto* it = prelude::get<Json_::Str>(json)) {
    const std::string& text = it->text;
    return std::optional<Phrase>(Phrase{Phrase::Same{.text = text}});
  } else if (const auto* it = prelude::get<Json_::Obj>(json)) {
    const List<std::pair<std::string, Json_>>& fields = it->fields;
    List<std::pair<std::string, std::string>> texts = prelude::filter_map(
      fields,
      [&](const std::pair<std::string, Json_>& x) -> std::optional<std::pair<std::string, std::string>> {
        const std::string& language = x.first;
        const Json_& text = x.second;
        return prelude::map_some(
          json_as_text(text),
          [&](const std::string& text2) -> std::pair<std::string, std::string> {
            return std::pair<std::string, std::string>{language, text2};
          }
        );
      }
    );
    return texts.empty() || prelude::size(texts) != prelude::size(fields)
      ? std::optional<Phrase>()
      : std::optional<Phrase>(Phrase{Phrase::Each{.texts = texts}});
  } else {
    return std::optional<Phrase>();
  }
}

DECORUM_APART Json_ phrase_json(const Phrase& p) {
  if (prelude::is<Phrase::Same>(p)) {
    const std::string& text = prelude::as<Phrase::Same>(p).text;
    return Json_{Json_::Str{.text = text}};
  }
  if (prelude::is<Phrase::Each>(p)) {
    const List<std::pair<std::string, std::string>>& texts = prelude::as<Phrase::Each>(p).texts;
    return Json_{Json_::Obj{
      .fields = prelude::map(
        texts,
        [&](const std::pair<std::string, std::string>& x) -> std::pair<std::string, Json_> {
          const std::string& language = x.first;
          const std::string& text = x.second;
          return std::pair<std::string, Json_>{language, Json_{Json_::Str{.text = text}}};
        }
      )
    }};
  }
  prelude::unreachable();
}

const std::string& locale_place_table() {
  static const std::string it = "001=world\n150=Europe\n419=Latin America\nAD=Andorra\nAE=United Arab Emirates\nAF=Afghanistan\nAG=Antigua & Barbuda\nAI=Anguilla\nAL=Albania\nAM=Armenia\nAO=Angola\nAR=Argentina\nAS=American Samoa\nAT=Austria\nAU=Australia\nAW=Aruba\nAX=Åland Islands\nAZ=Azerbaijan\nAdlm=Adlam\nArab=Arabic\nBA=Bosnia & Herzegovina\nBB=Barbados\nBD=Bangladesh\nBE=Belgium\nBF=Burkina Faso\nBG=Bulgaria\nBH=Bahrain\nBI=Burundi\nBJ=Benin\nBL=St. Barthélemy\nBM=Bermuda\nBN=Brunei\nBO=Bolivia\nBQ=Caribbean Netherlands\nBR=Brazil\nBS=Bahamas\nBT=Bhutan\nBW=Botswana\nBY=Belarus\nBZ=Belize\nBeng=Bangla\nCA=Canada\nCC=Cocos [Keeling] Islands\nCD=Congo - Kinshasa\nCF=Central African Republic\nCG=Congo - Brazzaville\nCH=Switzerland\nCI=Côte d’Ivoire\nCK=Cook Islands\nCL=Chile\nCM=Cameroon\nCN=China\nCO=Colombia\nCR=Costa Rica\nCU=Cuba\nCV=Cape Verde\nCW=Curaçao\nCX=Christmas Island\nCY=Cyprus\nCZ=Czechia\nCyrl=Cyrillic\nDE=Germany\nDG=Diego Garcia\nDJ=Djibouti\nDK=Denmark\nDM=Dominica\nDO=Dominican Republic\nDZ=Algeria\nDeva=Devanagari\nEA=Ceuta & Melilla\nEC=Ecuador\nEE=Estonia\nEG=Egypt\nEH=Western Sahara\nER=Eritrea\nES=Spain\nET=Ethiopia\nFI=Finland\nFJ=Fiji\nFK=Falkland Islands\nFM=Micronesia\nFO=Faroe Islands\nFR=France\nGA=Gabon\nGB=United Kingdom\nGD=Grenada\nGE=Georgia\nGF=French Guiana\nGG=Guernsey\nGH=Ghana\nGI=Gibraltar\nGL=Greenland\nGM=Gambia\nGN=Guinea\nGP=Guadeloupe\nGQ=Equatorial Guinea\nGR=Greece\nGS=South Georgia & South Sandwich Islands\nGT=Guatemala\nGU=Guam\nGW=Guinea-Bissau\nGY=Guyana\nGuru=Gurmukhi\nHK=Hong Kong SAR China\nHN=Honduras\nHR=Croatia\nHT=Haiti\nHU=Hungary\nHans=Simplified\nHant=Traditional\nIC=Canary Islands\nID=Indonesia\nIE=Ireland\nIL=Israel\nIM=Isle of Man\nIN=India\nIO=British Indian Ocean Territory\nIQ=Iraq\nIR=Iran\nIS=Iceland\nIT=Italy\nJE=Jersey\nJM=Jamaica\nJO=Jordan\nJP=Japan\nKE=Kenya\nKG=Kyrgyzstan\nKH=Cambodia\nKI=Kiribati\nKM=Comoros\nKN=St. Kitts & Nevis\nKP=North Korea\nKR=South Korea\nKW=Kuwait\nKY=Cayman Islands\nKZ=Kazakhstan\nLA=Laos\nLB=Lebanon\nLC=St. Lucia\nLI=Liechtenstein\nLK=Sri Lanka\nLR=Liberia\nLS=Lesotho\nLT=Lithuania\nLU=Luxembourg\nLV=Latvia\nLY=Libya\nLatn=Latin\nMA=Morocco\nMC=Monaco\nMD=Moldova\nME=Montenegro\nMF=St. Martin\nMG=Madagascar\nMH=Marshall Islands\nMK=North Macedonia\nML=Mali\nMM=Myanmar [Burma]\nMN=Mongolia\nMO=Macao SAR China\nMP=Northern Mariana Islands\nMQ=Martinique\nMR=Mauritania\nMS=Montserrat\nMT=Malta\nMU=Mauritius\nMV=Maldives\nMW=Malawi\nMX=Mexico\nMY=Malaysia\nMZ=Mozambique\nNA=Namibia\nNC=New Caledonia\nNE=Niger\nNF=Norfolk Island\nNG=Nigeria\nNI=Nicaragua\nNL=Netherlands\nNO=Norway\nNP=Nepal\nNR=Nauru\nNU=Niue\nNZ=New Zealand\nOM=Oman\nOlck=Ol Chiki\nOrya=Odia\nPA=Panama\nPE=Peru\nPF=French Polynesia\nPG=Papua New Guinea\nPH=Philippines\nPK=Pakistan\nPL=Poland\nPM=St. Pierre & Miquelon\nPN=Pitcairn Islands\nPR=Puerto Rico\nPS=Palestinian Territories\nPT=Portugal\nPW=Palau\nPY=Paraguay\nQA=Qatar\nRE=Réunion\nRO=Romania\nRS=Serbia\nRU=Russia\nRW=Rwanda\nSA=Saudi Arabia\nSB=Solomon Islands\nSC=Seychelles\nSD=Sudan\nSE=Sweden\nSG=Singapore\nSH=St. Helena\nSI=Slovenia\nSJ=Svalbard & Jan Mayen\nSK=Slovakia\nSL=Sierra Leone\nSM=San Marino\nSN=Senegal\nSO=Somalia\nSR=Suriname\nSS=South Sudan\nST=São Tomé & Príncipe\nSV=El Salvador\nSX=Sint Maarten\nSY=Syria\nSZ=Eswatini\nTC=Turks & Caicos Islands\nTD=Chad\nTG=Togo\nTH=Thailand\nTJ=Tajikistan\nTK=Tokelau\nTL=Timor-Leste\nTM=Turkmenistan\nTN=Tunisia\nTO=Tonga\nTR=Türkiye\nTT=Trinidad & Tobago\nTV=Tuvalu\nTW=Taiwan\nTZ=Tanzania\nTelu=Telugu\nTfng=Tifinagh\nUA=Ukraine\nUG=Uganda\nUM=U.S. Outlying Islands\nUS=United States\nUY=Uruguay\nUZ=Uzbekistan\nVA=Vatican City\nVC=St. Vincent & Grenadines\nVE=Venezuela\nVG=British Virgin Islands\nVI=U.S. Virgin Islands\nVN=Vietnam\nVU=Vanuatu\nVaii=Vai\nWF=Wallis & Futuna\nWS=Samoa\nXK=Kosovo\nYE=Yemen\nYT=Mayotte\nZA=South Africa\nZM=Zambia\nZW=Zimbabwe";
  return it;
}

/// The names that belong to exactly this tag: the English one, and the one in the language itself. Both can be empty.
DECORUM_APART static std::pair<std::string, std::string> locale_names(const std::string& tag) {
  std::optional<List<std::string>> value = prelude::map_some(
    line_for(locale_name_table(), tag, "="),
    [&](const std::string& line) -> List<std::string> { return prelude::split(line, "="); }
  );
  if (value.has_value() && !value->empty() && !prelude::drop(*value, 1).empty() &&
      prelude::drop(prelude::drop(*value, 1), 1).empty()) {
    const std::string& english = value->front();
    std::string own = prelude::drop(*value, 1).front();
    return std::pair<std::string, std::string>{english, own};
  }
  return std::pair<std::string, std::string>{"", ""};
}

/// The English name with the script and the region behind it, such as `Spanish (Mexico)` for `es-MX`.
static std::string locale_placed(const std::string& tag) {
  List<std::string> parts = prelude::split(tag, "-");
  List<std::string> places = prelude::map(
    prelude::drop(parts, 1),
    [&](const std::string& place) -> std::string {
      return line_for(locale_place_table(), place, "=").value_or(place);
    }
  );
  return prelude::cat(
    locale_names(prelude::first(parts).value_or("")).first,
    places.empty() ? "" : prelude::cat(" (", prelude::join(places, ", "), ")")
  );
}

std::string language_name(const std::string& language) {
  std::optional<std::string> value = locale_usual(language);
  if (!value.has_value()) {
    return language;
  }
  const std::string& tag = *value;
  std::string own = locale_names(tag).first;
  return own.empty() ? locale_placed(tag) : own;
}

/// What people call a language, in small letters: in English, also as `Spanish (Mexico)`, and in the language itself. With `loosely`, it's the names without the region, such
/// as "Spanish" for `es-MX`.
DECORUM_APART static List<std::string> names_of(const std::string& language, bool loosely) {
  std::string tag = locale_tag_of(language).value_or(language);
  List<std::string> all = loosely
    ? prelude::flat_map(
      locale_above(tag),
      [&](const std::string& t) -> List<std::string> {
        return List<std::string>{locale_names(t).first, locale_names(t).second};
      }
    )
    : prelude::append<std::string>(
      List<std::string>{language_name(language), locale_names(tag).second, locale_names(language).second},
      prelude::map(
        prelude::filter(
          prelude::append<std::string>(List<std::string>{language}, locale_above(tag)),
          [&](const std::string& t) { return prelude::has(t, "-"); }
        ),
        locale_placed
      )
    );
  return prelude::map(
    prelude::filter(all, [&](const std::string& name) { return !name.empty(); }),
    [&](const std::string& name) -> std::string { return text_lower(name); }
  );
}

DECORUM_APART std::optional<std::string> among(
  const List<std::string>& languages,
  const std::string& written
) {
  std::string wanted = prelude::join(prelude::split(text_lower(text_strip(written)), "_"), "-");
  if (wanted.empty()) {
    return std::optional<std::string>();
  }
  const std::function<std::string(const std::string&)> base = [&](const std::string& tag) -> std::string {
    return prelude::first(prelude::split(text_lower(tag), "-")).value_or("");
  };
  bool is_tag = locale_only_letters(base(wanted), 2) || locale_only_letters(base(wanted), 3);
  std::string bare = prelude::join(
    prelude::split(prelude::join(prelude::split(wanted, "（"), "("), " ("),
    "("
  );
  const std::function<bool(const std::string&)> is_name = [&](const std::string& name) {
    return wanted == name ||
        prelude::take_text(prelude::length(name) + 1, bare) ==
        prelude::cat(prelude::join(prelude::split(name, " ("), "("), "(");
  };
  return prelude::either(
    prelude::either(
      prelude::find(languages, [&](const std::string& l) { return text_lower(l) == wanted; }),
      [&] { return is_tag
        ? prelude::find(languages, [&](const std::string& l) { return base(l) == base(wanted); })
        : std::optional<std::string>(); }
    ),
    [&] { return prelude::either(
      prelude::find(
        languages,
        [&](const std::string& l) { return prelude::contains(names_of(l, false), wanted); }
      ),
      [&] { return prelude::find(
        languages,
        [&](const std::string& l) { return prelude::any(names_of(l, true), is_name); }
      ); }
    ); }
  );
}

}  // namespace decorum::core
