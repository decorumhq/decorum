import Render.Extract
import Render.Env

/-!
# Passes: what a language can't do is taken away before it's printed

The description of a language says which of these it wants. All of them give a program that means the same. The core is pure
and total, so working something out earlier, or although it isn't needed, can't change a result.

* `questions`: `a && b` for a question about an option that may be missing,
* `loops`: a function that calls itself as the last thing it does becomes a loop,
* `hoist`: `match` and `let` only where a statement can be, and on request the same for `if`, for `{ s with … }`, and for
  functions that need statements,
* `narrow`: for languages where `null` is `none`,
* `split`: large branches become functions of their own, so that the stack frame of the whole function stays small,
* `rename`: the shortest names for variables, and none for those that aren't needed,
* `pin`: for languages where a function inside another one can't use a variable that changes.
-/

namespace Render
open Lean (Name)

/-! ## Questions -/

/-- `a.b.c`. Writing it twice costs nothing, and a type checker follows it after a comparison with `null`. -/
partial def Ex.isPath : Ex → Bool
  | .var _ => true
  | .field a _ | .part a _ _ _ => a.isPath
  | _ => false

/-- `e` with another expression for a variable. Nothing inside of `e` may introduce a variable of `by_`. -/
partial def put (v : String) (by_ e : Ex) : Ex := if e == .var v then by_ else e.map (put v by_)

/-- `b`, if there is a value in `a`, and otherwise `other`. `a` is written once for each time it's used. -/
private def ifThere (a : Ex) (x : String) (b : Ex) (other : Bool) : Ex :=
  let b := put x (.op .optGet [a]) b
  if other then .op .or [.op .optIsNone [a], b] else .op .and [.op .optIsSome [a], b]

/-- `match t with | .ask .. | .fix .. => true | _ => false` as `t` being an `ask` or a `fix`. -/
private def isOneOf (x : Ex) (arms : List (List Pat × Ex)) : Option Ex := do
  let some ([last], .lit (.bool other)) := arms.getLast? | none
  unless last matches .any | .var _ do none
  let tests ← arms.dropLast.mapM fun
    | ([.ctor t c fs], .lit (.bool yes)) => if yes != other && fs.all (·.2 matches .any | .var _) then some (Ex.isCtor x t c) else none
    | _ => none
  let first :: rest := tests | none
  let any := rest.foldl (fun a b => .op .or [a, b]) first
  return if other then .op .not [any] else any

/-- `(s.call.map fun c => c.noted).getD false` asks whether there is a call that's noted, so it becomes `s.call.isSome && s.call.noted`. It
stays as it is if a function inside needs the value, because TypeScript forgets there that it isn't `null`. -/
partial def Ex.questions (e : Ex) : Ex :=
  match e.map questions with
  | same@(.op .optGetD [.op .optMap [a, .lam [(x, _)] b _], .lit (.bool other)]) =>
    if a.isPath && !b.all.any fun i => i.isStatement || (i matches .lam ..) && i.count x > 0 then ifThere a x b other else same
  | same@(.cases [(x, _)] arms _) => if x.isPath then (isOneOf x arms).getD same else same
  | e => e

/-- The same for an option that has to be worked out first. That takes a variable, so it's only done where a statement can be:
`let f := find a; f.isSome && f.isAct`. -/
partial def Ex.askedFirst (e : Ex) : Ex :=
  match e with
  | .bind n t v b r => .bind n t v.askedFirst b.askedFirst r
  | .cases ss as r => .cases ss (as.map fun (ps, b) => (ps, b.askedFirst)) r
  | .ite c a b r => .ite c a.askedFirst b.askedFirst r
  | .op .optGetD [.op .optMap [a, .lam [(x, t)] b _], .lit (.bool other)] =>
    if b.all.any (·.isStatement) then e else .bind x (.opt t) a (ifThere (.var x) x b other) .bool
  | e => e

def questions (_ : Names) (p : Program) : Except String Program := return p.mapBodies fun _ _ e => e.questions.askedFirst

/-! ## Loops -/

/-- `e` with `again` for each call of `f` that is the last thing to do. The last half of `a && b` is one, too. -/
private partial def lastCalls (f : Name) (ps : List String) (result : Ty) (e : Ex) : Ex :=
  let go := lastCalls f ps result
  match e with
  | .bind n t v b r => .bind n t v (go b) r
  | .cases ss as r => .cases ss (as.map fun (ps, b) => (ps, go b)) r
  | .ite c a b r => .ite c (go a) (go b) r
  | .op .and [a, b] => let b' := go b; if b'.isLoop then .ite a b' (.lit (.bool false)) .bool else e
  | .op .or [a, b] => let b' := go b; if b'.isLoop then .ite a (.lit (.bool true)) b' .bool else e
  | .call g es => if g == f then .again (ps.zip es) result else e
  | e => e

/-- Only Elixir makes sure by itself that a function that calls itself as the last thing it does needs no more of the stack each time.
In all other languages it becomes a loop. A function that also calls itself in the middle stays as it is, so in Lean the depth of
that needs a small limit. -/
def loops (_ : Names) (p : Program) : Except String Program := do
  let files ← p.files.mapM fun file => do
    let decls ← file.decls.mapM fun
      | .func n d ps r e => do
        let again := lastCalls n (ps.map (·.1)) r e
        if !again.isLoop || again.refs.contains n then return Decl.func n d ps r e
        for (x, t) in ps do
          -- It would call itself, because the old one is gone by the time it runs.
          if holdsFunction t && again.changes x then
            throw s!"cannot print {n}: it calls itself with another function for {x}, which a loop can't do. Pass the same one on"
        return Decl.func n d ps r again
      | d => return d
    return { file with decls }
  return { p with files }
where
  holdsFunction : Ty → Bool
    | .fn .. => true
    | .list t | .opt t => holdsFunction t
    | .pair a b => holdsFunction a || holdsFunction b
    | _ => false

/-! ## Hoist -/

/-- What else can only be a statement of its own. -/
structure Hoist where
  /-- Go has no conditional expression. -/
  conditionals : Bool := false
  /-- In Go, `{ s with … }` is a copy and an assignment for each field. -/
  updates : Bool := false
  /-- In Python, a function that is an argument holds one expression. A larger one gets a name. -/
  functions : Bool := false

namespace Hoist

structure Binding where
  name : String
  type : Ty
  value : Ex

/-- Whether an expression has to be a statement of its own, because it is one or because a branch of it needs one. -/
partial def splits (h : Hoist) : Ex → Bool
  | .ite c a b r => h.conditionals || (Ex.ite c a b r).isStatement || (h.updates && (changes a || changes b))
  | e => e.isStatement
where
  /-- Whether it works out `{ s with … }`. What's in a function is only worked out when it's called. -/
  changes : Ex → Bool
    | .update .. => true
    | .lam .. => false
    | e => e.inside.any changes

/-- The state is the names that the function has already. -/
abbrev M := StateT (Std.HashSet String) P

/-- A name that nothing else in the function has: `value`, `value2`, … -/
partial def fresh (hint : String) (i : Nat := 1) : M String := do
  let name := if i == 1 then hint else s!"{hint}{i}"
  if (← get).contains name then fresh hint (i + 1) else modify (·.insert name); return name

def wrap (bs : List Binding) (e : Ex) (result : Ty) : Ex :=
  bs.foldr (fun b e => .bind b.name b.type b.value e result) e

mutual

/-- An expression where a statement can be. -/
partial def tail (h : Hoist) (result : Ty) (e : Ex) : M Ex := do
  match e with
  -- Names are unique, so an inner `let` can be in front of the outer one.
  | .bind n t (.bind m u w v _) b r => tail h result (.bind m u w (.bind n t v b r) r)
  | .bind n t v b r =>
    let (v, bs) ← if h.splits v then pure (← tail h t v, []) else inside h v
    return wrap bs (.bind n t v (← withVars [(n, t)] (tail h r b)) r) r
  | .cases ss as r =>
    let (ss', bs) ← many h (ss.map (·.1))
    let as ← as.mapM fun (ps, b) => do return (ps, ← withVars (← armVars ss ps) (tail h r b))
    return wrap bs (.cases (ss'.zip (ss.map (·.2))) as r) r
  | .ite c a b r =>
    let (c, bs) ← inner h c
    return wrap bs (.ite c (← tail h result a) (← tail h result b) r) result
  | .again vs r =>
    let (vs, bs) ← fields h vs
    return wrap bs (.again vs r) result
  | e =>
    let (e, bs) ← inner h e
    return wrap bs e result

partial def many (h : Hoist) (es : List Ex) : M (List Ex × List Binding) := do
  let rs ← es.mapM (inner h)
  return (rs.map (·.1), rs.flatMap (·.2))

/-- An expression where only an expression can be, and the bindings that go in front of the statement around it. `role` is the
name of the field or the parameter that the expression is for. -/
partial def inner (h : Hoist) (e : Ex) (role : String := "value") : M (Ex × List Binding) := do
  let named : M (Ex × List Binding) := do
    let t ← typeOf e
    let n ← fresh role
    return (.var n, [⟨n, t, ← tail h t e⟩])
  match e with
  | .bind .. | .cases .. => named
  | .ite _ _ _ _ => if h.splits e then named else inside h e
  | .update .. => if !h.updates then inside h e else
      let (e', bs) ← inside h e
      let n ← fresh "next"
      return (.var n, bs ++ [⟨n, ← typeOf e, e'⟩])
  | .lam ps _ r =>
    let (e, _) ← inside h e
    let .lam _ b _ := e | return (e, [])
    let long := h.splits b
    if !(h.functions && long) then return (e, [])
    let n ← fresh "each"
    return (.var n, [⟨n, .fn (ps.map (·.2)) r, e⟩])
  -- What moves out of `b` is worked out even if `a` already decides. That's fine for the result, but not for the time it takes.
  | .op .and [a, b] => guarded h .and a b fun a b => .ite a b (.lit (.bool false)) .bool
  | .op .or [a, b] => guarded h .or a b fun a b => .ite a (.lit (.bool true)) b .bool
  | e => inside h e

partial def guarded (h : Hoist) (o : Op) (a b : Ex) (either : Ex → Ex → Ex) : M (Ex × List Binding) := do
  let (a, x) ← inner h a
  let (b, y) ← inner h b
  if y.isEmpty then return (.op o [a, b], x)
  let n ← fresh "holds"
  return (.var n, x ++ [⟨n, .bool, either a (wrap y b .bool)⟩])

/-- The parts of an expression that is one itself. -/
partial def inside (h : Hoist) (e : Ex) : M (Ex × List Binding) := do
  match e with
  | .lam ps b r => return (.lam ps (← withVars ps (tail h r b)) r, [])
  | .record t fs => let (fs, bs) ← fields h fs; return (.record t fs, bs)
  | .ctor t c fs => let (fs, bs) ← fields h fs; return (.ctor t c fs, bs)
  | .update t b fs => let ((b, x), (fs, y)) := (← inner h b, ← fields h fs); return (.update t b fs, x ++ y)
  | .call f es =>
    let ps ← match ← declOf f with
      | some (.func _ _ ps _ _) => pure (ps.map (·.1))
      | _ => pure []
    let rs ← es.zipIdx.mapM fun (e, i) => inner h e (ps.getD i "value")
    return (.call f (rs.map (·.1)), rs.flatMap (·.2))
  | e => (e.mapM (m := StateT (List Binding) M) fun x => do
      let (x, bs) ← inner h x
      modify (· ++ bs)
      return x).run []

partial def fields (h : Hoist) (fs : List (String × Ex)) : M (List (String × Ex) × List Binding) := do
  let rs ← fs.mapM fun (n, e) => inner h e n
  return ((fs.map (·.1)).zip (rs.map (·.1)), rs.flatMap (·.2))

end

end Hoist

private def allNames (ps : List (String × Ty)) (e : Ex) : Std.HashSet String :=
  .ofList (ps.map (·.1) ++ e.all.flatMap Ex.introduced)

/-- Runs `f` on the body of every function, where `P` knows the program. -/
def Program.mapBodiesM (names : Names) (f : List (String × Ty) → Ty → Ex → P Ex) (p : Program) : Except String Program := do
  let env := Env.of p names
  let files ← p.files.mapM fun file => do
    let decls ← file.decls.mapM fun
      | .const n d t e => return Decl.const n d t (← (within n (f [] t e)) env)
      | .func n d ps r e => return Decl.func n d ps r (← (within n (withVars ps (f ps r e))) env)
      | d => return d
    return { file with decls }
  return { p with files }

def hoist (h : Hoist) (names : Names) : Program → Except String Program :=
  Program.mapBodiesM names fun ps r e => return (← (Hoist.tail h r e).run (allNames ps e)).1

/-! ## Narrow -/

/-- In a language where `null` is `none`, a variable that has been compared with `null` is the value itself. So
`match f x with | some y => …` reads best as `const y = f(x); if (y !== null) …`, where `y` is the name of the option. -/
partial def Ex.narrow (e : Ex) : Ex :=
  go [] e
where
  /-- `above` are the bindings directly around the expression, the innermost first. -/
  go (above : List Hoist.Binding) (e : Ex) : Ex :=
    match e with
    | .bind n t v b r =>
      match b with
      | .bind .. | .cases .. => go (⟨n, t, go [] v⟩ :: above) b
      | b => around above (.bind n t (go [] v) (go [] b) r) r
    | .cases ss as r => Id.run do
      let mut ss := ss.map fun (s, t) => (go [] s, t)
      let mut as := as.map fun (ps, b) => (ps, go [] b)
      let mut above := above
      for b in above.reverse do
        let .some i := ss.findIdx? (·.1 == .var b.name) | continue
        let uses := (as.map (·.2) ++ above.map (·.value) ++ ss.map (·.1)).foldl (fun n e => n + e.count b.name) 0
        if uses != 1 then continue
        let vars := as.filterMap fun (ps, _) => match ps[i]? with
          | Option.some (.some (.var v)) | Option.some (.var v) => Option.some v
          | _ => Option.none
        if let [v] := vars then
          ss := ss.map fun (s, t) => (if s == .var b.name then .var v else s, t)
          as := as.map fun (ps, body) => (ps.zipIdx.map fun (p, j) =>
            if j != i then p else match p with
              | .some (.var _) => .some .any
              | .var _ => .any
              | p => p, if ps[i]? == Option.some (Pat.some (.var v)) then value v body else body)
          above := above.map fun x => if x.name == b.name then { x with name := v } else x
      return around above (.cases ss as r) r
    | e => e.map (go [])
  /-- `v` is the option now, so its value is written as that. -/
  value (v : String) (e : Ex) : Ex := if e == .var v then .op .optGet [e] else e.map (value v)
  around (bs : List Hoist.Binding) (e : Ex) (r : Ty) : Ex := bs.foldl (fun e b => .bind b.name b.type b.value e r) e

def narrow (p : Program) : Except String Program := return p.mapBodies fun _ _ e => e.narrow

/-! ## Split -/

/-- In C++, the frame of a function has room for the variables of all its branches at once. A step that goes through a few large ones
needs more stack than some threads have. With this pass, branches with more than `long` nodes become functions of their own, if
there are several in one `match`. Rust doesn't need it: there it only saved 14% without optimization, and nothing with it. -/
partial def split (long : Nat) (names : Names) (p : Program) : Except String Program := do
  let env := Env.of p names
  let files ← p.files.mapM fun file => do
    let decls ← file.decls.flatMapM fun d => match d with
      | .func n doc ps r e => do
        let (e, new) ← ((within n (withVars ps ((go n e).run #[]))) env)
        return new.toList ++ [Decl.func n doc ps r e]
      | d => return [d]
    return { file with decls }
  return { p with files }
where
  go (n : Name) (e : Ex) : StateT (Array Decl) P Ex := do
    match e with
    | .bind x t v b r => return .bind x t (← go n v) (← withVars [(x, t)] (go n b)) r
    | .cases ss as r =>
      let isLarge (b : Ex) : Bool := b.size > long && !b.isLoop
      let large := as.filter fun (_, b) => isLarge b
      let as ← as.mapM fun (ps, b) => do
        let vars ← armVars ss ps
        withVars vars do
          if large.length < 2 || !isLarge b then return (ps, ← go n b)
          let used := (← readThe Env).scope.filter fun (x, _) => b.count x > 0
          -- Never a name that there is already, and one that says where it comes from.
          let hint := match ps with
            | .ctor _ c _ :: _ => c
            | .some _ :: _ => "some"
            | .none :: _ => "none"
            | _ => "other"
          let taken := (← get).map (·.name)
          let name := free taken (n ++ .mkSimple hint) 2
          let b ← go name b
          modify (·.push (.func name (.some s!"A part of `{(p.parts n).getLastD ""}`.") used r b))
          return (ps, .call name (used.map fun (x, _) => .var x))
      return .cases ss as r
    | .ite c a b r => return .ite c (← go n a) (← go n b) r
    | e => return e
  free (taken : Array Name) (n : Name) (i : Nat) : Name :=
    let next := if i == 2 then n else n.appendAfter (toString (i - 1))
    if taken.contains next then free taken n (i + 1) else next

/-! ## Rename -/

/-- All variables of a function have different names in a `Program`, such as `fact`, `fact2` and `fact3` in three branches. This pass calls
each of them `fact`. It also takes away variables that nothing uses, and second names for the same variable. The other passes rely
on different names, so it has to be the last one. -/
structure Rename where
  /-- Whether all branches of a function share their variables, as in Python. Then a name is only used again for the same type. -/
  shared : Bool := false
  /-- Whether a variable gets its type written next to it. With shared variables, that's only possible the first time. -/
  annotated : Ty → Ex → P Bool := fun _ _ => return false
  /-- Whether a second variable can hide the first one with the same name, as in Rust and Elixir. Then `let s := f s` keeps the name `s` if
  nothing needs the old one after it. Everywhere else, the value of a variable can become statements that assign it, so nothing in
  them can have its name. -/
  hides : Bool := false

namespace Rename

structure Used where
  /-- The names given in this function so far, with their types. -/
  types : List (String × Ty) := []
  /-- What a variable can't be called, because the function uses something else with this name. -/
  others : List String := []
  /-- The names before this pass. -/
  before : Std.HashSet String := {}

abbrev M := StateT Used P

/-- `fact` for `fact3`. The number is only taken away if it's there because the name was taken. -/
def base (name : String) : M String := do
  let short := (name.dropEndWhile Char.isDigit).toString
  if short == name || short.isEmpty then return name
  let program := (← readThe Env).program
  let known := (← get).before.contains short || (← readThe Env).decls.contains (program.root ++ .mkSimple short)
  return if known then short else name

/-- `now` has the new name for each variable that can be used here. -/
def pick (r : Rename) (now : List (String × String)) (hint : String) (t : Ty) (first : Bool := false) : M String := do
  let hint ← base hint
  let used ← get
  let names := (← readThe Env).names
  let name := firstFree (name := hint) fun n => now.any (·.2 == n) || used.others.contains (names.var n)
    || (r.shared && ((used.types.lookup n).map (· != t || first)).getD false)
  modify fun u => { u with types := (name, t) :: u.types }
  return name

/-- What an expression declares next to a variable that it's assigned to, rather than in a block of its own. -/
partial def beside : Ex → List String
  | .bind n _ _ b _ => n :: beside b
  | .cases _ [(ps, b)] _ => ps.flatMap Pat.vars ++ beside b
  | _ => []

partial def go (r : Rename) (now : List (String × String)) (e : Ex) : M Ex := do
  match e with
  | .var n => return .var ((now.lookup n).getD n)
  -- Names are still unique here, so an inner `let` can be in front of the outer one.
  | .bind n t (.bind m u w v _) b result => go r now (.bind m u w (.bind n t v b result) result)
  | .bind n t v b result =>
    if b.count n == 0 then return ← go r now b
    if let .var x := v then return ← go r ((n, (now.lookup x).getD x) :: now) b
    let name ← pick r (if r.hides then now.filter fun (old, _) => b.count old > 0 else now) n t (← r.annotated t v)
    -- The branches of `v` can set this one, so none of theirs may have the same name.
    let v ← go r (if r.hides then now else ("", name) :: now) v
    let now := if r.hides || r.shared then now else (beside v).map (("", ·)) ++ now
    return .bind name t v (← go r ((n, name) :: now) b) result
  | .lam ps b result =>
    let (now, ps) ← ps.foldlM (init := (now, [])) fun (now, ps) (n, t) => do
      let name ← pick r now n t
      return ((n, name) :: now, ps ++ [(name, t)])
    return .lam ps (← go r now b) result
  -- Python writes these two with `:=`, so the parameter is a variable of the whole function, and holds the option at first.
  | .op .optMap [a, .lam [(n, t)] b result] | .op .optBind [a, .lam [(n, t)] b result] =>
    let name ← pick r now n (if r.shared then .opt t else t)
    let o : Op := if e matches .op .optMap _ then .optMap else .optBind
    return .op o [← go r now a, .lam [(name, t)] (← go r ((n, name) :: now) b) result]
  | .cases ss arms result =>
    let ss ← ss.mapM fun (s, t) => return (← go r now s, t)
    let arms ← arms.mapM fun (ps, b) => do
      let types ← armVars ss ps
      let mut now := now
      let mut out := []
      for (p, s, _) in ps.zip ss do
        if let (.var v, .var x) := (p, s) then
          now := (v, x) :: now
          out := out ++ [.any]
          continue
        for v in p.vars do
          if b.count v == 0 then continue
          now := (v, ← pick r now v ((types.lookup v).getD .unit)) :: now
        out := out ++ [named now b p]
      return (out, ← go r now b)
    -- What no pattern looks at doesn't have to be there.
    let seen := (List.range ss.length).map fun i => arms.any fun (ps, _) => ps[i]?.any fun p => !(p matches .any)
    let kept {α : Type} (xs : List α) : List α := (xs.zip seen).filterMap fun (x, s) => if s then some x else none
    match arms, seen.any id with
    | (_, b) :: _, false => return b
    | arms, _ => return .cases (kept ss) (arms.map fun (ps, b) => (kept ps, b)) result
  | .again vs result => return .again (← vs.mapM fun (n, v) => return ((now.lookup n).getD n, ← go r now v)) result
  | e => e.mapM (go r now)
where
  named (now : List (String × String)) (b : Ex) : Pat → Pat
    | .var v => if b.count v == 0 then .any else .var ((now.lookup v).getD v)
    | .succ p => .succ (named now b p)
    | .some p => .some (named now b p)
    | .cons x y => .cons (named now b x) (named now b y)
    | .pair x y => .pair (named now b x) (named now b y)
    | .ctor t c fs => .ctor t c (fs.map fun (f, p) => (f, named now b p))
    | .record t fs => .record t (fs.map fun (f, p) => (f, named now b p))
    | p => p

/-- In `def f : Nat → String → Bool | 0, _ => … | n + 1, name => …`, the second parameter is called `name`, like in the pattern. -/
def hintFor (body : Ex) (n : String) (t : Ty) : M String := do
  let own ← base n
  let .cases ss arms _ := body | return own
  let some i := ss.findIdx? (·.1 == .var n) | return own
  unless (Extract.nameless t).toString == own do return own
  let hints ← (arms.filterMap fun (ps, _) => match ps[i]? with | some (.var v) => some v | _ => none).mapM base
  match hints.eraseDups with
  | [hint] => return hint
  | _ => return own

end Rename

def rename (r : Rename) (names : Names) (p : Program) : Except String Program := do
  let env := Env.of p names
  let body (ps : List (String × Ty)) (e : Ex) : P (List (String × Ty) × Ex) := do
    let others ← e.refs.mapM valueName
    let start : Rename.Used := { others, before := allNames ps e }
    let run : Rename.M (List (String × Ty) × Ex) := do
      let (now, ps) ← ps.foldlM (init := ([], [])) fun (now, ps) (n, t) => do
        let name ← Rename.pick r now (← Rename.hintFor e n t) t
        return ((n, name) :: now, ps ++ [(name, t)])
      return (ps, ← Rename.go r now e)
    return (← run.run start).1
  let files ← p.files.mapM fun file => do
    let decls ← file.decls.mapM fun
      | .const n d t e => return Decl.const n d t (← (within n (body [] e)) env).2
      | .func n d ps result e => do
        let (ps, e) ← (within n (body ps e)) env
        return Decl.func n d ps result e
      | d => return d
    return { file with decls }
  return { p with files }

/-! ## Pin -/

/-- In Java, a function inside of another one can only use variables that never change, and TypeScript forgets there what it knows about
the others. So where it matters, each round of a loop starts with `state = nextState`, and the next one gets its value through
`nextState`. It comes after `rename`, which would take the second name away. -/
partial def pin (_ : Names) (p : Program) : Except String Program := do
  let files := p.files.map fun file => { file with decls := file.decls.map fun
    | .func n d ps r e =>
      let taken := allNames ps e
      let moved := ps.filterMap fun (x, t) =>
        if e.changes x && usedInside x e then some (x, t, firstFree taken.contains s!"next{x.capitalize}") else none
      let name (x : String) : String := ((moved.find? (·.1 == x)).map (·.2.2)).getD x
      .func n d (ps.map fun (x, t) => (name x, t)) r
        (moved.foldr (fun (x, t, next) e => .bind x t (.var next) e r) (passed name e))
    | d => d }
  return { p with files }
where
  /-- Some languages also write what's worked out in place of a missing value as a function. -/
  usedInside (x : String) (e : Ex) : Bool := e.all.any fun
    | .lam _ b _ | .op .optGetD [_, b] | .op .optOr [_, b] => b.count x > 0
    | _ => false
  /-- A parameter that stays the same doesn't have to be passed on under its new name. -/
  passed (name : String → String) : Ex → Ex
    | .again vs r => .again ((changes vs).map fun (x, v) => (name x, v)) r
    | .bind n t v b r => .bind n t v (passed name b) r
    | .cases ss as r => .cases ss (as.map fun (ps, b) => (ps, passed name b)) r
    | .ite c a b r => .ite c (passed name a) (passed name b) r
    | e => e

end Render
