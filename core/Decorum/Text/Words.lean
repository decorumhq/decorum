import Decorum.Text.Normal

/-!
# The words of a text, to find quotes in it

The rules are those of Unicode (UAX 29), without dictionaries. In Chinese and Japanese, every character is a word, and in Thai, Lao, Khmer and
Burmese every letter with its marks. A dictionary would divide the same words differently, depending on what's around them, and then some
quotes wouldn't be found. Unicode keeps Katakana together, but then nobody could quote チーズバーガー from チーズバーガーセット.

Numbers are the exception, because "fifty" isn't a quote from "two hundred and fifty": the characters of 二百五十 are one word, and so are
those of ยี่สิบห้า.
-/

namespace Decorum
namespace Text

/-! ## The roles in the table -/

def aLetter := 1
def hebrew := 2
def digit := 3
def connector := 5
def midLetter := 6
def midNumber := 7
def midBoth := 8
def apostrophe := 9
def quotes := 10
/-- Marks and invisible characters. They belong to what comes before them. -/
def attached := 11
def alone := 12
def hangul := 13
/-- Chinese digits like 五, and the signs for tens like 十. -/
def hanDigit := 14
def hanTen := 15
/-- 期 as in 星期五, before the number of a weekday. -/
def beforeWeekday := 16
/-- 点 and 号, behind the number in a time or a date. -/
def afterClock := 17
/-- The letters of Thai, Lao, Khmer and Burmese. -/
def southeast := 18
/-- The signs for larger units, such as 百 and 万. -/
def hanHundred := 19
/-- Not in the table: a Chinese digit behind `beforeWeekday`. -/
def weekday := 20

def isWestern (k : Nat) : Bool := k == aLetter || k == hebrew
def isHan (k : Nat) : Bool := k == hanDigit || k == hanTen || k == hanHundred
def isSpoken (k : Nat) : Bool := (1 ≤ k && k ≤ 3) || 12 ≤ k

/-- Whether two neighbours are in the same word. -/
def joins (a b : Nat) : Bool :=
  if b == connector then a == digit || a == connector || isWestern a
  else if isWestern a then isWestern b || b == digit
  else if a == digit then isWestern b || b == digit || b == hanTen || b == hanHundred
  else if a == connector then isWestern b || b == digit
  -- 1万5千 is a number, but nobody writes 十5. In 大年三十10:30, a time comes after a day.
  else if a == hanHundred then isHan b || b == digit
  else (isHan a && isHan b) || (a == hangul && b == hangul)

/-- Whether `mid` may stand inside a word behind `a`, like the point in "3.5" and the apostrophe in "don't". It depends on what comes
next. -/
def mayHold (a mid : Nat) : Bool :=
  (isWestern a && (mid == midLetter || mid == midBoth || mid == apostrophe))
    || (a == hebrew && mid == quotes)
    || (a == digit && (mid == midNumber || mid == midBoth || mid == apostrophe))
    -- 星期五十点 is ten o'clock on Friday. In 一个星期五十块, it's fifty.
    || (a == weekday && (mid == hanTen || mid == hanHundred))

/-- Whether the word goes on with `b` behind `mid`. -/
def resolves (a mid b : Nat) : Bool :=
  if a == digit then b == digit else if mid == quotes then b == hebrew else isWestern b

/-- A text that is being divided into words. -/
structure Words where
  /-- The words so far, each with a space in front. -/
  done : Growing := {}
  /-- Whether the last word can go on. -/
  inside : Bool := false
  /-- What only belongs to a word if the right thing follows. -/
  held : Growing := {}
  mid : Nat := 0
  last : Nat := 0
  /-- Whether there are letters whose numbers have to be found with `joinNumbers`. -/
  southeast : Bool := false

/-- Starts again with a character that doesn't belong to what comes before it. -/
def Words.start (w : Words) (k : Nat) (c : String) : Words :=
  { w with
    done := if isSpoken k then w.done.add (" " ++ c) else w.done
    inside := isSpoken k
    held := if k == connector then Growing.add {} c else {}
    mid := k
    last := if k == hanDigit && w.last == beforeWeekday then weekday else k
    southeast := w.southeast || k == Text.southeast }

/-- Adds a character while nothing is held. -/
def Words.go (w : Words) (k : Nat) (c : String) : Words :=
  if w.inside && joins w.last k then { w with done := w.done.add c, last := k }
  else if w.inside && mayHold w.last k then { w with held := Growing.add {} c, mid := k }
  else w.start k c

/-- Decides that what is held belongs to the word. -/
def Words.keep (w : Words) (last : Nat) : Words := { w with done := w.done.add w.held.text, held := {}, last }

/-- Adds a code point. -/
def Words.add (w : Words) (code : Nat) : Words :=
  let k := digitAt wordRows (wordClass code)
  let c := if code == 0x2019 then "'" else smallText code
  if k == attached then
    if !w.held.isEmpty then { w with held := w.held.add c }
    else if w.inside then { w with done := w.done.add c }
    else w
  else if w.held.isEmpty then w.go k c
  else if !w.inside then
    if joins connector k then { w with done := w.done.add (" " ++ w.held.text ++ c), inside := true, held := {}, last := k }
    else w.start k c
  else if w.last == weekday then
    if isHan k then { w with held := w.held.add c }
    else if k == afterClock then { w with done := w.done.add (" " ++ w.held.text) }.start k c
    else (w.keep w.mid).go k c
  else if resolves w.last w.mid k then { w.keep k with done := (w.keep k).done.add c }
  else if w.last == hebrew && w.mid == apostrophe then (w.keep k).start k c
  else w.start k c

/-- The words so far, each with a space in front. -/
def Words.text (w : Words) : String :=
  if w.inside && ((w.last == hebrew && w.mid == apostrophe) || w.last == weekday) then (w.keep 0).done.text else w.done.text

/-! ## Numbers in Thai, Lao, Khmer and Burmese -/

/-- Words for numbers, as in CLDR's rules for spelling them out, apart from the large ones in Lao, which CLDR has in Thai. In front and behind,
they have a digit that says what they join with: 1 is for a digit, 2 for ten, a hundred and so on. Longer words come before their parts.

In Burmese, the word for two also means year, and 10 years are written like 12. So it has a 3 in front and doesn't join with a ten before it, unless
that has the ending for it, a 4. -/
def numberWords : String :=
  "1ศูนย์1 1หนึ่ง1 1สอง1 1สาม1 1สี่1 1ห้า1 1หก1 1เจ็ด1 1แปด1 1เก้า1 1เอ็ด1 1ยี่1 2สิบ2 2ร้อย2 2พัน2 2หมื่น2 2แสน2 2ล้าน2 "
  ++ "1ສູນ1 1ໜຶ່ງ1 1ນຶ່ງ1 1ສອງ1 1ສາມ1 1ສີ່1 1ຫ້າ1 1ຫົກ1 1ເຈັດ1 1ແປດ1 1ເກົ້າ1 1ເອັດ1 2ສິບ2 2ຊາວ2 2ຮ້ອຍ2 2ພັນ2 2ໝື່ນ2 2ແສນ2 2ລ້ານ2 "
  ++ "1សូន្យ1 1ប្រាំមួយ1 1ប្រាំពីរ1 1ប្រាំបី1 1ប្រាំបួន1 1មួយ1 1ពីរ1 1បី1 1បួន1 1ប្រាំ1 2ដប់2 2ម្ភៃ2 2សាមសិប2 2សែសិប2 2ហាសិប2 2ហុកសិប2 2ចិតសិប2 "
  ++ "2ប៉ែតសិប2 2កៅសិប2 2រយ2 2ពាន់2 2ម៉ឺន2 2សែន2 2លាន2 2កោដិ2 "
  ++ "1သုည1 1တစ်1 1သုံး1 1လေး1 1ငါး1 1ခြောက်1 1ခုနှစ်1 1ခုနစ်1 1ရှစ်1 1ကိုး1 3နှစ်1 2ဆယ့်4 2ဆယ်2 2ရာ့4 2ရာ2 2ထောင့်4 2ထောင်2 2သောင်း2 2သိန်း2 2သန်း2 2ကုဋေ2"

/-- Words with a space in front, but now each with one on both sides, so that a word can be replaced without looking at its neighbours. -/
def spaced (words : String) : String := drop 1 ("  ".intercalate (words.splitOn " ")) ++ " "

/-- The signs that take the places of the digits in `numberWords` while a text is worked on. They're never in a word. -/
def signOf (digit : String) : String := ofCode (code digit - 48)

/-- How each number is divided into words, and what it's replaced with. -/
def numbers : List (String × String) :=
  (numberWords.splitOn " ").map fun entry =>
    let word := take (length entry - 2) (drop 1 entry)
    let word := normal word
    (spaced (((codes word).foldl Words.add {}).text), signOf (take 1 entry) ++ word ++ signOf (drop (length entry - 1) entry))

/-- Makes one word out of the words of each number. -/
def joinNumbers (words : String) : String :=
  let marked := numbers.foldl (fun text (word, sign) => sign.intercalate (text.splitOn word)) (spaced words)
  let joined := ["12", "32", "21", "22", "41", "43"].foldl
    (fun text pair => "".intercalate (text.splitOn (signOf (take 1 pair) ++ signOf (drop 1 pair)))) marked
  ["1", "2", "3", "4"].foldl (fun text sign => " ".intercalate (text.splitOn (signOf sign))) joined

/-- The words of a text in small letters and without punctuation, so that quotes can be found in it. A text without words, such as "👍" or
"?", is returned as it is, because it also says something. The result is only empty if the text was. -/
def plain (text : String) : String :=
  let normal := strip (normal text)
  let words := (codes normal).foldl Words.add {}
  let found := if words.southeast then joinNumbers words.text else words.text
  let found := " ".intercalate ((found.splitOn " ").filter fun word => !word.isEmpty)
  if found.isEmpty then normal else found

end Text
end Decorum
