import Decorum
import Render.Go
import Render.Modules

/-!
# What the generator refuses, and which definitions it prints

Some Lean definitions can't mean the same in every language. `lake exe render` stops at them and says why. These are the messages,
checked whenever Lean builds this file.
-/

namespace Decorum.Refused
open Lean Elab Command

/-- Tries to print a definition of this file, and shows the error. -/
elab "print_core " f:ident : command => liftTermElabM do
  let name ← realizeGlobalConstNoOverloadWithInfo f
  let files ← Render.extract `Decorum [name]
  if let .error why := Render.loops Render.Go.names { root := `Decorum, files, entries := [name], wire := {} } then throwError why
  logInfo m!"{name} can be printed"

abbrev Maybe := Option Nat
abbrev Perhaps := Maybe

def nested (a : Option (Option Nat)) : Bool := a.isSome
/-- error: cannot render Decorum.Refused.nested: a nested Option, because `none` and `some none` are both `null` in JSON -/
#guard_msgs in print_core nested

def nestedBehindAName (a : Option Perhaps) : Bool := a.isSome
/--
error: cannot render Decorum.Refused.nestedBehindAName: a nested Option, because `none` and `some none` are both `null` in JSON
-/
#guard_msgs in print_core nestedBehindAName

/-- Nobody wrote the type here. -/
def nestedInside (l : List Perhaps) : Bool := l.head?.isSome
/--
error: cannot render Decorum.Refused.nestedInside: a nested Option, because `none` and `some none` are both `null` in JSON
-/
#guard_msgs in print_core nestedInside

def tooLarge : Nat := 9007199254740992
/--
error: cannot render Decorum.Refused.tooLarge: the number 9007199254740992, because it's larger than 2^53-1
-/
#guard_msgs in print_core tooLarge

def bell : String := "\x07"
/-- error: cannot render Decorum.Refused.bell: a control character in a text. Use Text.ofCode -/
#guard_msgs in print_core bell

def power (n : Nat) : Nat := n ^ 2
/--
error: cannot render Decorum.Refused.power: HPow.hPow is not in the renderable subset, in n ^ 2
-/
#guard_msgs in print_core power

def wrapped (f : Nat → Nat) : Nat → Nat
  | 0 => f 0
  | n + 1 => wrapped (fun x => f (x + 1)) n
/--
error: cannot print Decorum.Refused.wrapped: it calls itself with another function for f, which a loop can't do. Pass the same one on
-/
#guard_msgs in print_core wrapped

def fine (a : Perhaps) : Bool := a.isSome
/-- info: Decorum.Refused.fine can be printed -/
#guard_msgs in print_core fine

/-! ## Faster definitions

No recording would notice if a slow definition of the core was printed instead of the faster one, because both have the same results. -/

/-- Compares what's printed for each definition that has a faster version with that version. -/
elab "print_faster_versions" : command => liftTermElabM do
  let entries := (Compiler.CSimp.ext.getState (← getEnv)).map.fold (init := []) fun all _ e =>
    if (`Decorum).isPrefixOf e.thmName then e :: all else all
  if entries.isEmpty then throwError "nothing has a faster version"
  for e in entries do
    let decls := (← Render.extract `Decorum [e.fromDeclName, e.toDeclName]).flatMap (·.decls)
    let printed (name : Name) := (decls.find? (·.name == name)).map fun
      | .func _ _ params _ body => repr (params, body)
      | _ => "nothing"
    if (printed e.fromDeclName).map (·.pretty) != (printed e.toDeclName).map (·.pretty) then
      throwError "{e.fromDeclName} isn't printed as {e.toDeclName}"
  logInfo "each definition is printed as its faster version"

/-- info: each definition is printed as its faster version -/
#guard_msgs in print_faster_versions

end Decorum.Refused
