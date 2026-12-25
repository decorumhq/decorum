# Where the shared core differs from the first TypeScript version

The core in Lean does what version 0.1 of the TypeScript library did, apart from what's listed here. The scripts in `compare/` check that
there are no other differences. They look for the names in the headings, so a new difference needs a section here.

## Texts, JSON and values

`conformance/compare/texts.ts` compares them. The old results are those of Node with ICU 78.3 (Unicode 17, CLDR 48).

### `words-without-spaces`

In Chinese, Japanese, Thai, Lao, Khmer, Burmese and a few smaller languages of the region, every character is a word of its own, and in the
languages with vowel signs every letter with its signs. Node divided these languages with dictionaries. A dictionary divides the same words
differently depending on what's around them, so Node missed 230 of 3,090 quotes that users would expect to be found. Now they're all found.
Unicode keeps a run of Katakana together. We don't, because "チーズバーガー" is a quote from チーズバーガーセット.

| Text | Before | Now |
| --- | --- | --- |
| 我想订星期五晚上七点的两人桌 | 我想 订 星期五 晚上 七 点 的 两 人 桌 | 我 想 订 星 期 五 晚 上 七 点 的 两 人 桌 |
| カードを二十五枚 | カード を 二 十五 枚 | カ ー ド を 二十五 枚 |
| ยี่สิบห้าคน | ยี่สิบ ห้า คน | ยี่สิบห้า ค น |

A part of a longer word counts as a quote then. A part of a number doesn't, because all signs or words of a number are one word: 五十块 isn't a
quote from 二百五十块, and ห้าคน isn't one from ยี่สิบห้าคน. There are two exceptions. The number of a weekday ends before a time, so 星期五
and 七点 are both quotes from 星期五七点. And 十 ends before an Arabic digit, as in 大年三十10:30. If it isn't clear where a number starts, it's one
number. So 周五 isn't a quote from 周五十五个人 any more, which can mean "Friday, 15 people" or "week 55".

Signs of these languages that aren't letters or digits, such as ⺀ or ႞, don't count as words any more. And a _ or an apostrophe right next to a
Thai letter or to Katakana isn't a part of its word.

Three things aren't covered. In languages with spaces, numbers in words are still separate words, so "fifty dollars" is a quote from "two hundred
fifty dollars", as before. Digits right before a Thai number word are separate, too, so "5" is a quote from "5ล้าน". And formal Chinese digits
such as 伍 are ordinary characters.

### `greek-sigma`

ς and σ are the same letter in `plain` and everywhere else where case doesn't matter. Before, ΟΔΟΣ became οδος and its quote could be missed if
the user wrote it with the other sigma. Now it's always οδοσ.

### `lost-words`

Node lost a letter that's followed by a mark from another script, or by an invisible joiner and an emoji. Of 각́ 한 only 한 was left. Now 각́ is a
word, too. The same goes for 々 between Latin letters, and for a few marks of old scripts, such as 𖿤 in Khitan. And an invisible joiner in
front of a letter sign like 🅿 isn't a part of the word any more.

Node also lost a Korean syllable in front of any invisible character, and a word that ends in _ or a Hebrew one that ends in an apostrophe if a mark or
an invisible character follows. That happens in real texts: רח' with a sign for the writing direction behind it is an abbreviation of "street".

### `many-marks`

If a letter has more than 30 marks on it, such as accents, only 30 at a time are put in order. No language needs that many. But putting 50,000
of them in order took a minute, so one message could have stopped a server. Unicode has the same limit for texts that are read bit by bit.

### `forms-of-characters`

When a phone line or a player says how far a text was heard, both texts are compared in their simplest form (NFKC). Before, it was NFC, which keeps
wide letters and ligatures. Of "Ｈｉ, there", nothing counted as heard if the report was "Hi". Now it's "Ｈｉ".

### `json-limits`

JSON is refused if it's deeper than 100 levels, longer than 10 million characters, or has a number that other languages would read as infinite or
as zero. Those are the ones above 1.7976931348623157e308 and below 3e-324. JavaScript read 1e400 as infinity and wrote it as `null`, and turned
1e-400 into 0. The message says what's wrong and where, such as "line 3, character 17".

### JSON keeps what's written

- The fields of an object keep their order. JavaScript moved names like "10" to the front.
- Numbers keep all their digits. JavaScript turned 12345678901234567890 into 12345678901234567000.
- If an object has the same name twice, both are kept. JavaScript only kept the last one, and `Json.get` still returns that. `Json.same` looks at
  both, in any order.
- Half of a surrogate pair, like `"\ud83d"`, becomes U+FFFD, because texts in most languages can't have it.

### `long-numbers`

The kind `number` refuses numbers with more than 15 digits, with a problem that tells the model why. JavaScript changed the last digits without
a word: 12345678901234567890 became 12345678901234567000.

### `year-zero`

There's no 0000-01-01 in the calendar. JavaScript took it and said "Saturday, January 1, 1".

### `code-points`

Lengths count characters (Unicode code points). JavaScript counted some characters twice, such as emoji. For values, this only changes the limit of 254 for
an email address.

### `two-locales`

Of 945 locales, two are said differently:

- `ku-IQ`: Node has no data for it and said "2026 M01 1, Thu 6:05 PM". Now it's like `ku`: "pêncşem, 1ê rêbendana 2026an 18:05".
- `kok-IN`: Node said "PM 6:05", but "6:05 PM" for `kok-Deva-IN`, which is the same locale. Now it's "6:05 PM" for both.

### `persian-calendar`

From March 20, 2124, Persian dates can be a day off. ICU has a list of years after that whose leap days don't follow the rule. We only have the
rule.

### Old dates

In the Persian calendar, there are no dates before the year 623, so they keep the day and the year of our calendar. ICU counted years below zero. In
Thai, dates before October 15, 1582 are in our calendar, too. ICU took the old Julian one there, but only in Thai.

### Locales that are refused

A date or a time in a locale that we don't know is refused at the start. Before, the dates came out in the language of the machine. This is also the
case for:

- extensions and variants, such as `en-US-u-hc-h23`, which worked before,
- `cnr`, `drw`, `jaw`, `prs` (Dari), `swc` and `tnf`, which are old tags for others. For Dari, it's `fa-AF`,
- `ars` with a region. `ars` by itself works, and so does `ar-SA`.

Languages without dates in the tables, such as `ht` (Haitian Creole) and `arz` (Egyptian Arabic), can be languages of an agent and have their
English names. Node didn't have their dates either. In a name with a rare script, the script is a code now: `mn-Mong` is "Mongolian (Mong)".

On Node with an ICU older than 78, some texts change, because the tables are from CLDR 48.

### `names-with-regions`

"Spanish" now finds `es-MX` if there's no other Spanish, and "Arabic" finds `ars`. Before, only "Mexican Spanish" and "español de México"
did. "Spanish (Mexico)" is `es-MX`, too. A name with a region that isn't in the list, or that's in the language itself, such as "español
(México)", finds the first entry of that language, even if it has another region. In `dz`, `kk-Arab`, `ksh`, `nmg` and `ku-IQ`, a name with a region in the language itself isn't found, but the tag and the
English name are.

### Sentences don't depend on the machine

On a machine that was set to Greek, a semicolon ended a sentence. Now it doesn't, on any machine.
