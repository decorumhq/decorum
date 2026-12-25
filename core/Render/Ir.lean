import Render.Ops

/-!
# The intermediate representation

`Render.Extract` turns Lean definitions into a `Program`. For each language, one file turns a `Program` into source code. A new
language never has to look at Lean's own syntax trees.

The subset is small on purpose: plain data and pure functions, without generics or effects. Nothing here depends on a language.
What a language can't do is taken away by a pass in `Render.Passes`.
-/

namespace Render
open Lean (Name NameSet)

inductive Lit
  | nat (n : Nat) | str (s : String) | bool (b : Bool)
deriving Repr, BEq, Inhabited

/-- Patterns, tried in order: the first match wins. -/
inductive Pat
  | any
  | var (name : String)
  | lit (value : Lit)
  /-- A number above 0. `pred` is matched with the number before it. -/
  | succ (pred : Pat)
  | none
  | some (item : Pat)
  | nil
  | cons (head tail : Pat)
  | pair (fst snd : Pat)
  /-- A constructor of a union, or of an enumeration when `fields` is empty. -/
  | ctor (type : Name) (ctor : String) (fields : List (String × Pat))
  | record (type : Name) (fields : List (String × Pat))
deriving Repr, BEq, Inhabited

/-- Every variable has a name that is unique in its function. `Env.typeOf` gives the type of any expression. -/
inductive Ex
  | var (name : String)
  | lit (value : Lit)
  | unit
  | none (item : Ty)
  | some (item : Ex)
  | list (item : Ty) (items : List Ex)
  | cons (head tail : Ex)
  | pair (fst snd : Ex)
  /-- A structure with every field given. -/
  | record (type : Name) (fields : List (String × Ex))
  /-- `{ base with … }` -/
  | update (type : Name) (base : Ex) (fields : List (String × Ex))
  /-- A constructor of a union or an enumeration. -/
  | ctor (type : Name) (ctor : String) (fields : List (String × Ex))
  | field (of : Ex) (name : String)
  /-- A generated constant, or a generated function as a value. -/
  | ref (name : Name)
  | call (fn : Name) (args : List Ex)
  /-- Calls a function that is a parameter or a variable. -/
  | apply (fn : Ex) (args : List Ex)
  | op (op : Op) (args : List Ex)
  | lam (params : List (String × Ty)) (body : Ex) (result : Ty)
  | ite (cond yes no : Ex) (result : Ty)
  /-- `let name : type := value; body` -/
  | bind (name : String) (type : Ty) (value body : Ex) (result : Ty)
  /-- `match scrutinees with | arms` -/
  | cases (scrutinees : List (Ex × Ty)) (arms : List (List Pat × Ex)) (result : Ty)
  -- The last three never come from Lean. Taking a pattern apart makes the first two of them.
  /-- Whether a union or an enumeration has this constructor. -/
  | isCtor (of : Ex) (type : Name) (ctor : String)
  /-- A field of a union that is known to have this constructor. -/
  | part (of : Ex) (type : Name) (ctor field : String)
  /-- Runs the body of the function again, with a new value for every parameter. The ones that stay the same are there as `(x, .var x)`.
  The pass `loops` makes this out of a call that's the last thing a function does. -/
  | again (values : List (String × Ex)) (result : Ty)
deriving Repr, BEq, Inhabited

structure Field where
  name : String
  type : Ty
  doc : Option String := none
  /-- The default written in the Lean structure, if there is one. -/
  default : Option Ex := none
deriving Repr, Inhabited

structure Ctor where
  name : String
  doc : Option String := none
  fields : List Field := []
deriving Repr, Inhabited

inductive Decl
  | alias (name : Name) (doc : Option String) (type : Ty)
  /-- A union whose constructors have no fields. -/
  | enum (name : Name) (doc : Option String) (ctors : List Ctor)
  | record (name : Name) (doc : Option String) (fields : List Field)
  | union (name : Name) (doc : Option String) (ctors : List Ctor)
  | const (name : Name) (doc : Option String) (type : Ty) (value : Ex)
  | func (name : Name) (doc : Option String) (params : List (String × Ty)) (result : Ty) (body : Ex)
deriving Repr, Inhabited

def Decl.name : Decl → Name
  | .alias n .. | .enum n .. | .record n .. | .union n .. | .const n .. | .func n .. => n

def Decl.isType : Decl → Bool
  | .func .. | .const .. => false
  | _ => true

/-- One Lean file. It becomes one file in every language. -/
structure File where
  /-- `Decorum.Agent` -/
  module : Name
  /-- The comment at the top of the Lean file. -/
  doc : Option String := none
  /-- In the order in which they were written, so nothing is used before it's declared. -/
  decls : List Decl
deriving Inhabited

structure Program where
  /-- The namespace that is left out of all names: `Decorum`. -/
  root : Name
  /-- A file comes after the ones that it uses. -/
  files : List File
  /-- The functions that an adapter may call. All others are private, as far as a language can do that. -/
  entries : List Name
  /-- The types that are read from JSON and written as JSON, and everything they're made of. -/
  wire : NameSet
  /-- A type whose values are JSON themselves, and a function that writes a number the way JSON should have it. -/
  json : Option (Name × Name) := none
deriving Inhabited

def Program.decls (p : Program) : List Decl := p.files.flatMap (·.decls)

/-- A function or a type by the name that recordings use: `Agent.problems` for `Decorum.Agent.problems`. -/
def Program.recorded (p : Program) (n : Name) : String := (n.replacePrefix p.root .anonymous).toString (escape := false)

/-! ## Walking over expressions -/

/-- `f` for every expression directly inside this one. -/
def Ex.mapM [Monad m] (f : Ex → m Ex) (e : Ex) : m Ex := do
  let named (fs : List (String × Ex)) : m (List (String × Ex)) := fs.mapM fun (n, v) => return (n, ← f v)
  match e with
  | .var _ | .lit _ | .unit | .none _ | .ref _ => return e
  | .some a => return .some (← f a)
  | .list t es => return .list t (← es.mapM f)
  | .cons a b => return .cons (← f a) (← f b)
  | .pair a b => return .pair (← f a) (← f b)
  | .record t fs => return .record t (← named fs)
  | .update t b fs => return .update t (← f b) (← named fs)
  | .ctor t c fs => return .ctor t c (← named fs)
  | .field a n => return .field (← f a) n
  | .call g es => return .call g (← es.mapM f)
  | .apply g es => return .apply (← f g) (← es.mapM f)
  | .op o es => return .op o (← es.mapM f)
  | .lam ps b r => return .lam ps (← f b) r
  | .ite c a b r => return .ite (← f c) (← f a) (← f b) r
  | .bind n t v b r => return .bind n t (← f v) (← f b) r
  | .cases ss as r => return .cases (← ss.mapM fun (s, t) => return (← f s, t)) (← as.mapM fun (ps, b) => return (ps, ← f b)) r
  | .isCtor a t c => return .isCtor (← f a) t c
  | .part a t c n => return .part (← f a) t c n
  | .again vs r => return .again (← named vs) r

def Ex.map (f : Ex → Ex) (e : Ex) : Ex := Id.run (e.mapM fun x => pure (f x))

/-- The expressions directly inside this one. -/
def Ex.inside (e : Ex) : List Ex :=
  ((e.mapM (m := StateM (List Ex)) fun x => do modify (x :: ·); return x).run []).2.reverse

/-- All expressions in this one, and itself. -/
partial def Ex.all (e : Ex) : List Ex := e :: e.inside.flatMap Ex.all

/-- The functions and constants that an expression refers to. -/
def Ex.refs (e : Ex) : List Name := e.all.filterMap fun | .ref n | .call n _ => Option.some n | _ => Option.none

/-- How many nodes it has. -/
partial def Ex.size (e : Ex) : Nat := e.inside.foldl (fun n x => n + x.size) 1


/-- Needs statements rather than a single expression. -/
partial def Ex.isStatement : Ex → Bool
  | .bind .. | .cases .. | .again .. => true
  | .ite _ a b _ => a.isStatement || b.isStatement
  | _ => false

partial def Pat.vars : Pat → List String
  | .var n => [n]
  | .succ p | .some p => p.vars
  | .cons a b | .pair a b => a.vars ++ b.vars
  | .ctor _ _ fs | .record _ fs => fs.flatMap (·.2.vars)
  | _ => []

/-- The variables that this expression introduces itself, not the ones further inside. -/
def Ex.introduced : Ex → List String
  | .lam ps .. => ps.map (·.1)
  | .bind n .. => [n]
  | .cases _ as _ => as.flatMap fun (ps, _) => ps.flatMap Pat.vars
  | _ => []

/-- How often the variable `x` occurs. Another one with the same name, which there can be after the pass `rename`, doesn't count. -/
partial def Ex.count (x : String) : Ex → Nat
  | .var y => if x == y then 1 else 0
  | .bind n _ v b _ => v.count x + if n == x then 0 else b.count x
  | .cases ss as _ => (ss.map (·.1.count x)).sum + (as.map fun (ps, b) => if (ps.flatMap Pat.vars).contains x then 0 else b.count x).sum
  | .lam ps b _ => if ps.any (·.1 == x) then 0 else b.count x
  -- Passing a parameter on as it is doesn't use it.
  | .again vs _ => ((vs.filter fun (y, v) => v != .var y).map fun (y, v) => (if x == y then 1 else 0) + v.count x).sum
  | e => (e.inside.map (·.count x)).sum

/-- Whether the body of a function runs again and again, until something is returned. -/
def Ex.isLoop (e : Ex) : Bool := e.all.any (· matches .again ..)

/-- What really changes when the body runs again. -/
def changes (values : List (String × Ex)) : List (String × Ex) := values.filter fun (x, v) => v != .var x

/-- Whether the parameter `x` gets another value when the body runs again. -/
def Ex.changes (x : String) (e : Ex) : Bool := e.all.any fun
  | .again vs _ => (Render.changes vs).any (·.1 == x)
  | _ => false

def Decl.mapBody (f : List (String × Ty) → Ty → Ex → Ex) : Decl → Decl
  | .const n d t e => .const n d t (f [] t e)
  | .func n d ps r e => .func n d ps r (f ps r e)
  | d => d

/-- `f` for the body of every function and constant. It also gets the parameters and the type of the result. -/
def Program.mapBodies (f : List (String × Ty) → Ty → Ex → Ex) (p : Program) : Program :=
  { p with files := p.files.map fun file => { file with decls := file.decls.map (·.mapBody f) } }

/-- The types that a type is made of. -/
def Ty.names : Ty → List Name
  | .named n => [n]
  | .list a | .opt a => a.names
  | .pair a b => a.names ++ b.names
  | .fn as r => (as.map Ty.names).flatten ++ r.names
  | _ => []

/-- The types that the fields of a type are made of. -/
def Decl.names : Decl → List Name
  | .alias _ _ t => t.names
  | .record _ _ fs => fs.flatMap (·.type.names)
  | .union _ _ cs => cs.flatMap fun c => c.fields.flatMap (·.type.names)
  | _ => []

/-- These types and everything they're made of. -/
partial def reachable (types : List Decl) (from_ : List Name) : NameSet :=
  go from_ {}
where
  go : List Name → NameSet → NameSet
    | [], seen => seen
    | n :: rest, seen =>
      if seen.contains n then go rest seen
      else go (((types.find? (·.name == n)).map Decl.names).getD [] ++ rest) (seen.insert n)

/-- Whether values of this type can be written as JSON. -/
partial def Program.isWired (p : Program) (t : Ty) : Bool :=
  match t with
  | .fn .. | .unit => false
  | .list a | .opt a => p.isWired a
  | .pair a b => p.isWired a && p.isWired b
  | .named n => match p.decls.find? (·.name == n) with
    | some (.alias _ _ t) => p.isWired t
    | _ => p.wire.contains n
  | _ => true

/-- The entry points that a recording can call by name, because all their arguments and results can be written as JSON. -/
def Program.callable (p : Program) : List (Name × List (String × Ty) × Ty) :=
  p.decls.filterMap fun d => match d with
    | .func n _ ps r _ => if p.entries.contains n && (r :: ps.map (·.2)).all p.isWired then some (n, ps, r) else none
    | .const n _ t _ => if p.entries.contains n && p.isWired t then some (n, [], t) else none
    | _ => none

end Render
