import Conformance.Lines

/-!
# Cases for the basic operations and for reading JSON

`lake exe operations` writes them, one per line. `conformance/README.steps.md` describes the lines. The functions come from
`Conformance.Operations`, and the types from `Render.Modules`.
-/

namespace Conformance
open Decorum hiding Json
open Decorum.Operations
open Lean (Json)

/-! ## Unusual values -/

class Samples (α : Type) where
  samples : List α
export Samples (samples)

def largest : Nat := 9007199254740991

instance : Samples Bool := ⟨[false, true]⟩
-- As code points, these are the first and the last ones that take one, two, three or four bytes, and the ones around the surrogates.
instance : Samples Nat := ⟨[0, 1, 2, 7, 10, 65, 0x7f, 0x80, 0xe9, 0x7ff, 0x800, 0xd7ff, 0xd800, 0xdfff, 0xe000, 0xfffd, 0xffff, 0x10000,
  0x1f600, 0x10ffff, 0x110000, largest]⟩
instance : Samples Int := ⟨[0, 1, -1, 2, -7, 10, largest, -largest]⟩
instance : Samples String := ⟨
  ["", " ", "a", "A", "aa", "aaa", "aba", "ab", "aabaaab", "aab", "İ", "é", "e\u0301", "É", "ß", "日本", "本", "😀", "a😀b", "👨‍👩‍👧", "\u0000",
   "$&", "\\n", "\"", " \t\r\n a b \n", "\u00a0a\u00a0", "\u2028", "\ufeffa", "\u000ba\u001f", "0", "Zz[@`{", "null",
   -- The first of these comes before the second, also where a text is a list of UTF-16 units.
   "\uffff", String.ofList [Char.ofNat 0x10ffff], "😀\uffffa",
   -- JSON, and texts in it that don't end.
   "{\"a\":[1,\"b\\\"\\\\\",\n]}", "\"a\nb\"c\\", "\"\\\u0001\"", "\"\\", "\u0008\u000c\u007f<&>"]⟩
instance : Samples Trust := ⟨[.assumed, .heard, .verified]⟩
instance : Samples Test := ⟨[.holds, .known, .is "", .is "é", .isNot "é", .atMost 0, .atMost (-1), .atLeast 0, .atLeast largest]⟩
instance : Samples Need := ⟨[{ fact := "" }, { fact := "é" }, { fact := "é", trust := .verified }, { fact := "é", test := .is "a" }]⟩

/-- No items, one, all of them, and one twice. -/
def listsOf (all : List α) : List (List α) :=
  [[], all.take 1, all, all.take 2 ++ all.take 1, all.reverse.take 2]

instance [Samples α] : Samples (Option α) := ⟨none :: samples.map some⟩
instance [Samples α] : Samples (List α) := ⟨listsOf samples⟩
instance [Samples α] [Samples β] : Samples (α × β) := ⟨(samples.take 5).flatMap fun a => (samples.take 5).map fun b => (a, b)⟩

instance : Samples Tree := ⟨
  let some_ := [.none, .Tree .none (.list [.none]), .list [], .named "é" none, .named "é" (some .none), .named "" (some (.Tree .none .none))]
  some_ ++ [.list some_, .named "x" (some (.list some_)), .Tree (.Tree (.Tree (.list some_) .none) .none) (.list [.list some_])]⟩
instance : Samples Branch := ⟨
  let some_ : List Branch := [{}, { text := "é" }, { text := "é", best := some { text := "b" } }, { twigs := [{}, { text := "é", twigs := [{}] }] }]
  some_ ++ [{ text := "all", twigs := some_, best := some { twigs := some_ } }]⟩

instance : Samples Answered := ⟨
  let some_ : List Decorum.Json := [.null, .bool true, .num "-1.5", .str "é", .list [.null, .num "0"], .obj [("", .list []), ("kind", .str "null")]]
  some_.map fun data => { data, more := some_, last := some_.getLast? }⟩

/-! ## Calls -/

instance (priority := low) [Wire α] : Cases α := ⟨fun a => [([], wire a)]⟩
instance [Samples α] [Wire α] [Cases β] : Cases (α → β) :=
  ⟨fun f => samples.flatMap fun a => (Cases.cases (f a)).map fun (as, r) => (wire a :: as, r)⟩

/-- Whether all numbers can be held by all languages. The results of the others don't matter. -/
partial def fits : Json → Bool
  | .num n => n.exponent == 0 && -most ≤ n.mantissa && n.mantissa ≤ most
  | .arr items => items.all fits
  | .obj fields => fields.toList.all fun (_, x) => fits x
  | _ => true

/-- A few hundred of them, from everywhere in the list. -/
def some_ (all : List α) : List α :=
  if all.length ≤ 300 then all else (all.zipIdx.filter fun (_, i) => i * 7919 % all.length < 300).map (·.1)

def calls : List Json :=
  (all_operations : List (String × List (List Json × Json))).flatMap fun (name, cases) =>
    (some_ (cases.filter fun (_, r) => fits r)).map fun (args, r) =>
      Json.mkObj [("kind", "call"), ("name", name), ("args", Json.arr args.toArray), ("value", r)]

/-- The user wants 2,000 things that this agent doesn't have. The engine drops each of them in a move of its own, all in one step. -/
def manyMoves : Json :=
  let agent : Agent := { role := "", facts := [] }
  let state : State := { wants := (List.range 2000).map fun n => s!"thing {n}" }
  Json.mkObj [("kind", "call"), ("name", "step"), ("args", Json.arr #[wire agent, wire 1000, wire Event.tick, wire state]),
    ("value", wire (step agent 1000 .tick state))]

/-- An object keeps its fields in the order that they were written in. `Lean.Json` sorts them, so this line is a text. -/
def inOrder : String :=
  "{\"args\":[{\"data\":{\"b\":[{\"z\":1,\"y\":[1.50,-0,1e21]}],\"a\":\"\\ud83d\\ude00\"},\"last\":{\"kind\":\"null\",\"\":[]}}],\"kind\":\"call\"," ++
  "\"name\":\"Operations.dataOf\",\"value\":" ++ (wire (dataOf { data := .obj [("b", .list [.obj [("z", .num "1"), ("y",
    .list [.num "1.5", .num "0", .num "1e+21"])]]), ("a", .str "😀")], last := some (.obj [("kind", .str "null"), ("", .list [])]) })).compress ++ "}"

/-! ## Reading -/

/-- An object with one field changed, left out or added. The new value is JSON as it could come in. -/
def changed (j : Json) (name : String) (value : Option String) : Option String :=
  match j with
  | .obj fields =>
    let others := (fields.toList.filter fun (k, _) => k != name).map fun (k, v) => (k, v.compress)
    let all := others ++ (value.map fun v => (name, v)).toList
    some ("{" ++ ",".intercalate (all.map fun (k, v) => (Lean.Json.str k).compress ++ ":" ++ v) ++ "}")
  | _ => none

/-- JSON that fits few types. -/
def awkward : List String :=
  ["null", "true", "0", "-0", "1.0", "1.5", "1e3", "1.250e2", "120e-1", "-1", "-0.0", "9007199254740991", "9007199254740992",
   "-9007199254740991", "-9007199254740992", "\"\"", "\"x\"", "\"\\ud83d\\ude00\"", "\"a\\ud83db\\ude00\"", "\"\\ud83d\\u0041\\ud83d\\ud83d\\ude00\"", "\"\\ud83d\\ue000\"",
   "[]", "[null]", "[0,\"\"]", "[[]]", "{}", "{\"kind\":\"none\"}", "{\"kind\":1}"]

def readings (t : Known) : List String :=
  let whole := t.shapes.map fun j => (((t.again j).toOption).getD j)
  let names (j : Json) : List String := match j with
    | .obj fields => fields.toList.map (·.1)
    | _ => []
  awkward ++ t.shapes.map (·.compress) ++ whole.map (·.compress)
    ++ whole.filterMap (fun j => changed j "né" (some "null"))
    ++ whole.flatMap (fun j => (names j).filterMap fun n => changed j n none)
    ++ whole.flatMap (fun j => (names j).flatMap fun n => awkward.filterMap fun v => changed j n (some v))

/-- 120 lists and objects inside of each other. Every reader has to manage that with a small stack. -/
def deep : String :=
  String.join (List.replicate 60 "{\"a\":[") ++ String.join (List.replicate 60 "]}")

def reads : List Json := (all_types : List Known).flatMap fun t =>
  (readings t ++ if t.name == "Json" then [deep] else []).eraseDups.map fun text =>
  let result := match (Json.parse text).toOption.map t.again with
    | some (.ok j) => ("value", j)
    | some (.error e) => ("error", Lean.Json.str e)
    | none => panic! s!"{text} isn't JSON"
  Json.mkObj [("kind", "read"), ("type", t.name), ("json", text), result]

/-- Texts that are almost JSON. Some libraries read a few of them anyway. -/
def broken : List String :=
  ["", " ", "[", "{", "]", "}", ",", "[1", "[1,", "[1,]", "[,1]", "[1 2]", "[1]]", "[1}", "1 2", "{\"a\"}", "{\"a\":}", "{\"a\":1", "{\"a\":1,}", "{\"a\" 1}",
   "{\"a\":1 \"b\":2}", "{\"a\",1}", "{a:1}", "{1:1}", "{null:1}", "{,}", "[1:2]", "\"", "\"a", "\"a\nb\"", "\"\t\"", "\"\u0000\"", "\"\\x\"", "\"\\u12\"", "\"\\u12g4\"",
   "\"\\u１２３４\"", "\"\\u+123\"", "\"\\\n\"", "\"\\", "\"\\\"", "'a'", "nul", "nulll", "True", "NaN", "[NaN]", "Infinity", "-Infinity", "undefined", "01", "-01", "00", "1.",
   "-.5", ".5", "+1", "-", "- 1", "1e", "1e+", "1.e1", "0x10", "1_000", "1f", "１", "\ufeff1", "\u00a01", "\u000b1", "\u000c1", "1\u0000", "// 1\n1", "/**/1", "\"a\" \"b\"", "\"a\"b",
   -- Nobody may use up the stack with this.
   String.join (List.replicate 100000 "["), String.join (List.replicate 100000 "{\"a\":")]

/-- What Lean's own reader and that of the core refuse. -/
def refused : List Json := broken.map fun text =>
  match Json.parse text, Decorum.Json.read text with
  | .error _, .wrong _ => Json.mkObj [("kind", "broken"), ("json", text)]
  | _, _ => panic! s!"{text} is JSON"

end Conformance

def main : IO Unit := do
  let out ← IO.getStdout
  out.putStrLn Conformance.inOrder
  for j in Conformance.calls ++ [Conformance.manyMoves] ++ Conformance.reads ++ Conformance.refused do out.putStrLn j.compress
