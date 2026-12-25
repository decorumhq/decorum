import Render.Modules
import Conformance.Operations
import Conformance.Texts
import Conformance.Wire

/-!
# Lists that nobody writes by hand

What `Render.Modules` lists decides about the generated code, and about what's tested. So a type or a function can't be left out of
the tests.
-/

namespace Conformance
open Lean Elab Command Term Render

/-- What `lake exe render` prints, found while Lean compiles this file. -/
def everything : MetaM Program := withTheReader Core.Context ({ · with maxHeartbeats := 0, maxRecDepth := 4000 }) takeOut

def wiredTypes (p : Program) : List Name := (p.decls.filter fun d => p.wire.contains d.name && !(d matches .alias ..)).map (·.name)

/-- Derives `Wire` for all types that cross a border, except those that have an instance already. -/
elab "derive_wire_for_all_types" : command => do
  for name in wiredTypes (← liftTermElabM everything) do
    let known ← liftTermElabM do return (← Meta.synthInstance? (← Meta.mkAppM ``Wire #[mkConst name])).isSome
    unless known do
      unless ← deriveWire #[name] do throwError "cannot derive Wire for {name}"

/-- A type that recordings can name. -/
structure Known where
  name : String
  shapes : List Json
  /-- Reads JSON, and writes the value again. -/
  again : Json → Read Json

def Known.of (α : Type) [Wire α] (name : String) : Known := ⟨name, Wire.shapes α, fun j => wire <$> read α name j⟩

/-- All types that cross a border. -/
elab "all_types" : term => do
  let p ← everything
  let names := wiredTypes p
  elabTerm (← `([$((← names.toArray.mapM fun n => `(Known.of $(mkCIdent n) $(quote (p.recorded n))))),*])) none

/-- All combinations of arguments for a function, and its results. -/
class Cases (α : Type) where
  cases : α → List (List Json × Json)

/-- All functions of `Conformance.Operations` with their cases. -/
elab "all_operations" : term => do
  let p ← everything
  let names := (p.callable.map (·.1)).filter fun n => (`Decorum.Operations).isPrefixOf n
  elabTerm (← `([$((← names.toArray.mapM fun n => `(($(quote (p.recorded n)), Cases.cases $(mkCIdent n))))),*])) none

end Conformance
