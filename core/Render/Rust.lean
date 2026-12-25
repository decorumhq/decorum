import Render.Language

/-!
# Rust

Rust has patterns and conditional expressions, so a body is printed the way it is. What it needs instead is to know who owns a
value, and that's why this file walks over the expressions itself and doesn't use `Dialect`.

* Parameters are borrowed (`&T`, `&str`, `&[T]`), except numbers and enumerations, which are copied, and structures that the
  function changes, which it takes over. Results are always owned.
* A value is moved where it's used for the last time and cloned everywhere else. `Str` and `List` in
  `adapters/rust/src/prelude.rs` only count a reference when they're cloned.
* A type that contains itself is behind an `Arc`.

`rustfmt` does the layout, so the code here is plain text.
-/

namespace Render
namespace Rust
open Lean (Name NameMap NameSet)

def reserved : List String :=
  ["abstract", "as", "async", "await", "become", "box", "break", "const", "continue", "crate", "do", "dyn", "else", "enum",
   "extern", "false", "final", "fn", "for", "gen", "if", "impl", "in", "let", "loop", "macro", "match", "mod", "move", "mut",
   "override", "priv", "pub", "ref", "return", "self", "static", "struct", "super", "trait", "true", "try", "type",
   "typeof", "union", "unsafe", "unsized", "use", "virtual", "where", "while", "yield"]

def names : Names where
  type := pascal
  value := fun _ parts => snake parts
  field := fun f => avoid reserved (snake [f])
  var := fun v => snake [v]
  ctor := fun type c => s!"{pascal type}::{pascal [c]}"
  none_ := "None"
  reserved := reserved

/-! ## Who owns a value -/

/-- What a variable holds in Rust, if its type in the core is `T`. -/
inductive Form
  /-- `T`, and copying it costs nothing. -/
  | copy
  /-- `&T` for such a type. -/
  | copyRef
  /-- `T` -/
  | own
  /-- `&T` -/
  | ref
  /-- `&str` or `&[T]` -/
  | slice
deriving BEq, Inhabited

structure Local where
  form : Form
  /-- The variables that this one borrows from, or itself. A function can borrow from several. -/
  owners : List String
  /-- Its name among the owners. A later variable with the same name is another one. -/
  self : String := ""

structure Own where
  /-- For each function, which parameters it takes over. -/
  taken : NameMap (List Bool) := {}
  locals : List (String × Local) := []
  /-- Variables that are needed again later, so they can't be moved. -/
  held : List String := []

abbrev R := ReaderT Own P

/-- With more variables: the name, the type, and what Rust has in it. -/
def withLocals (vars : List (String × Ty × Local)) (k : R α) : R α :=
  withReader (fun own =>
      let new := vars.map fun (n, _, l) =>
        let self := s!"{n}@{own.locals.length}"
        (n, { l with self, owners := l.owners.map fun o => if o == n then self else o })
      { own with locals := new ++ own.locals })
    (withVars (vars.map fun (n, t, _) => (n, t)) k)

def localOf (n : String) : R Local := do
  let some l := (← read).locals.lookup n | fail s!"the variable {n} isn't in scope"
  return l

/-- The variable behind a place: `x`, `x.field` or `x.0`. -/
partial def rootVar : Ex → Option String
  | .var n => some n
  | .field e _ | .op .fst [e] | .op .snd [e] => rootVar e
  | _ => none

def isPlace (e : Ex) : Bool := (rootVar e).isSome

/-- The variables that an expression uses, without its own. -/
partial def varsIn : Ex → List String
  | .var n => [n]
  | .bind n _ v b _ => varsIn v ++ (varsIn b).filter (· != n)
  | .lam ps b _ => (varsIn b).filter fun x => !ps.any (·.1 == x)
  | .cases ss as _ => ss.flatMap (fun (s, _) => varsIn s) ++ as.flatMap fun (ps, b) => (varsIn b).filter fun x => !(ps.flatMap Pat.vars).contains x
  | e => e.inside.flatMap varsIn

/-- The parameters that a loop can go on borrowing, because each new value is a part of the old one: the rest of a list, or a branch of a
tree. For all others, the function needs values of its own. -/
partial def lent (ps : List (String × Ty)) (e : Ex) : List String :=
  (ps.map (·.1)).filter fun x => e.changes x && go x [x] e
where
  within (inside : List String) (e : Ex) : Bool := ((rootVar e).map inside.contains).getD false
  /-- `inside` are the variables that borrow from `x`. -/
  go (x : String) (inside : List String) : Ex → Bool
    | .again vs _ => vs.all fun (y, v) => y != x || within inside v
    | .bind n _ v b _ => go x (if within inside v then n :: inside else inside.filter (· != n)) b
    | .cases ss as _ => as.all fun (ps, b) =>
      let new := (ss.zip ps).flatMap fun ((s, _), p) => p.vars.map fun v => (v, within inside s)
      go x (new.filterMap (fun (v, isIn) => if isIn then some v else none) ++ inside.filter fun v => !new.any (·.1 == v)) b
    | .ite _ a b _ => go x inside a && go x inside b
    | _ => true

/-- What these expressions need: their variables, or the ones that those borrow from. -/
def uses (es : List Ex) : R (List String) := do
  let locals := (← read).locals
  return (es.flatMap varsIn).flatMap fun n => ((locals.lookup n).map (·.owners)).getD []

/-- These variables are needed again after `k`. -/
def holding (names : List String) (k : R α) : R α := withReader (fun own => { own with held := names ++ own.held }) k

/-- Code that may run more than once, or later. Nothing from outside can be moved in it. -/
def inside (k : R α) : R α := withReader (fun own => { own with held := own.locals.flatMap (·.2.owners) ++ own.held }) k

def movable (n : String) : R Bool := do
  let l ← localOf n
  return l.form == .own && l.owners == [l.self] && !(← read).held.contains l.self

/-- `f` for each expression, evaluated in this order. -/
partial def inOrder (f : α → R String) (ex : α → Ex) : List α → R (List String)
  | [] => return []
  | a :: rest => do
    let later ← uses (rest.map ex)
    return (← holding later (f a)) :: (← inOrder f ex rest)

/-! ## Types -/

/-- Whether values of this type are behind an `Arc`. -/
def isPointer (t : Ty) : P Bool := do
  match ← behind t with
  | .named n => isEndless n
  | _ => return false

mutual

partial def ty (t : Ty) : P String := do
  match t with
  | .bool => return "bool"
  | .nat => return "u64"
  | .int => return "i64"
  | .str => return "Str"
  | .unit => return "()"
  | .list a => return s!"List<{← ty a}>"
  | .opt a => return s!"Option<{← ty a}>"
  | .pair a b => return s!"({← ty a}, {← ty b})"
  | .fn as r => return s!"dyn Fn({", ".intercalate (← as.mapM paramTy)}) -> {← ty r}"
  | .named n =>
    let name ← typeName n
    return if ← isPointer t then s!"Arc<{name}>" else name

/-- The type of a parameter that isn't taken over. -/
partial def paramTy (t : Ty) : P String := do
  if ← isScalar t then return ← ty t
  match ← behind t with
  | .str => return "&str"
  | .list a => return s!"&[{← ty a}]"
  | _ => return "&" ++ (← ty t)

end

def paramForm (t : Ty) : P Form := do
  if ← isScalar t then return .copy
  match ← behind t with
  | .str | .list _ => return .slice
  | _ => return .ref

/-! ## Expressions

`owned`, `borrow`, `recv` and `side` print the same expression for a place that wants a `T`, a `&T`, something to call a method on,
and one side of a comparison. `iter` and `opt` print a list and an option to go on with, so a chain of operations builds no
lists in between. -/

def par (own min : Nat) (s : String) : String := if own < min then s!"({s})" else s

/-- Whether it's certain that an expression returns a constant text, which is a `&str` in Rust. -/
def isConstText (e : Ex) : P Bool := do
  match e with
  | .lit (.str _) => return true
  | .ref n =>
    let d ← declOf n
    return (d matches some (.const _ _ _ (.lit (.str _))))
  | _ => return false

/-- `rustfmt` gives up on a whole statement if a line in it is too long, so a long text goes on in the next line after a `\`. -/
def quote (s : String) : String :=
  let long := 50
  let step := fun (done, line, length) (c : Char) =>
    let isBreak := length > long && !c.isWhitespace && line.endsWith " "
    let c' := ((Render.quote c.toString).drop 1).dropEnd 1 |>.toString
    if isBreak then (done ++ line ++ "\\\n", c', 1) else (done, line ++ c', length + 1)
  let (done, line, _) := s.toList.foldl step ("", "", 0)
  "\"" ++ done ++ line ++ "\""

def constName (n : Name) : P String := return (← valueName n).toUpper

/-- A constant that's a `const` in Rust. All others are functions without arguments. -/
def isConstant (n : Name) : P Bool := do
  let some (.const _ _ t (.lit _)) ← declOf n | return false
  return (← isScalar t) || ((← behind t) matches .str)

/-- What an iterator or an option contains: items that are copied, or `otherwise`. -/
def itemForm (t : Ty) (otherwise : Form) : P Form := return if ← isScalar t then .copy else otherwise

def itemOf (e : Ex) : P Ty := do
  match ← behind (← typeOf e) with
  | .list a | .opt a => return a
  | _ => fail "an item of something that isn't a list or an option"

/-- `f` as a function with parameters of its own. -/
def expand (f : Ex) : P (List (String × Ty) × Ex) := do
  match f with
  | .lam ps b _ => return (ps, b)
  | .ref n =>
    let some (.func _ _ ps _ _) ← declOf n | fail s!"{n} isn't a function"
    return (ps, .call n (ps.map (.var ·.1)))
  | f =>
    let .fn ts _ ← behind (← typeOf f) | fail "something that isn't a function"
    let ps := ts.zipIdx.map fun (t, i) => (s!"arg{i + 1}", t)
    return (ps, .apply f (ps.map (.var ·.1)))

/-- The parts of a long `++`, where a number doesn't have to become a text first. -/
partial def chunks : Ex → List Ex
  | .op .strAppend [a, b] => chunks a ++ chunks b
  | .op .strOfNat [a] | .op .strOfInt [a] => [a]
  | e => [e]

/-- Whether the list is better not built, because only something about it matters. -/
def isLazy : Ex → Bool
  | .op .listFilter _ | .op .listMap _ | .op .listFilterMap _ | .op .listFlatMap _ | .op .listTakeWhile _
  | .op .listAppend _ | .cons .. => true
  | _ => false

/-- Whether it's what `Default` gives in Rust. -/
def isNothing : Ex → Bool
  | .none _ | .list _ [] | .lit (.nat 0) | .lit (.bool false) | .lit (.str "") => true
  | _ => false

/-- A pattern in Rust, and what goes with it. -/
structure Matched where
  head : String
  /-- What else has to be true. Rust has no patterns for what's inside of a `Str`, a `List` or an `Arc`. -/
  tests : List String := []
  /-- Statements before the arm. -/
  lets : String := ""
  locals : List (String × Ty × Local) := []

def Matched.and (a b : Matched) : Matched :=
  { a with tests := a.tests ++ b.tests, lets := a.lets ++ b.lets, locals := a.locals ++ b.locals }

def Matched.test (m : Matched) : String := if m.tests.isEmpty then "" else s!" if {" && ".intercalate m.tests}"

/-- The same pattern where the parts without variables fit anything. It's for a value that is known to fit already. -/
partial def onlyVars (p : Pat) : Pat :=
  if p.vars.isEmpty then .any else match p with
  | .some p => .some (onlyVars p)
  | .cons a b => .cons (onlyVars a) (onlyVars b)
  | .pair a b => .pair (onlyVars a) (onlyVars b)
  | .ctor t c fs => .ctor t c (fs.map fun (n, p) => (n, onlyVars p))
  | .record t fs => .record t (fs.map fun (n, p) => (n, onlyVars p))
  | p => p

/-- The same pattern without variables. -/
partial def blind : Pat → Pat
  | .var _ => .any
  | .succ p => .succ (blind p)
  | .some p => .some (blind p)
  | .cons a b => .cons (blind a) (blind b)
  | .pair a b => .pair (blind a) (blind b)
  | .ctor t c fs => .ctor t c (fs.map fun (n, p) => (n, blind p))
  | .record t fs => .record t (fs.map fun (n, p) => (n, blind p))
  | p => p

mutual

/-- An expression of type `T`. -/
partial def owned (e : Ex) (min : Nat := 0) : R String := do
  match e with
  | .var n =>
    let x ← varName n
    match (← localOf n).form with
    | .copy => return x
    | .copyRef => return par 16 min s!"*{x}"
    | .own => return if ← movable n then x else s!"{x}.clone()"
    | .ref => return s!"{x}.clone()"
    | .slice => return s!"{if (← behind (← typeOf e)) matches .str then "Str" else "List"}::from({x})"
  | .field b _ | .op .fst [b] | .op .snd [b] =>
    let place ← recv e
    if (← isScalar (← typeOf e)) || !isPlace b then return place
    let some x := rootVar b | return place
    return if (← movable x) && !(← isBehind b) then place else s!"{place}.clone()"
  | .lit (.nat n) => return toString n
  | .lit (.bool b) => return toString b
  | .lit (.str s) => return s!"Str::from({quote s})"
  | .unit => return "()"
  | .none _ => return "None"
  | .some a => return s!"Some({← owned a})"
  | .list _ [] => return "List::new()"
  | .list _ es => return s!"List::from([{", ".intercalate (← inOrder owned id es)}])"
  | .pair a b => return s!"({", ".intercalate (← inOrder owned id [a, b])})"
  | .record t fs => made (.named t) s!"{← typeName t} \{ {", ".intercalate (← props fs)} }"
  | .update t b fs =>
    let fields ← holding (← uses [b]) (props fs)
    let base ← if ← isPointer (.named t) then pure s!"{← typeName t}::clone({← borrow b})" else owned b
    made (.named t) s!"{← typeName t} \{ {", ".intercalate fields}, ..{base} }"
  | .ctor t c fs =>
    let head ← ctorName t c
    let fields ← props fs
    made (.named t) (if fs.isEmpty then head else s!"{head} \{ {", ".intercalate fields} }")
  | .ref n =>
    if ← isConstText e then return s!"Str::from({← constName n})"
    if ← isConstant n then return ← constName n
    if ← isConst n then return s!"{← valueName n}()"
    valueName n
  | .call f es => return s!"{← valueName f}({", ".intercalate (← arguments f es)})"
  | .apply f es => return s!"{← recv f}({", ".intercalate (← es.mapM argument)})"
  | .lam .. => fail "a function that's neither an argument nor the value of a variable"
  | .ite c a b _ => return par 1 min (← cond c a b)
  | .bind .. => return s!"\{ {← body e} }"
  | .cases .. => return par 1 min (← body e)
  | .again .. => fail "the next round of a loop inside an expression"
  | .cons .. => collect e
  | .op o es => op o es min
  | .isCtor .. | .part .. => fail "a pattern that has been taken apart"

/-- A new value of a structure or a union. -/
partial def made (t : Ty) (value : String) : R String :=
  return if ← isPointer t then s!"Arc::new({value})" else value

/-- Whether a place is behind an `Arc`, where nothing can be moved away. -/
partial def isBehind (e : Ex) : R Bool := do
  if ← isPointer (← typeOf e) then return true
  match e with
  | .field b _ | .op .fst [b] | .op .snd [b] => isBehind b
  | _ => return false

partial def cond (c a b : Ex) (loop := false) : R String := do
  let c ← holding (← uses [a, b]) (owned c)
  let other ← match b with
    | .ite c a b _ => cond c a b loop
    | b => pure s!"\{ {← body b loop} }"
  return s!"if {c} \{ {← body a loop} } else {other}"

partial def props (fs : List (String × Ex)) : R (List String) :=
  inOrder (fun (n, e) => do
    let (n, v) := (← fieldName n, ← owned e)
    return if v == n then v else s!"{n}: {v}") (·.2) fs

/-- The arguments of a core function. One that is taken over can't be borrowed for another argument. -/
partial def arguments (f : Name) (es : List Ex) : R (List String) := do
  let taken := ((← read).taken.find? f).getD []
  let mut out := []
  let mut borrowed := []
  for e in es, i in [0:es.length] do
    let later ← uses (es.drop (i + 1))
    let takes := taken[i]?.getD false
    out := out ++ [← holding (later ++ borrowed) (if takes then owned e else argument e)]
    if !takes && isPlace e then borrowed := borrowed ++ (← uses [e])
  return out

partial def argument (e : Ex) : R String := do
  if e matches .lam .. then
    let (ps, _) ← expand e
    return s!"&{← closure e (← ps.mapM fun (_, t) => paramForm t)}"
  if ← isScalar (← typeOf e) then owned e else borrow e

/-- An expression of type `&T`, `&str` or `&[T]`. -/
partial def borrow (e : Ex) : R String := do
  match e with
  | .var n =>
    let (x, form) := (← varName n, (← localOf n).form)
    return if form == .own || form == .copy then "&" ++ x else x
  | .field .. | .op .fst [_] | .op .snd [_] => return s!"&{← if isPlace e then recv e else owned e}"
  | .lit (.str s) => return quote s
  | .ref n =>
    if ← isConstText e then constName n else return s!"&{← owned e}"
  | .list _ es =>
    if let [e] := es then
      if isPlace e && !(← isScalar (← typeOf e)) then
        let isSlice ← match e with
          | .var n => pure ((← localOf n).form == .slice)
          | _ => pure false
        if !isSlice then return s!"std::slice::from_ref({← borrow e})"
    return s!"&[{", ".intercalate (← inOrder owned id es)}]"
  | e => return s!"&{← owned e 16}"

/-- Something to call a method on or to take a field of. Rust follows references by itself there. -/
partial def recv (e : Ex) : R String := do
  match e with
  | .var n => varName n
  | .field b n => return s!"{← recv b}.{← fieldName n}"
  | .op .fst [a] => return s!"{← recv a}.0"
  | .op .snd [a] => return s!"{← recv a}.1"
  | .lit (.str s) => return quote s
  | .ref n => if ← isConstText e then constName n else owned e 20
  | e => owned e 20

/-- One side of a comparison: `T`, `str` or `[T]`, without a copy. -/
partial def side (e : Ex) : R String := do
  match e with
  | .var n =>
    let (x, form) := (← varName n, (← localOf n).form)
    return if form == .own || form == .copy then x else "*" ++ x
  | .field .. | .op .fst [_] | .op .snd [_] => recv e
  | .lit (.str _) => return s!"*{← recv e}"
  | .ref _ => if ← isConstText e then return s!"*{← recv e}" else owned e 10
  | e => owned e 10

/-- `Option<&str>`, to compare texts without copying them. -/
partial def optStr (e : Ex) : R String := do
  match e with
  | .none _ => return "None"
  | .some a =>
    if ← isConstText a then return s!"Some({← recv a})"
    if let .var n := a then
      if (← localOf n).form == .slice then return s!"Some({← varName n})"
    return s!"Some(&*{← recv a})"
  | e => return s!"{← recv e}.as_deref()"

/-- The new values of the parameters for the next round of a loop. -/
partial def again (values : List (String × Ex)) : R String := do
  let new := changes values
  -- The others are needed again, too.
  let same := (values.map (·.1)).filter fun x => !new.any (·.1 == x)
  let value (e : Ex) (x : String) : R String := do if (← localOf x).form matches .ref | .slice then borrow e else owned e
  let values ← holding (← uses (same.map .var)) (inOrder (fun (x, e) => value e x) (·.2) new)
  let names ← new.mapM fun (x, _) => varName x
  match names, values with
  | [x], [v] => return s!"{x} = {v};"
  | names, values => return s!"({", ".intercalate names}) = ({", ".intercalate values});"

/-- A sequence of statements that ends in an expression. In a loop, it ends by returning that, or by getting ready for the next round. -/
partial def body (e : Ex) (loop := false) : R String := do
  match e with
  | .again vs _ => again vs
  | .bind n t v b r =>
    if let .cases [(.var m, ct)] as _ := b then
      -- A value that is only looked at once needs no name.
      if m == n && !(as.flatMap fun (_, b) => varsIn b).contains n then return ← cases [(v, ct)] as loop
    let later ← uses [.bind n t .unit b r]
    let (value, l) ← holding later (bound n t v)
    -- Rust can't always work out the type of an empty list or option.
    let note ← if v matches .none _ | .list _ [] then pure s!": {← ty t}" else pure ""
    return s!"let {← varName n}{note} = {value};\n" ++ (← withLocals [(n, t, l)] (body b loop))
  | .cases ss as _ => cases ss as loop
  | .ite c a b _ => cond c a b loop
  | e =>
    let value ← owned e
    return if loop then s!"return {value};" else value

/-- The value of a variable, and what it holds. It's a reference if the value is in another variable. -/
partial def bound (n : String) (t : Ty) (v : Ex) : R (String × Local) := do
  if let .lam ps _ _ := v then
    let types ← ps.mapM fun (_, t) => paramTy t
    return (← closure v (← ps.mapM fun (_, t) => paramForm t) (types := types), { form := .own, owners := n :: (← uses [v]) })
  if ← isScalar t then return (← owned v, { form := .copy, owners := [n] })
  if ← isConstText v then return (← recv v, { form := .slice, owners := [n] })
  match rootVar v with
  | none => return (← owned v, { form := .own, owners := [n] })
  | some x =>
    let base ← localOf x
    -- The last use of a value of its own.
    if (v matches .var _) && (← movable x) then return (← varName x, { form := .own, owners := [n] })
    let form := if (v matches .var _) && base.form == .slice then .slice else .ref
    return (← borrow v, { form, owners := base.owners })

partial def cases (ss : List (Ex × Ty)) (as : List (List Pat × Ex)) (loop := false) : R String := do
  let after ← uses (as.map (·.2))
  let columns : List (String × Ty × Form × List String) ← ss.mapM fun (s, t) => do
    if ← isScalar t then return (← holding after (owned s), t, .own, [])
    let isText := (← behind t) matches .str
    if ← isPointer t then
      let value ← if isPlace s then side s else holding after (owned s 16)
      return (s!"&*{value}", t, .ref, ← uses (if isPlace s then [s] else []))
    match rootVar s with
    | none =>
      if isText || ((← behind t) matches .list _) then return (s!"&*{← holding after (owned s 16)}", t, .slice, [])
      return (← holding after (owned s), t, .own, [])
    | some x =>
      if isText || ((← behind t) matches .list _) then
        let isSlice := (s matches .var _) && (← localOf x).form == .slice
        let value ← if isSlice then recv s else ("&*" ++ ·) <$> side s
        return (value, t, .slice, ← uses [.var x])
      if (s matches .var _) && !after.contains x && (← movable x) then return (← varName x, t, .own, [])
      return (← borrow s, t, .ref, ← uses [.var x])
  let arms : List (List String × Matched × String) ← as.mapM fun (ps, b) => do
    let mut heads := []
    let mut all : Matched := { head := "" }
    for p in ps, (_, t, form, owners) in columns, i in [0:ps.length] do
      let r ← pat p t form owners s!"it{i + 1}"
      heads := heads ++ [r.head]
      all := all.and r
    return (heads, all, all.lets ++ (← withLocals all.locals (body b loop)))
  let tuple : List String → String | [x] => x | xs => s!"({", ".intercalate xs})"
  let on := tuple (columns.map (·.1))
  -- Neighbours that do the same become one.
  let same := arms.splitBy fun (_, m, a) (_, n, b) =>
    a == b && m.tests.isEmpty && n.tests.isEmpty && m.locals.isEmpty && n.locals.isEmpty
  let arms := same.map fun arms =>
    let last := arms.getLastD ([], { head := "" }, "")
    let heads := arms.map (tuple ·.1)
    ((if heads.contains "_" then "_" else " | ".intercalate heads) ++ last.2.1.test, last.2.2)
  match arms with
  | [(h, b)] => if (same.map (·.length)) == [1] then return s!"let {h} = {on};\n{b}" else return b
  | [(h, "true"), ("_", "false")] => return s!"matches!({on}, {h})"
  | [(h, "false"), ("_", "true")] => return s!"!matches!({on}, {h})"
  | arms => return s!"match {on} \{ {", ".intercalate (arms.map fun (h, b) => s!"{h} => \{ {b} }")} }"

/-- A closure for items of these forms. With `byRef`, Rust passes a reference to the item. -/
partial def closure (f : Ex) (forms : List Form) (byRef : Bool := false) (types : List String := []) : R String := do
  let (ps, b) ← expand f
  -- A function by its name, if it takes exactly these items.
  if let .call n es := b then
    if types.isEmpty && es == ps.map (.var ·.1) then
      let taken := ((← read).taken.find? n).getD []
      let some (.func _ _ own _ _) ← declOf n | fail s!"{n} isn't a function"
      let fits ← (own.zip forms).zipIdx.allM fun (((_, t), form), i) => do
        if byRef then return form == .own && (← paramForm t) == .ref
        if taken[i]?.getD false then return form == .own
        return form == (← paramForm t)
      if fits then return ← valueName n
  if let .apply (.var g) es := b then
    if !byRef && types.isEmpty && es == ps.map (.var ·.1) then
      if ← (ps.zip forms).allM fun ((_, t), form) => return (← paramForm t) == form then return ← varName g
  let locals := (ps.zip forms).map fun ((n, t), form) =>
    (n, t, { form := if byRef && form == .own then .ref else form, owners := [n] : Local })
  let names ← (ps.zip forms).zipIdx.mapM fun (((n, _), form), i) => do
    let name ← if b.count n == 0 then pure "_" else varName n
    let name := if byRef && form != .own && name != "_" then "&" ++ name else name
    return match types[i]? with | some t => s!"{name}: {t}" | none => name
  let inner ← inside (withLocals locals (body b))
  return s!"|{", ".intercalate names}| {if b matches .bind .. | .cases .. then s!"\{ {inner} }" else inner}"

/-- A list as an iterator, and the form of its items. The iterator may borrow from the variables in `e`. -/
partial def iter (e : Ex) : R (String × Form) := do
  let item ← itemOf e
  let over (l : Ex) (others : List Ex) : R (String × Form) := do holding (← uses others) (iter l)
  let own (i : String) (k : Form) : String := if k == .ref then s!"{i}.cloned()" else i
  let isSame : Ex → Bool | .lam [(x, _)] (.var y) _ => x == y | _ => false
  match e with
  | .op .listFilter [l, f] => let (i, k) ← over l [f]; return (s!"{i}.filter({← closure f [k] true})", k)
  | .op .listTakeWhile [l, f] => let (i, k) ← over l [f]; return (s!"{i}.take_while({← closure f [k] true})", k)
  | .op .listMap [l, f] => let (i, k) ← over l [f]; return (s!"{i}.map({← closure f [k]})", ← itemForm item .own)
  | .op .listFilterMap [l, f] =>
    let (i, k) ← over l [f]
    if isSame f && k != .ref then return (s!"{i}.flatten()", ← itemForm item .own)
    return (s!"{i}.filter_map({← closure f [k]})", ← itemForm item .own)
  | .op .listFlatMap [l, f] =>
    let (i, k) ← over l [f]
    if isSame f && k != .ref then return (s!"{i}.flatten()", ← itemForm item .own)
    return (s!"{i}.flat_map({← closure f [k]})", ← itemForm item .own)
  | .op .listTake [l, n] => let (i, k) ← over l [n]; return (s!"{i}.take({← size n})", k)
  | .op .listDrop [l, n] => let (i, k) ← over l [n]; return (s!"{i}.skip({← size n})", k)
  | .op .listReverse [l] =>
    if isPlace l then let (i, k) ← iter l; return (s!"{i}.rev()", k)
    let k ← itemForm item .ref
    return (s!"{← owned l 20}.iter(){if k == .copy then ".copied()" else ""}.rev()", k)
  | .op .listAppend [a, b] =>
    let (i, k) ← over a [b]
    let (j, k') ← holding (← uses [a]) (chained b item)
    if k == k' then return (s!"{i}.chain({j})", k)
    return (s!"{own i k}.chain({own j k'})", ← itemForm item .own)
  | .op .optToList [o] => let (o, k) ← opt o; return (s!"{o}.into_iter()", k)
  | .cons a l =>
    let (j, k) ← holding (← uses [a]) (chained l item)
    return (s!"[{← holding (← uses [l]) (owned a)}].into_iter().chain({own j k})", ← itemForm item .own)
  | .list _ [] => return (s!"std::iter::empty::<{← ty item}>()", ← itemForm item .own)
  | .list _ es => return (s!"[{", ".intercalate (← inOrder owned id es)}].into_iter()", ← itemForm item .own)
  | e =>
    let k ← itemForm item .ref
    -- A list that nobody else has gives its items away.
    if !isPlace e then return (s!"{← owned e 20}.into_iter()", ← itemForm item .own)
    return (s!"{← recv e}.iter(){if k == .copy then ".copied()" else ""}", k)
where
  /-- The argument of `chain`, which turns lists and arrays into an iterator itself. -/
  chained (e : Ex) (item : Ty) : R (String × Form) := do
    match e with
    | .list _ (e :: es) => return (s!"[{", ".intercalate (← inOrder owned id (e :: es))}]", ← itemForm item .own)
    | .op .optToList [o] => opt o
    | .list .. | .op .listTake _ | .op .listDrop _ | .op .listReverse _ => iter e
    | e => if isLazy e || isPlace e then iter e else return (← owned e, ← itemForm item .own)

/-- A number of items. -/
partial def size (e : Ex) : R String := do
  if let .lit (.nat n) := e then return toString n
  -- What's left after a division by a small number has room.
  if e matches .op .mod _ then return s!"{← owned e 15} as usize"
  return s!"prelude::count({← owned e})"

partial def collect (e : Ex) : R String := do
  let (i, k) ← iter e
  return s!"{i}{if k == .ref then ".cloned()" else ""}.collect::<List<_>>()"

/-- An option as `Option<&T>` or `Option<T>`, and the form of its value. -/
partial def opt (e : Ex) : R (String × Form) := do
  let item ← itemOf e
  match e with
  | .op .listFind [l, f] =>
    let (i, k) ← holding (← uses [f]) (iter l)
    return (s!"{i}.find({← closure f [k] true})", k)
  | .op .listHead [l] =>
    if isPlace l then return ← first "first()" l item
    if let .op .listDrop [l, n] := l then
      if isPlace l then return ← first s!"get({← size n})" l item
      let (i, k) ← holding (← uses [n]) (iter l)
      return (s!"{i}.nth({← size n})", k)
    let (i, k) ← iter l; return (s!"{i}.next()", k)
  | .op .listLast [l] =>
    if isPlace l then return ← first "last()" l item
    if let .op .listFilter [l, f] := l then
      if hasEnd l then
        let (i, k) ← holding (← uses [f]) (iter l)
        return (s!"{i}.rfind({← closure f [k] true})", k)
    let (i, k) ← iter l; return (s!"{i}.{if hasEnd l then "next_back" else "last"}()", k)
  | e =>
    if ← isScalar item then return (← owned e 20, .copy)
    if isPlace e then return (s!"{← recv e}.as_ref()", .ref)
    return (← owned e 20, .own)
where
  /-- Whether the iterator can start at the end. -/
  hasEnd : Ex → Bool
    | .op .listFilter [l, _] | .op .listMap [l, _] | .op .listFilterMap [l, _] => hasEnd l
    | l => isPlace l
  first (method : String) (l : Ex) (item : Ty) : R (String × Form) := do
    let k ← itemForm item .ref
    return (s!"{← recv l}.{method}{if k == .copy then ".copied()" else ""}", k)

partial def finish (e : Ex) : R String := do
  let (o, k) ← opt e
  return if k == .ref then s!"{o}.cloned()" else o

partial def op (o : Op) (es : List Ex) (min : Nat) : R String := do
  let all ← uses es
  let binary (p : Nat) (sym : String) (a b : Ex) (left := p) : R String := holding all do
    let a ← owned a left
    -- `x as u64 < y` would start a generic type.
    let a := if sym.startsWith "<" && a.endsWith " as u64" then s!"({a})" else a
    return par p min s!"{a} {sym} {← owned b (p + 1)}"
  let compare (sym : String) (t : Ty) (a b : Ex) : R String := holding all do
    if let .opt u ← behind t then
      if (← behind u) matches .str then return par 9 min s!"{← optStr a} {sym} {← optStr b}"
    if ← isScalar t then return par 9 min s!"{← owned a 10} {sym} {← owned b 10}"
    return par 9 min s!"{← side a} {sym} {← side b}"
  let prelude (name : String) (as : List Ex) : R String := holding all do
    return s!"prelude::{name}({", ".intercalate (← as.mapM argument)})"
  match o, es with
  | .not, [.op (.eq t) [a, b]] => compare "!=" t a b
  | .not, [.op .optIsSome [a]] => op .optIsNone [a] min
  | .not, [.op .optIsNone [a]] => op .optIsSome [a] min
  | .not, [a] => return par 16 min s!"!{← owned a 16}"
  | .and, [a, b] => binary 5 "&&" a b
  | .or, [a, b] => binary 4 "||" a b
  | .eq t, [a, b] => compare "==" t a b
  | .ne t, [a, b] => compare "!=" t a b
  | .lt, [.lit (.nat 0), .op .listLength [l]] => op .not [.op .listIsEmpty [l]] min
  | .lt, [a, b] => binary 9 "<" a b 10
  | .le, [a, b] => binary 9 "<=" a b 10
  | .add, [a, b] => binary 12 "+" a b
  | .intSub, [a, b] => binary 12 "-" a b
  | .mul, [a, b] => binary 13 "*" a b
  | .intNeg, [a] => return par 16 min s!"-{← owned a 16}"
  | .natToInt, [a] => return par 14 min s!"{← owned a 15} as i64"
  | .sub, [a, b] => return s!"{← owned a 20}.saturating_sub({← owned b})"
  | .div, _ => prelude "div" es
  | .mod, _ => prelude "modulo" es
  | .min, [a, b] => return s!"{← owned a 20}.min({← owned b})"
  | .max, [a, b] => return s!"{← owned a 20}.max({← owned b})"
  | .strAppend, _ => holding all do
    let mut text := ""
    let mut args := []
    for c in chunks (.op .strAppend es) do
      match c with
      | .lit (.str s) => text := text ++ ((s.replace "{" "{{").replace "}" "}}")
      | .var n => text := text ++ s!"\{{← varName n}}"
      | e => text := text ++ "{}"; args := args ++ [← recv e]
    if args.isEmpty && !text.contains '{' && !text.contains '}' then return s!"Str::from({quote text})"
    return s!"Str::from(format!({", ".intercalate (quote text :: args)}))"
  | .strIsEmpty, [a] => return s!"{← recv a}.is_empty()"
  | .strJoin, [l, s] => holding all do return s!"prelude::join({(← iter l).1}, {← borrow s})"
  | .strSplit, _ => prelude "split" es
  | .strContains, _ => prelude "has" es
  | .strLower, [a] => return s!"Str::from({← recv a}.to_ascii_lowercase())"
  | .strTrim, _ => prelude "trim" es
  | .strChars, _ => prelude "chars" es
  | .strCode, _ => prelude "code" es
  | .strOfCode, _ => prelude "of_code" es
  | .strLength, _ => prelude "length" es
  | .strTake, _ => prelude "take_text" es
  | .strDrop, _ => prelude "drop_text" es
  | .strPieces, _ => prelude "pieces" es
  | .strTokens, _ => prelude "tokens" es
  | .strQuote, _ => prelude "quote" es
  | .strByte, _ => prelude "byte_at" es
  | .strSorted, _ => prelude "sorted" es
  | .listZip, _ => prelude "zip" es
  | .strOfNat, [a] | .strOfInt, [a] => return s!"Str::from({← owned a 20}.to_string())"
  | .listIsEmpty, [a] =>
    if isLazy a then return s!"{(← iter a).1}.next().is_none()"
    return s!"{← recv a}.is_empty()"
  | .listLength, [a] =>
    let n ← if isLazy a then pure s!"{(← iter a).1}.count()" else pure s!"{← recv a}.len()"
    return par 14 min s!"{n} as u64"
  | .listAny, [l, .lam [(x, _)] (.op (.eq t) [.var y, a]) _] =>
    if x == y && a.count x == 0 && !isLazy l then return ← op (.listContains t) [l, a] min
    let (i, k) ← holding all (iter l)
    return s!"{i}.any({← closure (.lam [(x, t)] (.op (.eq t) [.var y, a]) .bool) [k]})"
  | .listAny, [l, f] => let (i, k) ← holding all (iter l); return s!"{i}.any({← closure f [k]})"
  | .listAll, [l, f] => let (i, k) ← holding all (iter l); return s!"{i}.all({← closure f [k]})"
  | .listFindSome, [l, f] => let (i, k) ← holding all (iter l); return s!"{i}.find_map({← closure f [k]})"
  | .listContains t, [l, a] => holding all do
    let list ← if isPlace l then recv l else owned l 20
    if ← isScalar t then return s!"{list}.contains(&{← owned a 16})"
    if (← behind t) matches .str then return s!"prelude::includes({← borrow l}, {← borrow a})"
    return s!"{list}.contains({← borrow a})"
  | .listFoldl, [l, f, z] =>
    let (i, k) ← holding all (iter l)
    -- The iterator borrows from the list for as long as the fold runs.
    let start ← holding (← uses [l, f]) (owned z)
    return s!"{i}.fold({start}, {← closure f [← itemForm (← typeOf z) .own, k]})"
  | .listFind, _ | .listHead, _ | .listLast, _ => finish (.op o es)
  | .optIsSome, [a] => return s!"{← look a}.is_some()"
  | .optIsNone, [a] => return s!"{← look a}.is_none()"
  | .optGetD, [.op .optMap [a, f], .lit (.bool other)] =>
    let (o, k) ← holding all (opt a)
    return s!"{o}.{if other then "is_none_or" else "is_some_and"}({← closure f [k]})"
  | .optGetD, [a, b] =>
    let value ← holding all (if ← isScalar (← typeOf b) then return (← opt a).1 else finish a)
    if isNothing b then return s!"{value}.unwrap_or_default()"
    if ← isFree b then
      let borrowed ← if isPlace a then uses [a] else pure []
      return s!"{value}.unwrap_or({← holding borrowed (owned b)})"
    return s!"{value}.unwrap_or_else(|| {← inside (owned b)})"
  | .optMap, [a, f] => let (o, k) ← holding all (opt a); return s!"{o}.map({← closure f [k]})"
  | .optBind, [a, f] => let (o, k) ← holding all (opt a); return s!"{o}.and_then({← closure f [k]})"
  | .optOr, [a, b] =>
    let first ← holding all (finish a)
    if ← isFree b then return s!"{first}.or({← owned b})"
    return s!"{first}.or_else(|| {← inside (owned b)})"
  | .listAppend, _ | .listMap, _ | .listFilter, _ | .listFilterMap, _ | .listFlatMap, _ | .listTakeWhile, _
  | .listReverse, _ | .listTake, _ | .listDrop, _ | .optToList, _ => holding all (collect (.op o es))
  | o, _ => fail s!"the operation {o.name}"
where
  look (a : Ex) : R String := do if isPlace a then recv a else return (← opt a).1
  /-- Whether it costs nothing to work this out although it may not be needed. -/
  isFree (b : Ex) : R Bool := do
    match b with
    | .lit (.nat _) | .lit (.bool _) | .none _ | .list _ [] | .ctor _ _ [] => return true
    | b => return isPlace b && (← isScalar (← typeOf b))

/-- `form` says how the value is matched: `own`, `ref` or `slice`. `name` is for the place itself, if it needs one. -/
partial def pat (p : Pat) (t : Ty) (form : Form) (owners : List String) (name : String) : R Matched := do
  let byValue := form == .own
  let sub (p : Pat) (t : Ty) (part : String) : R Matched := do
    let form := if byValue then .own else .ref
    let name := name ++ part
    if p matches .var _ | .any then return ← pat p t form owners name
    let inner ← if ← isPointer t then pure Form.ref
      else if (← behind t) matches .str | .list _ then pure Form.slice
      else return ← pat p t form owners name
    let value := s!"{if byValue then "&*" else "&**"}{name}"
    let test ← pat (blind p) t inner [] name
    let r ← pat (onlyVars p) t inner owners name
    return { head := name, tests := [s!"matches!({value}, {test.head}{test.test})"], locals := r.locals
             lets := if r.locals.isEmpty then "" else s!"let {r.head} = {value} else \{ unreachable!() };\n{r.lets}" }
  let fields (head : String) (types : List Field) (fs : List (String × Pat)) : R Matched := do
    if fs.isEmpty then return { head }
    let mut out : Matched := { head := "" }
    let mut hs := []
    for (f, p) in fs do
      if p == .any then continue
      let t := ((types.find? (·.name == f)).map (·.type)).getD .unit
      let f ← fieldName f
      let r ← sub p t s!"_{f}"
      hs := hs ++ [if r.head == f then f else s!"{f}: {r.head}"]
      out := out.and r
    let rest := if hs.length < types.length then [".."] else []
    return { out with head := s!"{head} \{ {", ".intercalate (hs ++ rest)} }" }
  match p, ← behind t with
  | .any, _ => return { head := "_" }
  | .var n, _ =>
    let form := if ← isScalar t then (if byValue then .copy else .copyRef) else form
    return { head := ← varName n, locals := [(n, t, { form, owners := if byValue || owners.isEmpty then [n] else owners })] }
  | .lit (.nat n), _ => return { head := toString n }
  | .lit (.bool b), _ => return { head := toString b }
  | .lit (.str s), _ => return { head := quote s }
  | .succ (.var n), _ =>
    let x ← varName n
    return { head := s!"{x} @ 1..", lets := s!"let {x} = {if byValue then x else s!"*{x}"} - 1;\n",
             locals := [(n, .nat, { form := .copy, owners := [n] })] }
  | .succ .any, _ => return { head := "1.." }
  | .none, _ => return { head := "None" }
  | .some p, .opt a => let r ← sub p a ""; return { r with head := s!"Some({r.head})" }
  | .nil, _ => return { head := "[]" }
  | .cons a b, .list item =>
    -- A pattern for a slice: `[a, b, rest @ ..]`.
    let first ← sub a item "_first"
    let rest ← pat b t .slice owners s!"{name}_rest"
    let more := match b with
      | .any => ".."
      | .var _ => s!"{rest.head} @ .."
      | _ => ((rest.head.drop 1).dropEnd 1).toString
    return { first.and rest with head := s!"[{first.head}{if more.isEmpty then "" else ", " ++ more}]" }
  | .pair a b, .pair x y =>
    let (l, r) := (← sub a x "_0", ← sub b y "_1")
    return { l.and r with head := s!"({l.head}, {r.head})" }
  | .ctor n c fs, _ => fields (← ctorName n c) (← ctorFields n c) fs
  | .record n fs, _ => fields (← typeName n) (← fieldsOf n) fs
  | _, _ => fail "a pattern that doesn't fit its type"

end

/-! ## Which parameters a function takes over -/

/-- Whether `x` ends up in the result of `e`, so that the function would have to clone it if it were borrowed. -/
partial def consumes (taken : NameMap (List Bool)) (x : String) : Ex → Bool
  | .var n => n == x
  | .update _ b fs => b == .var x || fs.any fun (_, e) => !(e matches .var _) && consumes taken x e
  | .call f es => es.zip ((taken.find? f).getD []) |>.any fun (e, t) => t && consumes taken x e
  | .ite _ a b _ => consumes taken x a || consumes taken x b
  | .bind _ _ v b _ => (!(v matches .var _) && consumes taken x v) || consumes taken x b
  | .cases _ as _ => as.any fun (_, b) => consumes taken x b
  | .op .optGetD [a, b] => consumes taken x a || consumes taken x b
  | .op .listFoldl [_, _, z] => consumes taken x z
  | _ => false

/-- The parameters that are worth taking over: structures that the function changes and gives back, and what a loop gives new values. A
function can also do that by calling another one, so this goes on until nothing changes. -/
partial def takenParams (known : NameMap (List Bool) := {}) : P (NameMap (List Bool)) := do
  let next ← (← read).program.decls.foldlM (init := known) fun m d => do match d with
    | .func n _ ps _ b =>
      let old := (m.find? n).getD []
      let lent := lent ps b
      return m.insert n (← ps.zipIdx.mapM fun ((x, t), i) => do
        if ← isScalar t then return false
        return old[i]?.getD false || ((← behind t) matches .named _) && consumes m x b || b.changes x && !lent.contains x)
    | _ => return m
  if next.toList.map (·.2) == known.toList.map (·.2) then return next
  takenParams next

/-! ## Declarations -/

def doc (d : Option String) (params : List String) (what : String) (mark : String := "///") : P String := do
  let some d := d | return what
  let d ← docText d params
  return marked (mark ++ " ") d ++ "\n" ++ what

def structure_ (fs : List Field) (visible : String) : P String := do
  return String.join (← fs.mapM fun f => do doc f.doc [] s!"{visible}{← fieldName f.name}: {← ty f.type},\n")

/-- Whether Rust's own `Default` gives every field its default. -/
def isDefault (fs : List Field) : P Bool := return !fs.isEmpty && fs.all fun f => f.default.any isNothing

/-- Whether `new` takes anything that can become this type. -/
def isInto (t : Ty) : P Bool := return (← behind t) matches .str | .list _

/-- `new`, which takes the fields without a default. -/
def maker (n : Name) (fs : List Field) : R (List String) := do
  if fs.all (·.default.isNone) then return []
  let name ← typeName n
  let given := fs.filter (·.default.isNone)
  let params ← given.mapM fun f => do
    let t ← ty f.type
    return s!"{← fieldName f.name}: {if ← isInto f.type then s!"impl Into<{t}>" else t}"
  let values ← fs.mapM fun f => do
    let field ← fieldName f.name
    match f.default with
    | some d => return s!"{field}: {← owned d}"
    | none => return if ← isInto f.type then s!"{field}: {field}.into()" else field
  if ← isDefault fs then return []
  if given.isEmpty then
    return [s!"impl Default for {name} \{ fn default() -> Self \{ {name} \{ {", ".intercalate values} } } }"]
  return [s!"impl {name} \{
    /// The other fields get the defaults of the core.
    pub fn new({", ".intercalate params}) -> Self \{ {name} \{ {", ".intercalate values} } } }"]

/-- `pub` for what users of the crate can see, and `pub(super)` for what another file of the core needs. -/
def visible (n : Name) : P String := do
  let p := (← read).program
  return if p.entries.contains n then "pub " else if p.exported.contains n then "pub(super) " else ""

def decl (d : Decl) : R (List String) := within d.name do
  let t ← typeName d.name
  match d with
  | .alias _ c a => return [← doc c [] s!"pub type {t} = {← ty a};"]
  | .enum _ c cs =>
    let cases ← cs.mapM fun c => do doc c.doc [] s!"{pascal [c.name]},\n"
    return [← doc c [] s!"#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash)]\npub enum {t} \{ {String.join cases} }"]
  | .record n c fs =>
    let derives := (if ← isDefault fs then ["Default"] else []) ++ ["Clone", "Debug", "PartialEq", "Eq"]
    return (← doc c (fs.map (·.name)) s!"#[derive({", ".intercalate derives})]\npub struct {t} \{ {← structure_ fs "pub "} }")
      :: (← maker n fs)
  | .union _ c cs =>
    let cases ← cs.mapM fun c => do
      let fields ← structure_ c.fields ""
      doc c.doc (c.fields.map (·.name)) s!"{pascal [c.name]}{if fields.isEmpty then "" else s!" \{ {fields} }"},\n"
    return [← doc c [] s!"#[derive(Clone, Debug, PartialEq, Eq)]\npub enum {t} \{ {String.join cases} }"]
  | .const n c t e =>
    let visible ← visible n
    if d.table?.isSome then return [← doc c [] s!"{visible}const {← constName n}: &str = include_str!({quote (← tablePath n)});"]
    if ← isConstText e then return [← doc c [] s!"{visible}const {← constName n}: &str = {← recv e};"]
    if ← isConstant n then return [← doc c [] s!"{visible}const {← constName n}: {← ty t} = {← owned e};"]
    let (type, value) := (← ty t, ← body e)
    let value := if e.isWork then s!"static ONCE: LazyLock<{type}> = LazyLock::new(|| \{ {value} });\nONCE.clone()" else value
    return [← doc c [] s!"{visible}fn {← valueName n}() -> {type} \{ {value} }"]
  | .func n c ps r e =>
    let taken := ((← read).taken.find? n).getD []
    let params ← ps.zipIdx.mapM fun ((x, t), i) => do
      let takes := taken[i]?.getD false
      let name := (if e.changes x then "mut " else if e.count x == 0 then "_" else "") ++ (← varName x)
      let type ← if takes then ty t else paramTy t
      let form ← if takes then pure .own else paramForm t
      return (s!"{name}: {type}", (x, t, { form, owners := [x] : Local }))
    let value ← withLocals (params.map (·.2)) (body e e.isLoop)
    let value := if e.isLoop then s!"loop \{ {value} }" else value
    return [← doc c (ps.map (·.1))
      s!"{← visible n}fn {← valueName n}({", ".intercalate (params.map (·.1))}) -> {← ty r} \{ {value} }"]

/-! ## JSON -/

/-- The type that is JSON itself. -/
def json (n : Name) (t : String) : P String := do
  let (field, number) ← jsonShape
  let made (c value : String) : P String := return s!"{← ctorName n c} \{ {names.field (field c)}: {value} }"
  let arm (c what : String) : P String := return s!"{← ctorName n c} \{ {names.field (field c)}: x } => {what},"
  return s!"impl Wire for {t} \{
    fn read(at: &Place) -> Result<Self, Error> \{ Ok(match at.value \{
      Parsed::Null => {← ctorName n "null"},
      Parsed::Bool(_) => {← made "bool" "Wire::read(at)?"},
      Parsed::Number(text) => {← made "num" s!"{← valueName number}(text)"},
      Parsed::Text(_) => {← made "str" "Wire::read(at)?"},
      Parsed::List(_) => {← made "list" "Wire::read(at)?"},
      Parsed::Object(_) => {← made "obj" "at.fields()?"},
    }) }
    fn write(&self, to: &mut Writer) \{ match self \{
      {← ctorName n "null"} => to.null(),
      {← arm "bool" "x.write(to)"} {← arm "num" "to.number(x)"} {← arm "str" "x.write(to)"} {← arm "list" "x.write(to)"}
      {← arm "obj" "to.object(x)"}
    } } }"

def codec (d : Decl) : R String := within d.name do
  let t ← typeName d.name
  let known (names : List String) : String := s!"&[{", ".intercalate (names.map quote)}]"
  let reads (fs : List Field) : R String := do
    return ", ".intercalate (← fs.mapM fun f => do
      let read ← match f.default with
        | none => pure s!"at.field({quote f.name})?"
        | some e =>
          unless isNothing e do fail s!"a default for {f.name}, which Rust can't have here"
          pure s!"at.field_or_default({quote f.name})?"
      return s!"{← fieldName f.name}: {read}")
  -- The defaults come from `new` or from `Default`. That way, a recording that leaves out a field checks them.
  let build (fs : List Field) : R String := do
    if fs.all (·.default.isNone) || (← isDefault fs) then return s!"Ok({t} \{ {← reads fs} })"
    let names ← fs.mapM fun f => return (f, ← fieldName f.name)
    let lets ← names.mapM fun (f, name) => do
      if f.default.isSome then return s!"let {name} = at.maybe({quote f.name})?;"
      let type ← if ← isInto f.type then pure s!": {← ty f.type}" else pure ""
      return s!"let {name}{type} = at.field({quote f.name})?;"
    let (given, others) := names.partition fun (f, _) => f.default.isNone
    let other := if given.isEmpty then s!"{t}::default()" else s!"{t}::new({", ".intercalate (given.map (·.2))})"
    let values := others.map fun (_, name) => s!"{name}: {name}.unwrap_or(other.{name})"
    return s!"{String.join lets} let other = {other}; Ok({t} \{ {", ".intercalate values}{if given.isEmpty then "" else ", ..other"} })"
  let impl (read write : String) : String :=
    s!"impl Wire for {t} \{ fn read(at: &Place) -> Result<Self, Error> \{ {read} } fn write(&self, to: &mut Writer) \{ {write} } }"
  match d with
  | .enum n _ cs =>
    let pairs ← cs.mapM fun c => return s!"({quote c.name}, {← ctorName n c.name})"
    let arms ← cs.mapM fun c => return s!"{← ctorName n c.name} => {quote c.name},"
    return impl s!"at.one_of(&[{", ".intercalate pairs}])" s!"to.text(match self \{ {String.join arms} })"
  | .record _ _ fs =>
    let writes ← fs.mapM fun f => return s!"to.field({quote f.name}, &self.{← fieldName f.name});"
    return impl s!"at.only({known (fs.map (·.name))})?; {← build fs}" s!"to.open(); {String.join writes} to.close();"
  | .union n _ cs =>
    if ← isJson n then return ← json n t
    let arms ← cs.mapM fun c => do
      let (value, fields) := (← ctorName n c.name, ← reads c.fields)
      return s!"{quote c.name} => \{ at.only({known ("kind" :: c.fields.map (·.name))})?; {
        if fields.isEmpty then value else s!"{value} \{ {fields} }"} }"
    let writes ← cs.mapM fun c => do
      let names ← c.fields.mapM fun f => fieldName f.name
      let fields ← c.fields.mapM fun f => return s!"to.field({quote f.name}, {← fieldName f.name});"
      return s!"{← ctorName n c.name}{if names.isEmpty then "" else s!" \{ {", ".intercalate names} }"} => \{ to.kind({quote c.name}); {
        String.join fields} }"
    return impl s!"Ok(match at.kind({known (cs.map (·.name))})? \{ {String.join arms} _ => unreachable!() })"
      s!"to.open(); match self \{ {String.join writes} } to.close();"
  | _ => return ""

/-! ## Files -/

/-- Whether this file uses something of the others. -/
def needs (f : File) (others : List File) : Bool :=
  let known := NameSet.ofList ((others.flatMap (·.decls)).map (·.name))
  f.decls.any fun d => (d.refs ++ d.types).any known.contains

/-- `crate_` is how a file gets to the handwritten part. `path` stands for the other files, if this one uses any. -/
def fileOf (crate_ : String) (about : Option String) (path : Option String) (code : List String) : String :=
  let code := "\n\n".intercalate (code.filter (!·.isEmpty))
  let used := identifiers code
  let from_ (module : String) (names : List String) : String :=
    let names := names.filter used.contains
    if names.isEmpty then "" else s!"use {crate_}::{module}::\{{", ".intercalate names}};\n"
  let about := match about with
    | some d => marked "//! " d ++ "\n\n"
    | none => ""
  about ++ (path.map fun p => s!"use {p}::*;\n").getD "" ++ from_ "json" ["Error", "Parsed", "Place", "Wire", "Writer"]
    ++ (if used.contains "prelude" then s!"use {crate_}::prelude::\{self};\n" else "") ++ from_ "prelude" ["List", "Str"]
    ++ String.join ((["Arc", "LazyLock"].filter used.contains).map (s!"use std::sync::{·};\n")) ++ "\n" ++ code ++ "\n"

def moduleName (f : File) : String := "_".intercalate f.path

def allowed : String :=
  "// The code follows the Lean source, also where Rust has a shorter way.\n" ++
  "#![allow(clippy::borrow_deref_ref, clippy::if_same_then_else, clippy::manual_filter, clippy::manual_range_contains)]\n" ++
  "#![allow(clippy::manual_try_fold, clippy::redundant_closure)]\n\n"

def print : P (List (String × String)) := do
  let own : Own := { taken := ← takenParams }
  let files ← coreFiles
  let codes ← files.mapM fun f => do
    let others := if needs f (files.filter (·.module != f.module)) then some "super" else none
    return (s!"{moduleName f}.rs", fileOf "crate" (← f.doc.mapM (docText ·)) others (← (f.decls.flatMapM decl).run own))
  let wired ← wiredIn files
  let wire := fileOf "crate" (some aboutWire) "super"
    (← (wired.mapM codec).run own)
  let modules := files.map moduleName
  let root := "//! What happens in a conversation. It's written and proved in Lean, and printed from there.\n\n" ++
    allowed ++
    String.join ((modules ++ ["wire"]).map fun m => s!"mod {m};\n") ++ "\n" ++ String.join (modules.map fun m => s!"pub use {m}::*;\n")
  return ("mod.rs", root) :: codes ++ (← tables) ++ [("wire.rs", wire)]

def printTests : P (List (String × String)) := do
  let program := (← read).program
  let own : Own := { taken := ← takenParams }
  let files ← testFiles
  let codes ← files.mapM fun f => do
    let wired ← wiredIn [f]
    return (s!"{moduleName f}.rs", fileOf "decorum" (← f.doc.mapM (docText ·)) "decorum::core"
      ((← (f.decls.flatMapM decl).run own) ++ (← (wired.mapM codec).run own)))
  let calls ← (← callable).mapM fun (n, ps, r) => do
    let taken := (own.taken.find? n).getD []
    let args ← ps.zipIdx.mapM fun ((_, t), i) => do
      return s!"{if (← isScalar t) || taken[i]?.getD false then "" else "&"}at.item::<{← ty t}>({i})?"
    let name ← if ← isConstant n then constName n else valueName n
    let call := if ← isConstant n then name else s!"{name}({", ".intercalate args})"
    let call := if (← isConstant n) && (← behind r) matches .str then s!"Str::from({call})" else call
    return s!"({quote (program.recorded n)}, |{if ps.isEmpty then "_" else "at"}| Ok(to_text(&{call}))),"
  let types ← (← readable).mapM fun n => do
    return s!"({quote (program.recorded n)}, |at| Ok(to_text(&{← typeName n}::read(at)?))),"
  let table (doc name : String) (rows : List String) : String :=
    s!"/// {doc}\npub const {name}: &[(&str, Call)] = &[{String.join rows}];"
  let mods := String.join (files.map fun f => s!"mod {moduleName f};\nuse {moduleName f}::*;\n")
  let root := s!"{allowed}{mods}use decorum::core::*;\nuse decorum::json::\{Error, Place, Wire, to_text};\nuse decorum::prelude::\{List, Str};\n{
    if (String.join calls).contains "Arc<" then "use std::sync::Arc;\n" else ""}\n" ++
    "/// Reads a value, does something with it, and writes the result.\npub type Call = fn(&Place) -> Result<String, Error>;\n\n" ++
    table "Every function that a recording can call. The place is the list of arguments." "CALLS" calls ++ "\n\n" ++
    table "Every type that a recording can read, and write again." "TYPES" types ++ "\n"
  return ("mod.rs", root) :: codes

end Rust

def rust : Language where
  name := "rust"
  names := Rust.names
  passes := [loops, rename { hides := true }]
  core := "adapters/rust/src/core"
  tests := "adapters/rust/tests/replay/generated"
  print := Rust.print
  printTests := Rust.printTests
  format := some ("rustfmt", #["--edition", "2024", "--config-path", "../adapters/rust"])

end Render
