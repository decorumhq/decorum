// Generated from core/ by `lake exe render`. Don't edit it.

package com.decorumhq.decorum.internal.core;

import static com.decorumhq.decorum.internal.core.TextGrowingCore.*;
import static com.decorumhq.decorum.internal.core.TextTablesCore.*;
import static com.decorumhq.decorum.internal.core.TextNormalCore.*;

import com.decorumhq.decorum.internal.Pair;
import com.decorumhq.decorum.internal.Prelude;
import java.util.List;

/*
 * # The words of a text, to find quotes in it
 *
 * The rules are those of Unicode (UAX 29), without dictionaries. In Chinese and Japanese, every character is a word, and in Thai, Lao, Khmer and
 * Burmese every letter with its marks. A dictionary would divide the same words differently, depending on what's around them, and then some
 * quotes wouldn't be found. Unicode keeps Katakana together, but then nobody could quote チーズバーガー from チーズバーガーセット.
 *
 * Numbers are the exception, because "fifty" isn't a quote from "two hundred and fifty": the characters of 二百五十 are one word, and so are
 * those of ยี่สิบห้า.
 */
public final class TextWordsCore {
  private TextWordsCore() {}

  private static final long TEXT_A_LETTER = 1L;

  private static final long TEXT_HEBREW = 2L;

  private static final long TEXT_DIGIT = 3L;

  private static final long TEXT_CONNECTOR = 5L;

  private static final long TEXT_MID_LETTER = 6L;

  private static final long TEXT_MID_NUMBER = 7L;

  private static final long TEXT_MID_BOTH = 8L;

  private static final long TEXT_APOSTROPHE = 9L;

  private static final long TEXT_QUOTES = 10L;

  /** Marks and invisible characters. They belong to what comes before them. */
  private static final long TEXT_ATTACHED = 11L;

  private static final long TEXT_HANGUL = 13L;

  /** Chinese digits like 五, and the signs for tens like 十. */
  private static final long TEXT_HAN_DIGIT = 14L;

  private static final long TEXT_HAN_TEN = 15L;

  /** 期 as in 星期五, before the number of a weekday. */
  private static final long TEXT_BEFORE_WEEKDAY = 16L;

  /** 点 and 号, behind the number in a time or a date. */
  private static final long TEXT_AFTER_CLOCK = 17L;

  /** The letters of Thai, Lao, Khmer and Burmese. */
  private static final long TEXT_SOUTHEAST = 18L;

  /** The signs for larger units, such as 百 and 万. */
  private static final long TEXT_HAN_HUNDRED = 19L;

  /** Not in the table: a Chinese digit behind {@code textBeforeWeekday}. */
  private static final long TEXT_WEEKDAY = 20L;

  private static boolean textIsWestern(long k) {
    return k == TEXT_A_LETTER || k == TEXT_HEBREW;
  }

  private static boolean textIsHan(long k) {
    return k == TEXT_HAN_DIGIT || k == TEXT_HAN_TEN || k == TEXT_HAN_HUNDRED;
  }

  private static boolean textIsSpoken(long k) {
    return 1L <= k && k <= 3L || 12L <= k;
  }

  /** Whether two neighbours are in the same word. */
  private static boolean textJoins(long a, long b) {
    if (b == TEXT_CONNECTOR) {
      return a == TEXT_DIGIT || a == TEXT_CONNECTOR || textIsWestern(a);
    }
    if (textIsWestern(a)) {
      return textIsWestern(b) || b == TEXT_DIGIT;
    }
    if (a == TEXT_DIGIT) {
      return textIsWestern(b) || b == TEXT_DIGIT || b == TEXT_HAN_TEN || b == TEXT_HAN_HUNDRED;
    }
    if (a == TEXT_CONNECTOR) {
      return textIsWestern(b) || b == TEXT_DIGIT;
    }
    return a == TEXT_HAN_HUNDRED
      ? textIsHan(b) || b == TEXT_DIGIT
      : textIsHan(a) && textIsHan(b) || a == TEXT_HANGUL && b == TEXT_HANGUL;
  }

  /**
   * Whether {@code mid} may stand inside a word behind {@code a}, like the point in "3.5" and the apostrophe in "don't". It depends on what comes
   * next.
   */
  private static boolean textMayHold(long a, long mid) {
    return textIsWestern(a) && (mid == TEXT_MID_LETTER || mid == TEXT_MID_BOTH || mid == TEXT_APOSTROPHE) ||
        a == TEXT_HEBREW && mid == TEXT_QUOTES ||
        a == TEXT_DIGIT && (mid == TEXT_MID_NUMBER || mid == TEXT_MID_BOTH || mid == TEXT_APOSTROPHE) ||
        a == TEXT_WEEKDAY && (mid == TEXT_HAN_TEN || mid == TEXT_HAN_HUNDRED);
  }

  /** Whether the word goes on with {@code b} behind {@code mid}. */
  private static boolean textResolves(long a, long mid, long b) {
    return a == TEXT_DIGIT ? b == TEXT_DIGIT : mid == TEXT_QUOTES ? b == TEXT_HEBREW : textIsWestern(b);
  }

  /**
   * A text that is being divided into words.
   *
   * @param done The words so far, each with a space in front.
   * @param inside Whether the last word can go on.
   * @param held What only belongs to a word if the right thing follows.
   * @param southeast Whether there are letters whose numbers have to be found with {@code textJoinNumbers}.
   */
  public record TextWords(
    TextGrowing done,
    boolean inside,
    TextGrowing held,
    long mid,
    long last,
    boolean southeast
  ) {
    /** Starts with the defaults of the core for all other fields. */
    public static Builder builder() {
      return new Builder();
    }

    /** Starts with the values of this one. */
    public Builder toBuilder() {
      return new Builder(this);
    }

    public static final class Builder {
      private TextGrowing done;
      private boolean inside;
      private TextGrowing held;
      private long mid;
      private long last;
      private boolean southeast;

      private Builder() {
        done = TextGrowing.builder().build();
        inside = false;
        held = TextGrowing.builder().build();
        mid = 0L;
        last = 0L;
        southeast = false;
      }

      private Builder(TextWords from) {
        done = from.done;
        inside = from.inside;
        held = from.held;
        mid = from.mid;
        last = from.last;
        southeast = from.southeast;
      }

      public Builder done(TextGrowing done) {
        this.done = done;
        return this;
      }

      public Builder inside(boolean inside) {
        this.inside = inside;
        return this;
      }

      public Builder held(TextGrowing held) {
        this.held = held;
        return this;
      }

      public Builder mid(long mid) {
        this.mid = mid;
        return this;
      }

      public Builder last(long last) {
        this.last = last;
        return this;
      }

      public Builder southeast(boolean southeast) {
        this.southeast = southeast;
        return this;
      }

      public TextWords build() {
        return new TextWords(done, inside, held, mid, last, southeast);
      }
    }
  }

  /** Starts again with a character that doesn't belong to what comes before it. */
  private static TextWords textWordsStart(TextWords w, long k, String c) {
    return new TextWords(
      textIsSpoken(k) ? textGrowingAdd(w.done(), " " + c) : w.done(),
      textIsSpoken(k),
      k == TEXT_CONNECTOR ? textGrowingAdd(TextGrowing.builder().build(), c) : TextGrowing.builder().build(),
      k,
      k == TEXT_HAN_DIGIT && w.last() == TEXT_BEFORE_WEEKDAY ? TEXT_WEEKDAY : k,
      w.southeast() || k == TEXT_SOUTHEAST
    );
  }

  /** Adds a character while nothing is held. */
  private static TextWords textWordsGo(TextWords w, long k, String c) {
    if (w.inside() && textJoins(w.last(), k)) {
      return w.toBuilder().done(textGrowingAdd(w.done(), c)).last(k).build();
    }
    return w.inside() && textMayHold(w.last(), k)
      ? w.toBuilder().held(textGrowingAdd(TextGrowing.builder().build(), c)).mid(k).build()
      : textWordsStart(w, k, c);
  }

  /** Decides that what is held belongs to the word. */
  private static TextWords textWordsKeep(TextWords w, long last) {
    return w.toBuilder()
        .done(textGrowingAdd(w.done(), textGrowingText(w.held())))
        .held(TextGrowing.builder().build())
        .last(last)
        .build();
  }

  /** Adds a code point. */
  private static TextWords textWordsAdd(TextWords w, long code) {
    long k = textDigitAt(TEXT_WORD_ROWS, textWordClass(code));
    String c = code == 8217L ? "'" : textSmallText(code);
    if (k == TEXT_ATTACHED) {
      return !textGrowingIsEmpty(w.held())
        ? w.toBuilder().held(textGrowingAdd(w.held(), c)).build()
        : w.inside() ? w.toBuilder().done(textGrowingAdd(w.done(), c)).build() : w;
    }
    if (textGrowingIsEmpty(w.held())) {
      return textWordsGo(w, k, c);
    }
    if (!w.inside()) {
      if (textJoins(TEXT_CONNECTOR, k)) {
        return w.toBuilder()
            .done(textGrowingAdd(w.done(), " " + textGrowingText(w.held()) + c))
            .inside(true)
            .held(TextGrowing.builder().build())
            .last(k)
            .build();
      }
      return textWordsStart(w, k, c);
    }
    if (w.last() == TEXT_WEEKDAY) {
      if (textIsHan(k)) {
        return w.toBuilder().held(textGrowingAdd(w.held(), c)).build();
      }
      return k == TEXT_AFTER_CLOCK
        ? textWordsStart(w.toBuilder().done(textGrowingAdd(w.done(), " " + textGrowingText(w.held()))).build(), k, c)
        : textWordsGo(textWordsKeep(w, w.mid()), k, c);
    }
    if (textResolves(w.last(), w.mid(), k)) {
      TextWords src = textWordsKeep(w, k);
      return src.toBuilder().done(textGrowingAdd(textWordsKeep(w, k).done(), c)).build();
    }
    return w.last() == TEXT_HEBREW && w.mid() == TEXT_APOSTROPHE
      ? textWordsStart(textWordsKeep(w, k), k, c)
      : textWordsStart(w, k, c);
  }

  /** The words so far, each with a space in front. */
  private static String textWordsText(TextWords w) {
    if (w.inside() && (w.last() == TEXT_HEBREW && w.mid() == TEXT_APOSTROPHE || w.last() == TEXT_WEEKDAY)) {
      return textGrowingText(textWordsKeep(w, 0L).done());
    }
    return textGrowingText(w.done());
  }

  /**
   * Words for numbers, as in CLDR's rules for spelling them out, apart from the large ones in Lao, which CLDR has in Thai. In front and behind,
   * they have a digit that says what they join with: 1 is for a digit, 2 for ten, a hundred and so on. Longer words come before their parts.
   *
   * In Burmese, the word for two also means year, and 10 years are written like 12. So it has a 3 in front and doesn't join with a ten before it, unless
   * that has the ending for it, a 4.
   */
  private static final String TEXT_NUMBER_WORDS = "1ศูนย์1 1หนึ่ง1 1สอง1 1สาม1 1สี่1 1ห้า1 1หก1 1เจ็ด1 1แปด1 1เก้า1 1เอ็ด1 1ยี่1 2สิบ2 2ร้อย2 2พัน2 2หมื่น2 2แสน2 2ล้าน2 " +
  "1ສູນ1 1ໜຶ່ງ1 1ນຶ່ງ1 1ສອງ1 1ສາມ1 1ສີ່1 1ຫ້າ1 1ຫົກ1 1ເຈັດ1 1ແປດ1 1ເກົ້າ1 1ເອັດ1 2ສິບ2 2ຊາວ2 2ຮ້ອຍ2 2ພັນ2 2ໝື່ນ2 2ແສນ2 2ລ້ານ2 " +
  "1សូន្យ1 1ប្រាំមួយ1 1ប្រាំពីរ1 1ប្រាំបី1 1ប្រាំបួន1 1មួយ1 1ពីរ1 1បី1 1បួន1 1ប្រាំ1 2ដប់2 2ម្ភៃ2 2សាមសិប2 2សែសិប2 2ហាសិប2 2ហុកសិប2 2ចិតសិប2 " +
  "2ប៉ែតសិប2 2កៅសិប2 2រយ2 2ពាន់2 2ម៉ឺន2 2សែន2 2លាន2 2កោដិ2 " +
  "1သုည1 1တစ်1 1သုံး1 1လေး1 1ငါး1 1ခြောက်1 1ခုနှစ်1 1ခုနစ်1 1ရှစ်1 1ကိုး1 3နှစ်1 2ဆယ့်4 2ဆယ်2 2ရာ့4 2ရာ2 2ထောင့်4 2ထောင်2 2သောင်း2 2သိန်း2 2သန်း2 2ကုဋေ2";

  /** Words with a space in front, but now each with one on both sides, so that a word can be replaced without looking at its neighbours. */
  private static String textSpaced(String words) {
    return Prelude.dropText(1L, String.join("  ", Prelude.split(words, " "))) + " ";
  }

  /** The signs that take the places of the digits in {@code textNumberWords} while a text is worked on. They're never in a word. */
  private static String textSignOf(String digit) {
    return Prelude.charOf(Math.max(0, Prelude.codeOf(digit) - 48L));
  }

  /** How each number is divided into words, and what it's replaced with. */
  private static final List<Pair<String, String>> TEXT_NUMBERS = Prelude.map(Prelude.split(
    TEXT_NUMBER_WORDS,
    " "
  ), entry -> {
    String word = Prelude.takeText(Math.max(0, Prelude.length(entry) - 2L), Prelude.dropText(1L, entry));
    String word2 = textNormal(word);
    return new Pair<String, String>(
      textSpaced(
        textWordsText(Prelude.fold(textCodes(word2), TextWordsCore::textWordsAdd, TextWords.builder().build()))
      ),
      textSignOf(Prelude.takeText(1L, entry)) + word2 +
      textSignOf(Prelude.dropText(Math.max(0, Prelude.length(entry) - 1L), entry))
    );
  });

  /** Makes one word out of the words of each number. */
  private static String textJoinNumbers(String words) {
    String marked = Prelude.fold(
      TEXT_NUMBERS,
      (text, x) -> {
        String word = x.first();
        String sign = x.second();
        return String.join(sign, Prelude.split(text, word));
      },
      textSpaced(words)
    );
    String joined = Prelude.fold(
      List.of("12", "32", "21", "22", "41", "43"),
      (text, pair) -> String.join(
        "",
        Prelude.split(text, textSignOf(Prelude.takeText(1L, pair)) + textSignOf(Prelude.dropText(1L, pair)))
      ),
      marked
    );
    return Prelude.fold(
      List.of("1", "2", "3", "4"),
      (text, sign) -> String.join(" ", Prelude.split(text, textSignOf(sign))),
      joined
    );
  }

  /**
   * The words of a text in small letters and without punctuation, so that quotes can be found in it. A text without words, such as "👍" or
   * "?", is returned as it is, because it also says something. The result is only empty if the text was.
   */
  public static String textPlain(String text) {
    String normal = textStrip(textNormal(text));
    TextWords words = Prelude.fold(textCodes(normal), TextWordsCore::textWordsAdd, TextWords.builder().build());
    String found = words.southeast() ? textJoinNumbers(textWordsText(words)) : textWordsText(words);
    String found2 = String.join(" ", Prelude.filter(Prelude.split(found, " "), word -> !word.isEmpty()));
    return found2.isEmpty() ? normal : found2;
  }
}
