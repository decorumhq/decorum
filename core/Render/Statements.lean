import Render.Env

/-!
# Pattern matching taken apart

`lower` turns the body of a function into statements that every language has: constants, variables, `if` and `switch`. It
needs a program after the pass `hoist`. Languages with patterns of their own, like Rust and Elixir, print a body as it is.
-/

namespace Render
open Lean (Name)

/-- After `ret` and `again`, nothing else in the same list runs. -/
inductive St
  | const (name : String) (type : Ty) (value : Ex)
  /-- A variable that every branch below assigns exactly once. With a first value, some branches leave it. -/
  | var (name : String) (type : Ty) (first : Option Ex := none)
  | assign (name : String) (value : Ex)
  | ret (value : Ex)
  | ite (cond : Ex) (yes no : List St)
  /-- `arms`: a constructor, the variables for its fields as pairs of field and variable, and what to do. -/
  | switch (on : Ex) (type : Name) (arms : List (String × List (String × String) × List St)) (other : Option (List St))
  /-- A branch that Lean has proved can't be reached. -/
  | unreachable
  /-- Gives parameters their new values, for the next round of the loop. `goOn` is false if the end of the loop comes next anyway. -/
  | again (values : List (String × Ex)) (goOn : Bool)
deriving Inhabited

/-- Whether nothing comes after these statements, because all ways through them return or start the next round. -/
partial def returns (ss : List St) : Bool :=
  match ss.getLast? with
  | some (.ret _) | some .unreachable => true
  | some (.again _ goOn) => goOn
  | some (.ite _ yes no) => returns yes && returns no
  | some (.switch _ _ as other) => as.all (returns ·.2.2) && (other.map returns).getD true
  | _ => false

/-- The statements of a loop, where the last one doesn't have to say that the loop goes on. -/
partial def lastRound (ss : List St) : List St :=
  match ss.getLast? with
  | some (.again vs _) => ss.dropLast ++ [.again vs false]
  | some (.ite c yes no) => ss.dropLast ++ [.ite c (lastRound yes) (lastRound no)]
  | _ => ss

/-- What becomes of the value of a body. -/
inductive Sink
  | ret
  | assign (name : String)

private def simple : Pat → Bool
  | .var _ | .any => true
  | _ => false

/-- What has to be true of `x` for the pattern to match. -/
partial def tests (x : Ex) : Pat → List Ex
  | .any | .var _ => []
  | .lit (.bool true) => [x]
  | .lit (.bool false) => [.op .not [x]]
  | .lit (.nat n) => [.op (.eq .nat) [x, .lit (.nat n)]]
  | .lit (.str s) => [.op (.eq .str) [x, .lit (.str s)]]
  | .succ p => .op .lt [.lit (.nat 0), x] :: tests (.op .natPred [x]) p
  | .none => [.op .optIsNone [x]]
  | .some p => .op .optIsSome [x] :: tests (.op .optGet [x]) p
  | .nil => [.op .listIsEmpty [x]]
  | .cons a b => .op .not [.op .listIsEmpty [x]] :: tests (.op .listFirst [x]) a ++ tests (.op .listRest [x]) b
  | .pair a b => tests (.op .fst [x]) a ++ tests (.op .snd [x]) b
  | .ctor t c fs => .isCtor x t c :: fs.flatMap fun (n, p) => tests (.part x t c n) p
  | .record _ fs => fs.flatMap fun (n, p) => tests (.field x n) p

/-- The variables of a pattern and where their values are. -/
partial def binds (x : Ex) : Pat → List (String × Ex)
  | .var n => [(n, x)]
  | .succ p => binds (.op .natPred [x]) p
  | .some p => binds (.op .optGet [x]) p
  | .cons a b => binds (.op .listFirst [x]) a ++ binds (.op .listRest [x]) b
  | .pair a b => binds (.op .fst [x]) a ++ binds (.op .snd [x]) b
  | .ctor t c fs => fs.flatMap fun (n, p) => binds (.part x t c n) p
  | .record _ fs => fs.flatMap fun (n, p) => binds (.field x n) p
  | _ => []

/-- Only looks at the constructor, so a `switch` can do it. -/
private def flat : Pat → Bool
  | .ctor _ _ fs => fs.all (simple ·.2)
  | p => simple p

/-- The last arm needs no test if it's the only possibility left. -/
private def implied : List (List Pat) → Bool
  | [[a], [b]] => match a, b with
    | .none, .some p | .some p, .none => simple p
    | .nil, .cons p q | .cons p q, .nil => simple p && simple q
    | .lit (.nat 0), .succ p => simple p
    | .lit (.bool a), .lit (.bool b) => a != b
    | _, _ => false
  | _ => false

structure Style where
  /-- How many nodes a conditional can have before it becomes a statement. 0 if the language has no conditional expression. -/
  long : Nat := 24
  /-- How many arms a `match` needs to become a `switch`. A smaller one becomes an `if`. -/
  arms : Nat := 3
  /-- Whether `x = b; if (c) x = a;` is better than an `else`, as in Go. Only if `b` costs nothing. -/
  first : Bool := false

/-- Whether it costs nothing to work this out when it turns out not to be needed. -/
partial def Ex.cheap : Ex → Bool
  | .var _ | .lit _ | .unit | .none _ | .ref _ | .list _ [] => true
  | .field a _ | .part a _ _ _ | .some a => a.cheap
  | .ctor _ _ fs => fs.isEmpty
  | _ => false

/-- A variable with the value of the last branch, if that's better. -/
def Style.start (style : Style) (n : String) (t : Ty) : List St → List St
  | [.ite c yes [.assign m e]] => if style.first && m == n && e.cheap then [.var n t e, .ite c yes []] else [.var n t, .ite c yes [.assign m e]]
  | ss => .var n t :: ss

partial def lower (style : Style) (sink : Sink) (e : Ex) : P (List St) := do
  match e with
  | .bind n t v b _ =>
    let rest ← withVars [(n, t)] (lower style sink b)
    if v.isStatement || (style.long == 0 && v matches .ite ..) then
      return style.start n t (← lower style (.assign n) v) ++ rest
    return .const n t v :: rest
  | .ite c a b _ =>
    if !e.isStatement && e.size ≤ style.long then return [into e]
    match sink with
    | .ret => return .ite c (← lower style sink a) [] :: (← lower style sink b)
    | .assign _ => return [.ite c (← lower style sink a) (← lower style sink b)]
  | .cases [(s, t)] as _ =>
    if style.arms ≤ as.length && as.all (fun (ps, _) => ps.all flat) then
      if let .named n ← behind t then
        let fieldsOf := ctorFields n
        let mut arms := []
        let mut other := none
        for (ps, body) in as do
          -- After an arm for everything, no other can match.
          if other.isSome then break
          match ps with
          | [.ctor _ c fs] =>
            let all ← fieldsOf c
            let vars := fs.filterMap fun | (f, .var v) => some (f, v) | _ => none
            let types := vars.filterMap fun (f, v) => (all.find? (·.name == f)).map fun f => (v, f.type)
            arms := arms ++ [(c, vars, ← withVars types (lower style sink body))]
          | [.var v] => other := some (.const v t s :: (← withVars [(v, t)] (lower style sink body)))
          | _ => other := some (← lower style sink body)
        return [.switch s n arms other]
    chain [(s, t)] as
  | .cases ss as _ => chain ss as
  | .again vs _ => return [.again (changes vs) true]
  | e => return [into e]
where
  into (e : Ex) : St := match sink with
    | .ret => .ret e
    | .assign n => .assign n e
  chain (ss : List (Ex × Ty)) (as : List (List Pat × Ex)) : P (List St) := do
    let mut arms := []
    let mut closed := false
    for (ps, body) in as, i in [0:as.length] do
      if closed then break
      let tests := (ss.zip ps).flatMap fun ((x, _), p) => tests x p
      let vars ← (ss.zip ps).flatMapM fun ((x, _), p) => (binds x p).mapM fun (n, v) => return (n, ← typeOf v, v)
      let body := (vars.map fun (n, t, v) => St.const n t v) ++
        (← withVars (vars.map fun (n, t, _) => (n, t)) (lower style sink body))
      match tests with
      | [] => arms := arms ++ [(none, body)]; closed := true
      | t :: ts =>
        if i + 1 == as.length && implied (as.map (·.1)) then arms := arms ++ [(none, body)]; closed := true
        else arms := arms ++ [(some (ts.foldl (fun a b => .op .and [a, b]) t), body)]
    if !closed then arms := arms ++ [(none, [.unreachable])]
    match sink with
    | .ret => return arms.flatMap fun
      | (some t, body) => [.ite t body []]
      | (none, body) => body
    | .assign _ => return arms.foldr (init := []) fun (t, body) rest =>
      match t with
      | some t => [.ite t body rest]
      | none => body

end Render
