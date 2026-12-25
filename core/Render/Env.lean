import Render.Ir

/-!
# What every printer needs to know

* `Names`: how a language writes names,
* `Env`: the program, and where in it the printer is,
* `typeOf`: the type of any expression.
-/

namespace Render
open Lean (Name NameMap)

/-! ## Names -/

/-- `whatIf` is `["what", "if"]`, and `text2` is `["text2"]`. -/
def words (s : String) : List String :=
  let step := fun (done, now) (c : Char) =>
    if c == '_' then (done ++ [now], "")
    else if c.isUpper && now != "" then (done ++ [now], c.toLower.toString)
    else (done, now.push c.toLower)
  let (done, last) := s.toList.foldl step (([] : List String), "")
  (done ++ [last]).filter (· != "")

def snake (parts : List String) : String := "_".intercalate (parts.flatMap words)
def pascal (parts : List String) : String := String.join ((parts.flatMap words).map (·.capitalize))
def camel (parts : List String) : String := (pascal parts).decapitalize

/-- How a language writes names. The functions get the names in Lean, like `whatIf` or `["Agent", "find"]`. -/
structure Names where
  type : List String → String
  /-- A function or a constant. `public` is for the entry points. -/
  value : (isPublic : Bool) → List String → String
  field : String → String
  /-- A parameter or a local variable. -/
  var : String → String
  /-- A constructor of the type with this name. -/
  ctor : (type : List String) → String → String
  /-- The same for an enumeration, if it's written differently. -/
  enumerator : (type : List String) → String → String := ctor
  /-- Whether types, constructors and functions are all in one place, so that no two of them can have the same name. -/
  together : Bool := false
  /-- What the language writes instead of `none`, for doc comments. -/
  none_ : String
  /-- What no variable and no function can be called: words of the language, and names that the generated code uses itself. -/
  reserved : List String
  /-- What is added to a name that is reserved. -/
  suffix : String := "_"
  /-- The name of a type, a function or a constant that depends on more than its parts, such as its file or its result. -/
  special : Program → Name → Option String := fun _ _ => none

/-- `end_` if `end` is taken. For fields and constructors, which `reserved` doesn't cover. -/
def avoid (taken : List String) (s : String) : String := if taken.contains s then s ++ "_" else s

/-- `name`, or `name2`, `name3` and so on if that's taken. -/
partial def firstFree (taken : String → Bool) (name : String) (i : Nat := 1) : String :=
  let n := if i == 1 then name else s!"{name}{i}"
  if taken n then firstFree taken name (i + 1) else n

def Names.free (n : Names) (s : String) : String := if n.reserved.contains s then s ++ n.suffix else s

/-! ## The place in the program -/

structure Env where
  program : Program
  names : Names
  decls : NameMap Decl
  /-- The definition that is being printed, for error messages. -/
  definition : Name := .anonymous
  /-- The variables that can be used here, with their types. -/
  scope : List (String × Ty) := []

def Env.of (program : Program) (names : Names) : Env :=
  { program, names, decls := program.decls.foldl (fun m d => m.insert d.name d) {} }

/-- Printing can fail, and then says at which definition. -/
abbrev P := ReaderT Env (Except String)

def fail (what : String) : P α := do throw s!"cannot print {(← read).definition}: {what}"

def within [MonadWithReaderOf Env m] (d : Name) (x : m α) : m α :=
  withTheReader Env ({ · with definition := d, scope := [] }) x

/-- With more variables in scope. -/
def withVars [MonadWithReaderOf Env m] (vars : List (String × Ty)) (x : m α) : m α :=
  withTheReader Env (fun e => { e with scope := vars ++ e.scope }) x

/-- `Decorum.Cond.holds` is `["Cond", "holds"]`. Characters that only Lean allows are left out. -/
def Program.parts (p : Program) (n : Name) : List String :=
  (n.replacePrefix p.root .anonymous).components.map fun c =>
    String.ofList ((c.toString (escape := false)).toList.filter fun c => c != '?' && c != '\'')

def parts (n : Name) : P (List String) := return (← read).program.parts n

def typeName (n : Name) : P String := do
  let env ← read
  return (env.names.special env.program n).getD (env.names.type (← parts n))

/-- Constructors aren't part of the program, so this is only for functions and constants. -/
def valueName (n : Name) : P String := do
  let env ← read
  if let some name := env.names.special env.program n then return name
  return env.names.free (env.names.value (env.program.entries.contains n) (← parts n))

def fieldName (s : String) : P String := return (← read).names.field s
def varName (s : String) : P String := do let n := (← read).names; return n.free (n.var s)

def declOf (n : Name) : P (Option Decl) := return (← read).decls.find? n

def isEnum (n : Name) : P Bool := return (← declOf n) matches some (.enum ..)

def ctorName (type : Name) (c : String) : P String := do
  let names := (← read).names
  return (if ← isEnum type then names.enumerator else names.ctor) (← parts type) c

def isUnion (n : Name) : P Bool := return (← declOf n) matches some (.union ..)
def isConst (n : Name) : P Bool := return (← declOf n) matches some (.const ..)

/-- The fields of a structure, in the order of the declaration. -/
def fieldsOf (n : Name) : P (List Field) := do
  match ← declOf n with
  | some (.record _ _ fs) => return fs
  | _ => return []

/-- The constructors of a union or an enumeration. -/
def ctorsOf (n : Name) : P (List Ctor) := do
  match ← declOf n with
  | some (.union _ _ cs) | some (.enum _ _ cs) => return cs
  | _ => return []

/-- The fields of a constructor, in the order of the declaration. -/
def ctorFields (n : Name) (c : String) : P (List Field) :=
  return (((← ctorsOf n).find? (·.name == c)).map (·.fields)).getD []

/-! ## Types -/

/-- The type that an alias stands for: `Time` is `Nat`. -/
partial def behind (t : Ty) : P Ty := do
  match t with
  | .named n => match ← declOf n with
    | some (.alias _ _ t) => behind t
    | _ => return t
  | _ => return t

/-- Whether a value is as cheap to copy as a number. -/
partial def isScalar (t : Ty) : P Bool := do
  match ← behind t with
  | .bool | .nat | .int | .unit => return true
  | .named n => isEnum n
  | .opt t => isScalar t
  | .pair a b => return (← isScalar a) && (← isScalar b)
  | _ => return false

/-- Whether it is a number, a truth value, an enumeration or a text. -/
def isPlain (t : Ty) : P Bool := do
  match ← behind t with
  | .bool | .nat | .int | .str => return true
  | .named n => isEnum n
  | _ => return false

/-- The type of an expression. All its variables have to be in scope. -/
partial def typeOf (e : Ex) : P Ty := do
  let item (l : Ex) : P Ty := do
    match ← behind (← typeOf l) with
    | .list a | .opt a => return a
    | _ => fail "an item of something that isn't a list or an option"
  let result (f : Ex) : P Ty := do
    match ← behind (← typeOf f) with
    | .fn _ r => return r
    | _ => fail "a call of something that isn't a function"
  match e with
  | .var n =>
    let some t := (← read).scope.lookup n | fail s!"the variable {n} isn't in scope"
    return t
  | .lit (.nat _) => return .nat
  | .lit (.str _) => return .str
  | .lit (.bool _) | .isCtor .. => return .bool
  | .unit => return .unit
  | .none t => return .opt t
  | .some a => return .opt (← typeOf a)
  | .list t _ => return .list t
  | .cons _ l => typeOf l
  | .pair a b => return .pair (← typeOf a) (← typeOf b)
  | .record t _ | .update t .. | .ctor t .. => return .named t
  | .field a f => match ← behind (← typeOf a) with
    | .named n =>
      let some f' := (← fieldsOf n).find? (·.name == f) | fail s!"{n} has no field {f}"
      return f'.type
    | _ => fail s!"a field {f} of something that isn't a structure"
  | .part _ t c f =>
    let some f' := (← ctorFields t c).find? (·.name == f) | fail s!"{t}.{c} has no field {f}"
    return f'.type
  | .ref n => match ← declOf n with
    | some (.const _ _ t _) => return t
    | some (.func _ _ ps r _) => return .fn (ps.map (·.2)) r
    | _ => fail s!"{n} is neither a function nor a constant"
  | .call n _ => match ← declOf n with
    | some (.func _ _ _ r _) => return r
    | _ => fail s!"{n} isn't a function"
  | .apply f _ => result f
  | .lam ps _ r => return .fn (ps.map (·.2)) r
  | .ite _ _ _ t | .bind _ _ _ _ t | .cases _ _ t | .again _ t => return t
  | .op o es =>
    match o, es with
    | .not, _ | .and, _ | .or, _ | .eq _, _ | .ne _, _ | .lt, _ | .le, _ | .strIsEmpty, _ | .strContains, _
    | .listIsEmpty, _ | .listAny, _ | .listAll, _ | .listContains _, _ | .optIsSome, _ | .optIsNone, _ => return .bool
    | .natToInt, _ | .intSub, _ | .intNeg, _ => return .int
    | .sub, _ | .div, _ | .mod, _ | .natPred, _ | .listLength, _ | .strCode, _ | .strLength, _ | .strByte, _ =>
      return .nat
    | .add, a :: _ | .mul, a :: _ | .min, a :: _ | .max, a :: _ => typeOf a
    | .strAppend, _ | .strJoin, _ | .strLower, _ | .strTrim, _ | .strOfCode, _ | .strOfNat, _ | .strOfInt, _
    | .strTake, _ | .strDrop, _ | .strQuote, _ => return .str
    | .strSplit, _ | .strChars, _ | .strPieces, _ | .strTokens, _ | .strSorted, _ => return .list .str
    | .listAppend, l :: _ | .listFilter, l :: _ | .listTakeWhile, l :: _ | .listReverse, l :: _ | .listTake, l :: _
    | .listDrop, l :: _ | .listRest, l :: _ | .optOr, l :: _ => typeOf l
    | .listMap, [_, f] => return .list (← result f)
    | .listFilterMap, [_, f] => match ← behind (← result f) with
      | .opt t => return .list t
      | _ => fail "a filterMap without an option"
    | .listFlatMap, [_, f] | .listFindSome, [_, f] | .optBind, [_, f] => result f
    | .listFoldl, [_, _, z] => typeOf z
    | .listFind, l :: _ | .listHead, l :: _ | .listLast, l :: _ => return .opt (← item l)
    | .listFirst, l :: _ | .optGetD, l :: _ | .optGet, l :: _ => item l
    | .listZip, [a, b] => return .list (.pair (← item a) (← item b))
    | .optMap, [_, f] => return .opt (← result f)
    | .optToList, [a] => return .list (← item a)
    | .fst, [a] => match ← behind (← typeOf a) with
      | .pair a _ => return a
      | _ => fail "the first half of something that isn't a pair"
    | .snd, [a] => match ← behind (← typeOf a) with
      | .pair _ b => return b
      | _ => fail "the second half of something that isn't a pair"
    | o, _ => fail s!"the operation {o.name} with {es.length} arguments"

/-- The variables of a pattern with their types. -/
partial def patVars (p : Pat) (t : Ty) : P (List (String × Ty)) := do
  let fields (types : List Field) (fs : List (String × Pat)) : P (List (String × Ty)) := fs.flatMapM fun (n, p) => do
    let some f := types.find? (·.name == n) | fail s!"a pattern with the unknown field {n}"
    patVars p f.type
  match p, ← behind t with
  | .var n, _ => return [(n, t)]
  | .succ p, _ => patVars p .nat
  | .some p, .opt a => patVars p a
  | .cons a b, .list i => return (← patVars a i) ++ (← patVars b t)
  | .pair a b, .pair x y => return (← patVars a x) ++ (← patVars b y)
  | .ctor n c fs, _ => fields (← ctorFields n c) fs
  | .record n fs, _ => fields (← fieldsOf n) fs
  | .any, _ | .lit _, _ | .none, _ | .nil, _ => return []
  | _, _ => fail "a pattern that doesn't fit its type"

def armVars (ss : List (Ex × Ty)) (ps : List Pat) : P (List (String × Ty)) :=
  (ss.zip ps).flatMapM fun ((_, t), p) => patVars p t

/-- Whether values of this type contain values of the type `n`. -/
def contains (t : Ty) (n : Name) : P Bool := return (reachable (← read).program.decls t.names).contains n

/-- Whether a value of this type can have another one inside, other than in a list. Where structures are values, as in Go, Rust and
C++, one of them has to be behind a pointer then. `unions` is false if unions are pointers anyway. -/
partial def isEndless (n : Name) (unions : Bool := true) : P Bool := do go [n] []
where
  go : List Name → List Name → P Bool
    | [], _ => return false
    | m :: rest, seen => do
      let next ← (← direct m).flatMapM inside
      if next.contains n then return true
      go (rest ++ next.filter fun x => !seen.contains x) (m :: seen)
  direct (n : Name) : P (List Ty) := do
    match ← declOf n with
    | some (.record _ _ fs) => return fs.map (·.type)
    | some (.union _ _ cs) => return if unions then cs.flatMap fun c => c.fields.map (·.type) else []
    | _ => return []
  inside (t : Ty) : P (List Name) := do
    match ← behind t with
    | .opt a => inside a
    | .pair a b => return (← inside a) ++ (← inside b)
    | .named n => return [n]
    | _ => return []

/-! ## Checks -/

/-- Names that would mean two things in the output. -/
def Env.clashes (env : Env) : List String :=
  let twice (names : List String) : List String :=
    (names.foldl (fun (seen, bad) n => if seen.contains n then (seen, n :: bad) else (seen.insert n, bad))
      (({} : Std.HashSet String), ([] : List String))).2.reverse
  let name (f : Name → P String) (d : Decl) : String := (f d.name env).toOption.getD ""
  let (types, values) := env.program.decls.partition (·.isType)
  let ctors (d : Decl) : List String := match d with
    | .union n _ cs => cs.map fun c => env.names.ctor (env.program.parts n) c.name
    | .enum n _ cs => cs.map fun c => env.names.enumerator (env.program.parts n) c.name
    | _ => []
  let fields (n : Name) (fs : List Field) := (twice (fs.map fun f => env.names.field f.name)).map fun f => s!"{n}.{f}"
  (if env.names.together then twice (types.map (name typeName) ++ values.map (name valueName) ++ types.flatMap ctors)
    else twice (types.map (name typeName)) ++ twice (values.map (name valueName)) ++ types.flatMap fun d => twice (ctors d))
  ++ types.flatMap fun
    | .record n _ fs => fields n fs
    | .union n _ cs => cs.flatMap fun c => fields n c.fields
    | _ => []

end Render
