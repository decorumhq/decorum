import Render.Statements

/-!
# What the code of a language looks like

A `Dialect` says what each construct looks like, given its parts already printed. The walk over expressions and statements is
here, so a language never does that itself. `Dialect.body` prints the body of a function.

Most languages take statements and are fine with that. A language where `match` is an expression sets `match_` and `bind`.
-/

namespace Render
open Lean (Name Format format)
open Std.Format

/-! ## Code -/

/-- A piece of code, and how tightly its outermost operator binds. The numbers are those of C, which most languages follow
closely enough: 20 for a name or a call, 15 for `!x`, 13 for `*`, 12 for `+`, 10 for `<`, 9 for `==`, 5 for `&&`, 4 for `||`,
2 for `?:`, 1 for a function. -/
structure Code where
  text : Format
  prec : Nat := 20
deriving Inhabited

/-- The code, in parentheses if it binds less tightly than `min`. -/
def Code.at (c : Code) (min : Nat) : Format := if c.prec < min then f!"({c.text})" else c.text

instance : Coe String Code := ⟨fun s => { text := s }⟩
instance : Coe Format Code := ⟨fun s => { text := s }⟩

/-- Nothing if the group fits on one line, otherwise a line break. -/
def soft : Format := Format.align false

/-- A line break that is never left out. (`Format.align true` is one too, but what comes after it counts for the length of the line.) -/
def hard : Format := text "\n"

def lines (fs : List Format) : Format := joinSep fs hard

def delimited (open_ close : String) (pad : Format) (items : List Format) : Format :=
  if items.isEmpty then f!"{open_}{close}" else
  group (open_ ++ nest 2 (pad ++ joinSep items ("," ++ line)) ++ pad ++ close)

/-- Whether it always takes more than one line. -/
def _root_.Std.Format.isTall (f : Format) : Bool := (f.pretty 100000).contains '\n'

/-- Statements in braces, always on lines of their own. -/
def braces (body : List Format) : Format := if body.isEmpty then "{}" else "{" ++ nest 2 (hard ++ lines body) ++ hard ++ "}"

/-- The code of a whole statement. If it's an operator, its second line is indented. -/
def whole (c : Code) : Format := if 4 ≤ c.prec && c.prec < 14 then nest 4 c.text else c.text

/-- The code as text, for languages that have no program for the layout. `Format.pretty` counts too many characters after a `soft` inside of
a broken group, and then breaks lines that would fit. -/
partial def layout (width : Nat) (f : Format) : String :=
  -- Empty lines are indented as well at first.
  "\n".intercalate (((go 0 [(0, false, f)] "").splitOn "\n").map fun l => if l.all (· == ' ') then "" else l)
where
  isHard : Format → Bool
    | .text s => s.contains '\n'
    | .append a b => isHard a || isHard b
    | .nest _ f | .group f _ | .tag _ f => isHard f
    | _ => false
  /-- Whether everything up to the next line break has room. Each piece has its indentation, and whether it's on one line. A group that comes
  later can still be broken, so its first line break counts. -/
  fits (left : Int) : List (Int × Bool × Format) → Bool
    | [] => left ≥ 0
    | (n, flat, f) :: rest => left ≥ 0 && match f with
      | .nil => fits left rest
      | .line => !flat || fits (left - 1) rest
      | .align _ => !flat || fits left rest
      | .text s => match s.splitOn "\n" with
        | [s] => fits (left - s.length) rest
        | ls => left ≥ (ls.headD "").length
      | .append a b => fits left ((n, flat, a) :: (n, flat, b) :: rest)
      | .nest _ f | .tag _ f => fits left ((n, flat, f) :: rest)
      | .group f _ => fits left ((n, flat, f) :: rest)
  go (column : Nat) : List (Int × Bool × Format) → String → String
    | [], out => out
    | (n, flat, f) :: rest, out =>
      let start (out : String) := out.push '\n' ++ "".pushn ' ' n.toNat
      match f with
      | .nil => go column rest out
      | .line => if flat then go (column + 1) rest (out.push ' ') else go n.toNat rest (start out)
      | .align _ => if flat then go column rest out else go n.toNat rest (start out)
      | .text s => match s.splitOn "\n" with
        | [s] => go (column + s.length) rest (out ++ s)
        | s :: ls => go (n.toNat + (ls.getLastD "").length) rest (ls.foldl (start · ++ ·) (out ++ s))
        | [] => go column rest out
      | .append a b => go column ((n, flat, a) :: (n, flat, b) :: rest) out
      | .nest m f => go column ((n + m, flat, f) :: rest) out
      | .tag _ f => go column ((n, flat, f) :: rest) out
      | .group f _ => go column ((n, flat || !isHard f && fits (width - column) ((n, true, f) :: rest), f) :: rest) out

/-- The length on one line. -/
def _root_.Std.Format.width (f : Format) : Nat := (f.pretty 100000).length

/-- Arguments in parentheses. If only the last one is tall, like a function with statements, it starts on the same line. -/
def args (es : List Format) : Format :=
  let before := es.dropLast
  let hugs := (es.getLast?.map (·.isTall)).getD false && before.all (!·.isTall) &&
    (before.map (·.width + 2)).sum < 70
  if hugs then "(" ++ joinSep es ", " ++ ")" else delimited "(" ")" soft es

def callOf (f : String) (es : List Code) : Code := { text := text f ++ args (es.map (·.text)) }
def infix_ (p : Nat) (sym : String) (a b : Code) : Code :=
  { text := group (a.at p ++ " " ++ sym ++ line ++ b.at (p + 1)), prec := p }
def prefix_ (sym : String) (a : Code) : Code := { text := sym ++ a.at 15, prec := 15 }

/-- Statements in braces. Without any, it stays on one line, and so does a single one if it fits. -/
def block (body : List Format) : Format :=
  match body with
  | [] => "{}"
  | [one] => "{" ++ nest 2 (line ++ one) ++ line ++ "}"
  | many => "{" ++ nest 2 (hard ++ lines many) ++ hard ++ "}"

/-- A character of a text in double quotes, as in C, Java, Go, JavaScript, Rust, Python and Elixir. The last three are the only control
characters that a text can have. -/
def escape (c : Char) : String :=
  if c == '"' then "\\\"" else if c == '\\' then "\\\\" else if c == '\n' then "\\n"
  else if c == '\t' then "\\t" else if c == '\r' then "\\r" else c.toString

def quote (s : String) : String := "\"" ++ String.join (s.toList.map escape) ++ "\""

/-- What nobody sees on the screen, or what ends a line somewhere. Some formatters and compilers complain about it. -/
def isHidden (c : Char) : Bool :=
  let n := c.val
  n < 0x20 || (0x7f ≤ n && n ≤ 0xa0) || n == 0xad || (0x200b ≤ n && n ≤ 0x200f) || (0x2028 ≤ n && n ≤ 0x202e) ||
    (0x2060 ≤ n && n ≤ 0x206f) || n == 0xfeff

/-- A number in hexadecimal, with zeros in front. -/
def hex (n : Nat) (digits : Nat := 1) : String :=
  let s := String.ofList (Nat.toDigits 16 n)
  "".pushn '0' (digits - s.length) ++ s

/-- The operators that look the same in C, C++, Java, Go, Rust and JavaScript. -/
def commonOp (o : Op) (es : List Code) : Option Code :=
  match o, es with
  | .not, [a] => prefix_ "!" a
  | .and, [a, b] => infix_ 5 "&&" a b
  | .or, [a, b] => infix_ 4 "||" a b
  | .lt, [a, b] => infix_ 10 "<" a b
  | .le, [a, b] => infix_ 10 "<=" a b
  | .add, [a, b] => infix_ 12 "+" a b
  | .intSub, [a, b] => infix_ 12 "-" a b
  | .natPred, [a] => infix_ 12 "-" a "1"
  | .mul, [a, b] => infix_ 13 "*" a b
  | .intNeg, [a] => prefix_ "-" a
  | .natToInt, [a] => a
  | _, _ => none

/-! ## The dialect -/

/-- A part of `a ++ [b, c] ++ d`: single items, or a whole list. -/
inductive Part
  | items (es : List Code)
  | all (list : Code) (was : Ex)

/-- Puts a part in front, together with single items that it's next to. -/
def joined : Part → List Part → List Part
  | .items a, .items b :: rest => .items (a ++ b) :: rest
  | p, rest => p :: rest

/-- What comes after an `if`. -/
inductive Else
  | nothing
  | block (body : List Format)
  /-- Another `if`, as a whole statement. -/
  | if_ (statement : Format)

/-- `head`, the statements in braces, and what comes after `else`. -/
def ifElse (head : Format) (yes : List Format) (no : Else) : Format :=
  head ++ " " ++ braces yes ++ match no with
    | .nothing => nil
    | .block body => " else " ++ braces body
    | .if_ next => " else " ++ next

/-- Neighbours in a `switch` that do the same become one: a name, whether the arm can share its code because it needs no variables, and
the code. -/
def mergeArms (arms : List (String × Bool × Format)) : List (List String × Format) :=
  (arms.splitBy fun (_, a, x) (_, b, y) => a && b && x.pretty == y.pretty).map fun same => (same.map (·.1), ((same.map (·.2.2)).headD nil))

/-- Every function gets its operands already printed. Types and names come from `P`, for example with `typeName`. -/
structure Dialect where
  /-- When a conditional or a `match` becomes a statement. -/
  style : Style := {}
  ty : Ty → P String
  -- Expressions
  /-- What this language writes in a way of its own, such as a comprehension for `listMap`. It's asked first about every expression, and
  prints the parts with the function that it gets. -/
  own : (Ex → P Code) → Ex → P (Option Code) := fun _ _ => return none
  /-- A condition right after `if`, printed with the function that it gets. In some languages, a list there means that it isn't empty. -/
  condition : (Ex → P Code) → Ex → P Code := fun print c => print c
  call : String → List Code → Code := callOf
  quote : String → String := Render.quote
  number : Nat → String := toString
  true_ : String := "true"
  false_ : String := "false"
  unit : Code
  none_ : (item : Ty) → P Code
  some_ : (item : Ty) → Code → P Code
  list : (item : Ty) → List Code → P Code
  /-- Several lists and single items as one list: `[a] ++ b ++ [c, d]`. -/
  append : (item : Ty) → List Part → P Code
  pair : Ty → Ty → Code → Code → P Code
  /-- All fields, in the order of the declaration. -/
  record : Name → List (Field × Code) → P Code
  /-- Whether `record` doesn't get the fields that have their default, because the type fills them in. -/
  defaults : Bool := false
  /-- Only the fields that change. -/
  update : Name → Code → List (Field × Code) → P Code
  /-- A constructor of a union. -/
  ctor : Name → String → List (Field × Code) → P Code
  enumerator : Name → String → P Code
  field : Code → String → P Code
  /-- Whether a value of a union has this constructor. -/
  isCtor : Code → Name → String → P Code
  /-- A field of a value that is known to have this constructor. -/
  part : Code → Name → String → String → P Code
  /-- A constant with this name. -/
  const : String → Code := fun n => n
  /-- A function as a value, with its name in Lean and here. -/
  function : Name → String → P Code := fun _ n => return n
  /-- The body as statements and, if it's a single expression, as that. -/
  lam : List (String × Ty) → Option Code → List Format → (result : Ty) → P Code
  ite : Code → Code → Code → P Code := fun c a b =>
    return { text := group (c.at 3 ++ nest 2 (line ++ "? " ++ a.at 2 ++ line ++ ": " ++ b.at 2)), prec := 2 }
  /-- A parameter or a variable that is a function, applied to arguments. -/
  apply : Code → List Code → P Code := fun f es => return { text := f.at 20 ++ args (es.map (·.text)) }
  /-- The operands are given twice: as they were, and printed. `strAppend` can have more than two. `listAppend` never comes
  here. -/
  op : Op → List Ex → List Code → P Code
  /-- Whether a list that isn't empty is best described by its length, as in `l.length > 0`. -/
  lengths : Bool := false
  /-- Whether the operands of `strAppend` can be numbers, as in `${n}`. -/
  textTakesNumbers : Bool := false
  -- Statements
  /-- With `first` in the style, the variable can be assigned later. -/
  let_ : (name : String) → Ty → Ex → Code → P Format
  declare : String → Ty → P Format
  assign : String → Code → Format := fun n v => f!"{n} = {whole v};"
  ret : Code → Format := fun v => f!"return {whole v};"
  if_ : Code → List Format → Else → Format := fun c yes no => ifElse f!"if ({whole c})" yes no
  /-- For each constructor the fields that are used with their variables, and the statements. The last argument says whether every
  arm ends with `return`. -/
  switch : Code → Name → List (String × List (Field × String) × List Format) → Option (List Format) → Bool → P (List Format)
  unreachable : Format
  -- For some languages only
  /-- Variables for several fields of one value, as in `const { a, b } = x;`. -/
  destructure : Option (Code → List (Field × String) → P (List Format)) := none
  /-- `name := { base with … }` as statements. For languages that have `updates` in `Hoist`. -/
  copy : Option (String → Name → Code → List (Field × Code) → P (List Format)) := none
  /-- `name := fun …` as a named local function. For languages that have `functions` in `Hoist`. -/
  define : Option (String → List (String × Ty) → List Format → (result : Ty) → P Format) := none
  /-- `match` as an expression: the values, and for each arm the patterns and the result. Needs `bind` as well. -/
  match_ : Option (List Code → List (List Pat × Code) → P Code) := none
  /-- The body of a function that goes on until something is returned. For languages that have the pass `loops`. -/
  loop : List Format → Format := fun body => "while (true) " ++ braces body
  /-- Starts the next round of that loop. -/
  goOn : Format := "continue;"
  /-- Gives several parameters their new values at the same time, as in `a, b = b, a`. Without it, they get them one after the other. -/
  together : Option (List (String × Ty × Ex × Code) → P Format) := none
  /-- `let name := value; body` as an expression. -/
  bind : Option (String → Ty → Code → Code → P Code) := none

/-- `a ++ b ++ c` as `[a, b, c]`. -/
def spine (o : Op) : Ex → List Ex
  | .op p [a, b] => if p == o then spine o a ++ spine o b else [.op p [a, b]]
  | e => [e]

/-- The variables at the start that are fields of the same value, and the statements after them. -/
partial def fieldsOfOne (ss : List St) : List (String × Ex × Field) × List St :=
  match ss with
  | .const n t v :: rest =>
    let part := match v with
      | .field on f | .part on _ _ f => some (on, f)
      | _ => none
    match part with
    | none => ([], ss)
    | some (on, f) =>
      let (parts, others) := fieldsOfOne rest
      let own := (n, on, { name := f, type := t : Field })
      match parts with
      | (_, on', _) :: _ => if on == on' then (own :: parts, others) else ([own], rest)
      | [] => ([own], rest)
  | _ => ([], ss)

mutual

partial def Dialect.ex (d : Dialect) (e : Ex) : P Code := do
  if let some c ← d.own d.ex e then return c
  match e with
  | .var n => return ← varName n
  | .lit (.nat n) => return d.number n
  | .lit (.str s) => return d.quote s
  | .lit (.bool b) => return if b then d.true_ else d.false_
  | .unit => return d.unit
  | .none t => d.none_ t
  | .some a => d.some_ (← typeOf a) (← d.ex a)
  | .list t es => d.list t (← es.mapM d.ex)
  | .cons a b => d.appended (← typeOf a) (.items [← d.ex a] :: (← d.partsOf b))
  | .pair a b => d.pair (← typeOf a) (← typeOf b) (← d.ex a) (← d.ex b)
  | .record t fs =>
    let all ← fieldsOf t
    d.record t (← d.fields all (if d.defaults then fs.filter fun (n, v) => !all.any fun f => f.name == n && f.default == some v else fs))
  | .update t b fs =>
    if d.copy.isSome then fail "an update inside an expression"
    d.update t (← d.ex b) (← d.fields (← fieldsOf t) fs)
  | .ctor t c fs => if ← isEnum t then d.enumerator t c else d.ctor t c (← d.fields (← ctorFields t c) fs)
  | .field a n => d.field (← d.ex a) n
  | .isCtor a t c =>
    if ← isEnum t then d.op (.eq (.named t)) [a, .ctor t c []] [← d.ex a, ← d.enumerator t c] else d.isCtor (← d.ex a) t c
  | .part a t c f => d.part (← d.ex a) t c f
  | .ref n =>
    let name ← valueName n
    if ← isConst n then return d.const name else d.function n name
  | .call f es => return d.call (← valueName f) (← es.mapM d.ex)
  | .apply f es => d.apply (← d.ex f) (← es.mapM d.ex)
  | .lam ps b r => withVars ps do
    let statement := d.match_.isNone && (b.isStatement || (d.style.long == 0 && b matches .ite ..))
    let one ← if statement then pure none else some <$> d.ex b
    let body ← if statement then d.stmts (← lower d.style .ret b) else pure []
    d.lam (← ps.mapM fun (n, t) => return (← varName n, t)) one body r
  | .ite c a b _ =>
    if d.style.long == 0 then fail "a conditional inside an expression"
    d.ite (← d.ex c) (← d.ex a) (← d.ex b)
  | .op .not [.op (.eq t) es] => d.ex (.op (.ne t) es)
  | .op .not [.op .optIsSome es] => d.ex (.op .optIsNone es)
  | .op .not [.op .optIsNone es] => d.ex (.op .optIsSome es)
  | .op .not [.op .listIsEmpty [l]] => if d.lengths then d.ex (.op .lt [.lit (.nat 0), .op .listLength [l]]) else
    d.op .not [.op .listIsEmpty [l]] [← d.ex (.op .listIsEmpty [l])]
  -- `a && (b && c)` needs no parentheses.
  | .op .and [a, .op .and [b, c]] => d.ex (.op .and [.op .and [a, b], c])
  | .op .or [a, .op .or [b, c]] => d.ex (.op .or [.op .or [a, b], c])
  | .op .lt [.lit (.nat 0), a] => return infix_ 10 ">" (← d.ex a) (d.number 0)
  | .op .listAppend [a, b] =>
    let .list t ← behind (← typeOf e) | fail "an append of something that isn't a list"
    d.appended t ((← d.partsOf a) ++ (← d.partsOf b))
  | .op o es =>
    let es := if o == .strAppend then spine o e else es
    let es := if !(d.textTakesNumbers && o == .strAppend) then es else es.map fun
      | .op .strOfNat [n] | .op .strOfInt [n] => n
      | e => e
    d.op o es (← es.mapM d.ex)
  | .bind n t v b _ =>
    let some bind := d.bind | fail "a `let` inside an expression"
    bind (← varName n) t (← d.ex v) (← withVars [(n, t)] (d.ex b))
  | .cases ss as _ =>
    let some match_ := d.match_ | fail "a `match` inside an expression"
    match_ (← ss.mapM fun (s, _) => d.ex s) (← as.mapM fun (ps, b) => return (ps, ← withVars (← armVars ss ps) (d.ex b)))
  | .again .. => fail "the next round of a loop inside an expression"

partial def Dialect.partsOf (d : Dialect) (e : Ex) : P (List Part) := do
  match e with
  | .list _ [] => return []
  | .list _ es => return [.items (← es.mapM d.ex)]
  | .cons a b => return .items [← d.ex a] :: (← d.partsOf b)
  | .op .listAppend [a, b] => return (← d.partsOf a) ++ (← d.partsOf b)
  | e => return [.all (← d.ex e) e]

partial def Dialect.appended (d : Dialect) (item : Ty) (parts : List Part) : P Code := do
  match parts.foldr joined [] with
  | [] => d.list item []
  | [.items es] => d.list item es
  | [.all list _] => return list
  | parts => d.append item parts

/-- The given fields, in the order of the declaration. -/
partial def Dialect.fields (d : Dialect) (all : List Field) (fs : List (String × Ex)) : P (List (Field × Code)) :=
  all.filterMapM fun f => do
    let some (_, v) := fs.find? (·.1 == f.name) | return none
    return some (f, ← d.ex v)

partial def Dialect.stmts (d : Dialect) (ss : List St) : P (List Format) := do
  match ss with
  | [] => return []
  | s :: rest =>
    if let some destructure := d.destructure then
      let (parts, others) := fieldsOfOne ss
      if let (_, on, _) :: _ :: _ := parts then
        let vars ← parts.mapM fun (n, _, f) => return (f, ← varName n)
        let now ← destructure (← d.ex on) vars
        return now ++ (← withVars (parts.map fun (n, _, f) => (n, f.type)) (d.stmts others))
    let now ← d.stmt s
    let vars := match s with
      | .const n t _ | .var n t _ => [(n, t)]
      | _ => []
    return now ++ (← withVars vars (d.stmts rest))

partial def Dialect.stmt (d : Dialect) (s : St) : P (List Format) := do
  match s with
  | .const n t v =>
    match d.copy, v with
    | some copy, .update u b fs => return ← copy (← varName n) u (← d.ex b) (← d.fields (← fieldsOf u) fs)
    | _, _ => pure ()
    match d.define, v with
    | some define, .lam ps b r =>
      let body ← withVars ps (do d.stmts (← lower d.style .ret b))
      return [← define (← varName n) (← ps.mapM fun (n, t) => return (← varName n, t)) body r]
    | _, _ => pure ()
    return [← d.let_ (← varName n) t v (← d.ex v)]
  | .var n t none => return [← d.declare (← varName n) t]
  | .var n t (some e) => return [← d.let_ (← varName n) t e (← d.ex e)]
  | .assign n v => return [d.assign (← varName n) (← d.ex v)]
  | .ret v => return [d.ret (← d.ex v)]
  | .ite c yes no =>
    let other ← d.stmts no
    let other := match no with
      | [] => .nothing
      | [.ite ..] => .if_ (lines other)
      | _ => .block other
    return [d.if_ (← d.condition d.ex c) (← d.stmts yes) other]
  | .switch on t as other =>
    let arms ← as.mapM fun (c, vars, body) => do
      let all ← ctorFields t c
      let vars := all.filterMap fun f => (vars.find? (·.1 == f.name)).map fun (_, v) => (f, v)
      let body ← withVars (vars.map fun (f, v) => (v, f.type)) (d.stmts body)
      return (c, ← vars.mapM fun (f, v) => return (f, ← varName v), body)
    d.switch (← d.ex on) t arms (← other.mapM d.stmts) (returns [s])
  | .unreachable => return [d.unreachable]
  | .again vs goOn =>
    let assigned ← match d.together with
      | some together => return [← together (← vs.mapM fun (n, v) => return (← varName n, ← typeOf (.var n), v, ← d.ex v))] ++ rest goOn
      | none => d.inTurn vs
    return assigned ++ rest goOn
where
  rest (goOn : Bool) : List Format := if goOn then [d.goOn] else []

/-- New values for some parameters, one after the other. If the old value of one is still needed for another, the new one has to wait. -/
partial def Dialect.inTurn (d : Dialect) (vs : List (String × Ex)) : P (List Format) := do
  if let some (n, v) := vs.find? fun (n, _) => vs.all fun (m, v) => m == n || v.count n == 0 then
    return d.assign (← varName n) (← d.ex v) :: (← d.inTurn (vs.filter (·.1 != n)))
  let (n, v) :: others := vs | return []
  let taken := (← read).scope.map (·.1) ++ (← vs.flatMap (fun (_, v) => v.refs) |>.mapM valueName)
  let next := firstFree taken.contains s!"next{n.capitalize}"
  let first ← d.let_ (← varName next) (← typeOf (.var n)) v (← d.ex v)
  return first :: (← d.inTurn others) ++ [d.assign (← varName n) (← varName next)]

end

/-- The statements of a function that returns `e`. Its parameters have to be in scope. -/
def Dialect.body (d : Dialect) (e : Ex) : P (List Format) := do
  if d.match_.isSome then return [d.ret (← d.ex e)]
  let ss ← lower d.style .ret e
  if e.isLoop then return [d.loop (← d.stmts (lastRound ss))] else d.stmts ss

/-! ## Questions about an expression that languages ask -/

/-- A place inside a variable, rather than a new value. -/
partial def Ex.isPlace : Ex → Bool
  | .var _ => true
  | .field a _ | .part a _ _ _ => a.isPlace
  | .op .optGet [a] | .op .listFirst [a] | .op .fst [a] | .op .snd [a] => a.isPlace
  | _ => false

/-! ## Doc comments -/

/-- A doc comment as the language writes it. Names in backticks are Lean names, so they are changed as well: `atMost` can be
`at_most`, and `none` can be `null`. `fields` are the names that mean a field or a parameter here. -/
def docText (doc : String) (fields : List String := []) : P String := do
  let pieces := doc.splitOn "`"
  -- An odd number of backticks, or a block of code.
  if pieces.length % 2 == 0 || (doc.splitOn "```").length > 1 then return doc
  let pieces ← pieces.zipIdx.mapM fun (s, i) => if i % 2 == 0 then return s else named s
  return "`".intercalate pieces
where
  named (s : String) : P String := do
    let env ← read
    let isName := !s.isEmpty && s.all fun c => c.isAlphanum || c == '.' || c == '_' || c == '?' || c == '\''
    if !isName then return s
    if s == "none" then return env.names.none_
    if fields.contains s then return env.names.field s
    let path := s.splitOn "." |>.filter (!·.isEmpty)
    -- `Agent.find` and `find` both mean `Decorum.Agent.find` inside `Decorum.Agent`.
    let mut at_ := env.definition
    repeat
      let n := path.foldl (fun n s => n.str s) at_
      if let some d := env.decls.find? n then return ← if d.isType then typeName n else valueName n
      -- `Turn.plain` is a field, and `Test.known` a constructor.
      if let .str owner last := n then
        if let some d := env.decls.find? owner then
          match d with
          | .record _ _ fs => if fs.any (·.name == last) then
              let field := env.names.field last
              if path.length == 1 then return field
              return s!"{← typeName owner}.{field}"
          | .union _ _ cs | .enum _ _ cs => if cs.any (·.name == last) then return ← ctorName owner last
          | _ => pure ()
      if at_ == .anonymous then break
      at_ := at_.getPrefix
    if env.decls.toList.any fun (_, d) => hasField d s then return env.names.field s
    return s
  hasField : Decl → String → Bool
    | .record _ _ fs, s => fs.any (·.name == s)
    | .union _ _ cs, s => cs.any fun c => c.fields.any (·.name == s)
    | _, _ => false

/-- A comment with `mark` in front of each line. -/
def marked (mark doc : String) : String := "\n".intercalate ((doc.splitOn "\n").map fun l => (mark ++ l).trimAsciiEnd.toString)

/-- A comment above `what`: `one` around a single line, or `first`, `each` line and `last`. An empty `first` or `last` is left out. -/
def commented (one : String → String) (first each last : String) (doc : Option String) (what : Format) : Format :=
  let comment := match doc with
    | none => []
    | some doc => match doc.splitOn "\n" with
      | [l] => [one l]
      | _ => (if first == "" then [] else [first]) ++ [marked each doc] ++
        (if last == "" then [] else [last])
  lines (comment.map text ++ [what])

end Render
