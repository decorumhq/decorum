// Generated from core/ by `lake exe render`. Don't edit it.

package com.decorumhq.decorum.internal.core;

import static com.decorumhq.decorum.internal.core.TextTablesCore.*;
import static com.decorumhq.decorum.internal.core.DataJsonCore.*;
import static com.decorumhq.decorum.internal.core.ValuesLocaleCore.*;

import com.decorumhq.decorum.internal.Pair;
import com.decorumhq.decorum.internal.Prelude;
import java.util.List;
import java.util.function.Function;

/*
 * # Languages, and texts in several of them
 */
public final class ValuesLanguagesCore {
  private ValuesLanguagesCore() {}

  /** A text, or one for each language of the agent: <code>{ "en": "One moment.", "es": "Un momento." }</code>. */
  public sealed interface Phrase {
    record Same(String text) implements Phrase {}
    record Each(List<Pair<String, String>> texts) implements Phrase {}
  }

  /** The text for a language. If there is none, it's the first text. */
  public static String phraseTextIn(Phrase p, String language) {
    if (p instanceof Phrase.Same) {
      String text = ((Phrase.Same) p).text();
      return text;
    }
    if (p instanceof Phrase.Each) {
      List<Pair<String, String>> texts = ((Phrase.Each) p).texts();
      return Prelude.or(
        Prelude.mapSome(
          Prelude.orGet(Prelude.find(texts, t -> t.first().equals(language)), () -> Prelude.first(texts)),
          t -> t.second()
        ),
        ""
      );
    }
    throw Prelude.unreachable();
  }

  /** Reads a text or an object with texts. Returns {@code null} for anything else, and if there is no text. */
  public static Phrase phraseOfJson(Json_ json) {
    switch (json) {
      case Json_.Str it -> {
        String text = it.text();
        return new Phrase.Same(text);
      }
      case Json_.Obj it -> {
        List<Pair<String, Json_>> fields = it.fields();
        List<Pair<String, String>> texts = Prelude.filterMap(fields, x -> {
          String language = x.first();
          Json_ text = x.second();
          return Prelude.mapSome(jsonAsText(text), text2 -> new Pair<String, String>(language, text2));
        });
        return texts.isEmpty() || Prelude.size(texts) != Prelude.size(fields) ? null : new Phrase.Each(texts);
      }
      default -> {
        return null;
      }
    }
  }

  /** The phrase as it's written in an agent. */
  public static Json_ phraseJson(Phrase p) {
    if (p instanceof Phrase.Same) {
      String text = ((Phrase.Same) p).text();
      return new Json_.Str(text);
    }
    if (p instanceof Phrase.Each) {
      List<Pair<String, String>> texts = ((Phrase.Each) p).texts();
      return new Json_.Obj(Prelude.map(texts, x -> {
        String language = x.first();
        String text = x.second();
        return new Pair<String, Json_>(language, new Json_.Str(text));
      }));
    }
    throw Prelude.unreachable();
  }

  /** The English names of scripts and regions. */
  public static final String LOCALE_PLACE_TABLE = "001=world\n150=Europe\n419=Latin America\nAD=Andorra\nAE=United Arab Emirates\nAF=Afghanistan\nAG=Antigua & Barbuda\nAI=Anguilla\nAL=Albania\nAM=Armenia\nAO=Angola\nAR=Argentina\nAS=American Samoa\nAT=Austria\nAU=Australia\nAW=Aruba\nAX=Åland Islands\nAZ=Azerbaijan\nAdlm=Adlam\nArab=Arabic\nBA=Bosnia & Herzegovina\nBB=Barbados\nBD=Bangladesh\nBE=Belgium\nBF=Burkina Faso\nBG=Bulgaria\nBH=Bahrain\nBI=Burundi\nBJ=Benin\nBL=St. Barthélemy\nBM=Bermuda\nBN=Brunei\nBO=Bolivia\nBQ=Caribbean Netherlands\nBR=Brazil\nBS=Bahamas\nBT=Bhutan\nBW=Botswana\nBY=Belarus\nBZ=Belize\nBeng=Bangla\nCA=Canada\nCC=Cocos [Keeling] Islands\nCD=Congo - Kinshasa\nCF=Central African Republic\nCG=Congo - Brazzaville\nCH=Switzerland\nCI=Côte d’Ivoire\nCK=Cook Islands\nCL=Chile\nCM=Cameroon\nCN=China\nCO=Colombia\nCR=Costa Rica\nCU=Cuba\nCV=Cape Verde\nCW=Curaçao\nCX=Christmas Island\nCY=Cyprus\nCZ=Czechia\nCyrl=Cyrillic\nDE=Germany\nDG=Diego Garcia\nDJ=Djibouti\nDK=Denmark\nDM=Dominica\nDO=Dominican Republic\nDZ=Algeria\nDeva=Devanagari\nEA=Ceuta & Melilla\nEC=Ecuador\nEE=Estonia\nEG=Egypt\nEH=Western Sahara\nER=Eritrea\nES=Spain\nET=Ethiopia\nFI=Finland\nFJ=Fiji\nFK=Falkland Islands\nFM=Micronesia\nFO=Faroe Islands\nFR=France\nGA=Gabon\nGB=United Kingdom\nGD=Grenada\nGE=Georgia\nGF=French Guiana\nGG=Guernsey\nGH=Ghana\nGI=Gibraltar\nGL=Greenland\nGM=Gambia\nGN=Guinea\nGP=Guadeloupe\nGQ=Equatorial Guinea\nGR=Greece\nGS=South Georgia & South Sandwich Islands\nGT=Guatemala\nGU=Guam\nGW=Guinea-Bissau\nGY=Guyana\nGuru=Gurmukhi\nHK=Hong Kong SAR China\nHN=Honduras\nHR=Croatia\nHT=Haiti\nHU=Hungary\nHans=Simplified\nHant=Traditional\nIC=Canary Islands\nID=Indonesia\nIE=Ireland\nIL=Israel\nIM=Isle of Man\nIN=India\nIO=British Indian Ocean Territory\nIQ=Iraq\nIR=Iran\nIS=Iceland\nIT=Italy\nJE=Jersey\nJM=Jamaica\nJO=Jordan\nJP=Japan\nKE=Kenya\nKG=Kyrgyzstan\nKH=Cambodia\nKI=Kiribati\nKM=Comoros\nKN=St. Kitts & Nevis\nKP=North Korea\nKR=South Korea\nKW=Kuwait\nKY=Cayman Islands\nKZ=Kazakhstan\nLA=Laos\nLB=Lebanon\nLC=St. Lucia\nLI=Liechtenstein\nLK=Sri Lanka\nLR=Liberia\nLS=Lesotho\nLT=Lithuania\nLU=Luxembourg\nLV=Latvia\nLY=Libya\nLatn=Latin\nMA=Morocco\nMC=Monaco\nMD=Moldova\nME=Montenegro\nMF=St. Martin\nMG=Madagascar\nMH=Marshall Islands\nMK=North Macedonia\nML=Mali\nMM=Myanmar [Burma]\nMN=Mongolia\nMO=Macao SAR China\nMP=Northern Mariana Islands\nMQ=Martinique\nMR=Mauritania\nMS=Montserrat\nMT=Malta\nMU=Mauritius\nMV=Maldives\nMW=Malawi\nMX=Mexico\nMY=Malaysia\nMZ=Mozambique\nNA=Namibia\nNC=New Caledonia\nNE=Niger\nNF=Norfolk Island\nNG=Nigeria\nNI=Nicaragua\nNL=Netherlands\nNO=Norway\nNP=Nepal\nNR=Nauru\nNU=Niue\nNZ=New Zealand\nOM=Oman\nOlck=Ol Chiki\nOrya=Odia\nPA=Panama\nPE=Peru\nPF=French Polynesia\nPG=Papua New Guinea\nPH=Philippines\nPK=Pakistan\nPL=Poland\nPM=St. Pierre & Miquelon\nPN=Pitcairn Islands\nPR=Puerto Rico\nPS=Palestinian Territories\nPT=Portugal\nPW=Palau\nPY=Paraguay\nQA=Qatar\nRE=Réunion\nRO=Romania\nRS=Serbia\nRU=Russia\nRW=Rwanda\nSA=Saudi Arabia\nSB=Solomon Islands\nSC=Seychelles\nSD=Sudan\nSE=Sweden\nSG=Singapore\nSH=St. Helena\nSI=Slovenia\nSJ=Svalbard & Jan Mayen\nSK=Slovakia\nSL=Sierra Leone\nSM=San Marino\nSN=Senegal\nSO=Somalia\nSR=Suriname\nSS=South Sudan\nST=São Tomé & Príncipe\nSV=El Salvador\nSX=Sint Maarten\nSY=Syria\nSZ=Eswatini\nTC=Turks & Caicos Islands\nTD=Chad\nTG=Togo\nTH=Thailand\nTJ=Tajikistan\nTK=Tokelau\nTL=Timor-Leste\nTM=Turkmenistan\nTN=Tunisia\nTO=Tonga\nTR=Türkiye\nTT=Trinidad & Tobago\nTV=Tuvalu\nTW=Taiwan\nTZ=Tanzania\nTelu=Telugu\nTfng=Tifinagh\nUA=Ukraine\nUG=Uganda\nUM=U.S. Outlying Islands\nUS=United States\nUY=Uruguay\nUZ=Uzbekistan\nVA=Vatican City\nVC=St. Vincent & Grenadines\nVE=Venezuela\nVG=British Virgin Islands\nVI=U.S. Virgin Islands\nVN=Vietnam\nVU=Vanuatu\nVaii=Vai\nWF=Wallis & Futuna\nWS=Samoa\nXK=Kosovo\nYE=Yemen\nYT=Mayotte\nZA=South Africa\nZM=Zambia\nZW=Zimbabwe";

  /** The names that belong to exactly this tag: the English one, and the one in the language itself. Both can be empty. */
  private static Pair<String, String> localeNames(String tag) {
    List<String> value = Prelude.mapSome(lineFor(LOCALE_NAME_TABLE, tag, "="), line -> Prelude.split(line, "="));
    if (value != null && !value.isEmpty() && !Prelude.drop(value, 1).isEmpty() &&
        Prelude.drop(Prelude.drop(value, 1), 1).isEmpty()) {
      String english = value.getFirst();
      String own = Prelude.drop(value, 1).getFirst();
      return new Pair<String, String>(english, own);
    }
    return new Pair<String, String>("", "");
  }

  /** The English name with the script and the region behind it, such as {@code Spanish (Mexico)} for {@code es-MX}. */
  private static String localePlaced(String tag) {
    List<String> parts = Prelude.split(tag, "-");
    List<String> places = Prelude.map(
      Prelude.drop(parts, 1L),
      place -> Prelude.or(lineFor(LOCALE_PLACE_TABLE, place, "="), place)
    );
    return localeNames(Prelude.or(Prelude.first(parts), "")).first() +
        (places.isEmpty() ? "" : " (" + String.join(", ", places) + ")");
  }

  /**
   * The English name of a language, for the model: {@code Spanish}, {@code Mexican Spanish}, {@code Spanish (Argentina)}. For a tag that isn't known, it's the
   * tag.
   */
  public static String languageName(String language) {
    String tag = localeUsual(language);
    if (tag == null) {
      return language;
    }
    String own = localeNames(tag).first();
    return own.isEmpty() ? localePlaced(tag) : own;
  }

  /**
   * What people call a language, in small letters: in English, also as {@code Spanish (Mexico)}, and in the language itself. With {@code loosely}, it's the names without the region, such
   * as "Spanish" for {@code es-MX}.
   */
  private static List<String> namesOf(String language, boolean loosely) {
    String tag = Prelude.or(localeTagOf(language), language);
    List<String> all = loosely
      ? Prelude.flatMap(localeAbove(tag), t -> List.of(localeNames(t).first(), localeNames(t).second()))
      : Prelude.append(
        List.of(languageName(language), localeNames(tag).second(), localeNames(language).second()),
        Prelude.map(
          Prelude.filter(Prelude.append(List.of(language), localeAbove(tag)), t -> Prelude.has(t, "-")),
          ValuesLanguagesCore::localePlaced
        )
      );
    return Prelude.map(Prelude.filter(all, name -> !name.isEmpty()), name -> textLower(name));
  }

  /**
   * Finds the entry of {@code languages} for a tag like {@code es} or {@code es-MX}, or for the name of a language, in English or in the language itself.
   * Returns {@code null} if there is none.
   */
  public static String among(List<String> languages, String written) {
    String wanted = String.join("-", Prelude.split(textLower(textStrip(written)), "_"));
    if (wanted.isEmpty()) {
      return null;
    }
    Function<String, String> base = tag -> Prelude.or(Prelude.first(Prelude.split(textLower(tag), "-")), "");
    boolean isTag = localeOnlyLetters(base.apply(wanted), 2L) || localeOnlyLetters(base.apply(wanted), 3L);
    String bare = String.join("(", Prelude.split(String.join("(", Prelude.split(wanted, "（")), " ("));
    Function<String, Boolean> isName = name -> wanted.equals(name) ||
        Prelude.takeText(Prelude.length(name) + 1L, bare).equals(String.join("(", Prelude.split(name, " (")) + "(");
    return Prelude.orGet(
      Prelude.orGet(
        Prelude.find(languages, l -> textLower(l).equals(wanted)),
        () -> isTag ? Prelude.find(languages, l -> base.apply(l).equals(base.apply(wanted))) : null
      ),
      () -> Prelude.orGet(
        Prelude.find(languages, l -> namesOf(l, false).contains(wanted)),
        () -> Prelude.find(languages, l -> Prelude.any(namesOf(l, true), isName))
      )
    );
  }
}
