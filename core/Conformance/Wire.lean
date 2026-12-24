import Lean

/-!
# The wire format

`Wire` turns core values into the JSON that rendered languages use: `null` for a missing option, a
two-element array for a pair, a string for an enumeration, and an object with a `kind` for a union.
`deriving instance Wire for T` writes the instance, so the format follows the types. `read` does the reverse.
-/

namespace Conformance
open Lean Elab Command Parser.Term

class Wire (α : Type) where
  wire : α → Json
  read : Json → Except String α

export Wire (wire read)

instance : Wire String := ⟨Json.str, Json.getStr?⟩
instance : Wire Bool := ⟨Json.bool, Json.getBool?⟩
instance : Wire Nat := ⟨fun n => (n : Json), Json.getNat?⟩
instance : Wire Int := ⟨fun n => (n : Json), Json.getInt?⟩
instance [Wire α] : Wire (Option α) where
  wire | some a => wire a | none => Json.null
  read | Json.null => .ok none | j => some <$> read j
instance [Wire α] : Wire (List α) where
  wire l := Json.arr (l.map wire).toArray
  read j := do (← j.getArr?).toList.mapM read
instance [Wire α] [Wire β] : Wire (α × β) where
  wire := fun (a, b) => Json.arr #[wire a, wire b]
  read
    | Json.arr #[a, b] => return (← read a, ← read b)
    | j => .error s!"not a pair: {j.compress}"

/-- One field of an object. -/
def field [Wire α] (j : Json) (name : String) : Except String α := do
  match read (← j.getObjVal? name) with
  | .ok x => .ok x
  | .error e => .error s!"{name}: {e}"

/-- Derives `Wire` for a non-generic type of the core. -/
def deriveWire (names : Array Name) : CommandElabM Bool := do
  for name in names do
    let env ← getEnv
    let some (.inductInfo info) := env.find? name | return false
    let type := mkCIdent name
    if isStructure env name then
      let fields ← (getStructureFields env name).mapM fun f => do
        `(($(quote f.toString), wire (x.$(mkIdent f))))
      let own ← (getStructureFields env name).mapM fun f => `(← field j $(quote f.toString))
      let make := mkCIdent (getStructureCtor env name).name
      elabCommand (← `(instance : Wire $type := ⟨fun x => Json.mkObj [$fields,*], fun j => do return $make $own*⟩))
    else
      let plain ← info.ctors.allM fun c => do
        let .ctorInfo ci ← getConstInfo c | return false
        return ci.numFields == 0
      let alts ← info.ctors.toArray.mapM fun c => do
        let .ctorInfo ci ← getConstInfo c | throwError "{c}"
        let names ← liftTermElabM <| Meta.forallTelescope ci.type fun xs _ =>
          xs.mapM fun x => return (← x.fvarId!.getUserName)
        let vars := names.map fun n => mkIdent (Name.mkSimple s!"{n}_")
        let kind := quote c.getString!
        if plain then `(matchAltExpr| | $(mkCIdent c) => Json.str $kind)
        else
          let fields ← (names.zip vars).mapM fun (n, v) => `(($(quote n.toString), wire $v))
          `(matchAltExpr| | $(mkCIdent c) $vars* => Json.mkObj ([("kind", Json.str $kind)] ++ [$fields,*]))
      let ways ← info.ctors.toArray.mapM fun c => do
        let .ctorInfo ci ← getConstInfo c | throwError "{c}"
        let names ← liftTermElabM <| Meta.forallTelescope ci.type fun xs _ =>
          xs.mapM fun x => return (← x.fvarId!.getUserName)
        let own ← names.mapM fun n => `(← field j $(quote n.toString))
        `(matchAltExpr| | $(quote c.getString!) => do return $(mkCIdent c) $own*)
      let ways := ways.push (← `(matchAltExpr| | other => .error ("no such kind: " ++ other)))
      let kind ← if plain then `(Json.getStr?) else `((field · "kind"))
      elabCommand (← `(instance : Wire $type := ⟨fun x => match x with $alts:matchAlt*,
        fun j => ($kind j).bind fun (kind : String) => match kind with $ways:matchAlt*⟩))
  return true

initialize registerDerivingHandler ``Wire deriveWire

end Conformance
