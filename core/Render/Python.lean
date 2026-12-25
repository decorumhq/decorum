import Render.Language
import Render.Lists

/-!
# Python

Values are frozen dataclasses, tuples and texts, so nobody can change a state by accident. A union is one class for each constructor, an
enumeration is a `Literal`, and `None` is `none`. `adapters/python/src/decorum_ai/_prelude.py` has the operations that Python doesn't
have, and `_place.py` next to it reads JSON.

The oldest Python for this is 3.11. An expression in an f-string can't have quotes, backslashes or line breaks there. A statement
ends at the end of its line, so the printer never breaks one, and leaves the layout to `ruff`.
-/

namespace Render.Python
open Lean (Name Format format)
open Std.Format

/-! ## Names -/

/-- Words of the language. A field can't have these names either. -/
def keywords : List String :=
  ["and", "as", "assert", "async", "await", "break", "class", "continue", "def", "del", "elif", "else", "except", "finally", "for",
   "from", "global", "if", "import", "in", "is", "lambda", "nonlocal", "not", "or", "pass", "raise", "return", "try", "while", "with", "yield"]

/-- The names of `_prelude.py`. -/
def prelude : List String :=
  ["as_json", "byte_at", "char_of", "code_of", "div", "filter_map", "find_some", "first", "flat_map", "fold", "has", "last", "lower", "map_some", "mod",
   "or_else", "pieces_of", "replace", "some", "split", "take_while", "to_list", "tokens_of", "unreachable"]

/-- The names of `_place.py`. -/
def place : List String := ["flag", "integer", "items", "natural", "option", "pair", "text"]

/-- Constants are in capitals. -/
def special (p : Program) (n : Name) : Option String :=
  (p.decls.find? (·.name == n)).bind fun
    | .const .. => some (snake (p.parts n)).toUpper
    | _ => none

def names : Names where
  type := pascal
  value := fun _ => snake
  field := fun f => avoid keywords (snake [f])
  var := fun v => snake [v]
  ctor := fun type c => pascal (type ++ [c])
  together := true
  none_ := "None"
  reserved := keywords ++ prelude ++
    ["all", "any", "bool", "dataclass", "filter", "int", "isinstance", "len", "list", "map", "max", "min", "next", "object", "range", "set", "sorted", "str",
     "sum", "tuple", "type", "zip",
     -- What comprehensions use for an item without a name.
     "part"]
  special

/-! ## Layout -/

def indented (body : List Format) : Format := nest 4 (hard ++ lines (if body.isEmpty then ["pass"] else body))

/-- Everything on one line. -/
def flat (f : Format) : String := f.pretty 1000000

def args (es : List Format) : Format := "(" ++ joinSep es ", " ++ ")"
def callOf (f : String) (es : List Code) : Code := { text := text f ++ args (es.map (·.text)) }
def infix_ (p : Nat) (sym : String) (a b : Code) : Code := { text := f!"{a.at p} {sym} {b.at (p + 1)}", prec := p }

/-- With parentheses around an `and`, which binds more tightly than `or`, but not everybody knows that. -/
def either (a b : Code) : Code := { text := f!"{if a.prec == 4 then a.text else a.at 6} or {b.at 6}", prec := 4 }

/-- `a < b < c` means something else in Python, so neither side can be a comparison. -/
def compare (sym : String) (a b : Code) : Code := { text := f!"{a.at 11} {sym} {b.at 11}", prec := 9 }

def tuple (es : List Format) : Code := match es with
  | [one] => f!"({one},)"
  | es => args es

/-- `braces` is for the text in an f-string. -/
def escaped (s : String) (braces := false) : String := String.join <| s.toList.map fun c =>
  if braces && (c == '{' || c == '}') then String.ofList [c, c] else if (escape c).length == 1 && isHidden c then "\\u" ++ hex c.toNat 4
  else escape c

def quote (s : String) : String := "\"" ++ escaped s ++ "\""

/-! ## Types -/

partial def ty (t : Ty) : P String := do
  match t with
  | .bool => return "bool"
  | .nat | .int => return "int"
  | .str => return "str"
  | .unit => return "None"
  | .list a => return s!"tuple[{← ty a}, ...]"
  | .opt a => return s!"{← ty a} | None"
  | .pair a b => return s!"tuple[{← ty a}, {← ty b}]"
  | .fn args r => return s!"Callable[[{", ".intercalate (← args.mapM ty)}], {← ty r}]"
  | .named n => typeName n

/-! ## Expressions -/

/-- `(x := …)` isn't allowed in the list that a comprehension goes through. -/
def assigns (c : Code) : Bool := ((flat c.text).splitOn ":=").length > 1

section
variable (print : Ex → P Code)

/-- A condition. An empty text or tuple counts as false there. -/
partial def truth (e : Ex) : P Code := do
  match e with
  | .op .not [.op .listIsEmpty [a]] | .op .not [.op .strIsEmpty [a]] => print a
  | .op .not [.op .not [a]] => truth a
  | .op .and [a, b] => return infix_ 5 "and" (← truth a) (← truth b)
  | .op .or [a, b] => if e.all.any (· matches .isCtor ..) then print e else return either (← truth a) (← truth b)
  | e => print e

mutual

/-- `f(x) for x in xs if g(x)`, without parentheses. `none` if one of the lists has a `:=` in it. -/
partial def generator (e : Ex) : P (Option Format) := do
  let some (body, clauses) ← made e | return none
  return some f!"{body.at 2}{clauses}"

/-- The value for each item, and the clauses with `for` and `if`. -/
partial def made (e : Ex) : P (Option (Code × Format)) := do
  match e with
  | .op .listMap [l, .lam [(x, t)] b _] => over x t l [] fun clauses => return some (← print b, clauses)
  | .op .listFilter [l, .lam [(x, t)] test _] => over x t l [test] fun clauses => return some (← print (.var x), clauses)
  | .op .listFilterMap [l, .lam [(x, t)] (.ite c (.some v) (.none _) _) _] => over x t l [c] fun clauses => return some (← print v, clauses)
  | .op .listFilterMap [l, .lam [(x, t)] (.ite c (.none _) (.some v) _) _] =>
    over x t l [.op .not [c]] fun clauses => return some (← print v, clauses)
  | .op .listFlatMap [l, .lam [(x, t)] b _] => over x t l [] fun clauses => do
    if b.isMade then
      let some (body, more) ← made b | return none
      return some (body, clauses ++ more)
    let some list ← iterable b | return none
    return some ("part", clauses ++ f!" for part in {list}")
  | _ => return none

partial def over (x : String) (t : Ty) (l : Ex) (tests : List Ex) (k : Format → P (Option (Code × Format))) : P (Option (Code × Format)) := do
  let s := sourceOf x l
  let some list ← iterable s.list | return none
  withVars [(x, t)] do
    let tests ← (s.tests ++ tests).mapM fun e => return f!" if {(← truth print e).at 3}"
    k (f!" for {← varName x} in {list}" ++ join tests)

/-- A list that is only gone through once, so it doesn't have to be a tuple. -/
partial def iterable (l : Ex) : P (Option Format) := do
  if l.isMade then
    let some g ← generator l | return none
    return if assigns g then none else some f!"({g})"
  let c ← print l
  return if assigns c then none else some (c.at 3)

end

/-- `any(…)`, `", ".join(…)` or `tuple(…)` of a list. -/
def gathered (f : String) (l : Ex) : P Code := do
  if let some g ← generator print l then return f!"{f}({g})"
  match l with
  | .op .listMap [l, g] => return callOf f [callOf "map" [← print g, ← print l]]
  | .op .listFilter [l, g] => return callOf f [callOf "filter" [← print g, ← print l]]
  | .op .listFlatMap [l, g] =>
    let all := callOf "flat_map" [← print l, ← print g]
    return if f == "tuple" then all else callOf f [all]
  | l => return callOf f [← print l]

/-- Whether an option has a value, and the name of the value. It's the option itself if that has a name. -/
def opened (a : Ex) (x : String) (t : Ty) (b : Ex) : P (Code × (P Code)) := do
  if a.isPath then return (← print a, print (put x (.op .optGet [a]) b))
  if b.count x == 0 then return (← print a, print b)
  let name ← varName x
  return ((f!"({name} := {(← print a).at 2})" : Format), withVars [(x, t)] (print b))

def when (yes test no : Code) : Code := { text := f!"{yes.at 3} if {test.at 3} else {no.at 2}", prec := 2 }

/-- `a, *b` for `a :: b`, and so on. -/
partial def starred (e : Ex) : P (List Format) := do
  match e with
  | .list _ es => es.mapM fun e => return (← print e).at 2
  | .cons a b => return (← print a).at 2 :: (← starred b)
  | .op .listAppend [a, b] => return (← starred a) ++ (← starred b)
  | e =>
    if e.isMade then if let some l ← iterable print e then return [f!"*{l}"]
    return [f!"*{(← print e).at 11}"]

def own (e : Ex) : P (Option Code) := do
  match e with
  | .ite c a b _ => match c with
    | .op .not [.op .listIsEmpty _] | .op .not [.op .strIsEmpty _] => return some (when (← print a) (← truth print c) (← print b))
    | .op .not [c] | .op .listIsEmpty [c] | .op .strIsEmpty [c] | .op .optIsNone [c] =>
      let c := match e with
        | .ite (.op .not _) .. => c
        | .ite (.op .optIsNone _) .. => .op .optIsSome [c]
        | _ => .op .not [.op .listIsEmpty [c]]
      return some (when (← print b) (← truth print c) (← print a))
    | c => return some (when (← print a) (← truth print c) (← print b))
  | .op .listMap _ | .op .listFilter _ | .op .listFlatMap _ => some <$> gathered print "tuple" e
  | .op .listFilterMap _ =>
    let some g ← generator print e | return none
    return some f!"tuple({g})"
  | .op .listAny [l, f] => some <$> gathered print "any" (.op .listMap [l, f])
  | .op .listAll [l, f] => some <$> gathered print "all" (.op .listMap [l, f])
  | .op .listFind [l, f] =>
    if let some g ← generator print (.op .listFilter [l, f]) then return some f!"next(({g}), None)"
    return some (callOf "next" [callOf "filter" [← print f, ← print l], "None"])
  | .op .strJoin [l, s] => some <$> gathered print s!"{(← print s).at 20}.join" l
  | .op .not [.op .strIsEmpty [a]] => return some (compare "!=" (← print a) "\"\"")
  | .cons .. | .op .listAppend _ =>
    let parts ← starred print e
    return if parts.length < 2 then none else some (tuple parts)
  | .op .not [.op (.listContains _) [l, a]] => return some (compare "not in" (← print a) (← print l))
  -- `isinstance(x, (A, B))`
  | .op .or _ =>
    let parts := spine .or e
    let types ← parts.mapM fun | .isCtor x t c => return some (x, t, c) | _ => return none
    let some ((x, t, _) :: rest) := types.mapM id | return none
    if rest.any (·.1 != x) || (← isEnum t) then return none
    return some (callOf "isinstance" [← print x, args (← (types.filterMap id).mapM fun (_, _, c) => return text (← ctorName t c))])
  | .op .optGetD [.op .optMap [a, .lam [(x, t)] b _], other] =>
    let (a, b) ← opened print a x t b
    match other with
    | .lit (.bool false) => return some (infix_ 5 "and" (compare "is not" a "None") (← b))
    | .lit (.bool true) => return some (either (compare "is" a "None") (← b))
    | other => return some (when (← b) (compare "is not" a "None") (← print other))
  | .op .optMap [a, .lam [(x, t)] b _] | .op .optBind [a, .lam [(x, t)] b _] =>
    let (a, b) ← opened print a x t b
    return some (when (← b) (compare "is not" a "None") "None")
  | .op .optGetD [a, b] | .op .optOr [a, b] =>
    if !a.isPath then return none
    return some (when (← print a) (compare "is not" (← print a) "None") (← print b))
  | _ => return none

end

/-- Texts and values as one f-string. What can't be in one is added with `+`, and so is the rest of a long text. -/
def joinedText (es : List Ex) (cs : List Code) : P Code := do
  let mut all : List Code := []
  -- The f-string so far. A text on its own is as it is, and a value too.
  let mut open_ : List (Code × Option String) := []
  for (e, c) in es.zip cs do
    if let .lit (.str s) := e then
      let long := (open_.map (·.1.text.width)).sum + s.length > 90
      if long && !open_.isEmpty then
        all := all ++ [close open_]
        open_ := []
      open_ := open_ ++ [(c, some s)]
    else
      let c : Code := { c with text := text (flat c.text) }
      if c.text.width ≤ 60 && !(flat c.text).toList.any fun ch => ch == '"' || ch == '\\' then open_ := open_ ++ [(c, none)]
      else
        let number := (← behind (← typeOf e)) matches .nat | .int
        all := all ++ (if open_.isEmpty then [] else [close open_]) ++ [if number then callOf "str" [c] else c]
        open_ := []
  match all ++ (if open_.isEmpty then [] else [close open_]) with
  | [] => return quote ""
  | first :: rest => return rest.foldl (infix_ 12 "+") first
where
  close (parts : List (Code × Option String)) : Code := match parts with
    | [(c, some _)] => c
    | parts => "f\"" ++ String.join (parts.map fun
      | (_, some s) => escaped s true
      | (c, none) => "{" ++ flat (c.at 3) ++ "}") ++ "\""

def op (o : Op) (es : List Ex) (cs : List Code) : P Code := do
  let truth : Bool := es.any fun e => e matches .lit (.bool _) | .some (.lit (.bool _))
  match o, cs with
  | .not, [a] => return { text := f!"not {a.at 6}", prec := 6 }
  | .and, [a, b] => return infix_ 5 "and" a b
  | .or, [a, b] => return either a b
  | .eq _, [a, b] => return compare (if truth then "is" else "==") a b
  | .ne _, [a, b] => return compare (if truth then "is not" else "!=") a b
  | .lt, [a, b] => return compare "<" a b
  | .le, [a, b] => return compare "<=" a b
  | .add, [a, b] => return infix_ 12 "+" a b
  | .intSub, [a, b] => return infix_ 12 "-" a b
  | .natPred, [a] => return infix_ 12 "-" a "1"
  | .mul, [a, b] => return infix_ 13 "*" a b
  | .intNeg, [a] => return { text := f!"-{a.at 15}", prec := 15 }
  | .natToInt, [a] => return a
  | .sub, [a, b] => return callOf "max" ["0", infix_ 12 "-" a b]
  | .min, _ => return callOf "min" cs
  | .max, _ => return callOf "max" cs
  | .div, _ => return callOf "div" cs
  | .mod, _ => return callOf "mod" cs
  | .strAppend, _ => joinedText es cs
  | .strIsEmpty, [a] | .listIsEmpty, [a] => return { text := f!"not {a.at 6}", prec := 6 }
  | .strSplit, _ => return callOf "split" cs
  | .strContains, _ => return callOf "has" cs
  | .strLower, _ => return callOf "lower" cs
  | .strTrim, [a] => return f!"{a.at 20}.strip(\" \\t\\n\\r\")"
  | .strChars, _ => return callOf "tuple" cs
  | .strCode, _ => return callOf "code_of" cs
  | .strOfCode, _ => return callOf "char_of" cs
  | .strLength, _ => return callOf "len" cs
  | .strTake, [n, a] => return f!"{a.at 20}[:{n.text}]"
  | .strDrop, [n, a] => return f!"{a.at 20}[{n.text}:]"
  | .strPieces, _ => return callOf "pieces_of" cs
  | .strTokens, _ => return callOf "tokens_of" cs
  | .strQuote, _ => return callOf "as_json" cs
  | .strByte, _ => return callOf "byte_at" cs
  | .strSorted, _ => return callOf "tuple" [callOf "sorted" cs]
  | .strOfNat, _ | .strOfInt, _ => return callOf "str" cs
  | .listLength, _ => return callOf "len" cs
  | .listFilterMap, _ => return callOf "filter_map" cs
  | .listFindSome, _ => return callOf "find_some" cs
  | .listTakeWhile, _ => return callOf "take_while" cs
  | .listZip, [a, b] => return callOf "tuple" [callOf "zip" [a, b, "strict=False"]]
  | .listContains _, [l, a] => return compare "in" a l
  | .listFoldl, [l, f, z] => return callOf "fold" [l, z, f]
  | .listReverse, [l] => return f!"{l.at 20}[::-1]"
  | .listHead, _ => return callOf "first" cs
  | .listLast, _ => return callOf "last" cs
  | .listTake, [l, n] => return f!"{l.at 20}[:{n.text}]"
  | .listDrop, [l, n] => return f!"{l.at 20}[{n.text}:]"
  | .listFirst, [l] => return f!"{l.at 20}[0]"
  | .listRest, [l] => return f!"{l.at 20}[1:]"
  | .optIsSome, [a] => return compare "is not" a "None"
  | .optIsNone, [a] => return compare "is" a "None"
  | .optGet, [a] => return if es.all fun e => e.isPath || e matches .op .listFirst _ | .op .optGet _ | .op .fst _ | .op .snd _ then a else callOf "some" [a]
  | .optGetD, _ | .optOr, _ => return callOf "or_else" cs
  | .optMap, _ | .optBind, _ => return callOf "map_some" cs
  | .optToList, _ => return callOf "to_list" cs
  | .fst, [a] => return f!"{a.at 20}[0]"
  | .snd, [a] => return f!"{a.at 20}[1]"
  | o, _ => fail s!"the operation {o.name}"

def keyword (f : Field) (c : Code) : Format := f!"{names.field f.name}={c.at 2}"

/-- Where a type checker would take something narrower: a `str` for `"heard"`, or a tuple without items for `()`. -/
def misleads (t : Ty) (e : Ex) : P Bool := do
  let narrower ← match ← behind t with
    | .named n => pure ((← isUnion n) || (← isEnum n))
    | t => pure !(t matches .bool | .nat | .int | .str)
  return narrower && e matches .ctor .. | .list .. | .none _ | .some _ | .ite .. | .pair .. | .cons .. | .lam .. | .op .listAppend _

def signature (ps : List (String × Ty)) (r : Ty) : P Format := do
  return args (← ps.mapM fun (n, t) => return f!"{n}: {← ty t}") ++ f!" -> {← ty r}"

def dialect : Dialect where
  ty := ty
  own := own
  condition := truth
  call := callOf
  quote := quote
  lengths := true
  textTakesNumbers := true
  true_ := "True"
  false_ := "False"
  unit := "None"
  none_ := fun _ => return "None"
  some_ := fun _ a => return a
  list := fun _ es => return tuple (es.map (·.at 2))
  append := fun _ parts => return tuple (parts.flatMap fun
    | .items es => es.map (·.at 2)
    | .all l _ => [f!"*{l.at 11}"])
  pair := fun _ _ a b => return args [a.at 2, b.at 2]
  defaults := true
  record := fun n fs => return text (← typeName n) ++ args (fs.map fun (f, c) => keyword f c)
  update := fun _ b fs => return text "replace" ++ args (b.at 2 :: fs.map fun (f, c) => keyword f c)
  ctor := fun n c fs => return text (← ctorName n c) ++ args (fs.map fun (f, c) => keyword f c)
  enumerator := fun _ c => return quote c
  field := fun a f => return f!"{a.at 20}.{names.field f}"
  isCtor := fun a n c => return callOf "isinstance" [a, ← ctorName n c]
  part := fun a _ _ f => return f!"{a.at 20}.{names.field f}"
  lam := fun ps one _ _ => do
    let some c := one | fail "a function with statements inside an expression"
    return { text := f!"lambda {", ".intercalate (ps.map (·.1))}: {c.at 2}", prec := 1 }
  ite := fun c a b => return when a c b
  op := op
  let_ := fun n t e v => do
    let type := s!": {← ty t}"
    return f!"{n}{if ← misleads t e then type else ""} = {v.text}"
  declare := fun n t => return f!"{n}: {← ty t}"
  assign := fun n v => f!"{n} = {v.text}"
  ret := fun v => f!"return {v.text}"
  if_ := fun c yes no => f!"if {c.text}:" ++ indented yes ++ (match no with
    | .nothing => nil
    | .block body => hard ++ "else:" ++ indented body
    | .if_ next => hard ++ "el" ++ next)
  switch := fun on n arms other _ => do
    let arms ← arms.mapM fun (c, vars, body) => do
      let pattern ← if ← isEnum n then pure (quote c) else
        pure s!"{← ctorName n c}({", ".intercalate (vars.map fun (f, v) => s!"{names.field f.name}={v}")})"
      return (pattern, vars.isEmpty, indented body)
    let own := (mergeArms arms).map fun (names, body) => f!"case {" | ".intercalate names}:" ++ body
    let last := other.toList.map fun body => "case _:" ++ indented body
    return [f!"match {on.text}:" ++ nest 4 (hard ++ lines (own ++ last))]
  unreachable := "unreachable()"
  loop := fun body => "while True:" ++ indented body
  goOn := "continue"
  together := some fun vs => return f!"{", ".intercalate (vs.map (·.1))} = {joinSep (vs.map (·.2.2.2.at 2)) ", "}"
  define := some fun n ps body r => return f!"def {n}{← signature ps r}:" ++ indented body

/-! ## Passes -/

/-- How often a variable is used inside of another function, where a type checker forgets what a test has shown. -/
def usedLater (e : Ex) (v : String) : Bool := e.all.any fun | .lam _ b _ => b.count v > 0 | _ => false

/-- The pattern without its variables. -/
partial def blank : Pat → Pat
  | .var _ => .any
  | .some p => .some (blank p)
  | .ctor t c fs => .ctor t c (fs.map fun (f, p) => (f, blank p))
  | p => p

/-- The last of two arms needs no test if it's for everything that the first one leaves. -/
def restOf (first last : Pat) : P Bool := do
  match first, last with
  | _, .any | .none, .some (.var _) | .some (.var _), .none | .some .any, .none => return true
  | .ctor _ a _, .ctor n b fs => return a != b && (← ctorsOf n).length == 2 && fs.all fun (_, p) => (p matches .var _ | .any)
  | _, _ => return false

/-- A `match` with two arms reads better as a condition. Its variables are written as the place that they come from, like `f.how.text`,
unless that would be too long. And if a `match` only says whether a value looks like one of the patterns, it's a test. -/
partial def plainer (e : Ex) : P Ex := do
  match ← e.mapM plainer with
  | .ite c a b .bool => return choice c a b .bool
  | .cases [(s, t)] as r =>
    let same := Ex.cases [(s, t)] as r
    if !s.isPath then return same
    let test (ps : List Pat) : Ex := match ps.flatMap (tests s) with
      | [] => .lit (.bool true)
      | a :: rest => rest.foldl (fun a b => .op .and [a, b]) a
    let yes := (as.takeWhile fun (ps, b) => b == .lit (.bool true) && ps.all (·.vars.isEmpty)).map (·.1)
    if let [([.any], .lit (.bool false))] := as.drop yes.length then
      return match yes.map test with
        | [] => .lit (.bool false)
        | a :: rest => rest.foldl (fun a b => .op .or [a, b]) a
    let [([p], yes), ([q], no)] := as | return same
    let few (p : Pat) (e : Ex) := (binds s p).all fun (v, x) => (e.count v ≤ 2 || x.size ≤ 2) && !usedLater e v
    if !(p matches .some _ | .none | .ctor ..) || !(← restOf p q) then return same
    -- mypy would expect the type of `yes` for a `find_some`.
    if !few p yes || !few q no || no matches .op .listFindSome _ then
      let .ctor n c _ := q | return same
      let all ← ctorFields n c
      let no := (binds s q).foldr (init := no) fun (v, x) e => match x with
        | .part _ _ _ f => .bind v (((all.find? (·.name == f)).map (·.type)).getD .unit) x e r
        | _ => e
      return .cases [(s, t)] [([p], yes), ([.any], no)] r
    let placed (p : Pat) (e : Ex) := (binds s p).foldl (fun e (v, x) => put v x e) e
    return choice (test [blank p]) (placed p yes) (placed q no) r
  | e => return e

/-- What mypy can't work out on its own: where a fold leads that starts with `None` or `()`, which type a union has once it went through
a function like `or_else`, and that all items of a new list belong to one union. The start and the list become variables with a type, and the
function a condition. -/
partial def clearer (ps : List (String × Ty)) (e : Ex) : P Ex := return (← (go e).run 1).1
where
  taken := ps.map (·.1) ++ e.all.flatMap Ex.introduced
  fresh (name : String) : StateT Nat P String := do
    let n ← get
    set (n + 1)
    let name := if n == 1 then name else s!"{name}{n}"
    if taken.contains name then fresh name else return name
  union (e : Ex) : P (Option Ty) := do
    let .opt t ← behind (← typeOf e) | return none
    let .named n ← behind t | return none
    return if ← isUnion n then some t else none
  open_ : Ex → Bool
    | .pair a b => open_ a || open_ b
    | e => e matches .none _ | .some _ | .list _ [] | .ctor ..
  go (e : Ex) : StateT Nat P Ex := do
    let e ← match e with
      | .lam ps b r => return .lam ps (← withVars ps (go b)) r
      | .bind n t v b r => return .bind n t (← go v) (← withVars [(n, t)] (go b)) r
      | .cases ss as r => return .cases (← ss.mapM fun (s, t) => return (← go s, t)) (← as.mapM fun (ps, b) => do
          return (ps, ← withVars (← armVars ss ps) (go b))) r
      | e => e.mapM go
    match e with
    | .op .listFoldl [l, f, z] =>
      if !open_ z then return e
      let .fn _ t ← typeOf f | return e
      let n ← fresh "start"
      return .bind n t z (.op .listFoldl [l, f, .var n]) t
    | .op o [l, f] =>
      if !(o matches .listMap | .listFlatMap | .listAny | .listAll) || !(l matches .op .listAppend _) then return ← option e
      let t ← typeOf l
      let .list item ← behind t | return e
      let .named n ← behind item | return e
      if !(← isUnion n) then return e
      let n ← fresh "all"
      return .bind n t l (.op o [.var n, f]) (← typeOf e)
    | e => option e
  option (e : Ex) : StateT Nat P Ex := do
    match e with
    | .op .optMap [a, .ref f] | .op .optBind [a, .ref f] =>
      let some t ← union a | return e
      let n ← fresh "value"
      let .fn _ r ← typeOf (.ref f) | return e
      return .op (if e matches .op .optMap _ then .optMap else .optBind) [a, .lam [(n, t)] (.call f [.var n]) r]
    | .op .optGetD [a, other] =>
      if a matches .op .optMap _ then return e
      let some t ← union a | return e
      let n ← fresh "value"
      return .op .optGetD [.op .optMap [a, .lam [(n, t)] (.var n) t], other]
    | .op .optToList [a] =>
      let some t ← union a | return e
      let n ← fresh "value"
      return .op .optGetD [.op .optMap [a, .lam [(n, t)] (.list t [.var n]) (.list t)], .list t []]
    | e => return e

/-! ## Declarations -/

def comment (doc : Option String) (what : Format) : P Format := do
  return commented ("# " ++ ·) "" "# " "" (← doc.mapM docText) what

def docstring (doc : Option String) (params : List String := []) : P (List Format) := do
  let some doc ← doc.mapM (docText · params) | return []
  let doc := (doc.replace "\\" "\\\\").replace "\"\"\"" "\\\"\\\"\\\""
  match doc.splitOn "\n" with
  | [one] => return [text ("\"\"\"" ++ one ++ (if one.endsWith "\"" then " " else "") ++ "\"\"\"")]
  | many => return [lines (((many.set 0 ("\"\"\"" ++ many.headD "")) ++ ["\"\"\""]).map text)]

def class_ (name : String) (doc : Option String) (fs : List Field) : P Format := do
  let fields ← fs.mapM fun f => do
    let value ← f.default.mapM fun e => return f!" = {(← dialect.ex e).text}"
    comment f.doc f!"{names.field f.name}: {← ty f.type}{value.getD nil}"
  let doc ← docstring doc (fs.map (·.name))
  let gap : List Format := if doc.isEmpty || fields.isEmpty then [] else [""]
  return "@dataclass(frozen=True, slots=True, kw_only=True)" ++ hard ++ f!"class {name}:" ++ indented (doc ++ gap ++ fields)

def decl (d : Decl) : P (List Format) := within d.name do
  match d with
  | .alias n c t => return [← comment c f!"{← typeName n}: TypeAlias = {← ty t}"]
  | .enum n c cs =>
    let cases ← cs.mapM fun c => do comment c.doc f!"{quote c.name},"
    return [← comment c (f!"{← typeName n}: TypeAlias = Literal[" ++ nest 4 (hard ++ lines cases) ++ hard ++ "]")]
  | .record n c fs => return [← class_ (← typeName n) c fs]
  | .union n c cs =>
    let classes ← cs.mapM fun c => do class_ (← ctorName n c.name) c.doc c.fields
    let all := " | ".intercalate (← cs.mapM fun c => ctorName n c.name)
    let name ← typeName n
    return classes ++ [← comment c f!"{name}: TypeAlias = {all}"]
  | .const n c t e =>
    let name ← valueName n
    let head := f!"{name}: {← ty t} = "
    match ← dialect.body e with
    | [_] => return [← comment c (head ++ (← dialect.ex e).text)]
    | body =>
      let make := s!"_{name.toLower}"
      return [f!"def {make}() -> {← ty t}:" ++ indented body, ← comment c (head ++ s!"{make}()")]
  | .func n c ps r e => withVars ps do
    let own ← ps.mapM fun (x, t) => return (← varName x, t)
    return [f!"def {← valueName n}{← signature own r}:" ++ indented ((← docstring c (ps.map (·.1))) ++ (← dialect.body e))]

/-! ## JSON -/

/-- The function that reads a type. -/
partial def reader (t : Ty) : P String := do
  match ← behind t with
  | .bool => return "flag"
  | .nat => return "natural"
  | .int => return "integer"
  | .str => return "text"
  | .list a => return s!"items({← reader a})"
  | .opt a => return s!"option({← reader a})"
  | .pair a b => return s!"pair({← reader a}, {← reader b})"
  | .named n => return s!"read_{snake [← typeName n]}"
  | .unit | .fn .. => fail "a type that JSON doesn't have"

def isUnionType (t : Ty) : P Bool := do
  let .named n ← behind t | return false
  isUnion n

/-- The value as JSON. -/
partial def writer (t : Ty) (v : String) (deep : Nat := 0) : P String := do
  let x := if deep == 0 then "x" else s!"x{deep + 1}"
  match ← behind t with
  | .list a =>
    let item ← writer a x (deep + 1)
    return if item == x then s!"list({v})" else s!"[{item} for {x} in {v}]"
  | .opt a =>
    let some_ ← writer a v deep
    if some_ == v then return v
    -- A value that takes some work is worked out once.
    if !v.endsWith ")" then return s!"None if {v} is None else {some_}"
    let item ← writer a x (deep + 1)
    if ← isUnionType a then return s!"None if ({x} := {v}) is None else {item}"
    return s!"map_some({v}, lambda {x}: {item})"
  | .pair a b =>
    let both (v : String) (deep : Nat) : P String := return s!"[{← writer a s!"{v}[0]" deep}, {← writer b s!"{v}[1]" deep}]"
    if !v.endsWith ")" then return ← both v deep
    let both ← both x (deep + 1)
    return s!"map_some({v}, lambda {x}: {both})"
  | .named n =>
    let name := snake [← typeName n]
    return if ← isEnum n then v else s!"write_{name}({v})"
  | _ => return v

/-- The type that is JSON itself. -/
def json (n : Name) (t : String) : P (List Format) := do
  let (field, number) ← jsonShape
  let name := snake [t]
  let made (c value : String) : P Format := return f!"return {← ctorName n c}({names.field (field c)}={value})"
  let x (c : String) := s!"value.{names.field (field c)}"
  let is (c : String) (body : List Format) : P Format := return f!"case {← ctorName n c}():" ++ indented body
  let write := s!"write_{name}"
  return [
    f!"def read_{name}(at: Place) -> {t}:" ++ indented ["match at.value:" ++ indented [
      "case None:" ++ indented [f!"return {← ctorName n "null"}()"],
      "case bool(value):" ++ indented [← made "bool" "value"],
      "case int(value) | float(value):" ++ indented [← made "num" s!"{← valueName number}(str(value))"],
      "case str():" ++ indented [← made "str" "text(at)"],
      "case list():" ++ indented [← made "list" s!"items(read_{name})(at)"],
      "case _:" ++ indented [← made "obj" s!"at.fields(read_{name})"]]],
    f!"def {write}(value: {t}) -> object:" ++ indented ["match value:" ++ indented [
      ← is "null" ["return None"],
      ← is "bool" [f!"return {x "bool"}"],
      ← is "num" [f!"return number({x "num"})"],
      ← is "str" [f!"return {x "str"}"],
      ← is "list" [f!"return [{write}(item) for item in {x "list"}]"],
      ← is "obj" [f!"return \{name: {write}(item) for name, item in {x "obj"}}"]]]]

def codec (d : Decl) : P (List Format) := within d.name do
  let t ← typeName d.name
  let name := snake [t]
  let known (fs : List String) : Format := args (fs.map fun n => text (quote n))
  let reads (fs : List Field) : P (List Format) := fs.mapM fun f => do
    let get ← match f.default with
      | some e => pure f!"at.field_or({quote f.name}, {← reader f.type}, {(← dialect.ex e).text})"
      | none => pure f!"at.field({quote f.name}, {← reader f.type})"
    return f!"{names.field f.name}={get}"
  let writes (fs : List Field) : P (List Format) := fs.mapM fun f => do
    return f!"{quote f.name}: {← writer f.type s!"value.{names.field f.name}"}"
  let object (fs : List Format) : Format := "return {" ++ joinSep fs ", " ++ "}"
  match d with
  | .record _ _ fs => return [
      f!"def read_{name}(at: Place) -> {t}:" ++ indented ["at.only" ++ known (fs.map (·.name)), f!"return {t}{args (← reads fs)}"],
      f!"def write_{name}(value: {t}) -> dict[str, object]:" ++ indented [object (← writes fs)]]
  | .enum _ _ cs => return [f!"def read_{name}(at: Place) -> {t}:" ++ indented ["return at.one_of" ++ known (cs.map (·.name))]]
  | .union n _ cs =>
    if ← isJson n then return ← json n t
    let arms ← cs.mapM fun c => do
      return f!"case {quote c.name}:" ++ indented ["at.only" ++ known ("kind" :: c.fields.map (·.name)), f!"return {← ctorName n c.name}{args (← reads c.fields)}"]
    let out ← cs.mapM fun c => do
      return f!"case {← ctorName n c.name}():" ++ indented [object (f!"\"kind\": {quote c.name}" :: (← writes c.fields))]
    return [
      f!"def read_{name}(at: Place) -> {t}:" ++ indented ["match at.kind" ++ known (cs.map (·.name)) ++ ":" ++ indented arms, "unreachable()"],
      f!"def write_{name}(value: {t}) -> dict[str, object]:" ++ indented ["match value:" ++ indented out]]
  | _ => return []

/-! ## Files -/

inductive Mode
  | code | comment | doc | text | joined | value

/-- The code without comments and texts. In an f-string, the values are code. -/
def onlyCode (code : String) : String := String.ofList (go .code code.toList).reverse
where
  go (mode : Mode) (cs : List Char) (out : List Char := []) : List Char := match mode, cs with
    | _, [] => out
    | .code, '"' :: '"' :: '"' :: cs => go .doc cs out
    | .doc, '"' :: '"' :: '"' :: cs => go .code cs out
    | .code, 'f' :: '"' :: cs => go .joined cs out
    | .code, '"' :: cs => go .text cs out
    | .code, '#' :: cs => go .comment cs out
    | .comment, '\n' :: cs => go .code cs ('\n' :: out)
    | .joined, '{' :: '{' :: cs => go .joined cs out
    | .joined, '{' :: cs => go .value cs (' ' :: out)
    | .value, '}' :: cs => go .joined cs (' ' :: out)
    | .text, '"' :: cs | .joined, '"' :: cs => go .code cs (' ' :: out)
    | .doc, '\\' :: _ :: cs => go .doc cs out
    | .text, '\\' :: _ :: cs => go .text cs out
    | .joined, '\\' :: _ :: cs => go .joined cs out
    | .code, c :: cs => go .code cs (c :: out)
    | .value, c :: cs => go .value cs (c :: out)
    | mode, _ :: cs => go mode cs out

/-- The words in a piece of code. -/
def wordsIn (code : String) : Std.HashSet String :=
  .ofList ((code.toList.splitBy fun a b => (a.isAlphanum || a == '_') == (b.isAlphanum || b == '_')).map String.ofList)

/-- First constants, then classes, then functions, as `ruff` sorts them. -/
def sorted (names : List String) : List String :=
  let rank (n : String) : Nat := if n.length > 1 && n.toUpper == n then 0 else if (n.toList.head?.map (·.isUpper)).getD false then 1 else 2
  (names.toArray.qsort fun a b => rank a < rank b || (rank a == rank b && a < b)).toList

def import_ (module : String) (names : List String) : List String :=
  if names.isEmpty then [] else [s!"from {module} import {", ".intercalate (sorted names.eraseDups)}"]

/-- The names that a type brings with it. -/
def namesOf (n : Name) : P (List String) := do
  match ← declOf n with
  | some (.union _ _ cs) => return (← typeName n) :: (← cs.mapM fun c => ctorName n c.name)
  | some d => return [← if d.isType then typeName n else valueName n]
  | none => return []

structure Import where
  module : String
  names : List String

/-- `up` leads to the folder of `_prelude.py`. -/
def fileOf (up : String) (doc : Option String) (from_ : List Import) (body : List Format) : P String := do
  let code := "\n\n\n".intercalate (body.map flat)
  let plain := onlyCode code
  let seen := wordsIn plain
  let used := (·.filter seen.contains)
  -- `first(` but not `is_first(`, and not `first=`.
  let called := (·.filter fun n => ((plain.splitOn s!"{n}(").dropLast.any fun before =>
    !(before.toList.getLast?.map fun c => c.isAlphanum || c == '_' || c == '.').getD false))
  let imports := [
    ["from __future__ import annotations"],
    import_ "collections.abc" (used ["Callable"]) ++ import_ "dataclasses" (used ["dataclass"]) ++ import_ "typing" (used ["Literal", "TypeAlias"]),
    import_ s!"{up}_place" (used ["Place"] ++ if seen.contains "Place" then used place ++ called ["number"] else []) ++ import_ s!"{up}_prelude" (called prelude) ++
      from_.flatMap fun i => import_ i.module (used i.names)]
  let head ← docstring doc
  return "\n\n".intercalate (head.map flat ++ (imports.filter (!·.isEmpty)).map ("\n".intercalate ·)) ++ "\n\n\n" ++ code ++ "\n"

/-- The dots in front of a module in the same package, for a file that is this deep. -/
def dots (deep : Nat) : String := String.ofList (List.replicate (deep + 1) '.')

/-- An empty file for each folder below the first one. -/
def packages (files : List File) : List (String × String) :=
  let folders := files.flatMap fun f => (List.range f.path.length).drop 1 |>.map f.path.take
  folders.eraseDups.map fun p => ("/".intercalate p ++ "/__init__.py", "")

def print : P (List (String × String)) := do
  let program := (← read).program
  let files ← coreFiles
  let owner (n : Name) : Option File := files.find? fun f => f.decls.any (·.name == n)
  let codes ← files.mapM fun f => do
    let deep := f.path.length - 1
    let others := (f.decls.flatMap fun d => d.refs ++ d.types).eraseDups.filter fun n => (owner n).any (·.module != f.module)
    let from_ ← (files.filter (·.module != f.module)).mapM fun g => do
      let names ← (others.filter fun n => (owner n).any (·.module == g.module)).flatMapM namesOf
      return { module := dots deep ++ ".".intercalate g.path, names : Import }
    return ("/".intercalate f.path ++ ".py", ← fileOf (dots (deep + 1)) f.doc from_ (← f.decls.flatMapM decl))
  let wired ← wiredIn files
  let needed := (wired.flatMap fun d => d.name :: d.refs) ++ program.json.toList.map (·.2)
  let all ← files.mapM fun f => do
    return ({ module := "." ++ ".".intercalate f.path, names := ← ((f.decls.map (·.name)).filter needed.contains).flatMapM namesOf } : Import)
  let codecs ← wired.flatMapM codec
  let wire ← fileOf ".." (some aboutWire) all codecs
  -- What an adapter can use: all types, and the entry points.
  let open_ ← files.mapM fun f => do
    let names ← (f.decls.filter fun d => d.isType || program.entries.contains d.name).flatMapM (namesOf ·.name)
    return ({ module := "." ++ ".".intercalate f.path, names } : Import)
  let codecNames ← wired.flatMapM fun d => do
    let name := snake [← typeName d.name]
    return if d matches .alias .. then [] else if d matches .enum .. then [s!"read_{name}"] else [s!"read_{name}", s!"write_{name}"]
  let open_ := open_ ++ [{ module := ".wire", names := codecNames }]
  let index := "\n".intercalate (open_.flatMap fun i => import_ i.module i.names) ++ "\n\n__all__ = [" ++
    ", ".intercalate ((sorted (open_.flatMap (·.names))).map quote) ++ "]\n"
  return codes ++ packages files ++ [("wire.py", wire), ("__init__.py", index)]

def printTests : P (List (String × String)) := do
  let program := (← read).program
  let core := "decorum_ai._core"
  let files ← testFiles
  let coreFiles ← coreFiles
  let functions := (← callable).map (·.1)
  let namesIn (f : File) (wanted : Decl → Bool) : P (List String) := (f.decls.filter wanted).flatMapM (namesOf ·.name)
  let fromCore (wanted : Decl → Bool) := coreFiles.mapM fun f => return ({ module := s!"{core}.{".".intercalate f.path}", names := ← namesIn f wanted } : Import)
  let codecs (fs : List File) : P (List String) := do
    let wired := (← wiredIn fs).filter fun d => !(d matches .alias ..)
    wired.flatMapM fun d => do let n := snake [← typeName d.name]; return [s!"read_{n}", s!"write_{n}"]
  let codes ← files.mapM fun f => do
    let own ← wiredIn [f]
    let needed := f.decls.flatMap fun d => d.refs ++ d.types
    return ("/".intercalate f.path ++ ".py", ← fileOf "decorum_ai." f.doc ((← fromCore fun d => needed.contains d.name) ++ [{ module := s!"{core}.wire", names := ← codecs coreFiles }])
      ((← f.decls.flatMapM decl) ++ (← own.flatMapM codec)))
  let calls ← (← callable).mapM fun (n, ps, r) => do
    let args ← ps.zipIdx.mapM fun ((_, t), i) => return s!"at.item({i}, {← reader t})"
    let name ← valueName n
    let call := if ps.isEmpty then name else s!"{name}({", ".intercalate args})"
    return text s!"{quote (program.recorded n)}: lambda at: {← writer r call},"
  let types ← (← readable).mapM fun n => do
    let read ← reader (.named n)
    return text s!"{quote (program.recorded n)}: lambda at: {← writer (.named n) (read ++ "(at)")},"
  let table (doc name : String) (rows : List Format) : Format :=
    lines [text s!"# {doc}", text s!"{name}: dict[str, Callable[[Place], object]] = \{" ++ nest 4 (hard ++ lines rows) ++ hard ++ "}"]
  let called := fun d => functions.contains d.name
  let own ← files.mapM fun f => do return ({ module := dots 0 ++ ".".intercalate f.path, names := (← namesIn f called) ++ (← codecs [f]) } : Import)
  let calls ← fileOf "decorum_ai." none ((← fromCore called) ++ [{ module := s!"{core}.wire", names := ← codecs coreFiles }] ++ own) [
    table "Every function that a recording can call. The place is the list of arguments." "CALLS" calls,
    table "Every type that a recording can read, and write again." "TYPES" types]
  return codes ++ packages files ++ [("calls.py", calls), ("__init__.py", "")]

end Python

def python : Language where
  name := "python"
  names := Python.names
  passes := [loops, fun names => Program.mapBodiesM names fun ps _ e => do Python.clearer ps (← Python.plainer e),
    hoist { functions := true }, fun _ => narrow,
    rename { shared := true, annotated := fun t v => return v.isStatement || (← Python.misleads t v) }]
  core := "adapters/python/src/decorum_ai/_core"
  tests := "adapters/python/tests/generated"
  print := Python.print
  printTests := Python.printTests
  first := "# Generated from core/ by `lake exe render`. Don't edit it."
  format := some ("ruff", #["format", "--isolated", "--target-version", "py311", "--line-length", "100", "-"])

end Render
