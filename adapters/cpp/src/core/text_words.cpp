// Generated from core/ by `lake exe render`. Don't edit it.

#include "core/text_words.hpp"

#include "core/text_growing.hpp"
#include "core/text_tables.hpp"
#include "core/text_normal.hpp"

namespace decorum::core {

static const std::int64_t& text_a_letter() {
  static const std::int64_t it = 1;
  return it;
}

static const std::int64_t& text_hebrew() {
  static const std::int64_t it = 2;
  return it;
}

static const std::int64_t& text_digit() {
  static const std::int64_t it = 3;
  return it;
}

static const std::int64_t& text_connector() {
  static const std::int64_t it = 5;
  return it;
}

static const std::int64_t& text_mid_letter() {
  static const std::int64_t it = 6;
  return it;
}

static const std::int64_t& text_mid_number() {
  static const std::int64_t it = 7;
  return it;
}

static const std::int64_t& text_mid_both() {
  static const std::int64_t it = 8;
  return it;
}

static const std::int64_t& text_apostrophe() {
  static const std::int64_t it = 9;
  return it;
}

static const std::int64_t& text_quotes() {
  static const std::int64_t it = 10;
  return it;
}

/// Marks and invisible characters. They belong to what comes before them.
static const std::int64_t& text_attached() {
  static const std::int64_t it = 11;
  return it;
}

static const std::int64_t& text_hangul() {
  static const std::int64_t it = 13;
  return it;
}

/// Chinese digits like 五, and the signs for tens like 十.
static const std::int64_t& text_han_digit() {
  static const std::int64_t it = 14;
  return it;
}

static const std::int64_t& text_han_ten() {
  static const std::int64_t it = 15;
  return it;
}

/// 期 as in 星期五, before the number of a weekday.
static const std::int64_t& text_before_weekday() {
  static const std::int64_t it = 16;
  return it;
}

/// 点 and 号, behind the number in a time or a date.
static const std::int64_t& text_after_clock() {
  static const std::int64_t it = 17;
  return it;
}

/// The letters of Thai, Lao, Khmer and Burmese.
static const std::int64_t& text_southeast() {
  static const std::int64_t it = 18;
  return it;
}

/// The signs for larger units, such as 百 and 万.
static const std::int64_t& text_han_hundred() {
  static const std::int64_t it = 19;
  return it;
}

/// Not in the table: a Chinese digit behind `text_before_weekday`.
static const std::int64_t& text_weekday() {
  static const std::int64_t it = 20;
  return it;
}

static bool text_is_western(std::int64_t k) {
  return k == text_a_letter() || k == text_hebrew();
}

static bool text_is_han(std::int64_t k) {
  return k == text_han_digit() || k == text_han_ten() || k == text_han_hundred();
}

static bool text_is_spoken(std::int64_t k) {
  return (1 <= k && k <= 3) || 12 <= k;
}

/// Whether two neighbours are in the same word.
static bool text_joins(std::int64_t a, std::int64_t b) {
  if (b == text_connector()) {
    return a == text_digit() || a == text_connector() || text_is_western(a);
  }
  if (text_is_western(a)) {
    return text_is_western(b) || b == text_digit();
  }
  if (a == text_digit()) {
    return text_is_western(b) || b == text_digit() || b == text_han_ten() || b == text_han_hundred();
  }
  if (a == text_connector()) {
    return text_is_western(b) || b == text_digit();
  }
  return a == text_han_hundred()
    ? text_is_han(b) || b == text_digit()
    : (text_is_han(a) && text_is_han(b)) || (a == text_hangul() && b == text_hangul());
}

/// Whether `mid` may stand inside a word behind `a`, like the point in "3.5" and the apostrophe in "don't". It depends on what comes
/// next.
static bool text_may_hold(std::int64_t a, std::int64_t mid) {
  return (text_is_western(a) &&
      (mid == text_mid_letter() || mid == text_mid_both() || mid == text_apostrophe())) ||
      (a == text_hebrew() && mid == text_quotes()) ||
      (a == text_digit() &&
      (mid == text_mid_number() || mid == text_mid_both() || mid == text_apostrophe())) ||
      (a == text_weekday() && (mid == text_han_ten() || mid == text_han_hundred()));
}

/// Whether the word goes on with `b` behind `mid`.
static bool text_resolves(std::int64_t a, std::int64_t mid, std::int64_t b) {
  return a == text_digit()
    ? b == text_digit()
    : mid == text_quotes() ? b == text_hebrew() : text_is_western(b);
}

/// Starts again with a character that doesn't belong to what comes before it.
DECORUM_APART static TextWords text_words_start(const TextWords& w, std::int64_t k, const std::string& c) {
  return TextWords{
    .done = text_is_spoken(k) ? text_growing_add(w.done, prelude::cat(" ", c)) : w.done,
    .inside = text_is_spoken(k),
    .held = k == text_connector() ? text_growing_add(TextGrowing{}, c) : TextGrowing{},
    .mid = k,
    .last = k == text_han_digit() && w.last == text_before_weekday() ? text_weekday() : k,
    .southeast = w.southeast || k == text_southeast()
  };
}

/// Adds a character while nothing is held.
DECORUM_APART static TextWords text_words_go(const TextWords& w, std::int64_t k, const std::string& c) {
  if (w.inside && text_joins(w.last, k)) {
    TextWords next = w;
    next.done = text_growing_add(w.done, c);
    next.last = k;
    return next;
  }
  if (w.inside && text_may_hold(w.last, k)) {
    TextWords next = w;
    next.held = text_growing_add(TextGrowing{}, c);
    next.mid = k;
    return next;
  }
  return text_words_start(w, k, c);
}

/// Decides that what is held belongs to the word.
DECORUM_APART static TextWords text_words_keep(const TextWords& w, std::int64_t last) {
  TextWords next = w;
  next.done = text_growing_add(w.done, text_growing_text(w.held));
  next.held = TextGrowing{};
  next.last = last;
  return next;
}

/// Adds a code point.
DECORUM_APART static TextWords text_words_add(const TextWords& w, std::int64_t code) {
  std::int64_t k = text_digit_at(text_word_rows(), text_word_class(code));
  std::string c = code == 8217 ? "'" : text_small_text(code);
  if (k == text_attached()) {
    if (!text_growing_is_empty(w.held)) {
      TextWords next = w;
      next.held = text_growing_add(w.held, c);
      return next;
    }
    if (w.inside) {
      TextWords next = w;
      next.done = text_growing_add(w.done, c);
      return next;
    }
    return w;
  }
  if (text_growing_is_empty(w.held)) {
    return text_words_go(w, k, c);
  }
  if (!w.inside) {
    if (text_joins(text_connector(), k)) {
      TextWords next = w;
      next.done = text_growing_add(w.done, prelude::cat(" ", text_growing_text(w.held), c));
      next.inside = true;
      next.held = TextGrowing{};
      next.last = k;
      return next;
    }
    return text_words_start(w, k, c);
  }
  if (w.last == text_weekday()) {
    if (text_is_han(k)) {
      TextWords next = w;
      next.held = text_growing_add(w.held, c);
      return next;
    }
    if (k == text_after_clock()) {
      TextWords next = w;
      next.done = text_growing_add(w.done, prelude::cat(" ", text_growing_text(w.held)));
      return text_words_start(next, k, c);
    }
    return text_words_go(text_words_keep(w, w.mid), k, c);
  }
  if (text_resolves(w.last, w.mid, k)) {
    TextWords src = text_words_keep(w, k);
    TextWords next = src;
    next.done = text_growing_add(text_words_keep(w, k).done, c);
    return next;
  }
  return w.last == text_hebrew() && w.mid == text_apostrophe()
    ? text_words_start(text_words_keep(w, k), k, c)
    : text_words_start(w, k, c);
}

/// The words so far, each with a space in front.
static std::string text_words_text(const TextWords& w) {
  if (w.inside && ((w.last == text_hebrew() && w.mid == text_apostrophe()) || w.last == text_weekday())) {
    return text_growing_text(text_words_keep(w, 0).done);
  }
  return text_growing_text(w.done);
}

/// Words for numbers, as in CLDR's rules for spelling them out, apart from the large ones in Lao, which CLDR has in Thai. In front and behind,
/// they have a digit that says what they join with: 1 is for a digit, 2 for ten, a hundred and so on. Longer words come before their parts.
///
/// In Burmese, the word for two also means year, and 10 years are written like 12. So it has a 3 in front and doesn't join with a ten before it, unless
/// that has the ending for it, a 4.
static const std::string& text_number_words() {
  static const std::string it = prelude::cat(
    "1ศูนย์1 1หนึ่ง1 1สอง1 1สาม1 1สี่1 1ห้า1 1หก1 1เจ็ด1 1แปด1 1เก้า1 1เอ็ด1 1ยี่1 2สิบ2 2ร้อย2 2พัน2 2หมื่น2 2แสน2 2ล้าน2 ",
    "1ສູນ1 1ໜຶ່ງ1 1ນຶ່ງ1 1ສອງ1 1ສາມ1 1ສີ່1 1ຫ້າ1 1ຫົກ1 1ເຈັດ1 1ແປດ1 1ເກົ້າ1 1ເອັດ1 2ສິບ2 2ຊາວ2 2ຮ້ອຍ2 2ພັນ2 2ໝື່ນ2 2ແສນ2 2ລ້ານ2 ",
    "1សូន្យ1 1ប្រាំមួយ1 1ប្រាំពីរ1 1ប្រាំបី1 1ប្រាំបួន1 1មួយ1 1ពីរ1 1បី1 1បួន1 1ប្រាំ1 2ដប់2 2ម្ភៃ2 2សាមសិប2 2សែសិប2 2ហាសិប2 2ហុកសិប2 2ចិតសិប2 ",
    "2ប៉ែតសិប2 2កៅសិប2 2រយ2 2ពាន់2 2ម៉ឺន2 2សែន2 2លាន2 2កោដិ2 ",
    "1သုည1 1တစ်1 1သုံး1 1လေး1 1ငါး1 1ခြောက်1 1ခုနှစ်1 1ခုနစ်1 1ရှစ်1 1ကိုး1 3နှစ်1 2ဆယ့်4 2ဆယ်2 2ရာ့4 2ရာ2 2ထောင့်4 2ထောင်2 2သောင်း2 2သိန်း2 2သန်း2 2ကုဋေ2"
  );
  return it;
}

/// Words with a space in front, but now each with one on both sides, so that a word can be replaced without looking at its neighbours.
static std::string text_spaced(const std::string& words) {
  return prelude::cat(prelude::drop_text(1, prelude::join(prelude::split(words, " "), "  ")), " ");
}

/// The signs that take the places of the digits in `text_number_words` while a text is worked on. They're never in a word.
static std::string text_sign_of(const std::string& digit) {
  return prelude::char_of(prelude::minus(prelude::code_of(digit), 48));
}

/// How each number is divided into words, and what it's replaced with.
static const List<std::pair<std::string, std::string>>& text_numbers() {
  static const List<std::pair<std::string, std::string>> it = prelude::map(
    prelude::split(text_number_words(), " "),
    [&](const std::string& entry) -> std::pair<std::string, std::string> {
      std::string word = prelude::take_text(
        prelude::minus(prelude::length(entry), 2),
        prelude::drop_text(1, entry)
      );
      std::string word2 = text_normal(word);
      return std::pair<std::string, std::string>{
        text_spaced(
          text_words_text(prelude::fold<TextWords>(text_codes(word2), text_words_add, TextWords{}))
        ),
        prelude::cat(
          text_sign_of(prelude::take_text(1, entry)),
          word2,
          text_sign_of(prelude::drop_text(prelude::minus(prelude::length(entry), 1), entry))
        )
      };
    }
  );
  return it;
}

/// Makes one word out of the words of each number.
static std::string text_join_numbers(const std::string& words) {
  std::string marked = prelude::fold<std::string>(
    text_numbers(),
    [&](const std::string& text, const std::pair<std::string, std::string>& x) -> std::string {
      const std::string& word = x.first;
      const std::string& sign = x.second;
      return prelude::join(prelude::split(text, word), sign);
    },
    text_spaced(words)
  );
  std::string joined = prelude::fold<std::string>(
    List<std::string>{"12", "32", "21", "22", "41", "43"},
    [&](const std::string& text, const std::string& pair) -> std::string {
      return prelude::join(
        prelude::split(
          text,
          prelude::cat(text_sign_of(prelude::take_text(1, pair)), text_sign_of(prelude::drop_text(1, pair)))
        ),
        ""
      );
    },
    marked
  );
  return prelude::fold<std::string>(
    List<std::string>{"1", "2", "3", "4"},
    [&](const std::string& text, const std::string& sign) -> std::string {
      return prelude::join(prelude::split(text, text_sign_of(sign)), " ");
    },
    joined
  );
}

std::string text_plain(const std::string& text) {
  std::string normal = text_strip(text_normal(text));
  TextWords words = prelude::fold<TextWords>(text_codes(normal), text_words_add, TextWords{});
  std::string found = words.southeast ? text_join_numbers(text_words_text(words)) : text_words_text(words);
  std::string found2 = prelude::join(
    prelude::filter(prelude::split(found, " "), [&](const std::string& word) { return !word.empty(); }),
    " "
  );
  return found2.empty() ? normal : found2;
}

}  // namespace decorum::core
